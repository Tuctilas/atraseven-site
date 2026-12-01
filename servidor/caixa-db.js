/**
 * caixa-db.js | Consultas que mais de uma rota do caixa usa: o saldo, o dia
 * de caixa aberto e o registro de cada ação em caixa_eventos (no mesmo batch
 * da escrita, e só quando ela mudou alguma coisa).
 */
import { ErroHttp, agoraIso } from "./http.js";
import { dataBr } from "./caixa-regras.js";

/** Saldo do caixa: entradas pagas menos saídas pagas, de todas as datas (também serve de subconsulta). */
export const SQL_SALDO = "SELECT COALESCE(SUM(CASE WHEN tipo = 'entrada' THEN valor ELSE -valor END), 0) AS saldo FROM caixa_lancamentos WHERE situacao = 'pago'";

/** Linha { saldo }. */
export const stmtSaldo = (env) => env.DB.prepare(SQL_SALDO);

export async function saldoAtual(env) {
  return (await stmtSaldo(env).first()).saldo;
}

/** alvoId do evento que vai no batch logo depois de um INSERT: o id da linha que ele acabou de criar. */
export const ID_DO_INSERT = Symbol("last_insert_rowid()");

/**
 * Linha de caixa_eventos: quem fez o quê (criado, editado, baixa, estorno,
 * excluido, aberto, fechado, reaberto). Para ir no mesmo DB.batch logo depois
 * da escrita: seMudou grava só se ela mudou exatamente uma linha (changes() = 1;
 * a escrita com a guarda no WHERE que não achou linha não deixa evento), e
 * alvoId: ID_DO_INSERT usa o id da linha que o INSERT anterior criou.
 */
export function stmtEvento(env, { alvo, alvoId, acao, detalhe = null, usuarioId, seMudou = false }) {
  const doInsert = alvoId === ID_DO_INSERT;
  return env.DB.prepare(
    `INSERT INTO caixa_eventos (alvo, alvo_id, acao, detalhe, usuario_id, criado_em) SELECT ?, ${doInsert ? "last_insert_rowid()" : "?"}, ?, ?, ?, ?${seMudou ? " WHERE changes() = 1" : ""}`
  ).bind(alvo, ...(doInsert ? [] : [alvoId]), acao, detalhe, usuarioId, agoraIso());
}

/**
 * Escrita (com a guarda no próprio WHERE) e o evento, no mesmo batch; o evento
 * só entra se a escrita mudou uma linha. Devolve o resultado da escrita: quem
 * chama olha meta.changes (ou results, num INSERT … RETURNING) e, se for 0,
 * responde 409.
 */
export async function gravarComEvento(env, escrita, evento) {
  const [resultado] = await env.DB.batch([escrita, stmtEvento(env, { ...evento, seMudou: true })]);
  return resultado;
}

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
