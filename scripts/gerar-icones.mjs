/**
 * gerar-icones.mjs | Gera os ícones PNG do app (192 e 512 px) com a
 * engrenagem branca da marca sobre o verde, desenhada com a mesma
 * geometria do favicon.svg. Sem dependências: rasteriza com 4×4 amostras
 * por pixel (bordas suaves) e grava o PNG com o zlib do Node.
 *
 *   node scripts/gerar-icones.mjs     (só precisa rodar de novo se o desenho mudar)
 *
 * Fundo verde em toda a área ("maskable"): o Android recorta no formato
 * dele. A engrenagem ocupa 64% do lado, dentro da zona segura de 80%.
 */
import { writeFile, mkdir } from "fs/promises";
import { deflateSync } from "zlib";
import path from "path";
import { fileURLToPath } from "url";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const VERDE = [0x16, 0x8a, 0x63];
const BRANCO = [0xff, 0xff, 0xff];

// Geometria do favicon.svg (caixa 40×40, engrenagem escalada 0,8 no centro).
const ESCALA = 0.8;
const DENTES_RETOS = [[18, 4, 22, 8], [18, 32, 22, 36], [4, 18, 8, 22], [32, 18, 36, 22]];
const DENTES_DIAGONAIS = [[9.88, 9.88], [30.12, 30.12], [9.88, 30.12], [30.12, 9.88]];

function naEngrenagem(x, y) {
  // Desfaz a escala: ponto no sistema original do favicon.
  const px = 20 + (x - 20) / ESCALA;
  const py = 20 + (y - 20) / ESCALA;
  const r = Math.hypot(px - 20, py - 20);
  if (r <= 8 && r >= 4) return true;
  if (DENTES_RETOS.some(([x1, y1, x2, y2]) => px >= x1 && px <= x2 && py >= y1 && py <= y2)) return true;
  return DENTES_DIAGONAIS.some(([cx, cy]) => Math.abs(px - cx) + Math.abs(py - cy) <= 2.83);
}

function pixels(tamanho) {
  const linhas = [];
  const N = 4;
  for (let y = 0; y < tamanho; y++) {
    const linha = Buffer.alloc(1 + tamanho * 3); // 1º byte: filtro 0
    for (let x = 0; x < tamanho; x++) {
      let dentro = 0;
      for (let sy = 0; sy < N; sy++) {
        for (let sx = 0; sx < N; sx++) {
          const fx = ((x + (sx + 0.5) / N) / tamanho) * 40;
          const fy = ((y + (sy + 0.5) / N) / tamanho) * 40;
          if (naEngrenagem(fx, fy)) dentro++;
        }
      }
      const a = dentro / (N * N);
      for (let c = 0; c < 3; c++) linha[1 + x * 3 + c] = Math.round(VERDE[c] * (1 - a) + BRANCO[c] * a);
    }
    linhas.push(linha);
  }
  return Buffer.concat(linhas);
}

const TABELA_CRC = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc32(buf) {
  let c = 0xffffffff;
  for (const b of buf) c = TABELA_CRC[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function bloco(tipo, dados) {
  const tamanho = Buffer.alloc(4);
  tamanho.writeUInt32BE(dados.length);
  const corpo = Buffer.concat([Buffer.from(tipo, "ascii"), dados]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(corpo));
  return Buffer.concat([tamanho, corpo, crc]);
}
function png(tamanho) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(tamanho, 0);
  ihdr.writeUInt32BE(tamanho, 4);
  ihdr[8] = 8; // 8 bits por canal
  ihdr[9] = 2; // RGB
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    bloco("IHDR", ihdr),
    bloco("IDAT", deflateSync(pixels(tamanho), { level: 9 })),
    bloco("IEND", Buffer.alloc(0)),
  ]);
}

const destino = path.join(ROOT, "sistema", "icones");
await mkdir(destino, { recursive: true });
for (const tamanho of [192, 512]) {
  await writeFile(path.join(destino, `icone-${tamanho}.png`), png(tamanho));
  console.log(`+ sistema/icones/icone-${tamanho}.png`);
}
