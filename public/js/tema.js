/**
 * js/tema.js | Modo escuro do site.
 * Põe data-tema="claro" ou "escuro" no <html> ANTES da primeira pintura (por
 * isso é carregado no <head>, sem defer). Sem escolha guardada, segue o tema do
 * aparelho e acompanha quando ele muda; o botão #nav-tema do topo troca o tema
 * e guarda a escolha em localStorage["tema"].
 */
(function () {
  var CHAVE = "tema";
  var consulta = window.matchMedia ? window.matchMedia("(prefers-color-scheme: dark)") : null;

  // O localStorage pode falhar (modo privado de alguns navegadores): nunca quebra a página.
  function lerEscolha() {
    try {
      var v = window.localStorage.getItem(CHAVE);
      return v === "claro" || v === "escuro" ? v : null;
    } catch (e) {
      return null;
    }
  }
  function guardarEscolha(tema) {
    try { window.localStorage.setItem(CHAVE, tema); } catch (e) { /* sem guardar: vale só nesta visita */ }
  }
  function temaAtual() {
    return lerEscolha() || (consulta && consulta.matches ? "escuro" : "claro");
  }

  function aplicar(tema) {
    document.documentElement.dataset.tema = tema;
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute("content", tema === "escuro" ? "#0f1513" : "#168a63");
    var botao = document.getElementById("nav-tema");
    if (botao) {
      var rotulo = tema === "escuro" ? "Ativar modo claro" : "Ativar modo escuro";
      botao.setAttribute("aria-pressed", tema === "escuro" ? "true" : "false");
      botao.setAttribute("aria-label", rotulo);
      botao.setAttribute("title", rotulo);
    }
  }

  aplicar(temaAtual());

  function ligar() {
    var botao = document.getElementById("nav-tema");
    if (botao) {
      botao.addEventListener("click", function () {
        var novo = document.documentElement.dataset.tema === "escuro" ? "claro" : "escuro";
        guardarEscolha(novo);
        aplicar(novo);
      });
    }
    aplicar(document.documentElement.dataset.tema); // atualiza o rótulo do botão
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", ligar);
  else ligar();

  // Sem escolha guardada, acompanha a troca de tema do aparelho.
  if (consulta) {
    var aoMudar = function () { if (!lerEscolha()) aplicar(temaAtual()); };
    if (consulta.addEventListener) consulta.addEventListener("change", aoMudar);
    else if (consulta.addListener) consulta.addListener(aoMudar);
  }
})();
