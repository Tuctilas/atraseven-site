/**
 * caixa-dashboard.test.js | Os números do dashboard com dados conhecidos:
 * saldo, período, a receber e a pagar, 12 meses, saídas por categoria e
 * clientes.
 */
import { env } from "cloudflare:test";
import { describe, it, expect, beforeEach } from "vitest";
import { chamar, entrarEscritorio } from "./ajuda.js";
import { hojeBrasilia, somarDias } from "../servidor/caixa-regras.js";

let admin;
let adminId;
let diaId;
let cat;
let clientes;
beforeEach(async () => {
  const a = await entrarEscritorio();
  admin = a.cookie;
  adminId = a.id;
  const agora = new Date().toISOString();
  diaId = (await env.DB.prepare("INSERT INTO caixa_dias (data, abertura_esperado, abertura_contado, aberto_por, aberto_em) VALUES ('2000-01-01', 0, 0, ?, ?) RETURNING id").bind(adminId, agora).first()).id;
  const { results } = await env.DB.prepare("SELECT id, nome, tipo FROM caixa_categorias").all();
  const id = (nome, tipo) => results.find((c) => c.nome === nome && c.tipo === tipo).id;
  cat = { servico: id("Serviço/Manutenção", "entrada"), venda: id("Venda de peças", "entrada"), pecas: id("Peças e material", "saida"), aluguel: id("Aluguel", "saida") };
  const cliente = async (nome, cnpj) =>
    (await env.DB.prepare("INSERT INTO clientes (nome, cnpj, criado_em, atualizado_em) VALUES (?, ?, ?, ?) RETURNING id").bind(nome, cnpj, agora, agora).first()).id;
  clientes = { a: await cliente("Alfa Mineração", "11.111.111/0001-11"), b: await cliente("Beta Siderurgia", null) };
});

/** Lançamento gravado direto: pago (pago_em = data) ou a vencer (vencimento = data). */
async function lancar(tipo, valor, categoria, data, { cliente = null, pago = true } = {}) {
  const agora = new Date().toISOString();
  await env.DB.prepare(
    "INSERT INTO caixa_lancamentos (tipo, descricao, valor, categoria_id, cliente_id, vencimento, situacao, pago_em, dia_id, criado_por, criado_em, atualizado_em) VALUES (?, 'x', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)"
  ).bind(tipo, valor, categoria, cliente, data, pago ? "pago" : "a_vencer", pago ? data : null, pago ? diaId : null, adminId, agora, agora).run();
}

describe("caixa: dashboard", () => {
  it("soma o período, os 12 meses, as categorias, os clientes e o que está em aberto", async () => {
    await lancar("entrada", 100000, cat.servico, "2026-06-10", { cliente: clientes.a });
    await lancar("entrada", 50000, cat.venda, "2026-06-20", { cliente: clientes.b });
    await lancar("entrada", 30000, cat.servico, "2026-06-25", { cliente: clientes.a });
    await lancar("saida", 20000, cat.pecas, "2026-06-05");
    await lancar("saida", 5000, cat.aluguel, "2026-06-15");
    await lancar("saida", 15000, cat.pecas, "2026-06-16");
    await lancar("entrada", 70000, cat.servico, "2026-01-15");
    await lancar("entrada", 99999, cat.servico, "2025-06-30");
    const h = hojeBrasilia();
    await lancar("entrada", 1000, cat.servico, somarDias(h, -1), { cliente: clientes.b, pago: false });
    await lancar("entrada", 2000, cat.servico, somarDias(h, 5), { cliente: clientes.a, pago: false });
    await lancar("entrada", 4000, cat.servico, somarDias(h, 20), { cliente: clientes.a, pago: false });
    await lancar("saida", 3000, cat.pecas, somarDias(h, 3), { pago: false });
    await lancar("saida", 6000, cat.aluguel, somarDias(h, -2), { pago: false });

    const r = await chamar("GET", "/api/caixa/dashboard?de=2026-06-01&ate=2026-06-30", { cookie: admin });
    expect(r.status).toBe(200);
    const d = r.dados;
    expect(d).toMatchObject({ de: "2026-06-01", ate: "2026-06-30", hoje: h, saldo: 309999 });
    expect(d.periodo).toEqual({ entradas: 180000, saidas: 40000, resultado: 140000 });
    expect(d.a_receber).toEqual({ vencido: 1000, ate_7_dias: 2000, ate_30_dias: 6000 });
    expect(d.a_pagar).toEqual({ vencido: 6000, ate_7_dias: 3000, ate_30_dias: 3000 });
    expect(d.meses).toHaveLength(12);
    expect(d.meses[0]).toEqual({ mes: "2025-07", entradas: 0, saidas: 0 });
    expect(d.meses.find((m) => m.mes === "2026-01")).toEqual({ mes: "2026-01", entradas: 70000, saidas: 0 });
    expect(d.meses[11]).toEqual({ mes: "2026-06", entradas: 180000, saidas: 40000 });
    expect(d.saidas_por_categoria).toEqual([{ categoria: "Peças e material", total: 35000 }, { categoria: "Aluguel", total: 5000 }]);
    expect(d.top_clientes).toEqual([
      { cliente_id: clientes.a, nome: "Alfa Mineração", cnpj: "11.111.111/0001-11", total: 130000 },
      { cliente_id: clientes.b, nome: "Beta Siderurgia", cnpj: null, total: 50000 },
    ]);
    expect(d.clientes_em_aberto).toEqual([
      { cliente_id: clientes.b, nome: "Beta Siderurgia", cnpj: null, total: 1000, vencimento_mais_antigo: somarDias(h, -1) },
      { cliente_id: clientes.a, nome: "Alfa Mineração", cnpj: "11.111.111/0001-11", total: 6000, vencimento_mais_antigo: somarDias(h, 5) },
    ]);
  });

  it("sem lançamentos: tudo zero e listas vazias; sem período, usa o mês atual", async () => {
    const r = await chamar("GET", "/api/caixa/dashboard", { cookie: admin });
    const h = hojeBrasilia();
    expect(r.dados.de).toBe(`${h.slice(0, 7)}-01`);
    expect(r.dados.saldo).toBe(0);
    expect(r.dados.periodo).toEqual({ entradas: 0, saidas: 0, resultado: 0 });
    expect(r.dados.a_receber).toEqual({ vencido: 0, ate_7_dias: 0, ate_30_dias: 0 });
    expect(r.dados.meses.every((m) => m.entradas === 0 && m.saidas === 0)).toBe(true);
    expect(r.dados.meses[11].mes).toBe(h.slice(0, 7));
    expect(r.dados.saidas_por_categoria).toEqual([]);
    expect(r.dados.top_clientes).toEqual([]);
    expect(r.dados.clientes_em_aberto).toEqual([]);
  });

  it("data inválida é 400", async () => {
    expect((await chamar("GET", "/api/caixa/dashboard?de=2026-02-30", { cookie: admin })).status).toBe(400);
  });
});
