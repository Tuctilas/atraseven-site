/**
 * telas/inicio.js | Início do tablet: "Novo relatório" e os relatórios em
 * andamento, do mais recentemente mexido para o mais antigo.
 */
import { html, useState } from "../preact.js";
import { api } from "../servicos.js";
import { query } from "../api.js";
import { haQuanto, nomeEquipamento } from "../formato.js";
import { caminhoRelatorio } from "../rotas.js";
import { BotaoTema } from "../tema.js";
import { useCarga, Cabecalho, Carregando, ErroCarga, irPara } from "../componentes.js";

export function TelaInicio({ tecnico }) {
  const [pagina, setPagina] = useState(1);
  const [anteriores, setAnteriores] = useState([]);
  const { dados, erro, carregando, recarregar } = useCarga(
    () => api.get(`/api/relatorios${query({ status: "em_andamento", pagina })}`),
    [pagina]
  );
  const relatorios = [...anteriores, ...(dados?.relatorios ?? [])];

  function verMais() {
    setAnteriores(relatorios);
    setPagina(pagina + 1);
  }

  return html`<div class="tela">
    <${Cabecalho} titulo="Relatórios">
      <span class="tecnico-atual">${tecnico.nome}</span>
      <a class="botao botao-pequeno" href="#/quem">Trocar</a>
    <//>
    <button class="botao botao-principal botao-largo" onClick=${() => irPara("#/novo")}>+ Novo relatório</button>
    <h2 class="subtitulo">Em andamento</h2>
    ${erro && html`<${ErroCarga} erro=${erro} tentarDeNovo=${recarregar} />`}
    ${carregando && !dados && html`<${Carregando} />`}
    ${dados && relatorios.length === 0 && html`<p class="vazio">Nenhum relatório em andamento.</p>`}
    <ul class="cartoes">
      ${relatorios.map(
        (r) => html`<li key=${r.id}>
          <a class="cartao" href=${caminhoRelatorio(r.id)}>
            <span class="cartao-os">OS ${r.numero_os}</span>
            <span class="cartao-cliente">${r.cliente_nome}</span>
            <span class="cartao-equipamento">${nomeEquipamento(r)}</span>
            <span class="cartao-rodape">Atualizado ${r.atualizado_por_nome ? `por ${r.atualizado_por_nome} ` : ""}${haQuanto(r.atualizado_em)}</span>
          </a>
        </li>`
      )}
    </ul>
    ${dados && relatorios.length < dados.total && html`<button class="botao botao-largo" onClick=${verMais} disabled=${carregando}>Ver mais</button>`}
    <p class="tema-rodape"><${BotaoTema} /></p>
  </div>`;
}
