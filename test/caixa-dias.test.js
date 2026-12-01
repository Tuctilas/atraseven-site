/**
 * caixa-dias.test.js | Abertura e fechamento do caixa por dia: o esperado
 * vem do saldo, o contado vem do admin, e a diferença fica gravada. Dia
 * esquecido aberto, reabertura só do último e histórico.
 */
import { env } from "cloudflare:test";
import { describe, it, expect, beforeEach } from "vitest";
import { chamar, entrarEscritorio } from "./ajuda.js";
import { hojeBrasilia, somarDias } from "../servidor/caixa-regras.js";

let admin;
let adminId;
beforeEach(async () => {
  const a = await entrarEscritorio();
  admin = a.cookie;
  adminId = a.id;
});

const abrir = (contado) => chamar("POST", "/api/caixa/dia/abrir", { corpo: { contado }, cookie: admin });
const fechar = (contado) => chamar("POST", "/api/caixa/dia/fechar", { corpo: { contado }, cookie: admin });
const reabrir = (id) => chamar("POST", `/api/caixa/dias/${id}/reabrir`, { corpo: {}, cookie: admin });
const agora = () => new Date().toISOString();

/** Lançamento pago gravado direto no banco (os de lançamentos usam a API). */
async function pago(tipo, valor, diaId) {
  const cat = await env.DB.prepare("SELECT id FROM caixa_categorias WHERE tipo = ? LIMIT 1").bind(tipo).first();
  const hoje = hojeBrasilia();
  await env.DB.prepare(
    "INSERT INTO caixa_lancamentos (tipo, descricao, valor, categoria_id, vencimento, situacao, pago_em, dia_id, criado_por, criado_em, atualizado_em) VALUES (?, 'teste', ?, ?, ?, 'pago', ?, ?, ?, ?, ?)"
  ).bind(tipo, valor, cat.id, hoje, hoje, diaId, adminId, agora(), agora()).run();
}

/** Dia de outra data gravado direto no banco (aberto ou fechado). */
async function diaAntigo(data, { fechado }) {
  const linha = await env.DB.prepare(
    "INSERT INTO caixa_dias (data, abertura_esperado, abertura_contado, aberto_por, aberto_em, fechamento_esperado, fechamento_contado, fechado_por, fechado_em) VALUES (?, 0, 0, ?, ?, ?, ?, ?, ?) RETURNING id"
  ).bind(data, adminId, agora(), fechado ? 0 : null, fechado ? 0 : null, fechado ? adminId : null, fechado ? agora() : null).first();
  return linha.id;
}

describe("caixa: dias", () => {
  it("sem nenhum dia: traz hoje, saldo zero e dia nulo", async () => {
    const r = await chamar("GET", "/api/caixa/dia", { cookie: admin });
    expect(r.status).toBe(200);
    expect(r.dados).toEqual({ hoje: hojeBrasilia(), saldo: 0, dia: null });
  });

  it("abrir grava o esperado (o saldo) e o contado, com a diferença; abrir de novo é 409", async () => {
    const r = await abrir(5000);
    expect(r.status).toBe(201);
    expect(r.dados).toMatchObject({
      data: hojeBrasilia(), abertura_esperado: 0, abertura_contado: 5000, abertura_diferenca: 5000,
      aberto_por_nome: "Ana Escritório", fechado_em: null, fechamento_diferenca: null, reaberturas: 0,
    });
    expect((await chamar("GET", "/api/caixa/dia", { cookie: admin })).dados.dia.id).toBe(r.dados.id);
    const deNovo = await abrir(5000);
    expect(deNovo.status).toBe(409);
    expect(deNovo.dados.codigo).toBe("dia_ja_aberto");
  });

  it("fechar calcula o esperado pelo saldo e grava a diferença; sem dia aberto é 409", async () => {
    const semDia = await fechar(0);
    expect(semDia.status).toBe(409);
    expect(semDia.dados.codigo).toBe("sem_dia_aberto");

    const dia = (await abrir(0)).dados;
    await pago("entrada", 20000, dia.id);
    await pago("saida", 5000, dia.id);
    const r = await fechar(14000);
    expect(r.status).toBe(200);
    expect(r.dados).toMatchObject({ fechamento_esperado: 15000, fechamento_contado: 14000, fechamento_diferenca: -1000, fechado_por_nome: "Ana Escritório" });
    expect(r.dados.fechado_em).not.toBe(null);

    const hojeDeNovo = await abrir(0);
    expect(hojeDeNovo.status).toBe(409);
    expect(hojeDeNovo.dados.codigo).toBe("dia_ja_fechado");
    expect((await chamar("GET", "/api/caixa/dia", { cookie: admin })).dados).toMatchObject({ saldo: 15000, dia: { id: dia.id } });
  });

  it("dia anterior esquecido aberto: não abre hoje, mas fecha aquele dia", async () => {
    const ontem = somarDias(hojeBrasilia(), -1);
    await diaAntigo(ontem, { fechado: false });
    const r = await abrir(0);
    expect(r.status).toBe(409);
    expect(r.dados.codigo).toBe("dia_anterior_aberto");
    expect(r.dados.erro).toContain(ontem.split("-").reverse().join("/"));
    const fechou = await fechar(0);
    expect(fechou.status).toBe(200);
    expect(fechou.dados.data).toBe(ontem);
    expect((await abrir(0)).status).toBe(201);
  });

  it("reabrir: só o mais recente e só fechado; conta as reaberturas e registra", async () => {
    const ontemId = await diaAntigo(somarDias(hojeBrasilia(), -1), { fechado: true });
    const hoje = (await abrir(0)).dados;
    expect((await reabrir(ontemId)).dados.codigo).toBe("nao_e_o_ultimo_dia");
    expect((await reabrir(hoje.id)).dados.codigo).toBe("dia_ja_aberto");
    await fechar(0);
    const r = await reabrir(hoje.id);
    expect(r.status).toBe(200);
    expect(r.dados).toMatchObject({ fechado_em: null, fechamento_contado: null, fechamento_diferenca: null, reaberturas: 1 });
    expect((await reabrir(9999)).status).toBe(404);
    const { results } = await env.DB.prepare("SELECT acao FROM caixa_eventos WHERE alvo = 'dia' AND alvo_id = ? ORDER BY id").bind(hoje.id).all();
    expect(results.map((e) => e.acao)).toEqual(["aberto", "fechado", "reaberto"]);
  });

  it("contado inválido é 400", async () => {
    for (const contado of [-1, "10", 1.5, undefined]) {
      const r = await abrir(contado);
      expect(r.status, String(contado)).toBe(400);
      expect(r.dados.campos).toHaveProperty("contado");
    }
  });

  it("histórico: o mais recente primeiro, com o total", async () => {
    await diaAntigo(somarDias(hojeBrasilia(), -1), { fechado: true });
    await abrir(0);
    const r = await chamar("GET", "/api/caixa/dias", { cookie: admin });
    expect(r.dados.total).toBe(2);
    expect(r.dados.por_pagina).toBe(30);
    expect(r.dados.dias.map((d) => d.data)).toEqual([hojeBrasilia(), somarDias(hojeBrasilia(), -1)]);
  });
});
