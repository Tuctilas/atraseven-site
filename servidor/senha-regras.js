/**
 * senha-regras.js | Regras de senha do escritório: tamanho (de 10 a 200
 * caracteres) e senhas fáceis de adivinhar. Sem banco: serve para a
 * criação e a troca de senha pelo admin (rotas/usuarios.js) e para a
 * senha por e-mail.
 */

export const SENHA_MIN = 10;
export const SENHA_MAX = 200;
export const SENHA_CURTA = "mínimo de 10 caracteres";
export const SENHA_LONGA = "máximo de 200 caracteres";
export const SENHA_FACIL = "fácil de adivinhar: evite o nome da empresa, o seu e-mail, palavras como senha e sequências como 123456";
const SEQUENCIAS = ["123456", "senha", "password", "qwerty", "abcdef"];

/**
 * A senha é fácil de adivinhar? Compara em minúsculas e sem espaços: contém o
 * nome da empresa, a parte do e-mail antes do @ (com 4 letras ou mais) ou uma
 * sequência óbvia, ou é um caractere só repetido.
 */
export function senhaFraca(senha, email = "") {
  const s = String(senha).toLowerCase().replace(/\s+/g, "");
  if (s === "") return true; // só espaços (inclusive os não separáveis)
  if (s.includes("atraseven")) return true;
  const usuario = String(email).toLowerCase().split("@")[0].replace(/\s+/g, "");
  if (usuario.length >= 4 && s.includes(usuario)) return true;
  if (SEQUENCIAS.some((sequencia) => s.includes(sequencia))) return true;
  return /^(.)\1*$/u.test(s);
}

/** A regra inteira: o motivo pelo qual a senha não serve (texto para campos.senha), ou null se ela serve. */
export function problemaDaSenha(senha, email) {
  if (typeof senha !== "string" || senha.length < SENHA_MIN) return SENHA_CURTA;
  if (senha.length > SENHA_MAX) return SENHA_LONGA;
  if (senhaFraca(senha, email)) return SENHA_FACIL;
  return null;
}
