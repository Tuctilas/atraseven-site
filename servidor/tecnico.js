/**
 * tecnico.js | Técnico que está usando o tablet. É identificação, não
 * autenticação (decisão do cliente): a segurança vem do tablet autorizado.
 * O front manda o id no cabeçalho X-Tecnico em toda escrita; app.js confere
 * uma vez só, antes da rota, e põe o técnico em ctx.tecnico.
 */
import { ErroHttp } from "./http.js";

const tecnicoInvalido = () =>
  new ErroHttp(400, "Escolha quem você é antes de continuar.", { codigo: "tecnico_invalido" });

export async function tecnicoAtual(ctx) {
  const id = Number(ctx.request.headers.get("X-Tecnico"));
  if (!Number.isInteger(id) || id < 1) throw tecnicoInvalido();
  const tecnico = await ctx.env.DB.prepare("SELECT id, nome FROM tecnicos WHERE id = ? AND ativo = 1").bind(id).first();
  if (!tecnico) throw tecnicoInvalido();
  return tecnico;
}
