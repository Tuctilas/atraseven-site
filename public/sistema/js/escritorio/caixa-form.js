/**
 * escritorio/caixa-form.js | Formulário de entrada ou saída do caixa e a
 * busca de cliente no cadastro (só leitura: o caixa guarda o id do cliente).
 */
import { html, useState, useEffect, useRef } from "../preact.js";
import { api } from "../servicos.js";
import { query } from "../api.js";
import { hojeBrasilia } from "../formato.js";
import { lerReais, textoDoCampo, ROTULO_TIPO, ROTULO_FORMA } from "./caixa-regras.js";

const ROTULO_CAMPO = {
  tipo: "Tipo", descricao: "Descrição", valor: "Valor", categoria_id: "Categoria", cliente_id: "Cliente",
  forma: "Forma de pagamento", vencimento: "Vencimento", observacao: "Observação", pago: "Já pago",
};

const textoDoCliente = (c) => `${c.nome}${c.cnpj ? ` · ${c.cnpj}` : ""}`;

/**
 * Busca no cadastro de clientes (nome ou CNPJ, a partir de 2 letras). Com
 * um cliente escolhido, mostra ele e um ✕ para tirar. Enter na busca não
 * envia o formulário em volta: escolhe o primeiro achado, se houver.
 */
export function BuscaCliente({ id, rotulo = "Cliente (opcional)", cliente, aoEscolher }) {
  const [texto, setTexto] = useState("");
  const [achados, setAchados] = useState([]);
  const ultima = useRef(0);

  useEffect(() => {
    const t = texto.trim();
    if (t.length < 2) {
      setAchados([]);
      return undefined;
    }
    const n = ++ultima.current;
    const espera = setTimeout(() => {
      api.get(`/api/clientes${query({ q: t })}`).then(
        (d) => n === ultima.current && setAchados(d.clientes.slice(0, 8)), // resposta atrasada não sobrescreve
        () => {}
      );
    }, 300);
    return () => clearTimeout(espera);
  }, [texto]);

  function escolher(c) {
    aoEscolher({ id: c.id, nome: c.nome, cnpj: c.cnpj });
    setTexto("");
    setAchados([]);
  }
  function teclou(e) {
    if (e.key !== "Enter") return;
    e.preventDefault();
    if (achados.length > 0) escolher(achados[0]);
  }

  if (cliente) {
    return html`<div class="campo"><span class="campo-rotulo">${rotulo}</span>
      <p class="e-chip">${textoDoCliente(cliente)} <button type="button" class="botao-link" aria-label="Tirar o cliente" onClick=${() => aoEscolher(null)}>✕</button></p>
    </div>`;
  }
  return html`<div class="campo cx-busca">
    <label class="campo-rotulo" for=${id}>${rotulo}</label>
    <input id=${id} class="entrada" type="search" placeholder="Nome ou CNPJ" autocomplete="off" value=${texto}
      onInput=${(e) => setTexto(e.currentTarget.value)} onKeyDown=${teclou} />
    ${achados.length > 0 &&
    html`<ul class="cx-achados">${achados.map(
      (c) => html`<li key=${c.id}><button type="button" class="botao-link" onClick=${() => escolher(c)}>${textoDoCliente(c)}</button></li>`
    )}</ul>`}
  </div>`;
}

/**
 * Entrada ou saída nova (inicial = { tipo }) ou edição de um lançamento.
 * Já pago: valor e tipo ficam travados (estorne antes). "Já pago" só
 * aparece ao criar e só liga com o caixa de hoje aberto (podePagar).
 * aoSalvar(corpo) devolve uma promessa; se falhar, o motivo aparece aqui.
 */
export function FormLancamento({ inicial, categorias, podePagar, aoSalvar, aoCancelar }) {
  const novo = !inicial.id;
  const pago = inicial.situacao === "pago";
  const [v, setV] = useState({
    tipo: inicial.tipo,
    descricao: inicial.descricao ?? "",
    valor: textoDoCampo(inicial.valor),
    categoria_id: inicial.categoria_id ? String(inicial.categoria_id) : "",
    cliente: inicial.cliente_id ? { id: inicial.cliente_id, nome: inicial.cliente_nome, cnpj: inicial.cliente_cnpj } : null,
    forma: inicial.forma ?? "",
    vencimento: inicial.vencimento ?? hojeBrasilia(),
    observacao: inicial.observacao ?? "",
    pago: false,
  });
  const [erro, setErro] = useState(null);
  const [enviando, setEnviando] = useState(false);
  const mudar = (campo) => (e) => setV({ ...v, [campo]: e.currentTarget.type === "checkbox" ? e.currentTarget.checked : e.currentTarget.value });
  const opcoes = categorias.filter((c) => c.tipo === v.tipo && (c.ativo || c.id === inicial.categoria_id));

  async function enviar(e) {
    e.preventDefault();
    setErro(null);
    const valor = lerReais(v.valor);
    if (!valor.ok) return setErro("Valor: use o formato 1.234,56 (maior que zero).");
    if (!valor.centavos) return setErro("Valor: informe um valor maior que zero.");
    if (!v.categoria_id) return setErro("Categoria: escolha uma.");
    const corpo = {
      descricao: v.descricao,
      categoria_id: Number(v.categoria_id),
      cliente_id: v.cliente?.id ?? null,
      forma: v.forma || null,
      vencimento: v.vencimento,
      observacao: v.observacao,
    };
    if (!pago) Object.assign(corpo, { tipo: v.tipo, valor: valor.centavos });
    if (novo) corpo.pago = v.pago;
    setEnviando(true);
    try {
      await aoSalvar(corpo);
    } catch (er) {
      setErro(er.campos ? Object.entries(er.campos).map(([c, m]) => `${ROTULO_CAMPO[c] ?? c}: ${m}`).join("; ") : er.message);
    }
    setEnviando(false);
  }

  return html`<form class="e-form" onSubmit=${enviar}>
    <h2 class="e-subtitulo">${novo ? `Nova ${ROTULO_TIPO[v.tipo].toLowerCase()}` : "Editar lançamento"}</h2>
    ${!novo &&
    html`<label class="campo"><span class="campo-rotulo">Tipo</span>
      <select class="entrada" value=${v.tipo} disabled=${pago} onChange=${(e) => setV({ ...v, tipo: e.currentTarget.value, categoria_id: "" })}>
        <option value="entrada">Entrada</option><option value="saida">Saída</option>
      </select></label>`}
    <label class="campo"><span class="campo-rotulo">Descrição *</span>
      <input class="entrada" required maxlength="120" value=${v.descricao} onInput=${mudar("descricao")} /></label>
    <label class="campo"><span class="campo-rotulo">Valor (R$) *</span>
      <input class="entrada" inputmode="decimal" autocomplete="off" required disabled=${pago} placeholder="1.234,56" value=${v.valor} onInput=${mudar("valor")} /></label>
    ${pago && html`<p class="dica">Já pago: para mudar o valor ou o tipo, estorne antes.</p>`}
    <label class="campo"><span class="campo-rotulo">Categoria *</span>
      <select class="entrada" required value=${v.categoria_id} onChange=${mudar("categoria_id")}>
        <option value="">Escolha…</option>
        ${opcoes.map((c) => html`<option key=${c.id} value=${String(c.id)}>${c.nome}${c.ativo ? "" : " (desativada)"}</option>`)}
      </select></label>
    <${BuscaCliente} id="cx-form-cliente" cliente=${v.cliente} aoEscolher=${(cliente) => setV({ ...v, cliente })} />
    <label class="campo"><span class="campo-rotulo">Forma de pagamento</span>
      <select class="entrada" value=${v.forma} onChange=${mudar("forma")}>
        <option value="">—</option>
        ${Object.entries(ROTULO_FORMA).map(([valor, rotulo]) => html`<option value=${valor}>${rotulo}</option>`)}
      </select></label>
    <label class="campo"><span class="campo-rotulo">Vencimento *</span>
      <input class="entrada" type="date" required value=${v.vencimento} onInput=${mudar("vencimento")} /></label>
    ${novo &&
    html`<label class="e-permissao"><input type="checkbox" checked=${v.pago} disabled=${!podePagar} onChange=${mudar("pago")} /> Já pago (entra no caixa de hoje)</label>
      ${!podePagar && html`<p class="dica">Para lançar já pago, abra o caixa de hoje.</p>`}`}
    <label class="campo"><span class="campo-rotulo">Observação</span>
      <textarea class="entrada" rows="2" maxlength="500" value=${v.observacao} onInput=${mudar("observacao")}></textarea></label>
    ${erro && html`<p class="erro" role="alert">${erro}</p>`}
    <div class="acoes">
      <button type="button" class="botao" onClick=${aoCancelar}>Cancelar</button>
      <button class="botao botao-principal" disabled=${enviando}>${enviando ? "Salvando…" : "Salvar"}</button>
    </div>
  </form>`;
}
