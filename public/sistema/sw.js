/**
 * sw.js | Service worker do app do tablet. Só cuida dos arquivos
 * estáticos de /sistema/ (nunca da /api): busca na rede primeiro e guarda
 * uma cópia; sem rede, serve a cópia. Assim uma versão nova chega sempre
 * que há internet, sem precisar trocar o número da versão a cada deploy.
 * Ter um fetch handler é também o que deixa o app "instalável".
 */
const CACHE = "atra-sistema-v1";

self.addEventListener("install", () => self.skipWaiting());

self.addEventListener("activate", (evento) => {
  evento.waitUntil(
    caches
      .keys()
      .then((nomes) => Promise.all(nomes.filter((n) => n !== CACHE).map((n) => caches.delete(n))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (evento) => {
  const { request } = evento;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin || !url.pathname.startsWith("/sistema/")) return;

  evento.respondWith(
    fetch(request)
      .then((resposta) => {
        if (resposta.ok) {
          const copia = resposta.clone();
          caches.open(CACHE).then((cache) => cache.put(request, copia));
        }
        return resposta;
      })
      .catch(() =>
        caches
          .match(request, { ignoreSearch: true })
          // A página do app serve de reserva só para navegação; um script ou
          // estilo que falta continua faltando (HTML no lugar de JS quebraria).
          .then((guardada) => guardada || (request.mode === "navigate" ? caches.match("/sistema/") : Response.error()))
      )
  );
});
