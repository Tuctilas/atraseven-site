/**
 * imagem.js | Tipo de uma imagem pelos primeiros bytes. O tipo declarado
 * pelo navegador não é confiável, e SVG fica de fora (executa script).
 * Cada uso decide quais tipos aceita: as fotos dos relatórios (JPEG, PNG
 * e WebP) e as do site (também GIF e AVIF).
 */
export function tipoPelosBytes(b) {
  const ascii = (ini, fim) => String.fromCharCode(...b.slice(ini, fim));
  if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  if (b.length >= 8 && b[0] === 0x89 && ascii(1, 4) === "PNG") return "image/png";
  if (b.length >= 12 && ascii(0, 4) === "RIFF" && ascii(8, 12) === "WEBP") return "image/webp";
  if (b.length >= 6 && (ascii(0, 6) === "GIF87a" || ascii(0, 6) === "GIF89a")) return "image/gif";
  if (b.length >= 12 && ascii(4, 8) === "ftyp" && ["avif", "avis"].includes(ascii(8, 12))) return "image/avif";
  return null;
}
