import { env } from "cloudflare:test";
import { it, expect } from "vitest";

const TABELAS = [
  "clientes", "codigos_ativacao", "equipamentos", "eventos", "fotos", "horas",
  "itens_checklist", "pecas", "relatorio_itens", "relatorios", "sessoes",
  "tablets", "tecnicos", "tentativas", "tipos_redutor", "usuarios_escritorio", "site_versoes",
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

it("usuário do escritório nasce equipe e o papel aceita só admin ou equipe", async () => {
  const { papel } = await env.DB.prepare(
    "INSERT INTO usuarios_escritorio (nome, email, senha_hash, senha_salt, criado_em) VALUES ('X', 'x@x.com', 'h', 's', ?) RETURNING papel"
  ).bind(new Date().toISOString()).first();
  expect(papel).toBe("equipe");
  await expect(env.DB.prepare("UPDATE usuarios_escritorio SET papel = 'dono'").run()).rejects.toThrow(/CHECK/);
});
