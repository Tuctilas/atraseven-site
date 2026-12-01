/**
 * caixa-regras.test.js | Contas do caixa sem banco (dia de Brasília, meses,
 * situação, reais, centavos) e a migração 0007.
 */
import { env } from "cloudflare:test";
import { describe, it, expect } from "vitest";
import { criarUsuario } from "./ajuda.js";
import {
  hojeBrasilia, somarDias, periodoDoMes, mesesAte, situacaoVisivel, reais, dataBr, lerCentavos, lerContado, MAX_CENTAVOS,
} from "../servidor/caixa-regras.js";

describe("caixa: regras sem banco", () => {
  it("hoje é a data de Brasília (UTC−3), não a de UTC", () => {
    expect(hojeBrasilia(new Date("2026-11-30T02:59:00Z"))).toBe("2026-11-29");
    expect(hojeBrasilia(new Date("2026-11-30T03:00:00Z"))).toBe("2026-11-30");
  });

  it("soma dias atravessando mês, ano e fevereiro", () => {
    expect(somarDias("2026-11-29", 7)).toBe("2026-12-06");
    expect(somarDias("2026-12-31", 1)).toBe("2027-01-01");
    expect(somarDias("2026-03-01", -1)).toBe("2026-02-28");
  });

  it("período do mês (com ano bissexto) e os 12 meses até um dia", () => {
    expect(periodoDoMes("2026-02")).toEqual({ de: "2026-02-01", ate: "2026-02-28" });
    expect(periodoDoMes("2028-02")).toEqual({ de: "2028-02-01", ate: "2028-02-29" });
    expect(periodoDoMes("2026-12")).toEqual({ de: "2026-12-01", ate: "2026-12-31" });
    const meses = mesesAte("2026-11-15", 12);
    expect(meses).toHaveLength(12);
    expect(meses[0]).toBe("2025-12");
    expect(meses[11]).toBe("2026-11");
    expect(mesesAte("2026-01-31", 3)).toEqual(["2025-11", "2025-12", "2026-01"]);
  });

  it("situação: pago, a vencer (hoje ou depois) ou vencido (antes de hoje)", () => {
    expect(situacaoVisivel({ situacao: "pago", vencimento: "2020-01-01" }, "2026-11-29")).toBe("pago");
    expect(situacaoVisivel({ situacao: "a_vencer", vencimento: "2026-11-28" }, "2026-11-29")).toBe("vencido");
    expect(situacaoVisivel({ situacao: "a_vencer", vencimento: "2026-11-29" }, "2026-11-29")).toBe("a_vencer");
  });

  it("reais com ponto de milhar, vírgula e espaço comum", () => {
    expect(reais(0)).toBe("R$ 0,00");
    expect(reais(5)).toBe("R$ 0,05");
    expect(reais(150000)).toBe("R$ 1.500,00");
    expect(reais(123456789)).toBe("R$ 1.234.567,89");
    expect(reais(-1500)).toBe("-R$ 15,00");
    expect(dataBr("2026-11-27")).toBe("27/11/2026");
  });

  it("valor: centavos inteiros de 1 até 10 milhões de reais", () => {
    expect(lerCentavos({ valor: 150 }, "valor", { obrigatorio: true })).toBe(150);
    expect(lerCentavos({ valor: MAX_CENTAVOS }, "valor", { obrigatorio: true })).toBe(MAX_CENTAVOS);
    expect(lerCentavos({}, "valor")).toBe(null);
    for (const valor of [0, -1, 1.5, "150", MAX_CENTAVOS + 1]) {
      expect(() => lerCentavos({ valor }, "valor", { obrigatorio: true }), String(valor)).toThrow();
    }
    expect(() => lerCentavos({}, "valor", { obrigatorio: true })).toThrow();
  });

  it("contado aceita zero, mas não negativo nem vazio", () => {
    expect(lerContado({ contado: 0 })).toBe(0);
    expect(lerContado({ contado: 2550 })).toBe(2550);
    expect(() => lerContado({ contado: -1 })).toThrow();
    expect(() => lerContado({ contado: "10" })).toThrow();
    expect(() => lerContado({})).toThrow();
  });
});

describe("caixa: migração 0007", () => {
  it("cria as categorias iniciais, todas ativas", async () => {
    const { results } = await env.DB.prepare("SELECT tipo, nome FROM caixa_categorias WHERE ativo = 1 ORDER BY tipo, nome").all();
    expect(results).toEqual([
      { tipo: "entrada", nome: "Ajuste de caixa" },
      { tipo: "entrada", nome: "Outras entradas" },
      { tipo: "entrada", nome: "Serviço/Manutenção" },
      { tipo: "entrada", nome: "Venda de peças" },
      { tipo: "saida", nome: "Ajuste de caixa" },
      { tipo: "saida", nome: "Aluguel" },
      { tipo: "saida", nome: "Contas (luz, água, internet)" },
      { tipo: "saida", nome: "Impostos" },
      { tipo: "saida", nome: "Outras saídas" },
      { tipo: "saida", nome: "Peças e material" },
      { tipo: "saida", nome: "Salários" },
    ]);
  });

  it("o banco recusa valor zero e lançamento pago sem dia de caixa", async () => {
    const { id: usuario } = await criarUsuario();
    const cat = await env.DB.prepare("SELECT id FROM caixa_categorias WHERE tipo = 'entrada' LIMIT 1").first();
    const agora = new Date().toISOString();
    const inserir = (valor, situacao, pagoEm) =>
      env.DB.prepare(
        "INSERT INTO caixa_lancamentos (tipo, descricao, valor, categoria_id, vencimento, situacao, pago_em, criado_por, criado_em, atualizado_em) VALUES ('entrada', 'x', ?, ?, '2026-11-29', ?, ?, ?, ?, ?)"
      ).bind(valor, cat.id, situacao, pagoEm, usuario, agora, agora).run();
    await expect(inserir(0, "a_vencer", null)).rejects.toThrow(/CHECK/);
    await expect(inserir(100, "pago", "2026-11-29")).rejects.toThrow(/CHECK/);
    await expect(inserir(100, "a_vencer", null)).resolves.toBeTruthy();
  });

  it("nome repetido no mesmo tipo é recusado (sem diferenciar maiúsculas)", async () => {
    const agora = new Date().toISOString();
    await expect(
      env.DB.prepare("INSERT INTO caixa_categorias (nome, tipo, ativo, criado_em) VALUES ('ALUGUEL', 'saida', 1, ?)").bind(agora).run()
    ).rejects.toThrow(/UNIQUE/);
  });
});
