/**
 * e2e/convite.spec.mjs | Convite pela tela Usuários: o admin cadastra a
 * pessoa só com nome e e-mail e copia o link do cartão; a pessoa abre o link
 * em outro computador, cria a própria senha e já entra; depois sai e entra
 * de novo com o e-mail e a senha nova. O servidor de testes não tem a chave
 * do Resend: o e-mail não sai, e o cartão mostra o link para o WhatsApp.
 */
import { test, expect } from "@playwright/test";

const PC = { viewport: { width: 1366, height: 800 } };
const NOME = "Carla Convidada";
const EMAIL = "carla@atraseven.local";
const SENHA = "chave-forte-2026";

test("o admin convida, e a pessoa cria a senha pelo link, entra, sai e entra de novo", async ({ browser }) => {
  // 1. O admin cadastra a pessoa.
  const admin = await (await browser.newContext({ ...PC, permissions: ["clipboard-read", "clipboard-write"] })).newPage();
  await admin.goto("/sistema/#/entrar");
  await admin.getByLabel("E-mail").fill("teste@atraseven.local");
  await admin.getByLabel("Senha", { exact: true }).fill("senha-local-123");
  await admin.getByRole("button", { name: "Entrar" }).click();
  await expect(admin.getByRole("heading", { name: "Relatórios" })).toBeVisible();

  await admin.getByRole("link", { name: "Usuários" }).click();
  await admin.getByRole("button", { name: "+ Novo usuário" }).click();
  await expect(admin.getByLabel(/Senha/)).toHaveCount(0);
  await admin.getByLabel("Nome").fill(NOME);
  await admin.getByLabel("E-mail").fill(EMAIL);
  await admin.getByRole("button", { name: "Salvar" }).click();

  // 2. O teste lê o link no cartão (e o botão copia o mesmo link).
  const cartao = admin.getByRole("status").filter({ hasText: "WhatsApp" });
  await expect(cartao.getByRole("heading", { name: `Convite para ${NOME}` })).toBeVisible();
  await expect(cartao).toContainText("Não deu para enviar o e-mail agora.");
  await expect(cartao).toContainText("Se preferir, mande este link para a pessoa pelo WhatsApp (vale por 72 horas):");
  const link = (await cartao.locator(".e-link-senha").textContent()).trim();
  expect(link).toMatch(/^http:\/\/localhost:8799\/sistema\/#\/senha\/[0-9a-f]{64}$/);
  await cartao.getByRole("button", { name: "Copiar link" }).click();
  await expect(admin.getByText("Link copiado.")).toBeVisible();
  expect(await admin.evaluate(() => navigator.clipboard.readText())).toBe(link);
  const linha = admin.locator("tr", { hasText: EMAIL });
  await expect(linha).toContainText("Convite pendente");
  await expect(linha.getByRole("button", { name: "Reenviar convite" })).toBeVisible();

  // Aberto no computador do admin (outra pessoa conectada), o link avisa que a
  // sessão vai trocar. Só abrir não gasta o link.
  await admin.goto(link);
  await expect(admin.getByText(`Você está conectado como Escritório Teste. Ao salvar, entra como ${NOME}.`)).toBeVisible();
  await admin.goto("/sistema/#/usuarios");
  await expect(linha).toContainText("Convite pendente");

  // 3. A pessoa abre o link num computador novo (sem sessão) e cria a senha.
  const pessoa = await (await browser.newContext(PC)).newPage();
  await pessoa.goto(link);
  await expect(pessoa.getByRole("heading", { name: "Criar sua senha" })).toBeVisible();
  await expect(pessoa.getByText(`Olá, ${NOME}.`, { exact: false })).toBeVisible();
  const historicoAntes = await pessoa.evaluate(() => history.length);
  await pessoa.getByLabel(/^Senha nova/).fill(SENHA);
  await pessoa.getByLabel("Repita a senha").fill(SENHA);
  await pessoa.getByRole("button", { name: "Salvar e entrar" }).click();

  // 4. Entrou. O endereço com o token foi trocado, não empilhado: o Voltar não volta ao link.
  await expect(pessoa.getByRole("heading", { name: "Relatórios" })).toBeVisible();
  expect(await pessoa.evaluate(() => [location.hash, history.length])).toEqual(["#/relatorios", historicoAntes]);
  await expect(pessoa.getByRole("navigation", { name: "Menu do escritório" })).toContainText(NOME);

  // 5. Sai e entra de novo com o e-mail e a senha nova.
  await pessoa.getByRole("button", { name: "Sair", exact: true }).click();
  await pessoa.getByLabel("E-mail").fill(EMAIL);
  await pessoa.getByLabel("Senha", { exact: true }).fill(SENHA);
  await pessoa.getByRole("button", { name: "Entrar" }).click();
  await expect(pessoa.getByRole("heading", { name: "Relatórios" })).toBeVisible();

  // Para o admin, o convite não está mais pendente: o botão agora é o de nova senha.
  await admin.reload();
  await expect(linha).toContainText("Ativo");
  await expect(linha.getByRole("button", { name: "Link de nova senha" })).toBeVisible();
});
