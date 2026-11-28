/**
 * Pages Function: fotos do site em /fotos/<arquivo>, lidas do bucket do
 * site (binding SITE). Fica fora de /api de propósito: imagem pública, com
 * cache longo e sem o noindex da API. As regras ficam em
 * servidor/site-fotos.js (testáveis).
 */
import { entregarFoto } from "../../servidor/site-fotos.js";

export const onRequest = ({ request, env, params }) => entregarFoto(request, env, params.arquivo);
