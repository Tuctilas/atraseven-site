/**
 * permissoes.js | O que este tablet pode fazer (vem de GET /api/sessao).
 * Sem definição, ou com a chave ausente, tudo vale (sessão antiga). Quem
 * barra de verdade é o servidor; aqui só se esconde o que não adianta tentar.
 */
let atuais = null;

export function definirPermissoes(p) {
  atuais = p && typeof p === "object" ? p : null;
}

export function pode(chave) {
  if (!atuais || !Object.hasOwn(atuais, chave)) return true;
  return atuais[chave] !== false;
}
