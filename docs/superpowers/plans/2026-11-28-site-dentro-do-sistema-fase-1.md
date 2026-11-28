# Site dentro do sistema — Plano da Fase 1: papéis, tela Site, fotos próprias e logo

> **Para agentes:** SUB-SKILL OBRIGATÓRIA: use superpowers:subagent-driven-development (recomendado) ou superpowers:executing-plans para executar este plano tarefa por tarefa. Os passos usam caixas de seleção (`- [ ]`) para o acompanhamento.

**Objetivo:** Criar os papéis admin e equipe no escritório, levar a edição do site (contato e fotos, com histórico e "Restaurar") para uma tela Site do sistema, servir as fotos pelo próprio site em `/fotos/`, aposentar o `adm.html` e trocar a engrenagem pela logo da empresa (mais a prévia ao compartilhar o link).

**Arquitetura:** Tudo nas Pages Functions que já servem a API. O conteúdo do site passa a ser uma versão por linha na tabela `site_versoes` do D1. Na primeira leitura, o `content.json` que o Render gravava é importado sozinho. As fotos continuam no bucket `atrasevenfotos` (binding novo `SITE`) e saem por uma Function própria em `/fotos/<arquivo>`. As regras puras ficam em módulos sem banco: `servidor/site-conteudo.js` e `sistema/js/escritorio/site-regras.js`. O papel do usuário é lido do banco a cada requisição, e as rotas de admin são barradas no servidor (403).

**Tecnologias:** Cloudflare Pages + Functions + D1 + R2, Wrangler 4.169.0, Preact 10.29.8 + htm 3.1.1 (sem build), Vitest 5.1.2 + @cloudflare/vitest-plugin 1.10.0, Playwright 1.65.1 (`channel: "msedge"`).

**Spec:** `docs/superpowers/specs/2026-11-28-site-dentro-do-sistema-design.md` (seções 4, 5, 6, 11, 12 e 13). **Contrato da API:** `docs/sistema-api.md`.

## Roteiro das fases

| Fase | Entrega | Situação |
|---|---|---|
| **1 — Papéis, tela Site, fotos em `/fotos`, logo e prévia** (este plano) | Equipe e admin; contato e fotos editados no sistema com histórico; site lendo do sistema; `adm.html` redireciona | agora |
| 2 — Formulário, Pedidos, senha por e-mail, privacidade, desligar o Render | Plano próprio | depois |
| 3 — Textos do site | Plano próprio | depois |

Na Fase 1, o formulário de contato **continua no Render** (`js/main.js` e `js/config.js` não mudam), e o `keep-alive` do GitHub Actions continua acordando o Render.

## Restrições gerais

- As Tarefas 1 a 11 ficam no branch `site-no-sistema-fase-1`, criado a partir da `main` (ou num worktree desse branch), **sem push**. O push e o merge na `main` só acontecem na Tarefa 12, com o OK do usuário.
- **Implantação (Tarefa 12):** cada passo que cria recurso na conta Cloudflare, mexe no banco remoto ou publica o site **para e pede o OK do usuário antes**, dizendo o que vai acontecer. Um OK vale só para o passo descrito nele.
- **Senhas reais nunca passam pelo agente.** O repositório é **público**: nada de dado real, `.sql` com hash de senha ou segredo. Nomes de bucket, IDs do D1 e o endereço `r2.dev` não são segredo.
- Nenhuma dependência nova. O Playwright usa o Edge do PC (`channel: "msedge"`): **não** rode `npx playwright install`.
- Front sem build e sem CDN de script. A CSP de `/sistema/*` não aceita script inline nem atributo `style="..."`: nada de `onclick=`, e estilo dinâmico só como **objeto** no Preact (`style=${{ objectPosition: ... }}`, aplicado pelo CSSOM).
- Módulos de regras (`servidor/site-conteudo.js`, `sistema/js/escritorio/regras.js`, `rotas.js`, `site-regras.js` e a parte pura de `site-foto.js`) não importam `preact.js`, `servicos.js`, banco nem bucket. Rodam nos testes sem DOM.
- Toda rota nova declara papel. As de admin usam `["admin"]` e são barradas no servidor, não só escondidas no menu.
- `docs/sistema-api.md` muda **no mesmo commit** de qualquer mudança de rota (regra do próprio documento).
- `public/` é gerada por `node build.mjs` e comitada pela coordenação a cada publicação de lote (decisão 11) e na Tarefa 11. Quem implementa uma tarefa não adiciona `public/` aos commits, mesmo que o build tenha mudado arquivos lá.
- Textos da tela, mensagens de erro, comentários e mensagens de commit em português do Brasil. Commits no estilo do repositório (verbo no presente: "Cria…", "Leva…") e terminados com a linha `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- Se o git do PC não tiver identidade, faça os commits com `git -c user.name="…" -c user.email="…" commit …`, usando o autor dos commits anteriores (`git log -1 --format="%an <%ae>"`). Não altere a configuração do git.
- Comandos de teste: `npx vitest run <arquivo>` para um arquivo e `npm test` para a suíte toda (D1 e R2 locais, zerados antes de cada teste por `test/setup.js`).
- **Execução por subagentes:** os passos "Conferir no navegador" das Tarefas 3, 7, 8, 9 e 10 (os que sobem `npm run sistema:dev`) ficam para quem coordena a execução, numa passada só, depois da Tarefa 11 e antes da Tarefa 12. Quem implementa uma tarefa não sobe o servidor de desenvolvimento (no Windows, o processo pode ficar preso na porta e travar as tarefas seguintes) e anota no relatório que esse passo ficou para a coordenação. O `npm run e2e` da Tarefa 11 pode rodar: o Playwright sobe e derruba o próprio servidor.

## Decisões deste plano (detalham a spec)

1. **`GET /api/sessao` e o login:** o campo `papel` continua dizendo `"escritorio"` ou `"tablet"`, porque o front usa esse valor para escolher o app. O papel do usuário do escritório vai num campo novo, `admin: true | false`. O tablet continua recebendo só `{ papel, nome }`. A spec 5.2 diz "passa a devolver `papel`", e esta é a forma de fazer isso sem quebrar o front. A Tarefa 1 ajusta a frase na spec.
2. **Último admin:** "ninguém rebaixa nem desativa a si mesmo" já impede o caso comum. A regra do último admin ativo fica **dentro dos próprios comandos** (condição `EXISTS` no `UPDATE` e no `DELETE` das sessões, no mesmo lote), para cobrir dois admins que se rebaixam ou se desativam ao mesmo tempo. Nesse caso, a resposta é `409 ultimo_admin`, e as sessões de quem continua admin não caem.
3. **Contato:** a normalização é silenciosa, como no `js/store.js` (campo vazio volta ao padrão, o WhatsApp fica só com dígitos). A exceção é o e-mail digitado em formato inválido: aí o `PUT` responde `400` com `campos.email`, para o admin não ver o e-mail sumir sem saber por quê.
4. **Hora do envio das fotos:** a limpeza lê a hora do envio do **próprio nome do arquivo** (`<13 dígitos>-…`, padrão do Render e do sistema). Sem esse prefixo, vale a data gravada no bucket. Isso dá testes determinísticos.
5. **Resposta de `PUT /api/site/admin` e de "restaurar":** devolvem a versão nova completa, no mesmo formato de `GET /api/site/admin` (`{ id, conteudo, origem, salvo_em, salvo_por_nome }`).
6. **Resumo das versões:** o servidor devolve `mudancas: ["Contato", "Apresentação", "Serviço 3"]`, e a tela troca "Serviço 3" pelo nome do serviço. "Textos (n)" fica para a Fase 3.
7. **Aviso de alterações não publicadas:** a tela pergunta antes de fechar ou recarregar a aba (`beforeunload`) e ao clicar num link `#/…` fora da tela Site. O botão Voltar do navegador não é interceptado.
8. **Um login só (pedido do usuário em 2026-11-28):** o login do escritório passa a ser a única entrada, para relatórios e para o site. No rodapé do site, os dois links ("Área administrativa" e "Sistema de relatórios") viram um só, **"Área restrita"**, que abre direto o login do escritório (`/sistema/#/entrar`). Depois do login, o admin acha o site no menu (Site). Os endereços antigos `/adm.html` e `/adm` levam à tela Site.
9. **Fácil e prático (pedido do usuário):** textos da tela em linguagem simples, sem termos técnicos, e o caminho mais curto para cada tarefa do dia a dia.
11. **Publicação em lotes (pedido do usuário em 2026-11-28: "pode ir publicando os ajustes após confirmar que não quebra"):** cada lote vai ao ar quando as tarefas dele estão aprovadas na revisão. A ordem é A (Tarefas 1 a 6), B (7 e 8 juntas: a tela Site e o site lendo do sistema), C (9), D (10, com a migração 0003) e E (11).
    - Antes de cada lote: `npm test`, `npm run e2e`, `node build.mjs` com `public/` comitada pela coordenação, e as migrações pendentes aplicadas no preview e na produção (todas são aditivas).
    - Depois de cada lote: conferência em produção.
    - A importação do conteúdo só acontece no lote B. Até ele ir ao ar, ninguém chama `/api/site/…` em produção, para o ADM antigo continuar sendo a fonte até a troca.
    - Ações destrutivas (apagar objeto do bucket, `DELETE` em `site_versoes`, desligar o Render) continuam pedindo OK na hora.
10. **Manter conectado (pedido do usuário em 2026-11-28, Tarefa 10):** caixa "Manter conectado neste computador" no login do escritório, desmarcada por padrão. Marcada, a sessão vale 30 dias sem uso naquele computador (renovada a cada uso); sem marcar, 8 h, como hoje.

## Mapa de arquivos

| Arquivo | Responsabilidade |
|---|---|
| `migrations/0002_papeis_e_site.sql` (novo) | Coluna `papel` em `usuarios_escritorio`; tabela `site_versoes` |
| `migrations/0003_manter_conectado.sql` (novo) | Coluna `lembrar` em `sessoes` ("Manter conectado neste computador") |
| `servidor/sessao.js` | `papeisDe()`; a sessão passa a carregar `papeis` |
| `servidor/app.js` | Autorização por qualquer papel em comum entre a rota e a sessão |
| `servidor/rotas/sessao.js` | Login e `/api/sessao` com `admin` |
| `servidor/rotas/tablets.js`, `tecnicos.js`, `tipos.js` | Rotas de cadastro e tablets passam a `["admin"]` |
| `servidor/rotas/usuarios.js` | Só admin; papel na lista e no `PATCH`; regras do próprio usuário e do último admin |
| `servidor/db.js` | `stmtAtualizar()` aceita uma condição extra |
| `servidor/http.js` | `etagConfere()` |
| `servidor/site-conteudo.js` (novo) | Modelo do conteúdo: normalização, conversão do `content.json`, fotos usadas, resumo das mudanças |
| `servidor/site-versoes.js` (novo) | Versões no D1: atual, importação, gravação com `base`, poda em 30, listagem |
| `servidor/imagem.js` (novo) | Tipo da imagem pelos primeiros bytes, para as fotos dos relatórios e as do site |
| `servidor/rotas/fotos.js` | Fotos dos relatórios passam a usar `servidor/imagem.js` (mesmos tipos aceitos de hoje) |
| `servidor/site-fotos.js` (novo) | Fotos do site: envio, entrega em `/fotos/` e limpeza das órfãs |
| `servidor/rotas/site.js` (novo) | Rotas `/api/site/…` |
| `servidor/rotas/index.js` | Registra as rotas do site |
| `functions/fotos/[arquivo].js` (novo) | Pages Function de `/fotos/<arquivo>` |
| `wrangler.toml` | Binding `SITE` e variável `SITE_R2DEV_ANTIGO` (produção e preview) |
| `sistema/js/api.js` | `api.put()` |
| `sistema/js/app.js` | `#/site` é endereço do escritório |
| `sistema/js/escritorio/regras.js` | `podeAbrir()` (seções só de admin) |
| `sistema/js/escritorio/rotas.js` | Rota `#/site` |
| `sistema/js/escritorio/ui.js` | `SemPermissao` |
| `sistema/js/escritorio/app.js` | Menu conforme o papel, tela "Sem permissão", item Site, logo |
| `sistema/js/escritorio/cadastros.js` | Coluna Papel e "Tornar admin/equipe" em Usuários |
| `sistema/js/escritorio/site-regras.js` (novo) | Serviços, limites, enquadramento, textos da barra e do histórico |
| `sistema/js/escritorio/site-foto.js` (novo) | Preparar a foto antes do envio (2000 px, JPEG 0,85, fundo branco) |
| `sistema/js/escritorio/site.js` (novo) | Tela Site: Contato, Fotos, Histórico e a barra "Publicar no site" |
| `sistema/js/escritorio/entrar.js`, `relatorio.js`, `sistema/js/telas/ativar.js` | Logo no lugar do favicon |
| `sistema/css/escritorio.css` | Abas, blocos de fotos, enquadramento e barra de publicação |
| `sistema/icones/logo-marca.svg` | Comentário atualizado (agora é a fonte da logo em todo lugar) |
| `scripts/gerar-icones.mjs` (reescrito) | Gera favicon, `img/logo-marca.svg`, ícones do app, `img/logo.png` e `img/compartilhar.png` |
| `img/` (nova pasta, gerada) | `logo-marca.svg`, `logo.png`, `compartilhar.png` |
| `favicon.svg` (gerado) | Símbolo branco sobre o verde |
| `js/content.js` | Lê `/api/site/conteudo` (modelo novo) |
| `index.html`, `privacidade.html`, `css/style.css` | Logo no topo; metas de prévia; JSON-LD; sem preconnect ao Render; link do rodapé |
| `_headers`, `_redirects`, `build.mjs` | CSP sem `r2.dev`; `/adm.html` e `/adm` → `/sistema/#/site`; copia `img/`, sem o ADM |
| `adm.html`, `js/adm.js`, `adm-teste.html`, `js/adm-teste.js` | Removidos |
| `scripts/criar-usuario.mjs`, `scripts/semear-local.mjs` | Usuário criado como admin; semente com um usuário da equipe |
| `test/…` | Matriz de papéis, usuários, conteúdo, versões, fotos e regras da tela |
| `e2e/site.spec.mjs` (novo) | Admin publica e restaura; equipe sem acesso |
| `docs/sistema-api.md`, `README.md` | Contrato e documentação |

---

### Tarefa 1: Papéis no servidor (migração, sessão e rotas de admin)

**Arquivos:**
- Criar: `migrations/0002_papeis_e_site.sql`
- Modificar: `servidor/sessao.js`, `servidor/app.js`, `servidor/roteador.js` (só o comentário), `servidor/rotas/sessao.js`, `servidor/rotas/tablets.js`, `servidor/rotas/usuarios.js` (só os papéis), `servidor/rotas/tecnicos.js`, `servidor/rotas/tipos.js`
- Modificar: `test/ajuda.js`, `test/fundacao.test.js`, `test/permissoes.test.js`, `test/sessao.test.js`
- Modificar: `scripts/criar-usuario.mjs`, `scripts/semear-local.mjs`, `docs/sistema-api.md`, `docs/superpowers/specs/2026-11-28-site-dentro-do-sistema-design.md` (uma frase)

**Interfaces:**
- Produz: coluna `usuarios_escritorio.papel` (`'admin' | 'equipe'`, padrão `'equipe'`); tabela `site_versoes`; `papeisDe(tipo, papelDoUsuario) → string[]` em `servidor/sessao.js`; a sessão (`ctx.sessao`) ganha `papeis: string[]`; o papel de rota `"admin"`; o login e `GET /api/sessao` do escritório devolvem `{ papel: "escritorio", nome, admin: boolean }`; `criarUsuario({ …, papel = "admin" })` em `test/ajuda.js`.

- [ ] **Passo 1: Escrever os testes que falham (esquema)**

Em `test/fundacao.test.js`, acrescente `"site_versoes"` ao fim da lista `TABELAS` e este teste no fim do arquivo:

```js
it("usuário do escritório nasce equipe e o papel aceita só admin ou equipe", async () => {
  const { papel } = await env.DB.prepare(
    "INSERT INTO usuarios_escritorio (nome, email, senha_hash, senha_salt, criado_em) VALUES ('X', 'x@x.com', 'h', 's', ?) RETURNING papel"
  ).bind(new Date().toISOString()).first();
  expect(papel).toBe("equipe");
  await expect(env.DB.prepare("UPDATE usuarios_escritorio SET papel = 'dono'").run()).rejects.toThrow(/CHECK/);
});
```

- [ ] **Passo 2: Rodar e ver falhar**

Run: `npx vitest run test/fundacao.test.js`
Esperado: FALHA (`site_versoes` não existe; `no such column: papel`).

- [ ] **Passo 3: Criar a migração**

`migrations/0002_papeis_e_site.sql`:

```sql
-- 0002_papeis_e_site.sql | Papéis do escritório e conteúdo do site.
-- Spec: docs/superpowers/specs/2026-11-28-site-dentro-do-sistema-design.md (5 e 6.2).

-- Papel de cada usuário do escritório: admin (vê e muda tudo, inclusive o
-- site) ou equipe (Relatórios e Clientes). Quem já existe vira admin; os
-- novos nascem equipe e o admin muda na tela Usuários.
ALTER TABLE usuarios_escritorio ADD COLUMN papel TEXT NOT NULL DEFAULT 'equipe' CHECK (papel IN ('admin', 'equipe'));
UPDATE usuarios_escritorio SET papel = 'admin';

-- Conteúdo do site (contato e fotos; textos na Fase 3), uma linha por
-- versão publicada. A atual é a de maior id; ficam as 30 mais recentes.
-- salvo_por é NULL na importação do content.json antigo. AUTOINCREMENT:
-- o id nunca se repete, nem depois de apagar todas as versões (o site usa
-- o id no ETag).
CREATE TABLE site_versoes (
  id        INTEGER PRIMARY KEY AUTOINCREMENT,
  conteudo  TEXT NOT NULL,
  origem    TEXT NOT NULL CHECK (origem IN ('importacao', 'edicao', 'restauracao')),
  salvo_por INTEGER REFERENCES usuarios_escritorio(id),
  salvo_em  TEXT NOT NULL
);
```

- [ ] **Passo 4: Rodar e ver passar**

Run: `npx vitest run test/fundacao.test.js`
Esperado: PASSA.

- [ ] **Passo 5: Escrever os testes que falham (papéis)**

Em `test/ajuda.js`, troque `criarUsuario` por:

```js
/** Por padrão o usuário dos testes é admin (pode tudo no escritório); use papel: "equipe" para o acesso restrito. */
export async function criarUsuario({ nome = "Ana Escritório", email = "ana@atraseven.com.br", senha = "senha-forte-123", ativo = true, papel = "admin" } = {}) {
  const { hash, salt } = await hashSenha(senha);
  const linha = await env.DB.prepare(
    "INSERT INTO usuarios_escritorio (nome, email, senha_hash, senha_salt, ativo, papel, criado_em) VALUES (?, ?, ?, ?, ?, ?, ?) RETURNING id"
  ).bind(nome, email, hash, salt, ativo ? 1 : 0, papel, new Date().toISOString()).first();
  return { id: linha.id, email, senha };
}
```

Substitua `test/permissoes.test.js` inteiro por:

```js
/**
 * Matriz de permissões (spec do sistema 4.4 e spec do site 5.2): sem
 * sessão → 401; papel sem acesso → 403; papel com acesso → passa pela
 * autorização (pode dar 400/404 porque os ids não existem, mas nunca
 * 401/403). Três sessões: admin, equipe (escritório sem admin) e tablet.
 */
import { describe, it, expect, beforeEach } from "vitest";
import { chamar, entrarEscritorio, ativarTablet, criarTecnico } from "./ajuda.js";

const A = ["admin"];
const E = ["admin", "equipe"];
const T = ["tablet"];
const ET = ["admin", "equipe", "tablet"];

const ROTAS = [
  ["POST", "/api/escritorio/logout", E],
  ["GET", "/api/sessao", ET],
  ["POST", "/api/tablets/codigo", A],
  ["GET", "/api/tablets", A],
  // 999: revogar o id 1 derrubaria o próprio tablet do teste.
  ["POST", "/api/tablets/999/revogar", A],
  ["GET", "/api/usuarios", A],
  ["POST", "/api/usuarios", A],
  ["PATCH", "/api/usuarios/1", A],
  ["GET", "/api/tecnicos", ET],
  ["POST", "/api/tecnicos", A],
  ["PATCH", "/api/tecnicos/1", A],
  ["GET", "/api/clientes", ET],
  ["POST", "/api/clientes", ET],
  ["PATCH", "/api/clientes/1", ET],
  ["GET", "/api/equipamentos/1", ET],
  ["POST", "/api/equipamentos", ET],
  ["GET", "/api/equipamentos/1/historico", ET],
  ["GET", "/api/tipos", ET],
  ["GET", "/api/tipos/1", A],
  ["POST", "/api/tipos", A],
  ["PATCH", "/api/tipos/1", A],
  ["POST", "/api/tipos/1/itens", A],
  ["PATCH", "/api/itens/1", A],
  ["PUT", "/api/tipos/1/ordem", A],
  ["GET", "/api/relatorios", ET],
  ["GET", "/api/relatorios/contagem", E],
  ["POST", "/api/relatorios", T],
  ["GET", "/api/relatorios/1", ET],
  ["PATCH", "/api/relatorios/1", T],
  ["PATCH", "/api/relatorios/1/itens/1", T],
  ["POST", "/api/relatorios/1/pecas", T],
  ["PATCH", "/api/relatorios/1/pecas/1", T],
  ["DELETE", "/api/relatorios/1/pecas/1", T],
  ["POST", "/api/relatorios/1/horas", T],
  ["DELETE", "/api/relatorios/1/horas/1", T],
  ["POST", "/api/relatorios/1/fotos", T],
  ["GET", "/api/fotos/1", ET],
  ["PATCH", "/api/fotos/1", T],
  ["DELETE", "/api/fotos/1", T],
  ["POST", "/api/relatorios/1/enviar", T],
  ["POST", "/api/relatorios/1/status", E],
  ["POST", "/api/relatorios/1/reabrir", E],
];

let cookies;
let tecnico;
beforeEach(async () => {
  const admin = (await entrarEscritorio()).cookie;
  const equipe = (await entrarEscritorio({ nome: "Bia Equipe", email: "bia@atraseven.com.br", papel: "equipe" })).cookie;
  cookies = { admin, equipe, tablet: await ativarTablet(admin) };
  tecnico = await criarTecnico();
});

describe("matriz de permissões", () => {
  for (const [metodo, caminho, permitidos] of ROTAS) {
    it(`${metodo} ${caminho} → ${permitidos.join(", ")}`, async () => {
      const corpo = metodo === "GET" || metodo === "DELETE" ? undefined : {};
      expect((await chamar(metodo, caminho, { corpo })).status).toBe(401);
      for (const papel of ["admin", "equipe", "tablet"]) {
        const { status } = await chamar(metodo, caminho, { corpo, cookie: cookies[papel], tecnico });
        if (permitidos.includes(papel)) expect([401, 403], `${papel} deveria passar`).not.toContain(status);
        else expect(status, `${papel} deveria receber 403`).toBe(403);
      }
    });
  }
});
```

Em `test/sessao.test.js`:

1. Depois dos imports do topo, acrescente `import { papeisDe } from "../servidor/sessao.js";`.
2. Nas duas comparações `toEqual({ papel: "escritorio", nome: "Ana Escritório" })` (no teste "entra com e-mail…" e no teste "com cookie, devolve o papel…"), troque o objeto por `{ papel: "escritorio", nome: "Ana Escritório", admin: true }`.
3. Acrescente no fim do `describe("login do escritório", …)`:

```js
  it("a equipe entra sem acesso de admin", async () => {
    const u = await criarUsuario({ papel: "equipe" });
    const { dados } = await login({ email: u.email, senha: u.senha });
    expect(dados).toEqual({ papel: "escritorio", nome: "Ana Escritório", admin: false });
  });
```

4. Acrescente no fim do `describe("sessão", …)`:

```js
  it("o papel vale na hora, sem novo login", async () => {
    const { id, cookie } = await entrarEscritorio();
    expect((await chamar("GET", "/api/usuarios", { cookie })).status).toBe(200);
    await env.DB.prepare("UPDATE usuarios_escritorio SET papel = 'equipe' WHERE id = ?").bind(id).run();
    expect((await chamar("GET", "/api/sessao", { cookie })).dados).toEqual({ papel: "escritorio", nome: "Ana Escritório", admin: false });
    expect((await chamar("GET", "/api/usuarios", { cookie })).status).toBe(403);
    expect((await chamar("GET", "/api/relatorios", { cookie })).status).toBe(200);
  });
```

5. Acrescente no fim do arquivo:

```js
describe("papéis da sessão", () => {
  it("tablet, equipe e admin (o admin também é escritório)", () => {
    expect(papeisDe("tablet", undefined)).toEqual(["tablet"]);
    expect(papeisDe("escritorio", "equipe")).toEqual(["escritorio"]);
    expect(papeisDe("escritorio", "admin")).toEqual(["escritorio", "admin"]);
  });
});
```

- [ ] **Passo 6: Rodar e ver falhar**

Run: `npx vitest run test/permissoes.test.js test/sessao.test.js`
Esperado: FALHA. A equipe passa nas rotas que deveriam ser só de admin, o login não traz `admin`, e `papeisDe` não existe.

- [ ] **Passo 7: Implementar os papéis na sessão**

Em `servidor/sessao.js`, acrescente depois de `COOKIE_APAGAR`:

```js
/**
 * Papéis de uma sessão, conferidos contra os papéis de cada rota: tablet →
 * ["tablet"]; equipe do escritório → ["escritorio"]; admin →
 * ["escritorio", "admin"] (o admin também passa nas rotas do escritório).
 */
export function papeisDe(tipo, papelDoUsuario) {
  if (tipo === "tablet") return ["tablet"];
  return papelDoUsuario === "admin" ? ["escritorio", "admin"] : ["escritorio"];
}
```

Em `carregarSessao`, troque a consulta do escritório por `"SELECT nome, papel FROM usuarios_escritorio WHERE id = ? AND ativo = 1"` e o `return` final por:

```js
  // O papel é lido a cada requisição: rebaixar alguém vale na hora.
  return { id: sessao.id, tipo: sessao.tipo, refId: sessao.ref_id, nome: dono.nome, papeis: papeisDe(sessao.tipo, dono.papel), token };
```

Em `servidor/app.js`, troque a linha da checagem de papel por:

```js
    if (!achado.rota.papeis.some((papel) => ctx.sessao.papeis.includes(papel))) throw new ErroHttp(403, "Sem permissão para esta ação.");
```

Em `servidor/roteador.js`, troque o comentário do parâmetro `papeis` por:

```js
   * @param {"publico" | string[]} papeis  "publico" ou a lista de papéis aceitos:
   *   "escritorio" (admin e equipe), "admin" (só admin) e "tablet". A rota passa
   *   se algum deles estiver na sessão.
```

- [ ] **Passo 8: Login e `/api/sessao` com `admin`**

Em `servidor/rotas/sessao.js`:

1. Na consulta do login, troque o `SELECT` por `"SELECT id, nome, senha_hash, senha_salt, papel FROM usuarios_escritorio WHERE email = ? AND ativo = 1"`.
2. Troque o `return` do login por:

```js
    return json({ papel: "escritorio", nome: usuario.nome, admin: usuario.papel === "admin" }, 200, {
      "Set-Cookie": cookieSessao(token, "escritorio"),
    });
```

3. Troque a rota `GET /api/sessao` por:

```js
  // papel diz qual app abrir (escritório ou tablet); admin, quais seções do escritório.
  add("GET", "/api/sessao", ["escritorio", "tablet"], async ({ sessao }) =>
    json(
      sessao.tipo === "tablet"
        ? { papel: "tablet", nome: sessao.nome }
        : { papel: "escritorio", nome: sessao.nome, admin: sessao.papeis.includes("admin") }
    )
  );
```

- [ ] **Passo 9: Rotas que passam a ser só do admin**

Troque `["escritorio"]` por `["admin"]` exatamente nestas rotas (spec 5.2), e em nenhuma outra:

- `servidor/rotas/tablets.js`: `POST /api/tablets/codigo`, `GET /api/tablets`, `POST /api/tablets/:id/revogar`.
- `servidor/rotas/usuarios.js`: `GET /api/usuarios`, `POST /api/usuarios`, `PATCH /api/usuarios/:id`. No comentário do topo, troque `Usuários do escritório (e-mail + senha).` por `Usuários do escritório (e-mail + senha), só para o admin.`
- `servidor/rotas/tecnicos.js`: `POST /api/tecnicos`, `PATCH /api/tecnicos/:id`.
- `servidor/rotas/tipos.js`: `GET /api/tipos/:id`, `POST /api/tipos`, `PATCH /api/tipos/:id`, `POST /api/tipos/:id/itens`, `PATCH /api/itens/:id`, `PUT /api/tipos/:id/ordem`.

Continuam como estão: `GET /api/tecnicos` e `GET /api/tipos` (`["escritorio", "tablet"]`), `POST /api/escritorio/logout`, `GET /api/relatorios/contagem` e as rotas de ciclo (`["escritorio"]`).

- [ ] **Passo 10: Rodar e ver passar**

Run: `npm test`
Esperado: PASSA (a suíte inteira; os testes antigos usam o admin padrão de `criarUsuario`).

- [ ] **Passo 11: Scripts, contrato e a frase da spec**

Em `scripts/criar-usuario.mjs`:
- No comentário do topo, troque `Usado só para o PRIMEIRO usuário; os demais são criados pela tela.` por `Usado só para o PRIMEIRO usuário, que nasce admin; os demais são criados pela tela (como equipe).`
- Troque o `console.log` por:

```js
console.log(
  "INSERT INTO usuarios_escritorio (nome, email, senha_hash, senha_salt, ativo, papel, criado_em) VALUES " +
    `(${sql(nome)}, ${sql(email.trim().toLowerCase())}, ${sql(hash)}, ${sql(salt)}, 1, 'admin', ${sql(new Date().toISOString())});`
);
```

Em `scripts/semear-local.mjs`:
- No comentário do topo, troque a linha `Escritório: teste@atraseven.local / senha-local-123` por:

```
 *   Escritório (admin): teste@atraseven.local / senha-local-123
 *   Escritório (equipe): equipe@atraseven.local / senha-local-123
```

- Troque a linha do `INSERT OR IGNORE INTO usuarios_escritorio …` por estas duas, e acrescente logo depois a terceira (banco local antigo, em que o usuário de teste nasceu antes da coluna `papel` e virou admin na migração, mas pode ter sido rebaixado em testes manuais):

```js
  `INSERT OR IGNORE INTO usuarios_escritorio (nome, email, senha_hash, senha_salt, ativo, papel, criado_em) VALUES ('Escritório Teste', 'teste@atraseven.local', ${q(hash)}, ${q(salt)}, 1, 'admin', ${q(agora)});`,
  `INSERT OR IGNORE INTO usuarios_escritorio (nome, email, senha_hash, senha_salt, ativo, papel, criado_em) VALUES ('Equipe Teste', 'equipe@atraseven.local', ${q(hash)}, ${q(salt)}, 1, 'equipe', ${q(agora)});`,
  "UPDATE usuarios_escritorio SET papel = 'admin', ativo = 1 WHERE email = 'teste@atraseven.local';",
```

Em `docs/sistema-api.md`:
- Troque a linha `Papéis: **E** = escritório, **T** = tablet. Corpo em JSON salvo indicação.` por:

```markdown
Papéis: **A** = admin, **E** = escritório (admin e equipe), **T** = tablet. A
equipe vê só Relatórios e Clientes; o admin vê tudo. Rota de admin chamada por
alguém da equipe: `403`. O papel é lido a cada requisição (vale na hora). Corpo
em JSON salvo indicação.
```

- Na tabela "Sessão", troque a resposta do login por `` `200 { papel: "escritorio", nome, admin }` + cookie · `401` · `429` `` e a de `GET /api/sessao` por `` escritório: `{ papel: "escritorio", nome, admin }` (`admin`: `true` ou `false`); tablet: `{ papel: "tablet", nome }` ``.
- Troque o título `### Tablets e usuários (escritório)` por `### Tablets e usuários (só admin)`.
- Na tabela "Cadastros", troque a coluna Papel de `E` para `A` em: `POST /api/tecnicos`, `PATCH /api/tecnicos/:id`, `GET /api/tipos/:id`, `POST /api/tipos`, `PATCH /api/tipos/:id`, `POST /api/tipos/:id/itens`, `PATCH /api/itens/:id`, `PUT /api/tipos/:id/ordem`.

Na spec (`docs/superpowers/specs/2026-11-28-site-dentro-do-sistema-design.md`, seção 5.2), troque a linha `` - `GET /api/sessao` passa a devolver `papel` (escritório). `` por:

```markdown
- `GET /api/sessao` e o login do escritório passam a devolver `admin: true | false`.
  O campo `papel` continua `"escritorio"` ou `"tablet"`, porque o front escolhe o
  app por ele.
```

- [ ] **Passo 12: Rodar a suíte e comitar**

Run: `npm test`
Esperado: PASSA.

```bash
git add migrations/0002_papeis_e_site.sql servidor/sessao.js servidor/app.js servidor/roteador.js servidor/rotas/sessao.js servidor/rotas/tablets.js servidor/rotas/usuarios.js servidor/rotas/tecnicos.js servidor/rotas/tipos.js test/ajuda.js test/fundacao.test.js test/permissoes.test.js test/sessao.test.js scripts/criar-usuario.mjs scripts/semear-local.mjs docs/sistema-api.md docs/superpowers/specs/2026-11-28-site-dentro-do-sistema-design.md
git commit -m "Cria os papéis admin e equipe no escritório e restringe as rotas de cadastro

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Tarefa 2: Papel na tela de usuários (API)

**Arquivos:**
- Modificar: `servidor/db.js`, `servidor/rotas/usuarios.js`, `test/usuarios-tecnicos.test.js`, `docs/sistema-api.md`

**Interfaces:**
- Consome: `papeisDe`/`sessao.papeis` (Tarefa 1); coluna `papel`.
- Produz: `stmtAtualizar(env, tabela, id, valores, condicao = "")`; `GET /api/usuarios` → `[{ id, nome, email, ativo, papel }]`; `POST /api/usuarios` cria como `equipe`; `PATCH /api/usuarios/:id` aceita `papel: "admin" | "equipe"`; códigos `409 proprio_usuario` (inclusive "tirar o próprio acesso de admin") e `409 ultimo_admin`.

- [ ] **Passo 1: Escrever os testes que falham**

Em `test/usuarios-tecnicos.test.js`, troque a primeira linha por `import { env } from "cloudflare:test";` seguida de `import { describe, it, expect } from "vitest";` e acrescente no fim do `describe("usuários do escritório", …)`:

```js
  it("usuário novo nasce equipe e o admin muda o papel", async () => {
    const { cookie } = await entrarEscritorio();
    const novo = await chamar("POST", "/api/usuarios", { corpo: { nome: "Bia", email: "bia@atraseven.com.br", senha: "outra-senha-123" }, cookie });
    expect(novo.dados.papel).toBe("equipe");
    const promovida = await chamar("PATCH", `/api/usuarios/${novo.dados.id}`, { corpo: { papel: "admin" }, cookie });
    expect(promovida.dados.papel).toBe("admin");
    const lista = await chamar("GET", "/api/usuarios", { cookie });
    expect(lista.dados.map((u) => [u.nome, u.papel])).toEqual([["Ana Escritório", "admin"], ["Bia", "admin"]]);
    const invalido = await chamar("PATCH", `/api/usuarios/${novo.dados.id}`, { corpo: { papel: "dono" }, cookie });
    expect(invalido.dados.campos).toEqual({ papel: "deve ser um de: admin, equipe" });
  });

  it("ninguém tira o próprio acesso de admin", async () => {
    const ana = await entrarEscritorio();
    await entrarEscritorio({ nome: "Bia", email: "bia@atraseven.com.br" });
    const r = await chamar("PATCH", `/api/usuarios/${ana.id}`, { corpo: { papel: "equipe" }, cookie: ana.cookie });
    expect(r.status).toBe(409);
    expect(r.dados).toEqual({ erro: "Você não pode tirar o próprio acesso de admin.", codigo: "proprio_usuario" });
  });

  it("rebaixar um admin vale na hora para ele", async () => {
    const ana = await entrarEscritorio();
    const bia = await entrarEscritorio({ nome: "Bia", email: "bia@atraseven.com.br" });
    expect((await chamar("PATCH", `/api/usuarios/${bia.id}`, { corpo: { papel: "equipe" }, cookie: ana.cookie })).status).toBe(200);
    expect((await chamar("GET", "/api/usuarios", { cookie: bia.cookie })).status).toBe(403);
    expect((await chamar("GET", "/api/relatorios", { cookie: bia.cookie })).status).toBe(200);
  });

  it("dois admins se rebaixando ao mesmo tempo não deixam o sistema sem admin", async () => {
    const ana = await entrarEscritorio();
    const bia = await entrarEscritorio({ nome: "Bia", email: "bia@atraseven.com.br" });
    const respostas = await Promise.all([
      chamar("PATCH", `/api/usuarios/${bia.id}`, { corpo: { papel: "equipe" }, cookie: ana.cookie }),
      chamar("PATCH", `/api/usuarios/${ana.id}`, { corpo: { papel: "equipe" }, cookie: bia.cookie }),
    ]);
    const [primeiro, segundo] = respostas.map((r) => r.status).sort();
    expect(primeiro).toBe(200);
    // O segundo perdeu a corrida: ou já chegou como equipe (403), ou o UPDATE
    // viu que não sobraria admin (409 ultimo_admin).
    expect([403, 409]).toContain(segundo);
    const { n } = await env.DB.prepare("SELECT COUNT(*) AS n FROM usuarios_escritorio WHERE papel = 'admin' AND ativo = 1").first();
    expect(n).toBe(1);
  });

  it("dois admins se desativando ao mesmo tempo: sobra um, e ele continua conectado", async () => {
    const ana = await entrarEscritorio();
    const bia = await entrarEscritorio({ nome: "Bia", email: "bia@atraseven.com.br" });
    await Promise.all([
      chamar("PATCH", `/api/usuarios/${bia.id}`, { corpo: { ativo: false }, cookie: ana.cookie }),
      chamar("PATCH", `/api/usuarios/${ana.id}`, { corpo: { ativo: false }, cookie: bia.cookie }),
    ]);
    const { results } = await env.DB.prepare("SELECT id FROM usuarios_escritorio WHERE papel = 'admin' AND ativo = 1").all();
    expect(results).toHaveLength(1);
    // A regra que barrou a desativação também barra a derrubada das sessões.
    const quemSobrou = results[0].id === ana.id ? ana : bia;
    expect((await chamar("GET", "/api/sessao", { cookie: quemSobrou.cookie })).status).toBe(200);
  });
```

- [ ] **Passo 2: Rodar e ver falhar**

Run: `npx vitest run test/usuarios-tecnicos.test.js`
Esperado: FALHA (`papel` não vem na resposta e não é aceito no `PATCH`).

- [ ] **Passo 3: `stmtAtualizar` com condição**

Em `servidor/db.js`, troque `stmtAtualizar` (com o comentário) por:

```js
/**
 * UPDATE <tabela> SET col = ?, ... WHERE id = ? [AND <condicao>]
 * ATENÇÃO: tabela, colunas e condição vêm SEMPRE do código (regras de
 * validação), nunca do corpo da requisição — só os valores são parâmetros.
 * Com condição, confira meta.changes: 0 quer dizer que ela barrou.
 */
export function stmtAtualizar(env, tabela, id, valores, condicao = "") {
  const colunas = Object.keys(valores);
  if (colunas.length === 0) throw new ErroHttp(400, "Nada para salvar.");
  const extra = condicao ? ` AND ${condicao}` : "";
  return env.DB.prepare(`UPDATE ${tabela} SET ${colunas.map((c) => `${c} = ?`).join(", ")} WHERE id = ?${extra}`)
    .bind(...colunas.map((c) => valores[c]), id);
}
```

- [ ] **Passo 4: Papel em `rotas/usuarios.js`**

Substitua `servidor/rotas/usuarios.js` inteiro por:

```js
/**
 * rotas/usuarios.js | Usuários do escritório (e-mail + senha), só para o
 * admin. Papel: admin (vê e muda tudo) ou equipe (Relatórios e Clientes).
 * Usuário novo nasce equipe. Sempre sobra pelo menos um admin ativo.
 */
import { json, lerJson, ErroHttp, agoraIso } from "../http.js";
import { texto, textos, booleano, opcao, presente, idDaRota, erroCampo, exigirAlgo } from "../validar.js";
import { hashSenha } from "../cripto.js";
import { stmtAtualizar, primeiroOu404, comAtivo } from "../db.js";

const CAMPOS = "id, nome, email, ativo, papel";
const PAPEIS = ["admin", "equipe"];
/**
 * Sobra outro admin ativo além de `alvo` (uma coluna ou "?")? Rebaixar ou
 * desativar só passa com isso. A condição vai dentro dos próprios comandos
 * (e não numa consulta antes): dois admins que se rebaixam ao mesmo tempo
 * não deixam o sistema sem admin. `alvo` é sempre texto do código.
 */
const sobraOutroAdmin = (alvo) =>
  `EXISTS (SELECT 1 FROM usuarios_escritorio o WHERE o.papel = 'admin' AND o.ativo = 1 AND o.id <> ${alvo})`;

function senhaValida(dados) {
  const s = dados.senha;
  if (typeof s !== "string" || s.length < 10 || s.length > 200) throw erroCampo("senha", "mínimo de 10 caracteres");
  return s;
}

function emailValido(dados) {
  const email = texto(dados, "email", { obrigatorio: true, max: 200 }).toLowerCase();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw erroCampo("email", "e-mail inválido");
  return email;
}

const buscar = (env, id) => env.DB.prepare(`SELECT ${CAMPOS} FROM usuarios_escritorio WHERE id = ?`).bind(id).first();

export function registrar(add) {
  add("GET", "/api/usuarios", ["admin"], async ({ env }) => {
    const { results } = await env.DB.prepare(`SELECT ${CAMPOS} FROM usuarios_escritorio ORDER BY nome, id`).all();
    return json(results.map(comAtivo));
  });

  add("POST", "/api/usuarios", ["admin"], async ({ request, env }) => {
    const dados = await lerJson(request);
    const nome = texto(dados, "nome", { obrigatorio: true, max: 120 });
    const email = emailValido(dados);
    const senha = senhaValida(dados);
    const existe = await env.DB.prepare("SELECT 1 FROM usuarios_escritorio WHERE email = ?").bind(email).first();
    if (existe) throw new ErroHttp(409, "Já existe um usuário com este e-mail.", { codigo: "email_em_uso" });
    const { hash, salt } = await hashSenha(senha);
    // Sem papel no INSERT: nasce equipe (padrão da coluna).
    const novo = await env.DB.prepare(
      `INSERT INTO usuarios_escritorio (nome, email, senha_hash, senha_salt, ativo, criado_em) VALUES (?, ?, ?, ?, 1, ?) RETURNING ${CAMPOS}`
    ).bind(nome, email, hash, salt, agoraIso()).first();
    return json(comAtivo(novo), 201);
  });

  add("PATCH", "/api/usuarios/:id", ["admin"], async ({ request, env, params, sessao }) => {
    const id = idDaRota(params.id);
    await primeiroOu404(env, "SELECT id FROM usuarios_escritorio WHERE id = ?", [id], "Usuário não encontrado.");
    const dados = await lerJson(request);
    const valores = textos(dados, { nome: { obrigatorio: true, max: 120 } }, { parcial: true });
    const proprio = id === sessao.refId;
    let derrubarOutrasSessoes = false;
    let tiraAdmin = false;

    if (presente(dados, "senha")) {
      const { hash, salt } = await hashSenha(senhaValida(dados));
      valores.senha_hash = hash;
      valores.senha_salt = salt;
      derrubarOutrasSessoes = true;
    }
    if (presente(dados, "ativo")) {
      const ativo = booleano(dados, "ativo");
      if (!ativo && proprio) throw new ErroHttp(409, "Você não pode desativar o próprio usuário.", { codigo: "proprio_usuario" });
      valores.ativo = ativo ? 1 : 0;
      if (!ativo) {
        derrubarOutrasSessoes = true;
        tiraAdmin = true;
      }
    }
    if (presente(dados, "papel")) {
      valores.papel = opcao(dados, "papel", PAPEIS, { obrigatorio: true });
      if (valores.papel === "equipe") {
        if (proprio) throw new ErroHttp(409, "Você não pode tirar o próprio acesso de admin.", { codigo: "proprio_usuario" });
        tiraAdmin = true;
      }
    }

    const lote = [
      stmtAtualizar(env, "usuarios_escritorio", id, exigirAlgo(valores), tiraAdmin ? sobraOutroAdmin("usuarios_escritorio.id") : ""),
    ];
    if (derrubarOutrasSessoes) {
      // Mantém só a sessão de quem fez a alteração. Os dois comandos vão no
      // mesmo lote (ou os dois valem, ou nenhum): trocar a senha sempre
      // derruba as sessões antigas. Com a regra do último admin, o DELETE
      // leva a mesma condição: se ela barrou o UPDATE, as sessões ficam (os
      // outros admins são os mesmos nos dois comandos).
      const apagar = "DELETE FROM sessoes WHERE tipo = 'escritorio' AND ref_id = ? AND id <> ?";
      lote.push(
        tiraAdmin
          ? env.DB.prepare(`${apagar} AND ${sobraOutroAdmin("?")}`).bind(id, sessao.id, id)
          : env.DB.prepare(apagar).bind(id, sessao.id)
      );
    }
    const [atualizacao] = await env.DB.batch(lote);
    if (atualizacao.meta.changes === 0) {
      throw new ErroHttp(409, "Precisa haver pelo menos um admin ativo.", { codigo: "ultimo_admin" });
    }
    return json(comAtivo(await buscar(env, id)));
  });
}
```

- [ ] **Passo 5: Rodar e ver passar**

Run: `npx vitest run test/usuarios-tecnicos.test.js`
Esperado: PASSA.

- [ ] **Passo 6: Contrato**

Em `docs/sistema-api.md`, na tabela "Tablets e usuários (só admin)":
- `GET /api/usuarios` → resposta `` `[{ id, nome, email, ativo, papel }]` (`papel`: `admin` ou `equipe`) ``.
- `POST /api/usuarios` → resposta `` `201` usuário (nasce `equipe`) · `409 email_em_uso` ``.
- `PATCH /api/usuarios/:id` → corpo `{ nome?, senha?, ativo?, papel? }` e resposta `` usuário · `409 proprio_usuario` (desativar a si mesmo ou tirar o próprio admin) · `409 ultimo_admin`. Trocar senha ou desativar derruba as outras sessões dele ``.

Na tabela de códigos de erro, troque a linha de `proprio_usuario` por `| 409 | `proprio_usuario` | Tentou desativar a si mesmo ou tirar o próprio acesso de admin |` e acrescente logo abaixo `| 409 | `ultimo_admin` | Rebaixar ou desativar deixaria o sistema sem admin ativo |`.

- [ ] **Passo 7: Rodar a suíte e comitar**

Run: `npm test`
Esperado: PASSA.

```bash
git add servidor/db.js servidor/rotas/usuarios.js test/usuarios-tecnicos.test.js docs/sistema-api.md
git commit -m "Deixa o admin trocar o papel dos usuários e garante sempre um admin ativo

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---
### Tarefa 3: Papéis no app do escritório (menu, "Sem permissão" e coluna Papel)

**Arquivos:**
- Modificar: `sistema/js/escritorio/regras.js`, `sistema/js/escritorio/ui.js`, `sistema/js/escritorio/app.js`, `sistema/js/escritorio/cadastros.js`
- Testar: `test/sistema/escritorio.test.js`

**Interfaces:**
- Consome: a sessão do escritório com `admin: boolean` (Tarefa 1); `papel` em `GET /api/usuarios` e no `PATCH` (Tarefa 2).
- Produz: `podeAbrir(nomeDaRota, admin) → boolean` em `regras.js`, com a lista interna `SO_ADMIN` (a Tarefa 7 acrescenta `"site"`); o componente `SemPermissao` em `ui.js`.

- [ ] **Passo 1: Escrever o teste que falha**

Em `test/sistema/escritorio.test.js`, acrescente `podeAbrir` ao import de `regras.js` e este teste no fim do `describe("regras do escritório", …)`:

```js
  it("a equipe só abre Relatórios e Clientes; o admin abre tudo", () => {
    for (const nome of ["relatorios", "relatorio", "clientes", "cliente", "equipamento", "entrar"]) {
      expect(podeAbrir(nome, false)).toBe(true);
    }
    for (const nome of ["tecnicos", "tipos", "tipo", "tablets", "usuarios"]) {
      expect(podeAbrir(nome, false)).toBe(false);
      expect(podeAbrir(nome, undefined)).toBe(false);
      expect(podeAbrir(nome, true)).toBe(true);
    }
  });
```

- [ ] **Passo 2: Rodar e ver falhar**

Run: `npx vitest run test/sistema/escritorio.test.js`
Esperado: FALHA (`podeAbrir` não existe).

- [ ] **Passo 3: Implementar `podeAbrir` e `SemPermissao`**

No fim de `sistema/js/escritorio/regras.js`:

```js
/** Seções do escritório que só o admin abre (as telas de detalhe contam junto). */
const SO_ADMIN = new Set(["tecnicos", "tipos", "tipo", "tablets", "usuarios"]);

/** A tela desta rota pode ser aberta por esta sessão? (o servidor barra de qualquer jeito: isto é só o menu) */
export const podeAbrir = (nomeDaRota, admin) => admin === true || !SO_ADMIN.has(nomeDaRota);
```

No fim de `sistema/js/escritorio/ui.js`:

```js
/** Seção só de admin aberta por alguém da equipe (endereço digitado ou favorito). */
export function SemPermissao() {
  return html`<${Pagina} titulo="Sem permissão">
    <p>Esta seção é só para os administradores do sistema.</p>
    <p><a class="botao" href="#/relatorios">Ir para Relatórios</a></p>
  <//>`;
}
```

- [ ] **Passo 4: Rodar e ver passar**

Run: `npx vitest run test/sistema/escritorio.test.js`
Esperado: PASSA.

- [ ] **Passo 5: Menu e telas conforme o papel**

Em `sistema/js/escritorio/app.js`:

1. No comentário do topo, troque `menu lateral com a contagem de relatórios enviados ainda não vistos, e a tela de cada rota.` por `menu lateral com a contagem de relatórios enviados ainda não vistos, e a tela de cada rota. O menu mostra só as seções do papel da sessão (a equipe vê Relatórios e Clientes); seção de admin aberta pelo endereço mostra "Sem permissão".`
2. Troque o import de `./rotas.js` por estes três imports:

```js
import { lerRotaEscritorio } from "./rotas.js";
import { podeAbrir } from "./regras.js";
import { SemPermissao } from "./ui.js";
```

3. Troque a assinatura e o começo de `tela`:

```js
function tela(rota, admin) {
  if (!podeAbrir(rota.nome, admin)) return html`<${SemPermissao} />`;
  switch (rota.nome) {
```

4. No `return` de `AppEscritorio`, troque `${MENU.map(` por `${MENU.filter(([chave]) => podeAbrir(chave, sessao.admin)).map(` e `<main class="e-conteudo">${tela(rota)}</main>` por `<main class="e-conteudo">${tela(rota, sessao.admin)}</main>`.

- [ ] **Passo 6: Coluna Papel na tela Usuários**

Em `sistema/js/escritorio/cadastros.js`:

1. Acima de `const CAMPOS_USUARIO`, acrescente:

```js
const ROTULO_PAPEL = { admin: "Admin", equipe: "Equipe" };
```

2. Logo depois da abertura `<${Pagina} titulo="Usuários do escritório" …>` de `TelaUsuarios`, acrescente a dica:

```js
    <p class="dica">Admin vê e muda tudo, inclusive o site. Equipe vê só Relatórios e Clientes. Usuário novo entra como equipe.</p>
```

3. Troque o cabeçalho da tabela por `<thead><tr><th>Nome</th><th>E-mail</th><th>Papel</th><th>Situação</th><th></th></tr></thead>`.
4. Na linha de cada usuário, depois de `<td>${u.email}</td>`, acrescente `<td>${ROTULO_PAPEL[u.papel] ?? u.papel}</td>`.
5. Antes do botão "Desativar/Ativar", acrescente:

```js
            <button class="botao botao-pequeno" onClick=${() => executar(() => api.patch(`/api/usuarios/${u.id}`, { papel: u.papel === "admin" ? "equipe" : "admin" }), u.papel === "admin" ? `${u.nome} agora é da equipe.` : `${u.nome} agora é admin.`, recarregar)}>${u.papel === "admin" ? "Tornar equipe" : "Tornar admin"}</button>
```

(O botão aparece também na linha do próprio usuário. O servidor recusa com a mensagem "Você não pode tirar o próprio acesso de admin.", e `executar` mostra o aviso. É o mesmo padrão do "Desativar".)

- [ ] **Passo 7: Conferir no navegador**

```bash
npm run sistema:migrar-local
npm run sistema:semear-local
npm run sistema:dev
```

Abra `http://localhost:8788/sistema/#/entrar`:
- `equipe@atraseven.local` / `senha-local-123`: o menu mostra só Relatórios e Clientes; `#/usuarios` mostra "Sem permissão" com o link para Relatórios.
- `teste@atraseven.local` / `senha-local-123` (admin): o menu mostra tudo; em Usuários, a coluna Papel e "Tornar admin" / "Tornar equipe" funcionam; "Tornar equipe" na própria linha mostra o aviso de erro.

Encerre o servidor (Ctrl+C) ao terminar.

- [ ] **Passo 8: Rodar a suíte e comitar**

Run: `npm test`
Esperado: PASSA.

```bash
git add sistema/js/escritorio/regras.js sistema/js/escritorio/ui.js sistema/js/escritorio/app.js sistema/js/escritorio/cadastros.js test/sistema/escritorio.test.js
git commit -m "Mostra no escritório só as seções do papel e a coluna Papel em Usuários

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Tarefa 4: Modelo do conteúdo do site (regras puras)

**Arquivos:**
- Criar: `servidor/site-conteudo.js`
- Testar: `test/site-conteudo.test.js` (novo)

**Interfaces:**
- Produz (todas exportadas por `servidor/site-conteudo.js`):
  - `CONTATO_PADRAO`, `SERVICOS` (`["1", …, "6"]`), `MAX_APRESENTACAO` (10), `MAX_POR_SERVICO` (2)
  - `nomeDeFotoValido(nome) → boolean` e `arquivoDaUrl(url) → string | null`
  - `normalizarConteudo(entrada) → { contato, apresentacao, servicos, textos: {} }`
  - `errosDoContato(contato) → { email } | null`
  - `deConteudoAntigo(antigo, prefixoAntigo) → conteúdo normalizado`
  - `arquivosDoConteudo(conteudo) → Set<string>`
  - `paraSite(conteudo) → { contato, apresentacao, servicos }`
  - `resumirMudancas(anterior, atual) → string[]`
  - Foto: `{ url: "/fotos/<arquivo>", legenda: string, posicao: "N% N%" }`

- [ ] **Passo 1: Escrever os testes que falham**

`test/site-conteudo.test.js`:

```js
/**
 * Modelo do conteúdo do site (spec 6.1 e 6.2): normalização, conversão do
 * content.json do Render, fotos usadas e o resumo do que mudou.
 */
import { describe, it, expect } from "vitest";
import {
  CONTATO_PADRAO, normalizarConteudo, errosDoContato, deConteudoAntigo, arquivosDoConteudo,
  arquivoDaUrl, nomeDeFotoValido, paraSite, resumirMudancas,
} from "../servidor/site-conteudo.js";

const R2DEV = "https://pub-291853dd93d44e30af1ee553fb6378dd.r2.dev";
const VAZIO = { 1: [], 2: [], 3: [], 4: [], 5: [], 6: [] };
const foto = (nome, extra = {}) => ({ url: `/fotos/${nome}`, legenda: "", posicao: "50% 50%", ...extra });

describe("normalização do conteúdo", () => {
  it("vazio vira o contato padrão, sem fotos e sem textos", () => {
    expect(normalizarConteudo({})).toEqual({ contato: CONTATO_PADRAO, apresentacao: [], servicos: VAZIO, textos: {} });
    expect(normalizarConteudo(null)).toEqual(normalizarConteudo({}));
  });

  it("contato: aparado, WhatsApp só com dígitos, LinkedIn sem https e campo vazio volta ao padrão", () => {
    const { contato } = normalizarConteudo({
      contato: { whatsappRotulo: "  +55 (31) 4000-1234 ", whatsappNumero: "+55 (31) 4000-1234", email: "", linkedin: "https://linkedin.com/company/x" },
    });
    expect(contato).toEqual({ whatsappRotulo: "+55 (31) 4000-1234", whatsappNumero: "553140001234", email: CONTATO_PADRAO.email, linkedin: "linkedin.com/company/x" });
  });

  it("contato: limites de tamanho, e e-mail inválido volta ao padrão", () => {
    const { contato } = normalizarConteudo({
      contato: { whatsappRotulo: "x".repeat(50), whatsappNumero: "1".repeat(20), email: "sem-arroba", linkedin: "l".repeat(250) },
    });
    expect(contato.whatsappRotulo).toHaveLength(40);
    expect(contato.whatsappNumero).toHaveLength(15);
    expect(contato.email).toBe(CONTATO_PADRAO.email);
    expect(contato.linkedin).toHaveLength(200);
  });

  it("fotos: até 10 na apresentação e 2 por serviço; legenda até 140 e numa linha; posição só N% N%", () => {
    const c = normalizarConteudo({
      apresentacao: Array.from({ length: 12 }, (_, i) => foto(`${i}.jpg`)),
      servicos: { 3: [foto("a.jpg", { legenda: "x".repeat(200) }), foto("b.jpg", { posicao: "150% 20%" }), foto("c.jpg")] },
    });
    expect(c.apresentacao).toHaveLength(10);
    expect(c.servicos["3"]).toHaveLength(2);
    expect(c.servicos["3"][0].legenda).toHaveLength(140);
    expect(c.servicos["3"][1].posicao).toBe("50% 50%");
    const [unica] = normalizarConteudo({ apresentacao: [foto("d.jpg", { legenda: "linha 1\nlinha 2", posicao: "100% 0%" })] }).apresentacao;
    expect(unica).toEqual({ url: "/fotos/d.jpg", legenda: "linha 1 linha 2", posicao: "100% 0%" });
  });

  it("fotos: endereço fora de /fotos/<arquivo> é descartado", () => {
    const ruins = [`${R2DEV}/photos/a.jpg`, "/fotos/../content.json", "/fotos/a/b.jpg", "/fotos/", "/uploads/a.jpg", "javascript:alert(1)", 42];
    const c = normalizarConteudo({ apresentacao: [...ruins.map((url) => ({ url })), foto("ok.jpg")] });
    expect(c.apresentacao.map((f) => f.url)).toEqual(["/fotos/ok.jpg"]);
  });

  it("só os serviços 1 a 6 e nenhum campo desconhecido; textos ficam vazios até a Fase 3", () => {
    const c = normalizarConteudo({ servicos: { 7: [foto("x.jpg")], 1: [foto("y.jpg")] }, textos: { "sobre.titulo": "Oi" }, outro: 1 });
    expect(Object.keys(c)).toEqual(["contato", "apresentacao", "servicos", "textos"]);
    expect(Object.keys(c.servicos)).toEqual(["1", "2", "3", "4", "5", "6"]);
    expect(c.servicos["1"]).toHaveLength(1);
    expect(c.textos).toEqual({});
  });

  it("acusa e-mail digitado em formato errado (vazio pode: volta ao padrão)", () => {
    expect(errosDoContato({ email: "sem-arroba" })).toEqual({ email: "e-mail inválido" });
    expect(errosDoContato({ email: "" })).toBeNull();
    expect(errosDoContato({ email: "ok@atraseven.com.br" })).toBeNull();
    expect(errosDoContato(undefined)).toBeNull();
  });
});

describe("nomes de foto", () => {
  it("letras, números, ponto, sublinhado e hífen; sem barra nem ..", () => {
    expect(nomeDeFotoValido("1785623342365-ChatGPT_Image_1_de_ago._de_2026__11_37_42.png")).toBe(true);
    for (const ruim of ["", "../a.jpg", "a..b.jpg", "a/b.jpg", ".oculto", "a b.jpg", "x".repeat(201), undefined]) {
      expect(nomeDeFotoValido(ruim)).toBe(false);
    }
    expect(arquivoDaUrl("/fotos/a.jpg")).toBe("a.jpg");
    expect(arquivoDaUrl("/fotos/a/b.jpg")).toBeNull();
    expect(arquivoDaUrl(`${R2DEV}/photos/a.jpg`)).toBeNull();
  });
});

describe("content.json antigo (Render)", () => {
  it("troca as chaves em inglês e o r2.dev por /fotos/", () => {
    const antigo = {
      contact: { whatsappLabel: "+55 (31) 9999-0000", whatsappNumber: "553199990000", email: "contato@atraseven.com.br", linkedin: "linkedin.com/company/atra-seven" },
      presentation: [{ url: `${R2DEV}/photos/1785623299795-galpao.jpeg`, caption: "Galpão", position: "100% 50%" }],
      services: { 1: [{ url: `${R2DEV}/photos/1785596918889-redutor.jpeg`, caption: "", position: "50% 100%" }] },
    };
    expect(deConteudoAntigo(antigo, R2DEV)).toEqual({
      contato: { whatsappRotulo: "+55 (31) 9999-0000", whatsappNumero: "553199990000", email: "contato@atraseven.com.br", linkedin: "linkedin.com/company/atra-seven" },
      apresentacao: [{ url: "/fotos/1785623299795-galpao.jpeg", legenda: "Galpão", posicao: "100% 50%" }],
      servicos: { ...VAZIO, 1: [{ url: "/fotos/1785596918889-redutor.jpeg", legenda: "", posicao: "50% 100%" }] },
      textos: {},
    });
  });

  it("foto de outro endereço fica de fora; arquivo vazio ou estranho vira o padrão", () => {
    const antigo = { presentation: [{ url: "https://outro.exemplo/photos/a.jpg" }, { url: `${R2DEV}/photos/b.jpg` }, null] };
    expect(deConteudoAntigo(antigo, R2DEV).apresentacao.map((f) => f.url)).toEqual(["/fotos/b.jpg"]);
    expect(deConteudoAntigo(antigo, `${R2DEV}/`).apresentacao).toHaveLength(1);
    expect(deConteudoAntigo(antigo, undefined).apresentacao).toEqual([]);
    expect(deConteudoAntigo(null, R2DEV)).toEqual(normalizarConteudo({}));
    expect(deConteudoAntigo({ contact: "x", presentation: "y", services: [] }, R2DEV)).toEqual(normalizarConteudo({}));
  });
});

describe("fotos usadas, o que vai para o site e o resumo", () => {
  it("lista os arquivos de todas as fotos do conteúdo", () => {
    const c = normalizarConteudo({ apresentacao: [foto("a.jpg")], servicos: { 2: [foto("b.jpg"), foto("a.jpg")] } });
    expect([...arquivosDoConteudo(c)].sort()).toEqual(["a.jpg", "b.jpg"]);
    expect(arquivosDoConteudo({}).size).toBe(0);
  });

  it("o site recebe tudo menos os textos", () => {
    const c = normalizarConteudo({});
    expect(paraSite(c)).toEqual({ contato: c.contato, apresentacao: [], servicos: VAZIO });
  });

  it("diz o que mudou de uma versão para a seguinte", () => {
    const v1 = normalizarConteudo({ apresentacao: [foto("a.jpg")] });
    const v2 = normalizarConteudo({ contato: { email: "novo@atraseven.com.br" }, servicos: { 3: [foto("b.jpg")] } });
    expect(resumirMudancas(v1, v2)).toEqual(["Contato", "Apresentação", "Serviço 3"]);
    expect(resumirMudancas(v1, v1)).toEqual([]);
    expect(resumirMudancas(null, v1)).toEqual([]);
  });
});
```

- [ ] **Passo 2: Rodar e ver falhar**

Run: `npx vitest run test/site-conteudo.test.js`
Esperado: FALHA (`servidor/site-conteudo.js` não existe).

- [ ] **Passo 3: Implementar**

`servidor/site-conteudo.js`:

```js
/**
 * site-conteudo.js | O conteúdo do site institucional (contato e fotos;
 * textos na Fase 3): normalização, conversão do content.json que o Render
 * gravava, fotos usadas e o resumo do que mudou entre duas versões. Só
 * regras, sem banco e sem bucket: testável sozinho.
 */

export const CONTATO_PADRAO = Object.freeze({
  whatsappRotulo: "+55 (31) 3033-0708",
  whatsappNumero: "553130330708",
  email: "vendas@atraseven.com.br",
  linkedin: "linkedin.com/company/atra-seven",
});
export const SERVICOS = ["1", "2", "3", "4", "5", "6"];
export const MAX_APRESENTACAO = 10;
export const MAX_POR_SERVICO = 2;
const MAX_LEGENDA = 140;
const EMAIL = /^[^@\s<>"]+@[^@\s<>"]+\.[^@\s<>"]+$/;

/** Nome de arquivo de foto do site: letras, números, ".", "_" e "-", sem "/" nem "..". */
export const nomeDeFotoValido = (nome) =>
  typeof nome === "string" && /^[A-Za-z0-9][A-Za-z0-9._-]{0,199}$/.test(nome) && !nome.includes("..");

/** "/fotos/<arquivo>" → "<arquivo>"; qualquer outro endereço → null. */
export function arquivoDaUrl(url) {
  if (typeof url !== "string" || !url.startsWith("/fotos/")) return null;
  const nome = url.slice("/fotos/".length);
  return nomeDeFotoValido(nome) ? nome : null;
}

/** Texto numa linha só (sem caracteres de controle), aparado e cortado. */
const linha = (valor, max) => String(valor ?? "").replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, max);

/** "N% N%" com N de 0 a 100: o object-position da foto (nada de CSS arbitrário). */
const posicaoValida = (p) =>
  typeof p === "string" && /^\d{1,3}% \d{1,3}%$/.test(p) && p.split(" ").every((v) => parseInt(v, 10) <= 100);

function fotos(lista, max) {
  return (Array.isArray(lista) ? lista : [])
    .filter((f) => f && typeof f === "object" && arquivoDaUrl(f.url))
    .slice(0, max)
    .map((f) => ({ url: f.url, legenda: linha(f.legenda, MAX_LEGENDA), posicao: posicaoValida(f.posicao) ? f.posicao : "50% 50%" }));
}

function contato(entrada) {
  const c = entrada && typeof entrada === "object" ? entrada : {};
  const email = linha(c.email, 120);
  return {
    whatsappRotulo: linha(c.whatsappRotulo, 40) || CONTATO_PADRAO.whatsappRotulo,
    whatsappNumero: String(c.whatsappNumero ?? "").replace(/\D/g, "").slice(0, 15) || CONTATO_PADRAO.whatsappNumero,
    email: EMAIL.test(email) ? email : CONTATO_PADRAO.email,
    linkedin: linha(c.linkedin, 250).replace(/^https?:\/\//i, "").slice(0, 200) || CONTATO_PADRAO.linkedin,
  };
}

/** O conteúdo como o servidor guarda: só campos conhecidos, com limites. */
export function normalizarConteudo(entrada) {
  const c = entrada && typeof entrada === "object" ? entrada : {};
  const servicos = c.servicos && typeof c.servicos === "object" && !Array.isArray(c.servicos) ? c.servicos : {};
  return {
    contato: contato(c.contato),
    apresentacao: fotos(c.apresentacao, MAX_APRESENTACAO),
    servicos: Object.fromEntries(SERVICOS.map((id) => [id, fotos(servicos[id], MAX_POR_SERVICO)])),
    textos: {}, // Fase 3
  };
}

/** Erro de digitação que a normalização esconderia: e-mail em formato errado. */
export function errosDoContato(entrada) {
  const email = linha(entrada?.email, 120);
  return email && !EMAIL.test(email) ? { email: "e-mail inválido" } : null;
}

/**
 * content.json do Render → modelo novo. As fotos antigas ficam onde estão
 * (photos/ no mesmo bucket): só o endereço muda, do r2.dev para /fotos/.
 * prefixoAntigo: a variável SITE_R2DEV_ANTIGO ("https://pub-….r2.dev").
 */
export function deConteudoAntigo(antigo, prefixoAntigo) {
  const a = antigo && typeof antigo === "object" ? antigo : {};
  const base = prefixoAntigo ? `${String(prefixoAntigo).replace(/\/+$/, "")}/photos/` : null;
  const foto = (f) => ({
    url: base && typeof f?.url === "string" && f.url.startsWith(base) ? `/fotos/${f.url.slice(base.length)}` : null,
    legenda: f?.caption,
    posicao: f?.position,
  });
  const lista = (v) => (Array.isArray(v) ? v.map(foto) : []);
  const servicos = a.services && typeof a.services === "object" ? a.services : {};
  return normalizarConteudo({
    contato: {
      whatsappRotulo: a.contact?.whatsappLabel,
      whatsappNumero: a.contact?.whatsappNumber,
      email: a.contact?.email,
      linkedin: a.contact?.linkedin,
    },
    apresentacao: lista(a.presentation),
    servicos: Object.fromEntries(SERVICOS.map((id) => [id, lista(servicos[id])])),
  });
}

/** Nomes de arquivo de todas as fotos de um conteúdo (apresentação e serviços). */
export function arquivosDoConteudo(c) {
  const todas = [...(c?.apresentacao ?? []), ...SERVICOS.flatMap((id) => c?.servicos?.[id] ?? [])];
  return new Set(todas.map((f) => arquivoDaUrl(f?.url)).filter(Boolean));
}

/** O que o site público recebe (os textos, na Fase 3, são aplicados no servidor). */
export const paraSite = (c) => ({ contato: c.contato, apresentacao: c.apresentacao, servicos: c.servicos });

const igual = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/** O que mudou de uma versão para a seguinte: ["Contato", "Apresentação", "Serviço 3"]. */
export function resumirMudancas(anterior, atual) {
  if (!anterior) return [];
  const mudou = [];
  if (!igual(anterior.contato, atual.contato)) mudou.push("Contato");
  if (!igual(anterior.apresentacao, atual.apresentacao)) mudou.push("Apresentação");
  for (const id of SERVICOS) if (!igual(anterior.servicos?.[id], atual.servicos?.[id])) mudou.push(`Serviço ${id}`);
  return mudou;
}
```

- [ ] **Passo 4: Rodar e ver passar**

Run: `npx vitest run test/site-conteudo.test.js`
Esperado: PASSA.

- [ ] **Passo 5: Comitar**

```bash
git add servidor/site-conteudo.js test/site-conteudo.test.js
git commit -m "Cria as regras do conteúdo do site (normalização, importação e resumo)

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Tarefa 5: Versões do site e API (`/api/site/…`)

**Arquivos:**
- Modificar: `wrangler.toml`, `servidor/http.js`, `servidor/rotas/index.js`
- Criar: `servidor/site-versoes.js`, `servidor/rotas/site.js`
- Testar: `test/site.test.js` (novo), `test/fundacao.test.js`, `test/permissoes.test.js`
- Modificar: `docs/sistema-api.md`

**Interfaces:**
- Consome: `normalizarConteudo`, `deConteudoAntigo`, `resumirMudancas`, `paraSite`, `errosDoContato` (Tarefa 4); `ctx.sessao.refId` e o papel `"admin"` (Tarefa 1).
- Produz:
  - binding `env.SITE` (R2) e `env.SITE_R2DEV_ANTIGO` (texto);
  - `etagConfere(request, etag) → boolean` em `servidor/http.js`;
  - em `servidor/site-versoes.js`: `VERSOES_GUARDADAS` (30), `versaoAtual(env)`, `versaoPorId(env, id)`, `gravarVersao(env, { base, conteudo, origem, usuarioId })`, `listarVersoes(env)`. Versão: `{ id, conteudo, origem, salvo_em, salvo_por_nome }`;
  - as rotas `GET /api/site/conteudo` (público), `GET/PUT /api/site/admin`, `GET /api/site/versoes` e `POST /api/site/versoes/:id/restaurar` (admin);
  - o código de erro `409 site_alterado`.

- [ ] **Passo 1: Declarar o bucket do site e a variável**

Em `wrangler.toml`, logo depois do bloco `[[r2_buckets]]` de `FOTOS` (antes de `[env.preview]`), acrescente:

```toml
# Fotos do site institucional: o bucket de hoje (atrasevenfotos, o mesmo que
# o Render usava). As fotos saem pelo próprio site em /fotos/<arquivo>
# (functions/fotos/[arquivo].js), sem depender do endereço r2.dev.
[[r2_buckets]]
binding = "SITE"
bucket_name = "atrasevenfotos"

[vars]
# Endereço r2.dev antigo das fotos. Só a importação do content.json usa,
# para trocar esses endereços por /fotos/<arquivo>. Não é segredo.
SITE_R2DEV_ANTIGO = "https://pub-291853dd93d44e30af1ee553fb6378dd.r2.dev"
```

E no fim do arquivo (dentro do preview):

```toml
# Bucket de fotos do site só para os previews (criado na implantação).
[[env.preview.r2_buckets]]
binding = "SITE"
bucket_name = "atraseven-site-preview"

[env.preview.vars]
SITE_R2DEV_ANTIGO = "https://pub-291853dd93d44e30af1ee553fb6378dd.r2.dev"
```

Em `test/fundacao.test.js`, acrescente no fim:

```js
it("o bucket do site e o endereço antigo das fotos estão disponíveis", async () => {
  await env.SITE.put("teste/a.txt", "oi");
  expect(await (await env.SITE.get("teste/a.txt")).text()).toBe("oi");
  expect(env.SITE_R2DEV_ANTIGO).toBe("https://pub-291853dd93d44e30af1ee553fb6378dd.r2.dev");
});
```

Run: `npx vitest run test/fundacao.test.js`
Esperado: PASSA (os testes usam um R2 local, nunca o bucket real).

- [ ] **Passo 2: Escrever os testes que falham (API do site)**

`test/site.test.js`:

```js
/**
 * Conteúdo do site (spec 6.2 e 6.4): importação do content.json, leitura
 * pública com ETag, edição pelo admin com base (409), histórico e
 * restauração, poda em 30 versões.
 */
import { env } from "cloudflare:test";
import { describe, it, expect, beforeEach } from "vitest";
import { chamar, entrarEscritorio } from "./ajuda.js";
import { versaoAtual } from "../servidor/site-versoes.js";

const R2DEV = "https://pub-291853dd93d44e30af1ee553fb6378dd.r2.dev";
const ANTIGO = {
  contact: { whatsappLabel: "+55 (31) 9999-0000", whatsappNumber: "553199990000", email: "contato@atraseven.com.br", linkedin: "https://linkedin.com/company/atra-seven" },
  presentation: [
    { url: `${R2DEV}/photos/1785623299795-galpao.jpeg`, caption: "Galpão", position: "100% 50%" },
    { url: "https://outro.exemplo/foto.jpg", caption: "", position: "50% 50%" },
  ],
  services: { 1: [{ url: `${R2DEV}/photos/1785596918889-redutor.jpeg`, caption: "", position: "50% 100%" }] },
};

let cookie;
beforeEach(async () => {
  cookie = (await entrarEscritorio()).cookie;
});

const guardarAntigo = (conteudo) => env.SITE.put("content.json", typeof conteudo === "string" ? conteudo : JSON.stringify(conteudo));
const contarVersoes = async () => (await env.DB.prepare("SELECT COUNT(*) AS n FROM site_versoes").first()).n;
const atual = async () => (await chamar("GET", "/api/site/admin", { cookie })).dados;
const publicar = (base, conteudo) => chamar("PUT", "/api/site/admin", { corpo: { base, conteudo }, cookie });

describe("importação do content.json antigo", () => {
  it("na primeira leitura importa contato e fotos, trocando o r2.dev por /fotos/", async () => {
    await guardarAntigo(ANTIGO);
    const r = await chamar("GET", "/api/site/conteudo");
    expect(r.status).toBe(200);
    expect(r.dados).toEqual({
      contato: { whatsappRotulo: "+55 (31) 9999-0000", whatsappNumero: "553199990000", email: "contato@atraseven.com.br", linkedin: "linkedin.com/company/atra-seven" },
      apresentacao: [{ url: "/fotos/1785623299795-galpao.jpeg", legenda: "Galpão", posicao: "100% 50%" }],
      servicos: { 1: [{ url: "/fotos/1785596918889-redutor.jpeg", legenda: "", posicao: "50% 100%" }], 2: [], 3: [], 4: [], 5: [], 6: [] },
    });
    expect(await atual()).toMatchObject({ id: 1, origem: "importacao", salvo_por_nome: null });
  });

  it("sem content.json, ou com um arquivo que não é JSON, nasce com o contato padrão e sem fotos", async () => {
    const padrao = { whatsappRotulo: "+55 (31) 3033-0708", whatsappNumero: "553130330708", email: "vendas@atraseven.com.br", linkedin: "linkedin.com/company/atra-seven" };
    expect((await chamar("GET", "/api/site/conteudo")).dados).toMatchObject({ contato: padrao, apresentacao: [] });
    await env.DB.prepare("DELETE FROM site_versoes").run();
    await guardarAntigo("{quebrado");
    expect((await chamar("GET", "/api/site/conteudo")).dados).toMatchObject({ contato: padrao, apresentacao: [] });
  });

  it("leituras simultâneas importam uma vez só", async () => {
    await guardarAntigo(ANTIGO);
    await Promise.all(Array.from({ length: 5 }, () => chamar("GET", "/api/site/conteudo")));
    expect(await contarVersoes()).toBe(1);
  });

  it("com fotos no content.json e sem o endereço antigo configurado, não grava nada", async () => {
    await guardarAntigo(ANTIGO);
    // O mesmo ambiente dos testes, só que sem SITE_R2DEV_ANTIGO.
    const semEndereco = Object.create(env, { SITE_R2DEV_ANTIGO: { value: "" } });
    await expect(versaoAtual(semEndereco)).rejects.toThrow(/SITE_R2DEV_ANTIGO/);
    expect(await contarVersoes()).toBe(0);
  });

  it("com o endereço antigo errado, ou com erro ao ler o arquivo, também não grava nada", async () => {
    await guardarAntigo(ANTIGO);
    const enderecoErrado = Object.create(env, { SITE_R2DEV_ANTIGO: { value: "https://pub-outro.r2.dev" } });
    await expect(versaoAtual(enderecoErrado)).rejects.toThrow(/SITE_R2DEV_ANTIGO/);
    const falhaAoLer = Object.create(env, {
      SITE: { value: { get: async () => ({ text: async () => { throw new Error("falha passageira do bucket"); } }) } },
    });
    await expect(versaoAtual(falhaAoLer)).rejects.toThrow("falha passageira do bucket");
    expect(await contarVersoes()).toBe(0);
  });

  it("depois de apagar todas as versões, a reimportação ganha id novo (o ETag não se repete)", async () => {
    const antes = (await chamar("GET", "/api/site/conteudo")).res.headers.get("ETag");
    await env.DB.prepare("DELETE FROM site_versoes").run();
    const depois = (await chamar("GET", "/api/site/conteudo")).res.headers.get("ETag");
    expect(depois).not.toBe(antes);
  });
});

describe("leitura pública", () => {
  it("não pede sessão, manda ETag da versão e responde 304 quando nada mudou", async () => {
    const primeira = await chamar("GET", "/api/site/conteudo");
    const etag = primeira.res.headers.get("ETag");
    expect(etag).toBe('"site-1"');
    expect(primeira.res.headers.get("Cache-Control")).toBe("no-cache");
    expect(primeira.dados).not.toHaveProperty("textos");
    expect((await chamar("GET", "/api/site/conteudo", { cabecalhos: { "If-None-Match": etag } })).status).toBe(304);
    // A Cloudflare pode enfraquecer o ETag (W/) ao comprimir a resposta.
    expect((await chamar("GET", "/api/site/conteudo", { cabecalhos: { "If-None-Match": `W/${etag}` } })).status).toBe(304);
    const v = await atual();
    await publicar(v.id, v.conteudo);
    const depois = await chamar("GET", "/api/site/conteudo", { cabecalhos: { "If-None-Match": etag } });
    expect(depois.status).toBe(200);
    expect(depois.res.headers.get("ETag")).toBe('"site-2"');
  });
});

describe("edição pelo admin", () => {
  it("publica uma versão nova com a base certa e devolve o conteúdo normalizado", async () => {
    const v = await atual();
    const conteudo = { ...v.conteudo, contato: { ...v.conteudo.contato, whatsappRotulo: "+55 (31) 3333-4444", whatsappNumero: "55 (31) 3333-4444" } };
    const r = await publicar(v.id, conteudo);
    expect(r.status).toBe(200);
    expect(r.dados).toMatchObject({ id: v.id + 1, origem: "edicao", salvo_por_nome: "Ana Escritório" });
    expect(r.dados.conteudo.contato.whatsappNumero).toBe("553133334444");
    expect((await chamar("GET", "/api/site/conteudo")).dados.contato.whatsappRotulo).toBe("+55 (31) 3333-4444");
  });

  it("base velha é 409 e nada é sobrescrito", async () => {
    const v = await atual();
    await publicar(v.id, v.conteudo);
    const r = await publicar(v.id, { ...v.conteudo, apresentacao: [] });
    expect(r.status).toBe(409);
    expect(r.dados).toEqual({
      erro: "O site foi alterado por outra pessoa enquanto você editava. Recarregue para ver a versão atual.",
      codigo: "site_alterado",
    });
    expect(await contarVersoes()).toBe(2);
  });

  it("dois admins publicando ao mesmo tempo: um passa, o outro recebe 409", async () => {
    const v = await atual();
    const respostas = await Promise.all([publicar(v.id, v.conteudo), publicar(v.id, v.conteudo)]);
    expect(respostas.map((r) => r.status).sort()).toEqual([200, 409]);
  });

  it("e-mail em formato errado é 400; sem base ou sem conteúdo também; URL fora de /fotos é descartada", async () => {
    const v = await atual();
    const comEmailRuim = await publicar(v.id, { ...v.conteudo, contato: { ...v.conteudo.contato, email: "sem-arroba" } });
    expect(comEmailRuim).toMatchObject({ status: 400, dados: { campos: { email: "e-mail inválido" } } });
    expect((await chamar("PUT", "/api/site/admin", { corpo: { conteudo: v.conteudo }, cookie })).dados.campos).toEqual({ base: "obrigatório" });
    expect((await chamar("PUT", "/api/site/admin", { corpo: { base: v.id }, cookie })).dados.campos).toEqual({ conteudo: "obrigatório" });
    const r = await publicar(v.id, { ...v.conteudo, apresentacao: [{ url: "https://malicioso.example/x.jpg" }, { url: "/fotos/ok.jpg" }] });
    expect(r.dados.conteudo.apresentacao.map((f) => f.url)).toEqual(["/fotos/ok.jpg"]);
  });

  it("guarda só as 30 versões mais recentes", async () => {
    let v = await atual();
    for (let i = 0; i < 31; i++) v = (await publicar(v.id, v.conteudo)).dados;
    expect(await contarVersoes()).toBe(30);
    const { menor } = await env.DB.prepare("SELECT MIN(id) AS menor FROM site_versoes").first();
    expect(menor).toBe(v.id - 29);
  });
});

describe("histórico", () => {
  it("lista quem salvou e o que mudou; restaurar grava uma cópia como versão nova", async () => {
    await guardarAntigo(ANTIGO);
    const v1 = await atual();
    const novoContato = { ...v1.conteudo.contato, email: "vendas2@atraseven.com.br" };
    const v2 = (await publicar(v1.id, { ...v1.conteudo, contato: novoContato, apresentacao: [] })).dados;
    expect((await chamar("GET", "/api/site/versoes", { cookie })).dados).toEqual([
      { id: v2.id, origem: "edicao", salvo_em: v2.salvo_em, salvo_por_nome: "Ana Escritório", mudancas: ["Contato", "Apresentação"] },
      { id: v1.id, origem: "importacao", salvo_em: v1.salvo_em, salvo_por_nome: null, mudancas: [] },
    ]);
    const r = await chamar("POST", `/api/site/versoes/${v1.id}/restaurar`, { corpo: { base: v2.id }, cookie });
    expect(r.status).toBe(200);
    expect(r.dados).toMatchObject({ id: v2.id + 1, origem: "restauracao", conteudo: v1.conteudo });
    expect((await chamar("GET", "/api/site/versoes", { cookie })).dados).toHaveLength(3);
    expect((await chamar("GET", "/api/site/conteudo")).dados.contato.email).toBe("contato@atraseven.com.br");
  });

  it("restaurar com base velha é 409; versão inexistente é 404", async () => {
    const v1 = await atual();
    const v2 = (await publicar(v1.id, v1.conteudo)).dados;
    expect((await chamar("POST", `/api/site/versoes/${v1.id}/restaurar`, { corpo: { base: v1.id }, cookie })).status).toBe(409);
    const inexistente = await chamar("POST", "/api/site/versoes/999/restaurar", { corpo: { base: v2.id }, cookie });
    expect(inexistente).toMatchObject({ status: 404, dados: { erro: "Versão não encontrada." } });
  });
});
```

Em `test/permissoes.test.js`, acrescente ao fim da lista `ROTAS`:

```js
  ["GET", "/api/site/admin", A],
  ["PUT", "/api/site/admin", A],
  ["GET", "/api/site/versoes", A],
  ["POST", "/api/site/versoes/1/restaurar", A],
```

- [ ] **Passo 3: Rodar e ver falhar**

Run: `npx vitest run test/site.test.js test/permissoes.test.js`
Esperado: FALHA (as rotas `/api/site/…` dão 404).

- [ ] **Passo 4: `etagConfere` em `servidor/http.js`**

No fim de `servidor/http.js`:

```js
/** O If-None-Match da requisição traz esta etiqueta? (A Cloudflare pode enfraquecer o ETag com W/ ao comprimir.) */
export function etagConfere(request, etag) {
  const pedidas = (request.headers.get("If-None-Match") || "").split(",").map((e) => e.trim().replace(/^W\//, ""));
  return pedidas.includes(etag);
}
```

- [ ] **Passo 5: `servidor/site-versoes.js`**

```js
/**
 * site-versoes.js | Versões do conteúdo do site no D1 (tabela
 * site_versoes): ler a atual, importar o content.json antigo na primeira
 * leitura, gravar uma versão nova só se ninguém publicou antes (base),
 * podar as antigas e listar o histórico com o resumo de cada versão.
 */
import { ErroHttp, agoraIso } from "./http.js";
import { deConteudoAntigo, resumirMudancas, arquivosDoConteudo } from "./site-conteudo.js";

export const VERSOES_GUARDADAS = 30;
const SITE_ALTERADO = "O site foi alterado por outra pessoa enquanto você editava. Recarregue para ver a versão atual.";

const CONSULTA = `SELECT v.id, v.conteudo, v.origem, v.salvo_em, u.nome AS salvo_por_nome
  FROM site_versoes v LEFT JOIN usuarios_escritorio u ON u.id = v.salvo_por`;

const daLinha = (linha) => (linha ? { ...linha, conteudo: JSON.parse(linha.conteudo) } : null);

const lerAtual = async (env) => daLinha(await env.DB.prepare(`${CONSULTA} ORDER BY v.id DESC LIMIT 1`).first());

/** O content.json antigo traz alguma foto (apresentação ou serviços)? */
const temFotos = (antigo) =>
  [antigo?.presentation, ...Object.values(antigo?.services ?? {})].some((lista) => Array.isArray(lista) && lista.length > 0);

/**
 * Primeira leitura: traz o content.json que o Render gravava no bucket.
 * Erro ao LER o bucket sobe (500) sem gravar nada: a próxima leitura tenta
 * de novo. Gravar o padrão aqui faria o site perder as fotos, porque a
 * tabela deixaria de estar vazia. Pelo mesmo motivo, se o arquivo tem fotos
 * e nenhuma bate com o endereço antigo (SITE_R2DEV_ANTIGO faltando ou
 * errado), nada é gravado (erro). Arquivo que não existe ou não é JSON vira
 * o contato padrão, sem fotos.
 * INSERT … WHERE NOT EXISTS: leituras simultâneas gravam uma vez só.
 */
async function importar(env) {
  const objeto = await env.SITE.get("content.json");
  let antigo = null;
  if (objeto) {
    // Ler fica fora do try: erro do bucket sobe (500) sem gravar nada.
    const texto = await objeto.text();
    try {
      antigo = JSON.parse(texto);
    } catch {
      console.error("[site] content.json antigo não é JSON válido: importando o contato padrão, sem fotos.");
    }
  }
  const conteudo = deConteudoAntigo(antigo, env.SITE_R2DEV_ANTIGO);
  // Fotos no arquivo e nenhuma reconhecida: a importação perderia todas, e a
  // primeira publicação apagaria do bucket as fotos sem uso. Melhor parar.
  if (temFotos(antigo) && arquivosDoConteudo(conteudo).size === 0) {
    throw new Error("Nenhuma foto do content.json bate com SITE_R2DEV_ANTIGO: a importação perderia as fotos do site.");
  }
  await env.DB.prepare(
    "INSERT INTO site_versoes (conteudo, origem, salvo_por, salvo_em) SELECT ?, 'importacao', NULL, ? WHERE NOT EXISTS (SELECT 1 FROM site_versoes)"
  ).bind(JSON.stringify(conteudo), agoraIso()).run();
}

/** A versão no ar: { id, conteudo, origem, salvo_em, salvo_por_nome }. Importa na primeira vez. */
export async function versaoAtual(env) {
  const atual = await lerAtual(env);
  if (atual) return atual;
  await importar(env);
  return lerAtual(env);
}

export async function versaoPorId(env, id) {
  const versao = daLinha(await env.DB.prepare(`${CONSULTA} WHERE v.id = ?`).bind(id).first());
  if (!versao) throw new ErroHttp(404, "Versão não encontrada.");
  return versao;
}

/**
 * Grava uma versão nova (edição ou restauração) se a atual ainda for a
 * `base` que a tela carregou; senão, 409 e nada muda. A condição vai no
 * próprio INSERT: dois admins publicando ao mesmo tempo não se
 * sobrescrevem. No mesmo lote, apaga as versões além das 30 mais recentes.
 * conteudo: já normalizado (normalizarConteudo).
 */
export async function gravarVersao(env, { base, conteudo, origem, usuarioId }) {
  const [inserida] = await env.DB.batch([
    env.DB.prepare(
      `INSERT INTO site_versoes (conteudo, origem, salvo_por, salvo_em)
       SELECT ?, ?, ?, ? WHERE (SELECT MAX(id) FROM site_versoes) = ?
       RETURNING id`
    ).bind(JSON.stringify(conteudo), origem, usuarioId, agoraIso(), base),
    env.DB.prepare(`DELETE FROM site_versoes WHERE id NOT IN (SELECT id FROM site_versoes ORDER BY id DESC LIMIT ${VERSOES_GUARDADAS})`),
  ]);
  if (inserida.results.length === 0) throw new ErroHttp(409, SITE_ALTERADO, { codigo: "site_alterado" });
  // Pelo id gravado (e não "a mais nova"): outra publicação logo depois não troca a resposta.
  return versaoPorId(env, inserida.results[0].id);
}

/** Versões guardadas, da mais nova para a mais antiga, com o que cada uma mudou em relação à anterior. */
export async function listarVersoes(env) {
  const { results } = await env.DB.prepare(`${CONSULTA} ORDER BY v.id DESC`).all();
  const versoes = results.map(daLinha);
  return versoes.map((v, i) => ({
    id: v.id,
    origem: v.origem,
    salvo_em: v.salvo_em,
    salvo_por_nome: v.salvo_por_nome,
    mudancas: resumirMudancas(versoes[i + 1]?.conteudo ?? null, v.conteudo),
  }));
}
```

- [ ] **Passo 6: `servidor/rotas/site.js` e o registro**

```js
/**
 * rotas/site.js | Conteúdo do site institucional: leitura pública (o site
 * busca ao abrir a página) e edição pelo admin, com histórico e restauração.
 */
import { json, lerJson, ErroHttp, etagConfere } from "../http.js";
import { idDaRota, erroCampo } from "../validar.js";
import { normalizarConteudo, paraSite, errosDoContato } from "../site-conteudo.js";
import { versaoAtual, versaoPorId, gravarVersao, listarVersoes } from "../site-versoes.js";

/** A versão que a tela carregou (id): é o que permite recusar quem publica por cima de outra pessoa. */
function baseDe(dados) {
  if (!Number.isInteger(dados.base) || dados.base < 1) throw erroCampo("base", "obrigatório");
  return dados.base;
}

export function registrar(add) {
  add("GET", "/api/site/conteudo", "publico", async ({ request, env }) => {
    const atual = await versaoAtual(env);
    // O site revalida a cada visita (no-cache); sem mudança, 304 sem corpo.
    const cabecalhos = { ETag: `"site-${atual.id}"`, "Cache-Control": "no-cache" };
    if (etagConfere(request, cabecalhos.ETag)) return new Response(null, { status: 304, headers: cabecalhos });
    return json(paraSite(atual.conteudo), 200, cabecalhos);
  });

  add("GET", "/api/site/admin", ["admin"], async ({ env }) => json(await versaoAtual(env)));

  add("PUT", "/api/site/admin", ["admin"], async ({ request, env, sessao }) => {
    const dados = await lerJson(request);
    const base = baseDe(dados);
    const { conteudo } = dados;
    if (!conteudo || typeof conteudo !== "object" || Array.isArray(conteudo)) throw erroCampo("conteudo", "obrigatório");
    const erros = errosDoContato(conteudo.contato);
    if (erros) throw new ErroHttp(400, "Dados inválidos.", { campos: erros });
    const nova = await gravarVersao(env, { base, conteudo: normalizarConteudo(conteudo), origem: "edicao", usuarioId: sessao.refId });
    return json(nova);
  });

  add("GET", "/api/site/versoes", ["admin"], async ({ env }) => json(await listarVersoes(env)));

  add("POST", "/api/site/versoes/:id/restaurar", ["admin"], async ({ request, env, params, sessao }) => {
    const id = idDaRota(params.id);
    const base = baseDe(await lerJson(request));
    const escolhida = await versaoPorId(env, id);
    const nova = await gravarVersao(env, { base, conteudo: normalizarConteudo(escolhida.conteudo), origem: "restauracao", usuarioId: sessao.refId });
    return json(nova);
  });
}
```

Em `servidor/rotas/index.js`, acrescente `import { registrar as site } from "./site.js";` depois do import de `ciclo` e `site` ao fim da lista `registradores`.

- [ ] **Passo 7: Rodar e ver passar**

Run: `npx vitest run test/site.test.js test/permissoes.test.js`
Esperado: PASSA.

- [ ] **Passo 8: Contrato**

Em `docs/sistema-api.md`:

1. Na tabela de códigos de erro, depois da linha de `ultimo_admin`, acrescente:

```markdown
| 409 | `site_alterado` | Outra pessoa publicou o site depois que a tela carregou: recarregar |
```

2. Depois da seção "### Ciclo" (fim do arquivo), acrescente:

````markdown
### Site (conteúdo do site institucional)

O conteúdo do site (contato e fotos) fica guardado em versões: cada
publicação grava uma versão nova, e ficam as 30 mais recentes. Na primeira
leitura, o `content.json` antigo (do Render) é importado sozinho.

| Rota | Papel | Corpo | Resposta |
|---|---|---|---|
| `GET /api/site/conteudo` | público | — | `{ contato, apresentacao, servicos }`, com `ETag` da versão e `Cache-Control: no-cache`; `304` se o `If-None-Match` bater |
| `GET /api/site/admin` | A | — | a versão no ar: `{ id, conteudo, origem, salvo_em, salvo_por_nome }` |
| `PUT /api/site/admin` | A | `{ base, conteudo }` (`base`: o `id` que a tela carregou) | a versão nova, no mesmo formato · `400` (`campos.email`, `campos.base` ou `campos.conteudo`) · `409 site_alterado` |
| `GET /api/site/versoes` | A | — | `[{ id, origem, salvo_em, salvo_por_nome, mudancas }]`, da mais nova; `mudancas`: `["Contato", "Apresentação", "Serviço 3"]` |
| `POST /api/site/versoes/:id/restaurar` | A | `{ base }` | a versão nova, cópia da escolhida (`origem: "restauracao"`) · `404` · `409 site_alterado` |

- **conteudo**: `{ contato: { whatsappRotulo, whatsappNumero, email, linkedin }, apresentacao: [foto], servicos: { "1": [foto], …, "6": [foto] }, textos: {} }`
- **foto**: `{ url: "/fotos/<arquivo>", legenda, posicao }`. `posicao` é o enquadramento (`"50% 50%"`, de `0%` a `100%` nos dois eixos).
- Normalização no servidor: até 10 fotos na apresentação e 2 por serviço; legenda de até 140 caracteres, numa linha; `url` fora de `/fotos/<arquivo>` é descartada; contato com campo vazio volta ao padrão, WhatsApp fica só com dígitos e LinkedIn sem `https://`. E-mail em formato errado: `400`.
- `origem`: `importacao` (do site antigo), `edicao` ou `restauracao`. `salvo_por_nome` é `null` na importação.
````

- [ ] **Passo 9: Rodar a suíte e comitar**

Run: `npm test`
Esperado: PASSA.

```bash
git add wrangler.toml servidor/http.js servidor/site-versoes.js servidor/rotas/site.js servidor/rotas/index.js test/site.test.js test/fundacao.test.js test/permissoes.test.js docs/sistema-api.md
git commit -m "Guarda o conteúdo do site em versões no D1, com importação do content.json e histórico

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---
### Tarefa 6: Fotos do site (envio, entrega em `/fotos/` e limpeza)

**Arquivos:**
- Criar: `servidor/imagem.js`, `servidor/site-fotos.js`, `functions/fotos/[arquivo].js`
- Modificar: `servidor/rotas/fotos.js` (passa a usar `servidor/imagem.js`), `servidor/rotas/site.js`, `docs/sistema-api.md`
- Testar: `test/site-fotos.test.js` (novo), `test/fotos.test.js`, `test/permissoes.test.js`

**Interfaces:**
- Consome: `env.SITE` (Tarefa 5); `nomeDeFotoValido`, `arquivosDoConteudo` (Tarefa 4); `etagConfere` (Tarefa 5); a tabela `site_versoes`.
- Produz, em `servidor/imagem.js`: `tipoPelosBytes(bytes) → "image/jpeg" | "image/png" | "image/webp" | "image/gif" | "image/avif" | null`, usada pelas fotos dos relatórios e pelas do site (cada uma decide quais tipos aceita).
- Produz, em `servidor/site-fotos.js`:
  - `nomeSaneado(nomeOriginal) → string`
  - `receberFoto(request, env) → Response` (`201 { url }`)
  - `entregarFoto(request, env, arquivo) → Response`
  - `limparFotosOrfas(env, agora = Date.now()) → string[]` (as chaves apagadas)
- Produz a rota `POST /api/site/fotos` (admin) e a Function `GET/HEAD /fotos/<arquivo>` (pública).

- [ ] **Passo 1: Escrever os testes que falham**

`test/site-fotos.test.js`:

```js
/**
 * Fotos do site (spec 6.3): envio pelo admin com o tipo conferido pelos
 * bytes, entrega pública em /fotos/<arquivo> e limpeza das fotos que
 * nenhuma versão guardada usa.
 */
import { env } from "cloudflare:test";
import { describe, it, expect, beforeEach } from "vitest";
import { BASE, chamar, entrarEscritorio } from "./ajuda.js";
import { onRequest } from "../functions/fotos/[arquivo].js";
import { limparFotosOrfas, nomeSaneado } from "../servidor/site-fotos.js";
import { tipoPelosBytes } from "../servidor/imagem.js";

const ascii = (texto) => [...texto].map((c) => c.charCodeAt(0));
const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 16, 74, 70, 73, 70, 0, 1]);
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
const WEBP = new Uint8Array([...ascii("RIFF"), 0, 0, 0, 0, ...ascii("WEBPVP8 ")]);
const GIF = new Uint8Array([...ascii("GIF89a"), 1, 0, 1, 0]);
const AVIF = new Uint8Array([0, 0, 0, 0x1c, ...ascii("ftypavif"), 0, 0, 0, 0]);
const SVG = new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>');
const UM_DIA_E_POUCO = 25 * 60 * 60 * 1000;

let cookie;
beforeEach(async () => {
  cookie = (await entrarEscritorio()).cookie;
});

function enviar(bytes, { nome = "Galpão Novo.JPG", tipo = "image/jpeg" } = {}) {
  const form = new FormData();
  form.append("foto", new File([bytes], nome, { type: tipo }));
  return chamar("POST", "/api/site/fotos", { form, cookie });
}

const buscarFoto = (arquivo, cabecalhos = {}, metodo = "GET") =>
  onRequest({ request: new Request(`${BASE}/fotos/${arquivo}`, { method: metodo, headers: cabecalhos }), env, params: { arquivo } });

const guardar = (nome, bytes = JPEG, tipo = "image/jpeg") => env.SITE.put(`photos/${nome}`, bytes, { httpMetadata: { contentType: tipo } });
const nomesNoBucket = async () => (await env.SITE.list({ prefix: "photos/" })).objects.map((o) => o.key.slice("photos/".length)).sort();
const versaoAtual = async () => (await chamar("GET", "/api/site/admin", { cookie })).dados;
const publicar = (base, conteudo) => chamar("PUT", "/api/site/admin", { corpo: { base, conteudo }, cookie });

describe("envio", () => {
  it("grava com o tipo conferido pelos bytes (não o declarado) e devolve o endereço /fotos/", async () => {
    const r = await enviar(PNG, { tipo: "image/jpeg" });
    expect(r.status).toBe(201);
    expect(r.dados.url).toMatch(/^\/fotos\/\d{13}-[0-9a-f]{8}-galpao-novo\.png$/);
    const objeto = await env.SITE.get(`photos/${r.dados.url.slice("/fotos/".length)}`);
    expect(objeto.httpMetadata).toMatchObject({ contentType: "image/png", cacheControl: "public, max-age=31536000, immutable" });
  });

  it("aceita JPEG, WebP, GIF e AVIF; recusa SVG e texto", async () => {
    for (const [bytes, extensao] of [[JPEG, "jpg"], [WEBP, "webp"], [GIF, "gif"], [AVIF, "avif"]]) {
      const r = await enviar(bytes);
      expect(r.status).toBe(201);
      expect(r.dados.url.endsWith(`.${extensao}`)).toBe(true);
    }
    for (const bytes of [SVG, new TextEncoder().encode("oi")]) {
      const r = await enviar(bytes);
      expect(r.status).toBe(415);
      expect(r.dados.erro).toBe("Formato não aceito. Envie JPG, PNG, WebP, GIF ou AVIF (fotos HEIC do iPhone precisam ser convertidas).");
    }
  });

  it("recusa foto acima de 5 MB e envio sem arquivo, sem gravar nada", async () => {
    const grande = new Uint8Array(5 * 1024 * 1024 + 1);
    grande.set(JPEG);
    expect(await enviar(grande)).toMatchObject({ status: 413, dados: { erro: "A foto passa de 5 MB. Reduza o tamanho e envie de novo." } });
    const form = new FormData();
    form.append("outro", "x");
    expect((await chamar("POST", "/api/site/fotos", { form, cookie })).dados.campos).toEqual({ foto: "obrigatório" });
    expect(await nomesNoBucket()).toEqual([]);
  });

  it("nome legível, sem acento; tipo só pelos bytes", () => {
    expect(nomeSaneado("Galpão Novo (2).JPG")).toBe("galpao-novo-2");
    expect(nomeSaneado("....png")).toBe("foto");
    expect(nomeSaneado(undefined)).toBe("foto");
    expect(nomeSaneado(`${"x".repeat(80)}.jpg`)).toHaveLength(40);
    expect(tipoPelosBytes(SVG)).toBeNull();
    expect(tipoPelosBytes(new Uint8Array([0xff]))).toBeNull();
  });
});

describe("entrega em /fotos/", () => {
  it("serve a foto com o tipo gravado, cache de 1 ano, ETag e nosniff, sem noindex; 304 com o mesmo ETag", async () => {
    await guardar("1785623299795-galpao.jpeg");
    const res = await buscarFoto("1785623299795-galpao.jpeg");
    expect(res.status).toBe(200);
    expect(res.headers.get("Content-Type")).toBe("image/jpeg");
    expect(res.headers.get("Cache-Control")).toBe("public, max-age=31536000, immutable");
    expect(res.headers.get("X-Content-Type-Options")).toBe("nosniff");
    expect(res.headers.get("X-Robots-Tag")).toBeNull();
    expect(new Uint8Array(await res.arrayBuffer())).toEqual(JPEG);
    const etag = res.headers.get("ETag");
    expect(etag).toMatch(/^".+"$/);
    expect((await buscarFoto("1785623299795-galpao.jpeg", { "If-None-Match": etag })).status).toBe(304);
  });

  it("404 para foto inexistente, nome com .. ou barra, e objeto que não é imagem", async () => {
    await guardar("pagina.html", new TextEncoder().encode("<h1>oi</h1>"), "text/html");
    for (const arquivo of ["nao-existe.jpg", "../content.json", "..%2Fcontent.json", "a/b.jpg", "pagina.html"]) {
      expect((await buscarFoto(arquivo)).status, arquivo).toBe(404);
    }
  });

  it("HEAD responde sem corpo; outros métodos, 405", async () => {
    await guardar("a.jpg");
    const head = await buscarFoto("a.jpg", {}, "HEAD");
    expect(head.status).toBe(200);
    expect(await head.text()).toBe("");
    expect((await buscarFoto("a.jpg", {}, "POST")).status).toBe(405);
  });
});

describe("limpeza das fotos sem uso", () => {
  it("publicar apaga as fotos que nenhuma versão usa e que foram enviadas há mais de 24 h, e só elas", async () => {
    const antigaSemUso = "1000000000000-sem-uso.jpg"; // enviada em 2001
    const recenteSemUso = `${Date.now()}-0000aaaa-nova.jpg`; // enviada agora, ainda não publicada
    const antigaUsada = "1000000000001-usada.jpg";
    for (const nome of [antigaSemUso, recenteSemUso, antigaUsada]) await guardar(nome);
    const v = await versaoAtual();
    const conteudo = { ...v.conteudo, apresentacao: [{ url: `/fotos/${antigaUsada}`, legenda: "", posicao: "50% 50%" }] };
    expect((await publicar(v.id, conteudo)).status).toBe(200);
    expect(await nomesNoBucket()).toEqual([antigaUsada, recenteSemUso].sort());
  });

  it("foto que só uma versão antiga usa continua no bucket, e restaurar a traz de volta", async () => {
    const foto = "1000000000002-galpao.jpg";
    await guardar(foto);
    const v1 = await versaoAtual();
    const comFoto = (await publicar(v1.id, { ...v1.conteudo, apresentacao: [{ url: `/fotos/${foto}` }] })).dados;
    const semFoto = (await publicar(comFoto.id, { ...comFoto.conteudo, apresentacao: [] })).dados;
    expect(await nomesNoBucket()).toEqual([foto]);
    const r = await chamar("POST", `/api/site/versoes/${comFoto.id}/restaurar`, { corpo: { base: semFoto.id }, cookie });
    expect(r.dados.conteudo.apresentacao.map((f) => f.url)).toEqual([`/fotos/${foto}`]);
    expect((await buscarFoto(foto)).status).toBe(200);
  });

  it("sem nenhuma versão guardada, não apaga nada", async () => {
    await guardar("1000000000003-x.jpg");
    expect(await limparFotosOrfas(env)).toEqual([]);
    expect(await nomesNoBucket()).toEqual(["1000000000003-x.jpg"]);
  });

  it("nome sem a hora do envio vale pela data do bucket", async () => {
    await guardar("sem-hora.jpg");
    await versaoAtual(); // cria a versão (importação)
    expect(await limparFotosOrfas(env)).toEqual([]);
    expect(await limparFotosOrfas(env, Date.now() + UM_DIA_E_POUCO)).toEqual(["photos/sem-hora.jpg"]);
  });
});
```

Em `test/permissoes.test.js`, acrescente ao fim da lista `ROTAS`:

```js
  ["POST", "/api/site/fotos", A],
```

Em `test/fotos.test.js` (fotos dos relatórios, que passam a usar a mesma detecção), acrescente no fim do teste "recusa SVG e arquivo cujo conteúdo não bate com o tipo":

```js
    // GIF é imagem de verdade, mas os relatórios aceitam só JPEG, PNG e WebP.
    const gif = new TextEncoder().encode("GIF89a\u0001\u0000\u0001\u0000");
    expect((await enviar(gif, "image/gif")).status).toBe(415);
```

- [ ] **Passo 2: Rodar e ver falhar**

Run: `npx vitest run test/site-fotos.test.js test/fotos.test.js test/permissoes.test.js`
Esperado: FALHA (`servidor/site-fotos.js`, `servidor/imagem.js` e a Function não existem). O teste novo de `test/fotos.test.js` já passa: ele protege os relatórios na troca do passo 3.

- [ ] **Passo 3: `servidor/imagem.js` (detecção comum) e `servidor/site-fotos.js`**

`servidor/imagem.js`:

```js
/**
 * imagem.js | Tipo de uma imagem pelos primeiros bytes. O tipo declarado
 * pelo navegador não é confiável, e SVG fica de fora (executa script).
 * Cada uso decide quais tipos aceita: as fotos dos relatórios (JPEG, PNG
 * e WebP) e as do site (também GIF e AVIF).
 */
export function tipoPelosBytes(b) {
  const ascii = (ini, fim) => String.fromCharCode(...b.slice(ini, fim));
  if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  if (b.length >= 8 && b[0] === 0x89 && ascii(1, 4) === "PNG") return "image/png";
  if (b.length >= 12 && ascii(0, 4) === "RIFF" && ascii(8, 12) === "WEBP") return "image/webp";
  if (b.length >= 6 && (ascii(0, 6) === "GIF87a" || ascii(0, 6) === "GIF89a")) return "image/gif";
  if (b.length >= 12 && ascii(4, 8) === "ftyp" && ["avif", "avis"].includes(ascii(8, 12))) return "image/avif";
  return null;
}
```

Em `servidor/rotas/fotos.js` (fotos dos relatórios): apague a função local `tipoPelosBytes`, acrescente `import { tipoPelosBytes } from "../imagem.js";` aos imports e troque a linha `if (!mime || mime !== arquivo.type) throw new ErroHttp(415, FORMATO_NAO_ACEITO);` por:

```js
    // Os relatórios aceitam só JPEG, PNG e WebP, e o tipo declarado tem de bater com o conteúdo.
    if (!mime || !EXTENSAO[mime] || mime !== arquivo.type) throw new ErroHttp(415, FORMATO_NAO_ACEITO);
```

`servidor/site-fotos.js`:

```js
/**
 * site-fotos.js | Fotos do site institucional no bucket do site (binding
 * SITE, chaves em photos/): envio pelo admin, entrega pública em
 * /fotos/<arquivo> e limpeza das fotos que nenhuma versão guardada usa.
 * O tipo vem dos primeiros bytes (servidor/imagem.js; nada de SVG, que
 * executa script), e é o servidor que escolhe o nome e o Content-Type.
 */
import { ErroHttp, json, etagConfere } from "./http.js";
import { erroCampo } from "./validar.js";
import { tipoPelosBytes } from "./imagem.js";
import { arquivosDoConteudo, nomeDeFotoValido } from "./site-conteudo.js";

const MAX_BYTES = 5 * 1024 * 1024;
const UM_DIA_MS = 24 * 60 * 60 * 1000;
const UM_ANO = "public, max-age=31536000, immutable";
const FOTO_GRANDE = "A foto passa de 5 MB. Reduza o tamanho e envie de novo.";
const FORMATO_NAO_ACEITO = "Formato não aceito. Envie JPG, PNG, WebP, GIF ou AVIF (fotos HEIC do iPhone precisam ser convertidas).";
const EXTENSAO = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/gif": "gif", "image/avif": "avif" };

/** Parte legível do nome do arquivo: sem acento, minúsculas, só letras, números e hífen. */
export function nomeSaneado(nomeOriginal) {
  const semExtensao = String(nomeOriginal ?? "").replace(/\.[^.]*$/, "");
  const limpo = semExtensao
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40)
    .replace(/-+$/, "");
  return limpo || "foto";
}

/** POST /api/site/fotos: multipart com o campo "foto". Grava em photos/<data-hora>-<aleatório>-<nome>.<ext>. */
export async function receberFoto(request, env) {
  // Recusa antes de ler o corpo inteiro (o multipart inclui as bordas: folga de 64 KB).
  if (Number(request.headers.get("Content-Length")) > MAX_BYTES + 64 * 1024) throw new ErroHttp(413, FOTO_GRANDE);
  let form;
  try {
    form = await request.formData();
  } catch {
    throw new ErroHttp(400, "Envio de foto inválido.");
  }
  const arquivo = form.get("foto");
  if (!arquivo || typeof arquivo === "string") throw erroCampo("foto", "obrigatório");
  if (arquivo.size > MAX_BYTES) throw new ErroHttp(413, FOTO_GRANDE);
  const bytes = new Uint8Array(await arquivo.arrayBuffer());
  const tipo = tipoPelosBytes(bytes);
  if (!tipo) throw new ErroHttp(415, FORMATO_NAO_ACEITO);
  const nome = `${Date.now()}-${crypto.randomUUID().slice(0, 8)}-${nomeSaneado(arquivo.name)}.${EXTENSAO[tipo]}`;
  await env.SITE.put(`photos/${nome}`, bytes, { httpMetadata: { contentType: tipo, cacheControl: UM_ANO } });
  return json({ url: `/fotos/${nome}` }, 201);
}

const naoEncontrada = () =>
  new Response("Foto não encontrada.", {
    status: 404,
    headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" },
  });

/**
 * GET/HEAD /fotos/<arquivo>: público, fora da /api (sem o noindex e o
 * no-store da API), com cache de 1 ano (o nome nunca se repete). Só sai
 * imagem, mesmo que alguém grave outra coisa em photos/.
 */
export async function entregarFoto(request, env, arquivo) {
  if (request.method !== "GET" && request.method !== "HEAD") {
    return new Response("Método não permitido.", { status: 405, headers: { Allow: "GET, HEAD" } });
  }
  if (!nomeDeFotoValido(arquivo)) return naoEncontrada();
  const objeto = await env.SITE.get(`photos/${arquivo}`);
  const tipo = objeto?.httpMetadata?.contentType;
  if (!objeto || !EXTENSAO[tipo]) return naoEncontrada();
  const cabecalhos = { "Content-Type": tipo, "Cache-Control": UM_ANO, ETag: objeto.httpEtag, "X-Content-Type-Options": "nosniff" };
  if (etagConfere(request, objeto.httpEtag)) return new Response(null, { status: 304, headers: cabecalhos });
  return new Response(request.method === "HEAD" ? null : objeto.body, { headers: cabecalhos });
}

/** Hora do envio: o prefixo de 13 dígitos do nome (o servidor grava <data-hora>-…); sem ele, a data do bucket. */
function enviadaEm(objeto) {
  const prefixo = objeto.key.slice("photos/".length).match(/^(\d{13})-/);
  return prefixo ? Number(prefixo[1]) : objeto.uploaded.getTime();
}

/**
 * Apaga de photos/ as fotos que nenhuma versão guardada usa e que foram
 * enviadas há mais de 24 h. Assim, restaurar nunca aponta para foto
 * apagada (a versão antiga continua guardada), e uma foto enviada agora,
 * ainda não publicada, não some. Sem nenhuma versão, não apaga nada.
 * Devolve as chaves apagadas.
 */
export async function limparFotosOrfas(env, agora = Date.now()) {
  const { results } = await env.DB.prepare("SELECT conteudo FROM site_versoes").all();
  if (results.length === 0) return [];
  const usadas = new Set(results.flatMap((v) => [...arquivosDoConteudo(JSON.parse(v.conteudo))]));
  const apagar = [];
  let cursor;
  do {
    const pagina = await env.SITE.list({ prefix: "photos/", cursor });
    for (const objeto of pagina.objects) {
      const nome = objeto.key.slice("photos/".length);
      if (!usadas.has(nome) && agora - enviadaEm(objeto) > UM_DIA_MS) apagar.push(objeto.key);
    }
    cursor = pagina.truncated ? pagina.cursor : undefined;
  } while (cursor);
  // O delete do R2 aceita até 1000 chaves por chamada.
  for (let i = 0; i < apagar.length; i += 1000) await env.SITE.delete(apagar.slice(i, i + 1000));
  return apagar;
}
```

- [ ] **Passo 4: A Function de `/fotos/`**

`functions/fotos/[arquivo].js`:

```js
/**
 * Pages Function: fotos do site em /fotos/<arquivo>, lidas do bucket do
 * site (binding SITE). Fica fora de /api de propósito: imagem pública, com
 * cache longo e sem o noindex da API. As regras ficam em
 * servidor/site-fotos.js (testáveis).
 */
import { entregarFoto } from "../../servidor/site-fotos.js";

export const onRequest = ({ request, env, params }) => entregarFoto(request, env, params.arquivo);
```

- [ ] **Passo 5: Envio e limpeza nas rotas do site**

Em `servidor/rotas/site.js`:

1. Acrescente o import `import { receberFoto, limparFotosOrfas } from "../site-fotos.js";`.
2. Acima de `export function registrar`, acrescente:

```js
/** A limpeza não desfaz uma publicação que já deu certo: se falhar, só fica no log. */
async function limparSemFalhar(env) {
  try {
    await limparFotosOrfas(env);
  } catch (erro) {
    console.error("[site] limpeza das fotos falhou:", erro?.name, erro?.message);
  }
}
```

3. Nas rotas `PUT /api/site/admin` e `POST /api/site/versoes/:id/restaurar`, troque `return json(nova);` por:

```js
    await limparSemFalhar(env);
    return json(nova);
```

4. Acrescente a rota de envio (depois de `PUT /api/site/admin`):

```js
  add("POST", "/api/site/fotos", ["admin"], ({ request, env }) => receberFoto(request, env));
```

5. No comentário do topo, troque `com histórico e restauração.` por `com histórico e restauração, e o envio das fotos (servidor/site-fotos.js).`

- [ ] **Passo 6: Rodar e ver passar**

Run: `npx vitest run test/site-fotos.test.js test/fotos.test.js test/site.test.js test/permissoes.test.js`
Esperado: PASSA.

- [ ] **Passo 7: Contrato**

Em `docs/sistema-api.md`:

1. Na tabela de erros, troque as linhas de 413 e 415 por:

```markdown
| 413 | — | Foto acima de 5 MB |
| 415 | — | Foto que não é JPEG, PNG ou WebP (no site, também GIF e AVIF) |
```

2. Na tabela da seção "Site", depois da linha de `PUT /api/site/admin`, acrescente:

```markdown
| `POST /api/site/fotos` | A | multipart, campo `foto` (até 5 MB) | `201 { url: "/fotos/<arquivo>" }` · `400` · `413` · `415` |
```

3. No fim da seção "Site", acrescente:

```markdown
**Fotos do site** saem do próprio site, fora da `/api`: `GET /fotos/<arquivo>`
(público) responde com o tipo da imagem, `Cache-Control: public,
max-age=31536000, immutable`, `ETag` e `nosniff` (`304` com o mesmo `ETag`;
`404` se não existir). No envio, o tipo é conferido pelos primeiros bytes
(JPEG, PNG, WebP, GIF ou AVIF), e o nome é gerado pelo servidor. A foto só
aparece no site depois de publicada. Depois de cada publicação ou
restauração, o servidor apaga as fotos que nenhuma versão guardada usa e que
foram enviadas há mais de 24 h.
```

- [ ] **Passo 8: Rodar a suíte e comitar**

Run: `npm test`
Esperado: PASSA.

```bash
git add servidor/imagem.js servidor/site-fotos.js "functions/fotos/[arquivo].js" servidor/rotas/fotos.js servidor/rotas/site.js test/site-fotos.test.js test/fotos.test.js test/permissoes.test.js docs/sistema-api.md
git commit -m "Envia as fotos do site pelo sistema e serve em /fotos, limpando as que ficaram sem uso

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Tarefa 7: Tela Site no escritório

**Arquivos:**
- Modificar: `sistema/js/api.js`, `sistema/js/app.js`, `sistema/js/escritorio/rotas.js`, `sistema/js/escritorio/regras.js`, `sistema/js/escritorio/app.js`, `sistema/css/escritorio.css`
- Criar: `sistema/js/escritorio/site-regras.js`, `sistema/js/escritorio/site-foto.js`, `sistema/js/escritorio/site.js`
- Testar: `test/sistema/site.test.js` (novo), `test/sistema/escritorio.test.js`

**Interfaces:**
- Consome: as rotas `/api/site/…` (Tarefas 5 e 6); `moverNaOrdem` (`regras.js`); `dimensoesAlvo(largura, altura, ladoMax)` (`sistema/js/fotos.js`); `dataHora` (`formato.js`); `Pagina` (`ui.js`); `useCarga`, `Carregando`, `ErroCarga`, `textoErro` (`componentes.js`); `api`, `avisar` (`servicos.js`).
- Produz:
  - `api.put(caminho, corpo)`;
  - em `site-regras.js`: `SERVICOS` (`[[id, nome]]`), `MAX_APRESENTACAO`, `MAX_POR_SERVICO`, `POSICOES`, `temAlteracoes(publicado, editado)`, `textoNoAr(versao)`, `nomeDaMudanca(texto)`, `textoVersao(versao)` e `confirmacaoRestaurar(versao, comAlteracoes)`;
  - em `site-foto.js`: `LADO_MAXIMO_SITE` (2000), `precisaPreparar({ tipo, bytes, largura, altura })` e `prepararFotoDoSite(arquivo) → File`;
  - em `site.js`: `TelaSite`;
  - a rota `#/site` (`{ nome: "site" }`), só para o admin.

- [ ] **Passo 1: Escrever os testes que falham**

`test/sistema/site.test.js`:

```js
import { describe, it, expect } from "vitest";
import {
  SERVICOS, POSICOES, MAX_APRESENTACAO, MAX_POR_SERVICO, temAlteracoes, textoNoAr, textoVersao, nomeDaMudanca, confirmacaoRestaurar,
} from "../../sistema/js/escritorio/site-regras.js";
import { precisaPreparar, LADO_MAXIMO_SITE } from "../../sistema/js/escritorio/site-foto.js";

describe("regras da tela Site", () => {
  it("seis serviços, nove pontos de enquadramento e os limites do servidor", () => {
    expect(SERVICOS.map(([id]) => id)).toEqual(["1", "2", "3", "4", "5", "6"]);
    expect(POSICOES).toHaveLength(9);
    expect(POSICOES).toContain("50% 50%");
    expect([MAX_APRESENTACAO, MAX_POR_SERVICO]).toEqual([10, 2]);
  });

  it("alterações não publicadas", () => {
    const publicado = { contato: { email: "a@b.com" }, apresentacao: [] };
    expect(temAlteracoes(publicado, structuredClone(publicado))).toBe(false);
    expect(temAlteracoes(publicado, { ...publicado, apresentacao: [{ url: "/fotos/a.jpg" }] })).toBe(true);
  });

  it("texto da versão no ar e das linhas do histórico", () => {
    const v = { origem: "edicao", salvo_em: "2026-11-28T01:30:00.000Z", salvo_por_nome: "Ana", mudancas: ["Contato", "Serviço 4"] };
    expect(textoNoAr(v)).toBe("Publicado em 27/11/2026 22:30 por Ana");
    expect(textoNoAr({ ...v, origem: "restauracao", salvo_por_nome: "Bia" })).toBe("Restaurado em 27/11/2026 22:30 por Bia");
    expect(textoNoAr({ ...v, origem: "importacao", salvo_por_nome: null })).toBe("Importado do site antigo em 27/11/2026 22:30");
    expect(textoVersao(v)).toBe('Publicado por Ana: Contato, Serviço "Oficina Especializada"');
    expect(textoVersao({ ...v, origem: "importacao", salvo_por_nome: null, mudancas: [] })).toBe("Importado do site antigo");
    expect(nomeDaMudanca("Apresentação")).toBe("Apresentação");
    expect(nomeDaMudanca("Serviço 9")).toBe("Serviço 9");
  });

  it("pergunta antes de restaurar, avisando quando há alterações não publicadas", () => {
    const v = { salvo_em: "2026-11-28T01:30:00.000Z" };
    expect(confirmacaoRestaurar(v, false)).toBe("O site volta a ficar como estava em 27/11/2026 22:30. Continuar?");
    expect(confirmacaoRestaurar(v, true)).toBe(
      "O site volta a ficar como estava em 27/11/2026 22:30. As alterações que você ainda não publicou serão perdidas. Continuar?"
    );
  });
});

describe("preparar a foto antes do envio", () => {
  it("só reduz ou converte quando precisa; GIF vai como está", () => {
    expect(LADO_MAXIMO_SITE).toBe(2000);
    expect(precisaPreparar({ tipo: "image/gif", bytes: 9e6, largura: 5000, altura: 5000 })).toBe(false);
    expect(precisaPreparar({ tipo: "image/jpeg", bytes: 500e3, largura: 1600, altura: 1200 })).toBe(false);
    expect(precisaPreparar({ tipo: "image/jpeg", bytes: 500e3, largura: 4000, altura: 3000 })).toBe(true);
    expect(precisaPreparar({ tipo: "image/jpeg", bytes: 2 * 1024 * 1024, largura: 1600, altura: 1200 })).toBe(true);
    expect(precisaPreparar({ tipo: "image/png", bytes: 400 * 1024, largura: 800, altura: 600 })).toBe(true);
  });
});
```

Em `test/sistema/escritorio.test.js`:
- no teste "cada tela e o que não reconhece cai na lista", troque `["tecnicos", "tipos", "tablets", "usuarios"]` por `["tecnicos", "tipos", "tablets", "usuarios", "site"]`;
- no teste de `podeAbrir` (Tarefa 3), troque `["tecnicos", "tipos", "tipo", "tablets", "usuarios"]` por `["tecnicos", "tipos", "tipo", "tablets", "usuarios", "site"]`.

- [ ] **Passo 2: Rodar e ver falhar**

Run: `npx vitest run test/sistema/site.test.js test/sistema/escritorio.test.js`
Esperado: FALHA (módulos novos não existem; `#/site` cai na lista; `podeAbrir("site", false)` dá `true`).

- [ ] **Passo 3: Regras puras e preparo da foto**

`sistema/js/escritorio/site-regras.js`:

```js
/**
 * escritorio/site-regras.js | Regras da tela Site, sem DOM (testáveis):
 * nomes dos serviços, limites, pontos de enquadramento e os textos da
 * barra de publicação e do histórico.
 */
import { dataHora } from "../formato.js";

/** Os 6 serviços do site, na ordem dos cards (o id é o data-svc do index.html). */
export const SERVICOS = [
  ["1", "Manutenção de Redutores"],
  ["2", "Reparo de Acoplamentos"],
  ["3", "Serviço In Loco"],
  ["4", "Oficina Especializada"],
  ["5", "Diagnóstico Técnico"],
  ["6", "Atendimento Emergencial"],
];
const NOME_SERVICO = Object.fromEntries(SERVICOS);
/** Os mesmos limites do servidor (servidor/site-conteudo.js). */
export const MAX_APRESENTACAO = 10;
export const MAX_POR_SERVICO = 2;
/** Enquadramento: o ponto da foto que fica visível quando o site a corta (object-position). */
export const POSICOES = ["0% 0%", "50% 0%", "100% 0%", "0% 50%", "50% 50%", "100% 50%", "0% 100%", "50% 100%", "100% 100%"];

/** O que está na tela é diferente do que está publicado? */
export const temAlteracoes = (publicado, editado) => JSON.stringify(publicado) !== JSON.stringify(editado);

const ORIGEM = { importacao: "Importado do site antigo", edicao: "Publicado", restauracao: "Restaurado" };
const porQuem = (v) => (v.salvo_por_nome ? ` por ${v.salvo_por_nome}` : "");

/** "Publicado em 27/11/2026 22:30 por Ana": a versão no ar, na barra de publicação. */
export const textoNoAr = (v) => `${ORIGEM[v.origem] ?? v.origem} em ${dataHora(v.salvo_em)}${porQuem(v)}`;

/** "Serviço 4" (como a API resume) → 'Serviço "Oficina Especializada"'. */
export const nomeDaMudanca = (texto) =>
  texto.replace(/^Serviço (\d)$/, (inteiro, id) => (NOME_SERVICO[id] ? `Serviço "${NOME_SERVICO[id]}"` : inteiro));

/** Uma linha do histórico: 'Publicado por Ana: Contato, Serviço "Oficina Especializada"'. */
export function textoVersao(v) {
  const mudancas = v.mudancas?.length ? `: ${v.mudancas.map(nomeDaMudanca).join(", ")}` : "";
  return `${ORIGEM[v.origem] ?? v.origem}${porQuem(v)}${mudancas}`;
}

/** Pergunta antes de restaurar (spec 6.5). */
export function confirmacaoRestaurar(v, comAlteracoes) {
  const perda = comAlteracoes ? " As alterações que você ainda não publicou serão perdidas." : "";
  return `O site volta a ficar como estava em ${dataHora(v.salvo_em)}.${perda} Continuar?`;
}
```

`sistema/js/escritorio/site-foto.js`:

```js
/**
 * escritorio/site-foto.js | Prepara a foto do site antes do envio, como o
 * ADM antigo: até 2000 px no lado maior, JPEG 0,85 com fundo branco (o
 * JPEG não tem transparência). Só mexe quando precisa; GIF vai como está
 * (pode ser animado). Se o navegador não conseguir ler a imagem, vai o
 * original, e o servidor explica o motivo.
 */
import { dimensoesAlvo } from "../fotos.js";

export const LADO_MAXIMO_SITE = 2000;

/** Precisa reduzir ou converter? Foto grande, arquivo pesado ou PNG pesado. */
export function precisaPreparar({ tipo, bytes, largura, altura }) {
  if (tipo === "image/gif") return false;
  return Math.max(largura, altura) > LADO_MAXIMO_SITE || bytes > 1024 * 1024 || (tipo === "image/png" && bytes > 300 * 1024);
}

/** Só no navegador. Devolve um File pronto para o envio. */
export async function prepararFotoDoSite(arquivo) {
  if (arquivo.type === "image/gif") return arquivo;
  let imagem;
  try {
    imagem = await createImageBitmap(arquivo, { imageOrientation: "from-image" });
  } catch {
    return arquivo;
  }
  if (!precisaPreparar({ tipo: arquivo.type, bytes: arquivo.size, largura: imagem.width, altura: imagem.height })) {
    imagem.close();
    return arquivo;
  }
  const { largura, altura } = dimensoesAlvo(imagem.width, imagem.height, LADO_MAXIMO_SITE);
  const tela = document.createElement("canvas");
  tela.width = largura;
  tela.height = altura;
  const ctx = tela.getContext("2d");
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, largura, altura);
  ctx.drawImage(imagem, 0, 0, largura, altura);
  imagem.close();
  const blob = await new Promise((pronto) => tela.toBlob(pronto, "image/jpeg", 0.85));
  if (!blob) return arquivo;
  return new File([blob], `${(arquivo.name || "foto").replace(/\.[^.]+$/, "")}.jpg`, { type: "image/jpeg" });
}
```

- [ ] **Passo 4: Rota `#/site` e `api.put`**

- `sistema/js/escritorio/rotas.js`: troque `const SIMPLES = ["tecnicos", "tipos", "tablets", "usuarios"];` por `const SIMPLES = ["tecnicos", "tipos", "tablets", "usuarios", "site"];` e, no comentário do topo, a linha `#/tecnicos  #/tipos  #/tipos/2 (editor de checklist)  #/tablets  #/usuarios` por `#/tecnicos  #/tipos  #/tipos/2 (editor de checklist)  #/tablets  #/usuarios  #/site`.
- `sistema/js/escritorio/regras.js`: troque o `SO_ADMIN` por `const SO_ADMIN = new Set(["tecnicos", "tipos", "tipo", "tablets", "usuarios", "site"]);`.
- `sistema/js/app.js`: troque `ROTA_ESCRITORIO` por `const ROTA_ESCRITORIO = /^#\/(entrar|relatorios|clientes|equipamentos|tecnicos|tipos|tablets|usuarios|site)(\/|\?|$)/;` (sem sessão, `#/site` abre o login do escritório e volta para a tela Site depois; é o destino do `/adm.html` antigo).
- `sistema/js/api.js`: no objeto devolvido por `criarApi`, depois de `patch: so("PATCH"),`, acrescente `put: so("PUT"),`.

Run: `npx vitest run test/sistema/site.test.js test/sistema/escritorio.test.js`
Esperado: PASSA.

- [ ] **Passo 5: A tela**

`sistema/js/escritorio/site.js`:

```js
/**
 * escritorio/site.js | Tela Site (só admin): contato e fotos do site
 * institucional, publicados de uma vez pela barra "Publicar no site", e o
 * histórico com "Restaurar". A publicação leva a versão que a tela
 * carregou (base): se outra pessoa publicou antes, a API recusa (409) e
 * nada é sobrescrito. As fotos sobem na hora (já comprimidas), mas só
 * aparecem no site depois de publicar.
 */
import { html, useState, useEffect, useRef } from "../preact.js";
import { api, avisar } from "../servicos.js";
import { dataHora } from "../formato.js";
import { useCarga, Carregando, ErroCarga, textoErro } from "../componentes.js";
import { Pagina } from "./ui.js";
import { moverNaOrdem } from "./regras.js";
import { SERVICOS, MAX_APRESENTACAO, MAX_POR_SERVICO, POSICOES, temAlteracoes, textoNoAr, textoVersao, confirmacaoRestaurar } from "./site-regras.js";
import { prepararFotoDoSite } from "./site-foto.js";

const ABAS = [["contato", "Contato"], ["fotos", "Fotos"], ["historico", "Histórico"]];
const AVISO_SAIDA = "Há alterações que ainda não foram publicadas no site. Sair mesmo assim? Elas serão perdidas.";
const TIPOS_ACEITOS = "image/jpeg,image/png,image/webp,image/gif,image/avif";
const CAMPOS_CONTATO = [
  ["whatsappRotulo", "WhatsApp (como aparece no site)", { maxlength: 40 }],
  ["whatsappNumero", "WhatsApp (número com 55 e o DDD, só dígitos)", { maxlength: 20, inputmode: "numeric" }],
  ["email", "E-mail", { type: "email", maxlength: 120 }],
  ["linkedin", "LinkedIn (sem https://)", { maxlength: 200 }],
];

export function TelaSite() {
  const { dados, erro, recarregar } = useCarga(() => api.get("/api/site/admin"), []);
  const [aba, setAba] = useState("contato");
  const [editado, setEditado] = useState(null);
  const [publicando, setPublicando] = useState(false);
  const [conflito, setConflito] = useState(false);

  // Versão carregada (ao abrir, depois de publicar ou restaurar): a tela parte dela.
  useEffect(() => {
    if (!dados) return;
    setEditado(dados.conteudo);
    setConflito(false);
  }, [dados]);

  const alterado = Boolean(dados && editado && temAlteracoes(dados.conteudo, editado));

  // Com alterações não publicadas, pergunta antes de fechar ou recarregar a
  // aba e antes de ir para outra seção por um link do app.
  useEffect(() => {
    if (!alterado) return undefined;
    const aoFechar = (e) => {
      e.preventDefault();
      e.returnValue = "";
    };
    const aoClicar = (e) => {
      const link = e.target.closest?.('a[href^="#/"]');
      if (link && !link.getAttribute("href").startsWith("#/site") && !confirm(AVISO_SAIDA)) {
        e.preventDefault();
        e.stopPropagation();
      }
    };
    addEventListener("beforeunload", aoFechar);
    document.addEventListener("click", aoClicar, true);
    return () => {
      removeEventListener("beforeunload", aoFechar);
      document.removeEventListener("click", aoClicar, true);
    };
  }, [alterado]);

  /** Muda o rascunho a partir do valor mais recente (as fotos terminam de subir fora de ordem). */
  const mudar = (fazer) => setEditado((atual) => fazer(atual));

  async function publicar() {
    setPublicando(true);
    try {
      await api.put("/api/site/admin", { base: dados.id, conteudo: editado });
      avisar("Publicado. O site já mostra as mudanças.", "ok");
      await recarregar();
    } catch (e) {
      if (e.codigo === "site_alterado") setConflito(true);
      avisar(textoErro(e), "erro");
    } finally {
      setPublicando(false);
    }
  }

  async function restaurar(versao) {
    if (!confirm(confirmacaoRestaurar(versao, alterado))) return;
    try {
      await api.post(`/api/site/versoes/${versao.id}/restaurar`, { base: dados.id });
      avisar("Versão restaurada. O site já voltou a ficar como estava.", "ok");
      await recarregar();
    } catch (e) {
      if (e.codigo === "site_alterado") setConflito(true);
      avisar(textoErro(e), "erro");
    }
  }

  const verSite = html`<a class="botao" href="/" target="_blank" rel="noopener">Ver o site</a>`;
  if (!dados || !editado) {
    return html`<${Pagina} titulo="Site" acoes=${verSite}>
      ${erro ? html`<${ErroCarga} erro=${erro} tentarDeNovo=${recarregar} />` : html`<${Carregando} />`}
    <//>`;
  }

  return html`<${Pagina} titulo="Site" acoes=${verSite}>
    <p class="dica">O que você muda aqui só vai para o site depois de "Publicar no site". O Histórico volta o site para qualquer versão guardada.</p>
    ${conflito &&
    html`<div class="alerta e-bloco" role="alert">
      <p>O site foi alterado por outra pessoa enquanto você editava. Recarregue para ver a versão atual (as suas alterações não publicadas serão perdidas).</p>
      <button type="button" class="botao" onClick=${recarregar}>Recarregar</button>
    </div>`}
    <div class="e-abas" role="tablist" aria-label="Partes do site">
      ${ABAS.map(
        ([chave, rotulo]) => html`<button type="button" role="tab" key=${chave} aria-selected=${aba === chave}
          class=${`e-aba ${aba === chave ? "e-aba-atual" : ""}`} onClick=${() => setAba(chave)}>${rotulo}</button>`
      )}
    </div>
    ${aba === "contato" && html`<${AbaContato} contato=${editado.contato} aoMudar=${(contato) => mudar((c) => ({ ...c, contato }))} />`}
    ${aba === "fotos" && html`<${AbaFotos} conteudo=${editado} mudar=${mudar} />`}
    ${aba === "historico" && html`<${AbaHistorico} atual=${dados} aoRestaurar=${restaurar} />`}
    <div class=${`e-barra-publicar ${alterado ? "e-barra-alterado" : ""}`}>
      <span role="status">${alterado ? "Alterações não publicadas" : textoNoAr(dados)}</span>
      <button type="button" class="botao" disabled=${!alterado || publicando} onClick=${() => setEditado(dados.conteudo)}>Descartar</button>
      <button type="button" class="botao botao-principal" disabled=${!alterado || publicando} onClick=${publicar}>
        ${publicando ? "Publicando…" : "Publicar no site"}
      </button>
    </div>
  <//>`;
}

function AbaContato({ contato, aoMudar }) {
  return html`<div class="e-cartao e-form">
    ${CAMPOS_CONTATO.map(
      ([nome, rotulo, extra]) => html`<label class="campo" key=${nome}>
        <span class="campo-rotulo">${rotulo}</span>
        <input class="entrada" ...${extra} value=${contato[nome]} onInput=${(e) => aoMudar({ ...contato, [nome]: e.currentTarget.value })} />
      </label>`
    )}
    <p class="dica">Campo vazio volta ao valor padrão. O número do WhatsApp é usado no botão verde e no link de contato.</p>
  </div>`;
}

function AbaFotos({ conteudo, mudar }) {
  const blocos = [
    ["apresentacao", "Apresentação (seção A empresa)", conteudo.apresentacao, MAX_APRESENTACAO, (f) => mudar((c) => ({ ...c, apresentacao: f(c.apresentacao) }))],
    ...SERVICOS.map(([id, nome]) => [
      `servico-${id}`,
      `Serviço: ${nome}`,
      conteudo.servicos[id],
      MAX_POR_SERVICO,
      (f) => mudar((c) => ({ ...c, servicos: { ...c.servicos, [id]: f(c.servicos[id]) } })),
    ]),
  ];
  return blocos.map(([chave, titulo, fotos, max, aoMudar]) => html`<${BlocoFotos} key=${chave} titulo=${titulo} fotos=${fotos} max=${max} aoMudar=${aoMudar} />`);
}

/** Um bloco de fotos (apresentação ou um serviço). aoMudar(f) recebe uma função lista → lista nova. */
function BlocoFotos({ titulo, fotos, max, aoMudar }) {
  const [enviando, setEnviando] = useState(0);
  const entrada = useRef(null);
  const vagas = max - fotos.length - enviando;

  async function adicionar(arquivos) {
    const escolhidos = arquivos.slice(0, Math.max(0, vagas));
    if (arquivos.length > escolhidos.length) avisar(`Aqui cabem ${max} fotos. As que passaram do limite ficaram de fora.`, "erro");
    for (const arquivo of escolhidos) {
      setEnviando((n) => n + 1);
      try {
        const form = new FormData();
        form.append("foto", await prepararFotoDoSite(arquivo));
        const { url } = await api.post("/api/site/fotos", undefined, { form });
        aoMudar((lista) => (lista.length < max ? [...lista, { url, legenda: "", posicao: "50% 50%" }] : lista));
      } catch (e) {
        avisar(`${arquivo.name}: ${textoErro(e)}`, "erro");
      } finally {
        setEnviando((n) => n - 1);
      }
    }
  }

  return html`<section class="e-cartao e-site-bloco">
    <div class="e-site-bloco-topo">
      <h2 class="e-subtitulo">${titulo}</h2>
      <span class="dica">${fotos.length} de ${max}</span>
      <button type="button" class="botao botao-pequeno" disabled=${vagas <= 0} onClick=${() => entrada.current.click()}>+ Adicionar foto</button>
      <input ref=${entrada} type="file" accept=${TIPOS_ACEITOS} multiple hidden aria-label=${`Adicionar foto em ${titulo}`}
        onChange=${(e) => {
          const arquivos = [...e.currentTarget.files];
          e.currentTarget.value = "";
          adicionar(arquivos);
        }} />
    </div>
    ${enviando > 0 && html`<p class="dica" role="status">Enviando ${enviando === 1 ? "1 foto" : `${enviando} fotos`}…</p>`}
    ${fotos.length === 0 && enviando === 0 && html`<p class="vazio">Sem fotos. Sem foto, esta parte do site não aparece.</p>`}
    ${fotos.length > 0 &&
    html`<ul class="e-site-fotos">
      ${fotos.map((foto, i) => html`<${FotoDoSite} key=${`${i}-${foto.url}`} foto=${foto} i=${i} total=${fotos.length} aoMudar=${aoMudar} />`)}
    </ul>`}
  </section>`;
}

function FotoDoSite({ foto, i, total, aoMudar }) {
  const trocar = (campos) => aoMudar((lista) => lista.map((f, j) => (j === i ? { ...f, ...campos } : f)));
  const mover = (delta) => aoMudar((lista) => moverNaOrdem(lista, i, delta) ?? lista);
  return html`<li class="e-site-foto">
    <div class="e-site-miniatura">
      <img src=${foto.url} alt=${foto.legenda} style=${{ objectPosition: foto.posicao }} />
      <div class="e-site-pontos" role="group" aria-label="Enquadramento: o ponto que fica visível quando o site corta a foto">
        ${POSICOES.map(
          (p) => html`<button type="button" key=${p} class=${p === foto.posicao ? "e-site-ponto-atual" : ""} aria-pressed=${p === foto.posicao}
            title="Enquadrar aqui" aria-label=${`Enquadrar em ${p}`} onClick=${() => trocar({ posicao: p })}></button>`
        )}
      </div>
    </div>
    <input class="entrada" maxlength="140" placeholder="Legenda (opcional)" aria-label="Legenda" value=${foto.legenda}
      onInput=${(e) => trocar({ legenda: e.currentTarget.value })} />
    <div class="e-site-foto-acoes">
      <button type="button" class="botao botao-pequeno" disabled=${i === 0} onClick=${() => mover(-1)} title="Mover para a esquerda" aria-label="Mover para a esquerda">◀</button>
      <button type="button" class="botao botao-pequeno" disabled=${i === total - 1} onClick=${() => mover(1)} title="Mover para a direita" aria-label="Mover para a direita">▶</button>
      <button type="button" class="botao botao-pequeno perigo" onClick=${() => aoMudar((lista) => lista.filter((_, j) => j !== i))}>Remover</button>
    </div>
  </li>`;
}

function AbaHistorico({ atual, aoRestaurar }) {
  const { dados, erro, carregando, recarregar } = useCarga(() => api.get("/api/site/versoes"), [atual.id]);
  return html`<section class="e-cartao">
    ${erro && html`<${ErroCarga} erro=${erro} tentarDeNovo=${recarregar} />`}
    ${carregando && !dados && html`<${Carregando} />`}
    ${dados &&
    html`<table class="e-tabela">
        <thead><tr><th>Quando</th><th>O que mudou</th><th></th></tr></thead>
        <tbody>
          ${dados.map(
            (v) => html`<tr key=${v.id}>
              <td>${dataHora(v.salvo_em)}</td>
              <td>${textoVersao(v)}</td>
              <td class="e-acoes-linha">
                ${v.id === atual.id
                  ? html`<span class="e-status e-no-ar">No ar</span>`
                  : html`<button type="button" class="botao botao-pequeno" onClick=${() => aoRestaurar(v)}>Restaurar</button>`}
              </td>
            </tr>`
          )}
        </tbody>
      </table>
      <p class="dica">Ficam guardadas as 30 versões mais recentes. Restaurar publica de novo a versão escolhida, como uma versão nova.</p>`}
  </section>`;
}
```

- [ ] **Passo 6: Ligar a tela ao app do escritório**

Em `sistema/js/escritorio/app.js`:
- acrescente `import { TelaSite } from "./site.js";` junto dos outros imports de telas;
- acrescente `["site", "Site"],` ao fim de `MENU`;
- no `switch` de `tela`, antes de `default:`, acrescente:

```js
    case "site":
      return html`<${TelaSite} />`;
```

- [ ] **Passo 7: Estilo da tela**

Em `sistema/css/escritorio.css`, antes da linha `.so-impressao { display: none; }`, acrescente:

```css
/* ── Tela Site ────────────────────────────────────────────── */
.e-abas { display: flex; flex-wrap: wrap; gap: 4px; margin-bottom: 16px; border-bottom: 1px solid var(--borda); }
.e-aba {
  min-height: 44px; padding: 0 18px; border: 0; border-bottom: 3px solid transparent; background: none;
  color: var(--texto-2); font: 600 18px var(--font-cond); cursor: pointer;
}
.e-aba-atual { color: var(--primaria-escura); border-bottom-color: var(--primaria); }
.e-site-bloco-topo { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 16px; }
.e-site-bloco-topo .e-subtitulo { flex: 1; margin: 0; }
.e-site-fotos { list-style: none; margin: 12px 0 0; padding: 0; display: grid; grid-template-columns: repeat(auto-fill, minmax(220px, 1fr)); gap: 16px; }
.e-site-foto { display: flex; flex-direction: column; gap: 8px; }
.e-site-miniatura { position: relative; aspect-ratio: 4 / 3; overflow: hidden; border-radius: 8px; background: var(--superficie-2); }
.e-site-miniatura img { width: 100%; height: 100%; object-fit: cover; }
/* Grade 3×3 sobre a miniatura: o ponto escolhido é o que fica visível quando o site corta a foto. */
.e-site-pontos { position: absolute; inset: 0; display: grid; grid-template: repeat(3, 1fr) / repeat(3, 1fr); }
.e-site-pontos button { position: relative; padding: 0; border: 0; background: none; cursor: crosshair; }
.e-site-pontos button::after {
  content: ""; position: absolute; left: 50%; top: 50%; width: 14px; height: 14px; margin: -7px;
  border: 2px solid #fff; border-radius: 50%; background: rgba(0, 0, 0, 0.3); opacity: 0;
}
.e-site-miniatura:hover .e-site-pontos button::after, .e-site-pontos button:focus-visible::after { opacity: 1; }
.e-site-pontos .e-site-ponto-atual::after { opacity: 1; background: var(--primaria); }
.e-site-foto-acoes { display: flex; gap: 6px; }
.e-site-foto-acoes .perigo { margin-left: auto; }
.e-no-ar { background: var(--primaria-suave); color: var(--primaria-escura); }
/* Fica presa no rodapé da tela enquanto se rola a página. */
.e-barra-publicar {
  position: sticky; bottom: 0; z-index: 3; display: flex; flex-wrap: wrap; align-items: center; gap: 8px 12px;
  margin-top: 16px; padding: 12px 16px; border: 1px solid var(--borda); border-radius: var(--raio);
  background: var(--fundo); box-shadow: 0 -4px 16px rgba(0, 0, 0, 0.06);
}
.e-barra-publicar span { flex: 1; color: var(--texto-2); }
.e-barra-alterado span { color: var(--primaria-escura); font-weight: 700; }
```

- [ ] **Passo 8: Conferir no navegador**

```bash
npm run sistema:migrar-local
npm run sistema:semear-local
npm run sistema:dev
```

Em `http://localhost:8788/sistema/#/entrar`, entre com `teste@atraseven.local` / `senha-local-123` e abra **Site**:
- Contato: mude o rótulo do WhatsApp; a barra mostra "Alterações não publicadas"; clique em "Clientes" no menu: a pergunta de saída aparece (cancele).
- Fotos: adicione uma foto na Apresentação; mude o enquadramento, a legenda e a ordem; o contador mostra "1 de 10".
- Publique; a barra passa a "Publicado em … por Escritório Teste". Abra `http://localhost:8788/api/site/conteudo` e confira o JSON.
- Histórico: "No ar" na primeira linha; "Restaurar" na importação volta tudo.
- Console do navegador sem erro de CSP.

Encerre o servidor (Ctrl+C) ao terminar.

- [ ] **Passo 9: Rodar a suíte e comitar**

Run: `npm test`
Esperado: PASSA.

```bash
git add sistema/js/api.js sistema/js/app.js sistema/js/escritorio/rotas.js sistema/js/escritorio/regras.js sistema/js/escritorio/app.js sistema/js/escritorio/site-regras.js sistema/js/escritorio/site-foto.js sistema/js/escritorio/site.js sistema/css/escritorio.css test/sistema/site.test.js test/sistema/escritorio.test.js
git commit -m "Cria a tela Site no escritório: contato, fotos e histórico com Restaurar

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---
### Tarefa 8: Site lendo do sistema e fim do ADM antigo

**Arquivos:**
- Modificar: `js/content.js`, `_headers`, `_redirects`, `build.mjs`, `index.html`
- Remover: `adm.html`, `js/adm.js`, `adm-teste.html`, `js/adm-teste.js`

**Interfaces:**
- Consome: `GET /api/site/conteudo` → `{ contato: { whatsappRotulo, whatsappNumero, email, linkedin }, apresentacao: [foto], servicos: { "1".."6": [foto] } }`, com foto = `{ url, legenda, posicao }` (Tarefa 5); `GET /fotos/<arquivo>` (Tarefa 6); a rota `#/site` (Tarefa 7).
- Produz: o site sem nenhuma dependência do Render para conteúdo e fotos; `/adm.html` e `/adm` → `/sistema/#/site` (301).

- [ ] **Passo 1: `js/content.js` no modelo novo**

1. Troque o comentário do topo por:

```js
/**
 * content.js | Carrega o conteúdo editável (contato e fotos) do próprio
 * site: /api/site/conteudo, publicado pela tela Site do sistema.
 * Degrada com elegância: se a leitura falhar, mantém os padrões do HTML.
 */
```

2. Apague a linha `const API = window.ATRA_API || "https://atra-seven-api.onrender.com";`.
3. Em `init`, troque o bloco do `try` até a chamada de `buildServicePanels` por:

```js
    try {
      // no-cache: o navegador confere a cada visita e recebe 304 (sem corpo) se nada mudou.
      const r = await fetch("/api/site/conteudo", { cache: "no-cache" });
      if (r.ok) content = await r.json();
    } catch (_) { /* fora do ar — usa os padrões do HTML */ }

    if (content && content.contato) applyContact(content.contato);
    buildCarousel(content && content.apresentacao ? content.apresentacao : []);
    buildServicePanels(content && content.servicos ? content.servicos : {});
```

4. Em `applyContact`, troque `c.whatsappNumber` por `c.whatsappNumero` e as duas ocorrências de `c.whatsappLabel` por `c.whatsappRotulo`.
5. No arquivo todo, troque `p.caption` por `p.legenda` (4 ocorrências) e `p.position` por `p.posicao` (4 ocorrências).
6. Conferência: `grep -n "caption\|p\.position\|whatsappLabel\|whatsappNumber\|ATRA_API\|/api/content" js/content.js` não deve achar nada.

- [ ] **Passo 2: CSP, redirecionamento e build**

Em `_headers`:
- no comentário do `style-src`, troque `index.html, adm.html e` por `index.html e`;
- apague a linha de comentário `#   pub-*.r2.dev          → fotos enviadas pela área ADM (bucket R2)`;
- troque `#   atra-seven-api...     → API no Render (conteúdo, contato, login)` por `#   atra-seven-api...     → API no Render (só o formulário de contato, até a Fase 2)`;
- logo depois da lista de domínios liberados, acrescente `# As fotos do site saem do próprio endereço (/fotos/<arquivo>): img-src 'self'.`;
- na linha `Content-Security-Policy` de `/*`, apague ` https://pub-291853dd93d44e30af1ee553fb6378dd.r2.dev` (o `img-src` fica `img-src 'self' data:`).

No fim de `_redirects`, acrescente:

```
# Área administrativa antiga (adm.html, que usava a API do Render): a edição
# do site agora é a tela Site do sistema. Favoritos e links antigos caem lá.
/adm.html                  /sistema/#/site   301
/adm                       /sistema/#/site   301
```

Em `build.mjs`, apague `"adm.html",` e `"js/adm.js",` da lista `FILES`.

- [ ] **Passo 3: `index.html` e a remoção do ADM**

Em `index.html`:
- apague o comentário "Preconnect à API: …" (3 linhas) e a linha `<link rel="preconnect" href="https://atra-seven-api.onrender.com" crossorigin>`. As fotos não dependem mais do Render, e o formulário raramente é usado logo ao abrir a página;
- no rodapé, troque os dois links de acesso (o "Área administrativa" e o "Sistema de relatórios", com os comentários de cada um) por um link só:

```html
    <!-- Área restrita: o login do escritório, o mesmo para os relatórios e
         para editar o site (tela Site, só admin). Discreto e com rel=nofollow
         (o /sistema é noindex). Os tablets usam o app instalado. -->
    <a class="footer-adm" href="/sistema/#/entrar" rel="nofollow">Área restrita</a>
```

- no topo, o ícone de conta (`nav-account`) também passa a abrir o login do escritório: `href="/sistema/#/entrar"`, com `aria-label` e `title` "Área restrita", e o comentário dele atualizado. O comentário sobre o acesso em `js/main.js` acompanha (só o comentário).

```bash
git rm adm.html js/adm.js adm-teste.html js/adm-teste.js
```

`js/api-example.js`, `js/store.js`, `js/config.js` e `js/main.js` **não mudam** nesta fase (o formulário continua no Render).

- [ ] **Passo 4: Conferir**

```bash
node build.mjs
npm run sistema:dev
```

- `http://localhost:8788/`: o contato vem do sistema; sem foto publicada, o carrossel não aparece.
- Na tela Site (`/sistema/#/site`, admin), publique uma foto na Apresentação e um rótulo de WhatsApp diferente. Recarregue o site: a foto aparece no carrossel (`src` em `/fotos/…`) e o rótulo novo no contato.
- `curl -sI http://localhost:8788/adm.html` responde `301`, com `Location: /sistema/#/site`.
- O console do site não mostra erro de CSP.

Encerre o servidor. O `npm run sistema:dev` remonta `public/`: deixe essas mudanças fora do commit (a Tarefa 11 gera e comita `public/`).

- [ ] **Passo 5: Rodar a suíte e comitar**

Run: `npm test`
Esperado: PASSA.

```bash
git add js/content.js _headers _redirects build.mjs index.html
git commit -m "Faz o site ler o conteúdo e as fotos do sistema e aposenta o ADM antigo

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

(As remoções feitas com `git rm` já estão no índice e entram neste commit.)

---

### Tarefa 9: Logo da empresa e prévia ao compartilhar

**Arquivos:**
- Modificar: `sistema/icones/logo-marca.svg` (só o comentário), `build.mjs`, `index.html`, `privacidade.html`, `css/style.css`
- Reescrever: `scripts/gerar-icones.mjs`
- Gerados pelo script (comitar): `favicon.svg`, `img/logo-marca.svg`, `img/logo.png`, `img/compartilhar.png`, `sistema/icones/icone-192.png`, `sistema/icones/icone-512.png`
- Modificar: `sistema/js/escritorio/entrar.js`, `sistema/js/escritorio/app.js`, `sistema/js/escritorio/relatorio.js`, `sistema/js/telas/ativar.js`

**Interfaces:**
- Consome: `sistema/icones/logo-marca.svg` (viewBox `0 0 1189 1095`, dois `<path>`), o `@playwright/test` já instalado e o Edge do PC.
- Produz: as imagens acima; `npm run sistema:icones` passa a gerar todas.

- [ ] **Passo 1: Comentário da fonte da logo**

Em `sistema/icones/logo-marca.svg`, troque o comentário por:

```xml
  <!-- Símbolo da logo ATRA SEVEN (o A verde com a engrenagem cinza), vetorizado
       a partir da logo da empresa. É a fonte da marca em todo lugar: topo do
       site e do sistema, marca-d'água do escritório, e o favicon e os ícones
       gerados por scripts/gerar-icones.mjs. -->
```

- [ ] **Passo 2: Reescrever `scripts/gerar-icones.mjs`**

```js
/**
 * gerar-icones.mjs | Gera as imagens da marca a partir do símbolo da logo
 * (sistema/icones/logo-marca.svg: o A verde com a engrenagem cinza):
 *   favicon.svg                    símbolo branco sobre o quadrado verde (aba e Google)
 *   img/logo-marca.svg             cópia do símbolo para o topo do site
 *   sistema/icones/icone-192.png   ícone do app: fundo verde em toda a área
 *   sistema/icones/icone-512.png     ("maskable": o Android recorta no formato dele)
 *   img/logo.png                   512×512, símbolo colorido sobre branco (dados para o Google)
 *   img/compartilhar.png           1200×630, a prévia do link no WhatsApp e no LinkedIn
 * Os PNG são capturados no Edge já instalado (Playwright, channel "msedge"):
 * nenhum navegador é baixado. Com internet, a prévia usa as fontes do site
 * (Google Fonts); sem internet, cai nas fontes condensadas do sistema.
 *
 *   npm run sistema:icones     (só precisa rodar de novo se a logo mudar)
 */
import { readFile, writeFile, mkdir, copyFile } from "fs/promises";
import path from "path";
import { fileURLToPath } from "url";
import { chromium } from "@playwright/test";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const FONTE = path.join(ROOT, "sistema", "icones", "logo-marca.svg");
const VERDE = "#168a63";

const svg = await readFile(FONTE, "utf8");
const caixa = svg.match(/viewBox="0 0 ([\d.]+) ([\d.]+)"/);
if (!caixa) throw new Error('logo-marca.svg precisa de viewBox="0 0 <largura> <altura>".');
const LARGURA = Number(caixa[1]);
const ALTURA = Number(caixa[2]);
const CAMINHOS = [...svg.matchAll(/<path\b[^>]*\sd="([^"]+)"/g)].map((m) => m[1]);
if (CAMINHOS.length === 0) throw new Error("logo-marca.svg sem <path>.");
const SVG_EMBUTIDO = `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`;
const arred = (n) => Number(n.toFixed(4));

/** O símbolo em branco, centralizado num quadrado de `lado`, com a largura = `fracao` do lado. */
function simboloBranco(lado, fracao) {
  const escala = (lado * fracao) / LARGURA;
  const dx = (lado - LARGURA * escala) / 2;
  const dy = (lado - ALTURA * escala) / 2;
  const caminhos = CAMINHOS.map((d) => `<path d="${d}"/>`).join("");
  return `<g transform="translate(${arred(dx)} ${arred(dy)}) scale(${arred(escala)})" fill="#ffffff" fill-rule="evenodd">${caminhos}</g>`;
}

const favicon = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40" role="img" aria-label="ATRA SEVEN">
  <!-- Ícone da aba e do resultado do Google: o símbolo da logo (o A com a
       engrenagem) em branco sobre o verde ATRA SEVEN. Gerado por
       scripts/gerar-icones.mjs a partir de sistema/icones/logo-marca.svg. -->
  <rect width="40" height="40" rx="9" fill="${VERDE}"/>
  ${simboloBranco(40, 0.8)}
</svg>
`;

const paginaIcone = (lado) => `<!doctype html><html><body style="margin:0">
<svg xmlns="http://www.w3.org/2000/svg" width="${lado}" height="${lado}" viewBox="0 0 ${lado} ${lado}" style="display:block">
  <rect width="${lado}" height="${lado}" fill="${VERDE}"/>${simboloBranco(lado, 0.64)}
</svg></body></html>`;

const paginaLogo = `<!doctype html><html><body style="margin:0;width:512px;height:512px;display:flex;align-items:center;justify-content:center;background:#fff">
<img src="${SVG_EMBUTIDO}" width="432" alt="">
</body></html>`;

const paginaPrevia = `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8">
<link href="https://fonts.googleapis.com/css2?family=Bebas+Neue&family=Barlow+Condensed:wght@600&display=block" rel="stylesheet">
<style>
  body { margin: 0; box-sizing: border-box; width: 1200px; height: 630px; display: flex; align-items: center; gap: 64px;
         padding: 0 96px; background: #fff; border-bottom: 20px solid ${VERDE}; }
  img { width: 330px; flex: none; }
  h1 { margin: 0; font: 156px/0.9 "Bebas Neue", "Arial Narrow", Impact, sans-serif; letter-spacing: 0.04em; color: #161a1c; }
  h1 span { color: ${VERDE}; }
  p { margin: 20px 0 0; font: 600 46px/1.15 "Barlow Condensed", "Arial Narrow", sans-serif; color: #5f6b66; }
</style></head><body>
<img src="${SVG_EMBUTIDO}" alt="">
<div><h1>ATRA <span>SEVEN</span></h1><p>Assistência técnica em redutores<br>e acoplamentos</p></div>
</body></html>`;

async function capturar(navegador, html, largura, altura, destino) {
  const pagina = await navegador.newPage({ viewport: { width: largura, height: altura }, deviceScaleFactor: 1 });
  // Sem internet a folha de fontes falha: a página segue com as fontes do sistema.
  await pagina.setContent(html, { waitUntil: "networkidle" }).catch(() => {});
  await pagina.evaluate(() => document.fonts.ready);
  await mkdir(path.dirname(destino), { recursive: true });
  await pagina.screenshot({ path: destino, clip: { x: 0, y: 0, width: largura, height: altura } });
  await pagina.close();
  console.log(`+ ${path.relative(ROOT, destino)}`);
}

await writeFile(path.join(ROOT, "favicon.svg"), favicon);
console.log("+ favicon.svg");
await mkdir(path.join(ROOT, "img"), { recursive: true });
await copyFile(FONTE, path.join(ROOT, "img", "logo-marca.svg"));
console.log(`+ ${path.join("img", "logo-marca.svg")}`);

const navegador = await chromium.launch({ channel: "msedge" });
try {
  for (const lado of [192, 512]) {
    await capturar(navegador, paginaIcone(lado), lado, lado, path.join(ROOT, "sistema", "icones", `icone-${lado}.png`));
  }
  await capturar(navegador, paginaLogo, 512, 512, path.join(ROOT, "img", "logo.png"));
  await capturar(navegador, paginaPrevia, 1200, 630, path.join(ROOT, "img", "compartilhar.png"));
} finally {
  await navegador.close();
}
```

- [ ] **Passo 3: Gerar e conferir as imagens**

Run: `npm run sistema:icones`
Esperado: as seis linhas `+ …` (favicon, `img/logo-marca.svg`, os dois ícones, `img/logo.png` e `img/compartilhar.png`).

Abra cada PNG gerado e confira: o símbolo inteiro, centralizado e sem cortes; nos ícones, o símbolo branco dentro da área segura; na prévia, "ATRA SEVEN" em Bebas Neue, com "SEVEN" em verde, e o texto em duas linhas sem cortar. Se a prévia saiu em outra fonte, rode de novo com internet. `img/compartilhar.png` deve ter menos de 300 KB (`ls -l img`), porque o WhatsApp descarta prévias muito pesadas.

- [ ] **Passo 4: Logo no site**

Em `build.mjs`, troque `const DIRS = ["sistema"];` (e o comentário acima dela) por:

```js
// Pastas copiadas inteiras. sistema/ é o app do tablet e do escritório
// (/sistema; o back-end fica em servidor/ e functions/). img/ é a marca do
// site (logo e prévia ao compartilhar), gerada por scripts/gerar-icones.mjs.
const DIRS = ["sistema", "img"];
```

Em `index.html`:

1. Troque `<link rel="apple-touch-icon" href="favicon.svg">` por `<link rel="apple-touch-icon" href="img/logo.png">` (o iPhone não usa SVG como ícone).
2. Troque `<meta name="twitter:card" content="summary">` por:

```html
<!-- Imagem da prévia (1200×630, gerada por scripts/gerar-icones.mjs): sem
     ela, o WhatsApp e o LinkedIn mostram o link sem imagem. -->
<meta property="og:image" content="https://www.atraseven.com.br/img/compartilhar.png">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="ATRA SEVEN · Assistência técnica em redutores e acoplamentos">
<meta name="twitter:card" content="summary_large_image">
```

3. No JSON-LD do `LocalBusiness`, troque as linhas de `logo` e `image` por:

```json
  "logo": "https://www.atraseven.com.br/img/logo.png",
  "image": "https://www.atraseven.com.br/img/compartilhar.png",
```

4. No `<nav>`, troque o bloco `<div class="nav-gear-wrap">…</div>` inteiro (do `<div class="nav-gear-wrap">` até o `</div>` que fecha depois do `</svg>`) por:

```html
    <img class="nav-logo-simbolo" src="img/logo-marca.svg" alt="" width="35" height="32">
```

Em `privacidade.html`, faça a mesma troca do bloco `<div class="nav-gear-wrap">…</div>` do `<nav>` pela mesma linha `<img class="nav-logo-simbolo" …>`.

Em `css/style.css`:
- troque as regras `.nav-gear-wrap { … }` e `.nav-gear-wrap svg { … }` por:

```css
/* Símbolo da logo (o A verde com a engrenagem cinza) ao lado do nome. */
.nav-logo-simbolo { display: block; width: 35px; height: 32px; }
```

- apague o comentário "Engrenagens ESTÁTICAS. …" (3 linhas) e as regras `.gear-spin` e `.gear-spin-rev`, que ficam sem uso.
- Conferência: `grep -rn "nav-gear-wrap\|gear-spin" index.html privacidade.html css js` não deve achar nada.

- [ ] **Passo 5: Logo no sistema**

Troque o `<img src="/favicon.svg" … />` da marca por:
- `sistema/js/escritorio/entrar.js` e `sistema/js/telas/ativar.js`: `<img src="./icones/logo-marca.svg" alt="" width="61" height="56" />`
- `sistema/js/escritorio/app.js` (menu): `<img src="./icones/logo-marca.svg" alt="" width="39" height="36" />`
- `sistema/js/escritorio/relatorio.js` (cabeçalho impresso): `<img src="./icones/logo-marca.svg" alt="" width="43" height="40" />`

(O endereço é relativo à página `/sistema/`. A aba do sistema continua usando o `/favicon.svg`, que agora traz o símbolo.)

- [ ] **Passo 6: Conferir no navegador**

```bash
npm run sistema:dev
```

- `http://localhost:8788/`: o símbolo no topo, ao lado de "ATRA SEVEN", e na aba; `http://localhost:8788/privacidade.html` igual.
- `/sistema/#/entrar`, o menu do escritório e a tela "Ativar tablet" (`/sistema/` sem sessão) com o símbolo; num relatório, "Imprimir" mostra o símbolo no cabeçalho da folha.
- `http://localhost:8788/img/compartilhar.png` abre a prévia.

Encerre o servidor. As mudanças em `public/` ficam fora do commit (a Tarefa 11 gera e comita `public/`).

- [ ] **Passo 7: Rodar a suíte e comitar**

Run: `npm test`
Esperado: PASSA.

```bash
git add sistema/icones/logo-marca.svg scripts/gerar-icones.mjs favicon.svg img sistema/icones/icone-192.png sistema/icones/icone-512.png build.mjs index.html privacidade.html css/style.css sistema/js/escritorio/entrar.js sistema/js/escritorio/app.js sistema/js/escritorio/relatorio.js sistema/js/telas/ativar.js
git commit -m "Troca a engrenagem pela logo da empresa no site e no sistema e cria a prévia ao compartilhar

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Tarefa 10: Manter conectado neste computador (pedido do usuário)

**Arquivos:**
- Criar: `migrations/0003_manter_conectado.sql`
- Modificar: `servidor/sessao.js`, `servidor/app.js`, `servidor/rotas/sessao.js`, `sistema/js/escritorio/entrar.js`, `sistema/js/escritorio/app.js` (só um comentário), `sistema/css/escritorio.css`, `docs/sistema-api.md`
- Testar: `test/sessao.test.js`, `test/fundacao.test.js`

**Interfaces:**
- Consome: o login do escritório e `carregarSessao` (Tarefa 1).
- Produz: a coluna `sessoes.lembrar` (0 ou 1, padrão 0); `duracaoMs(tipo, lembrar = false)` (no lugar de `DURACAO_MS`); `cookieSessao(token, tipo, lembrar = false)`; `criarSessao(env, tipo, refId, { lembrar = false } = {})`; `ctx.sessao.lembrar` (booleano); `POST /api/escritorio/login` aceita `manter: true`.

O usuário pediu para entrar uma vez só no computador do escritório. No login, uma caixa **"Manter conectado neste computador"**, desmarcada por padrão:
- marcada: a sessão vale 30 dias sem uso (renova a cada uso, como hoje), e o cookie também;
- sem marcar: 8 h sem uso, como hoje.

"Sair" encerra na hora, e trocar a senha ou desativar o usuário continua derrubando as sessões. O tablet não muda (365 dias).

- [ ] **Passo 1: Escrever os testes que falham**

No fim de `test/fundacao.test.js`:

```js
it("sessão nasce sem 'manter conectado'", async () => {
  const { lembrar } = await env.DB.prepare(
    "INSERT INTO sessoes (tipo, ref_id, token_hash, expira_em, criado_em) VALUES ('escritorio', 1, 'h', 'x', 'x') RETURNING lembrar"
  ).first();
  expect(lembrar).toBe(0);
});
```

Em `test/sessao.test.js`, no fim do `describe("login do escritório", …)`:

```js
  it("com 'manter conectado', a sessão e o cookie valem 30 dias sem uso; sem, 8 horas", async () => {
    const u = await criarUsuario();
    const manter = await login({ email: u.email, senha: u.senha, manter: true });
    expect(manter.res.headers.get("Set-Cookie")).toMatch(/; Max-Age=2592000$/);
    const curto = await login({ email: u.email, senha: u.senha });
    expect(curto.res.headers.get("Set-Cookie")).toMatch(/; Max-Age=28800$/);
    const { results } = await env.DB.prepare("SELECT lembrar, expira_em FROM sessoes ORDER BY id").all();
    expect(results.map((s) => s.lembrar)).toEqual([1, 0]);
    const dias = (Date.parse(results[0].expira_em) - Date.now()) / 86400000;
    expect(dias).toBeGreaterThan(29.9);
    expect(dias).toBeLessThanOrEqual(30);
  });

  it("só um true de verdade liga o 'manter conectado'", async () => {
    const u = await criarUsuario();
    const r = await login({ email: u.email, senha: u.senha, manter: "sim" });
    expect(r.res.headers.get("Set-Cookie")).toMatch(/; Max-Age=28800$/);
  });
```

E no fim do `describe("sessão", …)`:

```js
  it("a sessão de 30 dias renova com os mesmos 30 dias a cada uso, e o cookie também", async () => {
    const u = await criarUsuario();
    const cookie = cookieDe((await login({ email: u.email, senha: u.senha, manter: true })).res);
    const amanha = new Date(Date.now() + 86400000).toISOString();
    await env.DB.prepare("UPDATE sessoes SET expira_em = ?").bind(amanha).run();
    const r = await chamar("GET", "/api/sessao", { cookie });
    expect(r.status).toBe(200);
    expect(r.res.headers.get("Set-Cookie")).toMatch(/; Max-Age=2592000$/);
    const { expira_em } = await env.DB.prepare("SELECT expira_em FROM sessoes").first();
    expect((Date.parse(expira_em) - Date.now()) / 86400000).toBeGreaterThan(29.9);
  });

  it("sair encerra também a sessão de 30 dias", async () => {
    const u = await criarUsuario();
    const cookie = cookieDe((await login({ email: u.email, senha: u.senha, manter: true })).res);
    expect((await chamar("POST", "/api/escritorio/logout", { cookie })).status).toBe(200);
    expect((await chamar("GET", "/api/sessao", { cookie })).status).toBe(401);
  });
```

- [ ] **Passo 2: Rodar e ver falhar**

Run: `npx vitest run test/sessao.test.js test/fundacao.test.js`
Esperado: FALHA (`no such column: lembrar`; o cookie sai com `Max-Age=28800` mesmo com `manter: true`).

- [ ] **Passo 3: Migração**

`migrations/0003_manter_conectado.sql`:

```sql
-- 0003_manter_conectado.sql | "Manter conectado neste computador" no login
-- do escritório: a sessão marcada vale 30 dias sem uso (as outras, 8 h).
ALTER TABLE sessoes ADD COLUMN lembrar INTEGER NOT NULL DEFAULT 0;
```

- [ ] **Passo 4: Validade da sessão**

Em `servidor/sessao.js`:

1. No comentário do topo, troque `Sessões do escritório (8 h) e dos tablets (365 dias), ambas deslizantes.` por `Sessões do escritório (8 h, ou 30 dias com "manter conectado") e dos tablets (365 dias), todas deslizantes.`
2. Troque `export const DURACAO_MS = { … };` (o objeto inteiro) e a função `cookieSessao` por:

```js
const HORA_MS = 60 * 60 * 1000;
const DIA_MS = 24 * HORA_MS;

/**
 * Validade de cada sessão, renovada a cada uso: escritório 8 h, ou 30 dias
 * quando a pessoa marca "Manter conectado neste computador"; tablet 365 dias.
 */
export function duracaoMs(tipo, lembrar = false) {
  if (tipo === "tablet") return 365 * DIA_MS;
  return lembrar ? 30 * DIA_MS : 8 * HORA_MS;
}

export function cookieSessao(token, tipo, lembrar = false) {
  const maxAge = Math.floor(duracaoMs(tipo, lembrar) / 1000);
  return `${NOME_COOKIE}=${token}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${maxAge}`;
}
```

3. Troque `criarSessao` por:

```js
export async function criarSessao(env, tipo, refId, { lembrar = false } = {}) {
  const token = gerarToken();
  await env.DB.prepare("INSERT INTO sessoes (tipo, ref_id, token_hash, expira_em, criado_em, lembrar) VALUES (?, ?, ?, ?, ?, ?)")
    .bind(tipo, refId, await sha256Hex(token), daquiA(duracaoMs(tipo, lembrar)), agoraIso(), lembrar ? 1 : 0)
    .run();
  return token;
}
```

4. Em `carregarSessao`:
   - troque a consulta `"SELECT id, tipo, ref_id FROM sessoes WHERE token_hash = ? AND expira_em > ?"` por `"SELECT id, tipo, ref_id, lembrar FROM sessoes WHERE token_hash = ? AND expira_em > ?"`;
   - na renovação, troque `daquiA(DURACAO_MS[sessao.tipo])` por `daquiA(duracaoMs(sessao.tipo, sessao.lembrar === 1))`;
   - no objeto devolvido, acrescente `lembrar: sessao.lembrar === 1` (depois de `papeis`).

Em `servidor/app.js`, troque `cabecalhos.append("Set-Cookie", cookieSessao(ctx.sessao.token, ctx.sessao.tipo));` por:

```js
  // Com "manter conectado", o cookie renovado também vale 30 dias.
  cabecalhos.append("Set-Cookie", cookieSessao(ctx.sessao.token, ctx.sessao.tipo, ctx.sessao.lembrar));
```

Em `servidor/rotas/sessao.js`, no login, troque as linhas de `const token = await criarSessao(env, "escritorio", usuario.id);` até o fim do `return json(…)` por:

```js
    // "Manter conectado neste computador": só um true de verdade liga.
    const lembrar = dados.manter === true;
    const token = await criarSessao(env, "escritorio", usuario.id, { lembrar });
    return json({ papel: "escritorio", nome: usuario.nome, admin: usuario.papel === "admin" }, 200, {
      "Set-Cookie": cookieSessao(token, "escritorio", lembrar),
    });
```

(`servidor/rotas/tablets.js` não muda: `criarSessao(env, "tablet", …)` e `cookieSessao(token, "tablet")` continuam valendo, com 365 dias.)

- [ ] **Passo 5: Rodar e ver passar**

Run: `npx vitest run test/sessao.test.js test/fundacao.test.js test/tablets.test.js`
Esperado: PASSA (o tablet continua com `Max-Age=31536000`).

- [ ] **Passo 6: A caixa no login**

Em `sistema/js/escritorio/entrar.js`:
1. Depois de `const [senha, setSenha] = useState("");`, acrescente `const [manter, setManter] = useState(false);`.
2. Troque `aoEntrar(await api.post("/api/escritorio/login", { email, senha }));` por `aoEntrar(await api.post("/api/escritorio/login", { email, senha, manter }));`.
3. Logo depois do `</label>` do campo Senha (antes da linha do `erro`), acrescente:

```js
      <label class="e-manter">
        <input type="checkbox" checked=${manter} onChange=${(e) => setManter(e.currentTarget.checked)} />
        <span>Manter conectado neste computador<br /><small class="dica">Fica 30 dias sem pedir a senha. Não marque em computador compartilhado.</small></span>
      </label>
```

4. No comentário do topo, troque `Login do escritório (e-mail e senha).` por `Login do escritório (e-mail e senha), com "Manter conectado neste computador" (30 dias).`

No fim de `sistema/css/escritorio.css` (antes do bloco `@media print`), acrescente:

```css
/* "Manter conectado neste computador", no login do escritório. */
.e-manter { display: flex; align-items: flex-start; gap: 12px; cursor: pointer; }
.e-manter input { flex: none; width: 22px; height: 22px; margin: 3px 0 0; accent-color: var(--primaria); }
.e-manter small { font-size: 15px; }
```

Em `sistema/js/escritorio/app.js`, troque o comentário `// aberto precisa deixar ela expirar (8 h sem uso).` por `// aberto precisa deixar ela expirar (8 h sem uso, ou 30 dias com "manter conectado").`

- [ ] **Passo 7: Contrato**

Em `docs/sistema-api.md`:
- nas Convenções, troque `Escritório: 8 h sem uso.` por `Escritório: 8 h sem uso, ou 30 dias com "Manter conectado neste computador" (`manter: true` no login).`;
- na tabela "Sessão", troque o corpo do login `` `{ email, senha }` `` por `` `{ email, senha, manter? }` (`manter: true`: 30 dias) ``.

- [ ] **Passo 8: Conferir no navegador (coordenação)**

Fica para quem coordena, na passada única antes da implantação: no login do escritório, a caixa aparece desmarcada; com ela marcada, o cookie `atra_sessao` sai com validade de 30 dias (ferramentas do navegador → Aplicativo → Cookies); sem marcar, 8 h.

- [ ] **Passo 9: Rodar a suíte e comitar**

Run: `npm test`
Esperado: PASSA.

```bash
git add migrations/0003_manter_conectado.sql servidor/sessao.js servidor/app.js servidor/rotas/sessao.js sistema/js/escritorio/entrar.js sistema/js/escritorio/app.js sistema/css/escritorio.css docs/sistema-api.md test/sessao.test.js test/fundacao.test.js
git commit -m "Cria a opção Manter conectado neste computador no login do escritório

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Tarefa 11: Teste E2E da tela Site, documentação e `public/`

**Arquivos:**
- Criar: `e2e/site.spec.mjs`
- Modificar: `README.md`
- Gerar e comitar: `public/`

**Interfaces:**
- Consome: a semente com `teste@atraseven.local` (admin) e `equipe@atraseven.local` (equipe), ambos com a senha `senha-local-123` (Tarefa 1); a tela Site (Tarefa 7); o site lendo do sistema (Tarefa 8).

- [ ] **Passo 1: Escrever o teste E2E**

`e2e/site.spec.mjs`:

```js
/**
 * e2e/site.spec.mjs | Tela Site (spec do site no sistema, seção 12): o
 * admin troca o WhatsApp e põe uma foto, e o site mostra; restaurar pelo
 * histórico volta o site ao anterior; a equipe não vê as seções de admin.
 * Roda depois de fluxo.spec.mjs, no mesmo servidor e banco de testes.
 */
import { test, expect } from "@playwright/test";

const PC = { viewport: { width: 1366, height: 800 } };
// PNG de 1×1 pixel: pequeno, vai sem compressão.
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");

async function entrar(p, email) {
  await p.goto("/sistema/#/entrar");
  await p.getByLabel("E-mail").fill(email);
  await p.getByLabel("Senha").fill("senha-local-123");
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
});
```

- [ ] **Passo 2: Rodar o E2E**

Run: `npm run e2e`
Esperado: PASSA (`fluxo.spec.mjs` e `site.spec.mjs`, 8 testes). O servidor de testes recria `public/` e o banco `.wrangler/e2e`.

- [ ] **Passo 3: README**

Em `README.md`:

1. Na seção "Backend (API) e armazenamento", troque o primeiro parágrafo ("A API (`js/api-example.js`, Express) roda no **Render** e cuida do formulário de contato e da área administrativa (`adm.html`): login, upload de fotos e edição do conteúdo.") por:

```markdown
A API (`js/api-example.js`, Express) roda no **Render** e hoje cuida só do
**formulário de contato** (sai do Render na Fase 2 do
`docs/superpowers/specs/2026-11-28-site-dentro-do-sistema-design.md`). A
edição do site (contato e fotos) é a tela **Site** do sistema
(`/sistema/#/site`); o antigo `adm.html` redireciona para lá.
```

2. Logo depois do parágrafo "O conteúdo e as imagens ficam no **Cloudflare R2** …", acrescente:

```markdown
> Desde a Fase 1 do site no sistema, o site lê o conteúdo de
> `/api/site/conteudo` (D1 do sistema, com histórico) e as fotos de `/fotos/`
> (bucket `atrasevenfotos`, binding `SITE`). O `content.json` do bucket só
> serviu para a importação inicial; o Render não lê mais as fotos para o site.
```

3. Na seção "Sistema de relatórios de manutenção", na nota "**Banco e fotos na Cloudflare.**", acrescente ao fim do parágrafo: `O site usa o bucket público `atrasevenfotos` (binding `SITE`; nos previews, `atraseven-site-preview`).`
4. Na tabela "Decisões que não devem ser desfeitas", acrescente estas linhas ao fim:

```markdown
| `servidor/rotas/usuarios.js` | A regra do último admin ativo fica dentro dos comandos (`UPDATE` e `DELETE` das sessões, no mesmo lote) | Dois admins que se rebaixam ao mesmo tempo não deixam o sistema sem admin, e trocar a senha sempre derruba as sessões antigas (os dois comandos valem juntos) |
| `servidor/site-versoes.js` | A importação só grava o padrão se o `content.json` não existir; erro ao ler o bucket, ou fotos no arquivo que não batem com `SITE_R2DEV_ANTIGO`, não grava nada | Gravar o padrão num erro passageiro faria o site perder as fotos (a tabela deixaria de estar vazia, e a primeira publicação apagaria as fotos sem uso) |
| `servidor/site-fotos.js` | A limpeza só apaga foto que nenhuma versão guardada usa e que foi enviada há mais de 24 h; sem versões, não apaga nada | Restaurar nunca aponta para foto apagada, e foto enviada e ainda não publicada não some |
| `functions/fotos/[arquivo].js` | Fotos do site servidas fora da `/api` | A API responde com `noindex` e `no-store`; foto pública precisa de cache longo |
```

5. Na lista de "App do tablet (`/sistema`)", troque `- Os ícones saem de `npm run sistema:icones`.` por `- A logo do site, o favicon, os ícones do app e a prévia ao compartilhar saem de `npm run sistema:icones` (usa o Edge do PC pelo Playwright).`
6. Depois da seção "App do escritório e testes E2E", acrescente:

```markdown
### Papéis e tela Site

- **Papéis:** `admin` vê e muda tudo (técnicos, tipos, tablets, usuários e o site); `equipe` vê só Relatórios e Clientes. O primeiro usuário (`scripts/criar-usuario.mjs`) nasce admin; os criados pela tela nascem equipe, e o admin muda o papel em Usuários. Sempre sobra pelo menos um admin ativo.
- **Tela Site** (`/sistema/#/site`, só admin): contato e fotos do site, publicados pela barra "Publicar no site". O Histórico guarda as 30 últimas versões e restaura qualquer uma. As fotos ficam no bucket `atrasevenfotos` e saem pelo próprio site em `/fotos/<arquivo>`; as que nenhuma versão usa são apagadas 24 h depois do envio.
- Localmente, a equipe entra com `equipe@atraseven.local` / `senha-local-123`. O E2E (`npm run e2e`) também cobre a tela Site.
```

7. Na lista "App do escritório e testes E2E", acrescente ao fim: `- No login, "Manter conectado neste computador" deixa a sessão valer 30 dias sem uso naquele computador (sem marcar, 8 h). "Sair" encerra na hora.`

- [ ] **Passo 4: `public/` e a revisão do que vai ao ar**

Run: `node build.mjs`

Confira em `git status public` que: `public/adm.html` e `public/js/adm.js` saíram; `public/img/` entrou (com `logo-marca.svg`, `logo.png` e `compartilhar.png`); `public/sistema/` tem os arquivos novos do escritório; nenhum arquivo de back-end entrou (`servidor/`, `migrations/`, `scripts/`, `test/`, `.sql`).

Run: `npm test`
Esperado: PASSA.

- [ ] **Passo 5: Comitar**

```bash
git add e2e/site.spec.mjs README.md public
git commit -m "Testa a tela Site de ponta a ponta, atualiza o README e monta o public/

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Tarefa 12: Implantação (preview, produção e conferência)

**Arquivos:** nenhum novo. Esta tarefa mexe na conta Cloudflare e publica o site: **cada passo marcado com OK para e pede a confirmação do usuário**, dizendo exatamente o que vai acontecer.

**Interfaces:**
- Consome: o branch `site-no-sistema-fase-1` com as Tarefas 1 a 11; `wrangler` logado na conta da Cloudflare (o mesmo login usado nas migrações do sistema de relatórios).

- [ ] **Passo 1: Conferência final, só local**

```bash
npm test
npm run e2e
git status
```

Esperado: tudo passa e `git status` limpo. Guarde a referência do conteúdo de produção de hoje, para comparar depois (é um arquivo público; vai para `.wrangler/`, que o git ignora):

```bash
mkdir -p .wrangler/implantacao
curl -s https://pub-291853dd93d44e30af1ee553fb6378dd.r2.dev/content.json -o .wrangler/implantacao/content-antes.json
```

- [ ] **Passo 2 (OK do usuário): Preview**

Peça o OK: "Vou criar o bucket R2 `atraseven-site-preview` (vazio, só para os previews de branch) e aplicar as migrações 0002 e 0003 no banco de **preview** (`atraseven-sistema-preview`). Nada muda em produção. Posso?"

Com o OK:

```bash
npx wrangler r2 bucket create atraseven-site-preview
npx wrangler d1 migrations apply atraseven-sistema-preview --remote --env preview
```

Esperado: bucket criado; migrações `0002_papeis_e_site.sql` e `0003_manter_conectado.sql` aplicadas sem erro.

- [ ] **Passo 3 (OK do usuário): Produção**

Peça o OK: "Vou (1) aplicar as migrações 0002 e 0003 no banco de **produção**: a coluna `papel` (os usuários de hoje viram admin), a tabela `site_versoes` e a marca de "manter conectado" nas sessões. Os dados existentes não mudam. Depois, (2) juntar o branch na `main` e enviar ao GitHub: o Cloudflare publica o site novo em 1 a 2 minutos. Na primeira visita, o conteúdo e as 19 fotos são importados do `content.json`, e o `adm.html` passa a levar para a tela Site. Posso?"

Com o OK, **nesta ordem** (o código novo lê a coluna `papel`, então a migração vem antes):

```bash
npx wrangler d1 migrations apply atraseven-sistema --remote
npx wrangler d1 execute atraseven-sistema --remote --command "SELECT papel, COUNT(*) AS n FROM usuarios_escritorio GROUP BY papel"
```

Esperado: só a linha `admin` (com todos os usuários de hoje). Então, no checkout da `main`:

```bash
git checkout main
git pull --ff-only
git merge --ff-only site-no-sistema-fase-1
git push origin main
```

Se o `--ff-only` recusar (a `main` andou), pare e avise o usuário em vez de forçar.

- [ ] **Passo 4: Conferir em produção (só leitura)**

Espere o deploy: `curl -s -o /dev/null -w "%{http_code} %{content_type}\n" https://www.atraseven.com.br/api/site/conteudo` deve responder `200 application/json` (antes do deploy, responde outra coisa). Então:

```bash
curl -s https://www.atraseven.com.br/api/site/conteudo -o .wrangler/implantacao/conteudo-depois.json
node -e "const fs=require('fs');const a=JSON.parse(fs.readFileSync(process.argv[1]));const d=JSON.parse(fs.readFileSync(process.argv[2]));const n=(s)=>Object.fromEntries(Object.entries(s).map(([k,v])=>[k,v.length]));console.log('antes:',a.presentation.length,n(a.services),a.contact);console.log('depois:',d.apresentacao.length,n(d.servicos),d.contato);" .wrangler/implantacao/content-antes.json .wrangler/implantacao/conteudo-depois.json
```

Esperado: a mesma quantidade de fotos (hoje, 9 na apresentação e `{ 1: 2, 2: 0, 3: 2, 4: 2, 5: 2, 6: 2 }` nos serviços) e o mesmo contato, agora com as chaves novas.

Confira também:
- três endereços `/fotos/…` tirados de `conteudo-depois.json`: `curl -sI https://www.atraseven.com.br/fotos/<arquivo>` → `200`, `content-type: image/…` e `cache-control: public, max-age=31536000, immutable`;
- `curl -sI https://www.atraseven.com.br/adm.html` → `301` com `location: /sistema/#/site`;
- `curl -sI https://www.atraseven.com.br/img/compartilhar.png` → `200 image/png`;
- `curl -sI https://www.atraseven.com.br/ | grep -i content-security-policy` → sem `r2.dev`;
- o site no navegador: logo no topo, carrossel com as fotos, serviços com as fotos e o contato certo.

- [ ] **Passo 5: Pedir a conferência do usuário**

Peça ao usuário que entre em `https://www.atraseven.com.br/sistema/#/site` com o próprio login (que agora é admin) e confira: o contato, as fotos da Apresentação e dos serviços, e o Histórico com uma versão "Importado do site antigo". **Antes dessa conferência, ninguém publica nada na tela Site:** a primeira publicação limpa do bucket as fotos que nenhuma versão usa, e uma foto que tivesse ficado de fora da importação seria apagada.

Peça também que ele compartilhe o link do site no WhatsApp (pode ser para si mesmo) e veja a prévia nova. O WhatsApp guarda a prévia antiga por um tempo; se não mudar na hora, tente de novo no dia seguinte.

- [ ] **Passo 6: Se algo não bater**

- **Contagem de fotos diferente:** não publique nada. Com o OK do usuário, apague a versão importada (`npx wrangler d1 execute atraseven-sistema --remote --command "DELETE FROM site_versoes"`), corrija a causa (por exemplo, o `SITE_R2DEV_ANTIGO`), publique a correção e deixe a próxima visita importar de novo.
- **Site quebrado:** com o OK do usuário, reverta (`git revert` do merge e `git push origin main`). O site volta a ler do Render, que continua no ar, e o `content.json` do bucket está intacto. A coluna `papel` e a tabela `site_versoes` podem ficar: o código antigo não as usa.

---

## Cobertura da spec (Fase 1)

| Spec | Onde |
|---|---|
| 5.1 Regras dos papéis (migração, nasce equipe, último admin, a si mesmo, papel a cada requisição, `criar-usuario` admin) | Tarefas 1 e 2 |
| 5.2 Permissões (rotas de admin, `/api/sessao`, menu, "Sem permissão", coluna Papel) | Tarefas 1, 2 e 3 |
| 6.1 Modelo e normalização | Tarefa 4 |
| 6.2 Versões, importação, `base`/409, restaurar, resumo, 30 versões | Tarefas 4 e 5 |
| 6.3 Fotos: envio, entrega em `/fotos`, limpeza; compressão no front | Tarefas 6 e 7 |
| 6.4 API | Tarefas 5 e 6 |
| 6.5 Tela Site (Contato · Fotos · Histórico; Textos na Fase 3) | Tarefa 7 |
| 6.6 Site público (`content.js`, CSP, `adm.html` sai, `_redirects`) | Tarefa 8 |
| 6.7 Logo e prévia ao compartilhar | Tarefa 9 |
| 11 Segurança | Tarefas 1, 2, 5, 6 e 8 |
| 12 Testes (Fase 1 e E2E) | Tarefas 1 a 7, 10 e 11 |
| 13 Implantação (binding `SITE`, bucket de preview com OK, `SITE_R2DEV_ANTIGO`, migrações preview → produção, conferência das 19 fotos) | Tarefas 5 e 12 |
| Pedidos do usuário durante a execução: um login só (link "Área restrita") e "Manter conectado neste computador" (30 dias) | Tarefas 8 e 10 |

`CONTATO_DESTINO` (spec 13) é da Fase 2 e não entra aqui.

## Próximo passo

Depois da Fase 1 no ar e conferida pelo usuário: o plano da **Fase 2** (formulário no sistema, tela Pedidos, senha por e-mail, política de privacidade e desligar o Render), com os secrets `RESEND_API_KEY` e `TURNSTILE_SECRET` digitados pelo usuário no Pages.
