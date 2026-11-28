/**
 * relatorio-local.js | Regras do relatório que o tablet aplica sozinho,
 * antes de a API confirmar: o que conta como respondido (mesma regra do
 * /enviar), o que falta, agrupamento por seção e a aplicação de uma
 * alteração da fila ao relatório (aplicarAlteracao).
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

/** Testa se um registro (peça, hora) é o do caminho: id do servidor ou marcador {local:x}. */
function casaRegistro(ref, idDoServidor) {
  const local = /^\{local:(.+)\}$/.exec(ref)?.[1];
  if (local) {
    const id = idDoServidor(local);
    return (x) => x.idLocal === local || (id !== undefined && x.id === id);
  }
  const id = Number(ref);
  return (x) => x.id === id;
}

/**
 * Aplica ao relatório a mesma alteração que vai para a fila, sem esperar a
 * API. Serve para mostrar a alteração na hora e para reaplicar a fila sobre
 * o que vem do servidor (o que ainda não subiu continua na tela).
 *
 * @param {object} relatorio  relatório completo (GET /api/relatorios/:id)
 * @param {{ metodo, caminho, corpo?, idLocal?, meta? }} alteracao  meta: campos só da tela (nome de quem alterou...)
 * @param {(idLocal: string) => number|undefined} [idDoServidor]  id já confirmado de um registro criado com id_local
 * @returns {object} relatório novo (o original não muda)
 */
export function aplicarAlteracao(relatorio, { metodo, caminho, corpo = {}, idLocal, meta = {} }, idDoServidor = () => undefined) {
  const { id_local: _, ...dados } = corpo;
  const valores = { ...dados, ...meta };

  const foto = /^\/api\/fotos\/(\d+)$/.exec(caminho);
  if (foto) {
    const id = Number(foto[1]);
    const fotos = metodo === "DELETE" ? relatorio.fotos.filter((f) => f.id !== id) : relatorio.fotos.map((f) => (f.id === id ? { ...f, ...valores } : f));
    return { ...relatorio, fotos };
  }

  const base = `/api/relatorios/${relatorio.id}`;
  if (caminho !== base && !caminho.startsWith(`${base}/`)) return relatorio;
  const [lista, ref] = caminho.slice(base.length).split("/").filter(Boolean);

  if (lista === undefined && metodo === "PATCH") return { ...relatorio, ...valores };
  if (lista === "itens" && metodo === "PATCH") {
    const id = Number(ref);
    return { ...relatorio, itens: relatorio.itens.map((i) => (i.id === id ? { ...i, ...valores } : i)) };
  }
  if (lista === "pecas" || lista === "horas") {
    if (metodo === "POST" && ref === undefined) return { ...relatorio, [lista]: [...relatorio[lista], { ...valores, idLocal }] };
    const casa = casaRegistro(ref, idDoServidor);
    if (metodo === "PATCH") return { ...relatorio, [lista]: relatorio[lista].map((x) => (casa(x) ? { ...x, ...valores } : x)) };
    if (metodo === "DELETE") return { ...relatorio, [lista]: relatorio[lista].filter((x) => !casa(x)) };
  }
  return relatorio;
}
