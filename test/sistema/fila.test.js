import { describe, it, expect, vi } from "vitest";
import { criarFila, marcador, ESPERAS_MS } from "../../sistema/js/fila.js";
import { ErroApi } from "../../sistema/js/api.js";
import { armazenamentoFalso, agendadorFalso } from "./ajuda-sistema.js";

/** API falsa: cada chamada consome a próxima resposta da lista (dados ou ErroApi). */
function apiFalsa(respostas = []) {
  const chamadas = [];
  return {
    chamadas,
    chamar: vi.fn(async (metodo, caminho, opcoes) => {
      chamadas.push({ metodo, caminho, corpo: opcoes.corpo, tecnico: opcoes.tecnico });
      const r = respostas.length ? respostas.shift() : { ok: true };
      if (r instanceof ErroApi) throw r;
      return { status: 200, dados: r };
    }),
  };
}

function montar(respostas, armazenamento = armazenamentoFalso()) {
  const api = apiFalsa(respostas);
  const relogio = agendadorFalso();
  let n = 0;
  const fila = criarFila({ api, armazenamento, agendar: relogio.agendar, cancelar: relogio.cancelar, gerarId: () => `op${++n}` });
  const eventos = [];
  fila.assinar((e) => e.tipo !== "mudou" && eventos.push(e));
  return { api, relogio, fila, eventos, armazenamento };
}

const patch = (caminho, corpo, tecnicoId = 3) => ({ metodo: "PATCH", caminho, corpo, tecnicoId });

describe("fila de salvamento", () => {
  it("envia em ordem, com o técnico de cada alteração, e limpa o armazenamento", async () => {
    const { api, fila, armazenamento } = montar();
    fila.adicionar(1, patch("/api/relatorios/1/itens/10", { valor_estado: "ok" }, 3));
    fila.adicionar(1, patch("/api/relatorios/1/itens/11", { valor_numero: 0.2 }, 5));
    expect(armazenamento.getItem("atra_fila:1")).not.toBeNull();
    await fila.processar();
    expect(api.chamadas).toEqual([
      { metodo: "PATCH", caminho: "/api/relatorios/1/itens/10", corpo: { valor_estado: "ok" }, tecnico: 3 },
      { metodo: "PATCH", caminho: "/api/relatorios/1/itens/11", corpo: { valor_numero: 0.2 }, tecnico: 5 },
    ]);
    expect(fila.pendentes(1)).toBe(0);
    expect(fila.estado(1)).toBe("salvo");
    expect(armazenamento.getItem("atra_fila:1")).toBeNull();
  });

  it("PATCH seguidos no mesmo caminho viram um só (o que já está no ar não é mexido)", async () => {
    let liberar;
    const api = {
      chamadas: [],
      chamar: vi.fn(async (metodo, caminho, { corpo }) => {
        api.chamadas.push(corpo);
        if (api.chamadas.length === 1) await new Promise((r) => (liberar = r));
        return { status: 200, dados: { ok: true } };
      }),
    };
    const fila = criarFila({ api, armazenamento: armazenamentoFalso(), gerarId: () => crypto.randomUUID() });
    const rodando = fila.adicionar(1, patch("/api/relatorios/1", { observacoes: "a" }));
    fila.adicionar(1, patch("/api/relatorios/1", { observacoes: "ab" }));
    fila.adicionar(1, patch("/api/relatorios/1", { defeito_relatado: "x" }));
    expect(fila.pendentes(1)).toBe(2);
    liberar();
    await rodando;
    expect(api.chamadas).toEqual([{ observacoes: "a" }, { observacoes: "ab", defeito_relatado: "x" }]);
  });

  it("sem rede: espera 1 s, 2 s, 5 s... e volta a zero depois de um sucesso", async () => {
    const { api, relogio, fila } = montar([new ErroApi(0), new ErroApi(0), new ErroApi(503), { ok: true }]);
    await fila.adicionar(1, patch("/api/relatorios/1", { observacoes: "a" }));
    expect(fila.estado(1)).toBe("tentando");
    expect(relogio.esperas).toEqual([ESPERAS_MS[0]]);
    relogio.rodar();
    await fila.processar();
    expect(relogio.esperas).toEqual([ESPERAS_MS[1]]);
    relogio.rodar();
    await fila.processar();
    expect(relogio.esperas).toEqual([ESPERAS_MS[2]]);
    relogio.rodar();
    await fila.processar();
    expect(api.chamadas).toHaveLength(4);
    expect(fila.estado(1)).toBe("salvo");
  });

  it("acordar() tenta na hora, sem esperar o tempo agendado", async () => {
    const { api, relogio, fila } = montar([new ErroApi(0), { ok: true }]);
    await fila.adicionar(1, patch("/api/relatorios/1", { observacoes: "a" }));
    await fila.acordar();
    expect(api.chamadas).toHaveLength(2);
    expect(relogio.esperas).toEqual([]);
  });

  it("o que ficou gravado é enviado por uma fila nova (app reaberto)", async () => {
    const armazenamento = armazenamentoFalso();
    const primeira = montar([new ErroApi(0)], armazenamento);
    await primeira.fila.adicionar(4, patch("/api/relatorios/4", { observacoes: "a" }));

    const segunda = montar([], armazenamento);
    expect(segunda.fila.pendentes(4)).toBe(1);
    await segunda.fila.acordar();
    expect(segunda.api.chamadas.map((c) => c.caminho)).toEqual(["/api/relatorios/4"]);
    expect(armazenamento.getItem("atra_fila:4")).toBeNull();
  });

  it("POST leva id_local e o marcador {local:x} é trocado pelo id do servidor", async () => {
    const { api, fila, eventos } = montar([{ id: 77 }, { id: 77 }, { ok: true }]);
    fila.adicionar(1, { metodo: "POST", caminho: "/api/relatorios/1/pecas", corpo: { descricao: "Retentor" }, tecnicoId: 3, idLocal: "abc-123" });
    fila.adicionar(1, patch(`/api/relatorios/1/pecas/${marcador("abc-123")}`, { quantidade: 2 }));
    fila.adicionar(1, { metodo: "DELETE", caminho: `/api/relatorios/1/pecas/${marcador("abc-123")}`, tecnicoId: 3 });
    await fila.processar();
    expect(api.chamadas.map((c) => [c.metodo, c.caminho])).toEqual([
      ["POST", "/api/relatorios/1/pecas"],
      ["PATCH", "/api/relatorios/1/pecas/77"],
      ["DELETE", "/api/relatorios/1/pecas/77"],
    ]);
    expect(api.chamadas[0].corpo).toEqual({ descricao: "Retentor", id_local: "abc-123" });
    expect(eventos[0]).toMatchObject({ tipo: "confirmado", relatorioId: 1, dados: { id: 77 } });
  });

  it("alteração de registro cujo POST foi descartado também é descartada", async () => {
    const { api, fila, eventos } = montar([new ErroApi(400, { erro: "Dados inválidos.", campos: { quantidade: "obrigatório" } })]);
    fila.adicionar(1, { metodo: "POST", caminho: "/api/relatorios/1/pecas", corpo: {}, tecnicoId: 3, idLocal: "abc-123" });
    fila.adicionar(1, patch(`/api/relatorios/1/pecas/${marcador("abc-123")}`, { quantidade: 2 }));
    await fila.processar();
    expect(api.chamadas).toHaveLength(1);
    expect(eventos.map((e) => e.tipo)).toEqual(["descartado", "descartado"]);
    expect(fila.pendentes(1)).toBe(0);
  });

  it("409 nao_editavel descarta a fila daquele relatório e não mexe na dos outros", async () => {
    const { api, fila, eventos } = montar([new ErroApi(409, { codigo: "nao_editavel", erro: "Já foi enviado." }), { ok: true }]);
    fila.adicionar(1, patch("/api/relatorios/1", { observacoes: "a" }));
    fila.adicionar(1, patch("/api/relatorios/1/itens/3", { valor_estado: "ok" }));
    await fila.processar();
    fila.adicionar(2, patch("/api/relatorios/2", { observacoes: "b" }));
    await fila.processar();
    expect(eventos[0]).toMatchObject({ tipo: "nao_editavel", relatorioId: 1 });
    expect(eventos[0].descartadas).toHaveLength(2);
    expect(api.chamadas.map((c) => c.caminho)).toEqual(["/api/relatorios/1", "/api/relatorios/2"]);
    expect(fila.pendentes(1)).toBe(0);
  });

  it("técnico inválido pausa tudo; retomar passa só as alterações dele para o novo técnico", async () => {
    const { api, fila, eventos } = montar([new ErroApi(400, { codigo: "tecnico_invalido" })]);
    await fila.adicionar(1, patch("/api/relatorios/1", { observacoes: "a" }, 3));
    expect(fila.pausa).toBe("tecnico_invalido");
    expect(fila.estado(1)).toBe("pausado");
    expect(eventos).toContainEqual(expect.objectContaining({ tipo: "pausa", motivo: "tecnico_invalido" }));
    await fila.adicionar(2, patch("/api/relatorios/2", { observacoes: "b" }, 3));
    await fila.adicionar(2, patch("/api/relatorios/2/itens/9", { valor_estado: "ok" }, 5));
    expect(api.chamadas).toHaveLength(1);

    await fila.retomar({ tecnicoId: 8 });
    expect(api.chamadas.slice(1).map((c) => [c.caminho, c.tecnico])).toEqual([
      ["/api/relatorios/1", 8],
      ["/api/relatorios/2", 8],
      ["/api/relatorios/2/itens/9", 5],
    ]);
  });

  it("ops() devolve cópias das pendentes, com o meta da tela (que não vai à API)", async () => {
    const { api, fila } = montar([new ErroApi(0)]);
    await fila.adicionar(1, { ...patch("/api/relatorios/1/itens/4", { valor_estado: "ok" }), meta: { atualizado_por_nome: "Maria" } });
    fila.adicionar(1, { ...patch("/api/relatorios/1/itens/4", { observacao: "x" }), meta: { atualizado_em: "t" } });
    const ops = fila.ops(1);
    expect(ops).toHaveLength(1);
    expect(ops[0]).toMatchObject({ corpo: { valor_estado: "ok", observacao: "x" }, meta: { atualizado_por_nome: "Maria", atualizado_em: "t" } });
    ops[0].corpo.valor_estado = "na";
    expect(fila.ops(1)[0].corpo.valor_estado).toBe("ok");
    expect(api.chamadas[0]).not.toHaveProperty("meta");
    expect(fila.ops(99)).toEqual([]);
  });

  it("403 (sessão que não é de tablet) pausa em vez de descartar", async () => {
    const { api, fila, eventos } = montar([new ErroApi(403, { erro: "Sem permissão para esta ação." })]);
    await fila.adicionar(1, patch("/api/relatorios/1", { observacoes: "a" }));
    expect(fila.pausa).toBe("sem_permissao");
    expect(fila.pendentes(1)).toBe(1);
    expect(eventos.map((e) => e.tipo)).toEqual(["pausa"]);
    await fila.retomar();
    expect(api.chamadas).toHaveLength(2);
    expect(fila.pendentes(1)).toBe(0);
  });

  it("sessão perdida pausa sem trocar o técnico", async () => {
    const { api, fila } = montar([new ErroApi(401, { codigo: "sem_sessao" })]);
    await fila.adicionar(1, patch("/api/relatorios/1", { observacoes: "a" }, 3));
    expect(fila.pausa).toBe("sem_sessao");
    await fila.retomar({ tecnicoId: 8 });
    expect(api.chamadas.map((c) => c.tecnico)).toEqual([3, 3]);
  });

  it("DELETE com 404 conta como feito; 400 de validação descarta só aquela alteração", async () => {
    const { api, fila, eventos } = montar([new ErroApi(404), new ErroApi(400, { erro: "Dados inválidos." }), { ok: true }]);
    fila.adicionar(1, { metodo: "DELETE", caminho: "/api/relatorios/1/pecas/5", tecnicoId: 3 });
    fila.adicionar(1, patch("/api/relatorios/1/pecas/6", { quantidade: -1 }));
    fila.adicionar(1, patch("/api/relatorios/1/pecas/7", { quantidade: 1 }));
    await fila.processar();
    expect(api.chamadas).toHaveLength(3);
    expect(eventos.map((e) => e.tipo)).toEqual(["descartado", "confirmado"]);
    expect(eventos[0].erro.message).toBe("Dados inválidos.");
  });
});
