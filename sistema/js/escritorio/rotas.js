/**
 * escritorio/rotas.js | Rotas do app do escritório por hash (#/...). Os
 * filtros da lista ficam no endereço: dá para voltar, recarregar e
 * guardar nos favoritos sem perder a busca.
 *
 *   #/relatorios[?status=&cliente_id=&os=&tecnico_id=&de=&ate=&q=&pagina=]
 *   #/relatorios/12           ver relatório
 *   #/clientes[?q=&pagina=]   #/clientes/4    #/equipamentos/9
 *   #/tecnicos  #/tipos  #/tipos/2 (editor de checklist)  #/tablets  #/usuarios  #/site
 *   #/caixa  #/dashboard      (só o admin)
 *   #/entrar                  login (sem sessão)
 *   #/esqueci                 "Esqueci minha senha" (sem sessão)
 *   #/senha/<token>           criar a senha pelo link do e-mail ou do convite
 */
import { query } from "../api.js";

const FILTROS = ["status", "cliente_id", "os", "tecnico_id", "de", "ate", "q", "pagina"];
const SIMPLES = ["tecnicos", "tipos", "tablets", "usuarios", "site", "caixa", "dashboard"];

const id = (texto) => (/^[1-9]\d{0,9}$/.test(texto ?? "") ? Number(texto) : null);
/** O token do link de senha: 64 caracteres hexadecimais, como o servidor gera. */
const TOKEN = /^[0-9a-f]{64}$/;
const pagina = (texto) => id(texto) ?? 1;

export function lerRotaEscritorio(hash) {
  const [caminho, busca = ""] = String(hash || "").replace(/^#\/?/, "").split("?");
  const partes = caminho.split("/").filter(Boolean);
  const params = Object.fromEntries(new URLSearchParams(busca));
  const [primeira, segunda] = partes;
  const lista = { nome: "relatorios", filtros: {} };

  if (partes.length > 2) return lista;
  if (partes.length === 0 || (primeira === "relatorios" && segunda === undefined)) {
    return { nome: "relatorios", filtros: Object.fromEntries(FILTROS.filter((f) => params[f]).map((f) => [f, params[f]])) };
  }
  if (segunda === undefined) {
    if (primeira === "entrar" || primeira === "esqueci") return { nome: primeira };
    if (primeira === "clientes") return { nome: "clientes", q: params.q ?? "", pagina: pagina(params.pagina) };
    if (SIMPLES.includes(primeira)) return { nome: primeira };
    return lista;
  }
  if (primeira === "senha") return TOKEN.test(segunda) ? { nome: "senha", token: segunda } : lista;
  const n = id(segunda);
  if (!n) return lista;
  const detalhe = { relatorios: "relatorio", clientes: "cliente", equipamentos: "equipamento", tipos: "tipo" }[primeira];
  return detalhe ? { nome: detalhe, id: n } : lista;
}

/** Endereço da lista de relatórios com estes filtros (vazios ficam de fora). */
export const hashRelatorios = (filtros) => `#/relatorios${query(filtros)}`;
