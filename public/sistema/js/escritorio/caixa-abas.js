/**
 * escritorio/caixa-abas.js | Abas Dias (histórico de aberturas e
 * fechamentos, com Reabrir no mais recente) e Categorias (criar, renomear,
 * ativar e desativar) da tela Caixa, e a paginação por botões.
 */
import { html, useState } from "../preact.js";
import { api, avisar } from "../servicos.js";
import { dataHora } from "../formato.js";
import { useCarga, Carregando, ErroCarga } from "../componentes.js";
import { Formulario } from "./ui.js";
import { reais, dataBr, textoDiferenca, ROTULO_TIPO } from "./caixa-regras.js";

/** "Página 2 de 5" com Anterior/Próxima (a página fica no estado da tela, não no endereço). */
export function Paginas({ pagina, total, porPagina, aoMudar }) {
  const paginas = Math.max(1, Math.ceil(total / porPagina));
  if (paginas === 1) return null;
  return html`<nav class="cx-paginas" aria-label="Páginas">
    <button type="button" class="botao botao-pequeno" disabled=${pagina <= 1} onClick=${() => aoMudar(pagina - 1)}>‹ Anterior</button>
    <span>Página ${pagina} de ${paginas} · ${total} no total</span>
    <button type="button" class="botao botao-pequeno" disabled=${pagina >= paginas} onClick=${() => aoMudar(pagina + 1)}>Próxima ›</button>
  </nav>`;
}

export function AbaDias({ aoMudar }) {
  const [pagina, setPagina] = useState(1);
  const { dados, erro, carregando, recarregar } = useCarga(() => api.get(`/api/caixa/dias?pagina=${pagina}`), [pagina]);

  async function reabrir(dia) {
    if (!confirm(`Reabrir o caixa de ${dataBr(dia.data)}? Fica registrado.`)) return;
    try {
      await api.post(`/api/caixa/dias/${dia.id}/reabrir`);
      avisar("Dia reaberto.", "ok");
    } catch (e) {
      avisar(e.message, "erro");
    }
    recarregar();
    aoMudar();
  }

  return html`<div>
    ${erro && html`<${ErroCarga} erro=${erro} tentarDeNovo=${recarregar} />`}
    ${carregando && !dados && html`<${Carregando} />`}
    ${dados && dados.dias.length === 0 && html`<p class="vazio">O caixa ainda não foi aberto nenhuma vez.</p>`}
    ${dados &&
    dados.dias.length > 0 &&
    html`<table class="e-tabela">
      <thead><tr><th>Dia</th><th>Abertura</th><th>Fechamento</th><th>Quem</th><th></th></tr></thead>
      <tbody>${dados.dias.map(
        (d, i) => html`<tr key=${d.id}>
          <td data-rotulo="Dia">${dataBr(d.data)}${d.reaberturas > 0 && html`<span class="cx-nota">Reaberto ${d.reaberturas}×</span>`}</td>
          <td data-rotulo="Abertura">${reais(d.abertura_contado)}<span class="cx-nota">${textoDiferenca(d.abertura_diferenca)}</span></td>
          <td data-rotulo="Fechamento">${d.fechado_em
            ? html`${reais(d.fechamento_contado)}<span class="cx-nota">esperado ${reais(d.fechamento_esperado)} · ${textoDiferenca(d.fechamento_diferenca)}</span>`
            : "Aberto"}</td>
          <td data-rotulo="Quem">${d.aberto_por_nome}${d.fechado_por_nome && d.fechado_por_nome !== d.aberto_por_nome ? ` / ${d.fechado_por_nome}` : ""}
            <span class="cx-nota">${dataHora(d.aberto_em)}${d.fechado_em ? ` → ${dataHora(d.fechado_em)}` : ""}</span></td>
          <td class="e-acoes-linha">${pagina === 1 && i === 0 && d.fechado_em && html`<button class="botao botao-pequeno" onClick=${() => reabrir(d)}>Reabrir</button>`}</td>
        </tr>`
      )}</tbody>
    </table>
    <${Paginas} pagina=${pagina} total=${dados.total} porPagina=${dados.por_pagina} aoMudar=${setPagina} />`}
  </div>`;
}

/** categorias: o resultado de useCarga(GET /api/caixa/categorias), compartilhado com a tela. */
export function AbaCategorias({ categorias }) {
  const [editando, setEditando] = useState(null); // null | "nova" | categoria
  const { dados, erro, carregando, recarregar } = categorias;

  async function salvar(valores) {
    if (editando === "nova") await api.post("/api/caixa/categorias", { nome: valores.nome, tipo: valores.tipo });
    else await api.patch(`/api/caixa/categorias/${editando.id}`, { nome: valores.nome });
    avisar("Categoria salva.", "ok");
    setEditando(null);
    recarregar();
  }

  async function alternar(c) {
    try {
      await api.patch(`/api/caixa/categorias/${c.id}`, { ativo: !c.ativo });
      avisar(c.ativo ? "Categoria desativada." : "Categoria ativada.", "ok");
    } catch (e) {
      avisar(e.message, "erro");
    }
    recarregar();
  }

  const nome = { nome: "nome", rotulo: "Nome", obrigatorio: true, max: 60 };
  const campos = editando === "nova" ? [nome, { nome: "tipo", rotulo: "Tipo", tipo: "select", opcoes: [["entrada", "Entrada"], ["saida", "Saída"]] }] : [nome];

  return html`<div>
    <p class="dica">Desativar esconde a categoria dos lançamentos novos; os antigos continuam com ela.</p>
    ${editando === null && html`<p><button class="botao botao-principal" onClick=${() => setEditando("nova")}>+ Nova categoria</button></p>`}
    ${editando !== null &&
    html`<div class="e-cartao"><${Formulario} key=${editando === "nova" ? "nova" : editando.id} campos=${campos}
      inicial=${editando === "nova" ? { tipo: "entrada" } : editando} aoSalvar=${salvar} aoCancelar=${() => setEditando(null)} /></div>`}
    ${erro && html`<${ErroCarga} erro=${erro} tentarDeNovo=${recarregar} />`}
    ${carregando && !dados && html`<${Carregando} />`}
    ${dados &&
    html`<table class="e-tabela">
      <thead><tr><th>Nome</th><th>Tipo</th><th>Situação</th><th></th></tr></thead>
      <tbody>${dados.map(
        (c) => html`<tr key=${c.id} class=${c.ativo ? "" : "e-inativo"}>
          <td data-rotulo="Nome">${c.nome}</td>
          <td data-rotulo="Tipo">${ROTULO_TIPO[c.tipo]}</td>
          <td data-rotulo="Situação">${c.ativo ? "Ativa" : "Desativada"}</td>
          <td class="e-acoes-linha">
            <button class="botao botao-pequeno" onClick=${() => setEditando(c)}>Renomear</button>
            <button class="botao botao-pequeno" onClick=${() => alternar(c)}>${c.ativo ? "Desativar" : "Ativar"}</button>
          </td>
        </tr>`
      )}</tbody>
    </table>`}
  </div>`;
}
