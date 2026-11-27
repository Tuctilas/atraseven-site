/**
 * rotas/index.js | Todos os registradores de rota, na ordem de registro.
 */
import { registrar as sessao } from "./sessao.js";

export const registradores = [sessao];
