import { env } from "cloudflare:test";
import { describe, it, expect, beforeEach } from "vitest";
import { chamar, entrarEscritorio, ativarTablet, criarTecnico } from "./ajuda.js";

let tablet;
let escritorio;
let tecnico;
beforeEach(async () => {
  escritorio = (await entrarEscritorio()).cookie;
  tablet = await ativarTablet(escritorio);
  tecnico = await criarTecnico();
});

const agora = () => new Date().toISOString();
async function criarTipo(nome = "Coroa e sem-fim", ativo = 1) {
  return (await env.DB.prepare("INSERT INTO tipos_redutor (nome, ativo, criado_em) VALUES (?, ?, ?) RETURNING id").bind(nome, ativo, agora()).first()).id;
}

describe("clientes", () => {
  it("o tablet cadastra cliente; nome é obrigatório", async () => {
    const r = await chamar("POST", "/api/clientes", { corpo: { nome: " Mineradora Alfa ", cidade: "Itabira" }, cookie: tablet, tecnico });
    expect(r.status).toBe(201);
    expect(r.dados).toMatchObject({ nome: "Mineradora Alfa", cidade: "Itabira", cnpj: null, contato: null });
    const sem = await chamar("POST", "/api/clientes", { corpo: { cidade: "X" }, cookie: tablet, tecnico });
    expect(sem.dados.campos).toEqual({ nome: "obrigatório" });
  });

  it("busca por nome, cidade ou CNPJ, tratando % como texto", async () => {
    for (const nome of ["Siderúrgica Beta", "Alimentos 100% Gama", "Mineradora Alfa"]) {
      await chamar("POST", "/api/clientes", { corpo: { nome }, cookie: tablet, tecnico });
    }
    const todos = await chamar("GET", "/api/clientes", { cookie: escritorio });
    expect(todos.dados).toMatchObject({ total: 3, pagina: 1, por_pagina: 50 });
    expect(todos.dados.clientes.map((c) => c.nome)).toEqual(["Alimentos 100% Gama", "Mineradora Alfa", "Siderúrgica Beta"]);
    const pct = await chamar("GET", "/api/clientes?q=100%25", { cookie: tablet, tecnico });
    expect(pct.dados.clientes.map((c) => c.nome)).toEqual(["Alimentos 100% Gama"]);
    const parte = await chamar("GET", "/api/clientes?q=mineradora", { cookie: tablet, tecnico });
    expect(parte.dados.clientes).toHaveLength(1);
  });

  it("PATCH parcial mantém os outros campos; inexistente é 404", async () => {
    const { dados: c } = await chamar("POST", "/api/clientes", { corpo: { nome: "Alfa", cidade: "Itabira" }, cookie: tablet, tecnico });
    const r = await chamar("PATCH", `/api/clientes/${c.id}`, { corpo: { contato: "Pedro (31) 9999-0000" }, cookie: escritorio });
    expect(r.dados).toMatchObject({ nome: "Alfa", cidade: "Itabira", contato: "Pedro (31) 9999-0000" });
    expect((await chamar("GET", `/api/clientes/${c.id}`, { cookie: tablet, tecnico })).dados.contato).toBe("Pedro (31) 9999-0000");
    expect((await chamar("GET", "/api/clientes/999", { cookie: tablet, tecnico })).status).toBe(404);
    expect((await chamar("PATCH", `/api/clientes/${c.id}`, { corpo: {}, cookie: tablet, tecnico })).status).toBe(400);
  });
});

describe("equipamentos", () => {
  it("cadastra com tipo ativo e devolve nomes do cliente e do tipo", async () => {
    const tipoId = await criarTipo();
    const { dados: c } = await chamar("POST", "/api/clientes", { corpo: { nome: "Alfa" }, cookie: tablet, tecnico });
    const r = await chamar("POST", "/api/equipamentos", {
      corpo: { cliente_id: c.id, tipo_id: tipoId, fabricante: "SEW", modelo: "S67", numero_serie: "SN-1", tag: "TR-01" },
      cookie: tablet, tecnico,
    });
    expect(r.status).toBe(201);
    expect(r.dados).toMatchObject({ cliente_nome: "Alfa", tipo_nome: "Coroa e sem-fim", tag: "TR-01" });
    const lista = await chamar("GET", `/api/equipamentos?cliente_id=${c.id}`, { cookie: escritorio });
    expect(lista.dados).toHaveLength(1);
  });

  it("recusa cliente inexistente e tipo inativo; lista exige cliente_id", async () => {
    const inativo = await criarTipo("Antigo", 0);
    const { dados: c } = await chamar("POST", "/api/clientes", { corpo: { nome: "Alfa" }, cookie: tablet, tecnico });
    const semCliente = await chamar("POST", "/api/equipamentos", { corpo: { cliente_id: 999, tipo_id: inativo }, cookie: tablet, tecnico });
    expect(semCliente.dados.campos).toEqual({ cliente_id: "cliente não encontrado" });
    const tipoInativo = await chamar("POST", "/api/equipamentos", { corpo: { cliente_id: c.id, tipo_id: inativo }, cookie: tablet, tecnico });
    expect(tipoInativo.dados.campos).toEqual({ tipo_id: "tipo de redutor não encontrado ou inativo" });
    const lista = await chamar("GET", "/api/equipamentos", { cookie: tablet, tecnico });
    expect(lista.dados.campos).toEqual({ cliente_id: "obrigatório" });
  });

  it("PATCH altera campos e tipo; GET de inexistente é 404", async () => {
    const t1 = await criarTipo("T1");
    const t2 = await criarTipo("T2");
    const { dados: c } = await chamar("POST", "/api/clientes", { corpo: { nome: "Alfa" }, cookie: tablet, tecnico });
    const { dados: e } = await chamar("POST", "/api/equipamentos", { corpo: { cliente_id: c.id, tipo_id: t1 }, cookie: tablet, tecnico });
    const r = await chamar("PATCH", `/api/equipamentos/${e.id}`, { corpo: { tipo_id: t2, tag: "TR-9" }, cookie: tablet, tecnico });
    expect(r.dados).toMatchObject({ tipo_nome: "T2", tag: "TR-9" });
    expect((await chamar("GET", "/api/equipamentos/999", { cookie: tablet, tecnico })).status).toBe(404);
  });

  it("histórico lista os relatórios do equipamento, do mais novo ao mais antigo", async () => {
    const tipoId = await criarTipo();
    const { dados: c } = await chamar("POST", "/api/clientes", { corpo: { nome: "Alfa" }, cookie: tablet, tecnico });
    const { dados: e } = await chamar("POST", "/api/equipamentos", { corpo: { cliente_id: c.id, tipo_id: tipoId }, cookie: tablet, tecnico });
    for (const [os, quando] of [["OS-1", "2026-01-10T12:00:00.000Z"], ["OS-2", "2026-06-10T12:00:00.000Z"]]) {
      await env.DB.prepare(
        "INSERT INTO relatorios (numero_os, equipamento_id, tipo_id, criado_por, criado_em, atualizado_em) VALUES (?, ?, ?, ?, ?, ?)"
      ).bind(os, e.id, tipoId, tecnico, quando, quando).run();
    }
    const h = await chamar("GET", `/api/equipamentos/${e.id}/historico`, { cookie: tablet, tecnico });
    expect(h.dados.map((r) => r.numero_os)).toEqual(["OS-2", "OS-1"]);
    expect(h.dados[0]).toMatchObject({ status: "em_andamento", enviado_em: null });
    expect((await chamar("GET", "/api/equipamentos/999/historico", { cookie: tablet, tecnico })).status).toBe(404);
  });
});
