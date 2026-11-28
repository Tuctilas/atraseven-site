import { env } from "cloudflare:test";
import { describe, it, expect } from "vitest";
import { chamar, cookieDe, entrarEscritorio, ativarTablet } from "./ajuda.js";

const gerar = (cookie, nome = "Tablet 1") => chamar("POST", "/api/tablets/codigo", { corpo: { nome }, cookie });
const ativar = (codigo, ip = "local") => chamar("POST", "/api/tablets/ativar", { corpo: { codigo }, cabecalhos: { "CF-Connecting-IP": ip } });

describe("código de ativação", () => {
  it("o escritório gera um código de 6 dígitos válido por 10 minutos", async () => {
    const { cookie } = await entrarEscritorio();
    const { status, dados } = await gerar(cookie);
    expect(status).toBe(201);
    expect(dados.codigo).toMatch(/^\d{6}$/);
    const minutos = (Date.parse(dados.expira_em) - Date.now()) / 60000;
    expect(minutos).toBeGreaterThan(9.9);
    expect(minutos).toBeLessThanOrEqual(10);
  });

  it("exige nome do tablet", async () => {
    const { cookie } = await entrarEscritorio();
    expect((await chamar("POST", "/api/tablets/codigo", { corpo: {}, cookie })).status).toBe(400);
  });

  it("o banco guarda só o hash do código", async () => {
    const { cookie } = await entrarEscritorio();
    const { dados } = await gerar(cookie);
    const linha = await env.DB.prepare("SELECT codigo_hash FROM codigos_ativacao").first();
    expect(linha.codigo_hash).not.toContain(dados.codigo);
    expect(linha.codigo_hash).toMatch(/^[0-9a-f]{64}$/);
  });
});

describe("ativação", () => {
  it("ativa o tablet com o código e dá cookie de 90 dias sem uso", async () => {
    const { cookie } = await entrarEscritorio();
    const { dados: c } = await gerar(cookie, "Tablet Galpão");
    const { status, dados, res } = await ativar(c.codigo);
    expect(status).toBe(201);
    expect(dados).toEqual({ papel: "tablet", nome: "Tablet Galpão" });
    expect(res.headers.get("Set-Cookie")).toContain("Max-Age=7776000");
    const dias = async () => (Date.parse((await env.DB.prepare("SELECT expira_em FROM sessoes WHERE tipo = 'tablet'").first()).expira_em) - Date.now()) / 86400000;
    expect(await dias()).toBeGreaterThan(89.9);
    expect(await dias()).toBeLessThanOrEqual(90);
    // Tablet em uso não percebe: cada uso renova os 90 dias.
    await env.DB.prepare("UPDATE sessoes SET expira_em = ? WHERE tipo = 'tablet'").bind(new Date(Date.now() + 86400000).toISOString()).run();
    expect((await chamar("GET", "/api/sessao", { cookie: cookieDe(res) })).status).toBe(200);
    expect(await dias()).toBeGreaterThan(89.9);
    const sessao = await chamar("GET", "/api/sessao", { cookie: cookieDe(res) });
    expect(sessao.dados).toEqual({
      papel: "tablet",
      nome: "Tablet Galpão",
      permissoes: { cadastrar_clientes: true, cadastrar_equipamentos: true, ver_historico: true },
    });
  });

  it("o código só serve uma vez", async () => {
    const { cookie } = await entrarEscritorio();
    const { dados: c } = await gerar(cookie);
    expect((await ativar(c.codigo)).status).toBe(201);
    const segunda = await ativar(c.codigo);
    expect(segunda.status).toBe(400);
    expect(segunda.dados.erro).toBe("Código inválido ou expirado. Peça um novo código ao escritório.");
  });

  it("código expirado não serve", async () => {
    const { cookie } = await entrarEscritorio();
    const { dados: c } = await gerar(cookie);
    await env.DB.prepare("UPDATE codigos_ativacao SET expira_em = ?").bind(new Date(Date.now() - 1000).toISOString()).run();
    expect((await ativar(c.codigo)).status).toBe(400);
  });

  it("5 códigos errados invalidam o código válido", async () => {
    const { cookie } = await entrarEscritorio();
    const { dados: c } = await gerar(cookie);
    const errado = c.codigo === "000000" ? "111111" : "000000";
    for (let i = 0; i < 5; i++) expect((await ativar(errado)).status).toBe(400);
    expect((await ativar(c.codigo)).status).toBe(400);
  });

  it("limita a 10 tentativas por hora por IP", async () => {
    for (let i = 0; i < 10; i++) expect((await ativar("123", "9.9.9.9")).status).toBe(400);
    const r = await ativar("123", "9.9.9.9");
    expect(r.status).toBe(429);
    expect(r.dados.erro).toBe("Muitas tentativas. Aguarde uma hora e tente de novo.");
  });

  it("tentativas simultâneas respeitam o limite por IP", async () => {
    const respostas = await Promise.all(Array.from({ length: 12 }, () => ativar("123", "9.8.7.6")));
    const statuses = respostas.map((r) => r.status);
    expect(statuses.filter((s) => s === 400)).toHaveLength(10);
    expect(statuses.filter((s) => s === 429)).toHaveLength(2);
  });

  it("erros simultâneos invalidam o código", async () => {
    const { cookie } = await entrarEscritorio();
    const { dados: c } = await gerar(cookie);
    const errado = c.codigo === "000000" ? "111111" : "000000";
    const respostas = await Promise.all(Array.from({ length: 5 }, (_, i) => ativar(errado, `10.1.1.${i}`)));
    expect(respostas.every((r) => r.status === 400)).toBe(true);
    expect((await ativar(c.codigo, "10.1.1.50")).status).toBe(400);
  });
});

describe("gestão de tablets", () => {
  it("lista e revoga; o tablet revogado perde o acesso na hora", async () => {
    const { cookie } = await entrarEscritorio();
    const tablet = await ativarTablet(cookie, "Tablet 1");
    const lista = await chamar("GET", "/api/tablets", { cookie });
    expect(lista.dados).toHaveLength(1);
    expect(lista.dados[0]).toMatchObject({ nome: "Tablet 1", revogado_em: null });
    expect(lista.dados[0].ultimo_uso_em).not.toBeNull();

    const r = await chamar("POST", `/api/tablets/${lista.dados[0].id}/revogar`, { cookie });
    expect(r).toMatchObject({ status: 200, dados: { ok: true } });
    expect((await chamar("GET", "/api/sessao", { cookie: tablet })).status).toBe(401);
    const depois = await chamar("GET", "/api/tablets", { cookie });
    expect(depois.dados[0].revogado_em).not.toBeNull();
  });

  it("revogar tablet inexistente é 404", async () => {
    const { cookie } = await entrarEscritorio();
    expect((await chamar("POST", "/api/tablets/999/revogar", { cookie })).status).toBe(404);
  });

  it("tablet não gera código nem lista tablets", async () => {
    const { cookie } = await entrarEscritorio();
    const tablet = await ativarTablet(cookie);
    expect((await gerar(tablet)).status).toBe(403);
    expect((await chamar("GET", "/api/tablets", { cookie: tablet })).status).toBe(403);
  });
});
