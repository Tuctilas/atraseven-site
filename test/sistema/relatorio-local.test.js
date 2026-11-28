import { describe, it, expect } from "vitest";
import { itemRespondido, faltandoLocal, agruparPorSecao, progresso, aplicarAlteracao } from "../../sistema/js/relatorio-local.js";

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

});

describe("aplicarAlteracao (a mesma alteração que vai para a fila)", () => {
  const base = () => ({
    id: 1,
    numero_os: "OS-1",
    observacoes: null,
    itens: [{ id: 10, valor_estado: null }, { id: 11, valor_estado: null }],
    pecas: [{ id: 5, descricao: "Retentor", quantidade: 1 }],
    horas: [],
    fotos: [{ id: 40, etapa: "chegada", legenda: null }, { id: 41, etapa: "dano", legenda: null }],
  });

  it("identificação e item, com os campos de tela do meta", () => {
    const r0 = base();
    const r1 = aplicarAlteracao(r0, { metodo: "PATCH", caminho: "/api/relatorios/1", corpo: { observacoes: "x" } });
    expect(r1.observacoes).toBe("x");
    const r2 = aplicarAlteracao(r1, { metodo: "PATCH", caminho: "/api/relatorios/1/itens/11", corpo: { valor_estado: "ok" }, meta: { atualizado_por_nome: "Maria" } });
    expect(r2.itens[1]).toEqual({ id: 11, valor_estado: "ok", atualizado_por_nome: "Maria" });
    expect(r2.itens[0]).toBe(r0.itens[0]);
    expect(r0.observacoes).toBeNull();
  });

  it("peça criada com id_local, editada e removida pelo marcador antes de o POST voltar", () => {
    let r = aplicarAlteracao(base(), { metodo: "POST", caminho: "/api/relatorios/1/pecas", corpo: { descricao: "Rolamento", quantidade: 2, id_local: "abc-1" }, idLocal: "abc-1", meta: { atualizado_por_nome: "Maria" } });
    expect(r.pecas[1]).toEqual({ descricao: "Rolamento", quantidade: 2, idLocal: "abc-1", atualizado_por_nome: "Maria" });
    r = aplicarAlteracao(r, { metodo: "PATCH", caminho: "/api/relatorios/1/pecas/{local:abc-1}", corpo: { quantidade: 3 } });
    expect(r.pecas[1].quantidade).toBe(3);
    r = aplicarAlteracao(r, { metodo: "DELETE", caminho: "/api/relatorios/1/pecas/{local:abc-1}" });
    expect(r.pecas.map((p) => p.id)).toEqual([5]);
  });

  it("depois de confirmado, o marcador acha o registro do servidor pelo id", () => {
    const servidor = { ...base(), pecas: [{ id: 5 }, { id: 77, quantidade: 2 }] };
    const r = aplicarAlteracao(servidor, { metodo: "PATCH", caminho: "/api/relatorios/1/pecas/{local:abc-1}", corpo: { quantidade: 3 } }, (x) => (x === "abc-1" ? 77 : undefined));
    expect(r.pecas[1]).toEqual({ id: 77, quantidade: 3 });
    expect(aplicarAlteracao(servidor, { metodo: "DELETE", caminho: "/api/relatorios/1/pecas/5" }).pecas.map((p) => p.id)).toEqual([77]);
  });

  it("fotos por id; alteração de outro relatório não muda nada", () => {
    let r = aplicarAlteracao(base(), { metodo: "PATCH", caminho: "/api/fotos/41", corpo: { legenda: "Trinca" } });
    expect(r.fotos[1]).toEqual({ id: 41, etapa: "dano", legenda: "Trinca" });
    r = aplicarAlteracao(r, { metodo: "DELETE", caminho: "/api/fotos/40" });
    expect(r.fotos.map((f) => f.id)).toEqual([41]);
    const outro = base();
    expect(aplicarAlteracao(outro, { metodo: "PATCH", caminho: "/api/relatorios/2", corpo: { observacoes: "x" } })).toBe(outro);
  });

  it("reaplicar a fila sobre o que veio do servidor mostra o que ainda não subiu", () => {
    const ops = [
      { metodo: "PATCH", caminho: "/api/relatorios/1/itens/10", corpo: { valor_estado: "atencao" } },
      { metodo: "POST", caminho: "/api/relatorios/1/horas", corpo: { horas: 1.5, id_local: "h-1" }, idLocal: "h-1", meta: { tecnico_nome: "João" } },
    ];
    const r = ops.reduce((acc, op) => aplicarAlteracao(acc, op), base());
    expect(r.itens[0].valor_estado).toBe("atencao");
    expect(r.horas).toEqual([{ horas: 1.5, idLocal: "h-1", tecnico_nome: "João" }]);
  });
});
