/**
 * telas/aba-fotos.js | Tirar foto (câmera traseira) ou escolher da galeria,
 * com etapa e legenda. A foto é comprimida no tablet e entra na fila de
 * fotos; a miniatura aparece na hora, com o andamento do envio.
 */
import { html, useState, useEffect, useMemo } from "../preact.js";
import { filaFotos, avisar } from "../servicos.js";
import { comprimir } from "../fotos.js";
import { ROTULO_ETAPA } from "../formato.js";
import { Escolhas } from "../componentes.js";

const MAX_FOTOS = 60;
const ESTADO_PENDENTE = { pendente: "Na fila…", enviando: "Enviando…", falhou: "Não enviou", erro: "Recusada" };

export function AbaFotos({ relatorio, editavel, salvar, alterar, tecnico }) {
  const [etapa, setEtapa] = useState("chegada");
  const [pendentes, setPendentes] = useState([]);
  const [preparando, setPreparando] = useState(0);

  useEffect(() => {
    const atualizar = async () => setPendentes(await filaFotos.listar(relatorio.id));
    atualizar();
    return filaFotos.assinar((e) => e.relatorioId === relatorio.id && atualizar());
  }, [relatorio.id]);

  const total = relatorio.fotos.length + pendentes.length;

  async function receber(evento) {
    const arquivos = [...evento.currentTarget.files];
    evento.currentTarget.value = "";
    const cabem = arquivos.slice(0, Math.max(0, MAX_FOTOS - total));
    if (cabem.length < arquivos.length) avisar(`Limite de ${MAX_FOTOS} fotos por relatório.`, "erro");
    for (const arquivo of cabem) {
      setPreparando((n) => n + 1);
      try {
        const blob = await comprimir(arquivo);
        await filaFotos.adicionar({ relatorioId: relatorio.id, blob, etapa, tecnicoId: tecnico.id });
      } catch {
        avisar("Não foi possível ler esta imagem.", "erro");
      } finally {
        setPreparando((n) => n - 1);
      }
    }
  }

  function mudarFoto(foto, valores) {
    alterar((r) => ({ ...r, fotos: r.fotos.map((f) => (f.id === foto.id ? { ...f, ...valores } : f)) }));
    salvar({ metodo: "PATCH", caminho: `/api/fotos/${foto.id}`, corpo: valores });
  }

  function removerFoto(foto) {
    if (!confirm("Remover esta foto?")) return;
    alterar((r) => ({ ...r, fotos: r.fotos.filter((f) => f.id !== foto.id) }));
    salvar({ metodo: "DELETE", caminho: `/api/fotos/${foto.id}` });
  }

  return html`<section>
    ${editavel &&
    html`<div class="fotos-acoes">
      <p class="campo-rotulo">Etapa das próximas fotos</p>
      <${Escolhas} rotulo="Etapa" opcoes=${ROTULO_ETAPA} valor=${etapa} aoEscolher=${setEtapa} />
      <div class="acoes">
        <label class=${`botao botao-principal ${total >= MAX_FOTOS ? "desabilitado" : ""}`}>
          Tirar foto
          <input type="file" accept="image/*" capture="environment" class="escondido" disabled=${total >= MAX_FOTOS} onChange=${receber} />
        </label>
        <label class=${`botao ${total >= MAX_FOTOS ? "desabilitado" : ""}`}>
          Escolher da galeria
          <input type="file" accept="image/*" multiple class="escondido" disabled=${total >= MAX_FOTOS} onChange=${receber} />
        </label>
      </div>
      <p class="dica">${total} de ${MAX_FOTOS} fotos${preparando ? ` · preparando ${preparando}…` : ""}</p>
    </div>`}
    ${total === 0 && html`<p class="vazio">Nenhuma foto ainda.</p>`}
    <ul class="grade-fotos">
      ${pendentes.map((p) => html`<${FotoPendente} key=${p.idLocal} registro=${p} />`)}
      ${relatorio.fotos.map(
        (f) => html`<li key=${f.id} class="foto">
          <a href=${f.url} target="_blank" rel="noopener"><img src=${f.url} alt=${f.legenda || ROTULO_ETAPA[f.etapa]} loading="lazy" /></a>
          ${editavel
            ? html`<select class="entrada" value=${f.etapa} aria-label="Etapa" onChange=${(e) => mudarFoto(f, { etapa: e.currentTarget.value })}>
                ${Object.entries(ROTULO_ETAPA).map(([v, r]) => html`<option value=${v}>${r}</option>`)}
              </select>
              <${Legenda} valor=${f.legenda} aoSalvar=${(legenda) => mudarFoto(f, { legenda })} />
              <button type="button" class="botao-link perigo" onClick=${() => removerFoto(f)}>Remover</button>`
            : html`<p class="foto-legenda">${ROTULO_ETAPA[f.etapa]}${f.legenda ? ` · ${f.legenda}` : ""}</p>`}
        </li>`
      )}
    </ul>
  </section>`;
}

function FotoPendente({ registro }) {
  const url = useMemo(() => URL.createObjectURL(registro.blob), [registro.blob]);
  useEffect(() => () => URL.revokeObjectURL(url), [url]);
  const parado = registro.estado === "falhou" || registro.estado === "erro";
  return html`<li class=${`foto foto-pendente foto-${registro.estado}`}>
    <img src=${url} alt="Foto ainda não enviada" />
    <p class="foto-estado">${ESTADO_PENDENTE[registro.estado]}${registro.mensagem ? `: ${registro.mensagem}` : ""}</p>
    <p class="foto-legenda">${ROTULO_ETAPA[registro.etapa]}</p>
    ${parado &&
    html`<div class="acoes">
      ${registro.estado === "falhou" && html`<button type="button" class="botao botao-pequeno" onClick=${() => filaFotos.tentarDeNovo(registro.idLocal)}>Tentar de novo</button>`}
      <button type="button" class="botao botao-pequeno" onClick=${() => confirm("Descartar esta foto?") && filaFotos.descartar(registro.idLocal)}>Descartar</button>
    </div>`}
  </li>`;
}

function Legenda({ valor, aoSalvar }) {
  const [texto, setTexto] = useState(valor ?? "");
  useEffect(() => setTexto(valor ?? ""), [valor]);
  const sair = () => {
    const limpo = texto.trim();
    if (limpo !== (valor ?? "")) aoSalvar(limpo || null);
  };
  return html`<input class="entrada" placeholder="Legenda (opcional)" maxlength="200" value=${texto} onInput=${(e) => setTexto(e.currentTarget.value)} onBlur=${sair} />`;
}
