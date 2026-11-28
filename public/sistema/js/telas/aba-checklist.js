/**
 * telas/aba-checklist.js | Itens do checklist por seção. "estado" = 4
 * botões coloridos; "medida" = número com unidade e referência; "texto" =
 * área de texto. Todos aceitam observação. Cada resposta é salva sozinha.
 */
import { html, useState, useEffect } from "../preact.js";
import { haQuanto, lerNumero, numeroBr, ROTULO_ESTADO } from "../formato.js";
import { agruparPorSecao, progresso, itemRespondido } from "../relatorio-local.js";
import { CampoAoSair } from "../componentes.js";

// A aba Enviar pede para rolar até um item que falta.
let rolarPara = null;
export const pedirRolagem = (itemId) => {
  rolarPara = itemId;
};

export function AbaChecklist({ relatorio, editavel, salvar, tecnico }) {
  useEffect(() => {
    if (rolarPara === null) return;
    document.getElementById(`item-${rolarPara}`)?.scrollIntoView({ block: "center" });
    rolarPara = null;
  }, []);

  function responder(item, valores) {
    salvar({
      metodo: "PATCH",
      caminho: `/api/relatorios/${relatorio.id}/itens/${item.id}`,
      corpo: valores,
      meta: { atualizado_por_nome: tecnico.nome, atualizado_em: new Date().toISOString() },
    });
  }

  const { feitos, total } = progresso(relatorio.itens);
  if (total === 0) return html`<p class="vazio">Este tipo de redutor não tem itens de checklist.</p>`;

  return html`<section>
    <p class="progresso">${feitos} de ${total} itens respondidos</p>
    ${agruparPorSecao(relatorio.itens).map(
      (g) => html`<fieldset key=${g.secao} class="secao">
        <legend class="secao-titulo">${g.secao}</legend>
        ${g.itens.map((item) => html`<${Item} key=${item.id} item=${item} editavel=${editavel} responder=${(v) => responder(item, v)} />`)}
      </fieldset>`
    )}
  </section>`;
}

function Item({ item, editavel, responder }) {
  const [verObs, setVerObs] = useState(Boolean(item.observacao));
  return html`<div id=${`item-${item.id}`} class=${`item ${itemRespondido(item) ? "item-ok" : ""}`}>
    <p class="item-rotulo">${item.rotulo}</p>
    ${item.formato === "estado" && html`<${Estado} item=${item} editavel=${editavel} responder=${responder} />`}
    ${item.formato === "medida" && html`<${Medida} item=${item} editavel=${editavel} responder=${responder} />`}
    ${item.formato === "texto" &&
    html`<${CampoAoSair} longo linhas=${2} max=${2000} nome=${item.rotulo} valor=${item.valor_texto} desabilitado=${!editavel} aoSalvar=${(v) => responder({ valor_texto: v })} />`}
    ${verObs
      ? html`<${CampoAoSair} longo linhas=${2} max=${2000} rotulo="Observação" valor=${item.observacao} desabilitado=${!editavel} aoSalvar=${(v) => responder({ observacao: v })} />`
      : editavel && html`<button type="button" class="botao-link" onClick=${() => setVerObs(true)}>+ Observação</button>`}
    ${item.atualizado_em && html`<p class="item-autor">${item.atualizado_por_nome ?? "—"} · ${haQuanto(item.atualizado_em)}</p>`}
  </div>`;
}

function Estado({ item, editavel, responder }) {
  return html`<div class="estados" role="group" aria-label=${item.rotulo}>
    ${Object.entries(ROTULO_ESTADO).map(
      ([valor, rotulo]) => html`<button
        type="button"
        class=${`estado estado-${valor} ${item.valor_estado === valor ? "escolhido" : ""}`}
        aria-pressed=${item.valor_estado === valor}
        disabled=${!editavel}
        onClick=${() => item.valor_estado !== valor && responder({ valor_estado: valor })}
      >${rotulo}</button>`
    )}
  </div>`;
}

function Medida({ item, editavel, responder }) {
  const [texto, setTexto] = useState(numeroBr(item.valor_numero));
  const [erro, setErro] = useState(null);
  useEffect(() => setTexto(numeroBr(item.valor_numero)), [item.valor_numero]);

  function sair() {
    const lido = lerNumero(texto);
    if (!lido.ok) return setErro("Número inválido. Use vírgula para decimais (ex.: 0,15).");
    setErro(null);
    if (lido.valor !== item.valor_numero) responder({ valor_numero: lido.valor });
  }

  return html`<div class="medida">
    <input class="entrada entrada-medida" inputmode="decimal" value=${texto} disabled=${!editavel}
      aria-label=${`${item.rotulo} (${item.unidade})`}
      onInput=${(e) => setTexto(e.currentTarget.value)} onBlur=${sair}
      onKeyDown=${(e) => e.key === "Enter" && e.currentTarget.blur()} />
    <span class="unidade">${item.unidade}</span>
    ${item.referencia && html`<span class="referencia">Ref.: ${item.referencia}</span>`}
    ${erro && html`<p class="erro">${erro}</p>`}
  </div>`;
}
