/**
 * telas/aba-identificacao.js | OS, defeito e observações gerais. Cada
 * campo é salvo sozinho ao sair dele.
 */
import { html, useState, useEffect } from "../preact.js";
import { nomeEquipamento } from "../formato.js";

const CAMPOS = [
  ["numero_os", "Nº da OS *", 30, false],
  ["defeito_relatado", "Defeito relatado", 2000, true],
  ["observacoes", "Observações gerais", 4000, true],
];

export function AbaIdentificacao({ relatorio, editavel, salvar, alterar }) {
  return html`<section class="formulario">
    <dl class="dados">
      <dt>Cliente</dt><dd>${relatorio.cliente_nome}</dd>
      <dt>Equipamento</dt><dd>${nomeEquipamento(relatorio)}</dd>
      <dt>Tipo</dt><dd>${relatorio.tipo_nome}</dd>
    </dl>
    ${CAMPOS.map(
      ([campo, rotulo, max, longo]) => html`<${CampoTexto}
        key=${campo}
        rotulo=${rotulo}
        max=${max}
        longo=${longo}
        valor=${relatorio[campo] ?? ""}
        obrigatorio=${campo === "numero_os"}
        desabilitado=${!editavel}
        aoSalvar=${(valor) => {
          alterar((r) => ({ ...r, [campo]: valor }));
          salvar({ metodo: "PATCH", caminho: `/api/relatorios/${relatorio.id}`, corpo: { [campo]: valor } });
        }}
      />`
    )}
  </section>`;
}

/** Campo de texto que salva ao perder o foco, se mudou. */
export function CampoTexto({ rotulo, valor, max, longo, obrigatorio = false, desabilitado, aoSalvar }) {
  const [texto, setTexto] = useState(valor);
  const [erro, setErro] = useState(null);
  // O relatório foi recarregado (outro tablet mexeu): mostra o valor novo.
  useEffect(() => setTexto(valor), [valor]);

  function sair() {
    const limpo = texto.trim();
    if (limpo === (valor ?? "").trim()) return;
    if (obrigatorio && !limpo) {
      setErro("Obrigatório.");
      return;
    }
    setErro(null);
    aoSalvar(limpo || null);
  }

  const Tag = longo ? "textarea" : "input";
  return html`<label class="campo">
    <span class="campo-rotulo">${rotulo}</span>
    <${Tag} class="entrada" rows=${longo ? 4 : undefined} maxlength=${max} value=${texto} disabled=${desabilitado}
      onInput=${(e) => setTexto(e.currentTarget.value)} onBlur=${sair} />
    ${erro && html`<span class="erro">${erro}</span>`}
  </label>`;
}
