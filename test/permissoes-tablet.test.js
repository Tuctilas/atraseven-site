/**
 * O admin decide o que cada tablet pode fazer: três permissões por tablet,
 * lidas a cada requisição.
 */
import { env } from "cloudflare:test";
import { describe, it, expect, beforeEach } from "vitest";
import { chamar, entrarEscritorio } from "./ajuda.js";
import { cenario, novoRelatorio } from "./cenario.js";

const TODAS = { cadastrar_clientes: true, cadastrar_equipamentos: true, ver_historico: true };
const NEGADO = {
  cadastrar_clientes: "Este tablet não pode cadastrar clientes. Peça ao escritório.",
  cadastrar_equipamentos: "Este tablet não pode cadastrar equipamentos. Peça ao escritório.",
  ver_historico: "Este tablet não pode ver relatórios já enviados. Peça ao escritório.",
};

let c;
let tabletId;
beforeEach(async () => {
  c = await cenario();
  tabletId = (await env.DB.prepare("SELECT id FROM tablets").first()).id;
});

const admin = () => c.escritorio.cookie;
const doTablet = (metodo, caminho, corpo) => chamar(metodo, caminho, { corpo, cookie: c.tablet, tecnico: c.tecnico });
const doEscritorio = (metodo, caminho, corpo) => chamar(metodo, caminho, { corpo, cookie: admin() });
const mudar = (corpo, id = tabletId) => chamar("PATCH", `/api/tablets/${id}`, { corpo, cookie: admin() });
const enviar = (id) => env.DB.prepare("UPDATE relatorios SET status = 'enviado' WHERE id = ?").bind(id).run();

const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 16, 74, 70, 73, 70, 0, 1]);
function enviarFoto(relatorioId, idLocal) {
  const form = new FormData();
  form.append("arquivo", new File([JPEG], "foto", { type: "image/jpeg" }));
  form.append("etapa", "chegada");
  if (idLocal) form.append("id_local", idLocal);
  return chamar("POST", `/api/relatorios/${relatorioId}/fotos`, { form, cookie: c.tablet, tecnico: c.tecnico });
}

/** Cria um relatório com uma peça, uma hora e uma foto, todos com id_local (como a fila do tablet). */
async function relatorioComTudo(sufixo) {
  const corpo = { equipamento_id: c.equipamentoId, numero_os: `OS-${sufixo}`, id_local: `relatorio-${sufixo}` };
  const peca = { descricao: "Rolamento 6205", quantidade: 2, situacao: "trocada", id_local: `peca-${sufixo}` };
  const hora = { tecnico_id: c.tecnico, data: "2026-11-27", horas: 1.5, id_local: `hora-${sufixo}` };
  const rel = (await doTablet("POST", "/api/relatorios", corpo)).dados;
  const p = (await doTablet("POST", `/api/relatorios/${rel.id}/pecas`, peca)).dados;
  const h = (await doTablet("POST", `/api/relatorios/${rel.id}/horas`, hora)).dados;
  const f = (await enviarFoto(rel.id, `foto-${sufixo}`)).dados;
  // Reenvio de cada criação, como a fila faz quando a resposta se perde.
  const reenviar = {
    relatorio: () => doTablet("POST", "/api/relatorios", corpo),
    peca: () => doTablet("POST", `/api/relatorios/${rel.id}/pecas`, peca),
    hora: () => doTablet("POST", `/api/relatorios/${rel.id}/horas`, hora),
    foto: () => enviarFoto(rel.id, `foto-${sufixo}`),
  };
  return { rel, ids: { relatorio: rel.id, peca: p.id, hora: h.id, foto: f.id }, reenviar };
}

describe("permissões do tablet", () => {
  it("GET /api/tablets traz as três permissões liberadas num tablet novo", async () => {
    const { dados } = await doEscritorio("GET", "/api/tablets");
    expect(dados[0].permissoes).toEqual(TODAS);
    expect(dados[0]).not.toHaveProperty("pode_ver_historico");
  });

  it("o admin grava a mudança e o GET seguinte mostra o valor novo", async () => {
    const r = await mudar({ ver_historico: false });
    expect(r.status).toBe(200);
    expect(r.dados).toEqual({ id: tabletId, nome: "Tablet 1", permissoes: { ...TODAS, ver_historico: false } });
    const { dados } = await doEscritorio("GET", "/api/tablets");
    expect(dados[0].permissoes).toEqual({ ...TODAS, ver_historico: false });
  });

  it("a equipe e o próprio tablet não mudam permissões (403)", async () => {
    const equipe = (await entrarEscritorio({ nome: "Bia", email: "bia@atraseven.com.br", papel: "equipe" })).cookie;
    expect((await chamar("PATCH", `/api/tablets/${tabletId}`, { corpo: { ver_historico: false }, cookie: equipe })).status).toBe(403);
    expect((await doTablet("PATCH", `/api/tablets/${tabletId}`, { ver_historico: false })).status).toBe(403);
    expect((await doEscritorio("GET", "/api/tablets")).dados[0].permissoes).toEqual(TODAS);
  });

  it("corpo vazio, chave desconhecida e valor em texto são 400; inexistente 404; revogado 409", async () => {
    expect((await mudar({})).status).toBe(400);
    expect((await mudar({ voar: true })).status).toBe(400);
    const texto = await mudar({ ver_historico: "false" });
    expect(texto.status).toBe(400);
    expect(texto.dados.campos).toHaveProperty("ver_historico");
    expect((await mudar({ ver_historico: false }, 999)).status).toBe(404);
    await doEscritorio("POST", `/api/tablets/${tabletId}/revogar`);
    const r = await mudar({ ver_historico: false });
    expect(r.status).toBe(409);
    expect(r.dados.codigo).toBe("tablet_revogado");
  });

  it("sem cadastrar_clientes, o tablet leva 403 e o escritório continua cadastrando", async () => {
    await mudar({ cadastrar_clientes: false });
    const r = await doTablet("POST", "/api/clientes", { nome: "Novo" });
    expect(r.status).toBe(403);
    expect(r.dados).toMatchObject({ codigo: "sem_permissao", erro: NEGADO.cadastrar_clientes });
    expect((await doEscritorio("POST", "/api/clientes", { nome: "Novo" })).status).toBe(201);
  });

  it("sem cadastrar_equipamentos, o tablet leva 403 e o escritório continua cadastrando", async () => {
    await mudar({ cadastrar_equipamentos: false });
    const corpo = { cliente_id: c.clienteId, tipo_id: c.tipoId };
    const r = await doTablet("POST", "/api/equipamentos", corpo);
    expect(r.status).toBe(403);
    expect(r.dados).toMatchObject({ codigo: "sem_permissao", erro: NEGADO.cadastrar_equipamentos });
    expect((await doEscritorio("POST", "/api/equipamentos", corpo)).status).toBe(201);
  });

  it("sem ver_historico, o tablet só vê o que está em andamento", async () => {
    const aberto = await novoRelatorio(c, "OS-A");
    const outro = await novoRelatorio(c, "OS-B");
    await env.DB.prepare("UPDATE relatorios SET status = 'enviado' WHERE id = ?").bind(outro.id).run();
    await mudar({ ver_historico: false });

    const hist = await doTablet("GET", `/api/equipamentos/${c.equipamentoId}/historico`);
    expect(hist.status).toBe(403);
    expect(hist.dados).toMatchObject({ codigo: "sem_permissao", erro: NEGADO.ver_historico });
    expect((await doEscritorio("GET", `/api/equipamentos/${c.equipamentoId}/historico`)).status).toBe(200);

    expect((await doTablet("GET", `/api/relatorios/${outro.id}`)).status).toBe(403);
    expect((await doTablet("GET", `/api/relatorios/${aberto.id}`)).status).toBe(200);
    expect((await doEscritorio("GET", `/api/relatorios/${outro.id}`)).status).toBe(200);

    const enviados = await doTablet("GET", "/api/relatorios?status=enviado");
    expect(enviados.dados.relatorios).toEqual([]);
    expect(enviados.dados.total).toBe(0);
    const todos = await doTablet("GET", "/api/relatorios");
    expect(todos.dados.relatorios.map((r) => r.id)).toEqual([aberto.id]);
    expect((await doEscritorio("GET", "/api/relatorios")).dados.total).toBe(2);
  });

  it("a mudança vale na sessão que já existe, sem novo login", async () => {
    expect((await doTablet("POST", "/api/clientes", { nome: "Um" })).status).toBe(201);
    await mudar({ cadastrar_clientes: false });
    expect((await doTablet("POST", "/api/clientes", { nome: "Dois" })).status).toBe(403);
    await mudar({ cadastrar_clientes: true });
    expect((await doTablet("POST", "/api/clientes", { nome: "Três" })).status).toBe(201);
  });

  it("GET /api/sessao do tablet traz as permissões", async () => {
    await mudar({ cadastrar_equipamentos: false });
    const { dados } = await doTablet("GET", "/api/sessao");
    expect(dados).toEqual({ papel: "tablet", nome: "Tablet 1", permissoes: { ...TODAS, cadastrar_equipamentos: false } });
  });

  it("o tablet não edita cliente nem equipamento (403, mesmo com tudo liberado)", async () => {
    expect((await doTablet("PATCH", `/api/clientes/${c.clienteId}`, { cidade: "X" })).status).toBe(403);
    expect((await doTablet("PATCH", `/api/equipamentos/${c.equipamentoId}`, { tag: "X" })).status).toBe(403);
    expect((await doEscritorio("PATCH", `/api/clientes/${c.clienteId}`, { cidade: "X" })).status).toBe(200);
    expect((await doEscritorio("PATCH", `/api/equipamentos/${c.equipamentoId}`, { tag: "X" })).status).toBe(200);
  });

  it("sem ver_historico, a foto de relatório enviado é 403; a de relatório em andamento sai normal", async () => {
    const aberto = await novoRelatorio(c, "OS-A");
    const outro = await novoRelatorio(c, "OS-B");
    const fotoAberto = (await enviarFoto(aberto.id)).dados;
    const fotoEnviado = (await enviarFoto(outro.id)).dados;
    await enviar(outro.id);
    await mudar({ ver_historico: false });

    const negada = await doTablet("GET", fotoEnviado.url);
    expect(negada.status).toBe(403);
    expect(negada.dados).toMatchObject({ codigo: "sem_permissao", erro: NEGADO.ver_historico });
    expect((await doTablet("GET", fotoAberto.url)).status).toBe(200);
    expect((await doEscritorio("GET", fotoEnviado.url)).status).toBe(200);

    await mudar({ ver_historico: true });
    expect((await doTablet("GET", fotoEnviado.url)).status).toBe(200);
  });

  it("sem ver_historico, o reenvio de algo de relatório já enviado devolve só { id, status }", async () => {
    const { ids, reenviar } = await relatorioComTudo("0001");
    await enviar(ids.relatorio);
    await mudar({ ver_historico: false });
    for (const [tipo, reenvio] of Object.entries(reenviar)) {
      const r = await reenvio();
      expect(r.status, tipo).toBe(200);
      expect(r.dados, tipo).toEqual({ id: ids[tipo], status: "enviado" });
    }
    // O reenvio continua sem duplicar nada.
    for (const tabela of ["relatorios", "pecas", "horas", "fotos"]) {
      expect((await env.DB.prepare(`SELECT COUNT(*) AS n FROM ${tabela}`).first()).n, tabela).toBe(1);
    }
  });

  it("com ver_historico, ou com o relatório em andamento, o reenvio devolve o registro completo", async () => {
    const enviado = await relatorioComTudo("0002");
    await enviar(enviado.ids.relatorio);
    const comPermissao = await enviado.reenviar.relatorio();
    expect(comPermissao.dados).toMatchObject({ id: enviado.ids.relatorio, status: "enviado", numero_os: "OS-0002" });
    expect(comPermissao.dados.itens).toHaveLength(3);
    expect((await enviado.reenviar.peca()).dados).toMatchObject({ id: enviado.ids.peca, descricao: "Rolamento 6205" });

    await mudar({ ver_historico: false });
    const aberto = await relatorioComTudo("0003");
    const rel = await aberto.reenviar.relatorio();
    expect(rel.dados).toMatchObject({ id: aberto.ids.relatorio, status: "em_andamento", numero_os: "OS-0003" });
    expect(rel.dados.itens).toHaveLength(3);
    expect((await aberto.reenviar.peca()).dados).toMatchObject({ id: aberto.ids.peca, descricao: "Rolamento 6205" });
    expect((await aberto.reenviar.hora()).dados).toMatchObject({ id: aberto.ids.hora, horas: 1.5 });
    expect((await aberto.reenviar.foto()).dados).toMatchObject({ id: aberto.ids.foto, url: `/api/fotos/${aberto.ids.foto}` });
  });
});
