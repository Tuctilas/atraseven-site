/**
 * relatorio-base.js | Peças compartilhadas pelas rotas de relatório:
 * carregar, exigir "em andamento", marcar alteração, registrar evento e
 * montar o relatório completo.
 */
import { ErroHttp, agoraIso } from "./http.js";
import { temPermissao } from "./permissoes-tablet.js";

export const CONSULTA_ITENS = `SELECT x.id, x.secao, x.ordem, x.rotulo, x.formato, x.unidade, x.referencia,
    x.valor_estado, x.valor_numero, x.valor_texto, x.observacao, x.atualizado_em, t.nome AS atualizado_por_nome
  FROM relatorio_itens x LEFT JOIN tecnicos t ON t.id = x.atualizado_por`;

export const CONSULTA_FOTOS = `SELECT x.id, x.etapa, x.legenda, x.bytes, x.mime, x.criado_em, t.nome AS enviado_por_nome
  FROM fotos x LEFT JOIN tecnicos t ON t.id = x.enviado_por`;

export const CONSULTA_PECAS = `SELECT x.id, x.descricao, x.quantidade, x.situacao, x.atualizado_em, t.nome AS atualizado_por_nome
  FROM pecas x LEFT JOIN tecnicos t ON t.id = x.atualizado_por`;

export const CONSULTA_HORAS = `SELECT x.id, x.tecnico_id, t.nome AS tecnico_nome, x.data, x.horas, x.atividade
  FROM horas x JOIN tecnicos t ON t.id = x.tecnico_id`;

const CONSULTA_EVENTOS = `SELECT x.id, x.acao, x.detalhe, x.ator_tipo, x.criado_em,
    CASE x.ator_tipo
      WHEN 'tecnico' THEN (SELECT nome FROM tecnicos WHERE id = x.ator_id)
      ELSE (SELECT nome FROM usuarios_escritorio WHERE id = x.ator_id)
    END AS ator_nome
  FROM eventos x`;

export const urlFoto = (id) => `/api/fotos/${id}`;

export async function relatorioOu404(env, id) {
  const r = await env.DB.prepare(
    "SELECT r.*, t.nome AS enviado_por_nome FROM relatorios r LEFT JOIN tecnicos t ON t.id = r.enviado_por WHERE r.id = ?"
  ).bind(id).first();
  if (!r) throw new ErroHttp(404, "Relatório não encontrado.");
  return r;
}

export async function relatorioEditavel(env, id) {
  const r = await relatorioOu404(env, id);
  if (r.status !== "em_andamento") {
    const mensagem = r.enviado_por_nome
      ? `Este relatório já foi enviado por ${r.enviado_por_nome}.`
      : "Este relatório não está mais em andamento.";
    throw new ErroHttp(409, mensagem, { codigo: "nao_editavel", status_atual: r.status });
  }
  return r;
}

/**
 * Reenvio da fila do tablet, quando o registro já existe: o tablet sem "ver
 * histórico" não recebe de volta o conteúdo de um relatório que já saiu de em
 * andamento. Nesse caso devolve só { id, status } (basta para a fila saber que
 * subiu); nos outros, null (a rota devolve o registro completo).
 */
export async function reenvioSemHistorico(env, sessao, relatorioId, registroId) {
  if (temPermissao(sessao, "ver_historico")) return null;
  const r = await env.DB.prepare("SELECT status FROM relatorios WHERE id = ?").bind(relatorioId).first();
  if (!r || r.status === "em_andamento") return null;
  return { id: registroId, status: r.status };
}

/** Marca quem mexeu por último no relatório (aparece nos cartões do tablet). */
export function tocar(env, relatorioId, tecnicoId) {
  return env.DB.prepare("UPDATE relatorios SET atualizado_em = ?, atualizado_por = ? WHERE id = ?").bind(agoraIso(), tecnicoId, relatorioId);
}

export function evento(env, relatorioId, atorTipo, atorId, acao, detalhe = null) {
  return env.DB.prepare("INSERT INTO eventos (relatorio_id, ator_tipo, ator_id, acao, detalhe, criado_em) VALUES (?, ?, ?, ?, ?, ?)")
    .bind(relatorioId, atorTipo, atorId, acao, detalhe, agoraIso());
}

export async function relatorioCompleto(env, id) {
  const r = await env.DB.prepare(
    `SELECT r.*, c.id AS cliente_id, c.nome AS cliente_nome, e.fabricante, e.modelo, e.numero_serie, e.tag, tr.nome AS tipo_nome,
       (SELECT nome FROM tecnicos WHERE id = r.criado_por) AS criado_por_nome,
       (SELECT nome FROM tecnicos WHERE id = r.atualizado_por) AS atualizado_por_nome,
       (SELECT nome FROM tecnicos WHERE id = r.enviado_por) AS enviado_por_nome
     FROM relatorios r
     JOIN equipamentos e ON e.id = r.equipamento_id
     JOIN clientes c ON c.id = e.cliente_id
     JOIN tipos_redutor tr ON tr.id = r.tipo_id
     WHERE r.id = ?`
  ).bind(id).first();
  if (!r) throw new ErroHttp(404, "Relatório não encontrado.");

  const [itens, fotos, pecas, horas, eventos] = await env.DB.batch([
    env.DB.prepare(`${CONSULTA_ITENS} WHERE x.relatorio_id = ? ORDER BY x.ordem, x.id`).bind(id),
    env.DB.prepare(`${CONSULTA_FOTOS} WHERE x.relatorio_id = ? ORDER BY x.id`).bind(id),
    env.DB.prepare(`${CONSULTA_PECAS} WHERE x.relatorio_id = ? ORDER BY x.id`).bind(id),
    env.DB.prepare(`${CONSULTA_HORAS} WHERE x.relatorio_id = ? ORDER BY x.data, x.id`).bind(id),
    env.DB.prepare(`${CONSULTA_EVENTOS} WHERE x.relatorio_id = ? ORDER BY x.id`).bind(id),
  ]);

  return {
    ...r,
    itens: itens.results,
    fotos: fotos.results.map((f) => ({ ...f, url: urlFoto(f.id) })),
    pecas: pecas.results,
    horas: horas.results,
    eventos: eventos.results,
  };
}
