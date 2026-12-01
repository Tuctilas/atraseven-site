/**
 * caixa-db.js | Consultas que mais de uma rota do caixa usa: o saldo, o dia
 * de caixa aberto e o registro de cada ação em caixa_eventos.
 */
import { ErroHttp, agoraIso } from "./http.js";
import { dataBr } from "./caixa-regras.js";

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

/** O dia de caixa aberto (fechado_em nulo), o mais recente; null se não houver. */
export const diaAberto = (env) =>
  env.DB.prepare("SELECT * FROM caixa_dias WHERE fechado_em IS NULL ORDER BY data DESC LIMIT 1").first();

/**
 * Pagar (dar baixa ou criar já pago) exige o caixa de HOJE aberto. Sem dia
 * aberto: 409 sem_dia_aberto. Com um dia anterior esquecido aberto: 409
 * dia_anterior_aberto (feche aquele dia e abra o de hoje).
 */
export async function exigirDiaDeHoje(env, hoje) {
  const dia = await diaAberto(env);
  if (!dia) throw new ErroHttp(409, "Abra o caixa de hoje antes de registrar um pagamento.", { codigo: "sem_dia_aberto" });
  if (dia.data !== hoje) {
    throw new ErroHttp(409, `O caixa de ${dataBr(dia.data)} ficou aberto. Feche aquele dia e abra o de hoje.`, { codigo: "dia_anterior_aberto" });
  }
  return dia;
}
