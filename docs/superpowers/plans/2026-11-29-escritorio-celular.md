# Escritório no celular — Plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Deixar o app do escritório (`/sistema`) confortável no celular: menu ☰ numa barra no topo, liberações de tablet/usuário numa folha que sobe de baixo, e tabelas que viram cartões até 800 px.

**Architecture:** Preact + htm sem build (`sistema/js/preact.js`), CSS puro em `sistema/css/escritorio.css`. A folha é um `<dialog>` nativo (componente `FolhaDeBaixo` em `escritorio/ui.js`). As tabelas viram cartões só com CSS, lendo o nome da coluna de `data-rotulo` em cada `<td>`. Nenhuma mudança de API ou banco.

**Tech Stack:** Preact 10 + htm, CSS, Vitest (`@cloudflare/vitest-plugin`) para regras puras, Playwright no Edge (`channel: "msedge"`) para o E2E.

**Spec:** `docs/superpowers/specs/2026-11-29-escritorio-celular-design.md`

## Global Constraints

- Ponto de quebra do celular: `@media screen and (max-width: 800px)`. Acima de 800 px, menu lateral e tabelas ficam como hoje.
- `@media print` não muda: na impressão continua tabela.
- Nada de mudança em `servidor/`, `functions/`, `migrations/` ou no app do tablet (`sistema/js/telas/`).
- Textos da interface em português, no tom das telas atuais.
- Cores só pelos tokens de `sistema/css/sistema.css` (`--fundo`, `--superficie`, `--borda`, `--texto`, `--texto-2`, `--primaria`, `--primaria-escura`, `--nao-visto`…), para o tema escuro funcionar.
- Alvos de toque no celular: mínimo 48 px de altura.
- Commits com autor do repositório: `git -c user.name="Gustavo Macedo" -c user.email="gustavomacedo1804@gmail.com" commit …` e a linha final `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`. Mensagens de commit em português, no estilo do `git log` (frase no presente: "Leva…", "Mostra…").
- Repositório público: nada de dado real nos testes (usar os da semente: `teste@atraseven.local`, `equipe@atraseven.local`, senha `senha-local-123`).

## Mapa de arquivos

| Arquivo | O que muda |
|---|---|
| `sistema/js/escritorio/regras.js` | nova função pura `resumoDeLiberacoes` |
| `test/sistema/escritorio.test.js` | testes de `resumoDeLiberacoes` |
| `sistema/js/escritorio/ui.js` | novo componente `FolhaDeBaixo` |
| `sistema/js/escritorio/cadastros.js` | `BotaoDeLiberacoes`; tablets e usuários usam a folha; `data-rotulo` nas 3 tabelas |
| `sistema/js/escritorio/app.js` | barra do celular com ☰ e gaveta do menu |
| `sistema/js/escritorio/{clientes,relatorio,relatorios,site,tipos}.js` | `data-rotulo` em cada `<td>` |
| `sistema/css/escritorio.css` | folha, barra/gaveta, cartões e ajustes do celular |
| `e2e/site.spec.mjs` | a caixa "Site" passa a ser marcada dentro da folha |
| `e2e/uso-no-celular.spec.mjs` | novo: E2E em 375×812 |

Como rodar:
- Unitários: `npx vitest run test/sistema/escritorio.test.js`
- Um arquivo E2E (sobe servidor e banco próprios na porta 8799, ~1–2 min): `npx playwright test e2e/uso-no-celular.spec.mjs`
- Todos os E2E: `npm run e2e` (o nome `uso-no-celular` faz o arquivo rodar por último, depois de `fluxo` e `site`).

---

### Task 1: Texto do resumo das liberações

**Files:**
- Modify: `sistema/js/escritorio/regras.js` (adicionar no fim)
- Test: `test/sistema/escritorio.test.js`

**Interfaces:**
- Produces: `resumoDeLiberacoes(marcados: string[], opcoes: {chave: string, rotulo: string}[]): string`

- [ ] **Step 1: Escrever o teste que falha**

Em `test/sistema/escritorio.test.js`, acrescentar `resumoDeLiberacoes,` na lista de imports de `../../sistema/js/escritorio/regras.js` e, no fim do arquivo:

```js
describe("resumo das liberações (botão da linha em Tablets e Usuários)", () => {
  const OPCOES = [
    { chave: "a", rotulo: "Relatórios" },
    { chave: "b", rotulo: "Clientes" },
    { chave: "c", rotulo: "Site" },
  ];

  it("nada, tudo, só um e vários", () => {
    expect(resumoDeLiberacoes([], OPCOES)).toBe("Nada liberado");
    expect(resumoDeLiberacoes(["c", "a", "b"], OPCOES)).toBe("Tudo liberado");
    expect(resumoDeLiberacoes(["b"], OPCOES)).toBe("Só Clientes");
    expect(resumoDeLiberacoes(["a", "c"], OPCOES)).toBe("2 de 3 liberados");
  });

  it("ignora chaves que não estão nas opções", () => {
    expect(resumoDeLiberacoes(["a", "x"], OPCOES)).toBe("Só Relatórios");
  });

  it("com uma opção só, marcada é tudo", () => {
    expect(resumoDeLiberacoes(["a"], [OPCOES[0]])).toBe("Tudo liberado");
  });

  it("funciona com os módulos de verdade", () => {
    expect(resumoDeLiberacoes(["relatorios", "clientes"], MODULOS)).toBe("2 de 6 liberados");
  });
});
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `npx vitest run test/sistema/escritorio.test.js`
Expected: FAIL — `resumoDeLiberacoes is not a function` (ou erro de import).

- [ ] **Step 3: Implementar**

No fim de `sistema/js/escritorio/regras.js`:

```js
/**
 * Texto do botão das liberações (Tablets e Usuários): "Nada liberado",
 * "Tudo liberado", "Só {rótulo}" com um só marcado, ou "{n} de {total}
 * liberados". Só conta as chaves que estão em `opcoes` ({ chave, rotulo }).
 * Os rótulos do tablet são longos: por isso nunca junta dois nomes.
 */
export function resumoDeLiberacoes(marcados, opcoes) {
  const ligadas = opcoes.filter((o) => marcados.includes(o.chave));
  if (ligadas.length === 0) return "Nada liberado";
  if (ligadas.length === opcoes.length) return "Tudo liberado";
  if (ligadas.length === 1) return `Só ${ligadas[0].rotulo}`;
  return `${ligadas.length} de ${opcoes.length} liberados`;
}
```

Atualizar o comentário do topo de `regras.js` para citar "o resumo das liberações".

- [ ] **Step 4: Rodar e ver passar**

Run: `npx vitest run test/sistema/escritorio.test.js`
Expected: PASS (todos os testes do arquivo).

- [ ] **Step 5: Commit**

```bash
git add sistema/js/escritorio/regras.js test/sistema/escritorio.test.js
git -c user.name="Gustavo Macedo" -c user.email="gustavomacedo1804@gmail.com" commit -m "Resume num texto curto o que cada tablet ou pessoa tem liberado

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 2: Folha de baixo nas liberações de Tablets e Usuários

**Files:**
- Modify: `sistema/js/escritorio/ui.js` (import e novo componente)
- Modify: `sistema/js/escritorio/cadastros.js:8-13, 56-88, 130, 141-166, 281`
- Modify: `sistema/css/escritorio.css` (fim do arquivo, bloco "Tela Tablets")
- Modify: `e2e/site.spec.mjs:78-104`
- Create: `e2e/uso-no-celular.spec.mjs`

**Interfaces:**
- Consumes: `resumoDeLiberacoes(marcados, opcoes)` (Task 1)
- Produces: `FolhaDeBaixo({ aberta: boolean, titulo: string, aoFechar: () => void, children })` exportado de `escritorio/ui.js`; o diálogo tem `aria-label` = `titulo` e um botão "Pronto".

- [ ] **Step 1: Escrever o E2E que falha**

Criar `e2e/uso-no-celular.spec.mjs`:

```js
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
});
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `npx playwright test e2e/uso-no-celular.spec.mjs`
Expected: FAIL nos dois testes (não há botão com "liberado"; as caixas estão na linha).

- [ ] **Step 3: Componente `FolhaDeBaixo` em `escritorio/ui.js`**

Trocar a linha de import do topo por:

```js
import { html, useState, useEffect, useRef } from "../preact.js";
```

Atualizar o comentário do topo para citar "a folha que sobe de baixo". Depois de `SeloStatus`, acrescentar:

```js
/**
 * Folha que sobe do rodapé no celular (no PC, janela no centro), com título,
 * o conteúdo e "Pronto". É um <dialog> nativo: foco preso, Esc e fundo
 * escurecido vêm do navegador. Esc, tocar no fundo e "Pronto" chamam aoFechar.
 */
export function FolhaDeBaixo({ aberta, titulo, aoFechar, children }) {
  const ref = useRef(null);
  useEffect(() => {
    const folha = ref.current;
    if (!folha) return;
    if (aberta && !folha.open) folha.showModal();
    if (!aberta && folha.open) folha.close();
  }, [aberta]);

  // O fundo (::backdrop) conta como clique no próprio <dialog>; o conteúdo
  // fica num <div> por dentro, então clicar nele não fecha.
  return html`<dialog ref=${ref} class="e-folha" aria-label=${titulo} onClose=${aoFechar} onClick=${(e) => e.target === e.currentTarget && aoFechar()}>
    <div class="e-folha-corpo">
      <h2 class="e-subtitulo">${titulo}</h2>
      ${children}
      <div class="acoes"><button type="button" class="botao botao-principal" onClick=${aoFechar}>Pronto</button></div>
    </div>
  </dialog>`;
}
```

- [ ] **Step 4: `BotaoDeLiberacoes` e os dois usos em `cadastros.js`**

Imports (linhas 12–13) passam a ser:

```js
import { Pagina, Formulario, FolhaDeBaixo } from "./ui.js";
import { situacaoDoUsuario, botaoDeLink, textosDoLink, MODULOS, alternarModulo, resumoDeLiberacoes } from "./regras.js";
```

Substituir as linhas 56–88 (comentário, `PERMISSOES` e `PermissoesDoTablet`) por:

```js
/**
 * Botão com o resumo das liberações ("2 de 3 liberados ▾") que abre a folha
 * de baixo com uma caixa por opção. Quem usa guarda o estado e salva:
 * marcados é a lista de chaves ligadas; aoMudar(chave, marcado).
 */
function BotaoDeLiberacoes({ titulo, opcoes, marcados, salvando, aoMudar }) {
  const [aberta, setAberta] = useState(false);
  return html`<button type="button" class="botao botao-pequeno e-liberacoes" aria-haspopup="dialog" onClick=${() => setAberta(true)}>
      ${resumoDeLiberacoes(marcados, opcoes)} <span aria-hidden="true">▾</span>
    </button>
    <${FolhaDeBaixo} aberta=${aberta} titulo=${titulo} aoFechar=${() => setAberta(false)}>
      <div class="e-permissoes">${opcoes.map(
        ({ chave, rotulo }) => html`<label key=${chave} class="e-permissao">
          <input type="checkbox" checked=${marcados.includes(chave)} disabled=${salvando} onChange=${(e) => aoMudar(chave, e.currentTarget.checked)} /> ${rotulo}
        </label>`
      )}</div>
    <//>`;
}

/** O que o tablet pode fazer: três opções que salvam na hora; se der erro, voltam ao valor anterior. */
const PERMISSOES = [
  { chave: "cadastrar_clientes", rotulo: "Cadastrar clientes" },
  { chave: "cadastrar_equipamentos", rotulo: "Cadastrar equipamentos" },
  { chave: "ver_historico", rotulo: "Ver histórico" },
];

function PermissoesDoTablet({ tablet }) {
  const [valores, setValores] = useState(tablet.permissoes);
  const [salvando, setSalvando] = useState(false);

  async function mudar(chave, valor) {
    const anterior = valores;
    setValores({ ...valores, [chave]: valor });
    setSalvando(true);
    try {
      const r = await api.patch(`/api/tablets/${tablet.id}`, { [chave]: valor });
      setValores(r.permissoes);
      avisar("Salvo.", "ok");
    } catch (e) {
      setValores(anterior);
      avisar(e.message, "erro");
    }
    setSalvando(false);
  }

  const marcados = PERMISSOES.filter((p) => valores[p.chave]).map((p) => p.chave);
  return html`<${BotaoDeLiberacoes} titulo=${`O que o ${tablet.nome} pode fazer`} opcoes=${PERMISSOES} marcados=${marcados} salvando=${salvando} aoMudar=${mudar} />`;
}
```

Linha 130 (dica da tela Tablets) vira:

```js
    ${dados && dados.length > 0 && html`<p class="dica">Toque no resumo para escolher o que cada tablet pode fazer. Vale na hora, sem precisar ativar o tablet de novo.</p>`}
```

Em `ModulosDoUsuario` (linhas 136–166), atualizar o comentário ("um botão com o resumo que abre a folha de baixo, com uma caixa por módulo…") e trocar só o `return` por:

```js
  return html`<${BotaoDeLiberacoes} titulo=${`O que ${usuario.nome} pode ver`} opcoes=${MODULOS} marcados=${marcados} salvando=${salvando} aoMudar=${mudar} />`;
```

Linha 281 (dica da tela Usuários) começa com "Toque no resumo para marcar o que cada pessoa da equipe pode ver e usar." no lugar de "Marque o que cada pessoa da equipe pode ver e usar." (o resto da frase fica).

- [ ] **Step 5: CSS da folha**

Em `sistema/css/escritorio.css`, substituir o bloco final ("Tela Tablets: caixas de marcar…", 3 linhas) por:

```css
/* ── Liberações (Tablets e Usuários): botão com o resumo e a folha ── */
.e-liberacoes { white-space: nowrap; }
.e-folha {
  width: min(420px, calc(100vw - 32px)); max-width: none; max-height: 85vh; padding: 0;
  border: 1px solid var(--borda); border-radius: var(--raio);
  background: var(--fundo); color: var(--texto); box-shadow: 0 12px 40px rgba(0, 0, 0, 0.25);
}
.e-folha::backdrop { background: rgba(0, 0, 0, 0.45); }
.e-folha-corpo { padding: 16px 20px calc(16px + env(safe-area-inset-bottom)); }
.e-folha .e-subtitulo { margin-top: 0; }
.e-permissoes { display: flex; flex-direction: column; margin-bottom: 12px; }
.e-permissao {
  display: flex; align-items: center; gap: 12px; min-height: 48px;
  border-bottom: 1px solid var(--borda); font-size: 18px; cursor: pointer;
}
.e-permissao input { flex: none; width: 22px; height: 22px; margin: 0; accent-color: var(--primaria); }
.e-folha .acoes .botao { width: 100%; }
@media screen and (max-width: 800px) {
  /* No celular, presa no rodapé, com a largura toda. */
  .e-folha { width: 100%; margin: auto 0 0; border-width: 1px 0 0; border-radius: 16px 16px 0 0; }
}
```

- [ ] **Step 6: Atualizar `e2e/site.spec.mjs` (teste "o admin libera o Site…")**

O trecho do passo 1 (marcar) passa a ser:

```js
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
```

E no passo 3 (desmarcar), antes do `waitForResponse`, reabrir a folha; depois do `expect(... ok())`, fechar:

```js
    // 3. O admin desmarca, para não afetar os outros testes; recarregando, a equipe perde o Site.
    await resumoEquipe.click();
    const tirou = admin.waitForResponse((r) => r.request().method() === "PATCH" && r.url().includes("/api/usuarios/"));
    await caixaSite.uncheck();
    expect((await tirou).ok()).toBe(true);
    await folha.getByRole("button", { name: "Pronto" }).click();
```

(O resto do teste fica igual.)

- [ ] **Step 7: Rodar e ver passar**

Run: `npx playwright test e2e/uso-no-celular.spec.mjs`
Expected: PASS (2 testes).

Run: `npm run e2e`
Expected: PASS em todos os arquivos (`convite`, `fluxo`, `site`, `tema`, `uso-no-celular`).

- [ ] **Step 8: Commit**

```bash
git add sistema/js/escritorio/ui.js sistema/js/escritorio/cadastros.js sistema/css/escritorio.css e2e/site.spec.mjs e2e/uso-no-celular.spec.mjs
git -c user.name="Gustavo Macedo" -c user.email="gustavomacedo1804@gmail.com" commit -m "Abre as liberações de tablets e usuários numa folha que sobe de baixo

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 3: Menu ☰ numa barra no topo (até 800 px)

**Files:**
- Modify: `sistema/js/escritorio/app.js:1-9 (comentário), 77-84 (estado), 141-158 (marcação)`
- Modify: `sistema/css/escritorio.css` (bloco `@media (max-width: 800px)`, linhas 175–190, e regras base)
- Test: `e2e/uso-no-celular.spec.mjs`

**Interfaces:**
- Consumes: nada das tasks anteriores.
- Produces: botão com nome acessível começando por "Abrir menu"/"Fechar menu"; `<nav id="menu-escritorio" aria-label="Menu do escritório">` escondida no celular até abrir; `.e-barra-titulo` com o rótulo da seção.

- [ ] **Step 1: Escrever o E2E que falha**

Em `e2e/uso-no-celular.spec.mjs`, dentro do `describe`, depois do `beforeAll` e antes dos outros testes:

```js
  test("o menu fica atrás do ☰ e fecha ao escolher, ao tocar fora e com Esc", async () => {
    await admin.goto("/sistema/#/relatorios");
    const menu = admin.getByRole("navigation", { name: "Menu do escritório" });
    const botao = admin.getByRole("button", { name: /^Abrir menu/ });
    await expect(menu).toBeHidden();
    await expect(admin.locator(".e-barra-titulo")).toHaveText("Relatórios");

    await botao.click();
    await expect(menu).toBeVisible();
    await expect(menu.getByRole("button", { name: "Sair", exact: true })).toBeVisible();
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
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `npx playwright test e2e/uso-no-celular.spec.mjs -g "menu fica"`
Expected: FAIL — menu visível e sem botão "Abrir menu".

- [ ] **Step 3: Estado e marcação em `app.js`**

No comentário do topo, acrescentar: "No celular (até 800 px), o menu fica atrás do ☰ numa barra no topo, que mostra a seção atual; a gaveta fecha ao escolher, ao tocar fora e com Esc."

Depois de `const ultimaContagem = useRef(0);` (linha 84):

```js
  // Gaveta do menu no celular (no PC o menu lateral está sempre à vista).
  const [menuAberto, setMenuAberto] = useState(false);
  const botaoMenu = useRef(null);
  // Escolher um item troca o endereço: a gaveta fecha.
  useEffect(() => setMenuAberto(false), [location.hash]);
  useEffect(() => {
    if (!menuAberto) return undefined;
    const tecla = (e) => {
      if (e.key === "Escape") {
        setMenuAberto(false);
        botaoMenu.current?.focus();
      }
    };
    document.addEventListener("keydown", tecla);
    return () => document.removeEventListener("keydown", tecla);
  }, [menuAberto]);
```

Substituir o `return` (linhas 141–158) por:

```js
  const secao = SECAO[rota.nome] ?? rota.nome;
  const rotuloSecao = MENU.find(([chave]) => chave === secao)?.[1] ?? "Escritório";
  const rotuloBotao = `${menuAberto ? "Fechar" : "Abrir"} menu${naoVistos > 0 ? ` (${naoVistos} não vistos)` : ""}`;
  return html`<div class=${`e-app ${menuAberto ? "e-menu-aberto" : ""}`}>
    <header class="e-barra-celular nao-imprimir">
      <span class="e-marca-celular" aria-hidden="true"><img class="logo-claro" src="./icones/logo-marca.svg" alt="" width="30" height="28" /><img class="logo-escuro" src="./icones/logo-marca-escuro.svg" alt="" width="30" height="28" /></span>
      <span class="e-barra-titulo">${rotuloSecao}</span>
      <button type="button" ref=${botaoMenu} class="botao e-botao-menu" aria-expanded=${menuAberto ? "true" : "false"} aria-controls="menu-escritorio" aria-label=${rotuloBotao} onClick=${() => setMenuAberto(!menuAberto)}>
        <span aria-hidden="true">${menuAberto ? "✕" : "☰"}</span>${naoVistos > 0 && html`<span class="selo" aria-hidden="true">${naoVistos}</span>`}
      </button>
    </header>
    ${menuAberto && html`<div class="e-menu-fundo" aria-hidden="true" onClick=${() => setMenuAberto(false)}></div>`}
    <nav id="menu-escritorio" class="e-menu nao-imprimir" aria-label="Menu do escritório">
      <div class="marca e-marca"><img class="logo-claro" src="./icones/logo-marca.svg" alt="" width="39" height="36" /><img class="logo-escuro" src="./icones/logo-marca-escuro.svg" alt="" width="39" height="36" /><span>ATRA <b>SEVEN</b></span></div>
      ${MENU.filter(([chave]) => podeAbrir(chave, sessao)).map(
        ([chave, rotulo]) => html`<a key=${chave} class=${`e-menu-item ${secao === chave ? "e-menu-atual" : ""}`} aria-current=${secao === chave ? "page" : undefined} href=${`#/${chave}`} onClick=${() => setMenuAberto(false)}>
          ${rotulo}${chave === "relatorios" && naoVistos > 0 && html` <span class="selo" title="Enviados ainda não vistos">${naoVistos}</span>`}
        </a>`
      )}
      <div class="e-menu-rodape">
        <span>${sessao.nome}</span>
        <${BotaoTema} />
        <button type="button" class="botao-link" onClick=${sair}>Sair</button>
        <button type="button" class="botao-link e-sair-todos" onClick=${sairDeTodos}>Sair de todos os computadores</button>
      </div>
    </nav>
    <main class="e-conteudo">${inicial ? tela(rota, sessao) : html`<${NadaLiberado} />`}</main>
  </div>`;
```

(Apagar a linha antiga `const secao = …` que ficava antes do `return`, para não declarar duas vezes. O `onClick` de cada item fecha a gaveta mesmo quando o item é a seção atual, caso em que o endereço não muda.)

- [ ] **Step 4: CSS da barra e da gaveta**

Em `sistema/css/escritorio.css`, logo depois do bloco "Menu" (depois da linha `.e-menu-rodape .e-sair-todos …`):

```css
/* Barra do celular com o ☰ e o fundo da gaveta: só existem até 800 px. */
.e-barra-celular, .e-menu-fundo { display: none; }
```

Substituir o bloco inteiro `@media (max-width: 800px) { … }` (linhas 175–190) por:

```css
@media screen and (max-width: 800px) {
  .e-app { grid-template-columns: 1fr; grid-template-rows: auto 1fr; }

  /* Barra fina no topo: símbolo da marca, seção atual e o ☰. */
  .e-barra-celular {
    position: sticky; top: 0; z-index: 21; display: flex; align-items: center; gap: 10px;
    min-height: 56px; padding: 4px 8px 4px 12px;
    background: var(--superficie); border-bottom: 1px solid var(--borda);
  }
  .e-marca-celular img { vertical-align: middle; }
  .e-barra-titulo { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font: 600 20px var(--font-cond); }
  .e-app .e-botao-menu { min-width: 48px; min-height: 48px; padding: 0 12px; gap: 6px; font-size: 24px; }
  .e-botao-menu .selo { font-size: 14px; }

  /* O menu vira uma gaveta que desce da barra. */
  .e-menu { display: none; }
  .e-menu-aberto .e-menu {
    display: flex; position: fixed; z-index: 20; top: 56px; left: 0; right: 0;
    height: auto; max-height: calc(100vh - 56px); overflow-y: auto;
    border-right: 0; border-bottom: 1px solid var(--borda); box-shadow: 0 8px 24px rgba(0, 0, 0, 0.18);
  }
  .e-menu .e-marca { display: none; }
  .e-menu-item { min-height: 48px; }
  .e-menu-rodape { margin-top: 8px; border-top: 1px solid var(--borda); }
  .e-menu-aberto .e-menu-fundo { display: block; position: fixed; inset: 0; z-index: 19; background: rgba(0, 0, 0, 0.4); }

  .e-conteudo { padding: 16px; }
  .e-colunas { grid-template-columns: 1fr; }
  .e-filtro-busca { grid-column: auto; }
  .e-conteudo::before, .e-entrada::before { width: 80vw; right: -12vw; bottom: -3vh; }
}
```

(As regras antigas `.e-tabela { display: block; overflow-x: auto; }` e as de `.e-acoes-linha` saem aqui; a Task 4 traz os cartões. Entre esta task e a próxima, a tabela larga pode passar da tela no celular — é esperado.)

- [ ] **Step 5: Rodar e ver passar**

Run: `npx playwright test e2e/uso-no-celular.spec.mjs`
Expected: PASS (3 testes).

- [ ] **Step 6: Commit**

```bash
git add sistema/js/escritorio/app.js sistema/css/escritorio.css e2e/uso-no-celular.spec.mjs
git -c user.name="Gustavo Macedo" -c user.email="gustavomacedo1804@gmail.com" commit -m "Põe o menu do escritório atrás do ☰ numa barra no topo, no celular

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 4: Tabelas viram cartões e ajustes do celular

**Files:**
- Modify: `sistema/js/escritorio/cadastros.js` (3 tabelas), `clientes.js:61,102,148-149`, `relatorio.js:92,102,107-108`, `relatorios.js:73-78`, `site.js:250-252`, `tipos.js:47,99-103`
- Modify: `sistema/css/escritorio.css`
- Test: `e2e/uso-no-celular.spec.mjs`

**Interfaces:**
- Consumes: bloco `@media screen and (max-width: 800px)` criado na Task 3.
- Produces: todo `<td>` com conteúdo de dado tem `data-rotulo` igual ao texto do `<th>` da coluna; células de ações (`th` vazio) não têm.

- [ ] **Step 1: Escrever o E2E que falha**

Em `e2e/uso-no-celular.spec.mjs`, no fim do `describe`:

```js
  test("nenhuma tela do escritório rola para o lado", async () => {
    const telas = ["#/relatorios", "#/clientes", "#/tecnicos", "#/tipos", "#/tablets", "#/usuarios", "#/site"];
    for (const hash of telas) {
      await admin.goto(`/sistema/${hash}`);
      await expect(admin.locator(".e-titulo")).toBeVisible();
      await admin.waitForLoadState("networkidle");
      const sobra = await admin.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(sobra, `${hash} rola para o lado`).toBeLessThanOrEqual(0);
    }
    // Um cliente e um tipo (telas de detalhe com tabelas).
    await admin.goto("/sistema/#/clientes");
    await admin.getByRole("link", { name: "Mineradora Alfa" }).click();
    await admin.waitForLoadState("networkidle");
    expect(await admin.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
    await admin.goto("/sistema/#/tipos");
    await admin.getByRole("link", { name: "Coroa e sem-fim" }).first().click();
    await admin.waitForLoadState("networkidle");
    expect(await admin.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
  });

  test("na lista de tablets, cada linha é um cartão com o nome da coluna", async () => {
    await admin.goto("/sistema/#/tablets");
    const celula = admin.locator("tr", { hasText: "Tablet celular" }).locator("td[data-rotulo='Situação']");
    await expect(celula).toHaveText("Ativo");
    const rotulo = await celula.evaluate((td) => getComputedStyle(td, "::before").content);
    expect(rotulo).toBe('"Situação"');
    await expect(admin.locator(".e-tabela thead")).toHaveCSS("position", "absolute");
  });
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `npx playwright test e2e/uso-no-celular.spec.mjs`
Expected: FAIL nos dois testes novos (tabelas passam da tela; não existe `td[data-rotulo]`).

- [ ] **Step 3: `data-rotulo` em cada tabela**

Regra: cada `<td>` de dado recebe `data-rotulo="<texto do th>"`. Células `.e-acoes-linha` não recebem. Em `tfoot`, a célula "Total" não recebe e a do total recebe `data-rotulo="Horas"`.

`cadastros.js` — Técnicos (linha 47):
```js
(t) => html`<tr key=${t.id} class=${t.ativo ? "" : "e-inativo"}><td data-rotulo="Nome">${t.nome}</td><td data-rotulo="Situação">${t.ativo ? "Ativo" : "Inativo"}</td>
```
Tablets (linhas 124–127):
```js
(t) => html`<tr key=${t.id} class=${t.revogado_em ? "e-inativo" : ""}><td data-rotulo="Tablet">${t.nome}</td><td data-rotulo="Autorizado em">${dataHora(t.criado_em)}</td>
  <td data-rotulo="Último uso" title=${t.ultimo_uso_em ? dataHora(t.ultimo_uso_em) : ""}>${t.ultimo_uso_em ? haQuanto(t.ultimo_uso_em) : "—"}</td>
  <td data-rotulo="Situação">${t.revogado_em ? `Revogado em ${dataHora(t.revogado_em)}` : "Ativo"}</td>
  <td data-rotulo="O que pode fazer">${t.revogado_em ? "—" : html`<${PermissoesDoTablet} tablet=${t} />`}</td>
```
Usuários (linhas 272–273):
```js
return html`<tr key=${u.id} class=${u.ativo ? "" : "e-inativo"}><td data-rotulo="Nome">${u.nome}</td><td data-rotulo="E-mail">${u.email}</td><td data-rotulo="Papel">${ROTULO_PAPEL[u.papel] ?? u.papel}</td><td data-rotulo="Situação">${situacaoDoUsuario(u)}</td>
  <td data-rotulo="O que pode ver">${u.papel === "admin" ? "Tudo (admin)" : html`<${ModulosDoUsuario} usuario=${u} />`}</td>
```

`clientes.js` linha 61:
```js
<tbody>${dados.clientes.map((c) => html`<tr key=${c.id}><td data-rotulo="Nome"><a href=${`#/clientes/${c.id}`}>${c.nome}</a></td><td data-rotulo="Cidade">${c.cidade ?? ""}</td><td data-rotulo="CNPJ">${c.cnpj ?? ""}</td><td data-rotulo="Contato">${c.contato ?? ""}</td></tr>`)}</tbody>
```
Linha 102:
```js
<tbody>${equipamentos.map((e) => html`<tr key=${e.id}><td data-rotulo="Equipamento"><a href=${`#/equipamentos/${e.id}`}>${nomeEquipamento(e)}</a></td><td data-rotulo="Tipo">${e.tipo_nome}</td></tr>`)}</tbody></table>`}
```
Linhas 148–149:
```js
(r) => html`<tr key=${r.id}><td data-rotulo="OS"><a href=${`#/relatorios/${r.id}`}>${r.numero_os}</a></td><td data-rotulo="Status"><${SeloStatus} status=${r.status} /></td>
  <td data-rotulo="Aberto">${dataCurta(r.criado_em)}</td><td data-rotulo="Enviado">${r.enviado_em ? dataCurta(r.enviado_em) : "—"}</td><td data-rotulo="Defeito">${r.defeito_relatado ?? ""}</td></tr>`
```

`relatorio.js` linha 92:
```js
<tbody>${g.itens.map((i) => html`<tr key=${i.id}><td data-rotulo="Item">${i.rotulo}</td><td data-rotulo="Resposta">${resposta(i)}</td><td data-rotulo="Observação">${i.observacao ?? ""}</td><td data-rotulo="Por" class="nao-imprimir">${i.atualizado_por_nome ?? ""}</td></tr>`)}</tbody>
```
Linha 102:
```js
<tbody>${r.pecas.map((p) => html`<tr key=${p.id}><td data-rotulo="Descrição">${p.descricao}</td><td data-rotulo="Qtd.">${numeroBr(p.quantidade)}</td><td data-rotulo="Situação">${ROTULO_SITUACAO[p.situacao]}</td></tr>`)}</tbody></table>`}
```
Linhas 107–108:
```js
<tbody>${r.horas.map((h) => html`<tr key=${h.id}><td data-rotulo="Técnico">${h.tecnico_nome}</td><td data-rotulo="Data">${dataCurta(`${h.data}T12:00:00.000Z`)}</td><td data-rotulo="Horas">${numeroBr(h.horas)}</td><td data-rotulo="Atividade">${h.atividade ?? ""}</td></tr>`)}</tbody>
<tfoot><tr><td colspan="2">Total</td><td data-rotulo="Horas">${numeroBr(totalHoras(r.horas))} h</td><td></td></tr></tfoot></table>`}
```

`relatorios.js` linhas 73–78:
```js
<td data-rotulo="OS"><a href=${`#/relatorios/${r.id}`}>${naoVisto(r) && html`<span class="e-ponto" title="Ainda não visto"></span>`}${r.numero_os}</a></td>
<td data-rotulo="Cliente">${r.cliente_nome}</td>
<td data-rotulo="Equipamento">${nomeEquipamento(r)}</td>
<td data-rotulo="Status"><${SeloStatus} status=${r.status} /></td>
<td data-rotulo="Técnico">${r.enviado_por_nome ?? r.atualizado_por_nome ?? r.criado_por_nome ?? "—"}</td>
<td data-rotulo="Atualizado" title=${dataHora(r.atualizado_em)}>${haQuanto(r.atualizado_em)}</td>
```

`site.js` linhas 250–251:
```js
<td data-rotulo="Quando">${dataHora(v.salvo_em)}</td>
<td data-rotulo="O que mudou">${textoVersao(v)}</td>
```

`tipos.js` linha 47:
```js
(t) => html`<tr key=${t.id} class=${t.ativo ? "" : "e-inativo"}><td data-rotulo="Tipo"><a href=${`#/tipos/${t.id}`}>${t.nome}</a></td><td data-rotulo="Situação">${t.ativo ? "Ativo" : "Inativo"}</td>
```
Linhas 99 e 103:
```js
<td class="e-ordem" data-rotulo="Ordem">
```
```js
<td data-rotulo="Seção">${i.secao}</td><td data-rotulo="Item">${i.rotulo}${i.ativo ? "" : " (inativo)"}</td><td data-rotulo="Formato">${ROTULO_FORMATO[i.formato]}</td><td data-rotulo="Unidade">${i.unidade ?? ""}</td><td data-rotulo="Referência">${i.referencia ?? ""}</td>
```

Conferir com `rg -n "<td>" sistema/js/escritorio` que não sobrou `<td>` sem atributo (o `<td></td>` vazio do `tfoot` pode ficar).

- [ ] **Step 4: CSS dos cartões e ajustes**

Dentro do bloco `@media screen and (max-width: 800px)` da Task 3, antes do `}` final:

```css
  /* Cada linha das tabelas vira um cartão: a primeira célula é o título;
     as outras mostram o nome da coluna (data-rotulo) ao lado do valor. */
  .e-tabela, .e-tabela tbody, .e-tabela tfoot, .e-tabela tr, .e-tabela td, .e-tabela caption { display: block; }
  .e-tabela thead { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
  .e-tabela tr { margin-bottom: 10px; padding: 10px 14px; border: 1px solid var(--borda); border-radius: var(--raio); background: var(--superficie); }
  .e-tabela tbody tr:hover { background: var(--superficie); }
  .e-tabela td { display: flex; align-items: baseline; gap: 12px; padding: 4px 0; border-bottom: 0; overflow-wrap: anywhere; }
  .e-tabela td:empty { display: none; }
  .e-tabela td[data-rotulo]::before {
    content: attr(data-rotulo); flex: none; width: 34%;
    color: var(--texto-2); font: 600 13px var(--font-cond); text-transform: uppercase; letter-spacing: 0.04em;
  }
  .e-tabela td:first-child { padding-bottom: 6px; font: 600 20px/1.25 var(--font-cond); }
  .e-tabela td:first-child::before { content: none; }
  .e-tabela tr.e-nao-visto { background: var(--nao-visto); border-color: var(--primaria); }
  .e-nao-visto td { background: none; }
  .e-tabela tfoot tr { border-style: dashed; background: none; }
  .e-acoes-linha { display: flex; flex-wrap: wrap; gap: 6px; padding-top: 8px; white-space: normal; text-align: left; }
  .e-acoes-linha .botao + .botao { margin-left: 0; }
  .e-ordem .botao + .botao { margin-left: 6px; }

  /* Ajustes menores. */
  .e-titulo { font-size: 30px; }
  .e-acoes { width: 100%; }
  .e-acoes .botao { flex: 1 1 auto; }
  .e-filtros { grid-template-columns: 1fr; }
  .e-filtros .acoes { flex-wrap: wrap; }
  .e-paginacao { flex-wrap: wrap; }
  .e-codigo-numero { font-size: 52px; }
```

E, para as larguras fixas do checklist valerem só no PC, trocar as 4 linhas de `.e-checklist` (linhas 93–96) por:

```css
@media not screen and (max-width: 800px) {
  .e-checklist { table-layout: fixed; }
  .e-checklist th:nth-child(1) { width: 38%; }
  .e-checklist th:nth-child(2) { width: 22%; }
  .e-checklist th:nth-child(4) { width: 14%; }
}
```

(`not screen and (max-width: 800px)` vale no PC e na impressão, como hoje.)

- [ ] **Step 5: Rodar e ver passar**

Run: `npx playwright test e2e/uso-no-celular.spec.mjs`
Expected: PASS (5 testes). Se alguma tela ainda sobrar para o lado, ver qual elemento: `admin.evaluate(() => [...document.querySelectorAll("*")].filter(e => e.getBoundingClientRect().right > innerWidth).map(e => e.className))` e ajustar o CSS dele dentro do bloco do celular.

- [ ] **Step 6: Commit**

```bash
git add sistema/js/escritorio sistema/css/escritorio.css e2e/uso-no-celular.spec.mjs
git -c user.name="Gustavo Macedo" -c user.email="gustavomacedo1804@gmail.com" commit -m "Mostra as tabelas do escritório como cartões no celular

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 5: Verificação final

**Files:** nenhum novo (só correções se algo falhar).

- [ ] **Step 1: Todos os testes**

Run: `npm test`
Expected: PASS.

Run: `npm run e2e`
Expected: PASS em `convite`, `fluxo`, `site`, `tema`, `uso-no-celular`.

- [ ] **Step 2: Conferência visual**

Subir o servidor de testes (`node e2e/servidor.mjs`, porta 8799) e abrir `http://localhost:8799/sistema/#/entrar` (admin da semente). Em 375×812 e em 1280×800, nos temas claro e escuro, olhar: Relatórios, um relatório (com checklist, peças e horas), Clientes, um cliente, Tablets (abrir a folha), Usuários (abrir a folha), Tipos e um tipo, Site. Conferir no PC que o menu lateral e as tabelas estão como antes e que a folha aparece no centro. Conferir a impressão de um relatório (pré-visualização) sem mudança.

- [ ] **Step 3: Commit de correções (se houver)**

```bash
git add -A sistema e2e
git -c user.name="Gustavo Macedo" -c user.email="gustavomacedo1804@gmail.com" commit -m "Acerta detalhes do escritório no celular vistos na conferência

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```
