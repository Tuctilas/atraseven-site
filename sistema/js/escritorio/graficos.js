/**
 * escritorio/graficos.js | Gráficos do dashboard em SVG, sem biblioteca. As
 * cores vêm de classes (g-entrada, g-saida…) e das variáveis do tema, nunca
 * de style= (a CSP do sistema não deixa): o modo escuro vale sozinho. Cada
 * barra tem <title>, que o navegador mostra ao passar o mouse.
 */
import { html } from "../preact.js";
import { reais, rotuloMes, tetoDoEixo, escalaY } from "./caixa-regras.js";

const LARGURA = 640;

/** Entradas × saídas pagas por mês (barras lado a lado) e a linha do resultado (pode ser negativo). */
export function GraficoMeses({ meses }) {
  const ALTURA = 260;
  const M = { esq: 8, dir: 8, topo: 16, base: 28 };
  const resultados = meses.map((m) => m.entradas - m.saidas);
  const teto = tetoDoEixo(Math.max(0, ...meses.flatMap((m) => [m.entradas, m.saidas])));
  const piso = -tetoDoEixo(Math.max(0, -Math.min(0, ...resultados)));
  const y = escalaY({ teto, piso, topo: M.topo, altura: ALTURA - M.topo - M.base });
  const passo = (LARGURA - M.esq - M.dir) / meses.length;
  const barra = Math.max(4, passo * 0.32);
  const zero = y(0);
  const centro = (i) => M.esq + passo * i + passo / 2;
  const pontos = resultados.map((r, i) => `${centro(i).toFixed(1)},${y(r).toFixed(1)}`).join(" ");

  return html`<svg class="cx-grafico" viewBox=${`0 0 ${LARGURA} ${ALTURA}`} role="img" aria-label="Entradas e saídas pagas nos últimos 12 meses">
    <line class="g-eixo" x1=${M.esq} x2=${LARGURA - M.dir} y1=${zero} y2=${zero} />
    ${meses.map(
      (m, i) => html`<g key=${m.mes}>
        <rect class="g-entrada" x=${centro(i) - barra} y=${y(m.entradas)} width=${barra} height=${Math.max(0, zero - y(m.entradas))}>
          <title>${rotuloMes(m.mes)} · entradas ${reais(m.entradas)}</title>
        </rect>
        <rect class="g-saida" x=${centro(i)} y=${y(m.saidas)} width=${barra} height=${Math.max(0, zero - y(m.saidas))}>
          <title>${rotuloMes(m.mes)} · saídas ${reais(m.saidas)}</title>
        </rect>
        <text class="g-texto" x=${centro(i)} y=${ALTURA - 8} text-anchor="middle">${rotuloMes(m.mes)}</text>
      </g>`
    )}
    <polyline class="g-linha" points=${pontos} />
    ${resultados.map(
      (r, i) => html`<circle class="g-ponto" key=${meses[i].mes} cx=${centro(i)} cy=${y(r)} r="3"><title>${rotuloMes(meses[i].mes)} · resultado ${reais(r)}</title></circle>`
    )}
  </svg>`;
}

/** Saídas pagas por categoria, em barras deitadas, da maior para a menor. */
export function GraficoCategorias({ itens }) {
  const LINHA = 30;
  const ROTULO = 210;
  const VALOR = 110;
  const altura = Math.max(1, itens.length) * LINHA + 8;
  const teto = tetoDoEixo(Math.max(0, ...itens.map((i) => i.total)));
  const espaco = LARGURA - ROTULO - VALOR;

  return html`<svg class="cx-grafico" viewBox=${`0 0 ${LARGURA} ${altura}`} role="img" aria-label="Saídas por categoria no período">
    ${itens.map((item, i) => {
      const w = teto > 0 ? (item.total / teto) * espaco : 0;
      const topo = 4 + i * LINHA;
      return html`<g key=${item.categoria}>
        <text class="g-texto" x=${ROTULO - 8} y=${topo + 19} text-anchor="end">${item.categoria}</text>
        <rect class="g-saida" x=${ROTULO} y=${topo + 6} width=${Math.max(2, w)} height="18" rx="3"><title>${item.categoria} · ${reais(item.total)}</title></rect>
        <text class="g-texto" x=${ROTULO + Math.max(2, w) + 8} y=${topo + 19}>${reais(item.total)}</text>
      </g>`;
    })}
  </svg>`;
}
