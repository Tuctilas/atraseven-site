/**
 * rotas.js | Rotas do app por hash (#/...). Só a leitura do endereço fica
 * aqui (testável); o hook que acompanha a mudança está em componentes.js.
 *
 *   #/                         início (relatórios em andamento)
 *   #/ativar                   ativar tablet
 *   #/quem                     quem é você?
 *   #/novo                     novo relatório
 *   #/relatorio/12[/aba]       relatório (aba padrão: checklist)
 *   #/equipamento/7/historico  histórico do equipamento
 */

export const ABAS = ["identificacao", "checklist", "fotos", "pecas", "enviar"];

const id = (texto) => (/^[1-9]\d{0,9}$/.test(texto) ? Number(texto) : null);

export function lerRota(hash) {
  const partes = String(hash || "").replace(/^#\/?/, "").split("/").filter(Boolean);
  const [primeira, segunda, terceira] = partes;

  if (partes.length === 0) return { nome: "inicio" };
  if (partes.length === 1 && ["ativar", "quem", "novo"].includes(primeira)) return { nome: primeira };
  if (primeira === "relatorio" && id(segunda) && partes.length <= 3) {
    if (terceira === undefined) return { nome: "relatorio", id: id(segunda), aba: "checklist" };
    if (ABAS.includes(terceira)) return { nome: "relatorio", id: id(segunda), aba: terceira };
  }
  if (primeira === "equipamento" && id(segunda) && terceira === "historico" && partes.length === 3) {
    return { nome: "historico", id: id(segunda) };
  }
  return { nome: "inicio" };
}

export const caminhoRelatorio = (relatorioId, aba = "checklist") => `#/relatorio/${relatorioId}/${aba}`;
