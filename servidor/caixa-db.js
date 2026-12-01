/**
 * caixa-db.js | Consultas que mais de uma rota do caixa usa: o saldo, o dia
 * de caixa aberto e o registro de cada ação em caixa_eventos.
 */
import { agoraIso } from "./http.js";

/** Saldo do caixa: entradas pagas menos saídas pagas, de todas as datas. Linha { saldo }. */
export const stmtSaldo = (env) =>
  env.DB.prepare("SELECT COALESCE(SUM(CASE WHEN tipo = 'entrada' THEN valor ELSE -valor END), 0) AS saldo FROM caixa_lancamentos WHERE situacao = 'pago'");

export async function saldoAtual(env) {
  return (await stmtSaldo(env).first()).saldo;
}

/** Linha de caixa_eventos: quem fez o quê (criado, editado, baixa, estorno, excluido, aberto, fechado, reaberto). */
export const stmtEvento = (env, { alvo, alvoId, acao, detalhe = null, usuarioId }) =>
  env.DB.prepare("INSERT INTO caixa_eventos (alvo, alvo_id, acao, detalhe, usuario_id, criado_em) VALUES (?, ?, ?, ?, ?, ?)")
    .bind(alvo, alvoId, acao, detalhe, usuarioId, agoraIso());
