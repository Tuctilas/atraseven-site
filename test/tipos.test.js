import { describe, it, expect, beforeEach } from "vitest";
import { chamar, entrarEscritorio, ativarTablet } from "./ajuda.js";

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
