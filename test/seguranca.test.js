/**
 * Correções da auditoria de segurança: a API só atende no endereço oficial,
 * e um ataque de inundação não enche o banco (limites, limpeza, IPv6 e
 * tamanho do corpo).
 */
import { env } from "cloudflare:test";
import { describe, it, expect, vi } from "vitest";
import { BASE, chamar, cookieDe, criarUsuario, entrarEscritorio } from "./ajuda.js";
import { handle } from "../servidor/app.js";
import { ipDe } from "../servidor/http.js";
import { registrarTentativa } from "../servidor/limites.js";

const OFICIAL = "https://www.atraseven.com.br";
const DEPLOY_ANTIGO = "https://abc123.atraseven-site.pages.dev";
const comHosts = (hosts) => ({ ...env, HOSTS_DA_API: hosts });
const contar = async (tabela) => (await env.DB.prepare(`SELECT COUNT(*) AS n FROM ${tabela}`).first()).n;
const login = (corpo, cabecalhos) => chamar("POST", "/api/escritorio/login", { corpo, cabecalhos });
const HORA = 60 * 60 * 1000;
const DIA = 24 * HORA;
const ha = (ms) => new Date(Date.now() - ms).toISOString();
const daqui = (ms) => new Date(Date.now() + ms).toISOString();

describe("a API só atende no endereço oficial (HOSTS_DA_API)", () => {
  const producao = comHosts("www.atraseven.com.br");

  it("com a variável, um deploy antigo recebe 404 e o endereço oficial funciona", async () => {
    const antigo = await chamar("GET", "/api/sessao", { base: DEPLOY_ANTIGO, ambiente: producao });
    expect(antigo).toMatchObject({ status: 404, dados: { erro: "Não encontrado." } });

    const u = await criarUsuario();
    const login = await chamar("POST", "/api/escritorio/login", { corpo: { email: u.email, senha: u.senha }, base: OFICIAL, ambiente: producao });
    expect(login.status).toBe(200);
    const sessao = await chamar("GET", "/api/sessao", { cookie: cookieDe(login.res), base: OFICIAL, ambiente: producao });
    expect(sessao).toMatchObject({ status: 200, dados: { papel: "escritorio", nome: "Ana Escritório" } });
  });

  it("o deploy antigo é barrado antes de qualquer acesso ao banco", async () => {
    const u = await criarUsuario();
    const r = await chamar("POST", "/api/escritorio/login", { corpo: { email: u.email, senha: u.senha }, base: DEPLOY_ANTIGO, ambiente: producao });
    expect(r.status).toBe(404);
    expect(r.res.headers.get("Set-Cookie")).toBeNull();
    expect(await contar("tentativas")).toBe(0);
    expect(await contar("sessoes")).toBe(0);
  });

  it("localhost e 127.0.0.1 sempre passam", async () => {
    for (const base of ["http://localhost:8788", "http://127.0.0.1:8788"]) {
      expect(await chamar("GET", "/api/sessao", { base, ambiente: producao })).toMatchObject({ status: 401, dados: { codigo: "sem_sessao" } });
    }
  });

  it("[::1] também conta como endereço local", async () => {
    expect(await chamar("GET", "/api/sessao", { base: "http://[::1]:8788", ambiente: producao })).toMatchObject({ status: 401, dados: { codigo: "sem_sessao" } });
  });

  it("aceita mais de um endereço, separados por vírgula", async () => {
    const dois = comHosts(" www.atraseven.com.br , atraseven-site.pages.dev ");
    expect((await chamar("GET", "/api/sessao", { base: "https://atraseven-site.pages.dev", ambiente: dois })).status).toBe(401);
    expect((await chamar("GET", "/api/sessao", { base: OFICIAL, ambiente: dois })).status).toBe(401);
    expect((await chamar("GET", "/api/sessao", { base: DEPLOY_ANTIGO, ambiente: dois })).status).toBe(404);
  });

  it("sem a variável (preview e testes), qualquer endereço passa", async () => {
    expect(env.HOSTS_DA_API ?? "").toBe("");
    expect((await chamar("GET", "/api/sessao", { base: DEPLOY_ANTIGO })).status).toBe(401);
    expect((await chamar("GET", "/api/sessao", { base: DEPLOY_ANTIGO, ambiente: comHosts("") })).status).toBe(401);
  });
});

describe("inundação: limites que não enchem o banco", () => {
  it("com o IP bloqueado, o login responde 429 sem gravar a chave do e-mail", async () => {
    const ip = { "CF-Connecting-IP": "200.1.2.3" };
    for (let i = 0; i < 5; i++) {
      expect((await login({ email: `pessoa${i}@atraseven.com.br`, senha: "errada-123456" }, ip)).status).toBe(401);
    }
    const r = await login({ email: "outra@atraseven.com.br", senha: "errada-123456" }, ip);
    expect(r.status).toBe(429);
    expect(r.dados.codigo).toBe("muitas_tentativas");
    expect(await env.DB.prepare("SELECT 1 FROM tentativas WHERE chave = 'login-email:outra@atraseven.com.br'").first()).toBeNull();
  });

  it("chave bloqueada não grava mais: a contagem e a janela ficam como estavam", async () => {
    const QUINZE_MIN = 15 * 60 * 1000;
    for (let n = 1; n <= 5; n++) expect(await registrarTentativa(env, "teste:chave", QUINZE_MIN, 5)).toBe(n);
    const antes = await env.DB.prepare("SELECT * FROM tentativas WHERE chave = 'teste:chave'").first();
    for (let i = 0; i < 3; i++) expect(await registrarTentativa(env, "teste:chave", QUINZE_MIN, 5)).toBeGreaterThan(5);
    expect(await env.DB.prepare("SELECT * FROM tentativas WHERE chave = 'teste:chave'").first()).toEqual(antes);

    // Passada a janela, a chave volta a contar do 1.
    await env.DB.prepare("UPDATE tentativas SET janela_inicio = ? WHERE chave = 'teste:chave'").bind(ha(16 * 60 * 1000)).run();
    expect(await registrarTentativa(env, "teste:chave", QUINZE_MIN, 5)).toBe(1);
  });

  it("na ativação de tablet, o IP bloqueado também não grava mais", async () => {
    const ip = { "CF-Connecting-IP": "9.9.9.9" };
    for (let i = 0; i < 13; i++) await chamar("POST", "/api/tablets/ativar", { corpo: { codigo: "123" }, cabecalhos: ip });
    const { contagem } = await env.DB.prepare("SELECT contagem FROM tentativas WHERE chave = 'ativar-ip:9.9.9.9'").first();
    expect(contagem).toBe(10);
  });
});

describe("limpeza do que venceu", () => {
  async function semearVencidos() {
    await env.DB.batch([
      env.DB.prepare("INSERT INTO tentativas (chave, janela_inicio, contagem) VALUES ('velha', ?, 3), ('recente', ?, 1)").bind(ha(DIA + HORA), ha(HORA)),
      env.DB.prepare(
        "INSERT INTO sessoes (tipo, ref_id, token_hash, expira_em, criado_em) VALUES ('escritorio', 99, 'vencida', ?, ?), ('tablet', 99, 'valida', ?, ?)"
      ).bind(ha(1000), ha(DIA), daqui(HORA), ha(HORA)),
      env.DB.prepare(
        "INSERT INTO codigos_ativacao (nome, codigo_hash, expira_em, criado_em) VALUES ('Velho', 'vencido', ?, ?), ('Novo', 'valido', ?, ?)"
      ).bind(ha(1000), ha(HORA), daqui(HORA), ha(1000)),
    ]);
  }
  const lista = async (sql) => (await env.DB.prepare(sql).all()).results.map((l) => Object.values(l)[0]);
  const sobrou = async () => ({
    tentativas: await lista("SELECT chave FROM tentativas WHERE chave IN ('velha', 'recente')"),
    sessoes: await lista("SELECT token_hash FROM sessoes WHERE ref_id = 99"),
    codigos: await lista("SELECT codigo_hash FROM codigos_ativacao WHERE nome IN ('Velho', 'Novo')"),
  });
  const SO_O_VALIDO = { tentativas: ["recente"], sessoes: ["valida"], codigos: ["valido"] };

  const ativarComCodigoCerto = async (cookie, ambiente = env) => {
    const { dados } = await chamar("POST", "/api/tablets/codigo", { corpo: { nome: "Tablet limpeza" }, cookie });
    return chamar("POST", "/api/tablets/ativar", { corpo: { codigo: dados.codigo }, ambiente });
  };

  it("um login certo apaga tentativas de mais de 1 dia, sessões vencidas e códigos vencidos", async () => {
    const u = await criarUsuario();
    await semearVencidos();
    expect((await login({ email: u.email, senha: u.senha })).status).toBe(200);
    expect(await sobrou()).toEqual(SO_O_VALIDO);
  });

  it("uma ativação de tablet certa também limpa", async () => {
    const { cookie } = await entrarEscritorio();
    await semearVencidos();
    expect((await ativarComCodigoCerto(cookie)).status).toBe(201);
    expect(await sobrou()).toEqual(SO_O_VALIDO);
  });

  it("tentativas erradas (login e ativação) não apagam nada", async () => {
    await semearVencidos();
    const antes = await sobrou();
    expect((await login({ email: "ninguem@atraseven.com.br", senha: "qualquer-coisa-1" })).status).toBe(401);
    expect((await chamar("POST", "/api/tablets/ativar", { corpo: { codigo: "000000" } })).status).toBe(400);
    const depois = await sobrou();
    expect(depois).toEqual(antes);
    expect(depois.tentativas).toContain("velha");
    expect(depois.sessoes).toContain("vencida");
    expect(depois.codigos).toContain("vencido");
  });

  it("um erro na limpeza não impede o login nem a ativação", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const quebrado = { ...env, DB: { prepare: (sql) => env.DB.prepare(sql), batch: async () => { throw new Error("D1 fora do ar"); } } };
    const u = await criarUsuario();
    const { cookie } = await entrarEscritorio({ email: "outra@atraseven.com.br" });
    const r = await chamar("POST", "/api/escritorio/login", { corpo: { email: u.email, senha: u.senha }, ambiente: quebrado });
    expect(r.status).toBe(200);
    expect(cookieDe(r.res)).toBeTruthy();
    expect((await ativarComCodigoCerto(cookie, quebrado)).status).toBe(201);
    expect(log).toHaveBeenCalledWith("[api] falha na limpeza de vencidos:", "Error", "D1 fora do ar");
    log.mockRestore();
  });
});

describe("IPv6 conta pelo prefixo /64", () => {
  const ip = (valor) => ipDe(new Request("https://x/", { headers: valor ? { "CF-Connecting-IP": valor } : {} }));

  it("IPv4 fica como veio; sem o cabeçalho, vale 'local'", () => {
    expect(ip("200.1.2.3")).toBe("200.1.2.3");
    expect(ip(null)).toBe("local");
  });

  it("endereços do mesmo /64 dão a mesma chave, escritos de qualquer jeito", () => {
    const chave = "2001:db8:abcd:12::/64";
    for (const v of ["2001:db8:abcd:12:1:2:3:4", "2001:db8:abcd:12::1", "2001:0DB8:ABCD:0012:ffff:ffff:ffff:ffff", "2001:db8:abcd:12::"]) {
      expect(ip(v), v).toBe(chave);
    }
    expect(ip("2001:db8::1")).toBe("2001:db8:0:0::/64");
    expect(ip("2001:db8:0:0:5::")).toBe("2001:db8:0:0::/64");
    expect(ip("::1")).toBe("0:0:0:0::/64");
    expect(ip("2001:db8:abcd:13::1")).not.toBe(chave);
  });

  it("IPv4 escrito como IPv6 (::ffff:a.b.c.d) conta como o IPv4", () => {
    expect(ip("::ffff:200.1.2.3")).toBe("200.1.2.3");
  });

  it("no login, endereços diferentes do mesmo /64 dividem o limite do IP", async () => {
    for (let i = 1; i <= 5; i++) {
      const r = await login({ email: `pessoa${i}@atraseven.com.br`, senha: "errada-123456" }, { "CF-Connecting-IP": `2001:db8:abcd:12::${i}` });
      expect(r.status).toBe(401);
    }
    expect((await login({ email: "nova@atraseven.com.br", senha: "errada-123456" }, { "CF-Connecting-IP": "2001:db8:abcd:12:ffff::9" })).status).toBe(429);
    expect((await login({ email: "nova@atraseven.com.br", senha: "errada-123456" }, { "CF-Connecting-IP": "2001:db8:abcd:13::1" })).status).toBe(401);
  });
});

describe("tamanho do corpo JSON (até 64 KB)", () => {
  const LIMITE = 64 * 1024;
  // Corpo de login com exatamente `bytes` bytes.
  function corpoCom(bytes) {
    const base = JSON.stringify({ email: "ninguem@atraseven.com.br", senha: "" });
    return JSON.stringify({ email: "ninguem@atraseven.com.br", senha: "x".repeat(bytes - base.length) });
  }
  function emPedacos(texto) {
    const bytes = new TextEncoder().encode(texto);
    return new ReadableStream({
      start(controle) {
        for (let i = 0; i < bytes.length; i += 4096) controle.enqueue(bytes.slice(i, i + 4096));
        controle.close();
      },
    });
  }
  // Pedido sem Content-Length (corpo em fluxo), como um envio em partes.
  const semTamanho = (texto, cabecalhos = {}) =>
    new Request(`${BASE}/api/escritorio/login`, {
      method: "POST",
      headers: { Origin: BASE, "Content-Type": "application/json", ...cabecalhos },
      body: emPedacos(texto),
      duplex: "half",
    });

  it("acima de 64 KB é recusado com 413, antes de gravar qualquer coisa", async () => {
    const r = await chamar("POST", "/api/escritorio/login", { corpo: corpoCom(LIMITE + 1) });
    expect(r).toMatchObject({ status: 413, dados: { erro: "Pedido grande demais." } });
    expect(await contar("tentativas")).toBe(0);
  });

  it("até 64 KB passa", async () => {
    expect((await chamar("POST", "/api/escritorio/login", { corpo: corpoCom(LIMITE) })).status).toBe(401);
  });

  it("sem Content-Length, conta os bytes que chegam", async () => {
    const pedido = semTamanho(corpoCom(LIMITE + 1));
    expect(pedido.headers.get("Content-Length")).toBeNull();
    const res = await handle(pedido, env);
    expect(res.status).toBe(413);
    expect(await res.json()).toEqual({ erro: "Pedido grande demais." });
  });

  it("sem Content-Length, um pedido de tamanho normal é lido e atendido", async () => {
    const u = await criarUsuario();
    const res = await handle(semTamanho(JSON.stringify({ email: u.email, senha: u.senha })), env);
    expect(res.status).toBe(200);
  });

  it("um Content-Length menor que o corpo não engana a contagem", async () => {
    const res = await handle(semTamanho(corpoCom(LIMITE + 1), { "Content-Length": "100" }), env);
    expect(res.status).toBe(413);
  });

  it("conta bytes, não letras", async () => {
    // 40 mil "ç" são 40 mil letras, mas 80 mil bytes.
    const r = await chamar("POST", "/api/escritorio/login", { corpo: JSON.stringify({ email: "ana@atraseven.com.br", senha: "ç".repeat(40000) }) });
    expect(r.status).toBe(413);
  });

  it("vale para as rotas com sessão também", async () => {
    const { cookie } = await entrarEscritorio();
    const r = await chamar("POST", "/api/clientes", { corpo: JSON.stringify({ nome: "Alfa", contato: "x".repeat(LIMITE) }), cookie });
    expect(r).toMatchObject({ status: 413, dados: { erro: "Pedido grande demais." } });
  });
});
