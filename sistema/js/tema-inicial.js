/**
 * tema-inicial.js | Modo escuro do sistema, parte que roda ANTES da pintura.
 * Script clássico (sem type="module" e sem defer), carregado no <head>: assim
 * a tela já nasce no tema certo, sem piscar. Mesma chave do site
 * (localStorage["tema"], "claro" ou "escuro"), então a escolha vale para os dois.
 * Sem escolha guardada, segue o tema do aparelho e acompanha quando ele muda.
 * A troca pelo botão fica em tema.js.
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

  function aplicar(tema) {
    document.documentElement.dataset.tema = tema;
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute("content", tema === "escuro" ? "#0f1513" : "#168a63");
    // Avisa o botão (tema.js) para ele atualizar o rótulo.
    try { window.dispatchEvent(new Event("atra-tema")); } catch (e) { /* navegador antigo: o botão atualiza no próximo clique */ }
  }

  function temaDoAparelho() {
    return consulta && consulta.matches ? "escuro" : "claro";
  }

  aplicar(lerEscolha() || temaDoAparelho());

  if (consulta) {
    var aoMudar = function () { if (!lerEscolha()) aplicar(temaDoAparelho()); };
    if (consulta.addEventListener) consulta.addEventListener("change", aoMudar);
    else if (consulta.addListener) consulta.addListener(aoMudar);
  }
})();
