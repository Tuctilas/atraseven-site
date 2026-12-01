/**
 * escritorio/relatorio.js | O relatório para o escritório: leitura completa,
 * fotos ampliáveis, eventos, status (Recebido, Orçado), Reabrir e
 * Imprimir / Salvar PDF (window.print com a folha de impressão de
 * escritorio.css). Abrir um relatório enviado o marca como visto (API).
 */
import { html, useState, useEffect, useRef } from "../preact.js";
import { api, avisar, eventos } from "../servicos.js";
import { dataHora, dataCurta, nomeEquipamento, numeroBr, ROTULO_ESTADO, ROTULO_ETAPA, ROTULO_SITUACAO } from "../formato.js";
import { agruparPorSecao } from "../relatorio-local.js";
import { useCarga, Carregando, ErroCarga } from "../componentes.js";
import { acaoDeStatus, totalHoras, resumoEstados, textoEvento } from "./regras.js";
import { Pagina, SeloStatus } from "./ui.js";

/** verClientes: sem o módulo de Clientes, cliente e equipamento aparecem como texto, sem link. */
export function TelaRelatorioEscritorio({ id, verClientes = true }) {
  const { dados: r, erro, carregando, recarregar } = useCarga(async () => {
    const relatorio = await api.get(`/api/relatorios/${id}`);
    // Abrir um enviado o marca como visto: o menu reconta os não vistos.
    eventos.dispatchEvent(new Event("contagem"));
    return relatorio;
  }, [id]);
  const [ocupado, setOcupado] = useState(false);
  const [ampliada, setAmpliada] = useState(null); // índice da foto aberta
  const impressoEm = useRef(null);

  // Ctrl+P também imprime: na hora, acerta "Impresso em" e pede as fotos
  // que ainda não carregaram (o botão Imprimir, além disso, espera por elas).
  useEffect(() => {
    const antesDeImprimir = () => {
      if (impressoEm.current) impressoEm.current.textContent = dataHora(new Date().toISOString());
      for (const img of document.querySelectorAll(".e-fotos img")) img.loading = "eager";
    };
    addEventListener("beforeprint", antesDeImprimir);
    return () => removeEventListener("beforeprint", antesDeImprimir);
  }, []);

  async function acao(fazer, aviso) {
    setOcupado(true);
    try {
      await fazer();
      avisar(aviso, "ok");
    } catch (e) {
      avisar(e.message, "erro");
    } finally {
      setOcupado(false);
      recarregar();
    }
  }

  if (erro && !r) return html`<${Pagina} titulo="Relatório" voltar="#/relatorios"><${ErroCarga} erro=${erro} tentarDeNovo=${recarregar} /><//>`;
  if (!r) return html`<${Pagina} titulo="Relatório" voltar="#/relatorios">${carregando && html`<${Carregando} />`}<//>`;

  const status = acaoDeStatus(r.status);
  const resumo = resumoEstados(r.itens);
  const acoes = html`
    ${status && html`<button class="botao botao-principal" disabled=${ocupado} onClick=${() => acao(() => api.post(`/api/relatorios/${id}/status`, { status: status.novo }), "Status atualizado.")}>${status.rotulo}</button>`}
    ${r.status !== "em_andamento" &&
    html`<button class="botao" disabled=${ocupado} onClick=${() => confirm("Reabrir o relatório? Ele volta para os tablets como em andamento.") && acao(() => api.post(`/api/relatorios/${id}/reabrir`), "Relatório reaberto.")}>Reabrir</button>`}
    <button class="botao" onClick=${imprimir}>Imprimir / Salvar PDF</button>`;

  return html`<${Pagina} titulo=${`OS ${r.numero_os}`} voltar="#/relatorios" acoes=${acoes}>
    <div class="so-impressao e-cabecalho-impressao">
      <img src="./icones/logo-marca.svg" alt="" width="43" height="40" />
      <div><b>ATRA SEVEN</b> · Relatório de manutenção<br />Impresso em <span ref=${impressoEm}>${dataHora(new Date().toISOString())}</span></div>
    </div>
    <p class="e-linha-status"><${SeloStatus} status=${r.status} />
      ${r.enviado_em && html` Enviado por ${r.enviado_por_nome ?? "—"} em ${dataHora(r.enviado_em)}`}</p>

    <section class="e-bloco">
      <h2 class="e-subtitulo">Identificação</h2>
      <dl class="dados">
        <dt>OS</dt><dd>${r.numero_os}</dd>
        <dt>Cliente</dt><dd>${verClientes ? html`<a href=${`#/clientes/${r.cliente_id}`}>${r.cliente_nome}</a>` : r.cliente_nome}</dd>
        <dt>Equipamento</dt><dd>${verClientes ? html`<a href=${`#/equipamentos/${r.equipamento_id}`}>${nomeEquipamento(r)}</a>` : nomeEquipamento(r)}</dd>
        <dt>Tipo</dt><dd>${r.tipo_nome}</dd>
        <dt>Defeito relatado</dt><dd>${r.defeito_relatado ?? "—"}</dd>
        <dt>Observações</dt><dd class="e-texto-longo">${r.observacoes ?? "—"}</dd>
        <dt>Aberto</dt><dd>${dataHora(r.criado_em)} por ${r.criado_por_nome ?? "—"}</dd>
      </dl>
    </section>

    <section class="e-bloco">
      <h2 class="e-subtitulo">Checklist</h2>
      <p class="e-resumo">
        ${Object.entries(resumo).map(([v, n]) => html`<span class=${`e-estado e-estado-${v}`}>${ROTULO_ESTADO[v]}: ${n}</span>`)}
      </p>
      ${agruparPorSecao(r.itens).map(
        (g) => html`<table class="e-tabela e-checklist" key=${g.secao}>
          <caption>${g.secao}</caption>
          <thead><tr><th>Item</th><th>Resposta</th><th>Observação</th><th class="nao-imprimir">Por</th></tr></thead>
          <tbody>${g.itens.map((i) => html`<tr key=${i.id}><td data-rotulo="Item">${i.rotulo}</td><td data-rotulo="Resposta">${resposta(i)}</td><td data-rotulo="Observação">${i.observacao ?? ""}</td><td data-rotulo="Por" class="nao-imprimir">${i.atualizado_por_nome ?? ""}</td></tr>`)}</tbody>
        </table>`
      )}
    </section>

    <section class="e-bloco">
      <h2 class="e-subtitulo">Peças</h2>
      ${r.pecas.length === 0
        ? html`<p class="vazio">Nenhuma peça.</p>`
        : html`<table class="e-tabela"><thead><tr><th>Descrição</th><th>Qtd.</th><th>Situação</th></tr></thead>
            <tbody>${r.pecas.map((p) => html`<tr key=${p.id}><td data-rotulo="Descrição">${p.descricao}</td><td data-rotulo="Qtd.">${numeroBr(p.quantidade)}</td><td data-rotulo="Situação">${ROTULO_SITUACAO[p.situacao]}</td></tr>`)}</tbody></table>`}
      <h2 class="e-subtitulo">Horas</h2>
      ${r.horas.length === 0
        ? html`<p class="vazio">Nenhuma hora lançada.</p>`
        : html`<table class="e-tabela"><thead><tr><th>Técnico</th><th>Data</th><th>Horas</th><th>Atividade</th></tr></thead>
            <tbody>${r.horas.map((h) => html`<tr key=${h.id}><td data-rotulo="Técnico">${h.tecnico_nome}</td><td data-rotulo="Data">${dataCurta(`${h.data}T12:00:00.000Z`)}</td><td data-rotulo="Horas">${numeroBr(h.horas)}</td><td data-rotulo="Atividade">${h.atividade ?? ""}</td></tr>`)}</tbody>
            <tfoot><tr><td colspan="2">Total</td><td data-rotulo="Horas">${numeroBr(totalHoras(r.horas))} h</td><td></td></tr></tfoot></table>`}
    </section>

    <section class="e-bloco">
      <h2 class="e-subtitulo">Fotos (${r.fotos.length})</h2>
      ${r.fotos.length === 0 && html`<p class="vazio">Nenhuma foto.</p>`}
      <ul class="e-fotos">
        ${r.fotos.map(
          (f, i) => html`<li key=${f.id}><button type="button" class="e-foto" onClick=${() => setAmpliada(i)}>
            <img src=${f.url} alt=${f.legenda || ROTULO_ETAPA[f.etapa]} loading="lazy" />
            <span>${ROTULO_ETAPA[f.etapa]}${f.legenda ? ` · ${f.legenda}` : ""}</span>
          </button></li>`
        )}
      </ul>
    </section>

    <section class="e-bloco nao-imprimir">
      <h2 class="e-subtitulo">Histórico do relatório</h2>
      <ul class="e-eventos">${r.eventos.map((e) => html`<li key=${e.id}><span>${dataHora(e.criado_em)}</span> ${textoEvento(e)}</li>`)}</ul>
    </section>

    ${ampliada !== null && html`<${Ampliada} fotos=${r.fotos} indice=${ampliada} mudar=${setAmpliada} />`}
  <//>`;
}

/**
 * As fotos carregam só quando aparecem na tela (loading="lazy"); antes de
 * imprimir, carrega todas, senão saem em branco no papel/PDF.
 */
async function imprimir() {
  const imagens = [...document.querySelectorAll(".e-fotos img")];
  for (const img of imagens) img.loading = "eager";
  await Promise.all(imagens.map((img) => img.decode().catch(() => {})));
  print();
}

function resposta(i) {
  if (i.formato === "estado") return i.valor_estado ? html`<span class=${`e-estado e-estado-${i.valor_estado}`}>${ROTULO_ESTADO[i.valor_estado]}</span>` : "—";
  if (i.formato === "medida") {
    const valor = i.valor_numero === null ? "—" : `${numeroBr(i.valor_numero)} ${i.unidade ?? ""}`;
    return i.referencia ? `${valor} (ref. ${i.referencia})` : valor;
  }
  return html`<span class="e-texto-longo">${i.valor_texto ?? "—"}</span>`;
}

/**
 * Foto em tela cheia, com anterior/próxima (setas do teclado) e Esc para
 * fechar. O foco fica dentro da janela (Tab circula nos botões), a página
 * de trás não rola, e ao fechar o foco volta para onde estava.
 */
function Ampliada({ fotos, indice, mudar }) {
  const f = fotos[indice];
  const janela = useRef(null);

  useEffect(() => {
    const antes = document.activeElement;
    const rolagem = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    janela.current?.querySelector("button:not([disabled])")?.focus();
    return () => {
      document.body.style.overflow = rolagem;
      antes?.focus?.();
    };
  }, []);

  useEffect(() => {
    const tecla = (e) => {
      if (e.key === "Escape") mudar(null);
      if (e.key === "ArrowLeft" && indice > 0) mudar(indice - 1);
      if (e.key === "ArrowRight" && indice < fotos.length - 1) mudar(indice + 1);
      if (e.key === "Tab") {
        const botoes = [...janela.current.querySelectorAll("button:not([disabled])")];
        const i = botoes.indexOf(document.activeElement);
        e.preventDefault();
        botoes[(i + (e.shiftKey ? -1 : 1) + botoes.length) % botoes.length]?.focus();
      }
    };
    addEventListener("keydown", tecla);
    return () => removeEventListener("keydown", tecla);
  }, [indice]);
  return html`<div ref=${janela} class="e-ampliada" role="dialog" aria-modal="true" aria-label="Foto ampliada" onClick=${(e) => e.target === e.currentTarget && mudar(null)}>
    <img src=${f.url} alt=${f.legenda || ROTULO_ETAPA[f.etapa]} />
    <p>${indice + 1} de ${fotos.length} · ${ROTULO_ETAPA[f.etapa]}${f.legenda ? ` · ${f.legenda}` : ""}</p>
    <div class="acoes">
      <button class="botao" disabled=${indice === 0} onClick=${() => mudar(indice - 1)}>‹ Anterior</button>
      <button class="botao" onClick=${() => mudar(null)}>Fechar</button>
      <button class="botao" disabled=${indice === fotos.length - 1} onClick=${() => mudar(indice + 1)}>Próxima ›</button>
    </div>
  </div>`;
}
