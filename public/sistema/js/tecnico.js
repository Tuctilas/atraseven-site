/**
 * tecnico.js | Quem está usando o tablet agora. É identificação, não login:
 * o técnico toca no nome e fica escolhido até 10 minutos sem toque.
 * Guardado no localStorage para sobreviver a um recarregamento da página.
 */

export const LIMITE_INATIVO_MS = 10 * 60 * 1000;
const CHAVE = "atra_tecnico";
// Gravar a cada toque seria escrita demais; 15 s de folga não mudam nada.
const INTERVALO_GRAVACAO_MS = 15 * 1000;

/**
 * @param {{ armazenamento: Storage, agora?: () => number }} deps
 */
export function criarTecnicoAtual({ armazenamento, agora = () => Date.now() }) {
  const ouvintes = new Set();
  let atual = ler();
  let ultimaGravacao = 0;

  function ler() {
    try {
      const t = JSON.parse(armazenamento.getItem(CHAVE));
      return t && Number.isInteger(t.id) && typeof t.nome === "string" && Number.isFinite(t.ultimoToque) ? t : null;
    } catch {
      return null;
    }
  }

  function gravar() {
    if (atual) armazenamento.setItem(CHAVE, JSON.stringify(atual));
    else armazenamento.removeItem(CHAVE);
  }

  function avisar() {
    for (const fn of ouvintes) fn(obter());
  }

  /** O técnico escolhido, ou null se ninguém escolheu ou passou do limite. */
  function obter() {
    if (atual && agora() - atual.ultimoToque >= LIMITE_INATIVO_MS) {
      atual = null;
      gravar();
    }
    return atual ? { id: atual.id, nome: atual.nome } : null;
  }

  return {
    obter,
    definir({ id, nome }) {
      atual = { id, nome, ultimoToque: agora() };
      gravar();
      avisar();
    },
    limpar() {
      atual = null;
      gravar();
      avisar();
    },
    /** Chamado a cada toque/tecla: adia o fim dos 10 minutos. */
    tocar() {
      if (!obter()) return;
      const t = agora();
      atual.ultimoToque = t;
      if (t - ultimaGravacao >= INTERVALO_GRAVACAO_MS) {
        ultimaGravacao = t;
        gravar();
      }
    },
    /** Confere se os 10 minutos passaram; se sim, avisa (a tela volta para "Quem é você?"). */
    conferir() {
      const antes = atual;
      if (antes && !obter()) avisar();
    },
    assinar(fn) {
      ouvintes.add(fn);
      return () => ouvintes.delete(fn);
    },
  };
}
