import { describe, it, expect } from "vitest";
import { lerRotaEscritorio, hashRelatorios } from "../../sistema/js/escritorio/rotas.js";
import {
  acaoDeStatus,
  naoVisto,
  totalHoras,
  moverNaOrdem,
  secoesDe,
  textoEvento,
  resumoEstados,
  podeAbrir,
  telaInicial,
  enderecoInicial,
  MODULOS,
  alternarModulo,
  situacaoDoUsuario,
  botaoDeLink,
  textosDoLink,
  avisoDeTroca,
  resumoDeLiberacoes,
} from "../../sistema/js/escritorio/regras.js";
import { MODULOS as MODULOS_DO_SERVIDOR } from "../../servidor/modulos.js";

const TODOS = ["relatorios", "clientes", "tecnicos", "tipos", "tablets", "site"];
const equipe = (modulos) => ({ admin: false, modulos });
const ADMIN = { admin: true, modulos: TODOS };

describe("rotas do escritório", () => {
  it("lista de relatórios com filtros vindos do endereço", () => {
    expect(lerRotaEscritorio("")).toEqual({ nome: "relatorios", filtros: {} });
    expect(lerRotaEscritorio("#/relatorios?status=enviado&q=alfa&pagina=2&lixo=1&os=")).toEqual({
      nome: "relatorios",
      filtros: { status: "enviado", q: "alfa", pagina: "2" },
    });
    expect(hashRelatorios({ status: "enviado", q: "alfa beta", os: "" })).toBe("#/relatorios?status=enviado&q=alfa+beta");
    expect(hashRelatorios({})).toBe("#/relatorios");
  });

  it("cada tela e o que não reconhece cai na lista", () => {
    expect(lerRotaEscritorio("#/entrar")).toEqual({ nome: "entrar" });
    expect(lerRotaEscritorio("#/relatorios/12")).toEqual({ nome: "relatorio", id: 12 });
    expect(lerRotaEscritorio("#/clientes?q=mina&pagina=3")).toEqual({ nome: "clientes", q: "mina", pagina: 3 });
    expect(lerRotaEscritorio("#/clientes")).toEqual({ nome: "clientes", q: "", pagina: 1 });
    expect(lerRotaEscritorio("#/clientes/4")).toEqual({ nome: "cliente", id: 4 });
    expect(lerRotaEscritorio("#/equipamentos/9")).toEqual({ nome: "equipamento", id: 9 });
    expect(lerRotaEscritorio("#/tipos/2")).toEqual({ nome: "tipo", id: 2 });
    for (const nome of ["tecnicos", "tipos", "tablets", "usuarios", "site"]) expect(lerRotaEscritorio(`#/${nome}`)).toEqual({ nome });
    for (const ruim of ["#/relatorios/abc", "#/clientes/0", "#/qualquer", "#/tipos/2/x"]) {
      expect(lerRotaEscritorio(ruim)).toEqual({ nome: "relatorios", filtros: {} });
    }
  });

  it("'Esqueci minha senha' e o link de criar senha (token de 64 hexadecimais)", () => {
    const token = "0123456789abcdef".repeat(4);
    expect(lerRotaEscritorio("#/esqueci")).toEqual({ nome: "esqueci" });
    expect(lerRotaEscritorio(`#/senha/${token}`)).toEqual({ nome: "senha", token });
    const ruins = [
      "#/senha",
      "#/senha/abc",
      `#/senha/${token.slice(1)}`,
      `#/senha/${token}0`,
      `#/senha/${token.toUpperCase()}`,
      `#/senha/${token.slice(1)}g`,
      `#/senha/${token}/x`,
      "#/esqueci/x",
    ];
    for (const ruim of ruins) expect(lerRotaEscritorio(ruim)).toEqual({ nome: "relatorios", filtros: {} });
  });
});

describe("regras do escritório", () => {
  it("o status só anda para a frente", () => {
    expect(acaoDeStatus("enviado")).toEqual({ novo: "recebido", rotulo: "Marcar como recebido" });
    expect(acaoDeStatus("recebido")).toEqual({ novo: "orcado", rotulo: "Marcar como orçado" });
    expect(acaoDeStatus("orcado")).toBeNull();
    expect(acaoDeStatus("em_andamento")).toBeNull();
  });

  it("não visto = enviado e ainda não aberto pelo escritório", () => {
    expect(naoVisto({ status: "enviado", visto_escritorio_em: null })).toBe(true);
    expect(naoVisto({ status: "enviado", visto_escritorio_em: "2026-11-27T10:00:00.000Z" })).toBe(false);
    expect(naoVisto({ status: "recebido", visto_escritorio_em: null })).toBe(false);
  });

  it("total de horas e resumo dos estados do checklist", () => {
    expect(totalHoras([{ horas: 1.5 }, { horas: 0.25 }])).toBe(1.75);
    expect(totalHoras([])).toBe(0);
    const itens = [{ formato: "estado", valor_estado: "ok" }, { formato: "estado", valor_estado: "substituir" }, { formato: "estado", valor_estado: "ok" }, { formato: "medida", valor_numero: 1 }];
    expect(resumoEstados(itens)).toEqual({ ok: 2, atencao: 0, substituir: 1, na: 0 });
  });

  it("mover na ordem troca com o vizinho e ignora as bordas", () => {
    expect(moverNaOrdem([1, 2, 3], 1, -1)).toEqual([2, 1, 3]);
    expect(moverNaOrdem([1, 2, 3], 1, 1)).toEqual([1, 3, 2]);
    expect(moverNaOrdem([1, 2, 3], 0, -1)).toBeNull();
    expect(moverNaOrdem([1, 2, 3], 2, 1)).toBeNull();
  });

  it("seções distintas na ordem em que aparecem", () => {
    expect(secoesDe([{ secao: "A" }, { secao: "B" }, { secao: "A" }])).toEqual(["A", "B"]);
  });

  it("texto de cada evento do relatório", () => {
    expect(textoEvento({ acao: "criado", ator_nome: "João" })).toBe("Criado por João");
    expect(textoEvento({ acao: "enviado", ator_nome: "Maria" })).toBe("Enviado ao escritório por Maria");
    expect(textoEvento({ acao: "status", detalhe: "recebido", ator_nome: "Ana" })).toBe("Marcado como Recebido por Ana");
    expect(textoEvento({ acao: "reaberto", ator_nome: "Ana" })).toBe("Reaberto por Ana");
    expect(textoEvento({ acao: "criado", ator_nome: null })).toBe("Criado por —");
  });

  it("tela Usuários: a situação de cada usuário", () => {
    expect(situacaoDoUsuario({ ativo: true, convite_pendente: false })).toBe("Ativo");
    expect(situacaoDoUsuario({ ativo: true, convite_pendente: true })).toBe("Convite pendente");
    expect(situacaoDoUsuario({ ativo: false, convite_pendente: true })).toBe("Inativo");
    expect(situacaoDoUsuario({ ativo: false, convite_pendente: false })).toBe("Inativo");
  });

  it("tela Usuários: Reenviar convite para quem ainda não tem senha, Link de nova senha para quem tem, nada para inativo", () => {
    expect(botaoDeLink({ ativo: true, convite_pendente: true })).toEqual({ rotulo: "Reenviar convite", rota: "convite", finalidade: "convite" });
    expect(botaoDeLink({ ativo: true, convite_pendente: false })).toEqual({ rotulo: "Link de nova senha", rota: "link-senha", finalidade: "redefinicao" });
    expect(botaoDeLink({ ativo: false, convite_pendente: true })).toBeNull();
    expect(botaoDeLink({ ativo: false, convite_pendente: false })).toBeNull();
  });

  it("tela Usuários: textos do cartão com o link (convite, 72 horas; senha nova, 1 hora)", () => {
    expect(textosDoLink({ finalidade: "convite", nome: "Bia", email: "bia@atraseven.com.br", email_enviado: true })).toEqual({
      titulo: "Convite para Bia",
      envio: "Convite enviado para bia@atraseven.com.br.",
      whatsapp: "Se preferir, mande este link para a pessoa pelo WhatsApp (vale por 72 horas):",
    });
    expect(textosDoLink({ finalidade: "convite", nome: "Bia", email: "bia@atraseven.com.br", email_enviado: false })).toEqual({
      titulo: "Convite para Bia",
      envio: "Não deu para enviar o e-mail agora.",
      whatsapp: "Se preferir, mande este link para a pessoa pelo WhatsApp (vale por 72 horas):",
    });
    expect(textosDoLink({ finalidade: "redefinicao", nome: "Bia", email: "bia@atraseven.com.br", email_enviado: true })).toEqual({
      titulo: "Link de nova senha para Bia",
      envio: "Link de nova senha enviado para bia@atraseven.com.br.",
      whatsapp: "Se preferir, mande este link para a pessoa pelo WhatsApp (vale por 1 hora):",
    });
    expect(textosDoLink({ finalidade: "redefinicao", nome: "Bia", email: "bia@atraseven.com.br", email_enviado: false }).envio).toBe(
      "Não deu para enviar o e-mail agora."
    );
  });

  it("tela do link: avisa quando outra pessoa está conectada neste computador", () => {
    expect(avisoDeTroca("Ana", "Bia")).toBe("Você está conectado como Ana. Ao salvar, entra como Bia.");
    expect(avisoDeTroca(null, "Bia")).toBeNull();
    expect(avisoDeTroca(undefined, "Bia")).toBeNull();
    // A própria pessoa (o mesmo nome), conectada, não precisa do aviso.
    expect(avisoDeTroca("Bia", "Bia")).toBeNull();
  });

  it("com o padrão (Relatórios e Clientes), a equipe abre o mesmo de antes; o admin abre tudo", () => {
    const padrao = equipe(["relatorios", "clientes"]);
    for (const nome of ["relatorios", "relatorio", "clientes", "cliente", "equipamento", "entrar", "esqueci", "senha"]) {
      expect(podeAbrir(nome, padrao)).toBe(true);
    }
    for (const nome of ["tecnicos", "tipos", "tipo", "tablets", "usuarios", "site"]) {
      expect(podeAbrir(nome, padrao)).toBe(false);
      expect(podeAbrir(nome, ADMIN)).toBe(true);
    }
  });

  it("cada tela pede o módulo dela (as telas de detalhe contam junto); Usuários é só do admin", () => {
    const telas = {
      relatorios: ["relatorios", "relatorio"],
      clientes: ["clientes", "cliente", "equipamento"],
      tecnicos: ["tecnicos"],
      tipos: ["tipos", "tipo"],
      tablets: ["tablets"],
      site: ["site"],
    };
    for (const [modulo, nomes] of Object.entries(telas)) {
      for (const nome of nomes) {
        expect(podeAbrir(nome, equipe([modulo])), `${nome} com [${modulo}]`).toBe(true);
        expect(podeAbrir(nome, equipe(TODOS.filter((c) => c !== modulo))), `${nome} sem ${modulo}`).toBe(false);
      }
    }
    // Usuários (onde se libera o quê): nem com todos os módulos.
    expect(podeAbrir("usuarios", equipe(TODOS))).toBe(false);
    expect(podeAbrir("usuarios", ADMIN)).toBe(true);
    // Uma tela que o mapa não conhece fica só com o admin.
    expect(podeAbrir("qualquer", equipe(TODOS))).toBe(false);
    expect(podeAbrir("qualquer", ADMIN)).toBe(true);
  });

  it("sem módulos (ou sem sessão), só as telas de entrada e de senha", () => {
    for (const sessao of [equipe([]), { admin: false }, {}, null, undefined]) {
      for (const nome of ["relatorios", "clientes", "tecnicos", "tipos", "tablets", "usuarios", "site"]) expect(podeAbrir(nome, sessao)).toBe(false);
      for (const nome of ["entrar", "esqueci", "senha"]) expect(podeAbrir(nome, sessao)).toBe(true);
    }
  });

  it("a tela inicial é Relatórios, se estiver liberado; senão, o primeiro módulo liberado (nenhum: null)", () => {
    expect(telaInicial(ADMIN)).toBe("relatorios");
    expect(telaInicial(equipe(["relatorios", "clientes"]))).toBe("relatorios");
    expect(telaInicial(equipe(["site", "clientes"]))).toBe("clientes");
    expect(telaInicial(equipe(["tablets", "tipos"]))).toBe("tipos");
    expect(telaInicial(equipe(["site"]))).toBe("site");
    expect(telaInicial(equipe([]))).toBeNull();
    expect(telaInicial({ admin: false })).toBeNull();
  });

  it("depois do login, o app vai para a tela inicial (sem nada liberado, para o endereço de Relatórios, que mostra o aviso)", () => {
    expect(enderecoInicial(ADMIN)).toBe("#/relatorios");
    expect(enderecoInicial(equipe(["relatorios", "clientes"]))).toBe("#/relatorios");
    expect(enderecoInicial(equipe(["clientes", "site"]))).toBe("#/clientes");
    expect(enderecoInicial(equipe(["site"]))).toBe("#/site");
    expect(enderecoInicial(equipe([]))).toBe("#/relatorios");
  });

  it("tela Usuários: os seis módulos são os mesmos do servidor, com os mesmos rótulos", () => {
    expect(MODULOS).toEqual(MODULOS_DO_SERVIDOR);
    expect(MODULOS.map((m) => m.chave)).toEqual(TODOS);
  });

  it("tela Usuários: marcar ou desmarcar uma caixa muda a lista, sem repetir e na ordem dos módulos", () => {
    expect(alternarModulo(["relatorios", "clientes"], "site", true)).toEqual(["relatorios", "clientes", "site"]);
    expect(alternarModulo(["relatorios", "clientes"], "relatorios", false)).toEqual(["clientes"]);
    expect(alternarModulo(["site"], "relatorios", true)).toEqual(["relatorios", "site"]);
    expect(alternarModulo(["site"], "site", true)).toEqual(["site"]);
    expect(alternarModulo(["tipos"], "tipos", false)).toEqual([]);
    expect(alternarModulo([], "clientes", false)).toEqual([]);
  });
});

describe("resumo das liberações (botão da linha em Tablets e Usuários)", () => {
  const OPCOES = [
    { chave: "a", rotulo: "Relatórios" },
    { chave: "b", rotulo: "Clientes" },
    { chave: "c", rotulo: "Site" },
  ];

  it("nada, tudo, só um e vários", () => {
    expect(resumoDeLiberacoes([], OPCOES)).toBe("Nada liberado");
    expect(resumoDeLiberacoes(["c", "a", "b"], OPCOES)).toBe("Tudo liberado");
    expect(resumoDeLiberacoes(["b"], OPCOES)).toBe("Só Clientes");
    expect(resumoDeLiberacoes(["a", "c"], OPCOES)).toBe("2 de 3 liberados");
  });

  it("ignora chaves que não estão nas opções", () => {
    expect(resumoDeLiberacoes(["a", "x"], OPCOES)).toBe("Só Relatórios");
  });

  it("com uma opção só, marcada é tudo", () => {
    expect(resumoDeLiberacoes(["a"], [OPCOES[0]])).toBe("Tudo liberado");
  });

  it("funciona com os módulos de verdade", () => {
    expect(resumoDeLiberacoes(["relatorios", "clientes"], MODULOS)).toBe("2 de 6 liberados");
  });
});
