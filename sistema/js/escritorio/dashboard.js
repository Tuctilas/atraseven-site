/**
 * escritorio/dashboard.js | Dashboard da empresa (só o admin): cartões com
 * o saldo e o mês escolhido, o que vence e o que venceu, os gráficos dos 12
 * meses e das saídas por categoria, e os clientes (quem mais trouxe receita
 * e quem tem valor em aberto). Os números vêm prontos de
 * GET /api/caixa/dashboard.
 */
import { html, useState } from "../preact.js";
import { api } from "../servicos.js";
import { query } from "../api.js";
import { hojeBrasilia } from "../formato.js";
import { useCarga, Carregando, ErroCarga } from "../componentes.js";
import { Pagina } from "./ui.js";
import { GraficoMeses, GraficoCategorias } from "./graficos.js";
import { reais, dataBr, periodoDoMes } from "./caixa-regras.js";

const Cartao = ({ rotulo, valor, classe = "", extra, alerta = false }) => html`<div class=${`cx-cartao ${alerta ? "cx-cartao-alerta" : ""}`}>
  <p class="cx-cartao-rotulo">${rotulo}</p>
  <p class=${`cx-cartao-valor ${classe}`}>${reais(valor)}</p>
  ${extra && html`<p class="cx-nota">${extra}</p>`}
</div>`;

export function TelaDashboard() {
  const hoje = hojeBrasilia();
  const [mes, setMes] = useState(hoje.slice(0, 7));
  const painel = useCarga(() => api.get(`/api/caixa/dashboard${query(periodoDoMes(mes))}`), [mes]);
  const d = painel.dados;
  const seletor = html`<label class="campo"><span class="campo-rotulo">Mês</span>
    <input class="entrada" type="month" value=${mes} max=${hoje.slice(0, 7)} onInput=${(e) => e.currentTarget.value && setMes(e.currentTarget.value)} /></label>`;

  return html`<${Pagina} titulo="Dashboard" acoes=${seletor}>
    ${painel.erro && html`<${ErroCarga} erro=${painel.erro} tentarDeNovo=${painel.recarregar} />`}
    ${painel.carregando && !d && html`<${Carregando} />`}
    ${d &&
    html`<div class="cx-cartoes">
        <${Cartao} rotulo="Saldo do caixa" valor=${d.saldo} classe=${d.saldo < 0 ? "cx-saida" : ""} />
        <${Cartao} rotulo="Entradas no mês" valor=${d.periodo.entradas} classe="cx-entrada" />
        <${Cartao} rotulo="Saídas no mês" valor=${d.periodo.saidas} classe="cx-saida" />
        <${Cartao} rotulo="Resultado do mês" valor=${d.periodo.resultado} classe=${d.periodo.resultado < 0 ? "cx-saida" : "cx-entrada"} />
        <${Cartao} rotulo="A receber em 7 dias" valor=${d.a_receber.ate_7_dias} extra=${`Em 30 dias: ${reais(d.a_receber.ate_30_dias)}`} />
        <${Cartao} rotulo="A pagar em 7 dias" valor=${d.a_pagar.ate_7_dias} extra=${`Em 30 dias: ${reais(d.a_pagar.ate_30_dias)}`} />
        <${Cartao} rotulo="A receber vencido" valor=${d.a_receber.vencido} alerta=${d.a_receber.vencido > 0} classe=${d.a_receber.vencido > 0 ? "cx-saida" : ""} />
        <${Cartao} rotulo="A pagar vencido" valor=${d.a_pagar.vencido} alerta=${d.a_pagar.vencido > 0} classe=${d.a_pagar.vencido > 0 ? "cx-saida" : ""} />
      </div>
      ${d.periodo.entradas === 0 && d.periodo.saidas === 0 && html`<p class="vazio">Nenhum lançamento pago neste mês.</p>`}
      <div class="cx-graficos">
        <section class="e-cartao">
          <h2 class="cx-titulo-bloco">Entradas × saídas (12 meses)</h2>
          <${GraficoMeses} meses=${d.meses} />
          <p class="g-legenda"><span><i class="g-amostra g-amostra-entrada"></i>Entradas</span><span><i class="g-amostra g-amostra-saida"></i>Saídas</span><span><i class="g-amostra g-amostra-linha"></i>Resultado</span></p>
        </section>
        <section class="e-cartao">
          <h2 class="cx-titulo-bloco">Saídas por categoria</h2>
          ${d.saidas_por_categoria.length > 0 ? html`<${GraficoCategorias} itens=${d.saidas_por_categoria} />` : html`<p class="vazio">Nenhuma saída paga neste mês.</p>`}
        </section>
      </div>
      <div class="cx-graficos">
        <section class="e-cartao">
          <h2 class="cx-titulo-bloco">Clientes que mais trouxeram receita</h2>
          ${d.top_clientes.length === 0
            ? html`<p class="vazio">Nenhuma entrada de cliente neste mês.</p>`
            : html`<table class="e-tabela cx-top"><thead><tr><th>Cliente</th><th>CNPJ</th><th class="cx-valor">Total</th></tr></thead>
              <tbody>${d.top_clientes.map((c) => html`<tr key=${c.cliente_id}>
                <td data-rotulo="Cliente"><a href=${`#/clientes/${c.cliente_id}`}>${c.nome}</a></td>
                <td data-rotulo="CNPJ">${c.cnpj ?? "—"}</td>
                <td data-rotulo="Total" class="cx-valor cx-entrada">${reais(c.total)}</td>
              </tr>`)}</tbody></table>`}
        </section>
        <section class="e-cartao">
          <h2 class="cx-titulo-bloco">Clientes com valor em aberto</h2>
          ${d.clientes_em_aberto.length === 0
            ? html`<p class="vazio">Nenhum valor a receber de cliente.</p>`
            : html`<table class="e-tabela cx-aberto"><thead><tr><th>Cliente</th><th>Vence desde</th><th class="cx-valor">Total</th></tr></thead>
              <tbody>${d.clientes_em_aberto.map((c) => html`<tr key=${c.cliente_id}>
                <td data-rotulo="Cliente"><a href=${`#/clientes/${c.cliente_id}`}>${c.nome}</a>${c.cnpj && html`<span class="cx-nota">${c.cnpj}</span>`}</td>
                <td data-rotulo="Vence desde" class=${c.vencimento_mais_antigo < d.hoje ? "cx-saida" : ""}>${dataBr(c.vencimento_mais_antigo)}</td>
                <td data-rotulo="Total" class="cx-valor">${reais(c.total)}</td>
              </tr>`)}</tbody></table>`}
        </section>
      </div>`}
  <//>`;
}
