/**
 * escritorio/entrar.js | Login do escritório (e-mail e senha), com "Manter conectado neste computador" (30 dias). O limite de
 * tentativas é do servidor; aqui só aparece a mensagem. Quem esqueceu a senha pede um link por e-mail (#/esqueci).
 */
import { html, useState } from "../preact.js";
import { api } from "../servicos.js";

/** A marca no topo das telas de entrada (login, "Esqueci minha senha" e criar senha), com a logo do tema. */
export const Marca = () =>
  html`<div class="marca"><img class="logo-claro" src="./icones/logo-marca.svg" alt="" width="61" height="56" /><img class="logo-escuro" src="./icones/logo-marca-escuro.svg" alt="" width="61" height="56" /><span>ATRA <b>SEVEN</b></span></div>`;

/** "Manter conectado neste computador": o mesmo texto no login e ao criar a senha pelo link. */
export function CaixaManter({ marcada, aoMudar }) {
  return html`<label class="e-manter">
    <input type="checkbox" checked=${marcada} onChange=${(e) => aoMudar(e.currentTarget.checked)} />
    <span>Manter conectado neste computador<br /><small class="dica">Fica 30 dias sem pedir a senha. Não marque em computador compartilhado.</small></span>
  </label>`;
}

export function TelaEntrar({ aoEntrar, aviso = null }) {
  const [email, setEmail] = useState("");
  const [senha, setSenha] = useState("");
  const [manter, setManter] = useState(false);
  const [erro, setErro] = useState(null);
  const [enviando, setEnviando] = useState(false);

  async function entrar(e) {
    e.preventDefault();
    setEnviando(true);
    setErro(null);
    try {
      aoEntrar(await api.post("/api/escritorio/login", { email, senha, manter }));
    } catch (er) {
      setErro(er.message);
      setEnviando(false);
    }
  }

  return html`<main class="tela tela-estreita e-entrada">
    <${Marca} />
    <h1 class="titulo-tela">Escritório</h1>
    ${aviso && html`<p class="alerta" role="alert">${aviso}</p>`}
    <form class="formulario" onSubmit=${entrar}>
      <label class="campo"><span class="campo-rotulo">E-mail</span>
        <input class="entrada" type="email" autocomplete="username" required value=${email} onInput=${(e) => setEmail(e.currentTarget.value)} />
      </label>
      <label class="campo"><span class="campo-rotulo">Senha</span>
        <input class="entrada" type="password" autocomplete="current-password" required value=${senha} onInput=${(e) => setSenha(e.currentTarget.value)} />
      </label>
      <${CaixaManter} marcada=${manter} aoMudar=${setManter} />
      ${erro && html`<p class="erro" role="alert">${erro}</p>`}
      <button class="botao botao-principal" disabled=${enviando}>${enviando ? "Entrando…" : "Entrar"}</button>
    </form>
    <p class="dica"><a href="#/esqueci">Esqueci minha senha</a></p>
    <p class="dica"><a href="#/">É um tablet do galpão? Ativar tablet</a></p>
  </main>`;
}
