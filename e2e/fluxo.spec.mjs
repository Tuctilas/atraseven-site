/**
 * e2e/fluxo.spec.mjs | O caminho completo do relatório, como a spec pede
 * (seção 10): dois tablets no mesmo relatório e o escritório recebendo.
 * Os testes rodam em série e dividem o estado (o mesmo relatório).
 */
import { test, expect } from "@playwright/test";

const TABLET = { viewport: { width: 1024, height: 768 }, hasTouch: true };
const PC = { viewport: { width: 1366, height: 800 } };
const OS = "OS-E2E-1";
// PNG de 1×1 pixel: o app comprime para JPEG antes de enviar.
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");

test.describe.serial("galpão e escritório", () => {
  let escritorio;
  let tabletA;
  let tabletB;
  let codigoTablet2;

  test.beforeAll(async ({ browser }) => {
    escritorio = await (await browser.newContext(PC)).newPage();
    tabletA = await (await browser.newContext(TABLET)).newPage();
    tabletB = await (await browser.newContext(TABLET)).newPage();
    // Confirmações (reabrir, remover) são aceitas.
    for (const p of [escritorio, tabletA, tabletB]) p.on("dialog", (d) => d.accept());
  });

  test("o escritório entra e autoriza um segundo tablet", async () => {
    const p = escritorio;
    await p.goto("/sistema/#/entrar");
    await p.getByLabel("E-mail").fill("teste@atraseven.local");
    await p.getByLabel("Senha", { exact: true }).fill("senha-local-123");
    await p.getByRole("button", { name: "Entrar" }).click();
    await expect(p.getByRole("heading", { name: "Relatórios" })).toBeVisible();

    await p.getByRole("link", { name: "Tablets" }).click();
    await p.getByRole("button", { name: "Autorizar tablet" }).click();
    await p.getByLabel(/Nome do tablet/).fill("Tablet 2");
    await p.getByRole("button", { name: "Gerar código" }).click();
    codigoTablet2 = (await p.locator(".e-codigo-numero").textContent()).trim();
    expect(codigoTablet2).toMatch(/^\d{6}$/);
  });

  test("o tablet A ativa, cria o relatório, responde dois itens e tira uma foto", async () => {
    const p = tabletA;
    await p.goto("/sistema/");
    await p.getByLabel("Código").fill("123456");
    await p.getByRole("button", { name: "Ativar" }).click();
    await p.getByRole("button", { name: "João Técnico" }).click();

    await p.getByRole("button", { name: "+ Novo relatório" }).click();
    await p.getByRole("button", { name: /Mineradora Alfa/ }).click();
    await p.getByRole("button", { name: /SEW S67/ }).click();
    await p.getByLabel("Nº da OS").fill(OS);
    await p.getByLabel("Defeito relatado").fill("Ruído alto e vazamento");
    await p.getByRole("button", { name: "Criar relatório" }).click();
    await expect(p.getByText("0 de 8 itens respondidos")).toBeVisible();

    const itens = p.locator(".item");
    await itens.nth(0).getByRole("button", { name: "OK" }).click();
    await itens.nth(1).getByRole("button", { name: "Atenção" }).click();
    await expect(p.getByText("2 de 8 itens respondidos")).toBeVisible();

    await p.getByRole("link", { name: "Fotos" }).click();
    await p.getByRole("button", { name: "Dano" }).click();
    await p.locator("input[type=file][multiple]").setInputFiles({ name: "coroa.png", mimeType: "image/png", buffer: PNG });
    await expect(p.locator(".grade-fotos .foto:not(.foto-pendente)")).toHaveCount(1);
    await expect(p.locator(".salvamento")).toHaveText("Salvo ✓");
  });

  test("o tablet B continua o mesmo relatório, completa e envia", async () => {
    const p = tabletB;
    await p.goto("/sistema/");
    await p.getByLabel("Código").fill(codigoTablet2);
    await p.getByRole("button", { name: "Ativar" }).click();
    await p.getByRole("button", { name: "Maria Souza" }).click();

    const cartao = p.getByRole("link", { name: new RegExp(OS) });
    await expect(cartao).toContainText("Atualizado por João Técnico");
    await cartao.click();
    await expect(p.getByText("2 de 8 itens respondidos")).toBeVisible();

    const itens = p.locator(".item");
    for (const i of [2, 3, 5]) await itens.nth(i).getByRole("button", { name: "OK" }).click();
    const folga = itens.nth(4).getByRole("textbox");
    await folga.fill("0,18");
    await folga.blur();
    await itens.nth(6).getByRole("button", { name: "+ Observação" }).click();
    const obs = itens.nth(6).locator("textarea");
    await obs.fill("Sem acesso para medir");
    await obs.blur();
    const parecer = itens.nth(7).locator("textarea").first();
    await parecer.fill("Trocar retentores e rolamentos.");
    await parecer.blur();
    await expect(p.getByText("8 de 8 itens respondidos")).toBeVisible();

    await p.getByRole("link", { name: "Peças e horas" }).click();
    await p.getByRole("button", { name: "+ Adicionar peça" }).click();
    await p.getByLabel("Descrição").fill("Retentor 45x62x8");
    await p.getByLabel("Quantidade").fill("2");
    await p.getByRole("button", { name: "Salvar peça" }).click();
    await p.getByRole("button", { name: "+ Lançar horas" }).click();
    await p.getByRole("button", { name: "Mais 15 minutos" }).click();
    await p.getByRole("button", { name: "Salvar horas" }).click();
    await expect(p.getByText("Retentor 45x62x8 · 2 · Trocada")).toBeVisible();
    await expect(p.getByText(/Maria Souza · .* · 1,25 h/)).toBeVisible();

    await p.getByRole("link", { name: /Enviar/ }).click();
    await expect(p.getByText("Tudo preenchido e salvo.")).toBeVisible();
    await p.getByRole("button", { name: "Enviar ao escritório" }).click();
    await p.getByRole("button", { name: "Sim, enviar" }).click();
    await expect(p.getByText(`Relatório da OS ${OS} enviado ao escritório.`)).toBeVisible();
    await expect(p.getByRole("link", { name: new RegExp(OS) })).toHaveCount(0);
  });

  test("o escritório vê o enviado destacado, marca recebido e reabre", async () => {
    const p = escritorio;
    await p.getByRole("link", { name: /Relatórios/ }).click();
    const linha = p.locator("tr", { hasText: OS });
    await expect(linha).toHaveClass(/e-nao-visto/);
    await expect(p.locator(".e-menu-item .selo")).toHaveText("1");

    await linha.getByRole("link", { name: OS }).click();
    await expect(p.getByRole("heading", { name: `OS ${OS}` })).toBeVisible();
    await expect(p.locator(".e-linha-status")).toContainText("Enviado por Maria Souza");
    await expect(p.locator(".e-menu-item .selo")).toHaveCount(0);
    await expect(p.getByRole("cell", { name: "Retentor 45x62x8" })).toBeVisible();
    await expect(p.locator(".e-fotos img")).toHaveCount(1);

    await p.getByRole("button", { name: "Marcar como recebido" }).click();
    await expect(p.locator(".e-linha-status .e-status")).toHaveText("Recebido");
    await p.getByRole("button", { name: "Reabrir" }).click();
    await expect(p.locator(".e-linha-status .e-status")).toHaveText("Em andamento");
    await expect(p.locator(".e-eventos li")).toHaveCount(4);
  });

  test("o relatório reaberto volta para os tablets", async () => {
    await tabletB.reload();
    await expect(tabletB.getByRole("link", { name: new RegExp(OS) })).toBeVisible();
  });
});
