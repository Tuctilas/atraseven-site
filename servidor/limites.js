/**
 * limites.js | Contagem de tentativas por chave (ex.: "login-ip:1.2.3.4")
 * numa janela de tempo, guardada no D1 — vale para todas as instâncias.
 */
import { agoraIso } from "./http.js";

export async function estaBloqueado(env, chave, maximo, janelaMs) {
  const t = await env.DB.prepare("SELECT janela_inicio, contagem FROM tentativas WHERE chave = ?").bind(chave).first();
  if (!t) return false;
  if (Date.parse(t.janela_inicio) + janelaMs <= Date.now()) return false;
  return t.contagem >= maximo;
}

export async function registrarTentativa(env, chave, janelaMs) {
  const limite = new Date(Date.now() - janelaMs).toISOString();
  // No SQLite, todas as expressões do SET leem os valores ANTIGOS da linha.
  await env.DB.prepare(
    `INSERT INTO tentativas (chave, janela_inicio, contagem) VALUES (?1, ?2, 1)
     ON CONFLICT(chave) DO UPDATE SET
       contagem      = CASE WHEN janela_inicio <= ?3 THEN 1  ELSE contagem + 1 END,
       janela_inicio = CASE WHEN janela_inicio <= ?3 THEN ?2 ELSE janela_inicio END`
  ).bind(chave, agoraIso(), limite).run();
}

export async function limparTentativas(env, chave) {
  await env.DB.prepare("DELETE FROM tentativas WHERE chave = ?").bind(chave).run();
}
