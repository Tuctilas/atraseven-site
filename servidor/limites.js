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

/**
 * Conta a tentativa ANTES de verificar e devolve a contagem nova. Como o
 * incremento é atômico no banco, N tentativas simultâneas recebem N
 * contagens distintas e só as que passam do máximo são barradas.
 */
export async function registrarTentativa(env, chave, janelaMs) {
  const limite = new Date(Date.now() - janelaMs).toISOString();
  // No SQLite, todas as expressões do SET leem os valores ANTIGOS da linha.
  const linha = await env.DB.prepare(
    `INSERT INTO tentativas (chave, janela_inicio, contagem) VALUES (?1, ?2, 1)
     ON CONFLICT(chave) DO UPDATE SET
       contagem      = CASE WHEN janela_inicio <= ?3 THEN 1  ELSE contagem + 1 END,
       janela_inicio = CASE WHEN janela_inicio <= ?3 THEN ?2 ELSE janela_inicio END
     RETURNING contagem`
  ).bind(chave, agoraIso(), limite).first();
  return linha.contagem;
}

/** Devolve uma tentativa à conta (ex.: login certo não gasta a cota do IP). */
export async function desfazerTentativa(env, chave) {
  await env.DB.prepare("UPDATE tentativas SET contagem = MAX(contagem - 1, 0) WHERE chave = ?").bind(chave).run();
}

export async function limparTentativas(env, chave) {
  await env.DB.prepare("DELETE FROM tentativas WHERE chave = ?").bind(chave).run();
}
