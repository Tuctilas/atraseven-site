/**
 * escritorio/ui.js | Peças de tela do escritório: página com título e
 * ações, formulário genérico (cadastros), paginação, selo de status, a
 * folha que sobe de baixo e os
 * avisos de seção não liberada e de nada liberado.
 */
import { html, useState, useEffect, useRef } from "../preact.js";
import { ROTULO_STATUS } from "../formato.js";

export function Pagina({ titulo, voltar, acoes, children }) {
  return html`<section class="e-pagina">
    <header class="e-topo">
      ${voltar && html`<a class="e-voltar nao-imprimir" href=${voltar}>‹ Voltar</a>`}
      <h1 class="e-titulo">${titulo}</h1>
      <div class="e-acoes nao-imprimir">${acoes}</div>
    </header>
    ${children}
  </section>`;
}

export const SeloStatus = ({ status }) => html`<span class=${`e-status e-status-${status}`}>${ROTULO_STATUS[status]}</span>`;

/**
 * Folha que sobe do rodapé no celular (no PC, janela no centro), com título,
 * o conteúdo e "Pronto". É um <dialog> nativo: foco preso, Esc e fundo
 * escurecido vêm do navegador. Esc, tocar no fundo e "Pronto" chamam aoFechar.
 */
let contadorDeFolhas = 0;

export function FolhaDeBaixo({ aberta, titulo, aoFechar, children }) {
  const ref = useRef(null);
  useEffect(() => {
    const folha = ref.current;
    if (!folha) return;
    if (aberta && !folha.open) folha.showModal();
    if (!aberta && folha.open) folha.close();
  }, [aberta]);

  const idTitulo = useRef(null);
  if (!idTitulo.current) idTitulo.current = `e-folha-titulo-${++contadorDeFolhas}`;
  const comecouNoFundo = useRef(false);

  // O fundo (::backdrop) conta como clique no próprio <dialog>; o conteúdo
  // fica num <div> por dentro, então clicar nele não fecha. Só fecha se o
  // toque também começou no fundo (arrastar de dentro para fora não fecha).
  return html`<dialog ref=${ref} class="e-folha" aria-labelledby=${idTitulo.current} onClose=${aoFechar}
    onPointerDown=${(e) => { comecouNoFundo.current = e.target === e.currentTarget; }}
    onClick=${(e) => { if (e.target === e.currentTarget && comecouNoFundo.current) aoFechar(); }}>
    <div class="e-folha-corpo">
      <h2 class="e-subtitulo" id=${idTitulo.current}>${titulo}</h2>
      ${children}
      <div class="acoes"><button type="button" class="botao botao-principal" onClick=${aoFechar}>Pronto</button></div>
    </div>
  </dialog>`;
}

/**
 * Formulário dos cadastros. campos: [{ nome, rotulo, tipo?: "texto"|"area"|"senha"|"email"|"select",
 * max?, obrigatorio?, opcoes?: [[valor, rotulo]], sugestoes?: [texto] }].
 * aoSalvar(valores) devolve uma promessa; se falhar, a mensagem (com os
 * campos recusados pela API) aparece no formulário.
 */
export function Formulario({ campos, inicial = {}, aoSalvar, aoCancelar, textoBotao = "Salvar" }) {
  const vazio = Object.fromEntries(campos.map((c) => [c.nome, inicial[c.nome] ?? ""]));
  const [valores, setValores] = useState(vazio);
  const [erro, setErro] = useState(null);
  const [enviando, setEnviando] = useState(false);
  useEffect(() => setValores(vazio), [JSON.stringify(inicial)]);

  async function enviar(e) {
    e.preventDefault();
    setEnviando(true);
    setErro(null);
    try {
      await aoSalvar(valores);
    } catch (er) {
      // O motivo de cada campo recusado aparece com o rótulo do formulário.
      const rotulo = (nome) => (campos.find((c) => c.nome === nome)?.rotulo ?? nome).replace(/ \(.*\)$/, "");
      setErro(er.campos ? Object.entries(er.campos).map(([c, m]) => `${rotulo(c)}: ${m}`).join("; ") : er.message);
    } finally {
      setEnviando(false);
    }
  }

  const mudar = (nome) => (e) => setValores({ ...valores, [nome]: e.currentTarget.value });
  return html`<form class="e-form" onSubmit=${enviar}>
    ${campos.map((c) => {
      const comum = { id: `campo-${c.nome}`, class: "entrada", value: valores[c.nome], required: c.obrigatorio, maxlength: c.max, onInput: mudar(c.nome) };
      let entrada;
      if (c.tipo === "area") entrada = html`<textarea rows="3" ...${comum}></textarea>`;
      else if (c.tipo === "select")
        entrada = html`<select ...${comum} onChange=${mudar(c.nome)}>
          ${c.opcoes.map(([v, r]) => html`<option value=${v}>${r}</option>`)}
        </select>`;
      else {
        const tipo = { senha: "password", email: "email" }[c.tipo] ?? "text";
        entrada = html`<input type=${tipo} list=${c.sugestoes ? `lista-${c.nome}` : undefined} autocomplete=${c.tipo === "senha" ? "new-password" : "off"} ...${comum} />
          ${c.sugestoes && html`<datalist id=${`lista-${c.nome}`}>${c.sugestoes.map((s) => html`<option value=${s} />`)}</datalist>`}`;
      }
      return html`<label class="campo" key=${c.nome}><span class="campo-rotulo">${c.rotulo}${c.obrigatorio ? " *" : ""}</span>${entrada}</label>`;
    })}
    ${erro && html`<p class="erro" role="alert">${erro}</p>`}
    <div class="acoes">
      ${aoCancelar && html`<button type="button" class="botao" onClick=${aoCancelar}>Cancelar</button>`}
      <button class="botao botao-principal" disabled=${enviando}>${enviando ? "Salvando…" : textoBotao}</button>
    </div>
  </form>`;
}

/** "Página 2 de 5" com Anterior/Próxima. hashDaPagina(n) devolve o endereço. */
export function Paginacao({ pagina, total, porPagina, hashDaPagina }) {
  const paginas = Math.max(1, Math.ceil(total / porPagina));
  if (paginas === 1) return null;
  return html`<nav class="e-paginacao" aria-label="Páginas">
    ${pagina > 1 ? html`<a class="botao botao-pequeno" href=${hashDaPagina(pagina - 1)}>‹ Anterior</a>` : html`<span></span>`}
    <span>Página ${pagina} de ${paginas} · ${total} no total</span>
    ${pagina < paginas ? html`<a class="botao botao-pequeno" href=${hashDaPagina(pagina + 1)}>Próxima ›</a>` : html`<span></span>`}
  </nav>`;
}

/**
 * Seção que não foi liberada para esta pessoa, aberta pelo endereço (digitado
 * ou favorito). inicial: o módulo da tela inicial dela ({ chave, rotulo }).
 */
export function SemPermissao({ inicial }) {
  return html`<${Pagina} titulo="Sem permissão">
    <p>Esta parte do sistema não foi liberada para você. Fale com o administrador.</p>
    ${inicial && html`<p><a class="botao" href=${`#/${inicial.chave}`}>Ir para ${inicial.rotulo}</a></p>`}
  <//>`;
}

/** Pessoa da equipe sem nenhum módulo liberado: o menu fica vazio, e a tela explica. */
export function NadaLiberado() {
  return html`<${Pagina} titulo="Escritório">
    <p>Nenhuma parte do sistema foi liberada para você ainda. Fale com o administrador.</p>
  <//>`;
}
