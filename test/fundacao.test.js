import { env } from "cloudflare:test";
import { it, expect } from "vitest";

const TABELAS = [
  "clientes", "codigos_ativacao", "equipamentos", "eventos", "fotos", "horas",
  "itens_checklist", "pecas", "relatorio_itens", "relatorios", "sessoes",
  "tablets", "tecnicos", "tentativas", "tipos_redutor", "usuarios_escritorio",
];

it("a migração inicial cria todas as tabelas", async () => {
  const { results } = await env.DB.prepare(
    "SELECT name FROM sqlite_master WHERE type = 'table'"
  ).all();
  expect(results.map((r) => r.name)).toEqual(expect.arrayContaining(TABELAS));
});

it("chaves estrangeiras são respeitadas", async () => {
  const agora = new Date().toISOString();
  await expect(
    env.DB.prepare(
      "INSERT INTO equipamentos (cliente_id, tipo_id, criado_em, atualizado_em) VALUES (999, 999, ?, ?)"
    ).bind(agora, agora).run()
  ).rejects.toThrow(/FOREIGN KEY/);
});

it("o bucket de fotos está disponível", async () => {
  await env.FOTOS.put("teste/a.txt", "oi");
  expect(await (await env.FOTOS.get("teste/a.txt")).text()).toBe("oi");
});
