/**
 * limites.js | Contagem de tentativas por chave (ex.: "login-ip:1.2.3.4")
 * numa janela de tempo, guardada no D1 — vale para todas as instâncias.
 * Também apaga o que já venceu (tentativas, sessões e códigos de ativação).
 */
import { agoraIso } from "./http.js";

const UM_DIA = 24 * 60 * 60 * 1000;

/**
 * Conta a tentativa ANTES de verificar e devolve a contagem nova. Como o
 * incremento é atômico no banco, N tentativas simultâneas recebem N
 * contagens distintas e só as que passam do máximo são barradas.
 * Chave já bloqueada (contagem no máximo, dentro da janela) não grava mais:
 * devolve um número acima do máximo. Assim, uma inundação não enche a
 * tabela nem gasta a cota de gravações do banco.
 */
export async function registrarTentativa(env, chave, janelaMs, maximo) {
  const limite = new Date(Date.now() - janelaMs).toISOString();
  const atual = await env.DB.prepare("SELECT contagem FROM tentativas WHERE chave = ? AND janela_inicio > ?").bind(chave, limite).first();
  if (atual && atual.contagem >= maximo) return atual.contagem + 1;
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

/**
 * Apaga tentativas de mais de 1 dia (guardam IP e e-mail digitado), sessões
 * vencidas e códigos de ativação vencidos. Roda só depois de um login certo e de uma
 * ativação de tablet certa (quem erra, ou está bloqueado, não varre a tabela
 * a cada tentativa). Quem chama a protege com try/catch: ver limparVencidosSemFalhar.
 */
export async function limparVencidos(env) {
  const agora = agoraIso();
  await env.DB.batch([
    env.DB.prepare("DELETE FROM tentativas WHERE janela_inicio < ?").bind(new Date(Date.now() - UM_DIA).toISOString()),
    env.DB.prepare("DELETE FROM sessoes WHERE expira_em < ?").bind(agora),
    env.DB.prepare("DELETE FROM codigos_ativacao WHERE expira_em < ?").bind(agora),
  ]);
}

/**
 * Limpeza que nunca atrapalha quem acabou de entrar: se falhar, só registra
 * o tipo e a mensagem técnica no log (sem dado de pessoa) e segue.
 */
export async function limparVencidosSemFalhar(env) {
  try {
    await limparVencidos(env);
  } catch (erro) {
    console.error("[api] falha na limpeza de vencidos:", erro?.name, erro?.message);
  }
}
