/**
 * telas/quem.js | "Quem é você?": grade com os técnicos ativos. Tocar no
 * nome escolhe o técnico (identificação, sem senha).
 */
import { html } from "../preact.js";
import { api } from "../servicos.js";
import { useCarga, Carregando, ErroCarga } from "../componentes.js";

export function TelaQuem({ nomeTablet, aoEscolher }) {
  const { dados: tecnicos, erro, carregando, recarregar } = useCarga(() => api.get("/api/tecnicos"), []);

  return html`<main class="tela">
    <p class="sobretitulo">${nomeTablet}</p>
    <h1 class="titulo-tela">Quem é você?</h1>
    ${erro && html`<${ErroCarga} erro=${erro} tentarDeNovo=${recarregar} />`}
    ${carregando && !tecnicos && html`<${Carregando} />`}
    ${tecnicos && tecnicos.length === 0 && html`<p>Nenhum técnico cadastrado. Peça ao escritório para cadastrar.</p>`}
    ${tecnicos &&
    html`<div class="grade-nomes">
      ${tecnicos.map((t) => html`<button key=${t.id} class="botao botao-nome" onClick=${() => aoEscolher({ id: t.id, nome: t.nome })}>${t.nome}</button>`)}
    </div>`}
  </main>`;
}
