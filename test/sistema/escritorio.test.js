import { describe, it, expect } from "vitest";
import { lerRotaEscritorio, hashRelatorios } from "../../sistema/js/escritorio/rotas.js";
import { acaoDeStatus, naoVisto, totalHoras, moverNaOrdem, secoesDe, textoEvento, resumoEstados, podeAbrir } from "../../sistema/js/escritorio/regras.js";

describe("rotas do escritório", () => {
  it("lista de relatórios com filtros vindos do endereço", () => {
    expect(lerRotaEscritorio("")).toEqual({ nome: "relatorios", filtros: {} });
    expect(lerRotaEscritorio("#/relatorios?status=enviado&q=alfa&pagina=2&lixo=1&os=")).toEqual({
      nome: "relatorios",
      filtros: { status: "enviado", q: "alfa", pagina: "2" },
    });
    expect(hashRelatorios({ status: "enviado", q: "alfa beta", os: "" })).toBe("#/relatorios?status=enviado&q=alfa+beta");
    expect(hashRelatorios({})).toBe("#/relatorios");
  });

  it("cada tela e o que não reconhece cai na lista", () => {
    expect(lerRotaEscritorio("#/entrar")).toEqual({ nome: "entrar" });
    expect(lerRotaEscritorio("#/relatorios/12")).toEqual({ nome: "relatorio", id: 12 });
    expect(lerRotaEscritorio("#/clientes?q=mina&pagina=3")).toEqual({ nome: "clientes", q: "mina", pagina: 3 });
    expect(lerRotaEscritorio("#/clientes")).toEqual({ nome: "clientes", q: "", pagina: 1 });
    expect(lerRotaEscritorio("#/clientes/4")).toEqual({ nome: "cliente", id: 4 });
    expect(lerRotaEscritorio("#/equipamentos/9")).toEqual({ nome: "equipamento", id: 9 });
    expect(lerRotaEscritorio("#/tipos/2")).toEqual({ nome: "tipo", id: 2 });
    for (const nome of ["tecnicos", "tipos", "tablets", "usuarios", "site"]) expect(lerRotaEscritorio(`#/${nome}`)).toEqual({ nome });
    for (const ruim of ["#/relatorios/abc", "#/clientes/0", "#/qualquer", "#/tipos/2/x"]) {
      expect(lerRotaEscritorio(ruim)).toEqual({ nome: "relatorios", filtros: {} });
    }
  });

  it("'Esqueci minha senha' e o link de criar senha (token de 64 hexadecimais)", () => {
    const token = "0123456789abcdef".repeat(4);
    expect(lerRotaEscritorio("#/esqueci")).toEqual({ nome: "esqueci" });
    expect(lerRotaEscritorio(`#/senha/${token}`)).toEqual({ nome: "senha", token });
    const ruins = [
      "#/senha",
      "#/senha/abc",
      `#/senha/${token.slice(1)}`,
      `#/senha/${token}0`,
      `#/senha/${token.toUpperCase()}`,
      `#/senha/${token.slice(1)}g`,
      `#/senha/${token}/x`,
      "#/esqueci/x",
    ];
    for (const ruim of ruins) expect(lerRotaEscritorio(ruim)).toEqual({ nome: "relatorios", filtros: {} });
  });
});

describe("regras do escritório", () => {
  it("o status só anda para a frente", () => {
    expect(acaoDeStatus("enviado")).toEqual({ novo: "recebido", rotulo: "Marcar como recebido" });
    expect(acaoDeStatus("recebido")).toEqual({ novo: "orcado", rotulo: "Marcar como orçado" });
    expect(acaoDeStatus("orcado")).toBeNull();
    expect(acaoDeStatus("em_andamento")).toBeNull();
  });

  it("não visto = enviado e ainda não aberto pelo escritório", () => {
    expect(naoVisto({ status: "enviado", visto_escritorio_em: null })).toBe(true);
    expect(naoVisto({ status: "enviado", visto_escritorio_em: "2026-11-27T10:00:00.000Z" })).toBe(false);
    expect(naoVisto({ status: "recebido", visto_escritorio_em: null })).toBe(false);
  });

  it("total de horas e resumo dos estados do checklist", () => {
    expect(totalHoras([{ horas: 1.5 }, { horas: 0.25 }])).toBe(1.75);
    expect(totalHoras([])).toBe(0);
    const itens = [{ formato: "estado", valor_estado: "ok" }, { formato: "estado", valor_estado: "substituir" }, { formato: "estado", valor_estado: "ok" }, { formato: "medida", valor_numero: 1 }];
    expect(resumoEstados(itens)).toEqual({ ok: 2, atencao: 0, substituir: 1, na: 0 });
  });

  it("mover na ordem troca com o vizinho e ignora as bordas", () => {
    expect(moverNaOrdem([1, 2, 3], 1, -1)).toEqual([2, 1, 3]);
    expect(moverNaOrdem([1, 2, 3], 1, 1)).toEqual([1, 3, 2]);
    expect(moverNaOrdem([1, 2, 3], 0, -1)).toBeNull();
    expect(moverNaOrdem([1, 2, 3], 2, 1)).toBeNull();
  });

  it("seções distintas na ordem em que aparecem", () => {
    expect(secoesDe([{ secao: "A" }, { secao: "B" }, { secao: "A" }])).toEqual(["A", "B"]);
  });

  it("texto de cada evento do relatório", () => {
    expect(textoEvento({ acao: "criado", ator_nome: "João" })).toBe("Criado por João");
    expect(textoEvento({ acao: "enviado", ator_nome: "Maria" })).toBe("Enviado ao escritório por Maria");
    expect(textoEvento({ acao: "status", detalhe: "recebido", ator_nome: "Ana" })).toBe("Marcado como Recebido por Ana");
    expect(textoEvento({ acao: "reaberto", ator_nome: "Ana" })).toBe("Reaberto por Ana");
    expect(textoEvento({ acao: "criado", ator_nome: null })).toBe("Criado por —");
  });

  it("a equipe só abre Relatórios e Clientes; o admin abre tudo", () => {
    for (const nome of ["relatorios", "relatorio", "clientes", "cliente", "equipamento", "entrar", "esqueci", "senha"]) {
      expect(podeAbrir(nome, false)).toBe(true);
    }
    for (const nome of ["tecnicos", "tipos", "tipo", "tablets", "usuarios", "site"]) {
      expect(podeAbrir(nome, false)).toBe(false);
      expect(podeAbrir(nome, undefined)).toBe(false);
      expect(podeAbrir(nome, true)).toBe(true);
    }
  });
});
