/**
 * tema.js | Troca do modo escuro no sistema. O tema inicial é posto antes da
 * pintura por tema-inicial.js; aqui ficam a leitura do tema atual, a troca
 * (com a escolha guardada em localStorage["tema"], a mesma chave do site) e o
 * botão usado no menu do escritório e na tela de início do tablet.
 */
import { html, useState, useEffect } from "./preact.js";

const CHAVE = "tema";

/** "claro" ou "escuro", lido do data-tema que o tema-inicial.js pôs no <html>. */
export function temaAtual() {
  return document.documentElement.dataset.tema === "escuro" ? "escuro" : "claro";
}

/** Inverte o tema, guarda a escolha e avisa quem estiver ouvindo (o evento "atra-tema"). */
export function trocarTema() {
  const novo = temaAtual() === "escuro" ? "claro" : "escuro";
  try {
    window.localStorage.setItem(CHAVE, novo);
  } catch (e) {
    // Sem guardar: o tema vale só até fechar a página.
  }
  document.documentElement.dataset.tema = novo;
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute("content", novo === "escuro" ? "#0f1513" : "#168a63");
  window.dispatchEvent(new Event("atra-tema"));
  return novo;
}

/** Botão de texto "Modo escuro" / "Modo claro" (o rótulo é o que o clique vai ligar). */
export function BotaoTema({ classe = "botao-link" }) {
  const [tema, setTema] = useState(temaAtual());
  useEffect(() => {
    const atualizar = () => setTema(temaAtual());
    window.addEventListener("atra-tema", atualizar);
    atualizar();
    return () => window.removeEventListener("atra-tema", atualizar);
  }, []);
  return html`<button type="button" class=${classe} aria-pressed=${tema === "escuro" ? "true" : "false"} onClick=${trocarTema}>
    ${tema === "escuro" ? "Modo claro" : "Modo escuro"}
  </button>`;
}
