/**
 * telas/aba-identificacao.js | OS, defeito e observações gerais. Cada
 * campo é salvo sozinho ao sair dele.
 */
import { html } from "../preact.js";
import { nomeEquipamento } from "../formato.js";
import { CampoAoSair } from "../componentes.js";

const CAMPOS = [
  ["numero_os", "Nº da OS *", 30, false],
  ["defeito_relatado", "Defeito relatado", 2000, true],
  ["observacoes", "Observações gerais", 4000, true],
];

export function AbaIdentificacao({ relatorio, editavel, salvar }) {
  return html`<section class="formulario">
    <dl class="dados">
      <dt>Cliente</dt><dd>${relatorio.cliente_nome}</dd>
      <dt>Equipamento</dt><dd>${nomeEquipamento(relatorio)}</dd>
      <dt>Tipo</dt><dd>${relatorio.tipo_nome}</dd>
    </dl>
    ${CAMPOS.map(
      ([campo, rotulo, max, longo]) => html`<${CampoAoSair}
        key=${campo}
        rotulo=${rotulo}
        max=${max}
        longo=${longo}
        valor=${relatorio[campo]}
        obrigatorio=${campo === "numero_os"}
        desabilitado=${!editavel}
        aoSalvar=${(valor) => salvar({ metodo: "PATCH", caminho: `/api/relatorios/${relatorio.id}`, corpo: { [campo]: valor } })}
      />`
    )}
  </section>`;
}
