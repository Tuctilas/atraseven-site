import { describe, it, expect } from "vitest";
import { itemRespondido, faltandoLocal, agruparPorSecao, progresso, aplicarItem } from "../../sistema/js/relatorio-local.js";

describe("relatório local", () => {
  const item = (id, formato, extra = {}) => ({ id, secao: "S", rotulo: `R${id}`, formato, valor_estado: null, valor_numero: null, valor_texto: null, observacao: null, ...extra });

  it("itemRespondido segue a regra do envio", () => {
    expect(itemRespondido(item(1, "estado"))).toBe(false);
    expect(itemRespondido(item(1, "estado", { valor_estado: "na" }))).toBe(true);
    expect(itemRespondido(item(2, "medida", { valor_numero: 0 }))).toBe(true);
    expect(itemRespondido(item(2, "medida", { observacao: "Sem acesso" }))).toBe(true);
    expect(itemRespondido(item(2, "medida", { observacao: "" }))).toBe(false);
    expect(itemRespondido(item(3, "texto", { valor_texto: "" }))).toBe(false);
    expect(itemRespondido(item(3, "texto", { valor_texto: "ok" }))).toBe(true);
  });

  it("faltandoLocal tem o mesmo formato do 422 da API", () => {
    const r = { numero_os: "", itens: [item(1, "estado", { valor_estado: "ok" }), { ...item(2, "texto"), secao: "Geral" }] };
    expect(faltandoLocal(r)).toEqual([
      { tipo: "campo", campo: "numero_os", rotulo: "Nº da OS" },
      { tipo: "item", id: 2, secao: "Geral", rotulo: "R2" },
    ]);
  });

  it("agrupa seções consecutivas e conta o progresso", () => {
    const itens = [{ ...item(1, "estado"), secao: "A" }, { ...item(2, "estado", { valor_estado: "ok" }), secao: "A" }, { ...item(3, "texto"), secao: "B" }];
    expect(agruparPorSecao(itens).map((g) => [g.secao, g.itens.map((i) => i.id)])).toEqual([["A", [1, 2]], ["B", [3]]]);
    expect(progresso(itens)).toEqual({ feitos: 1, total: 3 });
  });

  it("aplicarItem muda só o item e assina com o técnico", () => {
    const r = { id: 1, itens: [item(1, "estado"), item(2, "estado")] };
    const novo = aplicarItem(r, 2, { valor_estado: "ok" }, "Maria", "2026-11-27T12:00:00.000Z");
    expect(novo.itens[1]).toMatchObject({ valor_estado: "ok", atualizado_por_nome: "Maria", atualizado_em: "2026-11-27T12:00:00.000Z" });
    expect(novo.itens[0]).toBe(r.itens[0]);
    expect(r.itens[1].valor_estado).toBeNull();
  });
});
