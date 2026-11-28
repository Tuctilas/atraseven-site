/**
 * componentes.js | Peças de tela reaproveitadas: cabeçalho, carregamento,
 * erro com "Tentar de novo", avisos (toasts), indicador de salvamento,
 * escolha em botões, e os hooks de rota e de carga de dados.
 */
import { html, useState, useEffect, useCallback, useRef } from "./preact.js";
import { lerRota } from "./rotas.js";
import { eventos, fila, filaFotos } from "./servicos.js";

/** Rota atual; muda quando o hash muda. ler: o leitor de rotas (tablet ou escritório). */
export function useRota(ler = lerRota) {
  const [rota, setRota] = useState(() => ler(location.hash));
  useEffect(() => {
    const mudar = () => setRota(ler(location.hash));
    addEventListener("hashchange", mudar);
    return () => removeEventListener("hashchange", mudar);
  }, []);
  return rota;
}

export const irPara = (hash) => {
  location.hash = hash;
};

/** Vai para o endereço; se já está nele (ex.: "Filtrar" sem mudar nada), só recarrega. */
export const irOuRecarregar = (hash, recarregar) => (location.hash === hash ? recarregar() : irPara(hash));

/** Mensagem de erro da API para mostrar no formulário (com o motivo de cada campo, se houver). */
export const textoErro = (e) => (e.campos ? Object.entries(e.campos).map(([c, m]) => `${c}: ${m}`).join("; ") : e.message);

/**
 * Carrega dados de uma função assíncrona. Devolve { dados, erro, carregando, recarregar }.
 * deps: quando mudam, carrega de novo.
 */
export function useCarga(carregar, deps) {
  const [estado, setEstado] = useState({ dados: null, erro: null, carregando: true });
  // Só a carga mais recente vale: uma resposta atrasada (página ou filtro
  // anterior) não sobrescreve a atual.
  const ultima = useRef(0);
  const recarregar = useCallback(async () => {
    const n = ++ultima.current;
    setEstado((e) => ({ ...e, erro: null, carregando: true }));
    try {
      const dados = await carregar();
      if (n === ultima.current) setEstado({ dados, erro: null, carregando: false });
    } catch (erro) {
      if (n === ultima.current) setEstado((e) => ({ ...e, erro, carregando: false }));
    }
  }, deps);
  useEffect(() => {
    recarregar();
  }, [recarregar]);
  return { ...estado, recarregar };
}

/** voltar: um hash ("#/") ou uma função (ex.: () => history.back()). */
export function Cabecalho({ titulo, voltar, children }) {
  return html`<header class="cabecalho">
    ${typeof voltar === "string" && html`<a class="cabecalho-voltar" href=${voltar} aria-label="Voltar">‹</a>`}
    ${typeof voltar === "function" && html`<button class="cabecalho-voltar" onClick=${voltar} aria-label="Voltar">‹</button>`}
    <h1 class="cabecalho-titulo">${titulo}</h1>
    <div class="cabecalho-direita">${children}</div>
  </header>`;
}

export const Carregando = () => html`<p class="carregando">Carregando…</p>`;

export function ErroCarga({ erro, tentarDeNovo }) {
  return html`<div class="erro-carga" role="alert">
    <p>${erro.message}</p>
    ${tentarDeNovo && html`<button class="botao" onClick=${tentarDeNovo}>Tentar de novo</button>`}
  </div>`;
}

/** Botões lado a lado para escolher um valor (etapa da foto, situação da peça...). */
export function Escolhas({ opcoes, valor, aoEscolher, desabilitado = false, rotulo }) {
  return html`<div class="escolhas" role="group" aria-label=${rotulo}>
    ${Object.entries(opcoes).map(
      ([chave, texto]) => html`<button
        type="button"
        class=${`escolha ${valor === chave ? "escolhida" : ""}`}
        aria-pressed=${valor === chave}
        disabled=${desabilitado}
        onClick=${() => aoEscolher(chave)}
      >${texto}</button>`
    )}
  </div>`;
}

/** Toasts no rodapé, alimentados por avisar() de servicos.js. */
export function Avisos() {
  const [lista, setLista] = useState([]);
  useEffect(() => {
    let n = 0;
    const ouvir = (e) => {
      const id = ++n;
      setLista((l) => [...l, { id, ...e.detail }]);
      setTimeout(() => setLista((l) => l.filter((a) => a.id !== id)), 6000);
    };
    eventos.addEventListener("aviso", ouvir);
    return () => eventos.removeEventListener("aviso", ouvir);
  }, []);
  return html`<div class="avisos" aria-live="polite">
    ${lista.map((a) => html`<p key=${a.id} class=${`aviso aviso-${a.tipo}`}>${a.texto}</p>`)}
  </div>`;
}

const TEXTO_SALVAMENTO = {
  salvo: "Salvo ✓",
  salvando: "Salvando…",
  tentando: "Sem conexão, tentando de novo…",
  pausado: "Salvamento pausado",
};

/** "Salvo ✓" / "Salvando…" / "Sem conexão, tentando de novo…" de um relatório (alterações + fotos). */
export function IndicadorSalvamento({ relatorioId }) {
  const [estado, setEstado] = useState(() => fila.estado(relatorioId));
  const [fotosPendentes, setFotosPendentes] = useState(0);
  useEffect(() => {
    const atualizar = async () => {
      setEstado(fila.estado(relatorioId));
      setFotosPendentes((await filaFotos.listar(relatorioId)).length);
    };
    atualizar();
    const sair1 = fila.assinar((e) => (e.relatorioId === undefined || e.relatorioId === relatorioId) && atualizar());
    const sair2 = filaFotos.assinar((e) => e.relatorioId === relatorioId && atualizar());
    return () => {
      sair1();
      sair2();
    };
  }, [relatorioId]);
  const texto = estado === "salvo" && fotosPendentes ? `Enviando ${fotosPendentes} foto(s)…` : TEXTO_SALVAMENTO[estado];
  return html`<span class=${`salvamento salvamento-${estado}`} role="status">${texto}</span>`;
}

/**
 * Campo de texto que salva sozinho ao perder o foco, se o valor mudou.
 * Vazio vira null. Se o valor vier de novo de fora (relatório recarregado),
 * o campo mostra o valor novo.
 *   rotulo: texto visível acima do campo (sem ele, use nome para leitores de tela)
 */
export function CampoAoSair({ rotulo, nome, valor, aoSalvar, longo = false, linhas = 4, max = 200, obrigatorio = false, desabilitado = false, dica }) {
  const [texto, setTexto] = useState(valor ?? "");
  const [erro, setErro] = useState(null);
  useEffect(() => setTexto(valor ?? ""), [valor]);

  function sair() {
    const limpo = texto.trim();
    if (limpo === (valor ?? "").trim()) return;
    if (obrigatorio && !limpo) return setErro("Obrigatório.");
    setErro(null);
    aoSalvar(limpo || null);
  }

  const Tag = longo ? "textarea" : "input";
  const campo = html`<${Tag} class="entrada" rows=${longo ? linhas : undefined} maxlength=${max} placeholder=${dica}
    aria-label=${rotulo ? undefined : nome} value=${texto} disabled=${desabilitado}
    onInput=${(e) => setTexto(e.currentTarget.value)} onBlur=${sair} />`;
  return html`<label class="campo">
    ${rotulo && html`<span class="campo-rotulo">${rotulo}</span>`}
    ${campo}
    ${erro && html`<span class="erro">${erro}</span>`}
  </label>`;
}
