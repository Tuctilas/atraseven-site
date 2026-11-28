/**
 * rotas/tablets.js | Autorização de tablets: o escritório gera um código
 * de 6 dígitos (10 min, uso único) e o tablet troca o código por uma
 * credencial de longa duração, que o escritório pode revogar.
 */
import { json, lerJson, ErroHttp, agoraIso, daquiA, ipDe } from "../http.js";
import { texto, idDaRota } from "../validar.js";
import { PERMISSOES_TABLET, permissoesDaLinha, alteracoesDePermissao } from "../permissoes-tablet.js";
import { gerarCodigo6, sha256Hex } from "../cripto.js";
import { criarSessao, cookieSessao } from "../sessao.js";
import { registrarTentativa, limparVencidosSemFalhar } from "../limites.js";
import { primeiroOu404, stmtAtualizar } from "../db.js";

const DEZ_MIN = 10 * 60 * 1000;
const UMA_HORA = 60 * 60 * 1000;
const MAX_TENTATIVAS_IP = 10;
const MAX_ERROS_CODIGO = 5;
const CODIGO_INVALIDO = "Código inválido ou expirado. Peça um novo código ao escritório.";

export function registrar(add) {
  add("POST", "/api/tablets/codigo", ["mod:tablets"], async ({ request, env }) => {
    const nome = texto(await lerJson(request), "nome", { obrigatorio: true, max: 60 });
    const codigo = gerarCodigo6();
    const expiraEm = daquiA(DEZ_MIN);
    await env.DB.prepare("INSERT INTO codigos_ativacao (nome, codigo_hash, expira_em, criado_em) VALUES (?, ?, ?, ?)")
      .bind(nome, await sha256Hex(codigo), expiraEm, agoraIso())
      .run();
    return json({ codigo, expira_em: expiraEm }, 201);
  });

  add("POST", "/api/tablets/ativar", "publico", async ({ request, env }) => {
    // Ordem: 1) conta a tentativa do IP; 2) se é código de 6 dígitos, conta
    // ela contra TODOS os códigos válidos no momento (inclusive quando é o
    // certo); 3) só então procura o código. Assim, chutes simultâneos não
    // passam pelo limite juntos, e com 5 tentativas o código deixa de valer.
    const chave = `ativar-ip:${ipDe(request)}`;
    const nIp = await registrarTentativa(env, chave, UMA_HORA, MAX_TENTATIVAS_IP);
    if (nIp > MAX_TENTATIVAS_IP) {
      throw new ErroHttp(429, "Muitas tentativas. Aguarde uma hora e tente de novo.", { codigo: "muitas_tentativas" });
    }

    const dados = await lerJson(request);
    const codigo = typeof dados.codigo === "string" ? dados.codigo.trim() : "";
    const agora = agoraIso();
    if (!/^\d{6}$/.test(codigo)) throw new ErroHttp(400, CODIGO_INVALIDO);

    await env.DB.prepare("UPDATE codigos_ativacao SET tentativas_erradas = tentativas_erradas + 1 WHERE usado_em IS NULL AND expira_em > ?")
      .bind(agora)
      .run();
    const achado = await env.DB.prepare(
      "SELECT id, nome FROM codigos_ativacao WHERE codigo_hash = ? AND usado_em IS NULL AND expira_em > ? AND tentativas_erradas <= ?"
    ).bind(await sha256Hex(codigo), agora, MAX_ERROS_CODIGO).first();

    if (!achado) throw new ErroHttp(400, CODIGO_INVALIDO);

    const marcado = await env.DB.prepare("UPDATE codigos_ativacao SET usado_em = ? WHERE id = ? AND usado_em IS NULL")
      .bind(agora, achado.id)
      .run();
    if (marcado.meta.changes !== 1) throw new ErroHttp(400, CODIGO_INVALIDO);

    const tablet = await env.DB.prepare("INSERT INTO tablets (nome, criado_em, ultimo_uso_em) VALUES (?, ?, ?) RETURNING id")
      .bind(achado.nome, agora, agora)
      .first();
    const token = await criarSessao(env, "tablet", tablet.id);
    await limparVencidosSemFalhar(env);
    return json({ papel: "tablet", nome: achado.nome }, 201, { "Set-Cookie": cookieSessao(token, "tablet") });
  });

  add("GET", "/api/tablets", ["mod:tablets"], async ({ env }) => {
    const colunas = PERMISSOES_TABLET.map((p) => p.coluna).join(", ");
    const { results } = await env.DB.prepare(
      `SELECT id, nome, criado_em, ultimo_uso_em, revogado_em, ${colunas} FROM tablets ORDER BY revogado_em IS NOT NULL, nome, id`
    ).all();
    return json(
      results.map((t) => ({ id: t.id, nome: t.nome, criado_em: t.criado_em, ultimo_uso_em: t.ultimo_uso_em, revogado_em: t.revogado_em, permissoes: permissoesDaLinha(t) }))
    );
  });

  add("PATCH", "/api/tablets/:id", ["mod:tablets"], async ({ request, env, params }) => {
    const id = idDaRota(params.id);
    const valores = alteracoesDePermissao(await lerJson(request));
    const mudou = await stmtAtualizar(env, "tablets", id, valores, "revogado_em IS NULL").run();
    if (mudou.meta.changes !== 1) {
      await primeiroOu404(env, "SELECT id FROM tablets WHERE id = ?", [id], "Tablet não encontrado.");
      throw new ErroHttp(409, "Este tablet foi revogado.", { codigo: "tablet_revogado" });
    }
    const colunas = PERMISSOES_TABLET.map((p) => p.coluna).join(", ");
    const t = await env.DB.prepare(`SELECT id, nome, ${colunas} FROM tablets WHERE id = ?`).bind(id).first();
    return json({ id: t.id, nome: t.nome, permissoes: permissoesDaLinha(t) });
  });

  add("POST", "/api/tablets/:id/revogar", ["mod:tablets"], async ({ env, params }) => {
    const id = idDaRota(params.id);
    await primeiroOu404(env, "SELECT id FROM tablets WHERE id = ?", [id], "Tablet não encontrado.");
    await env.DB.batch([
      env.DB.prepare("UPDATE tablets SET revogado_em = ? WHERE id = ? AND revogado_em IS NULL").bind(agoraIso(), id),
      env.DB.prepare("DELETE FROM sessoes WHERE tipo = 'tablet' AND ref_id = ?").bind(id),
    ]);
    return json({ ok: true });
  });
}
