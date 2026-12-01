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

/** As ações registradas em caixa_eventos para um dia, na ordem. */
async function acoesDoDia(id) {
  const { results } = await env.DB.prepare("SELECT acao FROM caixa_eventos WHERE alvo = 'dia' AND alvo_id = ? ORDER BY id").bind(id).all();
  return results.map((e) => e.acao);
}

/** Dia de outra data gravado direto no banco (aberto ou fechado). */
async function diaAntigo(data, { fechado }) {
  const linha = await env.DB.prepare(
    "INSERT INTO caixa_dias (data, abertura_esperado, abertura_contado, aberto_por, aberto_em, fechamento_esperado, fechamento_contado, fechado_por, fechado_em) VALUES (?, 0, 0, ?, ?, ?, ?, ?, ?) RETURNING id"
  ).bind(data, adminId, agora(), fechado ? 0 : null, fechado ? 0 : null, fechado ? adminId : null, fechado ? agora() : null).first();
  return linha.id;
}

describe("D1: changes() e last_insert_rowid() dentro do batch", () => {
  const eventoCondicional = (alvoId) =>
    env.DB.prepare("INSERT INTO caixa_eventos (alvo, alvo_id, acao, usuario_id, criado_em) SELECT 'dia', " + alvoId + ", 'teste', ?, ? WHERE changes() = 1")
      .bind(adminId, agora());
  const eventos = async () => (await env.DB.prepare("SELECT alvo_id FROM caixa_eventos WHERE acao = 'teste'").all()).results;

  it("UPDATE que não acha linha seguido do evento condicional não deixa evento", async () => {
    await env.DB.batch([env.DB.prepare("UPDATE caixa_dias SET reaberturas = 1 WHERE id = 9999"), eventoCondicional("9999")]);
    expect(await eventos()).toEqual([]);
  });

  it("UPDATE que acha a linha deixa um evento; INSERT … SELECT usa o id da linha nova", async () => {
    const id = await diaAntigo(somarDias(hojeBrasilia(), -1), { fechado: true });
    await env.DB.batch([env.DB.prepare("UPDATE caixa_dias SET reaberturas = 1 WHERE id = ?").bind(id), eventoCondicional(String(id))]);
    expect(await eventos()).toEqual([{ alvo_id: id }]);
    const [novo] = await env.DB.batch([
      env.DB.prepare("INSERT INTO caixa_dias (data, abertura_esperado, abertura_contado, aberto_por, aberto_em) VALUES (?, 0, 0, ?, ?) RETURNING id")
        .bind(hojeBrasilia(), adminId, agora()),
      eventoCondicional("last_insert_rowid()"),
    ]);
    expect(await eventos()).toEqual([{ alvo_id: id }, { alvo_id: novo.results[0].id }]);
  });
});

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

  it("abrir ao mesmo tempo (duplo clique): um abre, o outro é 409, e só um evento", async () => {
    const respostas = await Promise.all([abrir(0), abrir(0)]);
    expect(respostas.map((r) => r.status).sort()).toEqual([201, 409]);
    expect(respostas.find((r) => r.status === 409).dados.codigo).toBe("dia_ja_aberto");
    expect(await acoesDoDia(respostas.find((r) => r.status === 201).dados.id)).toEqual(["aberto"]);
  });

  it("fechar duas vezes, seguidas ou ao mesmo tempo: a segunda é 409 sem_dia_aberto e só um evento", async () => {
    const dia = (await abrir(0)).dados;
    expect((await fechar(0)).status).toBe(200);
    const deNovo = await fechar(0);
    expect(deNovo.status).toBe(409);
    expect(deNovo.dados.codigo).toBe("sem_dia_aberto");
    expect(await acoesDoDia(dia.id)).toEqual(["aberto", "fechado"]);

    await reabrir(dia.id);
    const juntos = await Promise.all([fechar(100), fechar(200)]);
    expect(juntos.map((r) => r.status).sort()).toEqual([200, 409]);
    expect(juntos.find((r) => r.status === 409).dados.codigo).toBe("sem_dia_aberto");
    expect(await acoesDoDia(dia.id)).toEqual(["aberto", "fechado", "reaberto", "fechado"]);
    const quemFechou = juntos.find((r) => r.status === 200).dados.fechamento_contado;
    expect((await chamar("GET", "/api/caixa/dia", { cookie: admin })).dados.dia.fechamento_contado).toBe(quemFechou);
  });

  it("reabrir duas vezes, seguidas ou ao mesmo tempo: a segunda é 409 dia_ja_aberto e só um evento", async () => {
    const dia = (await abrir(0)).dados;
    await fechar(0);
    expect((await reabrir(dia.id)).status).toBe(200);
    const deNovo = await reabrir(dia.id);
    expect(deNovo.status).toBe(409);
    expect(deNovo.dados.codigo).toBe("dia_ja_aberto");

    await fechar(0);
    const juntos = await Promise.all([reabrir(dia.id), reabrir(dia.id)]);
    expect(juntos.map((r) => r.status).sort()).toEqual([200, 409]);
    expect(juntos.find((r) => r.status === 409).dados.codigo).toBe("dia_ja_aberto");
    expect(await acoesDoDia(dia.id)).toEqual(["aberto", "fechado", "reaberto", "fechado", "reaberto"]);
    expect((await chamar("GET", "/api/caixa/dia", { cookie: admin })).dados.dia.reaberturas).toBe(2);
  });

  it("reabrir ontem e abrir hoje ao mesmo tempo: nunca ficam dois dias abertos", async () => {
    const ontemId = await diaAntigo(somarDias(hojeBrasilia(), -1), { fechado: true });
    const [reabriu, abriu] = await Promise.all([reabrir(ontemId), abrir(0)]);
    expect([reabriu.status, abriu.status].filter((s) => s >= 400)).toEqual([409]);
    expect((await env.DB.prepare("SELECT COUNT(*) AS n FROM caixa_dias WHERE fechado_em IS NULL").first()).n).toBe(1);
    expect((await env.DB.prepare("SELECT COUNT(*) AS n FROM caixa_eventos WHERE alvo = 'dia'").first()).n).toBe(1);
  });

  it("reabrir com um dia mais antigo aberto é 409 dia_anterior_aberto, sem evento", async () => {
    const hoje = (await abrir(0)).dados;
    await fechar(0);
    const anteontem = somarDias(hojeBrasilia(), -2);
    await diaAntigo(anteontem, { fechado: false });
    const r = await reabrir(hoje.id);
    expect(r.status).toBe(409);
    expect(r.dados.codigo).toBe("dia_anterior_aberto");
    expect(r.dados.erro).toContain(anteontem.split("-").reverse().join("/"));
    expect(await acoesDoDia(hoje.id)).toEqual(["aberto", "fechado"]);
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
