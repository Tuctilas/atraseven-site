/**
 * api.js | Conversa com a API (/api). Toda resposta de erro vira ErroApi,
 * com status, código e extras do contrato (docs/sistema-api.md). Falta de
 * rede vira ErroApi com status 0 e código "rede".
 */

export class ErroApi extends Error {
  /**
   * @param {number} status  status HTTP (0 = sem conexão)
   * @param {object} dados   corpo de erro da API: { erro, codigo, campos, faltando, status_atual }
   */
  constructor(status, dados = {}) {
    super(dados.erro || (status === 0 ? "Sem conexão com o servidor." : "Algo deu errado. Tente de novo."));
    this.status = status;
    this.codigo = dados.codigo ?? (status === 0 ? "rede" : null);
    this.campos = dados.campos ?? null;
    this.faltando = dados.faltando ?? null;
    this.statusAtual = dados.status_atual ?? null;
  }

  /** Vale tentar de novo mais tarde (rede, servidor fora, limite de tentativas). */
  get temporario() {
    return this.status === 0 || this.status >= 500 || this.status === 429;
  }
}

/**
 * @param {object} deps
 * @param {typeof fetch} deps.fetch
 * @param {() => number|null} [deps.tecnicoId]  técnico atual, para o X-Tecnico
 * @param {(erro: ErroApi) => void} [deps.aoPerderSessao]  chamado em 401 sem_sessao
 * @param {number} [deps.tempoLimiteMs]  sem resposta nesse tempo, cancela (rede do galpão pode pendurar)
 */
export function criarApi({ fetch, tecnicoId = () => null, aoPerderSessao = () => {}, tempoLimiteMs = 30000 }) {
  /**
   * @param {string} metodo
   * @param {string} caminho  ex.: "/api/relatorios/12"
   * @param {{ corpo?: object, form?: FormData, tecnico?: number, tempoLimiteMs?: number }} [opcoes]
   *   tecnico: força o X-Tecnico (a fila manda o técnico que fez a alteração)
   *   tempoLimiteMs: vence o padrão (upload de foto usa mais tempo)
   * @returns {Promise<{ status: number, dados: any }>}
   */
  async function chamar(metodo, caminho, { corpo, form, tecnico, tempoLimiteMs: limiteDaChamada } = {}) {
    const cabecalhos = {};
    let body;
    if (form) {
      body = form;
    } else if (corpo !== undefined) {
      cabecalhos["Content-Type"] = "application/json";
      body = JSON.stringify(corpo);
    }
    if (metodo !== "GET") {
      const t = tecnico ?? tecnicoId();
      if (t) cabecalhos["X-Tecnico"] = String(t);
    }

    // Sem resposta no tempo limite, cancela: a fila trata como falta de rede
    // e tenta de novo, em vez de ficar parada esperando para sempre.
    const controle = new AbortController();
    const limite = setTimeout(() => controle.abort(), limiteDaChamada ?? (form ? 4 * tempoLimiteMs : tempoLimiteMs));
    let resposta;
    let dados;
    try {
      resposta = await fetch(caminho, { method: metodo, headers: cabecalhos, body, credentials: "same-origin", signal: controle.signal });
      const tipo = resposta.headers.get("Content-Type") || "";
      dados = tipo.includes("application/json") ? await resposta.json().catch(() => ({})) : {};
    } catch {
      throw new ErroApi(0, controle.signal.aborted ? { erro: "O servidor demorou a responder. Tente de novo." } : {});
    } finally {
      clearTimeout(limite);
    }
    if (!resposta.ok) {
      const erro = new ErroApi(resposta.status, dados);
      if (erro.codigo === "sem_sessao") aoPerderSessao(erro);
      throw erro;
    }
    return { status: resposta.status, dados };
  }

  const so = (metodo) => async (caminho, corpo, opcoes = {}) => (await chamar(metodo, caminho, { corpo, ...opcoes })).dados;

  return {
    chamar,
    get: async (caminho) => (await chamar("GET", caminho)).dados,
    post: so("POST"),
    patch: so("PATCH"),
    put: so("PUT"),
    del: async (caminho, opcoes = {}) => (await chamar("DELETE", caminho, opcoes)).dados,
  };
}

/** Monta "?a=1&b=2" ignorando valores vazios. */
export function query(params) {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== null && v !== "") p.set(k, String(v));
  const s = p.toString();
  return s ? `?${s}` : "";
}
