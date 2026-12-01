/**
 * rotas/caixa-dashboard.js | Números do dashboard da empresa (só o admin),
 * calculados no banco: saldo, entradas e saídas pagas no período, o que
 * vence (e o que já venceu) a receber e a pagar, os 12 meses até o fim do
 * período, saídas por categoria e os clientes (quem mais trouxe receita e
 * quem tem valor em aberto). Padrão: o mês atual.
 */
import { json } from "../http.js";
import { dataIso } from "../validar.js";
import { hojeBrasilia, periodoDoMes, mesesAte, somarDias } from "../caixa-regras.js";
import { stmtSaldo } from "../caixa-db.js";

const ADMIN = ["admin"];
const SOMA = (tipo) => `COALESCE(SUM(CASE WHEN tipo = '${tipo}' THEN valor END), 0)`;

export function registrar(add) {
  add("GET", "/api/caixa/dashboard", ADMIN, async ({ env, url }) => {
    const q = Object.fromEntries(url.searchParams);
    const hoje = hojeBrasilia();
    const mes = periodoDoMes(hoje.slice(0, 7));
    const de = dataIso(q, "de") ?? mes.de;
    const ate = dataIso(q, "ate") ?? mes.ate;
    const meses = mesesAte(ate, 12);
    const inicioMeses = `${meses[0]}-01`;
    const fimMeses = periodoDoMes(meses[11]).ate;
    const db = env.DB;

    const [saldo, periodo, abertos, porMes, categorias, top, emAberto] = await db.batch([
      stmtSaldo(env),
      db.prepare(`SELECT ${SOMA("entrada")} AS entradas, ${SOMA("saida")} AS saidas FROM caixa_lancamentos WHERE situacao = 'pago' AND pago_em BETWEEN ? AND ?`)
        .bind(de, ate),
      db.prepare(
        `SELECT tipo,
          COALESCE(SUM(CASE WHEN vencimento < ?1 THEN valor END), 0) AS vencido,
          COALESCE(SUM(CASE WHEN vencimento >= ?1 AND vencimento <= ?2 THEN valor END), 0) AS ate_7_dias,
          COALESCE(SUM(CASE WHEN vencimento >= ?1 AND vencimento <= ?3 THEN valor END), 0) AS ate_30_dias
        FROM caixa_lancamentos WHERE situacao = 'a_vencer' GROUP BY tipo`
      ).bind(hoje, somarDias(hoje, 7), somarDias(hoje, 30)),
      db.prepare(
        `SELECT substr(pago_em, 1, 7) AS mes, ${SOMA("entrada")} AS entradas, ${SOMA("saida")} AS saidas
        FROM caixa_lancamentos WHERE situacao = 'pago' AND pago_em BETWEEN ? AND ? GROUP BY mes`
      ).bind(inicioMeses, fimMeses),
      db.prepare(
        `SELECT c.nome AS categoria, SUM(l.valor) AS total
        FROM caixa_lancamentos l JOIN caixa_categorias c ON c.id = l.categoria_id
        WHERE l.tipo = 'saida' AND l.situacao = 'pago' AND l.pago_em BETWEEN ? AND ?
        GROUP BY c.id ORDER BY total DESC, c.nome`
      ).bind(de, ate),
      db.prepare(
        `SELECT cl.id AS cliente_id, cl.nome, cl.cnpj, SUM(l.valor) AS total
        FROM caixa_lancamentos l JOIN clientes cl ON cl.id = l.cliente_id
        WHERE l.tipo = 'entrada' AND l.situacao = 'pago' AND l.pago_em BETWEEN ? AND ?
        GROUP BY cl.id ORDER BY total DESC, cl.nome LIMIT 10`
      ).bind(de, ate),
      db.prepare(
        `SELECT cl.id AS cliente_id, cl.nome, cl.cnpj, SUM(l.valor) AS total, MIN(l.vencimento) AS vencimento_mais_antigo
        FROM caixa_lancamentos l JOIN clientes cl ON cl.id = l.cliente_id
        WHERE l.tipo = 'entrada' AND l.situacao = 'a_vencer'
        GROUP BY cl.id ORDER BY vencimento_mais_antigo, cl.nome LIMIT 50`
      ),
    ]);

    const p = periodo.results[0];
    const emAbertoDo = (tipo) => {
      const linha = abertos.results.find((l) => l.tipo === tipo);
      return { vencido: linha?.vencido ?? 0, ate_7_dias: linha?.ate_7_dias ?? 0, ate_30_dias: linha?.ate_30_dias ?? 0 };
    };
    const doMes = new Map(porMes.results.map((m) => [m.mes, m]));

    return json({
      de,
      ate,
      hoje,
      saldo: saldo.results[0].saldo,
      periodo: { entradas: p.entradas, saidas: p.saidas, resultado: p.entradas - p.saidas },
      a_receber: emAbertoDo("entrada"),
      a_pagar: emAbertoDo("saida"),
      meses: meses.map((m) => ({ mes: m, entradas: doMes.get(m)?.entradas ?? 0, saidas: doMes.get(m)?.saidas ?? 0 })),
      saidas_por_categoria: categorias.results,
      top_clientes: top.results,
      clientes_em_aberto: emAberto.results,
    });
  });
}
