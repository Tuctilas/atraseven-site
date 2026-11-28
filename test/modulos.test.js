/**
 * modulos.test.js | Liberação por módulo para a equipe do escritório: o
 * admin marca, na tela Usuários, o que cada pessoa da equipe vê e usa (como
 * já faz com os tablets); o admin vê tudo. O servidor lê os módulos a cada
 * requisição (vale na hora) e barra com 403 o que não foi liberado. As
 * listas comuns (nomes de clientes e equipamentos, técnicos e tipos)
 * continuam abertas para qualquer pessoa do escritório.
 */
import { env } from "cloudflare:test";
import { describe, it, expect } from "vitest";
import { chamar, criarUsuario, entrarEscritorio, ativarTablet, criarTecnico } from "./ajuda.js";
import { MODULOS, modulosDaLinha, textoDosModulos, validarModulos } from "../servidor/modulos.js";

const TODOS = ["relatorios", "clientes", "tecnicos", "tipos", "tablets", "site"];
const PADRAO = ["relatorios", "clientes"];
const MODULO_DESCONHECIDO = { campos: { modulos: "módulo desconhecido" } };
const ADMIN_TEM_TUDO = { erro: "O admin já vê tudo.", codigo: "admin_tem_tudo" };

/** O admin (Ana) e uma pessoa da equipe (Bia), cada uma com o próprio cookie. */
async function adminEEquipe() {
  const admin = await entrarEscritorio();
  const equipe = await entrarEscritorio({ nome: "Bia Equipe", email: "bia@atraseven.com.br", papel: "equipe" });
  return { admin, equipe };
}

const mudar = (admin, alvoId, corpo) => chamar("PATCH", `/api/usuarios/${alvoId}`, { corpo, cookie: admin.cookie });
const liberar = (admin, equipe, modulos) => mudar(admin, equipe.id, { modulos });
const sessaoDe = async (cookie) => (await chamar("GET", "/api/sessao", { cookie })).dados;
const statusDe = async (metodo, caminho, cookie, corpo) => (await chamar(metodo, caminho, { cookie, corpo })).status;

/** Um tipo, um cliente e um equipamento, cadastrados pelo admin (para as rotas com :id). */
async function cadastrarBase(admin) {
  const tipo = (await chamar("POST", "/api/tipos", { corpo: { nome: "Coroa e sem-fim" }, cookie: admin.cookie })).dados;
  const cliente = (await chamar("POST", "/api/clientes", { corpo: { nome: "Mineradora Alfa" }, cookie: admin.cookie })).dados;
  const equipamento = (await chamar("POST", "/api/equipamentos", { corpo: { cliente_id: cliente.id, tipo_id: tipo.id }, cookie: admin.cookie })).dados;
  return { tipo, cliente, equipamento };
}

/** O erro que a função lança (ou null). */
function erroDe(fazer) {
  try {
    fazer();
  } catch (erro) {
    return erro;
  }
  return null;
}

describe("módulos (regras sem banco)", () => {
  it("as seis partes do escritório que o admin libera, com o rótulo da tela", () => {
    expect(MODULOS).toEqual([
      { chave: "relatorios", rotulo: "Relatórios" },
      { chave: "clientes", rotulo: "Clientes" },
      { chave: "tecnicos", rotulo: "Técnicos" },
      { chave: "tipos", rotulo: "Tipos e checklists" },
      { chave: "tablets", rotulo: "Tablets" },
      { chave: "site", rotulo: "Site" },
    ]);
  });

  it("o texto da coluna vira a lista de chaves conhecidas, sem repetir e na ordem dos módulos", () => {
    expect(modulosDaLinha("relatorios,clientes")).toEqual(PADRAO);
    expect(modulosDaLinha("site,relatorios,xyz,site, tablets ")).toEqual(["relatorios", "tablets", "site"]);
    expect(modulosDaLinha("")).toEqual([]);
    expect(modulosDaLinha(null)).toEqual([]);
    expect(modulosDaLinha(undefined)).toEqual([]);
  });

  it("a lista vira o texto da coluna (o caminho inverso)", () => {
    expect(textoDosModulos(["site", "relatorios", "site"])).toBe("relatorios,site");
    expect(textoDosModulos([])).toBe("");
    for (const lista of [[], PADRAO, TODOS, ["tipos"], ["clientes", "site"]]) {
      expect(modulosDaLinha(textoDosModulos(lista))).toEqual(lista);
    }
  });

  it("o PATCH aceita só uma lista (pode ser vazia) de chaves conhecidas", () => {
    expect(validarModulos([])).toEqual([]);
    expect(validarModulos(["site", "relatorios", "site"])).toEqual(["relatorios", "site"]);
    expect(validarModulos(TODOS)).toEqual(TODOS);
    for (const ruim of [["xyz"], ["site", "xyz"], "site", "relatorios,clientes", null, undefined, {}, 1, true, [1], [null], [["site"]], ["Site"], [" site"]]) {
      expect(erroDe(() => validarModulos(ruim)), JSON.stringify(ruim)).toMatchObject({ status: 400, extra: MODULO_DESCONHECIDO });
    }
  });
});

describe("módulos na sessão e na tela Usuários", () => {
  it("a pessoa da equipe nasce com Relatórios e Clientes; o admin tem os seis", async () => {
    const { admin, equipe } = await adminEEquipe();
    expect(await sessaoDe(equipe.cookie)).toEqual({ papel: "escritorio", nome: "Bia Equipe", admin: false, modulos: PADRAO });
    expect(await sessaoDe(admin.cookie)).toEqual({ papel: "escritorio", nome: "Ana Escritório", admin: true, modulos: TODOS });
  });

  it("o login já devolve os módulos, como a sessão (o menu abre certo logo depois de entrar)", async () => {
    const u = await criarUsuario({ papel: "equipe" });
    await env.DB.prepare("UPDATE usuarios_escritorio SET modulos = 'tipos,site' WHERE id = ?").bind(u.id).run();
    const { dados } = await chamar("POST", "/api/escritorio/login", { corpo: { email: u.email, senha: u.senha } });
    expect(dados).toEqual({ papel: "escritorio", nome: "Ana Escritório", admin: false, modulos: ["tipos", "site"] });
  });

  it("a lista de usuários traz os módulos de cada um (o admin, todos), e quem é cadastrado pela tela nasce com o padrão", async () => {
    const { admin, equipe } = await adminEEquipe();
    // Sem a chave do Resend: o convite não sai por e-mail (nada vai para a rede).
    const semEmail = Object.create(env, { RESEND_API_KEY: { value: undefined } });
    const caio = await chamar("POST", "/api/usuarios", { corpo: { nome: "Caio", email: "caio@atraseven.com.br" }, cookie: admin.cookie, ambiente: semEmail });
    expect(caio).toMatchObject({ status: 201, dados: { papel: "equipe", modulos: PADRAO } });
    const dani = await chamar("POST", "/api/usuarios", { corpo: { nome: "Dani", email: "dani@atraseven.com.br", papel: "admin" }, cookie: admin.cookie, ambiente: semEmail });
    expect(dani).toMatchObject({ status: 201, dados: { papel: "admin", modulos: TODOS } });

    await liberar(admin, equipe, ["tablets", "clientes"]);
    const lista = await chamar("GET", "/api/usuarios", { cookie: admin.cookie });
    expect(lista.dados.map((u) => [u.nome, u.modulos])).toEqual([
      ["Ana Escritório", TODOS],
      ["Bia Equipe", ["clientes", "tablets"]],
      ["Caio", PADRAO],
      ["Dani", TODOS],
    ]);
  });
});

describe("o servidor barra o que não foi liberado", () => {
  it("com o padrão, a equipe abre Relatórios e cadastra cliente, mas Site, Tablets, Técnicos e Tipos dão 403", async () => {
    const { admin, equipe } = await adminEEquipe();
    const { tipo } = await cadastrarBase(admin);
    expect(await statusDe("GET", "/api/relatorios", equipe.cookie)).toBe(200);
    expect(await statusDe("POST", "/api/clientes", equipe.cookie, { nome: "Siderúrgica Beta" })).toBe(201);
    expect(await statusDe("GET", "/api/site/admin", equipe.cookie)).toBe(403);
    expect(await statusDe("GET", "/api/tablets", equipe.cookie)).toBe(403);
    expect(await statusDe("POST", "/api/tecnicos", equipe.cookie, { nome: "Carlos" })).toBe(403);
    expect(await statusDe("GET", `/api/tipos/${tipo.id}`, equipe.cookie)).toBe(403);
  });

  it("o admin libera só o Site: vale na hora, com o mesmo cookie, e as listas comuns continuam abertas", async () => {
    const { admin, equipe } = await adminEEquipe();
    const r = await liberar(admin, equipe, ["site"]);
    expect(r).toMatchObject({ status: 200, dados: { id: equipe.id, papel: "equipe", modulos: ["site"] } });

    expect(await statusDe("GET", "/api/site/admin", equipe.cookie)).toBe(200);
    expect(await statusDe("GET", "/api/relatorios", equipe.cookie)).toBe(403);
    expect(await statusDe("GET", "/api/clientes", equipe.cookie)).toBe(200);
    expect(await statusDe("POST", "/api/clientes", equipe.cookie, { nome: "Siderúrgica Beta" })).toBe(403);
    expect((await sessaoDe(equipe.cookie)).modulos).toEqual(["site"]);
  });

  it("módulo desconhecido ou texto no lugar da lista dão 400; com a lista vazia, a equipe só abre as listas comuns", async () => {
    const { admin, equipe } = await adminEEquipe();
    const { tipo, cliente, equipamento } = await cadastrarBase(admin);
    expect(await liberar(admin, equipe, ["xyz"])).toMatchObject({ status: 400, dados: MODULO_DESCONHECIDO });
    expect(await liberar(admin, equipe, "site")).toMatchObject({ status: 400, dados: MODULO_DESCONHECIDO });
    expect(await liberar(admin, equipe, null)).toMatchObject({ status: 400, dados: MODULO_DESCONHECIDO });
    // Os pedidos recusados não mudaram nada.
    expect((await sessaoDe(equipe.cookie)).modulos).toEqual(PADRAO);

    expect(await liberar(admin, equipe, [])).toMatchObject({ status: 200, dados: { modulos: [] } });
    expect(await sessaoDe(equipe.cookie)).toEqual({ papel: "escritorio", nome: "Bia Equipe", admin: false, modulos: [] });
    const comuns = ["/api/clientes", `/api/clientes/${cliente.id}`, `/api/equipamentos?cliente_id=${cliente.id}`, `/api/equipamentos/${equipamento.id}`, "/api/tecnicos", "/api/tipos"];
    for (const caminho of comuns) expect(await statusDe("GET", caminho, equipe.cookie), caminho).toBe(200);
    const barradas = [
      ["GET", "/api/relatorios"],
      ["GET", "/api/relatorios/contagem"],
      ["GET", `/api/equipamentos/${equipamento.id}/historico`],
      ["POST", "/api/clientes", { nome: "Siderúrgica Beta" }],
      ["PATCH", `/api/clientes/${cliente.id}`, { cidade: "Itabira" }],
      ["PATCH", `/api/equipamentos/${equipamento.id}`, { tag: "TR-02" }],
      ["GET", `/api/tipos/${tipo.id}`],
      ["POST", "/api/tecnicos", { nome: "Carlos" }],
      ["GET", "/api/tablets"],
      ["GET", "/api/site/admin"],
      ["GET", "/api/usuarios"],
    ];
    for (const [metodo, caminho, corpo] of barradas) expect(await statusDe(metodo, caminho, equipe.cookie, corpo), `${metodo} ${caminho}`).toBe(403);
    // Sair continua valendo.
    expect(await statusDe("POST", "/api/escritorio/logout", equipe.cookie)).toBe(200);
  });

  it("cada módulo libera a tela e as ações dele", async () => {
    const { admin, equipe } = await adminEEquipe();
    const { tipo, cliente, equipamento } = await cadastrarBase(admin);
    const tecnicoId = await criarTecnico();
    const acoes = {
      relatorios: [["GET", "/api/relatorios"], ["GET", "/api/relatorios/contagem"], ["GET", `/api/equipamentos/${equipamento.id}/historico`]],
      clientes: [["PATCH", `/api/clientes/${cliente.id}`, { cidade: "Itabira" }], ["PATCH", `/api/equipamentos/${equipamento.id}`, { tag: "TR-02" }]],
      tecnicos: [["PATCH", `/api/tecnicos/${tecnicoId}`, { nome: "João Silva" }]],
      tipos: [["GET", `/api/tipos/${tipo.id}`], ["PATCH", `/api/tipos/${tipo.id}`, { nome: "Coroa" }]],
      tablets: [["GET", "/api/tablets"]],
      site: [["GET", "/api/site/admin"], ["GET", "/api/site/versoes"]],
    };
    for (const modulo of TODOS) {
      expect((await liberar(admin, equipe, [modulo])).status).toBe(200);
      for (const [dono, lista] of Object.entries(acoes)) {
        for (const [metodo, caminho, corpo] of lista) {
          expect(await statusDe(metodo, caminho, equipe.cookie, corpo), `${metodo} ${caminho} com [${modulo}]`).toBe(dono === modulo ? 200 : 403);
        }
      }
    }
  });
});

describe("quem muda os módulos", () => {
  it("o admin já vê tudo: módulos para um admin dão 409; a equipe não muda os módulos de ninguém (403)", async () => {
    const { admin, equipe } = await adminEEquipe();
    const caio = await criarUsuario({ nome: "Caio", email: "caio@atraseven.com.br", papel: "admin" });
    expect(await mudar(admin, caio.id, { modulos: ["site"] })).toMatchObject({ status: 409, dados: ADMIN_TEM_TUDO });
    expect(await mudar(admin, admin.id, { modulos: [] })).toMatchObject({ status: 409, dados: ADMIN_TEM_TUDO });
    // Nem junto com outro campo: o pedido inteiro é recusado.
    expect(await mudar(admin, caio.id, { nome: "Caio Lima", modulos: ["site"] })).toMatchObject({ status: 409, dados: ADMIN_TEM_TUDO });
    expect((await chamar("GET", "/api/usuarios", { cookie: admin.cookie })).dados.find((u) => u.id === caio.id).nome).toBe("Caio");

    expect(await statusDe("PATCH", `/api/usuarios/${equipe.id}`, equipe.cookie, { modulos: TODOS })).toBe(403);
    expect(await statusDe("PATCH", `/api/usuarios/${caio.id}`, equipe.cookie, { modulos: ["site"] })).toBe(403);
    expect((await sessaoDe(equipe.cookie)).modulos).toEqual(PADRAO);
  });

  it("os módulos vêm sozinhos ou junto com os outros campos", async () => {
    const { admin, equipe } = await adminEEquipe();
    const junto = await mudar(admin, equipe.id, { nome: "Bia Souza", modulos: ["tipos", "relatorios"] });
    expect(junto).toMatchObject({ status: 200, dados: { nome: "Bia Souza", papel: "equipe", modulos: ["relatorios", "tipos"] } });
    expect(await sessaoDe(equipe.cookie)).toEqual({ papel: "escritorio", nome: "Bia Souza", admin: false, modulos: ["relatorios", "tipos"] });

    // Admin que vira equipe no mesmo pedido: os módulos valem (o 409 é só para quem continua admin).
    const caio = await entrarEscritorio({ nome: "Caio", email: "caio@atraseven.com.br", papel: "admin" });
    expect(await mudar(admin, caio.id, { papel: "equipe", modulos: ["site"] })).toMatchObject({ status: 200, dados: { papel: "equipe", modulos: ["site"] } });
    expect(await sessaoDe(caio.cookie)).toMatchObject({ admin: false, modulos: ["site"] });
    // Equipe que vira admin no mesmo pedido: 409, e nada muda.
    expect(await mudar(admin, equipe.id, { papel: "admin", modulos: ["site"] })).toMatchObject({ status: 409, dados: ADMIN_TEM_TUDO });
    expect(await sessaoDe(equipe.cookie)).toMatchObject({ admin: false, modulos: ["relatorios", "tipos"] });
  });

  it("tornar admin dá tudo; voltar para a equipe volta aos módulos que estavam gravados", async () => {
    const { admin, equipe } = await adminEEquipe();
    await liberar(admin, equipe, ["site"]);

    const promovida = await mudar(admin, equipe.id, { papel: "admin" });
    expect(promovida.dados).toMatchObject({ papel: "admin", modulos: TODOS });
    expect(await sessaoDe(equipe.cookie)).toMatchObject({ admin: true, modulos: TODOS });
    expect(await statusDe("GET", "/api/tablets", equipe.cookie)).toBe(200);
    expect(await statusDe("GET", "/api/relatorios", equipe.cookie)).toBe(200);
    expect(await statusDe("GET", "/api/usuarios", equipe.cookie)).toBe(200);

    const rebaixada = await mudar(admin, equipe.id, { papel: "equipe" });
    expect(rebaixada.dados).toMatchObject({ papel: "equipe", modulos: ["site"] });
    expect(await sessaoDe(equipe.cookie)).toMatchObject({ admin: false, modulos: ["site"] });
    expect(await statusDe("GET", "/api/site/admin", equipe.cookie)).toBe(200);
    expect(await statusDe("GET", "/api/tablets", equipe.cookie)).toBe(403);
    expect(await statusDe("GET", "/api/relatorios", equipe.cookie)).toBe(403);
    expect(await statusDe("GET", "/api/usuarios", equipe.cookie)).toBe(403);
  });
});

describe("o tablet não muda", () => {
  it("as rotas do tablet respondem como antes, e as do escritório continuam dando 403", async () => {
    const admin = await entrarEscritorio();
    const tablet = await ativarTablet(admin.cookie);
    const tecnico = await criarTecnico();
    const doTablet = (metodo, caminho, corpo) => chamar(metodo, caminho, { cookie: tablet, tecnico, corpo });
    const tipo = (await chamar("POST", "/api/tipos", { corpo: { nome: "Coroa e sem-fim" }, cookie: admin.cookie })).dados;

    const cliente = await doTablet("POST", "/api/clientes", { nome: "Mineradora Alfa" });
    expect(cliente.status).toBe(201);
    const equipamento = await doTablet("POST", "/api/equipamentos", { cliente_id: cliente.dados.id, tipo_id: tipo.id });
    expect(equipamento.status).toBe(201);
    const relatorio = await doTablet("POST", "/api/relatorios", { equipamento_id: equipamento.dados.id, numero_os: "OS-1" });
    expect(relatorio.status).toBe(201);
    expect((await doTablet("GET", "/api/relatorios")).dados.total).toBe(1);
    expect((await doTablet("GET", `/api/relatorios/${relatorio.dados.id}`)).status).toBe(200);
    expect((await doTablet("GET", `/api/equipamentos/${equipamento.dados.id}/historico`)).status).toBe(200);
    expect((await doTablet("GET", "/api/fotos/999")).status).toBe(404);
    expect((await doTablet("GET", "/api/sessao")).dados).toEqual({
      papel: "tablet",
      nome: "Tablet 1",
      permissoes: { cadastrar_clientes: true, cadastrar_equipamentos: true, ver_historico: true },
    });

    const doEscritorio = [
      ["GET", "/api/relatorios/contagem"],
      ["POST", `/api/relatorios/${relatorio.dados.id}/status`, { status: "recebido" }],
      ["PATCH", `/api/clientes/${cliente.dados.id}`, { cidade: "Itabira" }],
      ["GET", `/api/tipos/${tipo.id}`],
      ["POST", "/api/tecnicos", { nome: "Carlos" }],
      ["GET", "/api/tablets"],
      ["GET", "/api/site/admin"],
      ["GET", "/api/usuarios"],
    ];
    for (const [metodo, caminho, corpo] of doEscritorio) expect((await doTablet(metodo, caminho, corpo)).status, `${metodo} ${caminho}`).toBe(403);
  });
});
