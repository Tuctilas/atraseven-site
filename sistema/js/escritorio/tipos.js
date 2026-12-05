/**
 * escritorio/tipos.js | Tipos de redutor e o editor de checklist de cada
 * um: criar e editar itens (seção, rótulo, formato, unidade, referência),
 * reordenar, desativar e apagar. Mudanças valem só para relatórios novos (cada
 * relatório guarda a própria cópia do checklist).
 */
import { html, useState } from "../preact.js";
import { api, avisar } from "../servicos.js";
import { useCarga, Carregando, ErroCarga } from "../componentes.js";
import { moverNaOrdem, secoesDe } from "./regras.js";
import { Pagina, Formulario } from "./ui.js";

const FORMATOS = [["estado", "Estado (OK / Atenção / Substituir / N.A.)"], ["medida", "Medida (número com unidade)"], ["texto", "Texto livre"]];
const ROTULO_FORMATO = { estado: "Estado", medida: "Medida", texto: "Texto" };

async function executar(fazer, aviso, recarregar) {
  try {
    await fazer();
    if (aviso) avisar(aviso, "ok");
  } catch (e) {
    avisar(e.message, "erro");
  }
  // Esperar a lista nova: um segundo ↑/↓ precisa da ordem já atualizada.
  await recarregar();
}

export function TelaTipos() {
  const { dados, erro, carregando, recarregar } = useCarga(() => api.get("/api/tipos"), []);
  const [editando, setEditando] = useState(null); // null | "novo" | tipo

  async function salvar({ nome }) {
    if (editando === "novo") await api.post("/api/tipos", { nome });
    else await api.patch(`/api/tipos/${editando.id}`, { nome });
    avisar("Tipo salvo.", "ok");
    setEditando(null);
    recarregar();
  }

  return html`<${Pagina} titulo="Tipos de redutor e checklists" acoes=${editando === null && html`<button class="botao botao-principal" onClick=${() => setEditando("novo")}>+ Novo tipo</button>`}>
    ${editando !== null &&
    html`<div class="e-cartao"><${Formulario} key=${editando === "novo" ? "novo" : editando.id} campos=${[{ nome: "nome", rotulo: "Nome do tipo", obrigatorio: true, max: 80 }]} inicial=${editando === "novo" ? {} : editando} aoSalvar=${salvar} aoCancelar=${() => setEditando(null)} /></div>`}
    ${erro && html`<${ErroCarga} erro=${erro} tentarDeNovo=${recarregar} />`}
    ${carregando && !dados && html`<${Carregando} />`}
    ${dados &&
    html`<table class="e-tabela"><thead><tr><th>Tipo</th><th>Situação</th><th></th></tr></thead>
      <tbody>${dados.map(
        (t) => html`<tr key=${t.id} class=${t.ativo ? "" : "e-inativo"}><td data-rotulo="Tipo"><a href=${`#/tipos/${t.id}`}>${t.nome}</a></td><td data-rotulo="Situação">${t.ativo ? "Ativo" : "Inativo"}</td>
          <td class="e-acoes-linha">
            <a class="botao botao-pequeno" href=${`#/tipos/${t.id}`}>Checklist</a>
            <button class="botao botao-pequeno" onClick=${() => setEditando(t)}>Renomear</button>
            <button class="botao botao-pequeno" onClick=${() => executar(() => api.patch(`/api/tipos/${t.id}`, { ativo: !t.ativo }), t.ativo ? "Tipo desativado." : "Tipo ativado.", recarregar)}>${t.ativo ? "Desativar" : "Ativar"}</button>
            <button class="botao botao-pequeno perigo" onClick=${() => confirm(`Apagar o tipo "${t.nome}" e todo o checklist dele? Não dá para desfazer.`) && executar(() => api.del(`/api/tipos/${t.id}`), "Tipo apagado.", recarregar)}>Apagar</button>
          </td></tr>`
      )}</tbody></table>`}
  <//>`;
}

const camposItem = (secoes) => [
  { nome: "secao", rotulo: "Seção", obrigatorio: true, max: 60, sugestoes: secoes },
  { nome: "rotulo", rotulo: "Item", obrigatorio: true, max: 120 },
  { nome: "formato", rotulo: "Formato", tipo: "select", obrigatorio: true, opcoes: FORMATOS },
  { nome: "unidade", rotulo: "Unidade (só para medida, ex.: mm)", max: 20 },
  { nome: "referencia", rotulo: "Referência (opcional, ex.: 0,10–0,25)", max: 60 },
];

export function TelaTipo({ id }) {
  const { dados: tipo, erro, carregando, recarregar } = useCarga(() => api.get(`/api/tipos/${id}`), [id]);
  const [editando, setEditando] = useState(null); // null | "novo" | item
  const [ocupado, setOcupado] = useState(false);

  if (erro && !tipo) return html`<${Pagina} titulo="Checklist" voltar="#/tipos"><${ErroCarga} erro=${erro} tentarDeNovo=${recarregar} /><//>`;
  if (!tipo) return html`<${Pagina} titulo="Checklist" voltar="#/tipos">${carregando && html`<${Carregando} />`}<//>`;

  async function salvar(valores) {
    if (editando === "novo") await api.post(`/api/tipos/${id}/itens`, valores);
    else await api.patch(`/api/itens/${editando.id}`, valores);
    avisar("Item salvo.", "ok");
    setEditando(null);
    recarregar();
  }

  async function mover(indice, delta) {
    const ids = moverNaOrdem(tipo.itens.map((i) => i.id), indice, delta);
    if (!ids) return;
    setOcupado(true);
    await executar(() => api.chamar("PUT", `/api/tipos/${id}/ordem`, { corpo: { ids } }), null, recarregar);
    setOcupado(false);
  }

  return html`<${Pagina} titulo=${`Checklist · ${tipo.nome}`} voltar="#/tipos" acoes=${editando === null && html`<button class="botao botao-principal" onClick=${() => setEditando("novo")}>+ Novo item</button>`}>
    <p class="dica">Os itens ativos são copiados para cada relatório novo deste tipo, nesta ordem. Mudanças aqui não alteram relatórios já abertos.</p>
    ${editando !== null &&
    html`<div class="e-cartao"><h2 class="e-subtitulo">${editando === "novo" ? "Novo item" : "Editar item"}</h2>
      <${Formulario} key=${editando === "novo" ? "novo" : editando.id} campos=${camposItem(secoesDe(tipo.itens))} inicial=${editando === "novo" ? { formato: "estado" } : editando} aoSalvar=${salvar} aoCancelar=${() => setEditando(null)} /></div>`}
    ${tipo.itens.length === 0 && html`<p class="vazio">Nenhum item ainda.</p>`}
    ${tipo.itens.length > 0 &&
    html`<table class="e-tabela"><thead><tr><th>Ordem</th><th>Seção</th><th>Item</th><th>Formato</th><th>Unidade</th><th>Referência</th><th></th></tr></thead>
      <tbody>${tipo.itens.map(
        (i, n) => html`<tr key=${i.id} class=${i.ativo ? "" : "e-inativo"}>
          <td class="e-ordem" data-rotulo="Ordem">
            <button class="botao botao-pequeno" aria-label=${`Subir ${i.rotulo}`} disabled=${ocupado || n === 0} onClick=${() => mover(n, -1)}>↑</button>
            <button class="botao botao-pequeno" aria-label=${`Descer ${i.rotulo}`} disabled=${ocupado || n === tipo.itens.length - 1} onClick=${() => mover(n, 1)}>↓</button>
          </td>
          <td data-rotulo="Seção">${i.secao}</td><td class="e-titulo-cartao" data-rotulo="Item">${i.rotulo}${i.ativo ? "" : " (inativo)"}</td><td data-rotulo="Formato">${ROTULO_FORMATO[i.formato]}</td><td data-rotulo="Unidade">${i.unidade ?? ""}</td><td data-rotulo="Referência">${i.referencia ?? ""}</td>
          <td class="e-acoes-linha">
            <button class="botao botao-pequeno" onClick=${() => setEditando(i)}>Editar</button>
            <button class="botao botao-pequeno" onClick=${() => executar(() => api.patch(`/api/itens/${i.id}`, { ativo: !i.ativo }), i.ativo ? "Item desativado." : "Item ativado.", recarregar)}>${i.ativo ? "Desativar" : "Ativar"}</button>
            <button class="botao botao-pequeno perigo" disabled=${ocupado} onClick=${() => confirm(`Apagar o item "${i.rotulo}"? Os relatórios já abertos continuam com ele.`) && executar(() => api.del(`/api/itens/${i.id}`), "Item apagado.", recarregar)}>Apagar</button>
          </td></tr>`
      )}</tbody></table>`}
  <//>`;
}
