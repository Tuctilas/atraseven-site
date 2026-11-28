/**
 * validar.js | Validação dos campos que chegam no corpo das requisições.
 * Todo erro vira 400 com { campos: { <campo>: <motivo> } }.
 */
import { ErroHttp } from "./http.js";
import { problemaDaSenha } from "./senha-regras.js";

export function erroCampo(campo, motivo) {
  return new ErroHttp(400, "Dados inválidos.", { campos: { [campo]: motivo } });
}

const vazio = (v) => v === undefined || v === null || (typeof v === "string" && v.trim() === "");

export const presente = (dados, campo) => Object.hasOwn(dados, campo);

export function texto(dados, campo, { obrigatorio = false, max = 200 } = {}) {
  const v = dados[campo];
  if (vazio(v)) {
    if (obrigatorio) throw erroCampo(campo, "obrigatório");
    return null;
  }
  if (typeof v !== "string") throw erroCampo(campo, "deve ser texto");
  const t = v.trim();
  if (t.length > max) throw erroCampo(campo, `máximo de ${max} caracteres`);
  return t;
}

/** Lê vários campos de texto. regras = { campo: { obrigatorio, max } }. */
export function textos(dados, regras, { parcial = false } = {}) {
  const valores = {};
  for (const [campo, regra] of Object.entries(regras)) {
    if (parcial && !presente(dados, campo)) continue;
    valores[campo] = texto(dados, campo, regra);
  }
  return valores;
}

export function numero(dados, campo, { obrigatorio = false, min = -1e9, max = 1e9, inteiro = false, passo = null } = {}) {
  const v = dados[campo];
  if (vazio(v)) {
    if (obrigatorio) throw erroCampo(campo, "obrigatório");
    return null;
  }
  if (typeof v !== "number" || !Number.isFinite(v)) throw erroCampo(campo, "deve ser número");
  if (inteiro && !Number.isInteger(v)) throw erroCampo(campo, "deve ser número inteiro");
  if (v < min || v > max) throw erroCampo(campo, `deve estar entre ${min} e ${max}`);
  if (passo !== null && Math.abs(v / passo - Math.round(v / passo)) > 1e-9) {
    throw erroCampo(campo, `deve ser múltiplo de ${passo}`);
  }
  return v;
}

export function opcao(dados, campo, opcoes, { obrigatorio = false } = {}) {
  const v = dados[campo];
  if (vazio(v)) {
    if (obrigatorio) throw erroCampo(campo, "obrigatório");
    return null;
  }
  if (!opcoes.includes(v)) throw erroCampo(campo, `deve ser um de: ${opcoes.join(", ")}`);
  return v;
}

/** Senha nova do escritório (admin trocando, ou a pessoa pelo link): de 10 a 200 caracteres. */
/**
 * Senha de 10 a 200 caracteres e difícil de adivinhar (regra em senha-regras.js).
 * email: o do dono da senha, quando se sabe (convite, esqueci, troca pelo admin).
 */
export function senhaValida(dados, email = "") {
  const problema = problemaDaSenha(dados.senha, email);
  if (problema) throw erroCampo("senha", problema);
  return dados.senha;
}

export function booleano(dados, campo) {
  const v = dados[campo];
  if (typeof v !== "boolean") throw erroCampo(campo, "deve ser verdadeiro ou falso");
  return v;
}

export function dataIso(dados, campo, { obrigatorio = false } = {}) {
  const v = dados[campo];
  if (vazio(v)) {
    if (obrigatorio) throw erroCampo(campo, "obrigatório");
    return null;
  }
  const valida =
    typeof v === "string" &&
    /^\d{4}-\d{2}-\d{2}$/.test(v) &&
    !Number.isNaN(Date.parse(`${v}T00:00:00Z`)) &&
    new Date(`${v}T00:00:00Z`).toISOString().slice(0, 10) === v;
  if (!valida) throw erroCampo(campo, "data inválida (use AAAA-MM-DD)");
  return v;
}

/** Parâmetro :id da URL. Qualquer coisa que não seja inteiro positivo é 404. */
export function idDaRota(valor) {
  if (!/^[1-9]\d{0,9}$/.test(String(valor))) throw new ErroHttp(404, "Não encontrado.");
  return Number(valor);
}

/** ?pagina= da URL: inteiro de 1 a 100 000; qualquer outra coisa vira 1. */
export function pagina(url) {
  const n = Number.parseInt(url.searchParams.get("pagina") || "1", 10);
  return Number.isInteger(n) && n >= 1 && n <= 100000 ? n : 1;
}

/**
 * id_local: identificador que o tablet gera para cada criação (um UUID).
 * Opcional; quando vem, o reenvio da mesma criação não duplica nada.
 */
export function idLocal(dados) {
  const v = dados.id_local;
  if (vazio(v)) return null;
  if (typeof v !== "string" || !/^[A-Za-z0-9-]{8,64}$/.test(v)) {
    throw erroCampo("id_local", "use de 8 a 64 letras, números ou hífens (ex.: um UUID)");
  }
  return v;
}

export function exigirAlgo(valores) {
  if (Object.keys(valores).length === 0) throw new ErroHttp(400, "Nada para salvar.");
  return valores;
}
