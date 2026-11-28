/**
 * telas/aba-pecas.js | Peças (trocadas ou necessárias) e horas trabalhadas.
 * Criar, editar e remover entram na fila. Um registro recém-criado ainda
 * sem id do servidor é referenciado pelo marcador {local:<id_local>}.
 */
import { html, useState } from "../preact.js";
import { api, fila, novoIdLocal } from "../servicos.js";
import { marcador } from "../fila.js";
import { lerNumero, numeroBr, dataCurta, hojeBrasilia, ROTULO_SITUACAO } from "../formato.js";
import { Escolhas, useCarga } from "../componentes.js";

/** Caminho de um registro: id do servidor, ou marcador enquanto o POST não volta. */
function refRegistro(relatorioId, x) {
  return x.id ?? fila.idServidor(relatorioId, x.idLocal) ?? marcador(x.idLocal);
}

const mesmo = (a, b) => (a.id !== undefined && a.id === b.id) || (a.idLocal !== undefined && a.idLocal === b.idLocal);

export function AbaPecasHoras(props) {
  return html`<${Pecas} ...${props} /><${Horas} ...${props} />`;
}

function Pecas({ relatorio, editavel, salvar, alterar, tecnico }) {
  const [editando, setEditando] = useState(null); // null | "nova" | peça
  const base = `/api/relatorios/${relatorio.id}/pecas`;

  function gravar(valores) {
    if (editando === "nova") {
      const idLocal = novoIdLocal();
      alterar((r) => ({ ...r, pecas: [...r.pecas, { ...valores, idLocal, atualizado_por_nome: tecnico.nome }] }));
      salvar({ metodo: "POST", caminho: base, corpo: valores, idLocal });
    } else {
      const alvo = editando;
      alterar((r) => ({ ...r, pecas: r.pecas.map((p) => (mesmo(p, alvo) ? { ...p, ...valores, atualizado_por_nome: tecnico.nome } : p)) }));
      salvar({ metodo: "PATCH", caminho: `${base}/${refRegistro(relatorio.id, alvo)}`, corpo: valores });
    }
    setEditando(null);
  }

  function remover(peca) {
    if (!confirm(`Remover "${peca.descricao}"?`)) return;
    alterar((r) => ({ ...r, pecas: r.pecas.filter((p) => !mesmo(p, peca)) }));
    salvar({ metodo: "DELETE", caminho: `${base}/${refRegistro(relatorio.id, peca)}` });
  }

  return html`<section class="bloco">
    <h2 class="subtitulo">Peças</h2>
    ${relatorio.pecas.length === 0 && html`<p class="vazio">Nenhuma peça.</p>`}
    <ul class="linhas">
      ${relatorio.pecas.map(
        (p) => html`<li key=${p.id ?? p.idLocal} class="linha">
          <span class="linha-texto"><b>${p.descricao}</b> · ${numeroBr(p.quantidade)} · ${ROTULO_SITUACAO[p.situacao]}</span>
          ${editavel &&
          html`<span class="linha-acoes">
            <button type="button" class="botao botao-pequeno" onClick=${() => setEditando(p)}>Editar</button>
            <button type="button" class="botao botao-pequeno perigo" onClick=${() => remover(p)}>Remover</button>
          </span>`}
        </li>`
      )}
    </ul>
    ${editavel && editando === null && html`<button type="button" class="botao botao-largo" onClick=${() => setEditando("nova")}>+ Adicionar peça</button>`}
    ${editando !== null && html`<${FormPeca} inicial=${editando === "nova" ? null : editando} aoSalvar=${gravar} aoCancelar=${() => setEditando(null)} />`}
  </section>`;
}

function FormPeca({ inicial, aoSalvar, aoCancelar }) {
  const [descricao, setDescricao] = useState(inicial?.descricao ?? "");
  const [quantidade, setQuantidade] = useState(inicial ? numeroBr(inicial.quantidade) : "1");
  const [situacao, setSituacao] = useState(inicial?.situacao ?? "trocada");
  const [erro, setErro] = useState(null);

  function enviar(e) {
    e.preventDefault();
    const q = lerNumero(quantidade);
    if (!descricao.trim()) return setErro("Descreva a peça.");
    if (!q.ok || q.valor === null || q.valor < 0.01) return setErro("Quantidade inválida.");
    aoSalvar({ descricao: descricao.trim(), quantidade: q.valor, situacao });
  }

  return html`<form class="formulario cartao-form" onSubmit=${enviar}>
    <label class="campo"><span class="campo-rotulo">Descrição *</span><input class="entrada" maxlength="200" value=${descricao} onInput=${(e) => setDescricao(e.currentTarget.value)} /></label>
    <label class="campo"><span class="campo-rotulo">Quantidade *</span><input class="entrada entrada-medida" inputmode="decimal" value=${quantidade} onInput=${(e) => setQuantidade(e.currentTarget.value)} /></label>
    <p class="campo-rotulo">Situação</p>
    <${Escolhas} rotulo="Situação" opcoes=${ROTULO_SITUACAO} valor=${situacao} aoEscolher=${setSituacao} />
    ${erro && html`<p class="erro" role="alert">${erro}</p>`}
    <div class="acoes">
      <button type="button" class="botao" onClick=${aoCancelar}>Cancelar</button>
      <button class="botao botao-principal">Salvar peça</button>
    </div>
  </form>`;
}

function Horas({ relatorio, editavel, salvar, alterar, tecnico }) {
  const [editando, setEditando] = useState(null);
  const tecnicos = useCarga(() => api.get("/api/tecnicos"), []);
  const base = `/api/relatorios/${relatorio.id}/horas`;
  const nomeDe = (id) => tecnicos.dados?.find((t) => t.id === id)?.nome ?? "";

  function gravar(valores) {
    const extra = { tecnico_nome: nomeDe(valores.tecnico_id) };
    if (editando === "nova") {
      const idLocal = novoIdLocal();
      alterar((r) => ({ ...r, horas: [...r.horas, { ...valores, ...extra, idLocal }] }));
      salvar({ metodo: "POST", caminho: base, corpo: valores, idLocal });
    } else {
      const alvo = editando;
      alterar((r) => ({ ...r, horas: r.horas.map((h) => (mesmo(h, alvo) ? { ...h, ...valores, ...extra } : h)) }));
      salvar({ metodo: "PATCH", caminho: `${base}/${refRegistro(relatorio.id, alvo)}`, corpo: valores });
    }
    setEditando(null);
  }

  function remover(hora) {
    if (!confirm("Remover este lançamento de horas?")) return;
    alterar((r) => ({ ...r, horas: r.horas.filter((h) => !mesmo(h, hora)) }));
    salvar({ metodo: "DELETE", caminho: `${base}/${refRegistro(relatorio.id, hora)}` });
  }

  const total = relatorio.horas.reduce((s, h) => s + h.horas, 0);

  return html`<section class="bloco">
    <h2 class="subtitulo">Horas ${total > 0 && html`<span class="dica">(total ${numeroBr(total)} h)</span>`}</h2>
    ${relatorio.horas.length === 0 && html`<p class="vazio">Nenhuma hora lançada.</p>`}
    <ul class="linhas">
      ${relatorio.horas.map(
        (h) => html`<li key=${h.id ?? h.idLocal} class="linha">
          <span class="linha-texto"><b>${h.tecnico_nome}</b> · ${dataCurta(`${h.data}T12:00:00.000Z`)} · ${numeroBr(h.horas)} h${h.atividade ? ` · ${h.atividade}` : ""}</span>
          ${editavel &&
          html`<span class="linha-acoes">
            <button type="button" class="botao botao-pequeno" onClick=${() => setEditando(h)}>Editar</button>
            <button type="button" class="botao botao-pequeno perigo" onClick=${() => remover(h)}>Remover</button>
          </span>`}
        </li>`
      )}
    </ul>
    ${editavel && editando === null && html`<button type="button" class="botao botao-largo" onClick=${() => setEditando("nova")}>+ Lançar horas</button>`}
    ${editando !== null &&
    html`<${FormHora} inicial=${editando === "nova" ? null : editando} tecnicos=${tecnicos.dados ?? []} tecnicoAtual=${tecnico} aoSalvar=${gravar} aoCancelar=${() => setEditando(null)} />`}
  </section>`;
}

function FormHora({ inicial, tecnicos, tecnicoAtual, aoSalvar, aoCancelar }) {
  const [tecnicoId, setTecnicoId] = useState(inicial?.tecnico_id ?? tecnicoAtual.id);
  const [data, setData] = useState(inicial?.data ?? hojeBrasilia());
  const [horas, setHoras] = useState(inicial?.horas ?? 1);
  const [atividade, setAtividade] = useState(inicial?.atividade ?? "");
  const passo = (d) => setHoras((h) => Math.min(24, Math.max(0.25, h + d)));

  function enviar(e) {
    e.preventDefault();
    aoSalvar({ tecnico_id: Number(tecnicoId), data, horas, atividade: atividade.trim() || null });
  }

  const opcoesTecnicos = Object.fromEntries(tecnicos.map((t) => [t.id, t.nome]));
  return html`<form class="formulario cartao-form" onSubmit=${enviar}>
    <p class="campo-rotulo">Técnico</p>
    <${Escolhas} rotulo="Técnico" opcoes=${opcoesTecnicos} valor=${String(tecnicoId)} aoEscolher=${(id) => setTecnicoId(Number(id))} />
    <label class="campo"><span class="campo-rotulo">Data</span><input class="entrada" type="date" required value=${data} onInput=${(e) => setData(e.currentTarget.value)} /></label>
    <div class="campo">
      <span class="campo-rotulo">Horas</span>
      <div class="contador">
        <button type="button" class="botao" onClick=${() => passo(-0.25)} aria-label="Menos 15 minutos">−</button>
        <output class="contador-valor">${numeroBr(horas)} h</output>
        <button type="button" class="botao" onClick=${() => passo(0.25)} aria-label="Mais 15 minutos">+</button>
      </div>
    </div>
    <label class="campo"><span class="campo-rotulo">Atividade</span><input class="entrada" maxlength="200" value=${atividade} onInput=${(e) => setAtividade(e.currentTarget.value)} /></label>
    <div class="acoes">
      <button type="button" class="botao" onClick=${aoCancelar}>Cancelar</button>
      <button class="botao botao-principal">Salvar horas</button>
    </div>
  </form>`;
}
