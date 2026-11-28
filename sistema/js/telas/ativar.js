/**
 * telas/ativar.js | Primeira vez do tablet: o escritório gera um código de
 * 6 dígitos e o técnico digita aqui. O servidor devolve a credencial
 * (cookie que vence depois de 90 dias sem uso).
 */
import { html, useState } from "../preact.js";
import { api } from "../servicos.js";

export function TelaAtivar({ aoAtivar, aviso = null }) {
  const [codigo, setCodigo] = useState("");
  const [erro, setErro] = useState(null);
  const [enviando, setEnviando] = useState(false);

  async function ativar(evento) {
    evento.preventDefault();
    setEnviando(true);
    setErro(null);
    try {
      aoAtivar(await api.post("/api/tablets/ativar", { codigo }));
    } catch (e) {
      setErro(e.message);
      setEnviando(false);
    }
  }

  return html`<main class="tela tela-estreita">
    <div class="marca"><img class="logo-claro" src="./icones/logo-marca.svg" alt="" width="61" height="56" /><img class="logo-escuro" src="./icones/logo-marca-escuro.svg" alt="" width="61" height="56" /><span>ATRA <b>SEVEN</b></span></div>
    <h1 class="titulo-tela">Ativar tablet</h1>
    ${aviso && html`<p class="alerta" role="alert">${aviso}</p>`}
    <p>Peça ao escritório o código de 6 dígitos para autorizar este tablet.</p>
    <form onSubmit=${ativar} class="formulario">
      <label class="campo">
        <span class="campo-rotulo">Código</span>
        <input
          class="entrada entrada-codigo"
          inputmode="numeric"
          autocomplete="one-time-code"
          maxlength="6"
          pattern="[0-9]{6}"
          required
          value=${codigo}
          onInput=${(e) => setCodigo(e.currentTarget.value.replace(/\D/g, "").slice(0, 6))}
        />
      </label>
      ${erro && html`<p class="erro" role="alert">${erro}</p>`}
      <button class="botao botao-principal" disabled=${enviando || codigo.length !== 6}>${enviando ? "Ativando…" : "Ativar"}</button>
    </form>
    <p class="dica"><a href="#/entrar">É do escritório? Entrar com e-mail e senha</a></p>
  </main>`;
}
