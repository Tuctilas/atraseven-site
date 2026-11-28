/**
 * escritorio/site-foto.js | Prepara a foto do site antes do envio, como o
 * ADM antigo: até 2000 px no lado maior, JPEG 0,85 com fundo branco (o
 * JPEG não tem transparência). Só mexe quando precisa; GIF vai como está
 * (pode ser animado). Se o navegador não conseguir ler a imagem, vai o
 * original, e o servidor explica o motivo.
 */
import { dimensoesAlvo } from "../fotos.js";

export const LADO_MAXIMO_SITE = 2000;

/** Precisa reduzir ou converter? Foto grande, arquivo pesado ou PNG pesado. */
export function precisaPreparar({ tipo, bytes, largura, altura }) {
  if (tipo === "image/gif") return false;
  return Math.max(largura, altura) > LADO_MAXIMO_SITE || bytes > 1024 * 1024 || (tipo === "image/png" && bytes > 300 * 1024);
}

/** Só no navegador. Devolve um File pronto para o envio. */
export async function prepararFotoDoSite(arquivo) {
  if (arquivo.type === "image/gif") return arquivo;
  let imagem;
  try {
    imagem = await createImageBitmap(arquivo, { imageOrientation: "from-image" });
  } catch {
    return arquivo;
  }
  if (!precisaPreparar({ tipo: arquivo.type, bytes: arquivo.size, largura: imagem.width, altura: imagem.height })) {
    imagem.close();
    return arquivo;
  }
  const { largura, altura } = dimensoesAlvo(imagem.width, imagem.height, LADO_MAXIMO_SITE);
  const tela = document.createElement("canvas");
  tela.width = largura;
  tela.height = altura;
  const ctx = tela.getContext("2d");
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, largura, altura);
  ctx.drawImage(imagem, 0, 0, largura, altura);
  imagem.close();
  const blob = await new Promise((pronto) => tela.toBlob(pronto, "image/jpeg", 0.85));
  if (!blob) return arquivo;
  return new File([blob], `${(arquivo.name || "foto").replace(/\.[^.]+$/, "")}.jpg`, { type: "image/jpeg" });
}
