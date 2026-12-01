/**
 * escritorio/relatorios.js | Lista de relatórios com filtros por status,
 * cliente, OS, técnico, período e texto. Os enviados ainda não vistos
 * aparecem destacados. Os filtros ficam no endereço (#/relatorios?...).
 */
import { html, useState, useEffect } from "../preact.js";
import { api } from "../servicos.js";
import { query } from "../api.js";
import { haQuanto, dataHora, nomeEquipamento, ROTULO_STATUS } from "../formato.js";
import { useCarga, Carregando, ErroCarga, irOuRecarregar } from "../componentes.js";
import { hashRelatorios } from "./rotas.js";
import { naoVisto } from "./regras.js";
import { Pagina, Paginacao, SeloStatus } from "./ui.js";

const CAMPOS_FORM = ["status", "tecnico_id", "os", "de", "ate", "q"];

export function TelaRelatorios({ filtros }) {
  const chave = JSON.stringify(filtros);
  const lista = useCarga(() => api.get(`/api/relatorios${query(filtros)}`), [chave]);
  const tecnicos = useCarga(() => api.get("/api/tecnicos"), []);
  const cliente = useCarga(() => (filtros.cliente_id ? api.get(`/api/clientes/${filtros.cliente_id}`) : null), [filtros.cliente_id]);

  // O formulário edita uma cópia; "Filtrar" leva para o endereço novo (página 1).
  const [form, setForm] = useState(filtros);
  useEffect(() => setForm(filtros), [chave]);
  const mudar = (campo) => (e) => setForm({ ...form, [campo]: e.currentTarget.value });

  function filtrar(e) {
    e.preventDefault();
    const novos = Object.fromEntries(CAMPOS_FORM.map((c) => [c, (form[c] ?? "").trim()]));
    irOuRecarregar(hashRelatorios({ ...novos, cliente_id: filtros.cliente_id }), lista.recarregar);
  }

  const { dados } = lista;
  return html`<${Pagina} titulo="Relatórios">
    <form class="e-filtros" onSubmit=${filtrar}>
      <label class="campo"><span class="campo-rotulo">Status</span>
        <select class="entrada" value=${form.status ?? ""} onChange=${mudar("status")}>
          <option value="">Todos</option>
          ${Object.entries(ROTULO_STATUS).map(([v, r]) => html`<option value=${v}>${r}</option>`)}
        </select>
      </label>
      <label class="campo"><span class="campo-rotulo">Técnico</span>
        <select class="entrada" value=${form.tecnico_id ?? ""} onChange=${mudar("tecnico_id")}>
          <option value="">Todos</option>
          ${tecnicos.dados?.map((t) => html`<option value=${t.id}>${t.nome}${t.ativo ? "" : " (inativo)"}</option>`)}
        </select>
      </label>
      <label class="campo"><span class="campo-rotulo">Nº da OS</span><input class="entrada" value=${form.os ?? ""} onInput=${mudar("os")} /></label>
      <label class="campo"><span class="campo-rotulo">De</span><input class="entrada" type="date" value=${form.de ?? ""} onInput=${mudar("de")} /></label>
      <label class="campo"><span class="campo-rotulo">Até</span><input class="entrada" type="date" value=${form.ate ?? ""} onInput=${mudar("ate")} /></label>
      <label class="campo e-filtro-busca"><span class="campo-rotulo">Busca</span>
        <input class="entrada" type="search" placeholder="Cliente, equipamento, TAG, defeito…" value=${form.q ?? ""} onInput=${mudar("q")} />
      </label>
      <div class="acoes">
        <button class="botao botao-principal">Filtrar</button>
        <a class="botao" href="#/relatorios">Limpar</a>
      </div>
    </form>
    ${filtros.cliente_id &&
    html`<p class="e-chip">Cliente: <b>${cliente.dados?.nome ?? `#${filtros.cliente_id}`}</b>
      <a href=${hashRelatorios({ ...filtros, cliente_id: undefined, pagina: undefined })} aria-label="Tirar o filtro de cliente">✕</a></p>`}
    ${lista.erro && html`<${ErroCarga} erro=${lista.erro} tentarDeNovo=${lista.recarregar} />`}
    ${lista.carregando && !dados && html`<${Carregando} />`}
    ${dados && dados.relatorios.length === 0 && html`<p class="vazio">Nenhum relatório encontrado.</p>`}
    ${dados &&
    dados.relatorios.length > 0 &&
    html`<table class="e-tabela">
      <thead><tr><th>OS</th><th>Cliente</th><th>Equipamento</th><th>Status</th><th>Técnico</th><th>Atualizado</th></tr></thead>
      <tbody>
        ${dados.relatorios.map(
          (r) => html`<tr key=${r.id} class=${naoVisto(r) ? "e-nao-visto" : ""}>
            <td data-rotulo="OS"><a href=${`#/relatorios/${r.id}`}>${naoVisto(r) && html`<span class="e-ponto" title="Ainda não visto"></span>`}${r.numero_os}</a></td>
            <td data-rotulo="Cliente">${r.cliente_nome}</td>
            <td data-rotulo="Equipamento">${nomeEquipamento(r)}</td>
            <td data-rotulo="Status"><${SeloStatus} status=${r.status} /></td>
            <td data-rotulo="Técnico">${r.enviado_por_nome ?? r.atualizado_por_nome ?? r.criado_por_nome ?? "—"}</td>
            <td data-rotulo="Atualizado" title=${dataHora(r.atualizado_em)}>${haQuanto(r.atualizado_em)}</td>
          </tr>`
        )}
      </tbody>
    </table>
    <${Paginacao} pagina=${dados.pagina} total=${dados.total} porPagina=${dados.por_pagina} hashDaPagina=${(p) => hashRelatorios({ ...filtros, pagina: p })} />`}
  <//>`;
}
