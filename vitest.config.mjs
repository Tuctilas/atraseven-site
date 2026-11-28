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
            // Fixa aqui para um .dev.vars local não mudar os testes: a trava de
            // endereço da API fica desligada (os testes chamam https://teste.local,
            // e os links de senha saem com esse endereço).
            HOSTS_DA_API: "",
          },
        },
      }),
    ],
    test: {
      setupFiles: ["./test/setup.js"],
      include: ["test/**/*.test.js"],
      // Os testes que percorrem muitas rotas (matriz de papéis, módulos) passam
      // de 5 s com a máquina carregada; 20 s evita falha falsa sem esconder travas.
      testTimeout: 20000,
    },
  };
});
