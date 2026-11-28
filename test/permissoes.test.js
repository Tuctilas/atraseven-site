/**
 * Matriz de permissões (spec do sistema 4.4 e spec do site 5.2): sem
 * sessão → 401; papel sem acesso → 403; papel com acesso → passa pela
 * autorização (pode dar 400/404 porque os ids não existem, mas nunca
 * 401/403). Três sessões: admin, equipe (escritório sem admin) e tablet.
 */
import { describe, it, expect, beforeEach } from "vitest";
import { chamar, entrarEscritorio, ativarTablet, criarTecnico } from "./ajuda.js";

const A = ["admin"];
const E = ["admin", "equipe"];
const T = ["tablet"];
const ET = ["admin", "equipe", "tablet"];

const ROTAS = [
  ["POST", "/api/escritorio/logout", E],
  ["POST", "/api/escritorio/sair-de-todos", E],
  ["GET", "/api/sessao", ET],
  ["POST", "/api/tablets/codigo", A],
  ["GET", "/api/tablets", A],
  // 999: revogar o id 1 derrubaria o próprio tablet do teste.
  ["POST", "/api/tablets/999/revogar", A],
  ["PATCH", "/api/tablets/999", A],
  ["GET", "/api/usuarios", A],
  ["POST", "/api/usuarios", A],
  ["PATCH", "/api/usuarios/1", A],
  // 999: com um usuário de verdade, o link sairia por e-mail.
  ["POST", "/api/usuarios/999/convite", A],
  ["POST", "/api/usuarios/999/link-senha", A],
  ["GET", "/api/tecnicos", ET],
  ["POST", "/api/tecnicos", A],
  ["PATCH", "/api/tecnicos/1", A],
  ["GET", "/api/clientes", ET],
  ["POST", "/api/clientes", ET],
  ["PATCH", "/api/clientes/1", E],
  ["GET", "/api/equipamentos/1", ET],
  ["PATCH", "/api/equipamentos/1", E],
  ["POST", "/api/equipamentos", ET],
  ["GET", "/api/equipamentos/1/historico", ET],
  ["GET", "/api/tipos", ET],
  ["GET", "/api/tipos/1", A],
  ["POST", "/api/tipos", A],
  ["PATCH", "/api/tipos/1", A],
  ["POST", "/api/tipos/1/itens", A],
  ["PATCH", "/api/itens/1", A],
  ["PUT", "/api/tipos/1/ordem", A],
  ["GET", "/api/relatorios", ET],
  ["GET", "/api/relatorios/contagem", E],
  ["POST", "/api/relatorios", T],
  ["GET", "/api/relatorios/1", ET],
  ["PATCH", "/api/relatorios/1", T],
  ["PATCH", "/api/relatorios/1/itens/1", T],
  ["POST", "/api/relatorios/1/pecas", T],
  ["PATCH", "/api/relatorios/1/pecas/1", T],
  ["DELETE", "/api/relatorios/1/pecas/1", T],
  ["POST", "/api/relatorios/1/horas", T],
  ["DELETE", "/api/relatorios/1/horas/1", T],
  ["POST", "/api/relatorios/1/fotos", T],
  ["GET", "/api/fotos/1", ET],
  ["PATCH", "/api/fotos/1", T],
  ["DELETE", "/api/fotos/1", T],
  ["POST", "/api/relatorios/1/enviar", T],
  ["POST", "/api/relatorios/1/status", E],
  ["POST", "/api/relatorios/1/reabrir", E],
  ["GET", "/api/site/admin", A],
  ["PUT", "/api/site/admin", A],
  ["POST", "/api/site/fotos", A],
  ["GET", "/api/site/versoes", A],
  ["POST", "/api/site/versoes/1/restaurar", A],
];

let cookies;
let tecnico;
beforeEach(async () => {
  const admin = (await entrarEscritorio()).cookie;
  const equipe = (await entrarEscritorio({ nome: "Bia Equipe", email: "bia@atraseven.com.br", papel: "equipe" })).cookie;
  cookies = { admin, equipe, tablet: await ativarTablet(admin) };
  tecnico = await criarTecnico();
});

describe("matriz de permissões", () => {
  for (const [metodo, caminho, permitidos] of ROTAS) {
    it(`${metodo} ${caminho} → ${permitidos.join(", ")}`, async () => {
      const corpo = metodo === "GET" || metodo === "DELETE" ? undefined : {};
      expect((await chamar(metodo, caminho, { corpo })).status).toBe(401);
      for (const papel of ["admin", "equipe", "tablet"]) {
        const { status } = await chamar(metodo, caminho, { corpo, cookie: cookies[papel], tecnico });
        if (permitidos.includes(papel)) expect([401, 403], `${papel} deveria passar`).not.toContain(status);
        else expect(status, `${papel} deveria receber 403`).toBe(403);
      }
    });
  }
});
