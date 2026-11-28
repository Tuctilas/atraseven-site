import { describe, it, expect } from "vitest";
import { haQuanto, dataCurta, dataHora, hojeBrasilia, lerNumero, numeroBr, nomeEquipamento } from "../../sistema/js/formato.js";
import { lerRota } from "../../sistema/js/rotas.js";
import { criarTecnicoAtual, LIMITE_INATIVO_MS } from "../../sistema/js/tecnico.js";
import { armazenamentoFalso } from "./ajuda-sistema.js";

describe("formato", () => {
  const agora = new Date("2026-11-27T15:00:00.000Z");
  const antes = (ms) => new Date(agora.getTime() - ms).toISOString();

  it("haQuanto em faixas", () => {
    expect(haQuanto(antes(20 * 1000), agora)).toBe("agora mesmo");
    expect(haQuanto(antes(5 * 60 * 1000), agora)).toBe("há 5 min");
    expect(haQuanto(antes(2 * 60 * 60 * 1000 + 59 * 60 * 1000), agora)).toBe("há 2 h");
    expect(haQuanto(antes(30 * 60 * 60 * 1000), agora)).toBe("ontem");
    expect(haQuanto(antes(3 * 24 * 60 * 60 * 1000), agora)).toBe("há 3 dias");
    expect(haQuanto("2026-10-01T12:00:00.000Z", agora)).toBe("01/10/2026");
    expect(haQuanto(null, agora)).toBe("");
  });

  it("datas no horário de Brasília (UTC−3)", () => {
    // 01:30 UTC do dia 28 ainda é dia 27 em Brasília.
    expect(dataCurta("2026-11-28T01:30:00.000Z")).toBe("27/11/2026");
    expect(dataHora("2026-11-28T01:30:00.000Z")).toBe("27/11/2026 22:30");
    expect(hojeBrasilia(new Date("2026-11-28T01:30:00.000Z"))).toBe("2026-11-27");
  });

  it("lerNumero aceita vírgula e ponto, vazio vira null", () => {
    expect(lerNumero("1,5")).toEqual({ ok: true, valor: 1.5 });
    expect(lerNumero(" 0.25 ")).toEqual({ ok: true, valor: 0.25 });
    expect(lerNumero("-2")).toEqual({ ok: true, valor: -2 });
    expect(lerNumero("")).toEqual({ ok: true, valor: null });
    expect(lerNumero("1,2,3")).toEqual({ ok: false });
    expect(lerNumero("abc")).toEqual({ ok: false });
    expect(numeroBr(1.5)).toBe("1,5");
    expect(numeroBr(null)).toBe("");
  });

  it("nomeEquipamento junta só o que existe", () => {
    expect(nomeEquipamento({ fabricante: "SEW", modelo: "S67", tag: "TR-01", numero_serie: null })).toBe("SEW S67 · TAG TR-01");
    expect(nomeEquipamento({ fabricante: null, modelo: null, tag: null, numero_serie: "X" })).toBe("Série X");
    expect(nomeEquipamento({})).toBe("Equipamento sem identificação");
  });
});

describe("rotas", () => {
  it("lê cada rota e cai no início quando não reconhece", () => {
    expect(lerRota("")).toEqual({ nome: "inicio" });
    expect(lerRota("#/")).toEqual({ nome: "inicio" });
    expect(lerRota("#/ativar")).toEqual({ nome: "ativar" });
    expect(lerRota("#/quem")).toEqual({ nome: "quem" });
    expect(lerRota("#/novo")).toEqual({ nome: "novo" });
    expect(lerRota("#/relatorio/12")).toEqual({ nome: "relatorio", id: 12, aba: "checklist" });
    expect(lerRota("#/relatorio/12/fotos")).toEqual({ nome: "relatorio", id: 12, aba: "fotos" });
    expect(lerRota("#/equipamento/7/historico")).toEqual({ nome: "historico", id: 7 });
    for (const ruim of ["#/relatorio/abc", "#/relatorio/0", "#/relatorio/12/festa", "#/qualquer", "#/equipamento/7"]) {
      expect(lerRota(ruim)).toEqual({ nome: "inicio" });
    }
  });
});

describe("técnico atual", () => {
  it("fica escolhido até 10 minutos sem toque; o toque adia o prazo", () => {
    let agora = 1_000_000;
    const armazenamento = armazenamentoFalso();
    const t = criarTecnicoAtual({ armazenamento, agora: () => agora });
    expect(t.obter()).toBeNull();
    t.definir({ id: 3, nome: "Maria" });
    expect(t.obter()).toEqual({ id: 3, nome: "Maria" });

    agora += LIMITE_INATIVO_MS - 1000;
    t.tocar();
    agora += LIMITE_INATIVO_MS - 1000;
    expect(t.obter()).toEqual({ id: 3, nome: "Maria" });
    agora += 1000;
    expect(t.obter()).toBeNull();
  });

  it("sobrevive a um recarregamento e avisa quando expira", () => {
    let agora = 0;
    const armazenamento = armazenamentoFalso();
    criarTecnicoAtual({ armazenamento, agora: () => agora }).definir({ id: 5, nome: "João" });
    const t = criarTecnicoAtual({ armazenamento, agora: () => agora });
    expect(t.obter()).toEqual({ id: 5, nome: "João" });

    const avisos = [];
    t.assinar((v) => avisos.push(v));
    agora += LIMITE_INATIVO_MS;
    t.conferir();
    expect(avisos).toEqual([null]);
    expect(armazenamento.getItem("atra_tecnico")).toBeNull();
  });

  it("ignora o que estiver corrompido no armazenamento", () => {
    const t = criarTecnicoAtual({ armazenamento: armazenamentoFalso({ atra_tecnico: "{lixo" }) });
    expect(t.obter()).toBeNull();
  });
});
