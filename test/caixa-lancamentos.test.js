/**
 * caixa-lancamentos.test.js | Entradas e saídas: criar (a vencer ou já
 * pago), validar, dar baixa, estornar, editar, excluir, a trava do dia
 * fechado e a lista com filtros e totais.
 */
import { env } from "cloudflare:test";
import { describe, it, expect, beforeEach } from "vitest";
import { chamar, entrarEscritorio } from "./ajuda.js";
import { hojeBrasilia, somarDias } from "../servidor/caixa-regras.js";

let admin;
let cat;
beforeEach(async () => {
  admin = (await entrarEscritorio()).cookie;
  const { results } = await env.DB.prepare("SELECT id, nome, tipo FROM caixa_categorias").all();
  const id = (nome, tipo) => results.find((c) => c.nome === nome && c.tipo === tipo).id;
  cat = { servico: id("Serviço/Manutenção", "entrada"), pecas: id("Peças e material", "saida"), aluguel: id("Aluguel", "saida") };
});

const hoje = () => hojeBrasilia();
const criar = (corpo) => chamar("POST", "/api/caixa/lancamentos", { corpo, cookie: admin });
const entrada = (extra = {}) => criar({ tipo: "entrada", descricao: "Revisão do redutor", valor: 150000, categoria_id: cat.servico, ...extra });
const saida = (extra = {}) => criar({ tipo: "saida", descricao: "Rolamentos", valor: 30000, categoria_id: cat.pecas, ...extra });
const editar = (id, corpo) => chamar("PATCH", `/api/caixa/lancamentos/${id}`, { corpo, cookie: admin });
const excluir = (id) => chamar("DELETE", `/api/caixa/lancamentos/${id}`, { cookie: admin });
const acao = (id, qual) => chamar("POST", `/api/caixa/lancamentos/${id}/${qual}`, { corpo: {}, cookie: admin });
const abrir = () => chamar("POST", "/api/caixa/dia/abrir", { corpo: { contado: 0 }, cookie: admin });
const fechar = (contado) => chamar("POST", "/api/caixa/dia/fechar", { corpo: { contado }, cookie: admin });
const listar = async (busca = "") => (await chamar("GET", `/api/caixa/lancamentos${busca}`, { cookie: admin })).dados;
const novoCliente = async () =>
  (await chamar("POST", "/api/clientes", { corpo: { nome: "Mineradora Alfa", cnpj: "00.000.000/0001-00" }, cookie: admin })).dados.id;

describe("caixa: lançamentos", () => {
  it("cria a vencer (vencimento padrão: hoje) com categoria e cliente", async () => {
    const clienteId = await novoCliente();
    const r = await entrada({ cliente_id: clienteId, forma: "pix", observacao: "Metade na entrega" });
    expect(r.status).toBe(201);
    expect(r.dados).toMatchObject({
      tipo: "entrada", descricao: "Revisão do redutor", valor: 150000, categoria_nome: "Serviço/Manutenção",
      cliente_id: clienteId, cliente_nome: "Mineradora Alfa", cliente_cnpj: "00.000.000/0001-00", forma: "pix",
      vencimento: hoje(), situacao: "a_vencer", situacao_visivel: "a_vencer", pago_em: null, dia_id: null,
      travado: false, observacao: "Metade na entrega",
    });
    expect(r.dados).not.toHaveProperty("dia_fechado_em");
  });

  it("validação: valor, categoria, cliente, forma, data e pago", async () => {
    const casos = [
      [{ valor: 0 }, "valor"],
      [{ valor: 10.5 }, "valor"],
      [{ categoria_id: cat.pecas }, "categoria_id"],
      [{ categoria_id: 99999 }, "categoria_id"],
      [{ cliente_id: 99999 }, "cliente_id"],
      [{ forma: "cheque" }, "forma"],
      [{ vencimento: "2026-02-30" }, "vencimento"],
      [{ pago: "sim" }, "pago"],
      [{ descricao: "" }, "descricao"],
      [{ tipo: "troca" }, "tipo"],
    ];
    for (const [extra, campo] of casos) {
      const r = await entrada(extra);
      expect(r.status, JSON.stringify(extra)).toBe(400);
      expect(r.dados.campos, JSON.stringify(extra)).toHaveProperty(campo);
    }
    await env.DB.prepare("UPDATE caixa_categorias SET ativo = 0 WHERE id = ?").bind(cat.servico).run();
    expect((await entrada()).dados.campos).toEqual({ categoria_id: "categoria desativada" });
  });

  it("pago na criação exige o caixa de hoje aberto", async () => {
    const semDia = await entrada({ pago: true });
    expect(semDia.status).toBe(409);
    expect(semDia.dados.codigo).toBe("sem_dia_aberto");
    const dia = (await abrir()).dados;
    const r = await entrada({ pago: true });
    expect(r.status).toBe(201);
    expect(r.dados).toMatchObject({ situacao: "pago", situacao_visivel: "pago", pago_em: hoje(), dia_id: dia.id, travado: false });
  });

  it("baixa e estorno", async () => {
    const l = (await entrada()).dados;
    expect((await acao(l.id, "baixa")).dados.codigo).toBe("sem_dia_aberto");
    await abrir();
    const paga = await acao(l.id, "baixa");
    expect(paga.status).toBe(200);
    expect(paga.dados).toMatchObject({ situacao: "pago", pago_em: hoje() });
    expect((await acao(l.id, "baixa")).dados.codigo).toBe("ja_pago");
    const estornada = await acao(l.id, "estorno");
    expect(estornada.dados).toMatchObject({ situacao: "a_vencer", pago_em: null, dia_id: null });
    expect((await acao(l.id, "estorno")).dados.codigo).toBe("nao_pago");
    expect((await acao(9999, "baixa")).status).toBe(404);
  });

  it("pago: muda descrição, mas não valor nem tipo, e só exclui depois de estornar", async () => {
    await abrir();
    const l = (await entrada({ pago: true })).dados;
    expect((await editar(l.id, { descricao: "Revisão completa" })).dados.descricao).toBe("Revisão completa");
    expect((await editar(l.id, { valor: 1 })).dados.codigo).toBe("ja_pago");
    expect((await editar(l.id, { tipo: "saida", categoria_id: cat.pecas })).dados.codigo).toBe("ja_pago");
    expect((await excluir(l.id)).dados.codigo).toBe("ja_pago");
    await acao(l.id, "estorno");
    expect((await editar(l.id, { valor: 2000 })).dados.valor).toBe(2000);
    expect((await excluir(l.id)).dados).toEqual({ ok: true });
    expect(await env.DB.prepare("SELECT id FROM caixa_lancamentos WHERE id = ?").bind(l.id).first()).toBe(null);
  });

  it("dia fechado trava o que foi pago nele; reabrir o dia destrava", async () => {
    const dia = (await abrir()).dados;
    const l = (await entrada({ pago: true })).dados;
    await fechar(150000);
    const travado = (await listar()).lancamentos.find((x) => x.id === l.id);
    expect(travado.travado).toBe(true);
    expect((await editar(l.id, { descricao: "x" })).dados.codigo).toBe("dia_fechado");
    expect((await acao(l.id, "estorno")).dados.codigo).toBe("dia_fechado");
    expect((await excluir(l.id)).dados.codigo).toBe("dia_fechado");
    await chamar("POST", `/api/caixa/dias/${dia.id}/reabrir`, { corpo: {}, cookie: admin });
    expect((await editar(l.id, { descricao: "x" })).status).toBe(200);
  });

  it("a vencer: edita, troca de tipo com categoria do novo tipo, tira o cliente e exclui; tudo fica registrado", async () => {
    const clienteId = await novoCliente();
    const l = (await entrada({ cliente_id: clienteId })).dados;
    expect((await editar(l.id, { tipo: "saida" })).dados.campos).toEqual({ categoria_id: "categoria de entrada" });
    const trocada = await editar(l.id, { tipo: "saida", categoria_id: cat.pecas, valor: 9900 });
    expect(trocada.dados).toMatchObject({ tipo: "saida", categoria_nome: "Peças e material", valor: 9900 });
    expect((await editar(l.id, { cliente_id: null })).dados.cliente_nome).toBe(null);
    expect((await editar(l.id, {})).status).toBe(400);
    await excluir(l.id);
    const { results } = await env.DB.prepare("SELECT acao, detalhe FROM caixa_eventos WHERE alvo = 'lancamento' AND alvo_id = ? ORDER BY id").bind(l.id).all();
    expect(results.map((e) => e.acao)).toEqual(["criado", "editado", "editado", "excluido"]);
    expect(results[1].detalhe).toBe("R$ 1.500,00 → R$ 99,00");
  });

  it("lista: período (padrão: o mês atual), filtros, totais e ordem", async () => {
    const clienteId = await novoCliente();
    const h = hoje();
    await entrada({ valor: 1000, vencimento: h, cliente_id: clienteId });
    await saida({ valor: 300, vencimento: h });
    await entrada({ valor: 500, vencimento: somarDias(h, -1), descricao: "Atrasada" });
    await entrada({ valor: 700, vencimento: somarDias(h, 10), descricao: "Futura" });
    const periodo = `de=${somarDias(h, -40)}&ate=${somarDias(h, 40)}`;

    const tudo = await listar(`?${periodo}`);
    expect(tudo.total).toBe(4);
    expect(tudo.totais).toEqual({ entradas: 2200, saidas: 300 });
    expect(tudo.lancamentos[0].descricao).toBe("Futura");

    expect((await listar(`?${periodo}&situacao=vencido`)).lancamentos.map((l) => l.valor)).toEqual([500]);
    expect((await listar(`?${periodo}&situacao=a_vencer`)).total).toBe(3);
    expect((await listar(`?${periodo}&situacao=pago`)).total).toBe(0);
    expect((await listar(`?${periodo}&tipo=saida`)).total).toBe(1);
    expect((await listar(`?${periodo}&categoria=${cat.pecas}`)).total).toBe(1);
    expect((await listar(`?${periodo}&cliente=${clienteId}`)).lancamentos.map((l) => l.valor)).toEqual([1000]);

    const padrao = await listar();
    expect(padrao.de).toBe(`${h.slice(0, 7)}-01`);
    expect(padrao.por_pagina).toBe(50);

    for (const busca of ["?situacao=xyz", "?cliente=abc", "?de=2026-13-01", "?tipo=troca"]) {
      expect((await chamar("GET", `/api/caixa/lancamentos${busca}`, { cookie: admin })).status, busca).toBe(400);
    }
  });
});
