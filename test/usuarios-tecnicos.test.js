import { env } from "cloudflare:test";
import { describe, it, expect } from "vitest";
import { chamar, cookieDe, criarUsuario, entrarEscritorio, ativarTablet, criarTecnico } from "./ajuda.js";

describe("usuários do escritório", () => {
  it("cria usuário, que consegue entrar", async () => {
    const { cookie } = await entrarEscritorio();
    const novo = await chamar("POST", "/api/usuarios", { corpo: { nome: "Bia", email: "Bia@AtraSeven.com.br", senha: "outra-chave-123" }, cookie });
    expect(novo.status).toBe(201);
    expect(novo.dados).toMatchObject({ nome: "Bia", email: "bia@atraseven.com.br", ativo: true });
    expect(novo.dados).not.toHaveProperty("senha_hash");
    const login = await chamar("POST", "/api/escritorio/login", { corpo: { email: "bia@atraseven.com.br", senha: "outra-chave-123" } });
    expect(login.status).toBe(200);
    const lista = await chamar("GET", "/api/usuarios", { cookie });
    expect(lista.dados.map((u) => u.nome)).toEqual(["Ana Escritório", "Bia"]);
  });

  it("recusa senha curta, e-mail inválido e e-mail repetido", async () => {
    const { cookie } = await entrarEscritorio();
    const criar = (corpo) => chamar("POST", "/api/usuarios", { corpo, cookie });
    expect((await criar({ nome: "X", email: "x@a.com", senha: "curta" })).dados.campos).toEqual({ senha: "mínimo de 10 caracteres" });
    expect((await criar({ nome: "X", email: "sem-arroba", senha: "chave-longa-123" })).dados.campos).toEqual({ email: "e-mail inválido" });
    const repetido = await criar({ nome: "X", email: "ANA@atraseven.com.br", senha: "chave-longa-123" });
    expect(repetido.status).toBe(409);
    expect(repetido.dados.erro).toBe("Já existe um usuário com este e-mail.");
  });

  it("recusa senha fácil de adivinhar, na criação e na troca", async () => {
    const { id, cookie } = await entrarEscritorio();
    const FACIL = { senha: "fácil de adivinhar: evite o nome da empresa, o seu e-mail, palavras como senha e sequências como 123456" };
    const criar = (senha) => chamar("POST", "/api/usuarios", { corpo: { nome: "Bruno", email: "bruno.lima@atraseven.com.br", senha }, cookie });
    expect(await criar("Bruno.Lima-2026")).toMatchObject({ status: 400, dados: { campos: FACIL } });
    expect((await criar("123456-galpao")).dados.campos).toEqual(FACIL);
    expect((await chamar("GET", "/api/usuarios", { cookie })).dados).toHaveLength(1);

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

  it("usuário novo nasce equipe e o admin muda o papel", async () => {
    const { cookie } = await entrarEscritorio();
    const novo = await chamar("POST", "/api/usuarios", { corpo: { nome: "Bia", email: "bia@atraseven.com.br", senha: "outra-chave-123" }, cookie });
    expect(novo.dados.papel).toBe("equipe");
    const promovida = await chamar("PATCH", `/api/usuarios/${novo.dados.id}`, { corpo: { papel: "admin" }, cookie });
    expect(promovida.dados.papel).toBe("admin");
    const lista = await chamar("GET", "/api/usuarios", { cookie });
    expect(lista.dados.map((u) => [u.nome, u.papel])).toEqual([["Ana Escritório", "admin"], ["Bia", "admin"]]);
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

  it("dois admins se desativando ao mesmo tempo: sobra um, e ele continua conectado", async () => {
    const ana = await entrarEscritorio();
    const bia = await entrarEscritorio({ nome: "Bia", email: "bia@atraseven.com.br" });
    await Promise.all([
      chamar("PATCH", `/api/usuarios/${bia.id}`, { corpo: { ativo: false }, cookie: ana.cookie }),
      chamar("PATCH", `/api/usuarios/${ana.id}`, { corpo: { ativo: false }, cookie: bia.cookie }),
    ]);
    const { results } = await env.DB.prepare("SELECT id FROM usuarios_escritorio WHERE papel = 'admin' AND ativo = 1").all();
    expect(results).toHaveLength(1);
    // A regra que barrou a desativação também barra a derrubada das sessões.
    const quemSobrou = results[0].id === ana.id ? ana : bia;
    expect((await chamar("GET", "/api/sessao", { cookie: quemSobrou.cookie })).status).toBe(200);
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
