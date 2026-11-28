/**
 * escritorio/senha.js | Telas da senha, abertas sem sessão: "Esqueci minha
 * senha" (#/esqueci) pede um link por e-mail, e "Criar senha"
 * (#/senha/<token>) abre pelo link do e-mail ou do convite. O token vai no
 * corpo de um POST, nunca no endereço da API.
 */
import { html, useState } from "../preact.js";
import { api } from "../servicos.js";
import { useCarga, Carregando, ErroCarga } from "../componentes.js";
import { CaixaManter, Marca } from "./entrar.js";
import { avisoDeTroca } from "./regras.js";

export function TelaEsqueci() {
  const [email, setEmail] = useState("");
  const [enviado, setEnviado] = useState(false);
  const [erro, setErro] = useState(null);
  const [enviando, setEnviando] = useState(false);

  async function enviar(e) {
    e.preventDefault();
    setEnviando(true);
    setErro(null);
    try {
      await api.post("/api/escritorio/esqueci", { email });
      setEnviado(true);
    } catch (er) {
      setErro(er.message);
    } finally {
      setEnviando(false);
    }
  }

  // A resposta é a mesma para qualquer e-mail: a tela não diz se ele existe.
  return html`<main class="tela tela-estreita e-entrada">
    <${Marca} />
    <h1 class="titulo-tela">Esqueci minha senha</h1>
    ${enviado
      ? html`<p role="status">Se o e-mail estiver cadastrado, enviamos um link para criar uma senha nova. Ele vale por 1 hora. Se não chegar em alguns minutos, olhe a caixa de spam ou fale com o administrador.</p>`
      : html`<form class="formulario" onSubmit=${enviar}>
          <label class="campo"><span class="campo-rotulo">E-mail</span>
            <input class="entrada" type="email" autocomplete="username" required value=${email} onInput=${(e) => setEmail(e.currentTarget.value)} />
          </label>
          ${erro && html`<p class="erro" role="alert">${erro}</p>`}
          <button class="botao botao-principal" disabled=${enviando}>${enviando ? "Enviando…" : "Enviar link"}</button>
        </form>`}
    <p class="dica"><a href="#/entrar">Voltar para a entrada</a></p>
  </main>`;
}

const TITULO = { convite: "Criar sua senha", redefinicao: "Criar uma senha nova" };
const BOAS_VINDAS = {
  convite: (nome) => `Olá, ${nome}. Crie a senha que você vai usar para entrar no sistema.`,
  redefinicao: (nome) => `Olá, ${nome}. Crie uma senha nova para entrar no sistema.`,
};

/**
 * aoEntrar(sessao): a senha foi criada e a sessão já começou (a mesma
 * resposta do login). conectado: o nome de quem está conectado neste
 * computador, se houver; ao salvar, a sessão passa a ser do dono do link.
 */
export function TelaCriarSenha({ token, conectado = null, aoEntrar }) {
  const consulta = useCarga(() => api.post("/api/escritorio/senha/consultar", { token }), [token]);
  const [senha, setSenha] = useState("");
  const [repetida, setRepetida] = useState("");
  const [manter, setManter] = useState(false);
  const [erro, setErro] = useState(null);
  const [enviando, setEnviando] = useState(false);
  // O link deixou de valer depois que a tela abriu (usado em outra aba, ou venceu).
  const [venceu, setVenceu] = useState(false);

  async function salvar(e) {
    e.preventDefault();
    if (senha !== repetida) return setErro("As duas senhas estão diferentes. Digite de novo.");
    setEnviando(true);
    setErro(null);
    try {
      aoEntrar(await api.post("/api/escritorio/senha", { token, senha, manter }));
    } catch (er) {
      if (er.codigo === "link_invalido") setVenceu(true);
      else setErro(er.campos?.senha ? `Senha: ${er.campos.senha}.` : er.message);
      setEnviando(false);
    }
  }

  const link = consulta.dados;
  let titulo = "Criar senha";
  let conteudo;
  if (venceu || consulta.erro?.codigo === "link_invalido") {
    conteudo = html`<p class="alerta" role="alert">Este link não vale mais. Peça um novo ao administrador ou use "Esqueci minha senha".</p>
      <p class="dica"><a href="#/esqueci">Esqueci minha senha</a> · <a href="#/entrar">Ir para a entrada</a></p>`;
  } else if (consulta.erro) {
    conteudo = html`<${ErroCarga} erro=${consulta.erro} tentarDeNovo=${consulta.recarregar} />`;
  } else if (consulta.carregando || !link) {
    conteudo = html`<${Carregando} />`;
  } else {
    titulo = TITULO[link.finalidade];
    const troca = avisoDeTroca(conectado, link.nome);
    conteudo = html`<p>${BOAS_VINDAS[link.finalidade](link.nome)}</p>
      ${troca && html`<p class="alerta">${troca}</p>`}
      <form class="formulario" onSubmit=${salvar}>
        <label class="campo"><span class="campo-rotulo">Senha nova (mínimo de 10 caracteres)</span>
          <input class="entrada" type="password" autocomplete="new-password" required minlength="10" maxlength="200" value=${senha} onInput=${(e) => setSenha(e.currentTarget.value)} />
        </label>
        <label class="campo"><span class="campo-rotulo">Repita a senha</span>
          <input class="entrada" type="password" autocomplete="new-password" required minlength="10" maxlength="200" value=${repetida} onInput=${(e) => setRepetida(e.currentTarget.value)} />
        </label>
        <${CaixaManter} marcada=${manter} aoMudar=${setManter} />
        ${erro && html`<p class="erro" role="alert">${erro}</p>`}
        <button class="botao botao-principal" disabled=${enviando}>${enviando ? "Salvando…" : "Salvar e entrar"}</button>
      </form>`;
  }

  return html`<main class="tela tela-estreita e-entrada">
    <${Marca} />
    <h1 class="titulo-tela">${titulo}</h1>
    ${conteudo}
  </main>`;
}
