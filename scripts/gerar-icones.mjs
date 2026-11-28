/**
 * gerar-icones.mjs | Gera as imagens da marca a partir do símbolo da logo
 * (sistema/icones/logo-marca.svg: o A verde com a engrenagem cinza):
 *   favicon.svg                    símbolo branco sobre o quadrado verde (aba e Google)
 *   img/logo-marca.svg             cópia do símbolo para o topo do site
 *   img/logo-marca-escuro.svg      o mesmo símbolo com a engrenagem mais clara (topo no modo escuro; cópia em sistema/icones/)
 *   sistema/icones/icone-192.png   ícone do app: fundo verde em toda a área
 *   sistema/icones/icone-512.png     ("maskable": o Android recorta no formato dele)
 *   img/logo.png                   512×512, símbolo colorido sobre branco (dados para o Google)
 *   img/compartilhar.png           1200×630, a prévia do link no WhatsApp e no LinkedIn
 * Os PNG são capturados no Edge já instalado (Playwright, channel "msedge"):
 * nenhum navegador é baixado. Com internet, a prévia usa as fontes do site
 * (Google Fonts); sem internet, cai nas fontes condensadas do sistema.
 *
 *   npm run sistema:icones     (só precisa rodar de novo se a logo mudar)
 */
import { readFile, writeFile, mkdir, copyFile } from "fs/promises";
import path from "path";
import { fileURLToPath } from "url";
import { chromium } from "@playwright/test";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const FONTE = path.join(ROOT, "sistema", "icones", "logo-marca.svg");
const VERDE = "#168a63";

const svg = await readFile(FONTE, "utf8");
const caixa = svg.match(/viewBox="0 0 ([\d.]+) ([\d.]+)"/);
if (!caixa) throw new Error('logo-marca.svg precisa de viewBox="0 0 <largura> <altura>".');
const LARGURA = Number(caixa[1]);
const ALTURA = Number(caixa[2]);
const CAMINHOS = [...svg.matchAll(/<path\b[^>]*\sd="([^"]+)"/g)].map((m) => m[1]);
if (CAMINHOS.length === 0) throw new Error("logo-marca.svg sem <path>.");
const SVG_EMBUTIDO = `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`;
const arred = (n) => Number(n.toFixed(4));

/** O símbolo em branco, centralizado num quadrado de `lado`, com a largura = `fracao` do lado. */
function simboloBranco(lado, fracao) {
  const escala = (lado * fracao) / LARGURA;
  const dx = (lado - LARGURA * escala) / 2;
  const dy = (lado - ALTURA * escala) / 2;
  const caminhos = CAMINHOS.map((d) => `<path d="${d}"/>`).join("");
  return `<g transform="translate(${arred(dx)} ${arred(dy)}) scale(${arred(escala)})" fill="#ffffff" fill-rule="evenodd">${caminhos}</g>`;
}

const favicon = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40" role="img" aria-label="ATRA SEVEN">
  <!-- Ícone da aba e do resultado do Google: o símbolo da logo (o A com a
       engrenagem) em branco sobre o verde ATRA SEVEN. Gerado por
       scripts/gerar-icones.mjs a partir de sistema/icones/logo-marca.svg. -->
  <rect width="40" height="40" rx="9" fill="${VERDE}"/>
  ${simboloBranco(40, 0.8)}
</svg>
`;

const paginaIcone = (lado) => `<!doctype html><html><body style="margin:0">
<svg xmlns="http://www.w3.org/2000/svg" width="${lado}" height="${lado}" viewBox="0 0 ${lado} ${lado}" style="display:block">
  <rect width="${lado}" height="${lado}" fill="${VERDE}"/>${simboloBranco(lado, 0.58)}
</svg></body></html>`;

const paginaLogo = `<!doctype html><html><body style="margin:0;width:512px;height:512px;display:flex;align-items:center;justify-content:center;background:#fff">
<img src="${SVG_EMBUTIDO}" width="432" alt="">
</body></html>`;

const paginaPrevia = `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8">
<link href="https://fonts.googleapis.com/css2?family=Bebas+Neue&family=Barlow+Condensed:wght@600&display=block" rel="stylesheet">
<style>
  body { margin: 0; box-sizing: border-box; width: 1200px; height: 630px; display: flex; align-items: center; gap: 64px;
         padding: 0 96px; background: #fff; border-bottom: 20px solid ${VERDE}; }
  img { width: 330px; flex: none; }
  h1 { margin: 0; font: 156px/0.9 "Bebas Neue", "Arial Narrow", Impact, sans-serif; letter-spacing: 0.04em; color: #161a1c; }
  h1 span { color: ${VERDE}; }
  p { margin: 20px 0 0; font: 600 46px/1.15 "Barlow Condensed", "Arial Narrow", sans-serif; color: #5f6b66; }
</style></head><body>
<img src="${SVG_EMBUTIDO}" alt="">
<div><h1>ATRA <span>SEVEN</span></h1><p>Assistência técnica em redutores<br>e acoplamentos</p></div>
</body></html>`;

async function capturar(navegador, html, largura, altura, destino) {
  const pagina = await navegador.newPage({ viewport: { width: largura, height: altura }, deviceScaleFactor: 1 });
  // Sem internet a folha de fontes falha: a página segue com as fontes do sistema.
  await pagina.setContent(html, { waitUntil: "networkidle" }).catch(() => console.warn("! As fontes do site não carregaram (sem internet?): a imagem saiu com as fontes do sistema. Rode de novo com internet."));
  await pagina.evaluate(() => document.fonts.ready);
  await mkdir(path.dirname(destino), { recursive: true });
  await pagina.screenshot({ path: destino, clip: { x: 0, y: 0, width: largura, height: altura } });
  await pagina.close();
  console.log(`+ ${path.relative(ROOT, destino)}`);
}

await writeFile(path.join(ROOT, "favicon.svg"), favicon);
console.log("+ favicon.svg");
await mkdir(path.join(ROOT, "img"), { recursive: true });
await copyFile(FONTE, path.join(ROOT, "img", "logo-marca.svg"));
console.log(`+ ${path.join("img", "logo-marca.svg")}`);
// Modo escuro: a engrenagem cinza (#656666) some no fundo escuro, então clareia; o verde fica igual.
if (!svg.includes("#656666")) throw new Error("logo-marca.svg sem a engrenagem #656666: não dá para gerar a versão escura.");
await writeFile(path.join(ROOT, "img", "logo-marca-escuro.svg"), svg.replaceAll("#656666", "#b4b6b6"));
console.log(`+ ${path.join("img", "logo-marca-escuro.svg")}`);
// O sistema (/sistema) usa a mesma versão escura na marca d'água e nas telas de entrada.
await writeFile(path.join(ROOT, "sistema", "icones", "logo-marca-escuro.svg"), svg.replaceAll("#656666", "#b4b6b6"));
console.log(`+ ${path.join("sistema", "icones", "logo-marca-escuro.svg")}`);

let navegador;
try {
  navegador = await chromium.launch({ channel: "msedge" });
} catch {
  console.error("Não consegui abrir o Microsoft Edge (Playwright, channel msedge). Ele precisa estar instalado neste PC.");
  process.exit(1);
}
try {
  for (const lado of [192, 512]) {
    await capturar(navegador, paginaIcone(lado), lado, lado, path.join(ROOT, "sistema", "icones", `icone-${lado}.png`));
  }
  await capturar(navegador, paginaLogo, 512, 512, path.join(ROOT, "img", "logo.png"));
  await capturar(navegador, paginaPrevia, 1200, 630, path.join(ROOT, "img", "compartilhar.png"));
} finally {
  await navegador.close();
}
