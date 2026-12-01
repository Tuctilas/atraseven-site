/**
 * escritorio/regras.js | Regras de tela do escritório, sem DOM (testáveis):
 * próximo status, "não visto", totais, ordem do checklist, eventos, o que
 * cada sessão abre (módulos) e a tela inicial, e o convite, o link de nova
 * senha, os módulos da tela Usuários e o resumo das liberações.
 */
import { ROTULO_STATUS } from "../formato.js";

const PROXIMO = { enviado: "recebido", recebido: "orcado" };

/** O botão de status do relatório (só para a frente), ou null. */
export function acaoDeStatus(status) {
  const novo = PROXIMO[status];
  return novo ? { novo, rotulo: `Marcar como ${ROTULO_STATUS[novo].toLowerCase()}` } : null;
}

/** Enviado e ainda não aberto pelo escritório (destacado na lista e contado no menu). */
export const naoVisto = (r) => r.status === "enviado" && !r.visto_escritorio_em;

export const totalHoras = (horas) => horas.reduce((soma, h) => soma + h.horas, 0);

/** Quantos itens de "estado" em cada resposta. */
export function resumoEstados(itens) {
  const resumo = { ok: 0, atencao: 0, substituir: 0, na: 0 };
  for (const i of itens) if (i.formato === "estado" && i.valor_estado in resumo) resumo[i.valor_estado]++;
  return resumo;
}

/** Nova ordem com o item da posição `indice` trocado com o vizinho; null nas bordas. */
export function moverNaOrdem(ids, indice, delta) {
  const alvo = indice + delta;
  if (alvo < 0 || alvo >= ids.length) return null;
  const novos = [...ids];
  [novos[indice], novos[alvo]] = [novos[alvo], novos[indice]];
  return novos;
}

/** Seções distintas na ordem em que aparecem (sugestões ao criar item). */
export const secoesDe = (itens) => [...new Set(itens.map((i) => i.secao))];

const ACAO = {
  criado: () => "Criado",
  enviado: () => "Enviado ao escritório",
  status: (e) => `Marcado como ${ROTULO_STATUS[e.detalhe] ?? e.detalhe}`,
  reaberto: () => "Reaberto",
};

export const textoEvento = (e) => `${(ACAO[e.acao] ?? (() => e.acao))(e)} por ${e.ator_nome ?? "—"}`;

/**
 * Partes do escritório que o admin libera para cada pessoa da equipe (tela
 * Usuários), na ordem do menu. Os mesmos de servidor/modulos.js.
 */
export const MODULOS = [
  { chave: "relatorios", rotulo: "Relatórios" },
  { chave: "clientes", rotulo: "Clientes" },
  { chave: "tecnicos", rotulo: "Técnicos" },
  { chave: "tipos", rotulo: "Tipos e checklists" },
  { chave: "tablets", rotulo: "Tablets" },
  { chave: "site", rotulo: "Site" },
];

/**
 * Módulo de cada tela (as telas de detalhe contam junto). Usuários não é
 * módulo: só o admin abre, para ninguém conseguir se dar mais acesso. Tela
 * que não está aqui também fica só com o admin.
 */
const MODULO_DA_TELA = {
  relatorios: "relatorios",
  relatorio: "relatorios",
  clientes: "clientes",
  cliente: "clientes",
  equipamento: "clientes",
  tecnicos: "tecnicos",
  tipos: "tipos",
  tipo: "tipos",
  tablets: "tablets",
  site: "site",
};

/** Telas que abrem para qualquer um: a entrada e as da senha. */
const LIVRES = new Set(["entrar", "esqueci", "senha"]);

/**
 * A tela desta rota pode ser aberta por esta sessão ({ admin, modulos })? O
 * admin abre tudo; a equipe, as telas dos módulos marcados. O servidor barra
 * de qualquer jeito: isto é só o menu e a tela "Sem permissão".
 */
export function podeAbrir(nomeDaRota, sessao) {
  if (LIVRES.has(nomeDaRota) || sessao?.admin === true) return true;
  const modulo = MODULO_DA_TELA[nomeDaRota];
  return modulo !== undefined && Array.isArray(sessao?.modulos) && sessao.modulos.includes(modulo);
}

/**
 * A tela que abre depois do login e no endereço vazio: Relatórios, se estiver
 * liberado; senão, o primeiro módulo liberado. null: nada foi liberado.
 */
export const telaInicial = (sessao) => MODULOS.map((m) => m.chave).find((chave) => podeAbrir(chave, sessao)) ?? null;

/**
 * Para onde o app vai depois do login (ou da senha criada pelo link): a tela
 * inicial. Sem nada liberado, o endereço de Relatórios, que mostra o aviso
 * e, se a sessão cair, volta para a entrada do escritório.
 */
export const enderecoInicial = (sessao) => `#/${telaInicial(sessao) ?? "relatorios"}`;

/** Os módulos depois de marcar ou desmarcar uma caixa na tela Usuários, sem repetir e na ordem de MODULOS. */
export const alternarModulo = (modulos, chave, marcado) =>
  MODULOS.map((m) => m.chave).filter((c) => (c === chave ? marcado : modulos.includes(c)));

/** Situação na tela Usuários: inativo, convite ainda não aceito (sem senha) ou ativo. */
export const situacaoDoUsuario = (u) => (!u.ativo ? "Inativo" : u.convite_pendente ? "Convite pendente" : "Ativo");

/**
 * O botão de link na linha do usuário: "Reenviar convite" para quem ainda não
 * criou a senha, "Link de nova senha" para quem já tem. Usuário inativo não
 * tem botão, porque o link não valeria. rota: o fim de POST
 * /api/usuarios/:id/<rota>; finalidade: a do link que ela cria.
 */
export function botaoDeLink(u) {
  if (!u.ativo) return null;
  return u.convite_pendente
    ? { rotulo: "Reenviar convite", rota: "convite", finalidade: "convite" }
    : { rotulo: "Link de nova senha", rota: "link-senha", finalidade: "redefinicao" };
}

/** Textos do cartão que mostra o link criado (o convite vale 72 horas; a senha nova, 1 hora). */
export function textosDoLink({ finalidade, nome, email, email_enviado }) {
  const convite = finalidade === "convite";
  return {
    titulo: `${convite ? "Convite" : "Link de nova senha"} para ${nome}`,
    envio: email_enviado ? `${convite ? "Convite enviado" : "Link de nova senha enviado"} para ${email}.` : "Não deu para enviar o e-mail agora.",
    whatsapp: `Se preferir, mande este link para a pessoa pelo WhatsApp (vale por ${convite ? "72 horas" : "1 hora"}):`,
  };
}

/**
 * Na tela do link de senha: quando outra pessoa está conectada neste
 * computador, avisa que a sessão vai trocar (ou null). A comparação é pelo
 * nome, o que a tela tem das duas pessoas.
 */
export const avisoDeTroca = (conectado, dono) =>
  conectado && conectado !== dono ? `Você está conectado como ${conectado}. Ao salvar, entra como ${dono}.` : null;

/**
 * Texto do botão das liberações (Tablets e Usuários): "Nada liberado",
 * "Tudo liberado", "Só {rótulo}" com um só marcado, ou "{n} de {total}
 * liberados". Só conta as chaves que estão em `opcoes` ({ chave, rotulo }).
 * Os rótulos do tablet são longos: por isso nunca junta dois nomes.
 */
export function resumoDeLiberacoes(marcados, opcoes) {
  const ligadas = opcoes.filter((o) => marcados.includes(o.chave));
  if (ligadas.length === 0) return "Nada liberado";
  if (ligadas.length === opcoes.length) return "Tudo liberado";
  if (ligadas.length === 1) return `Só ${ligadas[0].rotulo}`;
  return `${ligadas.length} de ${opcoes.length} liberados`;
}
