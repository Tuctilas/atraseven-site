/**
 * e2e/caixa.spec.mjs | Caixa e dashboard (spec do caixa, seção 9): o admin
 * abre o dia com uma sobra e lança o ajuste (duplo clique lança uma vez só),
 * lança uma entrada paga para um cliente (escolhido com Enter na busca), fecha
 * o dia sem diferença e vê o valor no dashboard; a equipe não vê nem abre as telas.
 * Roda antes dos outros arquivos (ordem alfabética), no mesmo banco de testes.
 */
import { test, expect } from "@playwright/test";

const PC = { viewport: { width: 1366, height: 800 } };

async function entrar(p, email) {
  await p.goto("/sistema/#/entrar");
  await p.getByLabel("E-mail").fill(email);
  await p.getByLabel("Senha", { exact: true }).fill("senha-local-123");
  await p.getByRole("button", { name: "Entrar" }).click();
  await expect(p.getByRole("heading", { name: "Relatórios" })).toBeVisible();
}

test.describe.serial("caixa e dashboard", () => {
  let admin;

  test.beforeAll(async ({ browser }) => {
    admin = await (await browser.newContext(PC)).newPage();
    admin.on("dialog", (d) => d.accept());
  });

  test("o admin abre o dia, lança o ajuste e uma entrada paga para um cliente e fecha o dia", async () => {
    await entrar(admin, "teste@atraseven.local");
    await admin.getByRole("link", { name: "Caixa", exact: true }).click();
    await expect(admin.getByRole("heading", { name: "Caixa", exact: true })).toBeVisible();
    const faixa = admin.locator(".cx-faixa");
    await expect(faixa).toContainText("Caixa fechado");

    await admin.getByRole("button", { name: "Abrir o dia" }).click();
    await admin.getByLabel("Valor contado no caixa (R$)").fill("0,10");
    await admin.getByRole("button", { name: "Abrir", exact: true }).click();
    await expect(admin.locator(".cx-resultado")).toHaveText(/Caixa aberto\. Sobra de R\$ 0,10\./);
    // Duplo clique no ajuste: o botão trava enquanto envia, então entra um ajuste só (o saldo abaixo confere).
    await admin.getByRole("button", { name: "Lançar ajuste de R$ 0,10" }).dblclick();
    await expect(faixa).toContainText("Saldo do caixa: R$ 0,10");
    await expect(admin.locator(".e-tabela tbody tr", { hasText: "Ajuste na abertura do caixa" })).toHaveCount(1);

    await admin.getByRole("button", { name: "+ Entrada" }).click();
    const form = admin.locator("form", { hasText: "Nova entrada" });
    await form.getByLabel("Descrição").fill("Revisão do redutor TR-01");
    await form.getByLabel("Valor (R$)").fill("1.500,00");
    await form.getByLabel("Categoria").selectOption({ label: "Serviço/Manutenção" });
    // Enter na busca escolhe o primeiro cliente achado e não envia o formulário.
    await form.getByLabel("Cliente (opcional)").fill("Mineradora");
    await expect(form.getByRole("button", { name: /^Mineradora Alfa/ })).toBeVisible();
    await form.getByLabel("Cliente (opcional)").press("Enter");
    await expect(form.locator(".e-chip")).toContainText("Mineradora Alfa");
    await form.getByLabel("Já pago (entra no caixa de hoje)").check();
    await form.getByRole("button", { name: "Salvar" }).click();

    const linha = admin.locator(".e-tabela tbody tr", { hasText: "Revisão do redutor TR-01" });
    await expect(linha).toContainText("R$ 1.500,00");
    await expect(linha).toContainText("Mineradora Alfa");
    await expect(linha).toContainText("Pago");
    await expect(faixa).toContainText("Saldo do caixa: R$ 1.500,10");
    await expect(admin.locator(".cx-totais")).toContainText("Resultado (pagos e a vencer) R$ 1.500,10");

    await admin.getByRole("button", { name: "Fechar o dia" }).click();
    await admin.getByLabel("Valor contado no caixa (R$)").fill("1.500,10");
    await admin.getByRole("button", { name: "Fechar", exact: true }).click();
    await expect(admin.locator(".cx-resultado")).toHaveText(/fechado\. Sem diferença\./);
    await expect(linha).toContainText("dia fechado");
    await expect(linha.getByRole("button", { name: "Editar" })).toHaveCount(0);
    await expect(linha.getByRole("button", { name: "Estornar" })).toHaveCount(0);
  });

  test("o dashboard mostra o saldo, a entrada do mês e o cliente", async () => {
    await admin.getByRole("link", { name: "Dashboard", exact: true }).click();
    await expect(admin.getByRole("heading", { name: "Dashboard", exact: true })).toBeVisible();
    await expect(admin.locator(".cx-cartao", { hasText: "Saldo do caixa" })).toContainText("R$ 1.500,10");
    await expect(admin.locator(".cx-cartao", { hasText: "Entradas no mês" })).toContainText("R$ 1.500,10");
    await expect(admin.locator(".cx-grafico").first()).toBeVisible();
    await expect(admin.locator(".cx-top tbody tr").first()).toContainText("Mineradora Alfa");
  });

  test("a equipe não vê o caixa nem o dashboard", async ({ browser }) => {
    const equipe = await (await browser.newContext(PC)).newPage();
    await entrar(equipe, "equipe@atraseven.local");
    await expect(equipe.getByRole("link", { name: "Caixa", exact: true })).toHaveCount(0);
    await expect(equipe.getByRole("link", { name: "Dashboard", exact: true })).toHaveCount(0);
    for (const tela of ["caixa", "dashboard"]) {
      await equipe.goto(`/sistema/#/${tela}`);
      await expect(equipe.getByRole("heading", { name: "Sem permissão" })).toBeVisible();
    }
  });
});
