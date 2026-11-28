/**
 * vitest.config.mjs | Testes da API do sistema, rodando dentro do runtime
 * da Cloudflare (workerd) com D1 e R2 locais, lidos do wrangler.toml.
 */
import { defineConfig } from "vitest/config";
import { cloudflareTest, readD1Migrations } from "@cloudflare/vitest-plugin";

export default defineConfig(async () => {
  const migracoes = await readD1Migrations("./migrations");
  return {
    plugins: [
      cloudflareTest({
        wrangler: { configPath: "./wrangler.toml" },
        miniflare: { bindings: { TEST_MIGRATIONS: migracoes } },
      }),
    ],
    test: {
      setupFiles: ["./test/setup.js"],
      include: ["test/**/*.test.js"],
    },
  };
});
