import { env } from "cloudflare:test";
import { describe, it, expect } from "vitest";
import { BASE, chamar, cookieDe, criarUsuario, entrarEscritorio, ativarTablet } from "./ajuda.js";
import { onRequest } from "../functions/api/[[rota]].js";
import { papeisDe } from "../servidor/sessao.js";

const login = (corpo, cabecalhos) => chamar("POST", "/api/escritorio/login", { corpo, cabecalhos });
const HORA = 60 * 60 * 1000;
/** O admin tem todos os módulos; a equipe nasce com Relatórios e Clientes. */
const TODOS_OS_MODULOS = ["relatorios", "clientes", "tecnicos", "tipos", "tablets", "site"];
const MODULOS_PADRAO = ["relatorios", "clientes"];

describe("login do escritório", () => {
  it("entra com e-mail (sem diferenciar maiúsculas) e senha certos", async () => {
    const u = await criarUsuario();
    const { status, dados, res } = await login({ email: "ANA@atraseven.com.br", senha: u.senha });
    expect(status).toBe(200);
    expect(dados).toEqual({ papel: "escritorio", nome: "Ana Escritório", admin: true, modulos: TODOS_OS_MODULOS });
    expect(res.headers.get("Set-Cookie")).toMatch(
      /^__Host-atra_sessao=[0-9a-f]{64}; Path=\/; HttpOnly; Secure; SameSite=Strict; Max-Age=28800$/
    );
  });

  it("senha errada e e-mail inexistente recebem a mesma resposta", async () => {
    await criarUsuario();
    const errada = await login({ email: "ana@atraseven.com.br", senha: "outra-senha-1" });
    const inexistente = await login({ email: "ninguem@atraseven.com.br", senha: "outra-senha-1" });
    expect(errada.status).toBe(401);
    expect(inexistente.status).toBe(401);
    expect(errada.dados).toEqual({ erro: "E-mail ou senha inválidos." });
    expect(inexistente.dados).toEqual(errada.dados);
  });

  it("usuário desativado não entra", async () => {
    const u = await criarUsuario({ ativo: false });
    expect((await login({ email: u.email, senha: u.senha })).status).toBe(401);
  });

  it("bloqueia o IP após 5 falhas e libera depois de 15 minutos", async () => {
    const u = await criarUsuario();
    const ip = { "CF-Connecting-IP": "200.1.2.3" };
    for (let i = 0; i < 5; i++) {
      expect((await login({ email: u.email, senha: "errada-123456" }, ip)).status).toBe(401);
    }
    const bloqueado = await login({ email: u.email, senha: u.senha }, ip);
    expect(bloqueado.status).toBe(429);
    expect(bloqueado.dados.erro).toBe("Muitas tentativas. Aguarde 15 minutos e tente de novo.");

    const ha16min = new Date(Date.now() - 16 * 60 * 1000).toISOString();
    await env.DB.prepare("UPDATE tentativas SET janela_inicio = ?").bind(ha16min).run();
    expect((await login({ email: u.email, senha: u.senha }, ip)).status).toBe(200);
  });

  it("bloqueia o e-mail após 5 falhas vindas de IPs diferentes", async () => {
    const u = await criarUsuario();
    for (let i = 0; i < 5; i++) {
      await login({ email: u.email, senha: "errada-123456" }, { "CF-Connecting-IP": `10.0.0.${i}` });
    }
    expect((await login({ email: u.email, senha: u.senha }, { "CF-Connecting-IP": "10.0.0.99" })).status).toBe(429);
  });

  it("tentativas simultâneas não furam o limite", async () => {
    const u = await criarUsuario();
    const ip = { "CF-Connecting-IP": "200.9.9.9" };
    const respostas = await Promise.all(
      Array.from({ length: 8 }, () => login({ email: u.email, senha: "errada-123456" }, ip))
    );
    const statuses = respostas.map((r) => r.status);
    expect(statuses.filter((s) => s === 401)).toHaveLength(5);
    expect(statuses.filter((s) => s === 429)).toHaveLength(3);
  });

  it("login certo não gasta a cota do IP", async () => {
    const u = await criarUsuario();
    const ip = { "CF-Connecting-IP": "200.8.8.8" };
    for (let i = 0; i < 4; i++) {
      expect((await login({ email: u.email, senha: "errada-123456" }, ip)).status).toBe(401);
    }
    for (let i = 0; i < 3; i++) {
      expect((await login({ email: u.email, senha: u.senha }, ip)).status).toBe(200);
    }
    expect((await login({ email: u.email, senha: "errada-123456" }, ip)).status).toBe(401);
  });

  it("a equipe entra sem acesso de admin", async () => {
    const u = await criarUsuario({ papel: "equipe" });
    const { dados } = await login({ email: u.email, senha: u.senha });
    expect(dados).toEqual({ papel: "escritorio", nome: "Ana Escritório", admin: false, modulos: MODULOS_PADRAO });
  });

  it("com 'manter conectado', a sessão e o cookie valem 30 dias sem uso; sem, 8 horas", async () => {
    const u = await criarUsuario();
    const manter = await login({ email: u.email, senha: u.senha, manter: true });
    expect(manter.res.headers.get("Set-Cookie")).toMatch(/; Max-Age=2592000$/);
    const curto = await login({ email: u.email, senha: u.senha });
    expect(curto.res.headers.get("Set-Cookie")).toMatch(/; Max-Age=28800$/);
    const { results } = await env.DB.prepare("SELECT lembrar, expira_em FROM sessoes ORDER BY id").all();
    expect(results.map((s) => s.lembrar)).toEqual([1, 0]);
    const dias = (Date.parse(results[0].expira_em) - Date.now()) / 86400000;
    expect(dias).toBeGreaterThan(29.9);
    expect(dias).toBeLessThanOrEqual(30);
  });

  it("só um true de verdade liga o 'manter conectado'", async () => {
    const u = await criarUsuario();
    const r = await login({ email: u.email, senha: u.senha, manter: "sim" });
    expect(r.res.headers.get("Set-Cookie")).toMatch(/; Max-Age=28800$/);
  });
});

describe("sessão", () => {
  it("sem cookie, /api/sessao responde 401 com codigo sem_sessao", async () => {
    const { status, dados } = await chamar("GET", "/api/sessao");
    expect(status).toBe(401);
    expect(dados).toEqual({ erro: "Sessão expirada. Entre novamente.", codigo: "sem_sessao" });
  });

  it("com cookie, devolve o papel e renova o cookie", async () => {
    const { cookie } = await entrarEscritorio();
    const { status, dados, res } = await chamar("GET", "/api/sessao", { cookie });
    expect(status).toBe(200);
    expect(dados).toEqual({ papel: "escritorio", nome: "Ana Escritório", admin: true, modulos: TODOS_OS_MODULOS });
    expect(cookieDe(res)).toBe(cookie);
  });

  it("sessão expirada é recusada", async () => {
    const { cookie } = await entrarEscritorio();
    await env.DB.prepare("UPDATE sessoes SET expira_em = ?").bind(new Date(Date.now() - 1000).toISOString()).run();
    expect((await chamar("GET", "/api/sessao", { cookie })).status).toBe(401);
  });

  it("logout apaga a sessão e o cookie, e pede ao navegador para limpar o cache", async () => {
    const { cookie } = await entrarEscritorio();
    const { status, res } = await chamar("POST", "/api/escritorio/logout", { cookie });
    expect(status).toBe(200);
    expect(res.headers.get("Set-Cookie")).toContain("Max-Age=0");
    expect(res.headers.get("Clear-Site-Data")).toBe('"cache"');
    expect((await chamar("GET", "/api/sessao", { cookie })).status).toBe(401);
  });

  it("o papel vale na hora, sem novo login", async () => {
    const { id, cookie } = await entrarEscritorio();
    expect((await chamar("GET", "/api/usuarios", { cookie })).status).toBe(200);
    await env.DB.prepare("UPDATE usuarios_escritorio SET papel = 'equipe' WHERE id = ?").bind(id).run();
    expect((await chamar("GET", "/api/sessao", { cookie })).dados).toEqual({ papel: "escritorio", nome: "Ana Escritório", admin: false, modulos: MODULOS_PADRAO });
    expect((await chamar("GET", "/api/usuarios", { cookie })).status).toBe(403);
    expect((await chamar("GET", "/api/relatorios", { cookie })).status).toBe(200);
  });

  it("a sessão de 30 dias renova com os mesmos 30 dias a cada uso, e o cookie também", async () => {
    const u = await criarUsuario();
    const cookie = cookieDe((await login({ email: u.email, senha: u.senha, manter: true })).res);
    const amanha = new Date(Date.now() + 86400000).toISOString();
    await env.DB.prepare("UPDATE sessoes SET expira_em = ?").bind(amanha).run();
    const r = await chamar("GET", "/api/sessao", { cookie });
    expect(r.status).toBe(200);
    expect(r.res.headers.getSetCookie()[0]).toMatch(/; Max-Age=2592000$/);
    const { expira_em } = await env.DB.prepare("SELECT expira_em FROM sessoes").first();
    expect((Date.parse(expira_em) - Date.now()) / 86400000).toBeGreaterThan(29.9);
  });

  it("sair encerra também a sessão de 30 dias", async () => {
    const u = await criarUsuario();
    const cookie = cookieDe((await login({ email: u.email, senha: u.senha, manter: true })).res);
    expect((await chamar("POST", "/api/escritorio/logout", { cookie })).status).toBe(200);
    expect((await chamar("GET", "/api/sessao", { cookie })).status).toBe(401);
  });
});

describe("cookie __Host-atra_sessao (com a troca do nome antigo, atra_sessao)", () => {
  const APAGA_NOVO = "__Host-atra_sessao=; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=0";
  const APAGA_ANTIGO = "atra_sessao=; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=0";
  const tokenDe = (cookie) => cookie.split("=")[1];

  it("toda resposta que renova grava o nome novo e apaga o antigo", async () => {
    const { cookie } = await entrarEscritorio();
    const { res } = await chamar("GET", "/api/sessao", { cookie });
    expect(res.headers.getSetCookie()).toEqual([
      `__Host-atra_sessao=${tokenDe(cookie)}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=28800`,
      APAGA_ANTIGO,
    ]);
  });

  it("o cookie antigo continua valendo, e a resposta já troca pelo novo", async () => {
    const { cookie } = await entrarEscritorio();
    const r = await chamar("GET", "/api/sessao", { cookie: `atra_sessao=${tokenDe(cookie)}` });
    expect(r.status).toBe(200);
    expect(r.dados.nome).toBe("Ana Escritório");
    const [novo, antigo] = r.res.headers.getSetCookie();
    expect(novo).toMatch(new RegExp(`^__Host-atra_sessao=${tokenDe(cookie)}; `));
    expect(antigo).toBe(APAGA_ANTIGO);
  });

  it("o tablet ativado com o nome antigo também continua, sem ativar de novo", async () => {
    const { cookie } = await entrarEscritorio();
    const tablet = await ativarTablet(cookie);
    const r = await chamar("GET", "/api/sessao", { cookie: `atra_sessao=${tokenDe(tablet)}` });
    expect(r.dados).toMatchObject({ papel: "tablet", nome: "Tablet 1" });
    expect(r.res.headers.getSetCookie()[0]).toMatch(/^__Host-atra_sessao=[0-9a-f]{64}; .*Max-Age=7776000$/);
  });

  it("com os dois cookies, vale o novo (mesmo com o antigo antes)", async () => {
    const ana = await entrarEscritorio();
    const bia = await entrarEscritorio({ nome: "Bia", email: "bia@atraseven.com.br", papel: "equipe" });
    const r = await chamar("GET", "/api/sessao", { cookie: `atra_sessao=${tokenDe(bia.cookie)}; ${ana.cookie}` });
    expect(r.dados).toEqual({ papel: "escritorio", nome: "Ana Escritório", admin: true, modulos: TODOS_OS_MODULOS });
  });

  it("logout e 'sair de todos' apagam os dois", async () => {
    const um = await entrarEscritorio();
    const sair = await chamar("POST", "/api/escritorio/logout", { cookie: um.cookie });
    expect(sair.res.headers.getSetCookie()).toEqual([APAGA_NOVO, APAGA_ANTIGO]);
    const outro = cookieDe((await login({ email: um.email, senha: um.senha })).res);
    const todos = await chamar("POST", "/api/escritorio/sair-de-todos", { cookie: outro });
    expect(todos.res.headers.getSetCookie()).toEqual([APAGA_NOVO, APAGA_ANTIGO]);
  });
});

describe("prazo máximo da sessão do escritório", () => {
  // Muda a hora do login (criado_em); a validade deslizante (expira_em) continua no futuro.
  const loginHa = (ms) => env.DB.prepare("UPDATE sessoes SET criado_em = ?").bind(new Date(Date.now() - ms).toISOString()).run();

  it("com 'manter conectado', vale até 90 dias desde o login, mesmo sendo usada todo dia", async () => {
    const u = await criarUsuario();
    const cookie = cookieDe((await login({ email: u.email, senha: u.senha, manter: true })).res);
    await loginHa(89 * 24 * HORA);
    expect((await chamar("GET", "/api/sessao", { cookie })).status).toBe(200);
    await loginHa(90 * 24 * HORA + HORA);
    expect((await chamar("GET", "/api/sessao", { cookie })).dados).toEqual({ erro: "Sessão expirada. Entre novamente.", codigo: "sem_sessao" });
  });

  it("sem 'manter conectado', vale até 24 h desde o login, mesmo em uso", async () => {
    const u = await criarUsuario();
    const cookie = cookieDe((await login({ email: u.email, senha: u.senha })).res);
    await loginHa(23 * HORA);
    expect((await chamar("GET", "/api/sessao", { cookie })).status).toBe(200);
    await loginHa(25 * HORA);
    expect((await chamar("GET", "/api/sessao", { cookie })).status).toBe(401);
  });

  it("o tablet fica de fora: só expira parado", async () => {
    const { cookie } = await entrarEscritorio();
    const tablet = await ativarTablet(cookie);
    await env.DB.prepare("UPDATE sessoes SET criado_em = ? WHERE tipo = 'tablet'").bind(new Date(Date.now() - 400 * 24 * HORA).toISOString()).run();
    expect((await chamar("GET", "/api/sessao", { cookie: tablet })).status).toBe(200);
  });
});

describe("sair de todos os computadores", () => {
  it("apaga todas as sessões de escritório da pessoa, inclusive a atual, e não toca nas de outra", async () => {
    const ana = await criarUsuario();
    const bia = await criarUsuario({ nome: "Bia", email: "bia@atraseven.com.br", papel: "equipe" });
    const entrar = async (u, manter) => cookieDe((await login({ email: u.email, senha: u.senha, manter })).res);
    const anaAqui = await entrar(ana, false);
    const anaEmCasa = await entrar(ana, true);
    const daBia = await entrar(bia, false);
    // O tablet tem o mesmo número da Ana: só as sessões do escritório caem.
    const tablet = await ativarTablet(anaAqui);
    expect((await env.DB.prepare("SELECT id FROM tablets").first()).id).toBe(ana.id);

    const r = await chamar("POST", "/api/escritorio/sair-de-todos", { cookie: anaAqui });
    expect(r).toMatchObject({ status: 200, dados: { ok: true } });
    expect(r.res.headers.get("Set-Cookie")).toContain("Max-Age=0");
    expect(r.res.headers.get("Clear-Site-Data")).toBe('"cache"');
    for (const cookie of [anaAqui, anaEmCasa]) expect((await chamar("GET", "/api/sessao", { cookie })).status).toBe(401);
    expect((await chamar("GET", "/api/sessao", { cookie: daBia })).status).toBe(200);
    expect((await chamar("GET", "/api/sessao", { cookie: tablet })).status).toBe(200);
  });
});

describe("proteções gerais", () => {
  it("escrita com Origin de outro site é recusada (CSRF)", async () => {
    const u = await criarUsuario();
    const { status, dados } = await login({ email: u.email, senha: u.senha }, { Origin: "https://malicioso.example" });
    expect(status).toBe(403);
    expect(dados).toEqual({ erro: "Origem não permitida." });
  });

  it("rota inexistente é 404 e método errado é 405, ambos em JSON", async () => {
    expect(await chamar("GET", "/api/nada")).toMatchObject({ status: 404, dados: { erro: "Não encontrado." } });
    expect(await chamar("PUT", "/api/sessao")).toMatchObject({ status: 405, dados: { erro: "Método não permitido." } });
  });

  it("corpo inválido é 400", async () => {
    expect((await chamar("POST", "/api/escritorio/login", { corpo: "{quebrado" })).status).toBe(400);
  });

  it("toda resposta tem no-store, nosniff e noindex", async () => {
    const { res } = await chamar("GET", "/api/sessao");
    expect(res.headers.get("Cache-Control")).toBe("no-store");
    expect(res.headers.get("X-Content-Type-Options")).toBe("nosniff");
    expect(res.headers.get("X-Robots-Tag")).toBe("noindex, nofollow");
  });

  it("a Pages Function repassa para o servidor", async () => {
    const res = await onRequest({ request: new Request(`${BASE}/api/sessao`), env });
    expect(res.status).toBe(401);
  });
});

describe("papéis da sessão", () => {
  it("tablet; equipe com os módulos marcados; admin com todos (o admin também é escritório)", () => {
    expect(papeisDe("tablet", undefined)).toEqual(["tablet"]);
    expect(papeisDe("escritorio", "equipe", "relatorios,clientes")).toEqual(["escritorio", "mod:relatorios", "mod:clientes"]);
    expect(papeisDe("escritorio", "equipe", "site,xyz,site")).toEqual(["escritorio", "mod:site"]);
    expect(papeisDe("escritorio", "equipe", "")).toEqual(["escritorio"]);
    expect(papeisDe("escritorio", "equipe")).toEqual(["escritorio"]);
    const todos = TODOS_OS_MODULOS.map((chave) => `mod:${chave}`);
    expect(papeisDe("escritorio", "admin", "")).toEqual(["escritorio", "admin", ...todos]);
    expect(papeisDe("escritorio", "admin", "relatorios,clientes")).toEqual(["escritorio", "admin", ...todos]);
  });
});
