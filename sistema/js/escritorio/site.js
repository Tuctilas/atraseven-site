/**
 * escritorio/site.js | Tela Site (só admin): contato e fotos do site
 * institucional, publicados de uma vez pela barra "Publicar no site", e o
 * histórico com "Restaurar". A publicação leva a versão que a tela
 * carregou (base): se outra pessoa publicou antes, a API recusa (409) e
 * nada é sobrescrito. As fotos sobem na hora (já comprimidas), mas só
 * aparecem no site depois de publicar.
 */
import { html, useState, useEffect, useRef } from "../preact.js";
import { api, avisar } from "../servicos.js";
import { dataHora } from "../formato.js";
import { useCarga, Carregando, ErroCarga, textoErro } from "../componentes.js";
import { Pagina } from "./ui.js";
import { moverNaOrdem } from "./regras.js";
import { SERVICOS, MAX_APRESENTACAO, MAX_POR_SERVICO, POSICOES, temAlteracoes, textoNoAr, textoVersao, confirmacaoRestaurar } from "./site-regras.js";
import { prepararFotoDoSite } from "./site-foto.js";

const ABAS = [["contato", "Contato"], ["fotos", "Fotos"], ["historico", "Histórico"]];
const AVISO_SAIDA = "Há alterações que ainda não foram publicadas no site. Sair mesmo assim? Elas serão perdidas.";
const TIPOS_ACEITOS = "image/jpeg,image/png,image/webp,image/gif,image/avif";
const CAMPOS_CONTATO = [
  ["whatsappRotulo", "WhatsApp (como aparece no site)", { maxlength: 40 }],
  ["whatsappNumero", "WhatsApp (número com 55 e o DDD, só dígitos)", { maxlength: 20, inputmode: "numeric" }],
  ["email", "E-mail", { type: "email", maxlength: 120 }],
  ["linkedin", "LinkedIn (sem https://)", { maxlength: 200 }],
];

/** Erro do servidor em texto simples (o e-mail do contato tem frase própria). */
const textoErroSite = (e) => (e.campos?.email ? "O e-mail do contato está em formato errado." : textoErro(e));

export function TelaSite() {
  const { dados: carregado, erro, recarregar } = useCarga(() => api.get("/api/site/admin"), []);
  // Versão em uso: vem do GET e, depois de publicar ou restaurar, da resposta do servidor.
  const [dados, setDados] = useState(null);
  const [aba, setAba] = useState("contato");
  const [editado, setEditado] = useState(null);
  const [publicando, setPublicando] = useState(false);
  const [conflito, setConflito] = useState(false);

  useEffect(() => {
    if (carregado) setDados(carregado);
  }, [carregado]);

  /** Usa a versão que a resposta trouxe; sem ela, busca de novo. */
  async function adotar(resposta) {
    if (resposta && resposta.id) setDados(resposta);
    else await recarregar();
  }

  // Versão carregada (ao abrir, depois de publicar ou restaurar): a tela parte dela.
  useEffect(() => {
    if (!dados) return;
    setEditado(dados.conteudo);
    setConflito(false);
  }, [dados]);

  const alterado = Boolean(dados && editado && temAlteracoes(dados.conteudo, editado));

  // Com alterações não publicadas, pergunta antes de fechar ou recarregar a
  // aba e antes de ir para outra seção por um link do app.
  useEffect(() => {
    if (!alterado) return undefined;
    const aoFechar = (e) => {
      e.preventDefault();
      e.returnValue = "";
    };
    const aoClicar = (e) => {
      const link = e.target.closest?.('a[href^="#/"]');
      if (link && !link.getAttribute("href").startsWith("#/site") && !confirm(AVISO_SAIDA)) {
        e.preventDefault();
        e.stopPropagation();
      }
    };
    addEventListener("beforeunload", aoFechar);
    document.addEventListener("click", aoClicar, true);
    return () => {
      removeEventListener("beforeunload", aoFechar);
      document.removeEventListener("click", aoClicar, true);
    };
  }, [alterado]);

  /** Muda o rascunho a partir do valor mais recente (as fotos terminam de subir fora de ordem). */
  const mudar = (fazer) => setEditado((atual) => fazer(atual));

  async function publicar() {
    setPublicando(true);
    try {
      const resposta = await api.put("/api/site/admin", { base: dados.id, conteudo: editado });
      avisar("Publicado. O site já mostra as mudanças.", "ok");
      await adotar(resposta);
    } catch (e) {
      if (e.codigo === "site_alterado") setConflito(true);
      avisar(textoErroSite(e), "erro");
    } finally {
      setPublicando(false);
    }
  }

  async function restaurar(versao) {
    if (!confirm(confirmacaoRestaurar(versao, alterado))) return;
    try {
      const resposta = await api.post(`/api/site/versoes/${versao.id}/restaurar`, { base: dados.id });
      avisar("Versão restaurada. O site já voltou a ficar como estava.", "ok");
      await adotar(resposta);
    } catch (e) {
      if (e.codigo === "site_alterado") setConflito(true);
      avisar(textoErroSite(e), "erro");
    }
  }

  const verSite = html`<a class="botao" href="/" target="_blank" rel="noopener">Ver o site</a>`;
  if (!dados || !editado) {
    return html`<${Pagina} titulo="Site" acoes=${verSite}>
      ${erro ? html`<${ErroCarga} erro=${erro} tentarDeNovo=${recarregar} />` : html`<${Carregando} />`}
    <//>`;
  }

  return html`<${Pagina} titulo="Site" acoes=${verSite}>
    <p class="dica">O que você muda aqui só vai para o site depois de "Publicar no site". O Histórico volta o site para qualquer versão guardada.</p>
    ${conflito &&
    html`<div class="alerta e-bloco" role="alert">
      <p>O site foi alterado por outra pessoa enquanto você editava. Recarregue para ver a versão atual (as suas alterações não publicadas serão perdidas).</p>
      <button type="button" class="botao" onClick=${recarregar}>Recarregar</button>
    </div>`}
    ${erro && html`<${ErroCarga} erro=${erro} tentarDeNovo=${recarregar} />`}
    <div class="e-abas" role="tablist" aria-label="Partes do site">
      ${ABAS.map(
        ([chave, rotulo]) => html`<button type="button" role="tab" key=${chave} aria-selected=${aba === chave}
          class=${`e-aba ${aba === chave ? "e-aba-atual" : ""}`} onClick=${() => setAba(chave)}>${rotulo}</button>`
      )}
    </div>
    ${aba === "contato" && html`<${AbaContato} contato=${editado.contato} aoMudar=${(contato) => mudar((c) => ({ ...c, contato }))} />`}
    ${aba === "fotos" && html`<${AbaFotos} conteudo=${editado} mudar=${mudar} />`}
    ${aba === "historico" && html`<${AbaHistorico} atual=${dados} aoRestaurar=${restaurar} />`}
    <div class=${`e-barra-publicar ${alterado ? "e-barra-alterado" : ""}`}>
      <span role="status">${alterado ? "Alterações não publicadas" : textoNoAr(dados)}</span>
      <button type="button" class="botao" disabled=${!alterado || publicando} onClick=${() => confirm("Descartar as alterações que ainda não foram publicadas?") && setEditado(dados.conteudo)}>Descartar</button>
      <button type="button" class="botao botao-principal" disabled=${!alterado || publicando} onClick=${publicar}>
        ${publicando ? "Publicando…" : "Publicar no site"}
      </button>
    </div>
  <//>`;
}

function AbaContato({ contato, aoMudar }) {
  return html`<div class="e-cartao e-form">
    ${CAMPOS_CONTATO.map(
      ([nome, rotulo, extra]) => html`<label class="campo" key=${nome}>
        <span class="campo-rotulo">${rotulo}</span>
        <input class="entrada" ...${extra} value=${contato[nome]} onInput=${(e) => aoMudar({ ...contato, [nome]: e.currentTarget.value })} />
      </label>`
    )}
    <p class="dica">Campo vazio volta ao valor padrão. O número do WhatsApp é usado no botão verde e no link de contato.</p>
  </div>`;
}

function AbaFotos({ conteudo, mudar }) {
  const blocos = [
    ["apresentacao", "Apresentação (seção A empresa)", conteudo.apresentacao, MAX_APRESENTACAO, (f) => mudar((c) => ({ ...c, apresentacao: f(c.apresentacao) }))],
    ...SERVICOS.map(([id, nome]) => [
      `servico-${id}`,
      `Serviço: ${nome}`,
      conteudo.servicos[id],
      MAX_POR_SERVICO,
      (f) => mudar((c) => ({ ...c, servicos: { ...c.servicos, [id]: f(c.servicos[id]) } })),
    ]),
  ];
  return blocos.map(([chave, titulo, fotos, max, aoMudar]) => html`<${BlocoFotos} key=${chave} titulo=${titulo} fotos=${fotos} max=${max} aoMudar=${aoMudar} />`);
}

/** Um bloco de fotos (apresentação ou um serviço). aoMudar(f) recebe uma função lista → lista nova. */
function BlocoFotos({ titulo, fotos, max, aoMudar }) {
  const [enviando, setEnviando] = useState(0);
  const entrada = useRef(null);
  const vagas = max - fotos.length - enviando;

  async function adicionar(arquivos) {
    const escolhidos = arquivos.slice(0, Math.max(0, vagas));
    if (arquivos.length > escolhidos.length) avisar(`Aqui cabem ${max} fotos. As que passaram do limite ficaram de fora.`, "erro");
    for (const arquivo of escolhidos) {
      setEnviando((n) => n + 1);
      try {
        const form = new FormData();
        form.append("foto", await prepararFotoDoSite(arquivo));
        const { url } = await api.post("/api/site/fotos", undefined, { form });
        aoMudar((lista) => (lista.length < max ? [...lista, { url, legenda: "", posicao: "50% 50%" }] : lista));
      } catch (e) {
        avisar(`${arquivo.name}: ${textoErro(e)}`, "erro");
      } finally {
        setEnviando((n) => n - 1);
      }
    }
  }

  return html`<section class="e-cartao e-site-bloco">
    <div class="e-site-bloco-topo">
      <h2 class="e-subtitulo">${titulo}</h2>
      <span class="dica">${fotos.length} de ${max}</span>
      <button type="button" class="botao botao-pequeno" disabled=${vagas <= 0} onClick=${() => entrada.current.click()}>+ Adicionar foto</button>
      <input ref=${entrada} type="file" accept=${TIPOS_ACEITOS} multiple hidden aria-label=${`Adicionar foto em ${titulo}`}
        onChange=${(e) => {
          const arquivos = [...e.currentTarget.files];
          e.currentTarget.value = "";
          adicionar(arquivos);
        }} />
    </div>
    ${enviando > 0 && html`<p class="dica" role="status">Enviando ${enviando === 1 ? "1 foto" : `${enviando} fotos`}…</p>`}
    ${fotos.length === 0 && enviando === 0 && html`<p class="vazio">Sem fotos: esta parte não aparece no site.</p>`}
    ${fotos.length > 0 &&
    html`<ul class="e-site-fotos">
      ${fotos.map((foto, i) => html`<${FotoDoSite} key=${`${i}-${foto.url}`} foto=${foto} i=${i} total=${fotos.length} aoMudar=${aoMudar} />`)}
    </ul>`}
  </section>`;
}

function FotoDoSite({ foto, i, total, aoMudar }) {
  const trocar = (campos) => aoMudar((lista) => lista.map((f, j) => (j === i ? { ...f, ...campos } : f)));
  const mover = (delta) => aoMudar((lista) => moverNaOrdem(lista, i, delta) ?? lista);
  return html`<li class="e-site-foto">
    <div class="e-site-miniatura">
      <img src=${foto.url} alt=${foto.legenda} style=${{ objectPosition: foto.posicao }} />
      <div class="e-site-pontos" role="group" aria-label="Enquadramento: o ponto que fica visível quando o site corta a foto">
        ${POSICOES.map(
          (p) => html`<button type="button" key=${p} class=${p === foto.posicao ? "e-site-ponto-atual" : ""} aria-pressed=${p === foto.posicao}
            title="Enquadrar aqui" aria-label=${`Enquadrar em ${p}`} onClick=${() => trocar({ posicao: p })}></button>`
        )}
      </div>
    </div>
    <input class="entrada" maxlength="140" placeholder="Legenda (opcional)" aria-label="Legenda" value=${foto.legenda}
      onInput=${(e) => trocar({ legenda: e.currentTarget.value })} />
    <div class="e-site-foto-acoes">
      <button type="button" class="botao botao-pequeno" disabled=${i === 0} onClick=${() => mover(-1)} title="Mover para a esquerda" aria-label="Mover para a esquerda">◀</button>
      <button type="button" class="botao botao-pequeno" disabled=${i === total - 1} onClick=${() => mover(1)} title="Mover para a direita" aria-label="Mover para a direita">▶</button>
      <button type="button" class="botao botao-pequeno perigo" onClick=${() => aoMudar((lista) => lista.filter((_, j) => j !== i))}>Remover</button>
    </div>
  </li>`;
}

function AbaHistorico({ atual, aoRestaurar }) {
  const { dados, erro, carregando, recarregar } = useCarga(() => api.get("/api/site/versoes"), [atual.id]);
  return html`<section class="e-cartao">
    ${erro && html`<${ErroCarga} erro=${erro} tentarDeNovo=${recarregar} />`}
    ${carregando && !dados && html`<${Carregando} />`}
    ${dados &&
    html`<table class="e-tabela">
        <thead><tr><th>Quando</th><th>O que mudou</th><th></th></tr></thead>
        <tbody>
          ${dados.map(
            (v) => html`<tr key=${v.id}>
              <td data-rotulo="Quando">${dataHora(v.salvo_em)}</td>
              <td data-rotulo="O que mudou">${textoVersao(v)}</td>
              <td class="e-acoes-linha">
                ${v.id === atual.id
                  ? html`<span class="e-status e-no-ar">No ar</span>`
                  : html`<button type="button" class="botao botao-pequeno" onClick=${() => aoRestaurar(v)}>Restaurar</button>`}
              </td>
            </tr>`
          )}
        </tbody>
      </table>
      <p class="dica">Ficam guardadas as 30 versões mais recentes. Restaurar publica de novo a versão escolhida, como uma versão nova.</p>`}
  </section>`;
}
