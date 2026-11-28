/**
 * senha.test.js | "Esqueci minha senha", o link de criar senha (convite ou
 * senha nova), o convite e o link de nova senha mandados pela tela Usuários,
 * e o login de quem ainda não criou a senha. A chave e o endereço do Resend
 * são de mentira (vitest.config.mjs) e o fetch é interceptado: cada e-mail
 * cai na lista `emails`, e o token sai do link que está dentro dele.
 */
import { env, createExecutionContext, waitOnExecutionContext } from "cloudflare:test";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { BASE, chamar, cookieDe, criarUsuario, entrarEscritorio } from "./ajuda.js";
import { handle } from "../servidor/app.js";
import { sha256Hex } from "../servidor/cripto.js";
import { criarSessao, cookieSessao } from "../servidor/sessao.js";
import { criarTokenSenha, linkDeSenha, mandarLinkDeSenha } from "../servidor/tokens-senha.js";

let emails;
let rede;

beforeEach(() => {
  emails = [];
  rede = vi.spyOn(globalThis, "fetch").mockImplementation(async (url, opcoes) => {
    emails.push({ url: String(url), cabecalhos: new Headers(opcoes.headers), ...JSON.parse(opcoes.body) });
    return new Response('{"id":"teste"}', { status: 200 });
  });
});

afterEach(() => {
  vi.restoreAllMocks();
});

const IP = "200.10.20.30";
const esqueci = (email, ip = IP, ambiente) =>
  chamar("POST", "/api/escritorio/esqueci", { corpo: { email }, cabecalhos: { "CF-Connecting-IP": ip }, ambiente });
const consultar = (token) => chamar("POST", "/api/escritorio/senha/consultar", { corpo: { token } });
const definir = (corpo, ip = IP) => chamar("POST", "/api/escritorio/senha", { corpo, cabecalhos: { "CF-Connecting-IP": ip } });
const login = (email, senha) => chamar("POST", "/api/escritorio/login", { corpo: { email, senha } });

/** O token que está no link do e-mail. */
const tokenDo = (email) => email.text.match(/\/sistema\/#\/senha\/([0-9a-f]{64})\n/)[1];
const tokens = async () => (await env.DB.prepare("SELECT * FROM tokens_senha ORDER BY id").all()).results;
const horasAte = (iso) => (Date.parse(iso) - Date.now()) / 3600000;
const LINK_INVALIDO = { erro: "Este link não vale mais. Peça um novo.", codigo: "link_invalido" };
const FACIL = { senha: "fácil de adivinhar: evite o nome da empresa, o seu e-mail, palavras como senha e sequências como 123456" };
const contagemDe = async (chave) => (await env.DB.prepare("SELECT contagem FROM tentativas WHERE chave = ?").bind(chave).first())?.contagem;
const TEXTO_CONVITE = (nome, link) =>
  `Olá, ${nome}.\n\nVocê foi convidado para o sistema de relatórios da ATRA SEVEN. Para criar sua senha, abra o link abaixo (vale por 72 horas):\n\n` +
  `${link}\n\nSe você não esperava este e-mail, pode ignorá-lo.`;
/** Criar a senha devolve a mesma sessão do login: o admin tem todos os módulos; a equipe nasce com Relatórios e Clientes. */
const TODOS_OS_MODULOS = ["relatorios", "clientes", "tecnicos", "tipos", "tablets", "site"];
const MODULOS_PADRAO = ["relatorios", "clientes"];

/** Usuário de convite ainda não aceito: sem senha. */
async function criarConvidado({ nome = "Bia Convidada", email = "bia@atraseven.com.br" } = {}) {
  const linha = await env.DB.prepare(
    "INSERT INTO usuarios_escritorio (nome, email, senha_hash, senha_salt, ativo, papel, criado_em) VALUES (?, ?, '', '', 1, 'equipe', ?) RETURNING id"
  ).bind(nome, email, new Date().toISOString()).first();
  return { id: linha.id, email };
}

/** Falha se a promessa demorar: a resposta não pode ficar esperando o e-mail. */
function semEsperar(promessa, ms = 3000) {
  let relogio;
  const limite = new Promise((_, falhar) => {
    relogio = setTimeout(() => falhar(new Error("a resposta ficou esperando o e-mail")), ms);
  });
  return Promise.race([promessa, limite]).finally(() => clearTimeout(relogio));
}

describe("Esqueci minha senha", () => {
  it("e-mail desconhecido: 200 { ok: true }, sem link e sem e-mail", async () => {
    await criarUsuario();
    const r = await esqueci("ninguem@atraseven.com.br");
    expect(r.status).toBe(200);
    expect(r.dados).toEqual({ ok: true });
    expect(await tokens()).toEqual([]);
    expect(emails).toEqual([]);
  });

  it("usuário ativo: um link de 1 hora (o banco guarda só o hash) e o e-mail com ele, que vale na consulta", async () => {
    const u = await criarUsuario();
    const r = await esqueci("  ANA@atraseven.com.br ");
    expect(r).toMatchObject({ status: 200, dados: { ok: true } });

    const [linha, ...resto] = await tokens();
    expect(resto).toEqual([]);
    expect(linha).toMatchObject({ usuario_id: u.id, finalidade: "redefinicao", usado_em: null });
    expect(horasAte(linha.expira_em)).toBeGreaterThan(0.99);
    expect(horasAte(linha.expira_em)).toBeLessThanOrEqual(1);

    expect(emails).toHaveLength(1);
    const [email] = emails;
    expect(email.url).toBe("https://resend.invalid/emails");
    expect(email.cabecalhos.get("Authorization")).toBe("Bearer re_teste");
    expect(email.from).toBe("Sistema ATRA SEVEN <sistema@envio.atraseven.com.br>");
    expect(email.to).toEqual(["ana@atraseven.com.br"]);
    expect(email.subject).toBe("Criar uma senha nova");
    const token = tokenDo(email);
    expect(email.text).toBe(
      "Olá, Ana Escritório.\n\nRecebemos um pedido para criar uma senha nova no sistema da ATRA SEVEN. Abra o link abaixo (vale por 1 hora):\n\n" +
        `${BASE}/sistema/#/senha/${token}\n\n` +
        "Se não foi você, ignore este e-mail: sua senha atual continua valendo."
    );
    expect(linha.token_hash).toBe(await sha256Hex(token));
    expect(await consultar(token)).toMatchObject({ status: 200, dados: { nome: "Ana Escritório", finalidade: "redefinicao" } });
  });

  it("usuário inativo: nada é criado nem enviado", async () => {
    const u = await criarUsuario({ ativo: false });
    expect(await esqueci(u.email)).toMatchObject({ status: 200, dados: { ok: true } });
    expect(await tokens()).toEqual([]);
    expect(emails).toEqual([]);
  });

  it("a resposta é a mesma para e-mail cadastrado, desconhecido e inativo", async () => {
    await criarUsuario();
    await criarUsuario({ nome: "Inativa", email: "inativa@atraseven.com.br", ativo: false });
    const respostas = [];
    for (const email of ["ana@atraseven.com.br", "ninguem@atraseven.com.br", "inativa@atraseven.com.br"]) {
      const { status, dados, res } = await esqueci(email);
      respostas.push({ status, dados, cabecalhos: [...res.headers] });
    }
    expect(respostas[1]).toEqual(respostas[0]);
    expect(respostas[2]).toEqual(respostas[0]);
    expect(emails).toHaveLength(1);
  });

  it("responde sem esperar o e-mail sair (o tempo não revela quem tem acesso)", async () => {
    await criarUsuario();
    let liberar;
    rede.mockImplementationOnce(() => new Promise((ok) => (liberar = () => ok(new Response("{}", { status: 200 })))));
    const execucao = createExecutionContext();
    const pedido = new Request(`${BASE}/api/escritorio/esqueci`, {
      method: "POST",
      headers: { Origin: BASE, "Content-Type": "application/json" },
      body: JSON.stringify({ email: "ana@atraseven.com.br" }),
    });
    const res = await semEsperar(handle(pedido, env, execucao));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });
    // O e-mail sai depois da resposta.
    await vi.waitFor(() => expect(rede).toHaveBeenCalledTimes(1));
    liberar();
    await waitOnExecutionContext(execucao);
  });

  it("limite por IP: 5 por hora; o 6º pedido recebe 429 sem contar o e-mail, e libera depois de 1 hora", async () => {
    const u = await criarUsuario();
    const ip = "200.5.5.5";
    for (let i = 0; i < 5; i++) expect((await esqueci(`pessoa${i}@exemplo.com`, ip)).status).toBe(200);
    const sexto = await esqueci(u.email, ip);
    expect(sexto.status).toBe(429);
    expect(sexto.dados).toEqual({ erro: "Muitos pedidos. Tente de novo em 1 hora.", codigo: "muitas_tentativas" });
    expect(emails).toEqual([]);
    // Barrado pelo IP, o e-mail nem chega a ser contado.
    const chave = await env.DB.prepare("SELECT 1 FROM tentativas WHERE chave = ?").bind(`esqueci-email:${u.email}`).first();
    expect(chave).toBeNull();

    const ha61min = new Date(Date.now() - 61 * 60 * 1000).toISOString();
    await env.DB.prepare("UPDATE tentativas SET janela_inicio = ?").bind(ha61min).run();
    expect((await esqueci(u.email, ip)).status).toBe(200);
    expect(emails).toHaveLength(1);
  });

  it("limite por e-mail: 3 por hora; o 4º pedido responde 200, mas não cria link nem envia", async () => {
    const u = await criarUsuario();
    for (let i = 0; i < 3; i++) expect((await esqueci(u.email, `10.0.0.${i}`)).status).toBe(200);
    expect(emails).toHaveLength(3);
    expect(await tokens()).toHaveLength(3);
    // O limite não diferencia maiúsculas.
    expect(await esqueci("ANA@ATRASEVEN.COM.BR", "10.0.0.99")).toMatchObject({ status: 200, dados: { ok: true } });
    expect(emails).toHaveLength(3);
    expect(await tokens()).toHaveLength(3);
    // Do 4º pedido em diante, a contagem do e-mail não sobe mais.
    expect(await contagemDe(`esqueci-email:${u.email}`)).toBe(3);
    await esqueci(u.email, "10.0.0.98");
    expect(await contagemDe(`esqueci-email:${u.email}`)).toBe(3);
  });

  it("um pedido novo invalida o link anterior", async () => {
    await criarUsuario();
    await esqueci("ana@atraseven.com.br");
    await esqueci("ana@atraseven.com.br");
    const [primeiro, segundo] = emails.map(tokenDo);
    expect(await consultar(primeiro)).toMatchObject({ status: 404, dados: LINK_INVALIDO });
    expect(await consultar(segundo)).toMatchObject({ status: 200, dados: { finalidade: "redefinicao" } });
  });

  it("sem a chave do Resend, responde igual e não cria link: o link que o admin mandou continua valendo", async () => {
    const u = await criarUsuario();
    const doAdmin = await criarTokenSenha(env, u.id, "redefinicao");
    const semChave = Object.create(env, { RESEND_API_KEY: { value: undefined } });
    expect(await esqueci(u.email, IP, semChave)).toMatchObject({ status: 200, dados: { ok: true } });
    expect(emails).toEqual([]);
    expect(await tokens()).toHaveLength(1);
    expect((await consultar(doAdmin)).status).toBe(200);
  });

  it("o link usa o endereço de onde veio o pedido (num preview, o do próprio preview)", async () => {
    await criarUsuario();
    const preview = "https://abc123.atraseven-site.pages.dev";
    await chamar("POST", "/api/escritorio/esqueci", { corpo: { email: "ana@atraseven.com.br" }, cabecalhos: { "CF-Connecting-IP": IP }, base: preview });
    expect(emails[0].text).toContain(`\n\n${preview}/sistema/#/senha/${tokenDo(emails[0])}\n\n`);
  });

  it("IP bloqueado não grava mais: a contagem fica no limite", async () => {
    const ip = "200.6.6.6";
    for (let i = 0; i < 9; i++) expect((await esqueci(`pessoa${i}@exemplo.com`, ip)).status).toBe(i < 5 ? 200 : 429);
    expect(await contagemDe(`esqueci-ip:${ip}`)).toBe(5);
  });

  it("se gravar o link falhar, a resposta é a mesma e o log não tem o e-mail", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    await criarUsuario();
    const bancoComFalha = {
      prepare: (sql) => env.DB.prepare(sql),
      batch: async () => {
        throw new Error("D1_ERROR: falha simulada");
      },
    };
    const r = await esqueci("ana@atraseven.com.br", IP, Object.create(env, { DB: { value: bancoComFalha } }));
    expect(r).toMatchObject({ status: 200, dados: { ok: true } });
    expect(emails).toEqual([]);
    expect(log).toHaveBeenCalled();
    expect(JSON.stringify(log.mock.calls)).not.toContain("ana@atraseven.com.br");
  });

  it("sem e-mail no pedido: 400; de outro site: 403", async () => {
    const vazio = await chamar("POST", "/api/escritorio/esqueci", { corpo: {} });
    expect(vazio).toMatchObject({ status: 400, dados: { campos: { email: "obrigatório" } } });
    const outroSite = await chamar("POST", "/api/escritorio/esqueci", {
      corpo: { email: "ana@atraseven.com.br" },
      cabecalhos: { Origin: "https://malicioso.example" },
    });
    expect(outroSite.status).toBe(403);
  });
});

describe("tokens de senha", () => {
  it("o convite vale 72 horas, e um token novo derruba só os anteriores da mesma finalidade", async () => {
    const u = await criarUsuario();
    const convite = await criarTokenSenha(env, u.id, "convite");
    const senhaNova1 = await criarTokenSenha(env, u.id, "redefinicao");
    const senhaNova2 = await criarTokenSenha(env, u.id, "redefinicao");
    expect(convite).toMatch(/^[0-9a-f]{64}$/);
    expect((await consultar(convite)).dados).toEqual({ nome: "Ana Escritório", finalidade: "convite" });
    expect((await consultar(senhaNova1)).status).toBe(404);
    expect((await consultar(senhaNova2)).status).toBe(200);
    const [linhaConvite] = await tokens();
    expect(horasAte(linhaConvite.expira_em)).toBeGreaterThan(71.99);
    expect(horasAte(linhaConvite.expira_em)).toBeLessThanOrEqual(72);
  });

  it("o link usa a origem do pedido, sempre com https fora do computador local", () => {
    const token = "a".repeat(64);
    const preview = "https://abc123.atraseven-site.pages.dev";
    expect(linkDeSenha(preview, token)).toBe(`${preview}/sistema/#/senha/${token}`);
    expect(linkDeSenha("https://www.atraseven.com.br", token)).toBe(`https://www.atraseven.com.br/sistema/#/senha/${token}`);
    // Um pedido que chegasse por http não gera link sem criptografia.
    expect(linkDeSenha("http://www.atraseven.com.br", token)).toBe(`https://www.atraseven.com.br/sistema/#/senha/${token}`);
    // No computador local (desenvolvimento e E2E), http mesmo, com a porta.
    expect(linkDeSenha("http://localhost:8799", token)).toBe(`http://localhost:8799/sistema/#/senha/${token}`);
    expect(linkDeSenha("http://127.0.0.1:8788", token)).toBe(`http://127.0.0.1:8788/sistema/#/senha/${token}`);
    // Fora do computador local, a porta some: o link é https://<hostname>.
    expect(linkDeSenha("https://www.atraseven.com.br:8443", token)).toBe(`https://www.atraseven.com.br/sistema/#/senha/${token}`);
  });

  it("esqueci: quem ainda está com o convite pendente recebe um convite de 72 h, com a mesma resposta", async () => {
    const { email } = await criarConvidado();
    expect(await esqueci(email)).toMatchObject({ status: 200, dados: { ok: true } });
    await vi.waitFor(() => expect(emails).toHaveLength(1));
    const [mensagem] = emails;
    expect(mensagem.subject).toBe("Seu acesso ao sistema da ATRA SEVEN");
    expect(mensagem.text).toBe(TEXTO_CONVITE("Bia Convidada", `${BASE}/sistema/#/senha/${tokenDo(mensagem)}`));
    const [linha] = await tokens();
    expect(linha.finalidade).toBe("convite");
    expect(horasAte(linha.expira_em)).toBeGreaterThan(71.99);
    expect(await consultar(tokenDo(mensagem))).toMatchObject({ status: 200, dados: { finalidade: "convite" } });
  });

  it("uma SITE_URL esquecida (num .dev.vars antigo) não muda o link", async () => {
    const u = await criarUsuario();
    const comSiteUrl = Object.create(env, { SITE_URL: { value: "https://www.atraseven.com.br" } });
    const r = await mandarLinkDeSenha(comSiteUrl, BASE, { id: u.id, nome: "Ana Escritório", email: u.email }, "redefinicao");
    expect(r.link).toMatch(new RegExp(`^${BASE.replace(/\./g, "\\.")}/sistema/#/senha/[0-9a-f]{64}$`));
  });

  it("mandarLinkDeSenha: o convite sai com o texto dele e devolve o link (para o admin copiar) e se o e-mail saiu", async () => {
    const bia = await criarConvidado();
    const usuario = { id: bia.id, nome: "Bia Convidada", email: bia.email };
    const r = await mandarLinkDeSenha(env, BASE, usuario, "convite");
    expect(r.email_enviado).toBe(true);
    expect(r.link).toMatch(new RegExp(`^${BASE.replace(/\./g, "\\.")}/sistema/#/senha/[0-9a-f]{64}$`));
    expect(emails).toHaveLength(1);
    expect(emails[0]).toMatchObject({ to: [bia.email], subject: "Seu acesso ao sistema da ATRA SEVEN" });
    expect(emails[0].text).toBe(TEXTO_CONVITE("Bia Convidada", r.link));

    // Sem a chave, o link sai do mesmo jeito (o admin manda pelo WhatsApp).
    const semChave = Object.create(env, { RESEND_API_KEY: { value: undefined } });
    const r2 = await mandarLinkDeSenha(semChave, BASE, usuario, "convite");
    expect(r2.email_enviado).toBe(false);
    expect(emails).toHaveLength(1);
    expect((await consultar(r2.link.split("/senha/")[1])).dados).toEqual({ nome: "Bia Convidada", finalidade: "convite" });
    expect((await consultar(r.link.split("/senha/")[1])).status).toBe(404);
  });

  it("a tabela só aceita as finalidades convite e redefinicao", async () => {
    const u = await criarUsuario();
    await expect(
      env.DB.prepare("INSERT INTO tokens_senha (usuario_id, finalidade, token_hash, expira_em, criado_em) VALUES (?, 'outra', 'h', 'x', 'x')").bind(u.id).run()
    ).rejects.toThrow(/CHECK/);
  });
});

describe("consultar o link", () => {
  it("vencido, usado, desconhecido, mal formado ou de usuário desativado: 404 link_invalido", async () => {
    const u = await criarUsuario();
    const vencido = await criarTokenSenha(env, u.id, "convite");
    await env.DB.prepare("UPDATE tokens_senha SET expira_em = ? WHERE token_hash = ?")
      .bind(new Date(Date.now() - 1000).toISOString(), await sha256Hex(vencido)).run();
    const usado = await criarTokenSenha(env, u.id, "redefinicao");
    await env.DB.prepare("UPDATE tokens_senha SET usado_em = ? WHERE token_hash = ?").bind(new Date().toISOString(), await sha256Hex(usado)).run();
    const bia = await criarUsuario({ nome: "Bia", email: "bia@atraseven.com.br" });
    const deDesativado = await criarTokenSenha(env, bia.id, "redefinicao");
    await env.DB.prepare("UPDATE usuarios_escritorio SET ativo = 0 WHERE id = ?").bind(bia.id).run();

    for (const token of [vencido, usado, deDesativado, "f".repeat(64), "abc", vencido.toUpperCase(), 123, undefined]) {
      expect(await consultar(token)).toMatchObject({ status: 404, dados: LINK_INVALIDO });
    }
  });
});

describe("criar a senha pelo link", () => {
  it("senha com menos de 10 caracteres (ou mais de 200): 400 com campos.senha, e o link continua valendo", async () => {
    const u = await criarUsuario();
    const token = await criarTokenSenha(env, u.id, "redefinicao");
    const casos = [
      ["123456789", "mínimo de 10 caracteres"],
      ["x".repeat(201), "máximo de 200 caracteres"],
      [1234567890, "mínimo de 10 caracteres"],
      [undefined, "mínimo de 10 caracteres"],
    ];
    for (const [senha, motivo] of casos) {
      const r = await definir({ token, senha });
      expect(r.status).toBe(400);
      expect(r.dados.campos).toEqual({ senha: motivo });
    }
    expect((await consultar(token)).status).toBe(200);
  });

  it("link inválido: 404 link_invalido, sem cookie", async () => {
    const r = await definir({ token: "f".repeat(64), senha: "palavra-nova-456" });
    expect(r).toMatchObject({ status: 404, dados: LINK_INVALIDO });
    expect(r.res.headers.get("Set-Cookie")).toBeNull();
  });

  it("senha válida: entra (como no login), a senha nova vale, a antiga não, as sessões antigas caem e o link não vale de novo", async () => {
    const u = await entrarEscritorio();
    const sessao30Dias = cookieDe((await chamar("POST", "/api/escritorio/login", { corpo: { email: u.email, senha: u.senha, manter: true } })).res);
    const outra = await entrarEscritorio({ nome: "Bia", email: "bia@atraseven.com.br", papel: "equipe" });
    const token = await criarTokenSenha(env, u.id, "redefinicao");

    const r = await definir({ token, senha: "palavra-nova-456" });
    expect(r.status).toBe(200);
    expect(r.dados).toEqual({ papel: "escritorio", nome: "Ana Escritório", admin: true, modulos: TODOS_OS_MODULOS });
    expect(r.res.headers.get("Set-Cookie")).toMatch(/^__Host-atra_sessao=[0-9a-f]{64}; Path=\/; HttpOnly; Secure; SameSite=Strict; Max-Age=28800$/);
    const nova = cookieDe(r.res);
    expect((await chamar("GET", "/api/sessao", { cookie: nova })).dados).toEqual({ papel: "escritorio", nome: "Ana Escritório", admin: true, modulos: TODOS_OS_MODULOS });

    // As sessões antigas dela caem (a de 8 h e a de 30 dias); as de outra pessoa, não.
    expect((await chamar("GET", "/api/sessao", { cookie: u.cookie })).status).toBe(401);
    expect((await chamar("GET", "/api/sessao", { cookie: sessao30Dias })).status).toBe(401);
    expect((await chamar("GET", "/api/sessao", { cookie: outra.cookie })).status).toBe(200);

    expect((await login(u.email, "palavra-nova-456")).status).toBe(200);
    expect(await login(u.email, u.senha)).toMatchObject({ status: 401, dados: { erro: "E-mail ou senha inválidos." } });

    expect(await consultar(token)).toMatchObject({ status: 404, dados: LINK_INVALIDO });
    expect(await definir({ token, senha: "outra-chave-789" })).toMatchObject({ status: 404, dados: LINK_INVALIDO });
    expect((await login(u.email, "palavra-nova-456")).status).toBe(200);
  });

  it("com manter: true, o cookie e a sessão valem 30 dias; só um true de verdade liga", async () => {
    const u = await criarUsuario();
    const manter = await definir({ token: await criarTokenSenha(env, u.id, "redefinicao"), senha: "palavra-nova-456", manter: true });
    expect(manter.res.headers.get("Set-Cookie")).toMatch(/; Max-Age=2592000$/);
    const curto = await definir({ token: await criarTokenSenha(env, u.id, "redefinicao"), senha: "palavra-nova-789", manter: "sim" });
    expect(curto.res.headers.get("Set-Cookie")).toMatch(/; Max-Age=28800$/);
    // A primeira sessão caiu quando a senha foi criada de novo; sobra a segunda.
    const { results } = await env.DB.prepare("SELECT lembrar FROM sessoes").all();
    expect(results).toEqual([{ lembrar: 0 }]);
  });

  it("depois de criar a senha, os outros links pendentes da pessoa deixam de valer; os de outra pessoa, não", async () => {
    const u = await criarUsuario();
    const convite = await criarTokenSenha(env, u.id, "convite");
    const senhaNova = await criarTokenSenha(env, u.id, "redefinicao");
    const bia = await criarUsuario({ nome: "Bia", email: "bia@atraseven.com.br" });
    const daBia = await criarTokenSenha(env, bia.id, "redefinicao");
    expect((await definir({ token: senhaNova, senha: "palavra-nova-456" })).status).toBe(200);
    expect(await consultar(convite)).toMatchObject({ status: 404, dados: LINK_INVALIDO });
    expect((await consultar(daBia)).status).toBe(200);
  });

  it("convite: quem ainda não tem senha cria pelo link, entra, e depois entra pelo login", async () => {
    const bia = await criarConvidado();
    const token = await criarTokenSenha(env, bia.id, "convite");
    expect((await consultar(token)).dados).toEqual({ nome: "Bia Convidada", finalidade: "convite" });
    const r = await definir({ token, senha: "chave-da-bia-1" });
    expect(r.status).toBe(200);
    expect(r.dados).toEqual({ papel: "escritorio", nome: "Bia Convidada", admin: false, modulos: MODULOS_PADRAO });
    expect((await login(bia.email, "chave-da-bia-1")).status).toBe(200);
  });

  it("dois pedidos com o mesmo link ao mesmo tempo: só um troca a senha", async () => {
    const u = await criarUsuario();
    const token = await criarTokenSenha(env, u.id, "redefinicao");
    const [a, b] = await Promise.all([definir({ token, senha: "chave-da-aba-1" }), definir({ token, senha: "chave-da-aba-2" })]);
    expect([a.status, b.status].sort()).toEqual([200, 404]);
    const [valeu, perdeu] = a.status === 200 ? ["chave-da-aba-1", "chave-da-aba-2"] : ["chave-da-aba-2", "chave-da-aba-1"];
    expect((await env.DB.prepare("SELECT COUNT(*) AS n FROM sessoes").first()).n).toBe(1);
    expect((await login(u.email, valeu)).status).toBe(200);
    expect((await login(u.email, perdeu)).status).toBe(401);
  });

  it("se o link foi usado entre a consulta e a gravação, responde 404 e não troca a senha nem derruba as sessões", async () => {
    const u = await entrarEscritorio();
    const token = await criarTokenSenha(env, u.id, "redefinicao");
    // Outro pedido usa o link logo antes do lote deste.
    const bancoComCorrida = {
      prepare: (sql) => env.DB.prepare(sql),
      batch: async (comandos) => {
        await env.DB.prepare("UPDATE tokens_senha SET usado_em = ?").bind(new Date().toISOString()).run();
        return env.DB.batch(comandos);
      },
    };
    const pedido = new Request(`${BASE}/api/escritorio/senha`, {
      method: "POST",
      headers: { Origin: BASE, "Content-Type": "application/json" },
      body: JSON.stringify({ token, senha: "palavra-nova-456" }),
    });
    const res = await handle(pedido, Object.create(env, { DB: { value: bancoComCorrida } }));
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual(LINK_INVALIDO);
    expect(res.headers.get("Set-Cookie")).toBeNull();
    expect((await chamar("GET", "/api/sessao", { cookie: u.cookie })).status).toBe(200);
    expect((await login(u.email, u.senha)).status).toBe(200);
    expect((await login(u.email, "palavra-nova-456")).status).toBe(401);
  });

  it("limite de 10 por hora por IP; o link continua valendo de outro IP", async () => {
    const u = await criarUsuario();
    const token = await criarTokenSenha(env, u.id, "redefinicao");
    const ip = "200.7.7.7";
    for (let i = 0; i < 10; i++) expect((await definir({ token, senha: "curta" }, ip)).status).toBe(400);
    const r = await definir({ token, senha: "palavra-nova-456" }, ip);
    expect(r).toMatchObject({ status: 429, dados: { erro: "Muitas tentativas. Tente de novo em 1 hora.", codigo: "muitas_tentativas" } });
    expect((await definir({ token, senha: "palavra-nova-456" }, "200.8.8.8")).status).toBe(200);
  });

  it("senha criada não gasta a cota do IP: o 11º convite aceito na mesma hora, do mesmo IP, passa", async () => {
    const ip = "200.4.4.4";
    for (let i = 0; i < 11; i++) {
      const u = await criarUsuario({ nome: `Pessoa ${i}`, email: `pessoa${i}@atraseven.com.br` });
      const r = await definir({ token: await criarTokenSenha(env, u.id, "convite"), senha: "chave-forte-2026" }, ip);
      expect(r.status, `convite ${i + 1}`).toBe(200);
    }
    expect(await contagemDe(`senha-ip:${ip}`)).toBe(0);
  });

  it("IP bloqueado não grava mais: a contagem fica no limite", async () => {
    const u = await criarUsuario();
    const token = await criarTokenSenha(env, u.id, "redefinicao");
    const ip = "200.9.9.9";
    for (let i = 0; i < 14; i++) expect((await definir({ token, senha: "curta" }, ip)).status).toBe(i < 10 ? 400 : 429);
    expect(await contagemDe(`senha-ip:${ip}`)).toBe(10);
  });

  it("senha com o nome da empresa: 400 com campos.senha (a mesma regra do admin), e o link continua valendo", async () => {
    const bia = await criarConvidado();
    const token = await criarTokenSenha(env, bia.id, "convite");
    expect(await definir({ token, senha: "AtraSeven-galpao-77" })).toMatchObject({ status: 400, dados: { campos: FACIL } });
    expect((await consultar(token)).status).toBe(200);
  });
});

describe("convite e link de nova senha pela tela Usuários", () => {
  it("o admin cadastra a pessoa sem senha; o link do e-mail cria a senha e entra, e o convite deixa de estar pendente", async () => {
    const admin = await entrarEscritorio();
    const novo = await chamar("POST", "/api/usuarios", { corpo: { nome: "Bia Convidada", email: "bia@atraseven.com.br" }, cookie: admin.cookie });
    expect(novo.status).toBe(201);
    expect(emails).toHaveLength(1);
    const token = tokenDo(emails[0]);
    expect(novo.dados.convite).toEqual({ link: `${BASE}/sistema/#/senha/${token}`, email_enviado: true });
    expect(emails[0].text).toBe(TEXTO_CONVITE("Bia Convidada", novo.dados.convite.link));
    expect((await consultar(token)).dados).toEqual({ nome: "Bia Convidada", finalidade: "convite" });
    // Antes de aceitar, o login não entra com senha nenhuma.
    expect((await login("bia@atraseven.com.br", "chave-forte-2026")).status).toBe(401);

    const r = await definir({ token, senha: "chave-forte-2026" });
    expect(r).toMatchObject({ status: 200, dados: { papel: "escritorio", nome: "Bia Convidada", admin: false } });
    expect((await chamar("GET", "/api/sessao", { cookie: cookieDe(r.res) })).dados).toEqual({ papel: "escritorio", nome: "Bia Convidada", admin: false, modulos: MODULOS_PADRAO });
    expect((await login("bia@atraseven.com.br", "chave-forte-2026")).status).toBe(200);

    const lista = await chamar("GET", "/api/usuarios", { cookie: admin.cookie });
    expect(lista.dados.find((u) => u.id === novo.dados.id)).toMatchObject({ convite_pendente: false });
    // Depois de aceito, não há convite para reenviar: o caminho é o link de nova senha.
    expect((await chamar("POST", `/api/usuarios/${novo.dados.id}/convite`, { cookie: admin.cookie })).dados.codigo).toBe("ja_tem_senha");
    expect((await chamar("POST", `/api/usuarios/${novo.dados.id}/link-senha`, { cookie: admin.cookie })).status).toBe(200);
  });

  it("o convite aceito também derruba qualquer sessão antiga da pessoa (mesmo que não devesse existir nenhuma)", async () => {
    const admin = await entrarEscritorio();
    const novo = await chamar("POST", "/api/usuarios", { corpo: { nome: "Bia Convidada", email: "bia@atraseven.com.br" }, cookie: admin.cookie });
    // Uma sessão antiga dela, posta direto no banco.
    const antiga = cookieSessao(await criarSessao(env, "escritorio", novo.dados.id, { lembrar: true }), "escritorio", true).split(";")[0];
    expect((await chamar("GET", "/api/sessao", { cookie: antiga })).status).toBe(200);
    const r = await definir({ token: tokenDo(emails[0]), senha: "chave-forte-2026" });
    expect(r.status).toBe(200);
    expect((await chamar("GET", "/api/sessao", { cookie: antiga })).status).toBe(401);
    expect((await chamar("GET", "/api/sessao", { cookie: cookieDe(r.res) })).status).toBe(200);
    expect((await chamar("GET", "/api/sessao", { cookie: admin.cookie })).status).toBe(200);
  });

  it("link de nova senha mandado pelo admin: sai o e-mail de senha nova, e o link troca a senha", async () => {
    const admin = await entrarEscritorio();
    const bia = await criarUsuario({ nome: "Bia", email: "bia@atraseven.com.br", papel: "equipe" });
    const r = await chamar("POST", `/api/usuarios/${bia.id}/link-senha`, { cookie: admin.cookie });
    expect(r.status).toBe(200);
    const token = tokenDo(emails[0]);
    expect(r.dados).toEqual({ link: `${BASE}/sistema/#/senha/${token}`, email_enviado: true });
    expect(emails[0]).toMatchObject({ to: [bia.email], subject: "Criar uma senha nova" });
    expect(emails[0].text).toBe(
      "Olá, Bia.\n\nO administrador do sistema da ATRA SEVEN enviou um link para você criar uma senha nova. Abra o link abaixo (vale por 1 hora):\n\n" +
        `${r.dados.link}\n\n` +
        "Se você não esperava este e-mail, fale com o administrador."
    );
    expect((await definir({ token, senha: "chave-forte-2026" })).status).toBe(200);
    expect((await login(bia.email, bia.senha)).status).toBe(401);
    expect((await login(bia.email, "chave-forte-2026")).status).toBe(200);
  });

  it("na produção (HOSTS_DA_API), o link sai com o endereço do www", async () => {
    const producao = Object.create(env, { HOSTS_DA_API: { value: "www.atraseven.com.br" } });
    const www = "https://www.atraseven.com.br";
    const u = await criarUsuario();
    const entrada = await chamar("POST", "/api/escritorio/login", { corpo: { email: u.email, senha: u.senha }, base: www, ambiente: producao });
    const cookie = cookieDe(entrada.res);
    const novo = await chamar("POST", "/api/usuarios", { corpo: { nome: "Bia", email: "bia@atraseven.com.br" }, cookie, base: www, ambiente: producao });
    expect(novo.status).toBe(201);
    expect(novo.dados.convite.link).toBe(`${www}/sistema/#/senha/${tokenDo(emails[0])}`);
    // Em outro endereço (um deploy antigo), a API nem responde: não sai link nenhum.
    const antigo = await chamar("POST", "/api/usuarios", {
      corpo: { nome: "Caio", email: "caio@atraseven.com.br" },
      cookie,
      base: "https://abc123.atraseven-site.pages.dev",
      ambiente: producao,
    });
    expect(antigo.status).toBe(404);
    expect(emails).toHaveLength(1);
  });
});

describe("login de quem ainda não criou a senha", () => {
  it("convite não aceito (senha vazia): 401 igual a senha errada", async () => {
    const bia = await criarConvidado();
    const r = await login(bia.email, "qualquer-chave-1");
    expect(r.status).toBe(401);
    expect(r.dados).toEqual({ erro: "E-mail ou senha inválidos." });
  });
});
