import { env } from "cloudflare:test";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { BASE, chamar, cookieDe, criarUsuario, entrarEscritorio, ativarTablet, criarTecnico } from "./ajuda.js";
import { criarTokenSenha } from "../servidor/tokens-senha.js";

/** Link de criar senha com o endereço do pedido do teste; o grupo é o token. */
const LINK = new RegExp(`^${BASE.replace(/\./g, "\\.")}/sistema/#/senha/([0-9a-f]{64})$`);
const tokenDe = (link) => link.match(LINK)[1];
const consultar = (token) => chamar("POST", "/api/escritorio/senha/consultar", { corpo: { token } });
const login = (u) => chamar("POST", "/api/escritorio/login", { corpo: { email: u.email, senha: u.senha } });
const semChaveDoResend = () => Object.create(env, { RESEND_API_KEY: { value: undefined } });
const contarTokens = async () => (await env.DB.prepare("SELECT COUNT(*) AS n FROM tokens_senha").first()).n;

describe("usuários do escritório", () => {
  // O convite e o link de nova senha saem por e-mail: a chave e o endereço do
  // Resend são de mentira (vitest.config.mjs) e o fetch é interceptado. Cada
  // e-mail cai em `emails`.
  let emails;
  beforeEach(() => {
    emails = [];
    vi.spyOn(globalThis, "fetch").mockImplementation(async (_url, opcoes) => {
      emails.push(JSON.parse(opcoes.body));
      return new Response('{"id":"teste"}', { status: 200 });
    });
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("cria usuário só com nome e e-mail: nasce equipe, sem senha, e a resposta traz o link do convite", async () => {
    const { cookie } = await entrarEscritorio();
    const novo = await chamar("POST", "/api/usuarios", { corpo: { nome: "Bia", email: "Bia@AtraSeven.com.br" }, cookie });
    expect(novo.status).toBe(201);
    expect(novo.dados).toMatchObject({ nome: "Bia", email: "bia@atraseven.com.br", ativo: true, papel: "equipe", convite_pendente: true });
    expect(novo.dados).not.toHaveProperty("senha_hash");
    expect(novo.dados.convite).toEqual({ link: expect.stringMatching(LINK), email_enviado: true });
    const banco = await env.DB.prepare("SELECT senha_hash, senha_salt FROM usuarios_escritorio WHERE id = ?").bind(novo.dados.id).first();
    expect(banco).toEqual({ senha_hash: "", senha_salt: "" });
    // O convite foi para o e-mail dela, com o mesmo link da resposta.
    expect(emails).toHaveLength(1);
    expect(emails[0]).toMatchObject({ to: ["bia@atraseven.com.br"], subject: "Seu acesso ao sistema da ATRA SEVEN" });
    expect(emails[0].text).toContain(`\n\n${novo.dados.convite.link}\n\n`);
    expect(await consultar(tokenDe(novo.dados.convite.link))).toMatchObject({ status: 200, dados: { nome: "Bia", finalidade: "convite" } });
    const lista = await chamar("GET", "/api/usuarios", { cookie });
    expect(lista.dados.map((u) => [u.nome, u.convite_pendente])).toEqual([["Ana Escritório", false], ["Bia", true]]);
  });

  it("sem a chave do Resend, cria do mesmo jeito: o link vem na resposta e email_enviado é false", async () => {
    const { cookie } = await entrarEscritorio();
    const novo = await chamar("POST", "/api/usuarios", { corpo: { nome: "Bia", email: "bia@atraseven.com.br" }, cookie, ambiente: semChaveDoResend() });
    expect(novo.status).toBe(201);
    expect(novo.dados.convite).toEqual({ link: expect.stringMatching(LINK), email_enviado: false });
    expect(emails).toEqual([]);
    expect((await consultar(tokenDe(novo.dados.convite.link))).status).toBe(200);
  });

  it("recusa senha no cadastro: a pessoa cria a própria senha pelo convite", async () => {
    const { cookie } = await entrarEscritorio();
    const r = await chamar("POST", "/api/usuarios", { corpo: { nome: "Bia", email: "bia@atraseven.com.br", senha: "chave-forte-2026" }, cookie });
    expect(r).toMatchObject({ status: 400, dados: { campos: { senha: "a pessoa cria a própria senha pelo convite" } } });
    expect((await chamar("GET", "/api/usuarios", { cookie })).dados).toHaveLength(1);
    expect(emails).toEqual([]);
  });

  it("recusa e-mail inválido, e-mail repetido e papel desconhecido, sem criar link", async () => {
    const { cookie } = await entrarEscritorio();
    const criar = (corpo) => chamar("POST", "/api/usuarios", { corpo, cookie });
    expect((await criar({ nome: "X", email: "sem-arroba" })).dados.campos).toEqual({ email: "e-mail inválido" });
    const repetido = await criar({ nome: "X", email: "ANA@atraseven.com.br" });
    expect(repetido).toMatchObject({ status: 409, dados: { erro: "Já existe um usuário com este e-mail.", codigo: "email_em_uso" } });
    expect((await criar({ nome: "X", email: "x@atraseven.com.br", papel: "dono" })).dados.campos).toEqual({ papel: "deve ser um de: admin, equipe" });
    expect(emails).toEqual([]);
    expect(await contarTokens()).toBe(0);
  });

  it("se gravar o convite falhar, a pessoa fica cadastrada com o convite pendente, e o admin reenvia", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const { cookie } = await entrarEscritorio();
    // O banco recusa gravar o link (como uma queda do D1 no meio do pedido).
    const bancoComFalha = {
      prepare: (sql) => env.DB.prepare(sql.startsWith("INSERT INTO tokens_senha") ? "INSERT INTO tabela_inexistente DEFAULT VALUES" : sql),
      batch: (comandos) => env.DB.batch(comandos),
    };
    const r = await chamar("POST", "/api/usuarios", {
      corpo: { nome: "Bia", email: "bia@atraseven.com.br" },
      cookie,
      ambiente: Object.create(env, { DB: { value: bancoComFalha } }),
    });
    expect(r).toMatchObject({ status: 500, dados: { erro: "Erro interno. Tente de novo." } });
    expect(log).toHaveBeenCalled();
    expect(JSON.stringify(log.mock.calls)).not.toContain("bia@atraseven.com.br");
    expect(emails).toEqual([]);

    const [, bia] = (await chamar("GET", "/api/usuarios", { cookie })).dados;
    expect(bia).toMatchObject({ nome: "Bia", convite_pendente: true });
    expect(await chamar("POST", `/api/usuarios/${bia.id}/convite`, { cookie })).toMatchObject({ status: 200, dados: { email_enviado: true } });
  });

  it("reenviar o convite gera um link novo, e o anterior deixa de valer", async () => {
    const { cookie } = await entrarEscritorio();
    const novo = await chamar("POST", "/api/usuarios", { corpo: { nome: "Bia", email: "bia@atraseven.com.br" }, cookie });
    const reenvio = await chamar("POST", `/api/usuarios/${novo.dados.id}/convite`, { cookie });
    expect(reenvio.status).toBe(200);
    expect(reenvio.dados).toEqual({ link: expect.stringMatching(LINK), email_enviado: true });
    expect(emails).toHaveLength(2);
    expect(emails[1]).toMatchObject({ to: ["bia@atraseven.com.br"], subject: "Seu acesso ao sistema da ATRA SEVEN" });
    expect(emails[1].text).toContain(`\n\n${reenvio.dados.link}\n\n`);
    expect((await consultar(tokenDe(novo.dados.convite.link))).status).toBe(404);
    expect(await consultar(tokenDe(reenvio.dados.link))).toMatchObject({ status: 200, dados: { finalidade: "convite" } });
  });

  it("convite só para quem ainda não criou a senha: quem já tem senha recebe 409 ja_tem_senha; inativo, 409 usuario_inativo", async () => {
    const { cookie } = await entrarEscritorio();
    const bia = await criarUsuario({ nome: "Bia", email: "bia@atraseven.com.br", papel: "equipe" });
    const comSenha = await chamar("POST", `/api/usuarios/${bia.id}/convite`, { cookie });
    expect(comSenha).toMatchObject({ status: 409, dados: { codigo: "ja_tem_senha" } });
    expect(comSenha.dados.erro).toBeTruthy();

    const caio = await chamar("POST", "/api/usuarios", { corpo: { nome: "Caio", email: "caio@atraseven.com.br" }, cookie });
    expect((await chamar("PATCH", `/api/usuarios/${caio.dados.id}`, { corpo: { ativo: false }, cookie })).status).toBe(200);
    expect(await chamar("POST", `/api/usuarios/${caio.dados.id}/convite`, { cookie })).toMatchObject({ status: 409, dados: { codigo: "usuario_inativo" } });
    expect((await chamar("POST", "/api/usuarios/999/convite", { cookie })).status).toBe(404);
    // Só saiu o convite da criação do Caio.
    expect(emails).toHaveLength(1);
  });

  it("link de nova senha: quem tem senha recebe um link de 1 hora; inativo ou com convite pendente, 409", async () => {
    const { cookie } = await entrarEscritorio();
    const bia = await criarUsuario({ nome: "Bia", email: "bia@atraseven.com.br", papel: "equipe" });
    const r = await chamar("POST", `/api/usuarios/${bia.id}/link-senha`, { cookie });
    expect(r.status).toBe(200);
    expect(r.dados).toEqual({ link: expect.stringMatching(LINK), email_enviado: true });
    expect(emails[0]).toMatchObject({ to: [bia.email], subject: "Criar uma senha nova" });
    expect(emails[0].text).toContain(`\n\n${r.dados.link}\n\n`);
    expect(await consultar(tokenDe(r.dados.link))).toMatchObject({ status: 200, dados: { nome: "Bia", finalidade: "redefinicao" } });
    const { expira_em: expira } = await env.DB.prepare("SELECT expira_em FROM tokens_senha WHERE usuario_id = ?").bind(bia.id).first();
    expect((Date.parse(expira) - Date.now()) / 3600000).toBeGreaterThan(0.99);
    expect((Date.parse(expira) - Date.now()) / 3600000).toBeLessThanOrEqual(1);
    // Até o link ser usado, a senha de hoje continua valendo.
    expect((await login(bia)).status).toBe(200);

    const caio = await chamar("POST", "/api/usuarios", { corpo: { nome: "Caio", email: "caio@atraseven.com.br" }, cookie });
    expect(await chamar("POST", `/api/usuarios/${caio.dados.id}/link-senha`, { cookie })).toMatchObject({ status: 409, dados: { codigo: "convite_pendente" } });

    expect((await chamar("PATCH", `/api/usuarios/${bia.id}`, { corpo: { ativo: false }, cookie })).status).toBe(200);
    expect(await chamar("POST", `/api/usuarios/${bia.id}/link-senha`, { cookie })).toMatchObject({ status: 409, dados: { codigo: "usuario_inativo" } });
    expect((await chamar("POST", "/api/usuarios/999/link-senha", { cookie })).status).toBe(404);
    // O link da Bia e o convite do Caio.
    expect(emails).toHaveLength(2);
  });

  it("a equipe não manda convite nem link de nova senha (403), e nada é criado nem enviado", async () => {
    const admin = await entrarEscritorio();
    const equipe = await entrarEscritorio({ nome: "Bia", email: "bia@atraseven.com.br", papel: "equipe" });
    const caio = await chamar("POST", "/api/usuarios", { corpo: { nome: "Caio", email: "caio@atraseven.com.br" }, cookie: admin.cookie });
    expect((await chamar("POST", `/api/usuarios/${caio.dados.id}/convite`, { cookie: equipe.cookie })).status).toBe(403);
    expect((await chamar("POST", `/api/usuarios/${admin.id}/link-senha`, { cookie: equipe.cookie })).status).toBe(403);
    expect(await contarTokens()).toBe(1);
    expect(emails).toHaveLength(1);
    expect((await consultar(tokenDe(caio.dados.convite.link))).status).toBe(200);
  });

  it("trocar a senha pelo admin derruba os links pendentes da pessoa, e só os dela", async () => {
    const ana = await entrarEscritorio();
    const bia = await criarUsuario({ nome: "Bia", email: "bia@atraseven.com.br", papel: "equipe" });
    const caio = await criarUsuario({ nome: "Caio", email: "caio@atraseven.com.br", papel: "equipe" });
    const daBia = await criarTokenSenha(env, bia.id, "redefinicao");
    const doCaio = await criarTokenSenha(env, caio.id, "redefinicao");
    expect((await chamar("PATCH", `/api/usuarios/${bia.id}`, { corpo: { senha: "chave-forte-2026" }, cookie: ana.cookie })).status).toBe(200);
    expect((await consultar(daBia)).status).toBe(404);
    expect((await consultar(doCaio)).status).toBe(200);
  });

  it("desativar derruba os links pendentes: voltar a ativar não faz o convite valer de novo", async () => {
    const ana = await entrarEscritorio();
    const novo = await chamar("POST", "/api/usuarios", { corpo: { nome: "Bia", email: "bia@atraseven.com.br" }, cookie: ana.cookie });
    const convite = tokenDe(novo.dados.convite.link);
    expect((await chamar("PATCH", `/api/usuarios/${novo.dados.id}`, { corpo: { ativo: false }, cookie: ana.cookie })).status).toBe(200);
    // Ativada direto no banco: só a desativação pode ter derrubado o link.
    await env.DB.prepare("UPDATE usuarios_escritorio SET ativo = 1 WHERE id = ?").bind(novo.dados.id).run();
    expect((await consultar(convite)).status).toBe(404);
  });

  it("reativar também derruba links que ficaram pendentes (ex.: de quem foi desativado antes desta regra)", async () => {
    const ana = await entrarEscritorio();
    const bia = await criarUsuario({ nome: "Bia", email: "bia@atraseven.com.br", papel: "equipe" });
    const link = await criarTokenSenha(env, bia.id, "redefinicao");
    // Desativada direto no banco, como antes: o link continuou pendente.
    await env.DB.prepare("UPDATE usuarios_escritorio SET ativo = 0 WHERE id = ?").bind(bia.id).run();
    expect((await chamar("PATCH", `/api/usuarios/${bia.id}`, { corpo: { ativo: true }, cookie: ana.cookie })).status).toBe(200);
    expect((await consultar(link)).status).toBe(404);
    // Um link novo, pedido depois, vale.
    const novo = await chamar("POST", `/api/usuarios/${bia.id}/link-senha`, { cookie: ana.cookie });
    expect((await consultar(tokenDe(novo.dados.link))).status).toBe(200);
  });

  it("mandar ativo com o valor que a pessoa já tem não derruba o link pendente", async () => {
    const ana = await entrarEscritorio();
    const bia = await criarUsuario({ nome: "Bia", email: "bia@atraseven.com.br", papel: "equipe" });
    const link = await criarTokenSenha(env, bia.id, "redefinicao");
    expect((await chamar("PATCH", `/api/usuarios/${bia.id}`, { corpo: { ativo: true }, cookie: ana.cookie })).status).toBe(200);
    expect((await consultar(link)).status).toBe(200);
    // Mudar de verdade (desativar) derruba.
    expect((await chamar("PATCH", `/api/usuarios/${bia.id}`, { corpo: { ativo: false }, cookie: ana.cookie })).status).toBe(200);
    expect((await consultar(link)).status).toBe(404);
  });

  it("recusa senha fácil de adivinhar na troca pelo admin", async () => {
    const { id, cookie } = await entrarEscritorio();
    const FACIL = { senha: "fácil de adivinhar: evite o nome da empresa, o seu e-mail, palavras como senha e sequências como 123456" };

    // Na troca, vale o e-mail de quem tem a senha trocada.
    const bruno = await criarUsuario({ nome: "Bruno", email: "bruno.lima@atraseven.com.br", papel: "equipe" });
    const trocar = (alvo, senha) => chamar("PATCH", `/api/usuarios/${alvo}`, { corpo: { senha }, cookie });
    expect(await trocar(bruno.id, "BRUNO.LIMA-forte-9")).toMatchObject({ status: 400, dados: { campos: FACIL } });
    expect((await trocar(id, "AtraSeven@2026")).dados.campos).toEqual(FACIL);
    // Nada mudou: a senha antiga continua valendo.
    expect((await chamar("POST", "/api/escritorio/login", { corpo: { email: bruno.email, senha: bruno.senha } })).status).toBe(200);
    expect((await trocar(bruno.id, "Rolamento-Azul-77")).status).toBe(200);
  });

  it("desativar um usuário derruba a sessão dele; não dá para desativar a si mesmo", async () => {
    const ana = await entrarEscritorio();
    const bia = await entrarEscritorio({ nome: "Bia", email: "bia@atraseven.com.br" });
    const r = await chamar("PATCH", `/api/usuarios/${bia.id}`, { corpo: { ativo: false }, cookie: ana.cookie });
    expect(r.dados.ativo).toBe(false);
    expect((await chamar("GET", "/api/sessao", { cookie: bia.cookie })).status).toBe(401);
    const proprio = await chamar("PATCH", `/api/usuarios/${ana.id}`, { corpo: { ativo: false }, cookie: ana.cookie });
    expect(proprio.status).toBe(409);
    expect(proprio.dados.erro).toBe("Você não pode desativar o próprio usuário.");
  });

  it("trocar a senha faz a antiga parar de funcionar", async () => {
    const ana = await entrarEscritorio();
    await chamar("PATCH", `/api/usuarios/${ana.id}`, { corpo: { senha: "chave-nova-456" }, cookie: ana.cookie });
    const login = (senha) => chamar("POST", "/api/escritorio/login", { corpo: { email: ana.email, senha } });
    expect((await login(ana.senha)).status).toBe(401);
    expect((await login("chave-nova-456")).status).toBe(200);
    expect((await chamar("GET", "/api/sessao", { cookie: ana.cookie })).status).toBe(200);
  });

  it("trocar a senha de alguém derruba todas as sessões dessa pessoa, e só as dela", async () => {
    const ana = await entrarEscritorio();
    const bia = await criarUsuario({ nome: "Bia", email: "bia@atraseven.com.br", senha: "senha-da-bia-123", papel: "equipe" });
    const entrar = (corpo) => chamar("POST", "/api/escritorio/login", { corpo: { email: bia.email, senha: bia.senha, ...corpo } });
    const longa = cookieDe((await entrar({ manter: true })).res);
    const curta = cookieDe((await entrar({})).res);
    expect((await chamar("GET", "/api/sessao", { cookie: longa })).status).toBe(200);
    expect((await chamar("GET", "/api/sessao", { cookie: curta })).status).toBe(200);
    const troca = await chamar("PATCH", `/api/usuarios/${bia.id}`, { corpo: { senha: "chave-nova-456" }, cookie: ana.cookie });
    expect(troca.status).toBe(200);
    expect((await chamar("GET", "/api/sessao", { cookie: longa })).status).toBe(401);
    expect((await chamar("GET", "/api/sessao", { cookie: curta })).status).toBe(401);
    expect((await chamar("GET", "/api/sessao", { cookie: ana.cookie })).status).toBe(200);
  });

  it("PATCH em usuário inexistente é 404 e tablet não acessa usuários", async () => {
    const { cookie } = await entrarEscritorio();
    expect((await chamar("PATCH", "/api/usuarios/999", { corpo: { nome: "X" }, cookie })).status).toBe(404);
    const tablet = await ativarTablet(cookie);
    expect((await chamar("GET", "/api/usuarios", { cookie: tablet })).status).toBe(403);
  });

  it("usuário novo nasce equipe (ou com o papel pedido) e o admin muda o papel", async () => {
    const { cookie } = await entrarEscritorio();
    const novo = await chamar("POST", "/api/usuarios", { corpo: { nome: "Bia", email: "bia@atraseven.com.br" }, cookie });
    expect(novo.dados.papel).toBe("equipe");
    const promovida = await chamar("PATCH", `/api/usuarios/${novo.dados.id}`, { corpo: { papel: "admin" }, cookie });
    expect(promovida.dados).toMatchObject({ papel: "admin", convite_pendente: true });
    const caio = await chamar("POST", "/api/usuarios", { corpo: { nome: "Caio", email: "caio@atraseven.com.br", papel: "admin" }, cookie });
    expect(caio).toMatchObject({ status: 201, dados: { papel: "admin" } });
    const lista = await chamar("GET", "/api/usuarios", { cookie });
    expect(lista.dados.map((u) => [u.nome, u.papel])).toEqual([["Ana Escritório", "admin"], ["Bia", "admin"], ["Caio", "admin"]]);
    const invalido = await chamar("PATCH", `/api/usuarios/${novo.dados.id}`, { corpo: { papel: "dono" }, cookie });
    expect(invalido.dados.campos).toEqual({ papel: "deve ser um de: admin, equipe" });
  });

  it("ninguém tira o próprio acesso de admin", async () => {
    const ana = await entrarEscritorio();
    await entrarEscritorio({ nome: "Bia", email: "bia@atraseven.com.br" });
    const r = await chamar("PATCH", `/api/usuarios/${ana.id}`, { corpo: { papel: "equipe" }, cookie: ana.cookie });
    expect(r.status).toBe(409);
    expect(r.dados).toEqual({ erro: "Você não pode tirar o próprio acesso de admin.", codigo: "proprio_usuario" });
  });

  it("rebaixar um admin vale na hora para ele", async () => {
    const ana = await entrarEscritorio();
    const bia = await entrarEscritorio({ nome: "Bia", email: "bia@atraseven.com.br" });
    expect((await chamar("PATCH", `/api/usuarios/${bia.id}`, { corpo: { papel: "equipe" }, cookie: ana.cookie })).status).toBe(200);
    expect((await chamar("GET", "/api/usuarios", { cookie: bia.cookie })).status).toBe(403);
    expect((await chamar("GET", "/api/relatorios", { cookie: bia.cookie })).status).toBe(200);
  });

  it("dois admins se rebaixando ao mesmo tempo não deixam o sistema sem admin", async () => {
    const ana = await entrarEscritorio();
    const bia = await entrarEscritorio({ nome: "Bia", email: "bia@atraseven.com.br" });
    const respostas = await Promise.all([
      chamar("PATCH", `/api/usuarios/${bia.id}`, { corpo: { papel: "equipe" }, cookie: ana.cookie }),
      chamar("PATCH", `/api/usuarios/${ana.id}`, { corpo: { papel: "equipe" }, cookie: bia.cookie }),
    ]);
    const [primeiro, segundo] = respostas.map((r) => r.status).sort();
    expect(primeiro).toBe(200);
    // O segundo perdeu a corrida: ou já chegou como equipe (403), ou o UPDATE
    // viu que não sobraria admin (409 ultimo_admin).
    expect([403, 409]).toContain(segundo);
    const { n } = await env.DB.prepare("SELECT COUNT(*) AS n FROM usuarios_escritorio WHERE papel = 'admin' AND ativo = 1").first();
    expect(n).toBe(1);
  });

  it("dois admins se desativando ao mesmo tempo: sobra um, que continua conectado e com os links valendo", async () => {
    const ana = await entrarEscritorio();
    const bia = await entrarEscritorio({ nome: "Bia", email: "bia@atraseven.com.br" });
    const links = { [ana.id]: await criarTokenSenha(env, ana.id, "redefinicao"), [bia.id]: await criarTokenSenha(env, bia.id, "redefinicao") };
    await Promise.all([
      chamar("PATCH", `/api/usuarios/${bia.id}`, { corpo: { ativo: false }, cookie: ana.cookie }),
      chamar("PATCH", `/api/usuarios/${ana.id}`, { corpo: { ativo: false }, cookie: bia.cookie }),
    ]);
    const { results } = await env.DB.prepare("SELECT id FROM usuarios_escritorio WHERE papel = 'admin' AND ativo = 1").all();
    expect(results).toHaveLength(1);
    // A regra que barrou a desativação também barra a derrubada das sessões e dos links.
    const quemSobrou = results[0].id === ana.id ? ana : bia;
    expect((await chamar("GET", "/api/sessao", { cookie: quemSobrou.cookie })).status).toBe(200);
    expect((await consultar(links[quemSobrou.id])).status).toBe(200);
  });
});

describe("técnicos", () => {
  it("o escritório cria, renomeia e desativa", async () => {
    const { cookie } = await entrarEscritorio();
    const novo = await chamar("POST", "/api/tecnicos", { corpo: { nome: "Carlos" }, cookie });
    expect(novo.status).toBe(201);
    expect(novo.dados).toMatchObject({ nome: "Carlos", ativo: true });
    const renomeado = await chamar("PATCH", `/api/tecnicos/${novo.dados.id}`, { corpo: { nome: "Carlos Souza" }, cookie });
    expect(renomeado.dados.nome).toBe("Carlos Souza");
    const desativado = await chamar("PATCH", `/api/tecnicos/${novo.dados.id}`, { corpo: { ativo: false }, cookie });
    expect(desativado.dados.ativo).toBe(false);
  });

  it("o tablet vê só os ativos, em ordem alfabética, e não cria", async () => {
    const { cookie } = await entrarEscritorio();
    await criarTecnico("Zé");
    await criarTecnico("André");
    await criarTecnico("Inativo", false);
    const tablet = await ativarTablet(cookie);
    const lista = await chamar("GET", "/api/tecnicos", { cookie: tablet });
    expect(lista.dados.map((t) => t.nome)).toEqual(["André", "Zé"]);
    expect((await chamar("GET", "/api/tecnicos", { cookie })).dados).toHaveLength(3);
    expect((await chamar("POST", "/api/tecnicos", { corpo: { nome: "X" }, cookie: tablet })).status).toBe(403);
  });

  it("PATCH sem campos é 400", async () => {
    const { cookie } = await entrarEscritorio();
    const id = await criarTecnico();
    const r = await chamar("PATCH", `/api/tecnicos/${id}`, { corpo: {}, cookie });
    expect(r).toMatchObject({ status: 400, dados: { erro: "Nada para salvar." } });
  });
});
