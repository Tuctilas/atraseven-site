/**
 * sistema/caixa.test.js | Regras da tela do caixa e do dashboard (sem DOM),
 * as rotas #/caixa e #/dashboard e o acesso só do admin.
 */
import { describe, it, expect } from "vitest";
import {
  reais, lerReais, textoDoCampo, dataBr, acoesDoLancamento, faixaDoDia, textoDiferenca, ajusteDaDiferenca,
  periodoDoMes, rotuloMes, tetoDoEixo, escalaY, ROTULO_SITUACAO,
} from "../../sistema/js/escritorio/caixa-regras.js";
import { reais as reaisDoServidor, periodoDoMes as periodoDoServidor } from "../../servidor/caixa-regras.js";
import { lerRotaEscritorio } from "../../sistema/js/escritorio/rotas.js";
import { podeAbrir, telaInicial } from "../../sistema/js/escritorio/regras.js";

const TODOS = ["relatorios", "clientes", "tecnicos", "tipos", "tablets", "site"];
const ADMIN = { admin: true, modulos: TODOS };
const equipe = (modulos) => ({ admin: false, modulos });

describe("caixa: regras da tela", () => {
  it("reais igual ao do servidor", () => {
    for (const c of [0, 1, 99, 100, 150000, 123456789, -1500]) expect(reais(c)).toBe(reaisDoServidor(c));
  });

  it("periodoDoMes igual ao do servidor", () => {
    for (const m of ["2026-02", "2028-02", "2026-11", "2026-12"]) expect(periodoDoMes(m)).toEqual(periodoDoServidor(m));
  });

  it("lê o valor digitado em reais", () => {
    expect(lerReais("1.234,56")).toEqual({ ok: true, centavos: 123456 });
    expect(lerReais("1234,5")).toEqual({ ok: true, centavos: 123450 });
    expect(lerReais("R$ 15")).toEqual({ ok: true, centavos: 1500 });
    expect(lerReais("1.5")).toEqual({ ok: true, centavos: 150 });
    expect(lerReais("1.500")).toEqual({ ok: true, centavos: 150000 });
    expect(lerReais("0,00")).toEqual({ ok: true, centavos: 0 });
    expect(lerReais("  ")).toEqual({ ok: true, centavos: null });
    for (const ruim of ["12,345", "abc", "1,2,3", "-5", "1.23.4"]) expect(lerReais(ruim), ruim).toEqual({ ok: false });
    expect(textoDoCampo(123456)).toBe("1234,56");
    expect(textoDoCampo(5)).toBe("0,05");
    expect(textoDoCampo(null)).toBe("");
    expect(dataBr("2026-11-29")).toBe("29/11/2026");
  });

  it("ações de cada lançamento", () => {
    expect(acoesDoLancamento({ situacao: "a_vencer", travado: false })).toEqual({ baixa: true, editar: true, estornar: false, excluir: true });
    expect(acoesDoLancamento({ situacao: "pago", travado: false })).toEqual({ baixa: false, editar: true, estornar: true, excluir: false });
    expect(acoesDoLancamento({ situacao: "pago", travado: true })).toEqual({ baixa: false, editar: false, estornar: false, excluir: false });
    expect(ROTULO_SITUACAO).toEqual({ pago: "Pago", a_vencer: "A vencer", vencido: "Vencido" });
  });

  it("faixa do dia: fechado, aberto, anterior esquecido e encerrado hoje", () => {
    const hoje = "2026-11-29";
    expect(faixaDoDia({ hoje, dia: null })).toEqual({ estado: "fechado", texto: "Caixa fechado", acao: "abrir" });
    expect(faixaDoDia({ hoje, dia: { data: hoje, fechado_em: null } })).toEqual({ estado: "aberto", texto: "Caixa aberto", acao: "fechar" });
    expect(faixaDoDia({ hoje, dia: { data: "2026-11-27", fechado_em: null } })).toEqual({
      estado: "anterior", texto: "O caixa de 27/11/2026 ficou aberto. Feche aquele dia para abrir o de hoje.", acao: "fechar",
    });
    expect(faixaDoDia({ hoje, dia: { data: hoje, fechado_em: "2026-11-29T21:00:00Z" } })).toEqual({
      estado: "encerrado", texto: "O caixa de hoje já foi fechado.", acao: "reabrir",
    });
  });

  it("diferença e ajuste", () => {
    expect(textoDiferenca(0)).toBe("Sem diferença");
    expect(textoDiferenca(1050)).toBe("Sobra de R$ 10,50");
    expect(textoDiferenca(-200)).toBe("Falta de R$ 2,00");
    expect(ajusteDaDiferenca(0)).toBe(null);
    expect(ajusteDaDiferenca(500)).toEqual({ tipo: "entrada", valor: 500 });
    expect(ajusteDaDiferenca(-500)).toEqual({ tipo: "saida", valor: 500 });
  });

  it("meses e escala dos gráficos", () => {
    expect(periodoDoMes("2026-11")).toEqual({ de: "2026-11-01", ate: "2026-11-30" });
    expect(rotuloMes("2026-11")).toBe("nov/26");
    expect(rotuloMes("2027-01")).toBe("jan/27");
    expect(tetoDoEixo(0)).toBe(0);
    expect(tetoDoEixo(1)).toBe(1);
    expect(tetoDoEixo(7)).toBe(10);
    expect(tetoDoEixo(1000)).toBe(1000);
    expect(tetoDoEixo(150000)).toBe(200000);
    expect(tetoDoEixo(450000)).toBe(500000);
    const y = escalaY({ teto: 100, piso: 0, topo: 10, altura: 200 });
    expect([y(100), y(50), y(0)]).toEqual([10, 110, 210]);
    const comNegativo = escalaY({ teto: 100, piso: -100, topo: 10, altura: 200 });
    expect([comNegativo(100), comNegativo(0), comNegativo(-100)]).toEqual([10, 110, 210]);
    expect(escalaY({ teto: 0, piso: 0, topo: 10, altura: 200 })(0)).toBe(210);
  });
});

describe("caixa: rotas e acesso", () => {
  it("#/caixa e #/dashboard", () => {
    expect(lerRotaEscritorio("#/caixa")).toEqual({ nome: "caixa" });
    expect(lerRotaEscritorio("#/dashboard")).toEqual({ nome: "dashboard" });
  });

  it("só o admin abre; a equipe com todos os módulos não", () => {
    for (const nome of ["caixa", "dashboard"]) {
      expect(podeAbrir(nome, ADMIN)).toBe(true);
      expect(podeAbrir(nome, equipe(TODOS))).toBe(false);
      expect(podeAbrir(nome, null)).toBe(false);
    }
    expect(telaInicial(ADMIN)).toBe("relatorios");
  });
});
