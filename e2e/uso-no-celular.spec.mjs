/**
 * e2e/uso-no-celular.spec.mjs | O escritório num celular (375×812): as
 * liberações de Tablets e Usuários abrem numa folha que sobe de baixo,
 * o menu fica atrás do ☰ e as telas não rolam para o lado.
 * Roda por último (ordem alfabética), mas não depende dos outros arquivos.
 */
import { test, expect } from "@playwright/test";

const CELULAR = { viewport: { width: 375, height: 812 }, hasTouch: true, isMobile: true };
const TABLET = { viewport: { width: 1024, height: 768 }, hasTouch: true };

async function entrar(p, email) {
  await p.goto("/sistema/#/entrar");
  await p.getByLabel("E-mail").fill(email);
  await p.getByLabel("Senha", { exact: true }).fill("senha-local-123");
  await p.getByRole("button", { name: "Entrar" }).click();
  await expect(p.getByRole("heading", { name: "Relatórios" })).toBeVisible();
}

const salvou = (p, trecho) => p.waitForResponse((r) => r.request().method() === "PATCH" && r.url().includes(trecho));

test.describe.serial("escritório no celular", () => {
  let admin;

  test.beforeAll(async ({ browser }) => {
    admin = await (await browser.newContext(CELULAR)).newPage();
    admin.on("dialog", (d) => d.accept());
    await entrar(admin, "teste@atraseven.local");
  });

  test("o menu fica atrás do ☰ e fecha ao escolher, ao tocar fora e com Esc", async () => {
    await admin.goto("/sistema/#/relatorios");
    const menu = admin.getByRole("navigation", { name: "Menu do escritório" });
    const botao = admin.getByRole("button", { name: /^Abrir menu/ });
    await expect(menu).toBeHidden();
    await expect(admin.locator(".e-barra-titulo")).toHaveText("Relatórios");

    await botao.click();
    await expect(menu).toBeVisible();
    await expect(menu.getByRole("button", { name: "Sair", exact: true })).toBeVisible();
    for (const botaoDoRodape of await menu.locator(".e-menu-rodape .botao-link").all()) {
      expect((await botaoDoRodape.boundingBox()).height).toBeGreaterThanOrEqual(48);
    }
    await menu.getByRole("link", { name: "Tablets" }).click();
    await expect(admin.getByRole("heading", { name: "Tablets" })).toBeVisible();
    await expect(menu).toBeHidden();
    await expect(admin.locator(".e-barra-titulo")).toHaveText("Tablets");

    await botao.click();
    await expect(menu).toBeVisible();
    await admin.keyboard.press("Escape");
    await expect(menu).toBeHidden();
    await expect(botao).toBeFocused();

    await botao.click();
    await admin.mouse.click(187, 780); // no fundo escurecido, abaixo da gaveta
    await expect(menu).toBeHidden();
  });

  test("a barra do ☰ fica no topo quando a página rola", async () => {
    await admin.goto("/sistema/#/relatorios");
    await expect(admin.locator(".e-barra-titulo")).toHaveText("Relatórios");
    // Garante uma página bem mais alta que a tela, qualquer que seja o conteúdo.
    try {
      await admin.evaluate(() => {
        const espaco = document.createElement("div");
        espaco.id = "espaco-teste";
        espaco.style.height = "3000px";
        document.querySelector(".e-conteudo").append(espaco);
        window.scrollTo(0, 400);
      });
      await expect.poll(() => admin.evaluate(() => window.scrollY)).toBeGreaterThan(300);
      const caixa = await admin.locator(".e-barra-celular").boundingBox();
      expect(caixa.y).toBeLessThanOrEqual(1);
      expect(caixa.y).toBeGreaterThanOrEqual(-1);
    } finally {
      // Não deixa o espaçador nem a rolagem para os próximos testes.
      await admin.evaluate(() => {
        document.getElementById("espaco-teste")?.remove();
        window.scrollTo(0, 0);
      });
    }
  });

  test("as liberações do usuário abrem numa folha no rodapé e salvam na hora", async () => {
    await admin.goto("/sistema/#/usuarios");
    await expect(admin.getByRole("heading", { name: "Usuários do escritório" })).toBeVisible();
    const linha = admin.locator("tr", { hasText: "equipe@atraseven.local" });
    const resumo = linha.getByRole("button", { name: /liberado/ });
    await expect(resumo).toHaveText(/2 de 6 liberados/);
    // A caixa não fica mais solta na linha.
    await expect(linha.getByRole("checkbox")).toHaveCount(0);

    await resumo.click();
    const folha = admin.getByRole("dialog", { name: "O que Equipe Teste pode ver" });
    await expect(folha).toBeVisible();
    // Presa no rodapé da tela.
    const caixa = await folha.boundingBox();
    expect(Math.round(caixa.y + caixa.height)).toBeGreaterThanOrEqual(810);

    const patch = salvou(admin, "/api/usuarios/");
    await folha.getByRole("checkbox", { name: "Técnicos" }).check();
    expect((await patch).ok()).toBe(true);
    await folha.getByRole("button", { name: "Pronto" }).click();
    await expect(folha).toBeHidden();
    await expect(resumo).toHaveText(/3 de 6 liberados/);

    await admin.reload();
    await expect(resumo).toHaveText(/3 de 6 liberados/);

    // Volta como estava, para não afetar os outros testes.
    await resumo.click();
    const volta = salvou(admin, "/api/usuarios/");
    await folha.getByRole("checkbox", { name: "Técnicos" }).uncheck();
    expect((await volta).ok()).toBe(true);
    await admin.keyboard.press("Escape");
    await expect(folha).toBeHidden();
    await expect(resumo).toHaveText(/2 de 6 liberados/);
  });

  test("o que o tablet pode fazer abre na folha", async ({ browser }) => {
    // Um tablet próprio deste teste: o admin autoriza e o tablet ativa.
    await admin.goto("/sistema/#/tablets");
    await admin.getByRole("button", { name: "Autorizar tablet" }).click();
    await admin.getByLabel(/Nome do tablet/).fill("Tablet celular");
    await admin.getByRole("button", { name: "Gerar código" }).click();
    const codigo = (await admin.locator(".e-codigo-numero").textContent()).trim();
    const tablet = await (await browser.newContext(TABLET)).newPage();
    await tablet.goto("/sistema/");
    await tablet.getByLabel("Código").fill(codigo);
    await tablet.getByRole("button", { name: "Ativar" }).click();
    await expect(tablet.getByRole("button", { name: "João Técnico" })).toBeVisible();
    await admin.getByRole("button", { name: "Pronto" }).click();

    const linha = admin.locator("tr", { hasText: "Tablet celular" });
    const resumo = linha.getByRole("button", { name: /liberado/ });
    await expect(resumo).toHaveText(/Tudo liberado/);
    await resumo.click();
    const folha = admin.getByRole("dialog", { name: "O que o Tablet celular pode fazer" });
    const patch = salvou(admin, "/api/tablets/");
    await folha.getByRole("checkbox", { name: "Ver histórico" }).uncheck();
    expect((await patch).ok()).toBe(true);
    await folha.getByRole("button", { name: "Pronto" }).click();
    await expect(resumo).toHaveText(/2 de 3 liberados/);
    await admin.reload();
    await expect(resumo).toHaveText(/2 de 3 liberados/);
  });

  test("nenhuma tela do escritório rola para o lado", async () => {
    const telas = ["#/relatorios", "#/clientes", "#/tecnicos", "#/tipos", "#/tablets", "#/usuarios", "#/site"];
    for (const hash of telas) {
      await admin.goto(`/sistema/${hash}`);
      await expect(admin.locator(".e-titulo")).toBeVisible();
      await admin.waitForLoadState("networkidle");
      const sobra = await admin.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(sobra, `${hash} rola para o lado`).toBeLessThanOrEqual(0);
    }
    const sobraDe = () => admin.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    const semSobra = async (nome) => expect(await sobraDe(), `${nome} rola para o lado`).toBeLessThanOrEqual(0);

    // Um cliente e o equipamento dele (histórico).
    await admin.goto("/sistema/#/clientes");
    await admin.getByRole("link", { name: "Mineradora Alfa" }).click();
    await expect(admin.locator('a[href^="#/equipamentos/"]').first()).toBeVisible();
    await semSobra("cliente");
    await admin.locator('a[href^="#/equipamentos/"]').first().click();
    // Só existe na tela do equipamento, e só depois de os dados chegarem.
    await expect(admin.getByRole("heading", { name: "Histórico de manutenções" })).toBeVisible();
    await semSobra("equipamento");

    // Um tipo.
    await admin.goto("/sistema/#/tipos");
    await admin.getByRole("link", { name: "Coroa e sem-fim" }).first().click();
    // O título "Checklist · nome" só aparece com os dados carregados (a lista de tipos não tem).
    await expect(admin.locator(".e-titulo")).toContainText("Checklist ·");
    await semSobra("tipo");

    // Aba Histórico do site (não é a que abre por padrão).
    await admin.goto("/sistema/#/site");
    await admin.getByRole("tab", { name: "Histórico" }).click();
    await expect(admin.locator("table.e-tabela")).toBeVisible();
    await semSobra("site/histórico");

    // Um relatório com checklist, peças e horas. Não depende de outro arquivo:
    // se a lista estiver vazia, esta parte é pulada.
    await admin.goto("/sistema/#/relatorios");
    // Espera a lista assentar: ou tem linhas, ou mostra "Nenhum relatório".
    await expect(admin.locator(".e-tabela tbody tr, .vazio").first()).toBeVisible();
    const osLinks = admin.locator('.e-tabela a[href^="#/relatorios/"]');
    if ((await osLinks.count()) > 0) {
      await osLinks.first().click();
      await expect(admin.getByRole("heading", { name: "Checklist" })).toBeVisible();
      await admin.waitForLoadState("networkidle");
      await semSobra("relatório");
      test.info().annotations.push({ type: "verificado", description: "relatório com checklist, peças e horas" });
    } else {
      test.info().annotations.push({ type: "pulado", description: "sem relatório na lista" });
    }
  });

  test("na tela de um tipo, o nome do item é o título do cartão e a Ordem vem depois", async ({ browser }) => {
    await admin.goto("/sistema/#/tipos");
    await admin.getByRole("link", { name: "Coroa e sem-fim" }).first().click();
    await expect(admin.locator(".e-titulo")).toContainText("Checklist ·");
    const linha = admin.locator(".e-tabela tbody tr").first();
    const item = await linha.locator("td.e-titulo-cartao").boundingBox();
    const ordem = linha.locator("td.e-ordem");
    const seta = await ordem.getByRole("button", { name: /^Descer / }).boundingBox();
    expect(item.y).toBeLessThan(seta.y);
    expect(await ordem.evaluate((td) => getComputedStyle(td).fontSize)).not.toBe("20px");
    expect(await ordem.evaluate((td) => getComputedStyle(td, "::before").content)).toBe('"Ordem"');

    // No PC a tabela continua como antes: a Ordem é a primeira coluna.
    const pc = await (await browser.newContext({ viewport: { width: 1280, height: 800 } })).newPage();
    await entrar(pc, "teste@atraseven.local");
    await pc.goto("/sistema/#/tipos");
    await pc.getByRole("link", { name: "Coroa e sem-fim" }).first().click();
    await expect(pc.locator(".e-titulo")).toContainText("Checklist ·");
    await expect(pc.locator(".e-tabela tbody tr").first().locator("td").first()).toHaveClass(/e-ordem/);
    await pc.context().close();
  });

  test("na lista de tablets, cada linha é um cartão com o nome da coluna", async () => {
    await admin.goto("/sistema/#/tablets");
    const celula = admin.locator("tr", { hasText: "Tablet celular" }).locator("td[data-rotulo='Situação']");
    await expect(celula).toHaveText("Ativo");
    const rotulo = await celula.evaluate((td) => getComputedStyle(td, "::before").content);
    expect(rotulo).toBe('"Situação"');
    await expect(admin.locator(".e-tabela thead")).toHaveCSS("position", "absolute");
  });
});
