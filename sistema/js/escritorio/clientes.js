/**
 * escritorio/clientes.js | Clientes (lista, busca, cadastro, edição),
 * equipamentos de cada cliente e o histórico de cada equipamento. O
 * histórico e o atalho "Relatórios deste cliente" são relatórios: só
 * aparecem para quem tem o módulo de relatórios (verRelatorios).
 */
import { html, useState, useEffect } from "../preact.js";
import { api, avisar } from "../servicos.js";
import { query } from "../api.js";
import { dataCurta, nomeEquipamento } from "../formato.js";
import { useCarga, Carregando, ErroCarga, irPara, irOuRecarregar } from "../componentes.js";
import { hashRelatorios } from "./rotas.js";
import { Pagina, Formulario, Paginacao, SeloStatus } from "./ui.js";

const CAMPOS_CLIENTE = [
  { nome: "nome", rotulo: "Nome", obrigatorio: true, max: 120 },
  { nome: "cidade", rotulo: "Cidade", max: 80 },
  { nome: "cnpj", rotulo: "CNPJ", max: 20 },
  { nome: "contato", rotulo: "Contato", max: 200 },
];

const camposEquipamento = (tipos) => [
  { nome: "tipo_id", rotulo: "Tipo de redutor", tipo: "select", obrigatorio: true, opcoes: [["", "Escolha…"], ...tipos.map((t) => [String(t.id), t.nome])] },
  { nome: "fabricante", rotulo: "Fabricante", max: 80 },
  { nome: "modelo", rotulo: "Modelo", max: 80 },
  { nome: "numero_serie", rotulo: "Nº de série", max: 80 },
  { nome: "tag", rotulo: "TAG", max: 80 },
  { nome: "observacoes", rotulo: "Observações", tipo: "area", max: 2000 },
];

/** O formulário trabalha com texto; a API quer tipo_id numérico. */
const comTipoNumerico = (v) => ({ ...v, tipo_id: Number(v.tipo_id) });

export function TelaClientes({ q, pagina }) {
  const [novo, setNovo] = useState(false);
  const [busca, setBusca] = useState(q);
  useEffect(() => setBusca(q), [q]); // voltar/avançar no navegador
  const { dados, erro, carregando, recarregar } = useCarga(() => api.get(`/api/clientes${query({ q, pagina })}`), [q, pagina]);

  async function criar(valores) {
    const c = await api.post("/api/clientes", valores);
    avisar("Cliente cadastrado.", "ok");
    irPara(`#/clientes/${c.id}`);
  }

  return html`<${Pagina} titulo="Clientes" acoes=${!novo && html`<button class="botao botao-principal" onClick=${() => setNovo(true)}>+ Novo cliente</button>`}>
    ${novo && html`<div class="e-cartao"><h2 class="e-subtitulo">Novo cliente</h2><${Formulario} campos=${CAMPOS_CLIENTE} aoSalvar=${criar} aoCancelar=${() => setNovo(false)} textoBotao="Cadastrar" /></div>`}
    <form class="e-filtros" onSubmit=${(e) => (e.preventDefault(), irOuRecarregar(`#/clientes${query({ q: busca.trim() })}`, recarregar))}>
      <label class="campo e-filtro-busca"><span class="campo-rotulo">Busca</span>
        <input class="entrada" type="search" placeholder="Nome, cidade ou CNPJ" value=${busca} onInput=${(e) => setBusca(e.currentTarget.value)} />
      </label>
      <div class="acoes"><button class="botao botao-principal">Buscar</button></div>
    </form>
    ${erro && html`<${ErroCarga} erro=${erro} tentarDeNovo=${recarregar} />`}
    ${carregando && !dados && html`<${Carregando} />`}
    ${dados && dados.clientes.length === 0 && html`<p class="vazio">Nenhum cliente encontrado.</p>`}
    ${dados &&
    dados.clientes.length > 0 &&
    html`<table class="e-tabela">
        <thead><tr><th>Nome</th><th>Cidade</th><th>CNPJ</th><th>Contato</th></tr></thead>
        <tbody>${dados.clientes.map((c) => html`<tr key=${c.id}><td data-rotulo="Nome"><a href=${`#/clientes/${c.id}`}>${c.nome}</a></td><td data-rotulo="Cidade">${c.cidade ?? ""}</td><td data-rotulo="CNPJ">${c.cnpj ?? ""}</td><td data-rotulo="Contato">${c.contato ?? ""}</td></tr>`)}</tbody>
      </table>
      <${Paginacao} pagina=${dados.pagina} total=${dados.total} porPagina=${dados.por_pagina} hashDaPagina=${(p) => `#/clientes${query({ q, pagina: p })}`} />`}
  <//>`;
}

export function TelaCliente({ id, verRelatorios }) {
  const [novoEquipamento, setNovoEquipamento] = useState(false);
  const { dados, erro, recarregar } = useCarga(async () => {
    const [cliente, equipamentos, tipos] = await Promise.all([
      api.get(`/api/clientes/${id}`),
      api.get(`/api/equipamentos${query({ cliente_id: id })}`),
      api.get("/api/tipos"),
    ]);
    return { cliente, equipamentos, tipos: tipos.filter((t) => t.ativo) };
  }, [id]);

  if (erro && !dados) return html`<${Pagina} titulo="Cliente" voltar="#/clientes"><${ErroCarga} erro=${erro} tentarDeNovo=${recarregar} /><//>`;
  if (!dados) return html`<${Pagina} titulo="Cliente" voltar="#/clientes"><${Carregando} /><//>`;
  const { cliente, equipamentos, tipos } = dados;

  async function salvar(valores) {
    await api.patch(`/api/clientes/${id}`, valores);
    avisar("Cliente salvo.", "ok");
    recarregar();
  }

  async function criarEquipamento(valores) {
    const e = await api.post("/api/equipamentos", { ...comTipoNumerico(valores), cliente_id: id });
    avisar("Equipamento cadastrado.", "ok");
    irPara(`#/equipamentos/${e.id}`);
  }

  return html`<${Pagina} titulo=${cliente.nome} voltar="#/clientes" acoes=${verRelatorios && html`<a class="botao" href=${hashRelatorios({ cliente_id: id })}>Relatórios deste cliente</a>`}>
    <div class="e-colunas">
      <div class="e-cartao"><h2 class="e-subtitulo">Dados</h2><${Formulario} campos=${CAMPOS_CLIENTE} inicial=${cliente} aoSalvar=${salvar} /></div>
      <div>
        <h2 class="e-subtitulo">Equipamentos</h2>
        ${equipamentos.length === 0 && html`<p class="vazio">Nenhum equipamento.</p>`}
        ${equipamentos.length > 0 &&
        html`<table class="e-tabela"><thead><tr><th>Equipamento</th><th>Tipo</th></tr></thead>
          <tbody>${equipamentos.map((e) => html`<tr key=${e.id}><td data-rotulo="Equipamento"><a href=${`#/equipamentos/${e.id}`}>${nomeEquipamento(e)}</a></td><td data-rotulo="Tipo">${e.tipo_nome}</td></tr>`)}</tbody></table>`}
        ${novoEquipamento
          ? html`<div class="e-cartao"><h2 class="e-subtitulo">Novo equipamento</h2>
              <${Formulario} campos=${camposEquipamento(tipos)} aoSalvar=${criarEquipamento} aoCancelar=${() => setNovoEquipamento(false)} textoBotao="Cadastrar" /></div>`
          : html`<button class="botao" onClick=${() => setNovoEquipamento(true)}>+ Novo equipamento</button>`}
      </div>
    </div>
  <//>`;
}

export function TelaEquipamento({ id, verRelatorios }) {
  const { dados, erro, recarregar } = useCarga(async () => {
    // Sem o módulo de relatórios, o histórico nem é pedido (historico: null).
    const [equipamento, historico, tipos] = await Promise.all([
      api.get(`/api/equipamentos/${id}`),
      verRelatorios ? api.get(`/api/equipamentos/${id}/historico`) : null,
      api.get("/api/tipos"),
    ]);
    // O tipo atual entra mesmo se estiver inativo (só não pode ser escolhido de novo).
    return { equipamento, historico, tipos: tipos.filter((t) => t.ativo || t.id === equipamento.tipo_id) };
  }, [id, verRelatorios]);

  if (erro && !dados) return html`<${Pagina} titulo="Equipamento" voltar="#/clientes"><${ErroCarga} erro=${erro} tentarDeNovo=${recarregar} /><//>`;
  if (!dados) return html`<${Pagina} titulo="Equipamento" voltar="#/clientes"><${Carregando} /><//>`;
  const { equipamento: e, historico, tipos } = dados;

  async function salvar(valores) {
    const mudancas = comTipoNumerico(valores);
    if (mudancas.tipo_id === e.tipo_id) delete mudancas.tipo_id;
    await api.patch(`/api/equipamentos/${id}`, mudancas);
    avisar("Equipamento salvo.", "ok");
    recarregar();
  }

  const inicial = { ...e, tipo_id: String(e.tipo_id) };
  return html`<${Pagina} titulo=${nomeEquipamento(e)} voltar=${`#/clientes/${e.cliente_id}`}>
    <p class="e-linha-status">Cliente: <a href=${`#/clientes/${e.cliente_id}`}>${e.cliente_nome}</a></p>
    <div class="e-colunas">
      <div class="e-cartao"><h2 class="e-subtitulo">Dados</h2><${Formulario} campos=${camposEquipamento(tipos)} inicial=${inicial} aoSalvar=${salvar} /></div>
      ${historico &&
      html`<div>
        <h2 class="e-subtitulo">Histórico de manutenções</h2>
        ${historico.length === 0 && html`<p class="vazio">Nenhum relatório deste equipamento.</p>`}
        ${historico.length > 0 &&
        html`<table class="e-tabela"><thead><tr><th>OS</th><th>Status</th><th>Aberto</th><th>Enviado</th><th>Defeito</th></tr></thead>
          <tbody>${historico.map(
            (r) => html`<tr key=${r.id}><td data-rotulo="OS"><a href=${`#/relatorios/${r.id}`}>${r.numero_os}</a></td><td data-rotulo="Status"><${SeloStatus} status=${r.status} /></td>
              <td data-rotulo="Aberto">${dataCurta(r.criado_em)}</td><td data-rotulo="Enviado">${r.enviado_em ? dataCurta(r.enviado_em) : "—"}</td><td data-rotulo="Defeito">${r.defeito_relatado ?? ""}</td></tr>`
          )}</tbody></table>`}
      </div>`}
    </div>
  <//>`;
}
