/**
 * Matriz de permissões (spec do sistema 4.4, spec do site 5.2 e liberação
 * por módulo): sem sessão → 401; papel sem acesso → 403; papel com acesso →
 * passa pela autorização (pode dar 400/404 porque os ids não existem, mas
 * nunca 401/403). Sessões: admin, tablet e uma pessoa da equipe, testada
 * com o padrão (Relatórios e Clientes, o mesmo acesso de antes dos
 * módulos), sem nenhum módulo e com cada módulo sozinho.
 */
import { env } from "cloudflare:test";
import { describe, it, expect, beforeEach } from "vitest";
import { chamar, criarUsuario, entrarEscritorio, ativarTablet, criarTecnico } from "./ajuda.js";
import { criarSessao, NOME_COOKIE } from "../servidor/sessao.js";

// Quem passa em cada rota: "admin", "tablet", "equipe" (qualquer pessoa da
// equipe, com ou sem módulo) ou "mod:<chave>" (a equipe com aquele módulo
// marcado na tela Usuários). O admin tem todos os módulos.
const A = ["admin"];
const E = ["admin", "equipe"];
const T = ["tablet"];
const ET = ["admin", "equipe", "tablet"];
const M = (modulo) => ["admin", `mod:${modulo}`];
const MT = (modulo) => [...M(modulo), "tablet"];

const ROTAS = [
  ["POST", "/api/escritorio/logout", E],
  ["POST", "/api/escritorio/sair-de-todos", E],
  ["GET", "/api/sessao", ET],
  ["POST", "/api/tablets/codigo", M("tablets")],
  ["GET", "/api/tablets", M("tablets")],
  // 999: revogar o id 1 derrubaria o próprio tablet do teste.
  ["POST", "/api/tablets/999/revogar", M("tablets")],
  ["PATCH", "/api/tablets/999", M("tablets")],
  ["GET", "/api/usuarios", A],
  ["POST", "/api/usuarios", A],
  ["PATCH", "/api/usuarios/1", A],
  // 999: com um usuário de verdade, o link sairia por e-mail.
  ["POST", "/api/usuarios/999/convite", A],
  ["POST", "/api/usuarios/999/link-senha", A],
  ["GET", "/api/tecnicos", ET],
  ["POST", "/api/tecnicos", M("tecnicos")],
  ["PATCH", "/api/tecnicos/1", M("tecnicos")],
  ["GET", "/api/clientes", ET],
  ["GET", "/api/clientes/1", ET],
  ["POST", "/api/clientes", MT("clientes")],
  ["PATCH", "/api/clientes/1", M("clientes")],
  ["GET", "/api/equipamentos?cliente_id=1", ET],
  ["GET", "/api/equipamentos/1", ET],
  ["PATCH", "/api/equipamentos/1", M("clientes")],
  ["POST", "/api/equipamentos", MT("clientes")],
  ["GET", "/api/equipamentos/1/historico", MT("relatorios")],
  ["GET", "/api/tipos", ET],
  ["GET", "/api/tipos/1", M("tipos")],
  ["POST", "/api/tipos", M("tipos")],
  ["PATCH", "/api/tipos/1", M("tipos")],
  ["POST", "/api/tipos/1/itens", M("tipos")],
  ["PATCH", "/api/itens/1", M("tipos")],
  ["PUT", "/api/tipos/1/ordem", M("tipos")],
  ["GET", "/api/relatorios", MT("relatorios")],
  ["GET", "/api/relatorios/contagem", M("relatorios")],
  ["POST", "/api/relatorios", T],
  ["GET", "/api/relatorios/1", MT("relatorios")],
  ["PATCH", "/api/relatorios/1", T],
  ["PATCH", "/api/relatorios/1/itens/1", T],
  ["POST", "/api/relatorios/1/pecas", T],
  ["PATCH", "/api/relatorios/1/pecas/1", T],
  ["DELETE", "/api/relatorios/1/pecas/1", T],
  ["POST", "/api/relatorios/1/horas", T],
  ["DELETE", "/api/relatorios/1/horas/1", T],
  ["POST", "/api/relatorios/1/fotos", T],
  ["GET", "/api/fotos/1", MT("relatorios")],
  ["PATCH", "/api/fotos/1", T],
  ["DELETE", "/api/fotos/1", T],
  ["POST", "/api/relatorios/1/enviar", T],
  ["POST", "/api/relatorios/1/status", M("relatorios")],
  ["POST", "/api/relatorios/1/reabrir", M("relatorios")],
  ["GET", "/api/site/admin", M("site")],
  ["PUT", "/api/site/admin", M("site")],
  ["POST", "/api/site/fotos", M("site")],
  ["GET", "/api/site/versoes", M("site")],
  ["POST", "/api/site/versoes/1/restaurar", M("site")],
  // Caixa: só o admin, sempre (não é módulo; nem a equipe com todos os módulos passa).
  ["GET", "/api/caixa/categorias", A],
  ["POST", "/api/caixa/categorias", A],
  ["PATCH", "/api/caixa/categorias/1", A],
  ["GET", "/api/caixa/dia", A],
  ["POST", "/api/caixa/dia/abrir", A],
  ["POST", "/api/caixa/dia/fechar", A],
  ["GET", "/api/caixa/dias", A],
  ["POST", "/api/caixa/dias/1/reabrir", A],
  ["GET", "/api/caixa/lancamentos", A],
  ["POST", "/api/caixa/lancamentos", A],
  ["PATCH", "/api/caixa/lancamentos/1", A],
  ["DELETE", "/api/caixa/lancamentos/1", A],
  ["POST", "/api/caixa/lancamentos/1/baixa", A],
  ["POST", "/api/caixa/lancamentos/1/estorno", A],
  ["GET", "/api/caixa/dashboard", A],
];

const PADRAO = ["relatorios", "clientes"];
const CHAVES = ["relatorios", "clientes", "tecnicos", "tipos", "tablets", "site"];
/** Os módulos da pessoa da equipe em cada rodada: o padrão, nenhum e cada um sozinho. */
const RODADAS = [PADRAO, [], ...CHAVES.map((chave) => [chave])];

/** A pessoa da equipe com estes módulos passa na rota? */
const equipePassa = (permitidos, modulos) => permitidos.includes("equipe") || modulos.some((chave) => permitidos.includes(`mod:${chave}`));

let cookies;
let equipeId;
let tecnico;
beforeEach(async () => {
  const admin = (await entrarEscritorio()).cookie;
  equipeId = (await criarUsuario({ nome: "Bia Equipe", email: "bia@atraseven.com.br", papel: "equipe" })).id;
  cookies = { admin, tablet: await ativarTablet(admin) };
  tecnico = await criarTecnico();
});

/** Sessão nova da pessoa da equipe com estes módulos (assim, o "Sair" de uma rodada não derruba a seguinte). */
async function equipeCom(modulos) {
  await env.DB.prepare("UPDATE usuarios_escritorio SET modulos = ? WHERE id = ?").bind(modulos.join(","), equipeId).run();
  return `${NOME_COOKIE}=${await criarSessao(env, "escritorio", equipeId)}`;
}

describe("matriz de permissões", () => {
  for (const [metodo, caminho, permitidos] of ROTAS) {
    it(`${metodo} ${caminho} → ${permitidos.join(", ")}`, async () => {
      const corpo = metodo === "GET" || metodo === "DELETE" ? undefined : {};
      const conferir = async (quem, cookie, passa) => {
        const { status } = await chamar(metodo, caminho, { corpo, cookie, tecnico });
        if (passa) expect([401, 403], `${quem} deveria passar`).not.toContain(status);
        else expect(status, `${quem} deveria receber 403`).toBe(403);
      };
      expect((await chamar(metodo, caminho, { corpo })).status).toBe(401);
      await conferir("admin", cookies.admin, permitidos.includes("admin"));
      await conferir("tablet", cookies.tablet, permitidos.includes("tablet"));
      for (const modulos of RODADAS) {
        await conferir(`equipe com [${modulos.join(", ")}]`, await equipeCom(modulos), equipePassa(permitidos, modulos));
      }
    });
  }

  it("com o padrão (Relatórios e Clientes), a equipe passa nas mesmas rotas de antes da liberação por módulo", () => {
    const antes = [
      "POST /api/escritorio/logout",
      "POST /api/escritorio/sair-de-todos",
      "GET /api/sessao",
      "GET /api/tecnicos",
      "GET /api/clientes",
      "GET /api/clientes/1",
      "POST /api/clientes",
      "PATCH /api/clientes/1",
      "GET /api/equipamentos?cliente_id=1",
      "GET /api/equipamentos/1",
      "PATCH /api/equipamentos/1",
      "POST /api/equipamentos",
      "GET /api/equipamentos/1/historico",
      "GET /api/tipos",
      "GET /api/relatorios",
      "GET /api/relatorios/contagem",
      "GET /api/relatorios/1",
      "GET /api/fotos/1",
      "POST /api/relatorios/1/status",
      "POST /api/relatorios/1/reabrir",
    ];
    expect(ROTAS.filter(([, , permitidos]) => equipePassa(permitidos, PADRAO)).map(([metodo, caminho]) => `${metodo} ${caminho}`)).toEqual(antes);
  });
});
