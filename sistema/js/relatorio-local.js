/**
 * relatorio-local.js | Regras do relatório que o tablet aplica sozinho,
 * antes de a API confirmar: o que conta como respondido (mesma regra do
 * /enviar), o que falta, agrupamento por seção e a atualização otimista.
 */

/** Mesma regra de servidor/rotas/ciclo.js (ITENS_FALTANDO). */
export function itemRespondido(item) {
  if (item.formato === "estado") return item.valor_estado !== null && item.valor_estado !== undefined;
  if (item.formato === "medida") return (item.valor_numero !== null && item.valor_numero !== undefined) || Boolean(item.observacao);
  return Boolean(item.valor_texto);
}

/** Mesmo formato do "faltando" do 422 da API. */
export function faltandoLocal(relatorio) {
  const faltando = [];
  if (!relatorio.numero_os) faltando.push({ tipo: "campo", campo: "numero_os", rotulo: "Nº da OS" });
  for (const i of relatorio.itens) {
    if (!itemRespondido(i)) faltando.push({ tipo: "item", id: i.id, secao: i.secao, rotulo: i.rotulo });
  }
  return faltando;
}

/** [{ secao, itens }] na ordem dos itens (que já vêm por "ordem"). */
export function agruparPorSecao(itens) {
  const grupos = [];
  for (const item of itens) {
    const ultimo = grupos[grupos.length - 1];
    if (ultimo && ultimo.secao === item.secao) ultimo.itens.push(item);
    else grupos.push({ secao: item.secao, itens: [item] });
  }
  return grupos;
}

/** Quantos itens já respondidos, de quantos. */
export function progresso(itens) {
  return { feitos: itens.filter(itemRespondido).length, total: itens.length };
}

/** Novo relatório com o item alterado e assinado pelo técnico (sem esperar a API). */
export function aplicarItem(relatorio, itemId, valores, tecnicoNome, agoraIso = new Date().toISOString()) {
  return {
    ...relatorio,
    itens: relatorio.itens.map((i) =>
      i.id === itemId ? { ...i, ...valores, atualizado_por_nome: tecnicoNome, atualizado_em: agoraIso } : i
    ),
  };
}
