import { describe, it, expect, vi } from "vitest";
import { criarApi, ErroApi, query } from "../../sistema/js/api.js";

const resposta = (status, corpo) =>
  new Response(corpo === undefined ? null : JSON.stringify(corpo), {
    status,
    headers: corpo === undefined ? {} : { "Content-Type": "application/json; charset=utf-8" },
  });

describe("api", () => {
  it("GET devolve os dados e não manda X-Tecnico", async () => {
    const fetch = vi.fn(async () => resposta(200, { papel: "tablet", nome: "Tablet 1" }));
    const api = criarApi({ fetch, tecnicoId: () => 3 });
    expect(await api.get("/api/sessao")).toEqual({ papel: "tablet", nome: "Tablet 1" });
    const [caminho, init] = fetch.mock.calls[0];
    expect(caminho).toBe("/api/sessao");
    expect(init).toMatchObject({ method: "GET", credentials: "same-origin" });
    expect(init.headers).toEqual({});
  });

  it("escrita manda JSON e o X-Tecnico do técnico atual (ou o forçado)", async () => {
    const fetch = vi.fn(async () => resposta(201, { id: 9 }));
    const api = criarApi({ fetch, tecnicoId: () => 3 });
    expect(await api.post("/api/relatorios/1/pecas", { descricao: "x" })).toEqual({ id: 9 });
    expect(fetch.mock.calls[0][1]).toMatchObject({
      method: "POST",
      body: JSON.stringify({ descricao: "x" }),
      headers: { "Content-Type": "application/json", "X-Tecnico": "3" },
    });
    await api.patch("/api/relatorios/1", { observacoes: "y" }, { tecnico: 7 });
    expect(fetch.mock.calls[1][1].headers["X-Tecnico"]).toBe("7");
  });

  it("FormData vai sem Content-Type (o navegador põe o boundary)", async () => {
    const fetch = vi.fn(async () => resposta(201, { id: 1 }));
    const api = criarApi({ fetch, tecnicoId: () => 3 });
    const form = new FormData();
    form.append("etapa", "chegada");
    await api.chamar("POST", "/api/relatorios/1/fotos", { form });
    const init = fetch.mock.calls[0][1];
    expect(init.body).toBe(form);
    expect(init.headers).toEqual({ "X-Tecnico": "3" });
  });

  it("erro da API vira ErroApi com os extras do contrato", async () => {
    const fetch = vi.fn(async () =>
      resposta(409, { erro: "Este relatório já foi enviado por Maria.", codigo: "nao_editavel", status_atual: "enviado" })
    );
    const api = criarApi({ fetch });
    const erro = await api.patch("/api/relatorios/1", {}).catch((e) => e);
    expect(erro).toBeInstanceOf(ErroApi);
    expect(erro).toMatchObject({ status: 409, codigo: "nao_editavel", statusAtual: "enviado", message: "Este relatório já foi enviado por Maria." });
    expect(erro.temporario).toBe(false);
  });

  it("sem rede vira status 0 / rede, e é temporário", async () => {
    const api = criarApi({ fetch: async () => { throw new TypeError("Failed to fetch"); } });
    const erro = await api.get("/api/sessao").catch((e) => e);
    expect(erro).toMatchObject({ status: 0, codigo: "rede", message: "Sem conexão com o servidor." });
    expect(erro.temporario).toBe(true);
    expect(new ErroApi(503).temporario).toBe(true);
    expect(new ErroApi(429, { codigo: "muitas_tentativas" }).temporario).toBe(true);
  });

  it("requisição pendurada é cancelada no tempo limite e vira erro temporário", async () => {
    const pendurado = (url, init) =>
      new Promise((_, rejeitar) => init.signal.addEventListener("abort", () => rejeitar(new DOMException("cancelado", "AbortError"))));
    const api = criarApi({ fetch: pendurado, tempoLimiteMs: 20 });
    const erro = await api.get("/api/relatorios").catch((e) => e);
    expect(erro).toMatchObject({ status: 0, codigo: "rede", message: "O servidor demorou a responder. Tente de novo." });
    expect(erro.temporario).toBe(true);
    // O tempo da chamada vence o padrão (upload de foto tem mais tempo).
    const devagar = vi.fn((url, init) => new Promise((ok) => setTimeout(() => ok(resposta(200, { ok: true })), 40)));
    expect(await criarApi({ fetch: devagar, tempoLimiteMs: 20 }).chamar("GET", "/x", { tempoLimiteMs: 200 })).toEqual({ status: 200, dados: { ok: true } });
  });

  it("401 sem_sessao avisa quem cuida da sessão", async () => {
    const aoPerderSessao = vi.fn();
    const api = criarApi({ fetch: async () => resposta(401, { erro: "Sessão expirada.", codigo: "sem_sessao" }), aoPerderSessao });
    await api.get("/api/relatorios").catch(() => {});
    expect(aoPerderSessao).toHaveBeenCalledOnce();
  });

  it("query ignora vazios", () => {
    expect(query({ status: "em_andamento", q: "", pagina: 2, os: null })).toBe("?status=em_andamento&pagina=2");
    expect(query({})).toBe("");
  });
});
