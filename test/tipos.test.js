import { describe, it, expect, beforeEach } from "vitest";
import { env } from "cloudflare:test";
import { chamar, entrarEscritorio, ativarTablet, criarTecnico } from "./ajuda.js";
import { novoRelatorio } from "./cenario.js";

let cookie;
beforeEach(async () => {
  cookie = (await entrarEscritorio()).cookie;
});

const criarTipo = async (nome = "Coroa e sem-fim") => (await chamar("POST", "/api/tipos", { corpo: { nome }, cookie })).dados;
const criarItem = (tipoId, corpo) => chamar("POST", `/api/tipos/${tipoId}/itens`, { corpo, cookie });

describe("tipos de redutor", () => {
  it("cria tipo e recusa nome repetido sem diferenciar maiúsculas", async () => {
    const t = await criarTipo();
    expect(t).toMatchObject({ nome: "Coroa e sem-fim", ativo: true });
    const repetido = await chamar("POST", "/api/tipos", { corpo: { nome: "COROA E SEM-FIM" }, cookie });
    expect(repetido.status).toBe(409);
    expect(repetido.dados.erro).toBe("Já existe um tipo com este nome.");
  });

  it("o tablet vê só tipos ativos e não cria", async () => {
    const a = await criarTipo("Helicoidal");
    const b = await criarTipo("Planetário");
    await chamar("PATCH", `/api/tipos/${b.id}`, { corpo: { ativo: false }, cookie });
    const tablet = await ativarTablet(cookie);
    const lista = await chamar("GET", "/api/tipos", { cookie: tablet });
    // A migração 0008 já traz o tipo "Laudo completo de redutor" (ativo).
    const doTablet = lista.dados.map((t) => t.id);
    expect(doTablet).toContain(a.id);
    expect(doTablet).not.toContain(b.id);
    const doEscritorio = (await chamar("GET", "/api/tipos", { cookie })).dados.map((t) => t.id);
    expect(doEscritorio).toEqual(expect.arrayContaining([a.id, b.id]));
    expect(doEscritorio).toHaveLength(doTablet.length + 1);
    expect((await chamar("POST", "/api/tipos", { corpo: { nome: "X" }, cookie: tablet })).status).toBe(403);
  });

  it("renomear para nome de outro tipo é 409", async () => {
    await criarTipo("A");
    const b = await criarTipo("B");
    expect((await chamar("PATCH", `/api/tipos/${b.id}`, { corpo: { nome: "a" }, cookie })).status).toBe(409);
  });
});

describe("itens de checklist", () => {
  it("adiciona itens com ordem crescente e GET traz todos em ordem", async () => {
    const t = await criarTipo();
    const i1 = await criarItem(t.id, { secao: "Engrenagens", rotulo: "Coroa", formato: "estado", unidade: "ignorada" });
    const i2 = await criarItem(t.id, { secao: "Engrenagens", rotulo: "Folga", formato: "medida", unidade: "mm", referencia: "0,10–0,25" });
    expect(i1.status).toBe(201);
    expect(i1.dados).toMatchObject({ ordem: 1, unidade: null, ativo: true });
    expect(i2.dados).toMatchObject({ ordem: 2, unidade: "mm", referencia: "0,10–0,25" });
    const tipo = await chamar("GET", `/api/tipos/${t.id}`, { cookie });
    expect(tipo.dados.itens.map((i) => i.rotulo)).toEqual(["Coroa", "Folga"]);
  });

  it("medida sem unidade e formato inválido são 400", async () => {
    const t = await criarTipo();
    expect((await criarItem(t.id, { secao: "S", rotulo: "R", formato: "medida" })).dados.campos).toEqual({ unidade: "obrigatória para itens de medida" });
    expect((await criarItem(t.id, { secao: "S", rotulo: "R", formato: "foto" })).dados.campos).toEqual({ formato: "deve ser um de: estado, medida, texto" });
    expect((await criarItem(999, { secao: "S", rotulo: "R", formato: "texto" })).status).toBe(404);
  });

  it("PATCH valida a combinação formato/unidade e desativa item", async () => {
    const t = await criarTipo();
    const { dados: item } = await criarItem(t.id, { secao: "S", rotulo: "R", formato: "texto" });
    expect((await chamar("PATCH", `/api/itens/${item.id}`, { corpo: { formato: "medida" }, cookie })).status).toBe(400);
    const ok = await chamar("PATCH", `/api/itens/${item.id}`, { corpo: { formato: "medida", unidade: "°C" }, cookie });
    expect(ok.dados).toMatchObject({ formato: "medida", unidade: "°C" });
    const volta = await chamar("PATCH", `/api/itens/${item.id}`, { corpo: { formato: "estado" }, cookie });
    expect(volta.dados.unidade).toBeNull();
    const off = await chamar("PATCH", `/api/itens/${item.id}`, { corpo: { ativo: false }, cookie });
    expect(off.dados.ativo).toBe(false);
  });

  it("PUT ordem reordena; lista com ids diferentes do tipo é 400", async () => {
    const t = await criarTipo();
    const ids = [];
    for (const rotulo of ["A", "B", "C"]) ids.push((await criarItem(t.id, { secao: "S", rotulo, formato: "texto" })).dados.id);
    const r = await chamar("PUT", `/api/tipos/${t.id}/ordem`, { corpo: { ids: [ids[2], ids[0], ids[1]] }, cookie });
    expect(r.dados.itens.map((i) => i.rotulo)).toEqual(["C", "A", "B"]);
    const errado = await chamar("PUT", `/api/tipos/${t.id}/ordem`, { corpo: { ids: [ids[0], ids[1]] }, cookie });
    expect(errado.dados.campos).toEqual({ ids: "deve conter exatamente os itens do tipo" });
  });
});

describe("apagar item e tipo", () => {
  /** Tipo com dois itens, um equipamento dele e um relatório aberto no tablet. */
  async function tipoEmUso() {
    const t = await criarTipo("Em uso");
    const itens = [];
    for (const rotulo of ["Coroa", "Folga"]) itens.push((await criarItem(t.id, { secao: "S", rotulo, formato: "texto" })).dados.id);
    const agora = new Date().toISOString();
    const cliente = await env.DB.prepare("INSERT INTO clientes (nome, criado_em, atualizado_em) VALUES ('Cliente', ?, ?) RETURNING id").bind(agora, agora).first();
    const equip = await env.DB.prepare("INSERT INTO equipamentos (cliente_id, tipo_id, criado_em, atualizado_em) VALUES (?, ?, ?, ?) RETURNING id")
      .bind(cliente.id, t.id, agora, agora).first();
    const c = { tipoId: t.id, itens, equipamentoId: equip.id, tablet: await ativarTablet(cookie), tecnico: await criarTecnico() };
    return { ...c, relatorio: await novoRelatorio(c) };
  }

  it("apaga o item do modelo sem mexer na cópia de um relatório já aberto", async () => {
    const c = await tipoEmUso();
    const r = await chamar("DELETE", `/api/itens/${c.itens[0]}`, { cookie });
    expect(r.status).toBe(200);
    const tipo = await chamar("GET", `/api/tipos/${c.tipoId}`, { cookie });
    expect(tipo.dados.itens.map((i) => i.id)).toEqual([c.itens[1]]);
    const copia = await env.DB.prepare("SELECT rotulo FROM relatorio_itens WHERE relatorio_id = ? ORDER BY ordem").bind(c.relatorio.id).all();
    expect(copia.results.map((i) => i.rotulo)).toEqual(["Coroa", "Folga"]);
    // A ordem continua aceitando exatamente os itens que sobraram.
    expect((await chamar("PUT", `/api/tipos/${c.tipoId}/ordem`, { corpo: { ids: [c.itens[1]] }, cookie })).status).toBe(200);
    expect((await chamar("DELETE", `/api/itens/${c.itens[0]}`, { cookie })).status).toBe(404);
  });

  it("apaga o tipo sem uso junto com os itens dele", async () => {
    const t = await criarTipo("Sem uso");
    await criarItem(t.id, { secao: "S", rotulo: "R", formato: "texto" });
    const r = await chamar("DELETE", `/api/tipos/${t.id}`, { cookie });
    expect(r.status).toBe(200);
    expect((await chamar("GET", `/api/tipos/${t.id}`, { cookie })).status).toBe(404);
    const sobra = await env.DB.prepare("SELECT COUNT(*) AS n FROM itens_checklist WHERE tipo_id = ?").bind(t.id).first();
    expect(sobra.n).toBe(0);
  });

  it("tipo com equipamento ou relatório não é apagado (409)", async () => {
    const c = await tipoEmUso();
    const r = await chamar("DELETE", `/api/tipos/${c.tipoId}`, { cookie });
    expect(r.status).toBe(409);
    expect(r.dados.codigo).toBe("tipo_em_uso");
    expect((await chamar("GET", `/api/tipos/${c.tipoId}`, { cookie })).dados.itens).toHaveLength(2);
  });

  it("o tablet não apaga item nem tipo", async () => {
    const t = await criarTipo("Do tablet");
    const { dados: item } = await criarItem(t.id, { secao: "S", rotulo: "R", formato: "texto" });
    const tablet = await ativarTablet(cookie);
    expect((await chamar("DELETE", `/api/itens/${item.id}`, { cookie: tablet })).status).toBe(403);
    expect((await chamar("DELETE", `/api/tipos/${t.id}`, { cookie: tablet })).status).toBe(403);
  });
});
