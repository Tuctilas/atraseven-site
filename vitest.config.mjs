/**
 * vitest.config.mjs | Testes da API do sistema, rodando dentro do runtime
 * da Cloudflare (workerd) com D1 e R2 locais, lidos do wrangler.toml.
 * HOSTS_DA_API fica vazia: os testes chamam a API em https://teste.local
 * (a trava de endereço tem testes próprios, em test/seguranca.test.js).
 */
import { defineConfig } from "vitest/config";
import { cloudflareTest, readD1Migrations } from "@cloudflare/vitest-plugin";

export default defineConfig(async () => {
  const migracoes = await readD1Migrations("./migrations");
  return {
    plugins: [
      cloudflareTest({
        wrangler: { configPath: "./wrangler.toml" },
        miniflare: {
          bindings: {
            TEST_MIGRATIONS: migracoes,
            // Resend de mentira: os testes interceptam o fetch, e o endereço
            // .invalid nunca resolve, então nenhum e-mail sai de verdade.
            RESEND_API_KEY: "re_teste",
            RESEND_API_BASE: "https://resend.invalid",
            // Fixos aqui para um .dev.vars local não mudar os testes: os links
            // de senha saem com o endereço da produção, e a trava de endereço da
            // API fica desligada (os testes chamam https://teste.local).
            SITE_URL: "https://www.atraseven.com.br",
            HOSTS_DA_API: "",
          },
        },
      }),
    ],
    test: {
      setupFiles: ["./test/setup.js"],
      include: ["test/**/*.test.js"],
    },
  };
});
