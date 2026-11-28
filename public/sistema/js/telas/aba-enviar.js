/**
 * telas/aba-enviar.js | O que falta preencher e o botão "Enviar ao
 * escritório". Só deixa enviar com tudo respondido e tudo já salvo
 * (alterações e fotos), para o escritório receber o relatório completo.
 */
import { html, useState, useEffect } from "../preact.js";
import { api, fila, filaFotos, avisar } from "../servicos.js";
import { faltandoLocal } from "../relatorio-local.js";
import { caminhoRelatorio } from "../rotas.js";
import { irPara } from "../componentes.js";
import { pedirRolagem } from "./aba-checklist.js";

export function AbaEnviar({ relatorio, editavel, recarregar }) {
  const [pendentes, setPendentes] = useState(0);
  const [faltandoServidor, setFaltandoServidor] = useState(null);
  const [confirmando, setConfirmando] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState(null);

  useEffect(() => {
    const atualizar = async () => setPendentes(fila.pendentes(relatorio.id) + (await filaFotos.listar(relatorio.id)).length);
    atualizar();
    const s1 = fila.assinar((e) => e.relatorioId === relatorio.id && atualizar());
    const s2 = filaFotos.assinar((e) => e.relatorioId === relatorio.id && atualizar());
    return () => {
      s1();
      s2();
    };
  }, [relatorio.id]);

  if (!editavel) return html`<p class="vazio">Este relatório já foi enviado ao escritório.</p>`;

  const faltando = faltandoServidor ?? faltandoLocal(relatorio);

  function irAte(f) {
    if (f.tipo === "item") {
      pedirRolagem(f.id);
      irPara(caminhoRelatorio(relatorio.id, "checklist"));
    } else {
      irPara(caminhoRelatorio(relatorio.id, "identificacao"));
    }
  }

  async function enviar() {
    setEnviando(true);
    setErro(null);
    try {
      await api.post(`/api/relatorios/${relatorio.id}/enviar`);
      avisar(`Relatório da OS ${relatorio.numero_os} enviado ao escritório.`, "ok");
      irPara("#/");
    } catch (e) {
      setEnviando(false);
      setConfirmando(false);
      if (e.codigo === "incompleto") setFaltandoServidor(e.faltando);
      else if (e.codigo === "nao_editavel") {
        avisar(e.message, "erro");
        recarregar();
      } else setErro(e.message);
    }
  }

  return html`<section>
    ${faltando.length > 0 &&
    html`<h2 class="subtitulo">Falta preencher (${faltando.length})</h2>
      <ul class="lista-escolha">
        ${faltando.map(
          (f) => html`<li key=${f.tipo === "item" ? f.id : f.campo}><button type="button" class="item-escolha" onClick=${() => irAte(f)}>
            <b>${f.rotulo}</b>${f.secao && html`<span>${f.secao}</span>`}
          </button></li>`
        )}
      </ul>`}
    ${faltando.length === 0 && pendentes > 0 && html`<p class="alerta">Aguarde: ${pendentes} alteração(ões) ou foto(s) ainda sendo salvas.</p>`}
    ${faltando.length === 0 && pendentes === 0 && html`<p class="pronto">Tudo preenchido e salvo.</p>`}
    ${erro && html`<p class="erro" role="alert">${erro}</p>`}
    ${!confirmando
      ? html`<button type="button" class="botao botao-principal botao-largo" disabled=${faltando.length > 0 || pendentes > 0} onClick=${() => setConfirmando(true)}>Enviar ao escritório</button>`
      : html`<div class="alerta">
          <p>Depois de enviado, o relatório não pode mais ser editado no tablet. Enviar?</p>
          <div class="acoes">
            <button type="button" class="botao" onClick=${() => setConfirmando(false)} disabled=${enviando}>Cancelar</button>
            <button type="button" class="botao botao-principal" onClick=${enviar} disabled=${enviando}>${enviando ? "Enviando…" : "Sim, enviar"}</button>
          </div>
        </div>`}
  </section>`;
}
