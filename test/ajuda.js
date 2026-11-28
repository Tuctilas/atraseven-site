/**
 * ajuda.js | Auxiliares dos testes da API: chamam handle() direto, com os
 * bindings locais do D1/R2.
 */
import { env, createExecutionContext, waitOnExecutionContext } from "cloudflare:test";
import { handle } from "../servidor/app.js";
import { hashSenha } from "../servidor/cripto.js";

export const BASE = "https://teste.local";

/**
 * base: o endereço do pedido (padrão: BASE). ambiente: outro env no lugar do
 * dos testes (ex.: sem a chave do Resend, Object.create(env, { RESEND_API_KEY:
 * { value: undefined } }), ou com HOSTS_DA_API preenchido). O que a rota deixa
 * para depois da resposta (waitUntil) termina antes de voltar daqui.
 */
export async function chamar(metodo, caminho, { corpo, cookie, tecnico, cabecalhos = {}, form, base = BASE, ambiente = env } = {}) {
  const h = new Headers(cabecalhos);
  if (metodo !== "GET" && !h.has("Origin")) h.set("Origin", base);
  if (cookie) h.set("Cookie", cookie);
  if (tecnico) h.set("X-Tecnico", String(tecnico));
  let body;
  if (form) {
    body = form;
  } else if (corpo !== undefined) {
    h.set("Content-Type", "application/json");
    body = typeof corpo === "string" ? corpo : JSON.stringify(corpo);
  }
  const execucao = createExecutionContext();
  const res = await handle(new Request(base + caminho, { method: metodo, headers: h, body }), ambiente, execucao);
  await waitOnExecutionContext(execucao);
  const tipo = res.headers.get("Content-Type") || "";
  const dados = tipo.includes("application/json") ? await res.json() : null;
  return { status: res.status, dados, res };
}

export function cookieDe(res) {
  const valor = res.headers.get("Set-Cookie");
  return valor ? valor.split(";")[0] : null;
}

/** Por padrão o usuário dos testes é admin (pode tudo no escritório); use papel: "equipe" para o acesso restrito. */
export async function criarUsuario({ nome = "Ana Escritório", email = "ana@atraseven.com.br", senha = "senha-forte-123", ativo = true, papel = "admin" } = {}) {
  const { hash, salt } = await hashSenha(senha);
  const linha = await env.DB.prepare(
    "INSERT INTO usuarios_escritorio (nome, email, senha_hash, senha_salt, ativo, papel, criado_em) VALUES (?, ?, ?, ?, ?, ?, ?) RETURNING id"
  ).bind(nome, email, hash, salt, ativo ? 1 : 0, papel, new Date().toISOString()).first();
  return { id: linha.id, email, senha };
}

export async function entrarEscritorio(opcoes) {
  const usuario = await criarUsuario(opcoes);
  const { res } = await chamar("POST", "/api/escritorio/login", { corpo: { email: usuario.email, senha: usuario.senha } });
  return { ...usuario, cookie: cookieDe(res) };
}

export async function criarTecnico(nome = "João Técnico", ativo = true) {
  const linha = await env.DB.prepare("INSERT INTO tecnicos (nome, ativo, criado_em) VALUES (?, ?, ?) RETURNING id")
    .bind(nome, ativo ? 1 : 0, new Date().toISOString()).first();
  return linha.id;
}

export async function ativarTablet(cookieEscritorio, nome = "Tablet 1") {
  const { dados } = await chamar("POST", "/api/tablets/codigo", { corpo: { nome }, cookie: cookieEscritorio });
  const { res } = await chamar("POST", "/api/tablets/ativar", { corpo: { codigo: dados.codigo } });
  return cookieDe(res);
}
