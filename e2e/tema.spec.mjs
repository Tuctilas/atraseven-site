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

test("o sistema segue o tema do aparelho", async ({ browser }) => {
  const escuro = await (await browser.newContext({ colorScheme: "dark" })).newPage();
  await escuro.goto("/sistema/#/entrar");
  await expect(escuro.locator("html")).toHaveAttribute("data-tema", "escuro");
  await expect(escuro.locator('meta[name="theme-color"]')).toHaveAttribute("content", "#0f1513");
  await expect(escuro.locator(".logo-escuro").first()).toBeVisible();
  const claro = await (await browser.newContext({ colorScheme: "light" })).newPage();
  await claro.goto("/sistema/#/entrar");
  await expect(claro.locator("html")).toHaveAttribute("data-tema", "claro");
  await expect(claro.locator(".logo-claro").first()).toBeVisible();
});

test("no escritório, o botão do menu troca o tema e a escolha vale para o site", async ({ browser }) => {
  const p = await (await browser.newContext({ colorScheme: "light", viewport: { width: 1366, height: 800 } })).newPage();
  await p.goto("/sistema/#/entrar");
  await p.getByLabel("E-mail").fill("teste@atraseven.local");
  await p.getByLabel("Senha", { exact: true }).fill("senha-local-123");
  await p.getByRole("button", { name: "Entrar" }).click();
  await expect(p.getByRole("heading", { name: "Relatórios" })).toBeVisible();
  await p.getByRole("button", { name: "Modo escuro" }).click();
  await expect(p.locator("html")).toHaveAttribute("data-tema", "escuro");
  await expect(p.getByRole("button", { name: "Modo claro" })).toHaveAttribute("aria-pressed", "true");
  expect(await p.evaluate(() => getComputedStyle(document.body).backgroundColor)).toBe("rgb(15, 21, 19)");
  await p.goto("/");
  await expect(p.locator("html")).toHaveAttribute("data-tema", "escuro");
});
