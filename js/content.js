/**
 * content.js | Carrega o conteúdo editável (contato e fotos) do próprio
 * site: /api/site/conteudo, publicado pela tela Site do sistema.
 * Degrada com elegância: se a leitura falhar, mantém os padrões do HTML.
 */
(function () {
  const WA_TEXT = "Olá! Vim pelo site da ATRA SEVEN e gostaria de solicitar um orçamento.";

  document.addEventListener("DOMContentLoaded", init);

  async function init() {
    let content = null;
    try {
      // no-cache: o navegador confere a cada visita e recebe 304 (sem corpo) se nada mudou.
      const r = await fetch("/api/site/conteudo", { cache: "no-cache" });
      if (r.ok) content = await r.json();
    } catch (_) { /* fora do ar — usa os padrões do HTML */ }

    if (content && content.contato) applyContact(content.contato);
    buildCarousel(content && content.apresentacao ? content.apresentacao : []);
    buildServicePanels(content && content.servicos ? content.servicos : {});
  }

  /* ── contato (WhatsApp, e-mail, LinkedIn) ── */
  function applyContact(c) {
    const num = String(c.whatsappNumero || "").replace(/[^0-9]/g, "");
    const waHref = "https://wa.me/" + num + "?text=" + encodeURIComponent(WA_TEXT);
    const wa = document.getElementById("c-whatsapp");
    const waFloat = document.getElementById("wa-float");
    if (wa && num) { wa.href = waHref; if (c.whatsappRotulo) wa.textContent = c.whatsappRotulo; }
    if (waFloat && num) waFloat.href = waHref;

    const em = document.getElementById("c-email");
    if (em && c.email) { em.href = "mailto:" + c.email; em.textContent = c.email; }

    const li = document.getElementById("c-linkedin");
    if (li && c.linkedin) {
      const clean = String(c.linkedin).replace(/^https?:\/\//, "");
      li.href = "https://" + clean;
      li.textContent = clean;
    }
  }

  /* ── carrossel de apresentação (setas + bolinhas + auto-rotação) ── */
  let track = null, cur = 0, pages = 1, autoTimer = null;

  function buildCarousel(photos) {
    track = document.getElementById("pres-track");
    const carousel = document.getElementById("pres-carousel");
    if (!track) return;
    track.innerHTML = "";

    const list = (photos && photos.length) ? photos : [];

    // Sem foto publicada, o carrossel inteiro sai do ar — inclusive setas e
    // bolinhas. Antes eram exibidos 6 placeholders de engrenagem, que faziam
    // a seção parecer inacabada. Nesse caso resta só a descrição e o
    // endereço, que já estão no HTML.
    if (!list.length) {
      if (carousel) carousel.hidden = true;
      stopAuto();
      return;
    }
    if (carousel) carousel.hidden = false;

    list.forEach((p) => {
      const slide = document.createElement("div");
      slide.className = "slide";
      const img = document.createElement("img");
      img.src = p.url; img.alt = p.legenda || "Foto ATRA SEVEN"; img.loading = "lazy";
      if (p.posicao) img.style.objectPosition = p.posicao;
      slide.appendChild(img);
      track.appendChild(slide);
    });
    cur = 0;
    setupControls();
    recalc();
    startAuto();
    window.addEventListener("resize", recalc);
  }

  function metrics() {
    const first = track.children[0];
    const st = getComputedStyle(track);
    const gap = parseFloat(st.columnGap || st.gap || "0") || 0;
    const step = first ? first.getBoundingClientRect().width + gap : 0;
    const view = track.parentElement.getBoundingClientRect().width;
    const ipv = Math.max(1, Math.round(view / (step || 1)));
    return { step, ipv };
  }
  function recalc() {
    if (!track || !track.children.length) return;
    const { ipv } = metrics();
    pages = Math.max(1, track.children.length - ipv + 1);
    if (cur > pages - 1) cur = pages - 1;
    apply();
    buildDots();
  }
  function apply() {
    const { step } = metrics();
    track.style.transform = "translateX(" + (-cur * step) + "px)";
    document.querySelectorAll("#pres-dots .carousel-dot")
      .forEach((d, i) => d.classList.toggle("active", i === cur));
  }
  function go(i) { cur = (i + pages) % pages; apply(); startAuto(); }
  function buildDots() {
    const dots = document.getElementById("pres-dots");
    if (!dots) return;
    dots.innerHTML = "";
    for (let i = 0; i < pages; i++) {
      const d = document.createElement("button");
      d.className = "carousel-dot" + (i === cur ? " active" : "");
      d.setAttribute("aria-label", "Ir para a posição " + (i + 1));
      d.addEventListener("click", () => go(i));
      dots.appendChild(d);
    }
  }
  function setupControls() {
    const prev = document.getElementById("pres-prev");
    const next = document.getElementById("pres-next");
    const car = document.getElementById("pres-carousel");
    if (prev) prev.onclick = () => go(cur - 1);
    if (next) next.onclick = () => go(cur + 1);
    if (car) { car.onmouseenter = stopAuto; car.onmouseleave = startAuto; }
  }
  function startAuto() { stopAuto(); if (pages > 1) autoTimer = setInterval(() => go(cur + 1), 4000); }
  function stopAuto() { if (autoTimer) { clearInterval(autoTimer); autoTimer = null; } }

  /* ── serviços: painel de até 2 fotos por card (acordeão) ── */
  function buildServicePanels(services) {
    document.querySelectorAll(".service-card[data-svc]").forEach((card) => {
      const id = card.getAttribute("data-svc");
      const photos = (services && Array.isArray(services[id])) ? services[id] : [];

      card.querySelector(".svc-photos")?.remove();

      // Sem foto o card não ganha nada: nem painel, nem rótulo. O
      // "Fotos em breve" que ficava aqui dava a mesma impressão de site
      // inacabado que os placeholders do carrossel da seção A EMPRESA.
      if (!photos.length) return;

      // As fotos ficam SEMPRE visíveis. Antes era um acordeão que exigia
      // clicar no card, e o visitante não tinha motivo para descobrir que
      // havia algo escondido ali.
      const panel = document.createElement("div");
      panel.className = "svc-photos";

      const inner = document.createElement("div");
      inner.className = "svc-photos-inner";
      photos.slice(0, 2).forEach((p) => {
        const fig = document.createElement("figure");
        fig.className = "svc-photo";
        const img = document.createElement("img");
        img.src = p.url; img.alt = p.legenda || "Serviço ATRA SEVEN"; img.loading = "lazy";
        if (p.posicao) img.style.objectPosition = p.posicao;
        fig.appendChild(img);
        if (p.legenda) {
          const cap = document.createElement("figcaption");
          cap.textContent = p.legenda;
          fig.appendChild(cap);
        }
        inner.appendChild(fig);
      });
      panel.appendChild(inner);
      card.appendChild(panel);
    });
  }
})();
