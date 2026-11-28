/**
 * cripto.js | Tokens, hash e senhas com WebCrypto. Funciona igual no
 * runtime da Cloudflare e no Node 20+ (globalThis.crypto).
 */

const codificador = new TextEncoder();

// O Workers recusa PBKDF2 acima de 100 000 iterações.
export const ITERACOES_PBKDF2 = 100000;

export const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");

const deHex = (texto) => new Uint8Array(texto.match(/../g).map((par) => parseInt(par, 16)));

export function gerarToken() {
  return hex(crypto.getRandomValues(new Uint8Array(32)));
}

export async function sha256Hex(texto) {
  return hex(await crypto.subtle.digest("SHA-256", codificador.encode(texto)));
}

export async function derivar(senha, saltHex) {
  const chave = await crypto.subtle.importKey("raw", codificador.encode(senha), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", hash: "SHA-256", salt: deHex(saltHex), iterations: ITERACOES_PBKDF2 },
    chave,
    256
  );
  return hex(bits);
}

export async function hashSenha(senha) {
  const salt = hex(crypto.getRandomValues(new Uint8Array(16)));
  return { hash: await derivar(senha, salt), salt };
}

function iguaisEmTempoConstante(a, b) {
  if (a.length !== b.length) return false;
  let diferenca = 0;
  for (let i = 0; i < a.length; i++) diferenca |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diferenca === 0;
}

export async function conferirSenha(senha, hash, salt) {
  return iguaisEmTempoConstante(await derivar(senha, salt), hash);
}

export function gerarCodigo6() {
  const n = crypto.getRandomValues(new Uint32Array(1))[0] % 1000000;
  return String(n).padStart(6, "0");
}
