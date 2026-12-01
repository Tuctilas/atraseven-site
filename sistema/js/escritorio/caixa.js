/**
 * escritorio/caixa.js | Caixa da empresa (só o admin): a faixa do dia
 * (abrir, fechar ou reabrir, com o dinheiro contado e a diferença), os
 * lançamentos com filtros e totais, e as abas Dias e Categorias. O servidor
 * barra (403) quem não é admin; o menu só esconde.
 */
import { html, useState } from "../preact.js";
import { api, avisar } from "../servicos.js";
import { query } from "../api.js";
import { hojeBrasilia, dataHora } from "../formato.js";
import { useCarga, Carregando, ErroCarga } from "../componentes.js";
import { Pagina } from "./ui.js";
import { FormLancamento, BuscaCliente } from "./caixa-form.js";
import { AbaDias, AbaCategorias, Paginas } from "./caixa-abas.js";
import {
  reais, lerReais, dataBr, faixaDoDia, textoDiferenca, acoesDoLancamento, ajusteDaDiferenca, periodoDoMes,
  ROTULO_SITUACAO, ROTULO_FORMA,
} from "./caixa-regras.js";

const ABAS = [["lancamentos", "Lançamentos"], ["dias", "Dias"], ["categorias", "Categorias"]];

export function TelaCaixa() {
  const [aba, setAba] = useState("lancamentos");
  // versao: muda quando o dia abre, fecha ou reabre (ou entra um ajuste), para a lista recarregar (o "travado" muda).
  const [versao, setVersao] = useState(0);
  const dia = useCarga(() => api.get("/api/caixa/dia"), []);
  const categorias = useCarga(() => api.get("/api/caixa/categorias"), []);
  const diaMudou = () => {
    dia.recarregar();
    setVersao((n) => n + 1);
  };
  const podePagar = dia.dados ? faixaDoDia(dia.dados).estado === "aberto" : false;

  return html`<${Pagina} titulo="Caixa">
    ${dia.erro && html`<${ErroCarga} erro=${dia.erro} tentarDeNovo=${dia.recarregar} />`}
    ${dia.carregando && !dia.dados && html`<${Carregando} />`}
    ${dia.dados && html`<${FaixaDoDia} estado=${dia.dados} categorias=${categorias.dados ?? []} aoMudar=${diaMudou} />`}
    <div class="e-abas" role="tablist" aria-label="Partes do caixa">
      ${ABAS.map(
        ([chave, rotulo]) => html`<button type="button" role="tab" key=${chave} aria-selected=${aba === chave}
          class=${`e-aba ${aba === chave ? "e-aba-atual" : ""}`} onClick=${() => setAba(chave)}>${rotulo}</button>`
      )}
    </div>
    ${aba === "lancamentos" && html`<${Lancamentos} categorias=${categorias.dados ?? []} podePagar=${podePagar} versao=${versao} aoMudarSaldo=${dia.recarregar} />`}
    ${aba === "dias" && html`<${AbaDias} aoMudar=${diaMudou} />`}
    ${aba === "categorias" && html`<${AbaCategorias} categorias=${categorias} />`}
  <//>`;
}

function FaixaDoDia({ estado, categorias, aoMudar }) {
  const faixa = faixaDoDia(estado);
  const [contando, setContando] = useState(false);
  const [texto, setTexto] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [resultado, setResultado] = useState(null); // { titulo, diferenca, ajuste }

  async function confirmar(e) {
    e.preventDefault();
    const lido = lerReais(texto);
    if (!lido.ok || lido.centavos === null) return avisar("Informe o valor contado, como 1.234,56.", "erro");
    const abrindo = faixa.acao === "abrir";
    setEnviando(true);
    try {
      const d = await api.post(`/api/caixa/dia/${abrindo ? "abrir" : "fechar"}`, { contado: lido.centavos });
      const diferenca = abrindo ? d.abertura_diferenca : d.fechamento_diferenca;
      setResultado({ titulo: abrindo ? "Caixa aberto." : `Caixa de ${dataBr(d.data)} fechado.`, diferenca, ajuste: abrindo ? ajusteDaDiferenca(diferenca) : null });
      setContando(false);
      setTexto("");
      aoMudar();
    } catch (er) {
      avisar(er.message, "erro");
    }
    setEnviando(false);
  }

  async function reabrir() {
    if (!confirm("Reabrir o caixa de hoje? Fica registrado.")) return;
    try {
      await api.post(`/api/caixa/dias/${estado.dia.id}/reabrir`);
      avisar("Dia reaberto.", "ok");
      setResultado(null);
      aoMudar();
    } catch (er) {
      avisar(er.message, "erro");
    }
  }

  async function lancarAjuste() {
    if (enviando) return;
    const { tipo, valor } = resultado.ajuste;
    const categoria = categorias.find((c) => c.tipo === tipo && c.nome === "Ajuste de caixa" && c.ativo);
    if (!categoria) return avisar('Crie ou ative a categoria "Ajuste de caixa" para lançar o ajuste.', "erro");
    // Trava o botão enquanto envia: um duplo clique lançaria o ajuste (dinheiro) duas vezes.
    setEnviando(true);
    try {
      await api.post("/api/caixa/lancamentos", { tipo, descricao: "Ajuste na abertura do caixa", valor, categoria_id: categoria.id, forma: "dinheiro", pago: true });
      avisar("Ajuste lançado.", "ok");
      setResultado(null);
      aoMudar();
    } catch (er) {
      avisar(er.message, "erro");
    }
    setEnviando(false);
  }

  const abrindo = faixa.acao === "abrir";
  return html`<div class=${`e-cartao cx-faixa cx-faixa-${faixa.estado}`}>
    <div class="cx-faixa-linha">
      <p class="cx-faixa-texto"><b>${faixa.texto}</b>${faixa.estado === "aberto" && ` desde ${dataHora(estado.dia.aberto_em).slice(11)}`} · Saldo do caixa: <b>${reais(estado.saldo)}</b></p>
      ${!contando && faixa.acao !== "reabrir" && html`<button class="botao botao-principal" onClick=${() => setContando(true)}>${abrindo ? "Abrir o dia" : "Fechar o dia"}</button>`}
      ${faixa.acao === "reabrir" && html`<button class="botao" onClick=${reabrir}>Reabrir o dia</button>`}
    </div>
    ${contando &&
    html`<form class="cx-contagem" onSubmit=${confirmar}>
      <label class="campo"><span class="campo-rotulo">Valor contado no caixa (R$)</span>
        <input class="entrada" inputmode="decimal" autocomplete="off" placeholder="1.234,56" value=${texto} onInput=${(e) => setTexto(e.currentTarget.value)} /></label>
      <div class="acoes">
        <button type="button" class="botao" onClick=${() => setContando(false)}>Cancelar</button>
        <button class="botao botao-principal" disabled=${enviando}>${abrindo ? "Abrir" : "Fechar"}</button>
      </div>
    </form>`}
    ${resultado &&
    html`<p class="cx-resultado" role="status">${resultado.titulo} ${textoDiferenca(resultado.diferenca)}.
      ${resultado.ajuste && html` <button class="botao botao-pequeno" disabled=${enviando} onClick=${lancarAjuste}>Lançar ajuste de ${reais(resultado.ajuste.valor)}</button>`}</p>`}
  </div>`;
}

function Lancamentos({ categorias, podePagar, versao, aoMudarSaldo }) {
  const inicial = { ...periodoDoMes(hojeBrasilia().slice(0, 7)), tipo: "", situacao: "", categoria: "", cliente: null };
  const [form, setForm] = useState(inicial);
  const [filtros, setFiltros] = useState(inicial);
  const [pagina, setPagina] = useState(1);
  const [editando, setEditando] = useState(null); // null | { tipo } (novo) | lançamento
  const [ocupado, setOcupado] = useState(false); // baixa, estorno ou exclusão em andamento: os botões da lista ficam travados
  const busca = { de: filtros.de, ate: filtros.ate, tipo: filtros.tipo, situacao: filtros.situacao, categoria: filtros.categoria, cliente: filtros.cliente?.id, pagina };
  const lista = useCarga(() => api.get(`/api/caixa/lancamentos${query(busca)}`), [JSON.stringify(busca), versao]);

  const atualizar = () => {
    lista.recarregar();
    aoMudarSaldo();
  };
  async function fazer(acao, aviso) {
    if (ocupado) return;
    setOcupado(true);
    try {
      await acao();
      avisar(aviso, "ok");
    } catch (e) {
      avisar(e.message, "erro");
    }
    setOcupado(false);
    atualizar();
  }
  async function salvar(corpo) {
    if (editando.id) await api.patch(`/api/caixa/lancamentos/${editando.id}`, corpo);
    else await api.post("/api/caixa/lancamentos", corpo);
    avisar("Lançamento salvo.", "ok");
    setEditando(null);
    atualizar();
  }

  const mudar = (campo) => (e) => setForm({ ...form, [campo]: e.currentTarget.value });
  function filtrar(e) {
    e.preventDefault();
    setFiltros(form);
    setPagina(1);
  }
  function limpar() {
    setForm(inicial);
    setFiltros(inicial);
    setPagina(1);
  }

  const { dados } = lista;
  return html`<div>
    ${editando === null &&
    html`<div class="acoes cx-novos">
      <button class="botao botao-principal" onClick=${() => setEditando({ tipo: "entrada" })}>+ Entrada</button>
      <button class="botao" onClick=${() => setEditando({ tipo: "saida" })}>+ Saída</button>
    </div>`}
    ${editando !== null &&
    html`<div class="e-cartao"><${FormLancamento} key=${editando.id ?? `novo-${editando.tipo}`} inicial=${editando} categorias=${categorias}
      podePagar=${podePagar} aoSalvar=${salvar} aoCancelar=${() => setEditando(null)} /></div>`}
    <form class="e-filtros" onSubmit=${filtrar}>
      <label class="campo"><span class="campo-rotulo">De</span><input class="entrada" type="date" value=${form.de} onInput=${mudar("de")} /></label>
      <label class="campo"><span class="campo-rotulo">Até</span><input class="entrada" type="date" value=${form.ate} onInput=${mudar("ate")} /></label>
      <label class="campo"><span class="campo-rotulo">Tipo</span>
        <select class="entrada" value=${form.tipo} onChange=${mudar("tipo")}><option value="">Todos</option><option value="entrada">Entradas</option><option value="saida">Saídas</option></select></label>
      <label class="campo"><span class="campo-rotulo">Situação</span>
        <select class="entrada" value=${form.situacao} onChange=${mudar("situacao")}>
          <option value="">Todas</option>${Object.entries(ROTULO_SITUACAO).map(([v, r]) => html`<option value=${v}>${r}</option>`)}
        </select></label>
      <label class="campo"><span class="campo-rotulo">Categoria</span>
        <select class="entrada" value=${form.categoria} onChange=${mudar("categoria")}>
          <option value="">Todas</option>${categorias.filter((c) => !form.tipo || c.tipo === form.tipo).map((c) => html`<option value=${String(c.id)}>${c.nome} (${c.tipo === "entrada" ? "entrada" : "saída"})</option>`)}
        </select></label>
      <${BuscaCliente} id="cx-filtro-cliente" rotulo="Cliente" cliente=${form.cliente} aoEscolher=${(cliente) => setForm({ ...form, cliente })} />
      <div class="acoes">
        <button class="botao botao-principal">Filtrar</button>
        <button type="button" class="botao" onClick=${limpar}>Limpar</button>
      </div>
    </form>
    ${lista.erro && html`<${ErroCarga} erro=${lista.erro} tentarDeNovo=${lista.recarregar} />`}
    ${lista.carregando && !dados && html`<${Carregando} />`}
    ${dados && dados.lancamentos.length === 0 && html`<p class="vazio">Nenhum lançamento neste período.</p>`}
    ${dados &&
    dados.lancamentos.length > 0 &&
    html`<table class="e-tabela">
      <thead><tr><th>Data</th><th>Descrição</th><th>Categoria</th><th>Situação</th><th class="cx-valor">Valor</th><th></th></tr></thead>
      <tbody>${dados.lancamentos.map((l) => {
        const a = acoesDoLancamento(l);
        return html`<tr key=${l.id}>
          <td data-rotulo="Data">${dataBr(l.pago_em ?? l.vencimento)}${!l.pago_em && html`<span class="cx-nota">vencimento</span>`}</td>
          <td data-rotulo="Descrição">${l.descricao}${l.cliente_nome && html`<span class="cx-nota">${l.cliente_nome}${l.cliente_cnpj ? ` · ${l.cliente_cnpj}` : ""}</span>`}</td>
          <td data-rotulo="Categoria">${l.categoria_nome}${l.forma && html`<span class="cx-nota">${ROTULO_FORMA[l.forma]}</span>`}</td>
          <td data-rotulo="Situação"><span class=${`e-status cx-situacao-${l.situacao_visivel}`}>${ROTULO_SITUACAO[l.situacao_visivel]}</span>${l.travado && html`<span class="cx-nota">dia fechado</span>`}</td>
          <td data-rotulo="Valor" class=${`cx-valor cx-${l.tipo}`}>${l.tipo === "saida" ? "− " : "+ "}${reais(l.valor)}</td>
          <td class="e-acoes-linha">
            ${a.baixa &&
            html`<button class="botao botao-pequeno" disabled=${!podePagar || ocupado} title=${podePagar ? undefined : "Abra o caixa de hoje para dar baixa"}
              onClick=${() => fazer(() => api.post(`/api/caixa/lancamentos/${l.id}/baixa`), "Baixa registrada.")}>Dar baixa</button>`}
            ${a.editar && html`<button class="botao botao-pequeno" onClick=${() => setEditando(l)}>Editar</button>`}
            ${a.estornar &&
            html`<button class="botao botao-pequeno" disabled=${ocupado} onClick=${() =>
              confirm("Estornar? O lançamento volta para a vencer e sai do saldo.") && fazer(() => api.post(`/api/caixa/lancamentos/${l.id}/estorno`), "Lançamento estornado.")}>Estornar</button>`}
            ${a.excluir &&
            html`<button class="botao botao-pequeno" disabled=${ocupado} onClick=${() =>
              confirm(`Excluir "${l.descricao}"?`) && fazer(() => api.del(`/api/caixa/lancamentos/${l.id}`), "Lançamento excluído.")}>Excluir</button>`}
          </td>
        </tr>`;
      })}</tbody>
    </table>
    <p class="cx-totais">
      <span class="cx-entrada">Entradas ${reais(dados.totais.entradas)}</span>
      <span class="cx-saida">Saídas ${reais(dados.totais.saidas)}</span>
      <span>${filtros.situacao ? "Resultado" : "Resultado (pagos e a vencer)"} ${reais(dados.totais.entradas - dados.totais.saidas)}</span>
    </p>
    <${Paginas} pagina=${pagina} total=${dados.total} porPagina=${dados.por_pagina} aoMudar=${setPagina} />`}
  </div>`;
}
