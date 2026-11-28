/**
 * playwright.config.mjs | Testes E2E do sistema (/sistema) no Edge já
 * instalado no PC (channel "msedge": nenhum navegador é baixado).
 *
 *   npm run e2e
 *
 * Um teste depende do outro (o mesmo relatório passa do tablet para o
 * escritório), por isso rodam em série, num servidor e banco próprios.
 */
import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "e2e",
  timeout: 90_000,
  expect: { timeout: 10_000 },
  workers: 1,
  fullyParallel: false,
  reporter: [["list"]],
  use: {
    baseURL: "http://localhost:8799",
    channel: "msedge",
    locale: "pt-BR",
    timezoneId: "America/Sao_Paulo",
    trace: "retain-on-failure",
  },
  webServer: {
    command: "node e2e/servidor.mjs",
    url: "http://localhost:8799/sistema/",
    reuseExistingServer: false,
    timeout: 180_000,
  },
});
