/**
 * e2e/site.spec.mjs | Tela Site (spec do site no sistema, seção 12): o
 * admin troca o WhatsApp e põe uma foto, e o site mostra; restaurar pelo
 * histórico volta o site ao anterior; a equipe vê só o que o admin liberou
 * (padrão: Relatórios e Clientes), e o admin libera o Site pela tela Usuários.
 * Roda depois de fluxo.spec.mjs, no mesmo servidor e banco de testes.
 */
import { test, expect } from "@playwright/test";

const PC = { viewport: { width: 1366, height: 800 } };
// PNG de 1×1 pixel: pequeno, vai sem compressão.
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");

async function entrar(p, email) {
  await p.goto("/sistema/#/entrar");
  await p.getByLabel("E-mail").fill(email);
  await p.getByLabel("Senha", { exact: true }).fill("senha-local-123");
  await p.getByRole("button", { name: "Entrar" }).click();
  await expect(p.getByRole("heading", { name: "Relatórios" })).toBeVisible();
}

test.describe.serial("site no sistema", () => {
  let admin;
  let site;

  test.beforeAll(async ({ browser }) => {
    admin = await (await browser.newContext(PC)).newPage();
    site = await (await browser.newContext(PC)).newPage();
    // Confirmações (restaurar) são aceitas.
    admin.on("dialog", (d) => d.accept());
  });

  test("o admin troca o WhatsApp e põe uma foto; o site mostra", async () => {
    await entrar(admin, "teste@atraseven.local");
    await admin.getByRole("link", { name: "Site", exact: true }).click();
    await expect(admin.getByRole("heading", { name: "Site", exact: true })).toBeVisible();

    await admin.getByLabel("WhatsApp (como aparece no site)").fill("+55 (31) 4000-1234");
    await admin.getByRole("tab", { name: "Fotos" }).click();
    const apresentacao = admin.locator(".e-site-bloco").first();
    await apresentacao.locator("input[type=file]").setInputFiles({ name: "galpao.png", mimeType: "image/png", buffer: PNG });
    await expect(apresentacao.locator(".e-site-foto")).toHaveCount(1);
    await expect(admin.getByText("Alterações não publicadas")).toBeVisible();
    await admin.getByRole("button", { name: "Publicar no site" }).click();
    await expect(admin.getByText(/^Publicado em .* por Escritório Teste$/)).toBeVisible();

    await site.goto("/");
    await expect(site.locator("#c-whatsapp")).toHaveText("+55 (31) 4000-1234");
    await expect(site.locator("#pres-track img")).toHaveCount(1);
    await expect(site.locator("#pres-track img")).toHaveAttribute("src", /^\/fotos\/\d{13}-[0-9a-f]{8}-galpao\.png$/);
  });

  test("restaurar pelo histórico volta o site ao anterior", async () => {
    await admin.getByRole("tab", { name: "Histórico" }).click();
    const linhas = admin.locator(".e-tabela tbody tr");
    await expect(linhas).toHaveCount(2);
    await expect(linhas.nth(0)).toContainText("No ar");
    await linhas.nth(1).getByRole("button", { name: "Restaurar" }).click();
    await expect(linhas).toHaveCount(3);

    await site.reload();
    await expect(site.locator("#c-whatsapp")).toHaveText("+55 (31) 3033-0708");
    await expect(site.locator("#pres-carousel")).toBeHidden();
  });

  test("a equipe só vê Relatórios e Clientes", async ({ browser }) => {
    const p = await (await browser.newContext(PC)).newPage();
    await entrar(p, "equipe@atraseven.local");
    const menu = p.getByRole("navigation", { name: "Menu do escritório" });
    await expect(menu.getByRole("link")).toHaveText([/^Relatórios/, "Clientes"]);
    await p.goto("/sistema/#/site");
    await expect(p.getByRole("heading", { name: "Sem permissão" })).toBeVisible();
  });

  test("o admin libera o Site para a equipe, que vê no menu depois de recarregar; depois o admin desmarca", async ({ browser }) => {
    const equipe = await (await browser.newContext(PC)).newPage();
    await entrar(equipe, "equipe@atraseven.local");
    const menu = equipe.getByRole("navigation", { name: "Menu do escritório" });
    await expect(menu.getByRole("link")).toHaveText([/^Relatórios/, "Clientes"]);

    // 1. O admin marca "Site" para a equipe na tela Usuários (na folha do resumo): salva na hora.
    await admin.getByRole("link", { name: "Usuários" }).click();
    await expect(admin.locator("tr", { hasText: "teste@atraseven.local" })).toContainText("Tudo (admin)");
    const resumoEquipe = admin.locator("tr", { hasText: "equipe@atraseven.local" }).getByRole("button", { name: /liberado/ });
    const folha = admin.getByRole("dialog", { name: "O que Equipe Teste pode ver" });
    const caixaSite = folha.getByRole("checkbox", { name: "Site", exact: true });
    await resumoEquipe.click();
    await expect(caixaSite).not.toBeChecked();
    const salvou = admin.waitForResponse((r) => r.request().method() === "PATCH" && r.url().includes("/api/usuarios/"));
    await caixaSite.check();
    expect((await salvou).ok()).toBe(true);
    await expect(admin.getByText("Salvo.", { exact: true })).toBeVisible();
    await folha.getByRole("button", { name: "Pronto" }).click();

    // 2. A equipe recarrega, vê "Site" no menu e abre a tela.
    await equipe.reload();
    await expect(menu.getByRole("link")).toHaveText([/^Relatórios/, "Clientes", "Site"]);
    await menu.getByRole("link", { name: "Site", exact: true }).click();
    await expect(equipe.getByRole("heading", { name: "Site", exact: true })).toBeVisible();

    // 3. O admin desmarca, para não afetar os outros testes; recarregando, a equipe perde o Site.
    await resumoEquipe.click();
    const tirou = admin.waitForResponse((r) => r.request().method() === "PATCH" && r.url().includes("/api/usuarios/"));
    await caixaSite.uncheck();
    expect((await tirou).ok()).toBe(true);
    await folha.getByRole("button", { name: "Pronto" }).click();
    await equipe.reload();
    await expect(menu.getByRole("link")).toHaveText([/^Relatórios/, "Clientes"]);
    await expect(equipe.getByRole("heading", { name: "Sem permissão" })).toBeVisible();
  });
});
