/**
 * fila.js | Fila de salvamento do tablet. Toda alteração de um relatório
 * entra aqui, fica gravada no localStorage (uma chave por relatório) e só
 * sai quando a API confirma. Fechar o app não perde nada.
 *
 * Regras (contrato em docs/sistema-api.md):
 *   - uma fila por relatório, enviada em ordem, uma alteração por vez;
 *   - rede, 5xx e 429: tenta de novo com espera crescente (1 s, 2 s, 5 s,
 *     10 s, depois a cada 30 s) ou na hora, com acordar();
 *   - 401 sem_sessao, 400 tecnico_invalido e 403 (a sessão não é de
 *     tablet, ex.: alguém entrou como escritório neste aparelho): pausa
 *     TUDO até retomar(), sem perder nada;
 *   - 409 nao_editavel: o relatório foi enviado; descarta a fila dele;
 *   - DELETE com 404: já tinha sido apagado; conta como feito;
 *   - outros erros (validação, limite): descarta só aquela alteração.
 *
 * Criações (POST) levam id_local. Uma alteração posterior do mesmo registro
 * pode ser enfileirada antes de o POST voltar: o caminho usa o marcador
 * {local:<id_local>}, trocado pelo id do servidor na hora do envio.
 */
import { ErroApi } from "./api.js";

export const ESPERAS_MS = [1000, 2000, 5000, 10000, 30000];
const PREFIXO = "atra_fila:";
const MARCADOR = /\{local:([A-Za-z0-9-]+)\}/g;

/** Marcador de caminho para um registro que ainda não tem id no servidor. */
export const marcador = (idLocal) => `{local:${idLocal}}`;

/**
 * @param {object} deps
 * @param {{ chamar: Function }} deps.api                 de criarApi()
 * @param {Storage} deps.armazenamento                    localStorage (ou um falso nos testes)
 * @param {(fn: Function, ms: number) => any} [deps.agendar]
 * @param {(t: any) => void} [deps.cancelar]
 * @param {() => string} [deps.gerarId]
 */
export function criarFila({
  api,
  armazenamento,
  agendar = (fn, ms) => setTimeout(fn, ms),
  cancelar = (t) => clearTimeout(t),
  gerarId = () => crypto.randomUUID(),
}) {
  /** relatorioId → { ops, ids, emVoo, tentativa, timer, rodando } */
  const filas = new Map();
  const ouvintes = new Set();
  let pausa = null; // null | "sem_sessao" | "tecnico_invalido" | "sem_permissao"
  let tecnicoInvalido = null; // o técnico recusado, quando a pausa é "tecnico_invalido"

  // Recupera o que ficou gravado (app fechado com alterações pendentes).
  for (let i = 0; i < armazenamento.length; i++) {
    const chave = armazenamento.key(i);
    if (!chave?.startsWith(PREFIXO)) continue;
    try {
      const { ops, ids } = JSON.parse(armazenamento.getItem(chave));
      if (Array.isArray(ops) && ops.length) filas.set(Number(chave.slice(PREFIXO.length)), novaFila(ops, ids));
    } catch {
      // Chave corrompida: não há o que salvar dela.
    }
  }

  function novaFila(ops = [], ids = {}) {
    return { ops, ids: ids || {}, emVoo: null, tentativa: 0, timer: null, rodando: null };
  }

  function fila(relatorioId) {
    if (!filas.has(relatorioId)) filas.set(relatorioId, novaFila());
    return filas.get(relatorioId);
  }

  function gravar(relatorioId) {
    const f = filas.get(relatorioId);
    if (f && f.ops.length) {
      armazenamento.setItem(PREFIXO + relatorioId, JSON.stringify({ ops: f.ops, ids: f.ids }));
    } else {
      armazenamento.removeItem(PREFIXO + relatorioId);
      if (f && !f.rodando && !f.timer) filas.delete(relatorioId);
    }
  }

  function emitir(evento) {
    for (const fn of ouvintes) fn(evento);
  }

  /** Troca os marcadores {local:x} pelo id do servidor; null se algum ainda não existe. */
  function resolver(f, caminho) {
    let faltou = false;
    const pronto = caminho.replace(MARCADOR, (_, idLocal) => {
      if (f.ids[idLocal] === undefined) faltou = true;
      return String(f.ids[idLocal]);
    });
    return faltou ? null : pronto;
  }

  function tirar(f, op) {
    const i = f.ops.indexOf(op);
    if (i >= 0) f.ops.splice(i, 1);
  }

  async function laco(relatorioId) {
    const f = fila(relatorioId);
    while (!pausa && !f.timer && f.ops.length) {
      const op = f.ops[0];
      const caminho = resolver(f, op.caminho);
      if (caminho === null) {
        // O POST que criaria este registro foi descartado: não há o que alterar.
        tirar(f, op);
        gravar(relatorioId);
        emitir({ tipo: "descartado", relatorioId, op, erro: new ErroApi(404, { erro: "O registro não chegou a ser criado." }) });
        continue;
      }

      f.emVoo = op;
      emitir({ tipo: "mudou", relatorioId });
      try {
        const { dados } = await api.chamar(op.metodo, caminho, { corpo: op.corpo, tecnico: op.tecnicoId });
        if (op.idLocal && dados && dados.id !== undefined) f.ids[op.idLocal] = dados.id;
        tirar(f, op);
        f.tentativa = 0;
        emitir({ tipo: "confirmado", relatorioId, op, dados });
      } catch (e) {
        tratarErro(relatorioId, f, op, e instanceof ErroApi ? e : new ErroApi(0));
      } finally {
        f.emVoo = null;
        gravar(relatorioId);
        emitir({ tipo: "mudou", relatorioId });
      }
    }
  }

  function tratarErro(relatorioId, f, op, erro) {
    if (erro.temporario) {
      const espera = ESPERAS_MS[Math.min(f.tentativa, ESPERAS_MS.length - 1)];
      f.tentativa++;
      f.timer = agendar(() => {
        f.timer = null;
        disparar(relatorioId);
      }, espera);
    } else if (erro.codigo === "sem_sessao" || erro.codigo === "tecnico_invalido") {
      pausa = erro.codigo;
      tecnicoInvalido = erro.codigo === "tecnico_invalido" ? op.tecnicoId : null;
      emitir({ tipo: "pausa", motivo: erro.codigo, erro });
    } else if (erro.status === 403) {
      pausa = "sem_permissao";
      emitir({ tipo: "pausa", motivo: "sem_permissao", erro });
    } else if (erro.codigo === "nao_editavel") {
      const descartadas = f.ops.splice(0);
      emitir({ tipo: "nao_editavel", relatorioId, erro, descartadas });
    } else if (erro.status === 404 && op.metodo === "DELETE") {
      tirar(f, op);
    } else {
      tirar(f, op);
      emitir({ tipo: "descartado", relatorioId, op, erro });
    }
  }

  function disparar(relatorioId) {
    const f = fila(relatorioId);
    if (!f.rodando) {
      f.rodando = laco(relatorioId).finally(() => {
        f.rodando = null;
        gravar(relatorioId);
      });
    }
    return f.rodando;
  }

  function acordar() {
    const promessas = [];
    for (const [relatorioId, f] of filas) {
      if (f.timer) {
        cancelar(f.timer);
        f.timer = null;
      }
      f.tentativa = 0;
      promessas.push(disparar(relatorioId));
    }
    return Promise.all(promessas);
  }

  return {
    /**
     * Enfileira uma alteração e já tenta enviar.
     * @param {number} relatorioId
     * @param {{ metodo: string, caminho: string, corpo?: object, tecnicoId: number, idLocal?: string, meta?: object }} alteracao
     *   idLocal: só em POST de criação (vai também no corpo, como id_local)
     *   meta: campos só para a tela (ex.: nome de quem alterou); não vão à API
     */
    adicionar(relatorioId, { metodo, caminho, corpo, tecnicoId, idLocal, meta }) {
      const f = fila(relatorioId);
      const ultima = f.ops[f.ops.length - 1];
      // Vários PATCH seguidos no mesmo campo (digitação) viram um só.
      if (metodo === "PATCH" && ultima && ultima !== f.emVoo && ultima.metodo === "PATCH" && ultima.caminho === caminho) {
        ultima.corpo = { ...ultima.corpo, ...corpo };
        ultima.tecnicoId = tecnicoId;
        if (meta) ultima.meta = { ...ultima.meta, ...meta };
      } else {
        const op = { id: gerarId(), metodo, caminho, tecnicoId, criadaEm: new Date().toISOString() };
        if (corpo !== undefined) op.corpo = idLocal ? { ...corpo, id_local: idLocal } : corpo;
        if (idLocal) op.idLocal = idLocal;
        if (meta) op.meta = meta;
        f.ops.push(op);
      }
      gravar(relatorioId);
      emitir({ tipo: "mudou", relatorioId });
      return disparar(relatorioId);
    },

    /** Quantas alterações do relatório ainda não foram confirmadas. */
    pendentes(relatorioId) {
      return filas.get(relatorioId)?.ops.length ?? 0;
    },

    /** "salvo" | "salvando" | "tentando" (sem conexão) | "pausado" */
    estado(relatorioId) {
      const f = filas.get(relatorioId);
      if (!f || !f.ops.length) return "salvo";
      if (pausa) return "pausado";
      if (f.timer) return "tentando";
      return "salvando";
    },

    /**
     * As alterações ainda não confirmadas do relatório, na ordem (cópias).
     * A tela as reaplica sobre o que vem do servidor (aplicarAlteracao).
     */
    ops(relatorioId) {
      return structuredClone(filas.get(relatorioId)?.ops ?? []);
    },

    /** O id do servidor de um registro criado com id_local, se já confirmado. */
    idServidor(relatorioId, idLocal) {
      return filas.get(relatorioId)?.ids[idLocal];
    },

    /** Tenta tudo de novo agora (voltou a conexão, o app voltou ao foco, o app abriu). */
    acordar,

    /**
     * Sai da pausa. Com tecnicoId (depois de "Quem é você?" por técnico
     * inválido), as alterações pendentes do técnico recusado passam a ir em
     * nome do novo; as dos outros técnicos continuam com a autoria certa.
     */
    retomar({ tecnicoId } = {}) {
      if (pausa === "tecnico_invalido" && tecnicoId) {
        for (const [relatorioId, f] of filas) {
          for (const op of f.ops) if (op.tecnicoId === tecnicoInvalido) op.tecnicoId = tecnicoId;
          gravar(relatorioId);
        }
      }
      pausa = null;
      tecnicoInvalido = null;
      return acordar();
    },

    /** Espera as filas pararem (testes e tela de envio). */
    processar() {
      return Promise.all([...filas.keys()].map(disparar));
    },

    get pausa() {
      return pausa;
    },

    /** fn({ tipo: "mudou"|"confirmado"|"descartado"|"nao_editavel"|"pausa", ... }) */
    assinar(fn) {
      ouvintes.add(fn);
      return () => ouvintes.delete(fn);
    },
  };
}
