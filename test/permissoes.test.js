/**
 * Matriz de permissões da spec (tabela 4.4): sem sessão → 401; papel
 * errado → 403; papel certo → passa pela autorização (pode dar 400/404
 * porque os ids não existem, mas nunca 401/403).
 */
import { describe, it, expect, beforeEach } from "vitest";
import { chamar, entrarEscritorio, ativarTablet, criarTecnico } from "./ajuda.js";

const E = ["escritorio"];
const T = ["tablet"];
const AMBOS = ["escritorio", "tablet"];

const ROTAS = [
  ["POST", "/api/escritorio/logout", E],
  ["GET", "/api/sessao", AMBOS],
  ["POST", "/api/tablets/codigo", E],
  ["GET", "/api/tablets", E],
  // 999: revogar o id 1 derrubaria o próprio tablet do teste.
  ["POST", "/api/tablets/999/revogar", E],
  ["GET", "/api/usuarios", E],
  ["POST", "/api/usuarios", E],
  ["PATCH", "/api/usuarios/1", E],
  ["GET", "/api/tecnicos", AMBOS],
  ["POST", "/api/tecnicos", E],
  ["PATCH", "/api/tecnicos/1", E],
  ["GET", "/api/clientes", AMBOS],
  ["POST", "/api/clientes", AMBOS],
  ["PATCH", "/api/clientes/1", AMBOS],
  ["GET", "/api/equipamentos/1", AMBOS],
  ["POST", "/api/equipamentos", AMBOS],
  ["GET", "/api/equipamentos/1/historico", AMBOS],
  ["GET", "/api/tipos", AMBOS],
  ["GET", "/api/tipos/1", E],
  ["POST", "/api/tipos", E],
  ["PATCH", "/api/tipos/1", E],
  ["POST", "/api/tipos/1/itens", E],
  ["PATCH", "/api/itens/1", E],
  ["PUT", "/api/tipos/1/ordem", E],
  ["GET", "/api/relatorios", AMBOS],
  ["GET", "/api/relatorios/contagem", E],
  ["POST", "/api/relatorios", T],
  ["GET", "/api/relatorios/1", AMBOS],
  ["PATCH", "/api/relatorios/1", T],
  ["PATCH", "/api/relatorios/1/itens/1", T],
  ["POST", "/api/relatorios/1/pecas", T],
  ["PATCH", "/api/relatorios/1/pecas/1", T],
  ["DELETE", "/api/relatorios/1/pecas/1", T],
  ["POST", "/api/relatorios/1/horas", T],
  ["DELETE", "/api/relatorios/1/horas/1", T],
  ["POST", "/api/relatorios/1/fotos", T],
  ["GET", "/api/fotos/1", AMBOS],
  ["PATCH", "/api/fotos/1", T],
  ["DELETE", "/api/fotos/1", T],
  ["POST", "/api/relatorios/1/enviar", T],
  ["POST", "/api/relatorios/1/status", E],
  ["POST", "/api/relatorios/1/reabrir", E],
];

let cookies;
let tecnico;
beforeEach(async () => {
  const escritorio = (await entrarEscritorio()).cookie;
  cookies = { escritorio, tablet: await ativarTablet(escritorio) };
  tecnico = await criarTecnico();
});

describe("matriz de permissões", () => {
  for (const [metodo, caminho, permitidos] of ROTAS) {
    it(`${metodo} ${caminho} → ${permitidos.join(" e ")}`, async () => {
      const corpo = metodo === "GET" || metodo === "DELETE" ? undefined : {};
      expect((await chamar(metodo, caminho, { corpo })).status).toBe(401);
      for (const papel of ["escritorio", "tablet"]) {
        const { status } = await chamar(metodo, caminho, { corpo, cookie: cookies[papel], tecnico });
        if (permitidos.includes(papel)) expect([401, 403]).not.toContain(status);
        else expect(status).toBe(403);
      }
    });
  }
});
