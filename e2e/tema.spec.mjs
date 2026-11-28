/**
 * e2e/tema.spec.mjs | Modo escuro do site: segue o aparelho quando não há
 * escolha guardada; o botão do topo troca e a escolha fica guardada.
 */
import { test, expect } from "@playwright/test";

test("sem escolha guardada, o site segue o tema do aparelho", async ({ browser }) => {
  const escuro = await (await browser.newContext({ colorScheme: "dark" })).newPage();
  await escuro.goto("/");
  await expect(escuro.locator("html")).toHaveAttribute("data-tema", "escuro");
  const claro = await (await browser.newContext({ colorScheme: "light" })).newPage();
  await claro.goto("/");
  await expect(claro.locator("html")).toHaveAttribute("data-tema", "claro");
});

test("o botão do topo troca o tema e a escolha fica guardada", async ({ browser }) => {
  const p = await (await browser.newContext({ colorScheme: "light", viewport: { width: 1366, height: 800 } })).newPage();
  await p.goto("/");
  await p.getByRole("button", { name: "Ativar modo escuro" }).click();
  await expect(p.locator("html")).toHaveAttribute("data-tema", "escuro");
  await expect(p.getByRole("button", { name: "Ativar modo claro" })).toHaveAttribute("aria-pressed", "true");
  await p.reload();
  await expect(p.locator("html")).toHaveAttribute("data-tema", "escuro");
  expect(await p.evaluate(() => getComputedStyle(document.body).backgroundColor)).toBe("rgb(15, 21, 19)");
});
