/**
 * app.js | Provisório: só confirma que Preact + htm carregam sem build.
 */
import { html, render } from "./preact.js";

const raiz = document.getElementById("app");
raiz.textContent = ""; // tira o "Carregando…" do HTML: o Preact não apaga o que não criou
render(html`<main class="tela tela-estreita"><h1 class="titulo-tela">Relatórios</h1><p>App do tablet em construção.</p></main>`, raiz);
