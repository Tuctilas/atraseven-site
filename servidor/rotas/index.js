/**
 * rotas/index.js | Todos os registradores de rota, na ordem de registro.
 */
import { registrar as sessao } from "./sessao.js";
import { registrar as tablets } from "./tablets.js";
import { registrar as usuarios } from "./usuarios.js";
import { registrar as tecnicos } from "./tecnicos.js";

export const registradores = [sessao, tablets, usuarios, tecnicos];
