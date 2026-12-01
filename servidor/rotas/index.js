/**
 * rotas/index.js | Todos os registradores de rota, na ordem de registro.
 */
import { registrar as sessao } from "./sessao.js";
import { registrar as senha } from "./senha.js";
import { registrar as tablets } from "./tablets.js";
import { registrar as usuarios } from "./usuarios.js";
import { registrar as tecnicos } from "./tecnicos.js";
import { registrar as clientes } from "./clientes.js";
import { registrar as equipamentos } from "./equipamentos.js";
import { registrar as tipos } from "./tipos.js";
import { registrar as relatorios } from "./relatorios.js";
import { registrar as preenchimento } from "./preenchimento.js";
import { registrar as fotos } from "./fotos.js";
import { registrar as ciclo } from "./ciclo.js";
import { registrar as site } from "./site.js";
import { registrar as caixaCategorias } from "./caixa-categorias.js";
import { registrar as caixaDias } from "./caixa-dias.js";
import { registrar as caixaLancamentos } from "./caixa-lancamentos.js";
import { registrar as caixaDashboard } from "./caixa-dashboard.js";

export const registradores = [
  sessao, senha, tablets, usuarios, tecnicos, clientes, equipamentos, tipos, relatorios, preenchimento, fotos, ciclo, site,
  caixaCategorias, caixaDias, caixaLancamentos, caixaDashboard,
];
