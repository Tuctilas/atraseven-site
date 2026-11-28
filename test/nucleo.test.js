import { describe, it, expect } from "vitest";
import { ErroHttp, json, respostaErro, lerJson } from "../servidor/http.js";
import { texto, textos, numero, opcao, booleano, dataIso, idDaRota, exigirAlgo, presente } from "../servidor/validar.js";
import { criarRoteador } from "../servidor/roteador.js";
import { padraoLike, comAtivo } from "../servidor/db.js";

const motivo = (fn) => { try { fn(); } catch (e) { return { status: e.status, ...e.extra }; } return null; };

describe("http", () => {
  it("json responde com tipo e status", async () => {
    const r = json({ a: 1 }, 201, { "X-Teste": "1" });
    expect(r.status).toBe(201);
    expect(r.headers.get("Content-Type")).toBe("application/json; charset=utf-8");
    expect(r.headers.get("X-Teste")).toBe("1");
    expect(await r.json()).toEqual({ a: 1 });
  });

  it("respostaErro usa status e extras do ErroHttp", async () => {
    const r = respostaErro(new ErroHttp(409, "Conflito.", { codigo: "x" }));
    expect(r.status).toBe(409);
    expect(await r.json()).toEqual({ erro: "Conflito.", codigo: "x" });
  });

  it("respostaErro esconde erros inesperados atrás de 500 genérico", async () => {
    const r = respostaErro(new TypeError("detalhe interno"));
    expect(r.status).toBe(500);
    expect(await r.json()).toEqual({ erro: "Erro interno. Tente de novo." });
  });

  it("lerJson recusa corpo que não é objeto", async () => {
    const req = (corpo) => new Request("https://x/", { method: "POST", body: corpo });
    expect(await lerJson(req('{"a":1}'))).toEqual({ a: 1 });
    await expect(lerJson(req("[1]"))).rejects.toMatchObject({ status: 400 });
    await expect(lerJson(req("não é json"))).rejects.toMatchObject({ status: 400 });
  });
});

describe("validar", () => {
  it("texto apara, aplica obrigatório e tamanho", () => {
    expect(texto({ n: "  Ana  " }, "n")).toBe("Ana");
    expect(texto({ n: "   " }, "n")).toBeNull();
    expect(motivo(() => texto({}, "n", { obrigatorio: true }))).toEqual({ status: 400, campos: { n: "obrigatório" } });
    expect(motivo(() => texto({ n: "abcd" }, "n", { max: 3 }))).toEqual({ status: 400, campos: { n: "máximo de 3 caracteres" } });
    expect(motivo(() => texto({ n: 5 }, "n"))).toEqual({ status: 400, campos: { n: "deve ser texto" } });
  });

  it("textos lê só os campos presentes no modo parcial", () => {
    const regras = { a: { obrigatorio: true }, b: {} };
    expect(textos({ a: "x" }, regras)).toEqual({ a: "x", b: null });
    expect(textos({ b: "y" }, regras, { parcial: true })).toEqual({ b: "y" });
  });

  it("numero valida tipo, faixa, inteiro e passo", () => {
    expect(numero({ h: 1.25 }, "h", { passo: 0.25 })).toBe(1.25);
    expect(numero({}, "h")).toBeNull();
    expect(motivo(() => numero({ h: "1" }, "h"))).toEqual({ status: 400, campos: { h: "deve ser número" } });
    expect(motivo(() => numero({ h: 1.3 }, "h", { passo: 0.25 }))).toEqual({ status: 400, campos: { h: "deve ser múltiplo de 0.25" } });
    expect(motivo(() => numero({ h: 1.5 }, "h", { inteiro: true }))).toEqual({ status: 400, campos: { h: "deve ser número inteiro" } });
    expect(motivo(() => numero({ h: 0 }, "h", { min: 1, max: 5 }))).toEqual({ status: 400, campos: { h: "deve estar entre 1 e 5" } });
  });

  it("opcao, booleano e dataIso", () => {
    expect(opcao({ s: "ok" }, "s", ["ok", "na"])).toBe("ok");
    expect(motivo(() => opcao({ s: "x" }, "s", ["ok", "na"]))).toEqual({ status: 400, campos: { s: "deve ser um de: ok, na" } });
    expect(booleano({ a: false }, "a")).toBe(false);
    expect(motivo(() => booleano({ a: 1 }, "a"))).toEqual({ status: 400, campos: { a: "deve ser verdadeiro ou falso" } });
    expect(dataIso({ d: "2026-11-27" }, "d")).toBe("2026-11-27");
    expect(motivo(() => dataIso({ d: "2026-02-30" }, "d"))).toEqual({ status: 400, campos: { d: "data inválida (use AAAA-MM-DD)" } });
    expect(motivo(() => dataIso({ d: "27/11/2026" }, "d"))).toEqual({ status: 400, campos: { d: "data inválida (use AAAA-MM-DD)" } });
  });

  it("idDaRota aceita só inteiros positivos e devolve 404 para o resto", () => {
    expect(idDaRota("12")).toBe(12);
    expect(motivo(() => idDaRota("abc")).status).toBe(404);
    expect(motivo(() => idDaRota("0")).status).toBe(404);
    for (const ruim of ["1e2", "0x10", " 12 ", "+5"]) {
      expect(motivo(() => idDaRota(ruim)).status).toBe(404);
    }
  });

  it("exigirAlgo e presente", () => {
    expect(motivo(() => exigirAlgo({}))).toEqual({ status: 400 });
    expect(exigirAlgo({ a: 1 })).toEqual({ a: 1 });
    expect(presente({ a: undefined }, "a")).toBe(true);
    expect(presente({}, "a")).toBe(false);
  });
});

describe("roteador", () => {
  const r = criarRoteador();
  const h = () => null;
  r.add("GET", "/api/coisas/contagem", ["escritorio"], h);
  r.add("GET", "/api/coisas/:id", ["escritorio"], h);
  r.add("PATCH", "/api/coisas/:id/itens/:item_id", ["tablet"], h);

  it("acha a rota e extrai parâmetros", () => {
    const a = r.achar("PATCH", "/api/coisas/7/itens/9");
    expect(a.params).toEqual({ id: "7", item_id: "9" });
    expect(a.rota.papeis).toEqual(["tablet"]);
  });

  it("respeita a ordem de registro", () => {
    expect(r.achar("GET", "/api/coisas/contagem").params).toEqual({});
  });

  it("distingue caminho inexistente de método errado", () => {
    expect(r.achar("GET", "/api/nada")).toEqual({ rota: null, metodoErrado: false });
    expect(r.achar("DELETE", "/api/coisas/7")).toEqual({ rota: null, metodoErrado: true });
  });

  it("parâmetro malformado não derruba o roteador e vira 404", () => {
    expect(r.achar("GET", "/api/coisas/%E0%A4%A")).toEqual({ rota: null, metodoErrado: false });
  });
});

describe("db", () => {
  it("padraoLike escapa curingas", () => {
    expect(padraoLike("50%_a\\b")).toBe("%50\\%\\_a\\\\b%");
  });
  it("comAtivo converte 0/1 em booleano", () => {
    expect(comAtivo({ id: 1, ativo: 1 })).toEqual({ id: 1, ativo: true });
    expect(comAtivo({ id: 1, ativo: 0 })).toEqual({ id: 1, ativo: false });
  });
});
