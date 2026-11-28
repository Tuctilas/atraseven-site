# Pedidos depois da Fase 1: plano de implementação

> **Para agentes:** use superpowers:subagent-driven-development, uma tarefa por vez. Os passos usam caixas (`- [ ]`).

**Objetivo:** atender os pedidos que o usuário fez em 2026-11-28, já com a Fase 1 no ar:
- reforçar a segurança, porque o sistema agora guarda dados da empresa;
- o admin decide o que cada tablet pode fazer;
- modo escuro no site;
- a melhoria escolhida que faltava: senha por e-mail, com convite e "Esqueci minha senha" (seção 8 da especificação `docs/superpowers/specs/2026-11-28-site-dentro-do-sistema-design.md`).

**Arquitetura:** as mesmas camadas da Fase 1 (Cloudflare Pages + Functions, D1, R2; front sem build, com Preact + htm). Cada pedido vira uma tarefa com testes próprios. A publicação é em lotes, depois de `npm test`, `npm run e2e` e da conferência no navegador.

**Base:** branch `site-no-sistema-fase-1`, depois da publicação do lote D (Fase 1 completa).

## Restrições gerais

Valem todas as de `.superpowers/sdd/2026-11-28-site-dentro-do-sistema-fase-1/restricoes.md`, com estas mudanças:

- **Publicação:** quem implementa não faz push nem roda `wrangler` contra o remoto. A coordenação publica em lotes: o usuário autorizou isso em 2026-11-28. Migrações só acrescentam (`ADD COLUMN`, `CREATE TABLE`) e vão ao banco remoto antes do push.
- **Segredos:** a chave do Resend em produção é cadastrada pelo próprio usuário, que digita o valor no comando `npx wrangler pages secret put RESEND_API_KEY --project-name atraseven-site`. Nenhum agente vê ou digita chave real.
- **Textos:** tudo o que aparece na tela fica em linguagem simples, sem termo técnico (pedido do usuário). Os textos exatos estão nas tarefas.
- **Documentação e `public/`:** `docs/sistema-api.md` muda no mesmo commit de qualquer mudança de rota. `public/` não entra nos commits das tarefas; a coordenação monta e comita na publicação.
- **Sem servidor de desenvolvimento:** quem implementa não sobe `npm run sistema:dev`. A conferência no navegador é da coordenação. `npm run e2e` pode rodar.

## Decisões

1. **Liberação do tablet:** vale para cada tablet, separadamente, com três permissões:
   - cadastrar clientes novos;
   - cadastrar equipamentos novos;
   - ver relatórios já enviados (histórico).

   O padrão é tudo liberado, como hoje. Só o admin muda, na tela Tablets, e a mudança vale na hora, porque o servidor lê as permissões a cada requisição. Além disso, o tablet perde a edição de cliente e de equipamento (`PATCH`): o app do tablet nunca usou essas rotas, e assim um aparelho perdido mexe em menos coisa.
2. **Modo escuro:** o site segue o tema do aparelho (claro ou escuro) e ganha um botão no topo para trocar. A escolha fica guardada naquele navegador.
3. **Senha por e-mail:** o convite e o "Esqueci minha senha" saem pelo Resend, pela mesma conta e domínio de envio do formulário de hoje (`envio.atraseven.com.br`).
   - O admin sempre recebe também o link para copiar e mandar pelo WhatsApp. Assim o convite funciona mesmo antes de a chave estar cadastrada.
   - "Esqueci minha senha" depende da chave. Sem ela, a tela diz para procurar o administrador.
   - Os links levam o token só na parte depois do `#` (não vai ao servidor nem a logs). O front manda o token no corpo de um `POST`, nunca na URL da API.
4. **Segurança:** as correções de código vêm da auditoria (`.superpowers/sdd/2026-11-28-site-dentro-do-sistema-fase-1/seguranca-auditoria.md`). Ajustes de painel (Cloudflare, Render) viram recomendação ao usuário.

---

### Tarefa 13: Correções de segurança

Preenchida pela coordenação a partir de `seguranca-auditoria.md`, no roteiro `task-13-brief.md`, com os achados do bloco A (código), do mais grave ao menos grave.

---

### Tarefa 14: O admin decide o que cada tablet pode fazer

**Arquivos:**
- Criar: `migrations/0004_permissoes_tablet.sql`, `servidor/permissoes-tablet.js`, `sistema/js/permissoes.js`, `test/permissoes-tablet.test.js`
- Modificar: `servidor/sessao.js`, `servidor/rotas/sessao.js`, `servidor/rotas/tablets.js`, `servidor/rotas/clientes.js`, `servidor/rotas/equipamentos.js`, `servidor/rotas/relatorios.js`, `sistema/js/app.js`, `sistema/js/telas/novo.js`, `sistema/js/telas/relatorio.js`, `sistema/js/escritorio/cadastros.js`, `sistema/css/escritorio.css` (se precisar), `docs/sistema-api.md`, `test/permissoes.test.js` (matriz de papéis) e os testes que hoje esperam `PATCH` de cliente ou equipamento pelo tablet

**Interfaces:**
- Produz `PERMISSOES_TABLET` (em `servidor/permissoes-tablet.js`): `[{ chave, coluna, negado }]`, com as chaves e mensagens abaixo.
- Produz `permissoesDaLinha(linha)`: devolve `{ cadastrar_clientes, cadastrar_equipamentos, ver_historico }`, todos booleanos, lidos das colunas `pode_*` (1 = true).
- Produz `exigirPermissao(sessao, chave)`: só age em sessão de tablet. Sem a permissão, lança `ErroHttp(403, negado, { codigo: "sem_permissao" })`. Em sessão do escritório, não faz nada.
- Produz `alteracoesDePermissao(dados)`: devolve `{ [coluna]: 0 | 1 }`. Lança 400 (`erroCampo`) para corpo sem nenhuma chave, chave desconhecida ou valor que não seja booleano.
- `carregarSessao` passa a devolver também `permissoes` (só na sessão de tablet).
- `GET /api/sessao` do tablet devolve `{ papel: "tablet", nome, permissoes }`.
- `GET /api/tablets`: cada item ganha `permissoes`.
- Nova rota `PATCH /api/tablets/:id` (só admin). Corpo parcial, por exemplo `{ "ver_historico": false }`. Responde `{ id, nome, permissoes }`, 404 quando o tablet não existe e 409 `tablet_revogado` quando foi revogado.
- `sistema/js/permissoes.js` exporta `definirPermissoes(p)` e `pode(chave)`. Sem definição, ou com a chave ausente, `pode` devolve `true` (compatível com sessão antiga).

**Chaves e mensagens (texto exato):**

| chave | coluna | `negado` |
|---|---|---|
| `cadastrar_clientes` | `pode_cadastrar_clientes` | Este tablet não pode cadastrar clientes. Peça ao escritório. |
| `cadastrar_equipamentos` | `pode_cadastrar_equipamentos` | Este tablet não pode cadastrar equipamentos. Peça ao escritório. |
| `ver_historico` | `pode_ver_historico` | Este tablet não pode ver relatórios já enviados. Peça ao escritório. |

- [ ] **Passo 1: Migração** `migrations/0004_permissoes_tablet.sql`:

```sql
-- O admin decide o que cada tablet pode fazer (tela Tablets). Padrão: tudo
-- liberado, como antes desta migração.
ALTER TABLE tablets ADD COLUMN pode_cadastrar_clientes INTEGER NOT NULL DEFAULT 1 CHECK (pode_cadastrar_clientes IN (0, 1));
ALTER TABLE tablets ADD COLUMN pode_cadastrar_equipamentos INTEGER NOT NULL DEFAULT 1 CHECK (pode_cadastrar_equipamentos IN (0, 1));
ALTER TABLE tablets ADD COLUMN pode_ver_historico INTEGER NOT NULL DEFAULT 1 CHECK (pode_ver_historico IN (0, 1));
```

- [ ] **Passo 2: Testes que falham.** Escreva `test/permissoes-tablet.test.js` com os helpers que os outros testes já usam para criar admin, equipe e tablet. Cada item abaixo é um teste:
  1. `GET /api/tablets` traz `permissoes` com as três chaves `true` para um tablet novo.
  2. `PATCH /api/tablets/:id` pelo admin grava a mudança, e o `GET` seguinte mostra o valor novo.
  3. `PATCH` pela equipe → 403; pelo tablet → 403.
  4. `PATCH` com corpo vazio, chave desconhecida ou valor `"false"` (texto) → 400. Tablet inexistente → 404. Tablet revogado → 409 `tablet_revogado`.
  5. Com `cadastrar_clientes` desligado: `POST /api/clientes` pelo tablet → 403 `sem_permissao`, com a mensagem da tabela. Pelo escritório → 201.
  6. Com `cadastrar_equipamentos` desligado: `POST /api/equipamentos` pelo tablet → 403 `sem_permissao`.
  7. Com `ver_historico` desligado, pelo tablet:
     - `GET /api/equipamentos/:id/historico` → 403;
     - `GET /api/relatorios/:id` de um relatório `enviado` → 403, e de um `em_andamento` → 200;
     - `GET /api/relatorios?status=enviado` traz só relatórios em andamento (lista vazia nesse caso).
  8. A mudança vale na sessão que já existe: o tablet consegue, o admin desliga, o mesmo cookie recebe 403 na requisição seguinte, sem novo login.
  9. `GET /api/sessao` do tablet traz `permissoes`.
  10. `PATCH /api/clientes/:id` e `PATCH /api/equipamentos/:id` pelo tablet → 403 (papel), mesmo com tudo liberado.

  Rode `npx vitest run test/permissoes-tablet.test.js`. Esperado: FALHA (rota e colunas não existem).

- [ ] **Passo 3: Servidor.**
  - Crie `servidor/permissoes-tablet.js` com as interfaces acima. O módulo não acessa banco.
  - Em `carregarSessao` (`servidor/sessao.js`), o `SELECT` do tablet lê as três colunas e devolve `permissoes: permissoesDaLinha(dono)`.
  - Em `GET /api/sessao`, inclua `permissoes` na resposta do tablet.
  - Em `servidor/rotas/tablets.js`:
    - o `GET` lista as colunas e devolve `permissoes` em cada item, sem as colunas cruas;
    - crie o `PATCH /api/tablets/:id` (`["admin"]`) com `stmtAtualizar` e a condição `revogado_em IS NULL`. Se não mudou nenhuma linha, diferencie 404 (não existe) de 409 (revogado).
  - Chame `exigirPermissao` nestes pontos:
    - `POST /api/clientes`: `cadastrar_clientes`;
    - `POST /api/equipamentos`: `cadastrar_equipamentos`;
    - `GET /api/equipamentos/:id/historico`: `ver_historico`;
    - `GET /api/relatorios/:id`: `ver_historico`, só quando o status não é `em_andamento` (confira depois de carregar o relatório).
  - Em `GET /api/relatorios`, para tablet sem `ver_historico`, acrescente `r.status = 'em_andamento'` ao `WHERE`, junto dos filtros que vierem.
  - `PATCH /api/clientes/:id` e `PATCH /api/equipamentos/:id` passam a `["escritorio"]`.
  - Atualize `test/permissoes.test.js` (matriz de papéis) para essas duas rotas.

- [ ] **Passo 4: App do tablet.**
  - `sistema/js/app.js` chama `definirPermissoes(s.permissoes)` quando a sessão é de tablet.
  - Em `novo.js`, sem `pode("cadastrar_clientes")`, o botão "+ Novo cliente" dá lugar a `<p class="dica">Cliente novo? Peça ao escritório para cadastrar.</p>`. Do mesmo jeito, sem `pode("cadastrar_equipamentos")`, o botão "+ Novo equipamento" dá lugar a `<p class="dica">Equipamento novo? Peça ao escritório para cadastrar.</p>`.
  - Em `relatorio.js`, sem `pode("ver_historico")`, o link "Histórico deste equipamento" não aparece.
  - Um 403 que chegue mesmo assim (o admin mudou com o app aberto) mostra a mensagem do servidor, pelo tratamento de erro que as telas já têm.

- [ ] **Passo 5: Tela Tablets** (`sistema/js/escritorio/cadastros.js`).
  - Nova coluna **"O que pode fazer"**. Para tablet ativo, três caixas de marcar com rótulo visível: "Cadastrar clientes", "Cadastrar equipamentos" e "Ver histórico". Para tablet revogado, "—".
  - Marcar ou desmarcar salva na hora: `api.patch("/api/tablets/<id>", { <chave>: valor })` e o aviso "Salvo.". Se der erro, a caixa volta ao valor anterior e o erro aparece.
  - Abaixo da tabela: `<p class="dica">Desmarque o que o tablet não deve fazer. Vale na hora, sem precisar ativar o tablet de novo.</p>`.
  - Use os componentes e classes que a tela já usa (`e-tabela` etc.). Estilo novo só se precisar, em `escritorio.css`.

- [ ] **Passo 6: Documentação.** Em `docs/sistema-api.md`, registre:
  - o `PATCH /api/tablets/:id` e o campo `permissoes` em `GET /api/tablets` e em `GET /api/sessao`;
  - os 403 `sem_permissao`;
  - o `PATCH` de cliente e equipamento só pelo escritório;
  - a regra da lista de relatórios para o tablet sem histórico.

- [ ] **Passo 7: Verificar.** Rode `npx vitest run test/permissoes-tablet.test.js` (esperado: PASSA) e `npm test` (esperado: PASSA tudo). Aplique a migração no banco local com `npx wrangler d1 migrations apply atraseven-sistema --local`, só local. O E2E é rodado pela coordenação.

- [ ] **Passo 8: Commit:** "Deixa o admin decidir o que cada tablet pode fazer", terminado com a linha `Co-Authored-By` do plano.

---

### Tarefa 15: Modo escuro no site

**Arquivos:**
- Criar: `js/tema.js`, `img/logo-marca-escuro.svg`, `e2e/tema.spec.mjs`
- Modificar: `css/style.css`, `index.html`, `privacidade.html`, `scripts/gerar-icones.mjs` (variante escura da logo), `README.md` (uma linha)

**Interfaces:**
- `<html>` recebe `data-tema="claro"` ou `data-tema="escuro"` antes da primeira pintura.
- `localStorage["tema"]` guarda `"claro"` ou `"escuro"` só quando a pessoa usa o botão. Sem escolha guardada, o tema segue `prefers-color-scheme` e acompanha a troca do aparelho.

- [ ] **Passo 1: Paleta.** Em `css/style.css`, as cores claras continuam como estão em `:root`. Acrescente estas variáveis, com o valor claro em `:root` e o escuro em `:root[data-tema="escuro"]`:

| variável | claro | escuro |
|---|---|---|
| `--bg` | (atual) | `#0f1513` |
| `--surface` | (atual) | `#151d1a` |
| `--surface2` | (atual) | `#1c2622` |
| `--border` | (atual) | `rgba(255,255,255,0.12)` |
| `--accent` | (atual) | `#3cbb90` |
| `--accent2` | (atual) | `#5ccda7` |
| `--accent-soft` | (atual) | `rgba(60,187,144,0.14)` |
| `--text` | (atual) | `#e7edea` |
| `--muted` | (atual) | `#a3b1ab` |
| `--on-accent` (nova) | `#fff` | `#0b1210` |
| `--nav-bg` (nova) | `rgba(255,255,255,0.92)` | `rgba(15,21,19,0.92)` |
| `--menu-bg` (nova) | `rgba(255,255,255,0.97)` | `rgba(15,21,19,0.97)` |

  - Todo texto sobre fundo `var(--accent)` passa a usar `color: var(--on-accent)`. Procure `background: var(--accent)` e `background:var(--accent)` e confira o `color` de cada um.
  - Toda cor clara fixa usada como **fundo ou véu** vira variável com versão escura: o fundo do topo, o menu do celular, o degradê branco do hero, a seta do carrossel `#fff` e os outros `rgba(255,255,255,…)` de fundo. Branco usado como **texto sobre foto** (legenda das fotos) continua branco. Sombras `rgba(0,0,0,…)` ficam como estão.
  - Acrescente `color-scheme: light` em `:root` e `color-scheme: dark` em `:root[data-tema="escuro"]`, para os campos do formulário e as barras de rolagem acompanharem.
  - Confira o contraste com um script node descartável (não comitado), fórmula WCAG. Texto `--text` e `--muted` sobre `--bg`, `--surface` e `--surface2`, `--accent` como texto sobre `--bg` e `--on-accent` sobre `--accent` precisam dar 4,5:1 ou mais nos dois temas. Ponha os números no relatório.

- [ ] **Passo 2: Logo escura.** Em `scripts/gerar-icones.mjs`, gere também `img/logo-marca-escuro.svg`: a mesma logo, com a engrenagem `#656666` trocada por `#b4b6b6` (o verde fica igual).
  - Rode `npm run sistema:icones` e comite só o SVG novo e o script.
  - Se o script regravar os outros arquivos com bytes diferentes, desfaça com `git checkout -- <arquivo>`, porque essas imagens não mudaram.
  - No topo do site, ao lado do `<img class="nav-logo-simbolo" src="img/logo-marca.svg">` atual, ponha a versão escura (`img/logo-marca-escuro.svg`, mesmo tamanho, `alt=""`). O CSS mostra uma ou outra conforme `data-tema`.
  - Procure outros usos da logo no site (rodapé, por exemplo) e trate do mesmo jeito.

- [ ] **Passo 3: `js/tema.js`**, carregado no `<head>` de `index.html` e de `privacidade.html`, logo depois do CSS, **sem** `defer` (precisa rodar antes da pintura para não piscar). A CSP já aceita script do próprio site. O script:
  1. Lê `localStorage.tema` dentro de try/catch (a leitura falha no modo privado de alguns navegadores).
  2. Sem escolha guardada, usa `matchMedia("(prefers-color-scheme: dark)")`.
  3. Põe `document.documentElement.dataset.tema`.
  4. Atualiza `<meta name="theme-color">`: `#168a63` no claro, `#0f1513` no escuro.
  5. Quando o DOM fica pronto, liga o botão `#nav-tema`. O clique troca o tema, grava a escolha (em try/catch) e atualiza `aria-pressed`, `aria-label` e `title`.
  6. Sem escolha guardada, acompanha a troca de tema do aparelho (evento `change` do `matchMedia`).

  O botão fica em `.nav-right`, antes do `.nav-account`, com o mesmo tamanho e jeito do ícone de conta:

```html
<button class="nav-tema" id="nav-tema" type="button" aria-pressed="false" aria-label="Ativar modo escuro" title="Ativar modo escuro">
  <!-- lua (aparece no tema claro) e sol (aparece no escuro): SVG em linha, traço em currentColor -->
</button>
```

  - No tema escuro, o rótulo vira "Ativar modo claro" e `aria-pressed="true"`.
  - Se o topo de `privacidade.html` tiver o mesmo `.nav-right`, ponha o botão lá também. Se não tiver, basta o `tema.js`.

- [ ] **Passo 4: E2E** `e2e/tema.spec.mjs`:

```js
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
```

  Se `body` não usar `var(--bg)` como fundo, ajuste a última conferência para o elemento que usa. Rode `npm run e2e`. Esperado: PASSA (os 8 de antes mais os 2 novos).

- [ ] **Passo 5: README.** Na parte do site, acrescente: "O site tem modo escuro: segue o tema do aparelho, e o botão do topo troca (a escolha fica guardada no navegador). As cores ficam em variáveis no começo de `css/style.css`."

- [ ] **Passo 6: Commit:** "Cria o modo escuro do site", terminado com a linha `Co-Authored-By` do plano. A conferência visual (desktop e celular, nos dois temas) é da coordenação.

---

### Tarefa 16: Senha por e-mail: envio, links e "Esqueci minha senha"

**Arquivos:**
- Criar:
  - `migrations/0005_tokens_senha.sql`
  - `servidor/email.js`
  - `servidor/tokens-senha.js`
  - `servidor/rotas/senha.js`
  - `sistema/js/escritorio/senha.js` (telas "Esqueci minha senha" e "Criar senha")
  - `test/email.test.js`
  - `test/senha.test.js`
- Modificar:
  - `servidor/app.js` (registrar as rotas)
  - `servidor/rotas/sessao.js` (login de usuário sem senha)
  - `sistema/js/escritorio/entrar.js`, `sistema/js/escritorio/rotas.js`, `sistema/js/escritorio/app.js`, `sistema/js/app.js` (`ROTA_ESCRITORIO`)
  - `wrangler.toml` (`SITE_URL` só na produção)
  - a configuração de testes (variáveis do Resend de teste)
  - `docs/sistema-api.md`, `test/sistema/` (rotas novas)

**Interfaces:**
- `enviarEmail(env, { para, assunto, texto })` → `{ ok: true }` ou `{ ok: false, motivo: "sem_chave" | "falha" }`. **Nunca lança.**
  - Faz `POST ${env.RESEND_API_BASE || "https://api.resend.com"}/emails` com `Authorization: Bearer ${env.RESEND_API_KEY}` e o corpo JSON `{ from, to: [para], subject: assunto, text: texto }`.
  - `from` = `env.EMAIL_REMETENTE` ou, se faltar, `"Sistema ATRA SEVEN <sistema@envio.atraseven.com.br>"`.
  - Sem chave, não chama a rede. Em falha, faz `console.error` com o status e o motivo, **sem o endereço de e-mail**.
- `criarTokenSenha(env, usuarioId, finalidade)` → token. A finalidade é `"convite"` (72 h) ou `"redefinicao"` (1 h).
  - O token tem 32 bytes aleatórios (`gerarToken()`). O banco guarda só o `sha256Hex`.
  - No mesmo lote do `INSERT`, marca como usados os tokens anteriores do mesmo usuário e da mesma finalidade.
- `linkDeSenha(env, origem, token)` → `${env.SITE_URL || origem}/sistema/#/senha/${token}`. A origem vem de `ctx.url.origin`.
- Rotas novas, todas com `Origin` do próprio site, como as outras escritas:
  - `POST /api/escritorio/esqueci` (público): `{ email }` → sempre `200 { ok: true }`.
  - `POST /api/escritorio/senha/consultar` (público): `{ token }` → `200 { nome, finalidade }` ou `404 { erro: "Este link não vale mais. Peça um novo.", codigo: "link_invalido" }`.
  - `POST /api/escritorio/senha` (público): `{ token, senha, manter? }` → a mesma resposta e o mesmo `Set-Cookie` do login.

- [ ] **Passo 1: Migração** `migrations/0005_tokens_senha.sql`, com o SQL da especificação (seção 8.3):

```sql
-- Links de "criar senha" (convite) e "senha nova" (esqueci minha senha).
-- O banco guarda só o SHA-256 do token, como nas sessões.
CREATE TABLE tokens_senha (
  id         INTEGER PRIMARY KEY,
  usuario_id INTEGER NOT NULL REFERENCES usuarios_escritorio(id),
  finalidade TEXT NOT NULL CHECK (finalidade IN ('convite', 'redefinicao')),
  token_hash TEXT NOT NULL UNIQUE,
  expira_em  TEXT NOT NULL,
  usado_em   TEXT,
  criado_em  TEXT NOT NULL
);
CREATE INDEX idx_tokens_senha_usuario ON tokens_senha(usuario_id, finalidade);
```

- [ ] **Passo 2: Testes que falham.**

  **`test/email.test.js`:** chame `enviarEmail` com um `env` montado no próprio teste e intercepte o `fetch` (`vi.spyOn(globalThis, "fetch")` ou o mecanismo de interceptação do plugin de testes da Cloudflare).
  1. Sem chave: `{ ok: false, motivo: "sem_chave" }`, e o `fetch` não é chamado.
  2. Com chave: chama `<base>/emails` com o cabeçalho e o corpo esperados, e a resposta 200 vira `{ ok: true }`.
  3. Resposta 500, ou `fetch` que lança: `{ ok: false, motivo: "falha" }`, sem lançar. O `console.error` não contém o endereço do destinatário.

  **`test/senha.test.js`:** configure nos testes `RESEND_API_KEY` e `RESEND_API_BASE` de mentira e intercepte o `fetch` para capturar o e-mail e tirar o link dele.
  1. `esqueci` com e-mail desconhecido → 200 `{ ok: true }`, nenhum token criado, nenhum e-mail.
  2. `esqueci` com usuário ativo → 200, um token `redefinicao` e um e-mail com o link. O token do link funciona no `senha/consultar` → `{ nome, finalidade: "redefinicao" }`.
  3. Usuário inativo → nada é criado nem enviado, e a resposta é a mesma.
  4. Limites:
     - por IP, 5 por hora → o 6º pedido recebe 429 "Muitos pedidos. Tente de novo em 1 hora.";
     - por e-mail, 3 por hora → o 4º pedido responde 200, mas não cria token nem envia.
  5. Pedido novo invalida o link anterior: o primeiro token deixa de valer no `consultar` (404 `link_invalido`).
  6. `consultar` com token vencido, usado, desconhecido ou de usuário inativo → 404 `link_invalido`.
  7. `POST /api/escritorio/senha` com senha de 9 caracteres → 400 com `campos.senha`.
  8. `POST /api/escritorio/senha` válido → 200 com `Set-Cookie`. Depois disso:
     - o login com a senha nova funciona, e com a antiga dá 401;
     - as sessões antigas do usuário foram encerradas;
     - o mesmo token não vale de novo.
  9. Com `manter: true`, o cookie sai com 30 dias (`Max-Age=2592000`).
  10. Login de usuário com `senha_hash` vazio (convite ainda não aceito) → 401 "E-mail ou senha inválidos.", igual a senha errada.

  Rode os dois arquivos. Esperado: FALHAM.

- [ ] **Passo 3: Servidor.**
  - Implemente `servidor/email.js`, `servidor/tokens-senha.js` e `servidor/rotas/senha.js`, e registre as rotas em `servidor/app.js` do jeito que as outras são registradas.
  - **`esqueci`:**
    - conta a tentativa por IP (`esqueci-ip:<ip>`, 1 h) antes de tudo, e passou do limite → 429;
    - depois conta por e-mail (`esqueci-email:<email>`, 1 h), e passou do limite → responde 200 sem fazer nada;
    - só então procura o usuário ativo, cria o token `redefinicao` e envia o e-mail.
  - **`senha` (definir):**
    - limite de 10 por hora por IP (`senha-ip:<ip>`);
    - valida a senha com a mesma regra de hoje (10 a 200 caracteres);
    - num lote só: grava o hash novo, marca o token como usado (com a condição `usado_em IS NULL AND expira_em > agora`) e apaga todas as sessões do usuário;
    - se o token já tinha sido usado entre a consulta e o lote, responde 404 `link_invalido` sem trocar a senha. Faça o `UPDATE` da senha depender do token (por exemplo `WHERE id = ? AND EXISTS (SELECT 1 FROM tokens_senha WHERE id = ? AND usado_em = ?)`), na ordem certa, ou outra forma que garanta "ou tudo, ou nada";
    - por fim, cria a sessão com `lembrar = dados.manter === true` e responde como o login.
  - **Login:** um usuário com `senha_hash` vazio não entra, e gasta o mesmo tempo de uma senha errada (`derivar` com o sal descartável).
  - **`wrangler.toml`:** em `[vars]` da produção, `SITE_URL = "https://www.atraseven.com.br"`. No preview, nada: vale a origem da requisição.
  - **E-mails (texto simples, sem HTML):**
    - convite: assunto "Seu acesso ao sistema da ATRA SEVEN"; texto "Olá, <nome>.\n\nVocê foi convidado para o sistema de relatórios da ATRA SEVEN. Para criar sua senha, abra o link abaixo (vale por 72 horas):\n\n<link>\n\nSe você não esperava este e-mail, pode ignorá-lo.";
    - redefinição: assunto "Criar uma senha nova"; texto "Olá, <nome>.\n\nRecebemos um pedido para criar uma senha nova no sistema da ATRA SEVEN. Abra o link abaixo (vale por 1 hora):\n\n<link>\n\nSe não foi você, ignore este e-mail: sua senha atual continua valendo.".

- [ ] **Passo 4: Telas.**
  - `entrar.js`: abaixo do botão Entrar, o link "Esqueci minha senha" (`#/esqueci`).
  - **`#/esqueci`:** título "Esqueci minha senha", campo "E-mail" e botão "Enviar link". Depois de enviar, a tela mostra só "Se o e-mail estiver cadastrado, enviamos um link para criar uma senha nova. Ele vale por 1 hora. Se não chegar em alguns minutos, olhe a caixa de spam ou fale com o administrador." e o link "Voltar para a entrada".
  - **`#/senha/<token>`:**
    - consulta o token (POST `senha/consultar`);
    - convite: título "Criar sua senha" e o texto "Olá, <nome>. Crie a senha que você vai usar para entrar no sistema.";
    - redefinição: título "Criar uma senha nova" e o texto "Olá, <nome>. Crie uma senha nova para entrar no sistema.";
    - campos "Senha nova (mínimo de 10 caracteres)" e "Repita a senha" (a tela confere se são iguais antes de enviar), a caixa "Manter conectado neste computador", com o mesmo texto do login, e o botão "Salvar e entrar";
    - deu certo: vai para `#/relatorios`;
    - link inválido: "Este link não vale mais. Peça um novo ao administrador ou use \"Esqueci minha senha\"." e o link para a entrada.
  - As duas rotas são públicas no app do escritório (como `#/entrar`) e entram em `ROTA_ESCRITORIO` (`sistema/js/app.js`).
  - `sistema/js/escritorio/rotas.js` reconhece `esqueci` e `senha/<token>`. O token tem 64 caracteres hexadecimais. Fora disso, a rota não é reconhecida.
  - Acrescente os casos em `test/sistema/` onde as rotas já são testadas.

- [ ] **Passo 5: Documentação.** `docs/sistema-api.md`: as três rotas, os limites, a resposta igual do `esqueci` e a variável `SITE_URL`. No `README.md`, explique como cadastrar a chave do Resend em produção: o usuário roda `npx wrangler pages secret put RESEND_API_KEY --project-name atraseven-site` e cola a mesma chave que está no Render. Explique também que, sem a chave, o "Esqueci minha senha" não envia e o admin usa o link da tela Usuários (Tarefa 17).

- [ ] **Passo 6: Verificar e comitar.** Rode `npm test` (esperado: PASSA) e a migração só no banco local. Commit: "Cria o Esqueci minha senha e o link para criar senha por e-mail", com a linha `Co-Authored-By`.

---

### Tarefa 17: Convite e link de nova senha na tela Usuários

**Arquivos:**
- Modificar: `servidor/rotas/usuarios.js`, `sistema/js/escritorio/cadastros.js` (`TelaUsuarios`), `docs/sistema-api.md`, `test/usuarios-tecnicos.test.js`, `test/senha.test.js` (fluxo do convite) e `e2e/` (fluxo do convite)

**Interfaces:**
- Consome `criarTokenSenha`, `linkDeSenha` e `enviarEmail` da Tarefa 16.
- `POST /api/usuarios` (admin): `{ nome, email, papel? }`.
  - **Sem senha:** se `senha` vier, responde 400 `campos.senha` "a pessoa cria a própria senha pelo convite".
  - Cria o usuário com `senha_hash = ''` e `senha_salt = ''`, gera o convite e envia o e-mail.
  - Responde `201 { ...usuario, convite: { link, email_enviado } }`.
- `GET /api/usuarios`: cada item ganha `convite_pendente` (true quando `senha_hash = ''`).
- `POST /api/usuarios/:id/convite` (admin): só para convite pendente → `200 { link, email_enviado }`. Quem já tem senha → 409 `ja_tem_senha`.
- `POST /api/usuarios/:id/link-senha` (admin): usuário ativo com senha → `200 { link, email_enviado }` (finalidade `redefinicao`). Inativo → 409 `usuario_inativo`.
- O `PATCH` com `senha` continua na API, mas sai da tela.

- [ ] **Passo 1: Testes que falham.** Em `test/usuarios-tecnicos.test.js` e `test/senha.test.js`:
  - criar sem senha → 201 com `convite.link`. Sem chave do Resend, `email_enviado: false`; com a chave de teste, `true`;
  - criar com senha → 400;
  - o link do convite define a senha e entra, e depois disso `convite_pendente` vira `false`;
  - reenviar convite invalida o link anterior;
  - convite para quem já tem senha → 409;
  - link de nova senha para usuário inativo → 409;
  - equipe → 403 nas duas rotas novas.

  Ajuste os testes antigos que criavam usuário com senha pela API: o helper de teste pode gravar direto no banco, como a semente faz.

- [ ] **Passo 2: Servidor.** Implemente as rotas acima. O e-mail do convite usa o texto da Tarefa 16.

- [ ] **Passo 3: Tela Usuários.**
  - "Novo usuário" pede só Nome e E-mail. O papel começa Equipe, como hoje, e o admin troca depois.
  - Depois de criar, aparece um cartão com o resultado:
    - e-mail enviado: "Convite enviado para <email>.";
    - sem envio: "Não deu para enviar o e-mail agora.";
    - nos dois casos: "Se preferir, mande este link para a pessoa pelo WhatsApp (vale por 72 horas):", o link em texto selecionável e o botão "Copiar link" (`navigator.clipboard.writeText`, com o aviso "Link copiado.").
  - Na linha de cada usuário:
    - convite pendente: o texto "Convite pendente" na situação e o botão "Reenviar convite";
    - com senha: o botão "Link de nova senha", no lugar de "Trocar senha". Ele abre o mesmo cartão, com "vale por 1 hora".
  - Os botões "Tornar admin/equipe" e "Ativar/Desativar" ficam como estão.

- [ ] **Passo 4: E2E.** Num arquivo novo `e2e/convite.spec.mjs`:
  1. o admin cria um usuário;
  2. o teste lê o link no cartão;
  3. abre o link num contexto novo e define a senha;
  4. confere que entrou (cabeçalho "Relatórios");
  5. sai e entra de novo com o e-mail e a senha nova.

  Rode `npm run e2e`. Esperado: PASSA.

- [ ] **Passo 5: Documentação e commit.** Atualize `docs/sistema-api.md` e a seção "Papéis e tela Site" do README: usuário novo recebe convite e cria a própria senha, e o admin pode mandar link de nova senha. Rode `npm test`. Commit: "Troca a senha digitada pelo admin por convite e link de nova senha", com a linha `Co-Authored-By`.
