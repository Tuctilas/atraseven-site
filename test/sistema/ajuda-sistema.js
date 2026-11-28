/**
 * ajuda-sistema.js | Falsos para testar a lógica do front sem navegador:
 * localStorage em memória, relógio manual e agendador manual.
 */

export function armazenamentoFalso(inicial = {}) {
  const dados = new Map(Object.entries(inicial));
  return {
    get length() {
      return dados.size;
    },
    key: (i) => [...dados.keys()][i] ?? null,
    getItem: (k) => (dados.has(k) ? dados.get(k) : null),
    setItem: (k, v) => dados.set(k, String(v)),
    removeItem: (k) => dados.delete(k),
    dados,
  };
}

/** Agendador que só roda quando o teste manda (avancar). */
export function agendadorFalso() {
  let proximo = 1;
  const pendentes = new Map();
  return {
    agendar: (fn, ms) => {
      const id = proximo++;
      pendentes.set(id, { fn, ms });
      return id;
    },
    cancelar: (id) => pendentes.delete(id),
    /** Esperas agendadas, em ms, na ordem. */
    get esperas() {
      return [...pendentes.values()].map((p) => p.ms);
    },
    /** Roda tudo o que está agendado. */
    rodar() {
      const agora = [...pendentes.entries()];
      pendentes.clear();
      for (const [, p] of agora) p.fn();
    },
  };
}
