/**
 * telas/historico.js | Histórico de manutenções de um equipamento.
 */
import { html } from "../preact.js";
import { api } from "../servicos.js";
import { dataCurta, nomeEquipamento, ROTULO_STATUS } from "../formato.js";
import { caminhoRelatorio } from "../rotas.js";
import { useCarga, Cabecalho, Carregando, ErroCarga } from "../componentes.js";

export function TelaHistorico({ id }) {
  const { dados, erro, carregando, recarregar } = useCarga(
    async () => {
      const [equipamento, relatorios] = await Promise.all([api.get(`/api/equipamentos/${id}`), api.get(`/api/equipamentos/${id}/historico`)]);
      return { equipamento, relatorios };
    },
    [id]
  );

  return html`<div class="tela">
    <${Cabecalho} titulo="Histórico" voltar=${() => history.back()} />
    ${erro && html`<${ErroCarga} erro=${erro} tentarDeNovo=${recarregar} />`}
    ${carregando && !dados && html`<${Carregando} />`}
    ${dados &&
    html`<p class="escolhido"><b>${nomeEquipamento(dados.equipamento)}</b> · ${dados.equipamento.cliente_nome} · ${dados.equipamento.tipo_nome}</p>
      ${dados.relatorios.length === 0 && html`<p class="vazio">Nenhum relatório deste equipamento.</p>`}
      <ul class="cartoes">
        ${dados.relatorios.map(
          (r) => html`<li key=${r.id}><a class="cartao" href=${caminhoRelatorio(r.id, "identificacao")}>
            <span class="cartao-os">OS ${r.numero_os}</span>
            <span class="cartao-cliente">${ROTULO_STATUS[r.status]} · aberto em ${dataCurta(r.criado_em)}</span>
            ${r.defeito_relatado && html`<span class="cartao-equipamento">${r.defeito_relatado}</span>`}
          </a></li>`
        )}
      </ul>`}
  </div>`;
}
