/**
 * setup.js | Antes de CADA teste: zera D1 e R2 e aplica as migrações.
 * O plugin não isola o armazenamento entre testes sozinho, por isso o reset.
 */
import { env, applyD1Migrations, reset } from "cloudflare:test";
import { beforeEach } from "vitest";

beforeEach(async () => {
  await reset();
  await applyD1Migrations(env.DB, env.TEST_MIGRATIONS);
});
