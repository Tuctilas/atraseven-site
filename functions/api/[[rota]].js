/**
 * Pages Function catch-all: toda requisição /api/* cai aqui e segue para
 * o servidor do sistema. As regras ficam em servidor/ (testáveis).
 * O _headers do Pages NÃO se aplica a respostas de Functions — os
 * cabeçalhos de segurança da API são postos em servidor/app.js.
 * O contexto vai junto: o waitUntil dele deixa uma tarefa para depois da
 * resposta (o e-mail do "Esqueci minha senha").
 */
import { handle } from "../../servidor/app.js";

export const onRequest = (contexto) => handle(contexto.request, contexto.env, contexto);
