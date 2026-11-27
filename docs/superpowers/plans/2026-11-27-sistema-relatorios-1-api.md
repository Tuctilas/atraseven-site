# Sistema de Relatórios — Plano 1: Fundação e API

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Entregar o back-end completo do sistema de relatórios de manutenção (banco D1, fotos no R2 e todas as rotas `/api` da spec), testado com Vitest dentro do runtime da Cloudflare.

**Architecture:** O código da API fica em `servidor/` (módulos ES puros, sem dependências npm de runtime). Uma única Pages Function catch-all (`functions/api/[[rota]].js`) repassa toda requisição `/api/*` para `handle(request, env)` em `servidor/app.js`, que faz roteamento, autenticação por cookie, checagem de `Origin` e cabeçalhos de segurança. Cada recurso tem seu arquivo em `servidor/rotas/`. Os testes chamam `handle()` direto com os bindings D1/R2 locais do `@cloudflare/vitest-plugin`.

**Tech Stack:** Cloudflare Pages Functions, D1 (SQLite), R2, WebCrypto (PBKDF2/SHA-256), Vitest 5.1.2 + `@cloudflare/vitest-plugin` 1.10.0, Wrangler 4.169.0, Node 20+.

**Spec:** `docs/superpowers/specs/2026-11-27-sistema-relatorios-manutencao-design.md`

## Roteiro dos planos

| Plano | Entrega | Quando escrever |
|---|---|---|
| **1 — Fundação e API** (este) | Banco, fotos, todas as rotas `/api`, testes da API | agora |
| 2 — App do tablet | `sistema/` com Preact+htm, PWA, telas do galpão, fila local, compressão de fotos, `_headers` de `/sistema` | depois do Plano 1 executado |
| 3 — App do escritório e implantação | Telas do escritório, impressão/PDF, E2E Playwright, criação do D1/R2 reais, merge na `main` | depois do Plano 2 |

## Global Constraints

- Trabalhar no branch `sistema-relatorios`. **Nunca fazer merge ou push na `main` neste plano**: o `wrangler.toml` passa a ter um `database_id` provisório e um deploy da `main` com ele falha, derrubando a publicação do site junto.
- O repositório é **público**: nenhum dado real, backup, `.sql` com hash de senha ou segredo pode ser comitado.
- Versões exatas (devDependencies, `--save-exact`): `vitest@5.1.2`, `@cloudflare/vitest-plugin@1.10.0`, `wrangler@4.169.0`.
- Nenhuma dependência npm de runtime no back-end: `servidor/` e `functions/` só usam APIs da plataforma (fetch, WebCrypto, D1, R2).
- O `wrangler.toml` continua no **formato de Pages** (`pages_build_output_dir`). Não converter para Worker (`[assets]`/`main`).
- Não alterar o site: `index.html`, `adm.html`, `css/`, `js/`, `public/`, `build.mjs`, `_headers` e `robots.txt` ficam intocados neste plano.
- Mensagens para o usuário (campo `erro`) em português do Brasil.
- Datas gravadas em ISO-8601 UTC (`new Date().toISOString()`). Filtros por dia usam o horário de Brasília (UTC−3).
- Senhas: PBKDF2-SHA256 com **100 000** iterações (o máximo que o Workers aceita), salt de 16 bytes por usuário.
- Cookie de sessão: `atra_sessao`, `HttpOnly; Secure; SameSite=Strict; Path=/`. Escritório: 8 h deslizantes. Tablet: 365 dias deslizantes.
- Fotos: só `image/jpeg`, `image/png`, `image/webp`, conferidas pelos primeiros bytes. Máximo de 5 MB e 60 fotos por relatório.
- Limites de tentativa: login, 5 falhas por 15 min por IP e por e-mail; ativação de tablet, 10 tentativas por hora por IP; o código de ativação é invalidado após 5 erros.
- Se o git do PC não tiver identidade configurada, faça os commits com `git -c user.name="..." -c user.email="..." commit ...`, usando o autor dos commits anteriores (`git log -1 --format='%an <%ae>'`).

## Mapa de arquivos

| Arquivo | Responsabilidade |
|---|---|
| `wrangler.toml` (modificar) | Bindings `DB` (D1) e `FOTOS` (R2), `nodejs_compat` |
| `package.json` (modificar) | devDependencies e scripts `test`, `sistema:dev`, `sistema:migrar-local` |
| `.gitignore` (modificar) | Ignorar `usuario*.sql` |
| `vitest.config.mjs` | Vitest + plugin da Cloudflare, migrações para os testes |
| `migrations/0001_inicial.sql` | Esquema completo do banco |
| `servidor/http.js` | `ErroHttp`, `json`, `respostaErro`, `lerJson`, relógio, IP |
| `servidor/validar.js` | Validação de campos (`texto`, `numero`, `opcao`, `dataIso`, ...) |
| `servidor/roteador.js` | Roteador com parâmetros `:nome` e papéis por rota |
| `servidor/db.js` | `stmtAtualizar`, `primeiroOu404`, `padraoLike`, `comAtivo` |
| `servidor/cripto.js` | Tokens, SHA-256, PBKDF2, código de 6 dígitos |
| `servidor/sessao.js` | Criar/carregar/encerrar sessão e cookies |
| `servidor/limites.js` | Contagem de tentativas no D1 |
| `servidor/tecnico.js` | Técnico atual a partir do cabeçalho `X-Tecnico` |
| `servidor/relatorio-base.js` | Carregar relatório, exigir "em andamento", eventos, relatório completo |
| `servidor/app.js` | `handle(request, env)`: Origin, rota, sessão, papel, cabeçalhos |
| `servidor/rotas/index.js` | Lista dos registradores de rotas |
| `servidor/rotas/sessao.js` | Login, logout, `GET /api/sessao` |
| `servidor/rotas/tablets.js` | Código de ativação, ativar, listar, revogar |
| `servidor/rotas/usuarios.js` | Usuários do escritório |
| `servidor/rotas/tecnicos.js` | Técnicos |
| `servidor/rotas/clientes.js` | Clientes |
| `servidor/rotas/equipamentos.js` | Equipamentos e histórico |
| `servidor/rotas/tipos.js` | Tipos de redutor e itens de checklist |
| `servidor/rotas/relatorios.js` | Criar, listar, obter, editar, contagem |
| `servidor/rotas/preenchimento.js` | Respostas do checklist, peças e horas |
| `servidor/rotas/fotos.js` | Upload, download, legenda, exclusão |
| `servidor/rotas/ciclo.js` | Enviar, status, reabrir |
| `functions/api/[[rota]].js` | Pages Function catch-all → `handle` |
| `scripts/criar-usuario.mjs` | Gera o SQL do primeiro usuário do escritório |
| `test/setup.js` | Zera banco/bucket e aplica migrações antes de cada teste |
| `test/ajuda.js` | `chamar`, `cookieDe`, `criarUsuario`, `entrarEscritorio`, `criarTecnico`, `ativarTablet` |
| `test/cenario.js` | `cenario()` e `novoRelatorio()` para testes de relatório |
| `test/*.test.js` | Testes por tarefa |

Contrato de erro (todas as rotas): `{ "erro": "mensagem" }` mais extras opcionais: `campos` (objeto campo → motivo), `codigo` (`sem_sessao`, `tecnico_invalido`, `nao_editavel`, `transicao_invalida`) e `faltando` (lista).

---

### Task 1: Fundação (dependências, configuração, esquema do banco)

**Files:**
- Modify: `wrangler.toml`
- Modify: `package.json` (scripts e devDependencies)
- Modify: `.gitignore`
- Create: `vitest.config.mjs`
- Create: `migrations/0001_inicial.sql`
- Create: `test/setup.js`
- Test: `test/fundacao.test.js`

**Interfaces:**
- Produces: bindings `env.DB` (D1) e `env.FOTOS` (R2) nos testes e no `wrangler pages dev`; `env.TEST_MIGRATIONS` só nos testes; todas as tabelas da seção 5 da spec.

- [ ] **Step 1: Criar o branch de trabalho**

```bash
git switch -c sistema-relatorios
```

- [ ] **Step 2: Instalar as ferramentas de teste e desenvolvimento**

```bash
npm install -D --save-exact vitest@5.1.2 @cloudflare/vitest-plugin@1.10.0 wrangler@4.169.0
```

Expected: `package.json` ganha `devDependencies` com as três versões exatas e o `package-lock.json` é atualizado.

- [ ] **Step 3: Trocar o bloco `scripts` do `package.json`**

Substitua o objeto `"scripts"` inteiro por:

```json
  "scripts": {
    "build": "node build.mjs",
    "start": "node js/api-example.js",
    "test": "vitest run",
    "test:watch": "vitest",
    "sistema:dev": "wrangler pages dev public --port 8788",
    "sistema:migrar-local": "wrangler d1 migrations apply atraseven-sistema --local"
  },
```

- [ ] **Step 4: Atualizar o `wrangler.toml`**

Arquivo `wrangler.toml`:

```toml
# Configuração do Cloudflare Pages, versionada no repositório.
#
# pages_build_output_dir define o diretório publicado AQUI no repo, então
# não depende do campo manual no painel (que vinha ficando na raiz e expondo
# o backend). Isso também evita ter que editar o painel — o que estava
# derrubando a conexão com o GitHub a cada alteração.

name = "atraseven-site"
pages_build_output_dir = "./public"
compatibility_date = "2026-07-30"
# Necessário para as Pages Functions do sistema (/api). Não afeta o site
# estático.
compatibility_flags = ["nodejs_compat"]

# ── Sistema de relatórios (/sistema e /api) ─────────────────────────────
# Banco D1. O database_id abaixo é PROVISÓRIO (zeros): serve só para
# desenvolvimento local e testes. Antes de qualquer merge na main ele
# precisa ser trocado pelo ID real (`wrangler d1 create atraseven-sistema`),
# senão o deploy do Pages falha e derruba a publicação do site junto.
[[d1_databases]]
binding = "DB"
database_name = "atraseven-sistema"
database_id = "00000000-0000-0000-0000-000000000000"
migrations_dir = "migrations"

# Fotos dos relatórios. Bucket PRIVADO, separado do bucket público do site:
# as fotos só saem pela API, para quem estiver logado.
[[r2_buckets]]
binding = "FOTOS"
bucket_name = "atraseven-sistema"
```

- [ ] **Step 5: Ignorar arquivos SQL de usuário no git**

Acrescente ao final do `.gitignore`:

```
# SQL gerado por scripts/criar-usuario.mjs (contém hash de senha).
# O repositório é público: nunca comitar.
usuario*.sql
```

- [ ] **Step 6: Criar a configuração do Vitest**

Arquivo `vitest.config.mjs`:

```js
/**
 * vitest.config.mjs | Testes da API do sistema, rodando dentro do runtime
 * da Cloudflare (workerd) com D1 e R2 locais, lidos do wrangler.toml.
 */
import { defineConfig } from "vitest/config";
import { cloudflareTest, readD1Migrations } from "@cloudflare/vitest-plugin";

export default defineConfig(async () => {
  const migracoes = await readD1Migrations("./migrations");
  return {
    plugins: [
      cloudflareTest({
        wrangler: { configPath: "./wrangler.toml" },
        miniflare: { bindings: { TEST_MIGRATIONS: migracoes } },
      }),
    ],
    test: {
      setupFiles: ["./test/setup.js"],
      include: ["test/**/*.test.js"],
    },
  };
});
```

- [ ] **Step 7: Criar o setup dos testes**

Arquivo `test/setup.js`:

```js
/**
 * setup.js | Antes de CADA teste: zera D1 e R2 e aplica as migrações.
 * O plugin não isola o armazenamento entre testes sozinho, por isso o reset.
 */
import { env, applyD1Migrations, reset } from "cloudflare:test";
import { beforeEach } from "vitest";

beforeEach(async () => {
  await reset();
  await applyD1Migrations(env.DB, env.TEST_MIGRATIONS);
});
```

- [ ] **Step 8: Escrever o teste da fundação (vai falhar)**

Arquivo `test/fundacao.test.js`:

```js
import { env } from "cloudflare:test";
import { it, expect } from "vitest";

const TABELAS = [
  "clientes", "codigos_ativacao", "equipamentos", "eventos", "fotos", "horas",
  "itens_checklist", "pecas", "relatorio_itens", "relatorios", "sessoes",
  "tablets", "tecnicos", "tentativas", "tipos_redutor", "usuarios_escritorio",
];

it("a migração inicial cria todas as tabelas", async () => {
  const { results } = await env.DB.prepare(
    "SELECT name FROM sqlite_master WHERE type = 'table'"
  ).all();
  expect(results.map((r) => r.name)).toEqual(expect.arrayContaining(TABELAS));
});

it("chaves estrangeiras são respeitadas", async () => {
  const agora = new Date().toISOString();
  await expect(
    env.DB.prepare(
      "INSERT INTO equipamentos (cliente_id, tipo_id, criado_em, atualizado_em) VALUES (999, 999, ?, ?)"
    ).bind(agora, agora).run()
  ).rejects.toThrow(/FOREIGN KEY/);
});

it("o bucket de fotos está disponível", async () => {
  await env.FOTOS.put("teste/a.txt", "oi");
  expect(await (await env.FOTOS.get("teste/a.txt")).text()).toBe("oi");
});
```

- [ ] **Step 9: Rodar e confirmar a falha**

Run: `npx vitest run test/fundacao.test.js`
Expected: FAIL. `readD1Migrations` não encontra a pasta `migrations` ou as tabelas não existem.

- [ ] **Step 10: Criar a migração inicial**

Arquivo `migrations/0001_inicial.sql`:

```sql
-- 0001_inicial.sql | Esquema inicial do sistema de relatórios de manutenção.
-- Datas em ISO-8601 UTC (TEXT). Booleanos como INTEGER 0/1.

CREATE TABLE clientes (
  id            INTEGER PRIMARY KEY,
  nome          TEXT NOT NULL,
  cnpj          TEXT,
  cidade        TEXT,
  contato       TEXT,
  criado_em     TEXT NOT NULL,
  atualizado_em TEXT NOT NULL
);

CREATE TABLE tipos_redutor (
  id        INTEGER PRIMARY KEY,
  nome      TEXT NOT NULL UNIQUE COLLATE NOCASE,
  ativo     INTEGER NOT NULL DEFAULT 1,
  criado_em TEXT NOT NULL
);

CREATE TABLE itens_checklist (
  id         INTEGER PRIMARY KEY,
  tipo_id    INTEGER NOT NULL REFERENCES tipos_redutor(id),
  secao      TEXT NOT NULL,
  ordem      INTEGER NOT NULL,
  rotulo     TEXT NOT NULL,
  formato    TEXT NOT NULL CHECK (formato IN ('estado', 'medida', 'texto')),
  unidade    TEXT,
  referencia TEXT,
  ativo      INTEGER NOT NULL DEFAULT 1,
  criado_em  TEXT NOT NULL
);
CREATE INDEX idx_itens_checklist_tipo ON itens_checklist(tipo_id, ordem);

CREATE TABLE equipamentos (
  id            INTEGER PRIMARY KEY,
  cliente_id    INTEGER NOT NULL REFERENCES clientes(id),
  tipo_id       INTEGER NOT NULL REFERENCES tipos_redutor(id),
  fabricante    TEXT,
  modelo        TEXT,
  numero_serie  TEXT,
  tag           TEXT,
  observacoes   TEXT,
  criado_em     TEXT NOT NULL,
  atualizado_em TEXT NOT NULL
);
CREATE INDEX idx_equipamentos_cliente ON equipamentos(cliente_id);

CREATE TABLE tecnicos (
  id        INTEGER PRIMARY KEY,
  nome      TEXT NOT NULL,
  ativo     INTEGER NOT NULL DEFAULT 1,
  criado_em TEXT NOT NULL
);

CREATE TABLE usuarios_escritorio (
  id         INTEGER PRIMARY KEY,
  nome       TEXT NOT NULL,
  email      TEXT NOT NULL UNIQUE COLLATE NOCASE,
  senha_hash TEXT NOT NULL,
  senha_salt TEXT NOT NULL,
  ativo      INTEGER NOT NULL DEFAULT 1,
  criado_em  TEXT NOT NULL
);

CREATE TABLE tablets (
  id            INTEGER PRIMARY KEY,
  nome          TEXT NOT NULL,
  criado_em     TEXT NOT NULL,
  ultimo_uso_em TEXT,
  revogado_em   TEXT
);

-- nome: nome que o tablet vai receber ao ser ativado (ex.: "Tablet 1").
CREATE TABLE codigos_ativacao (
  id                 INTEGER PRIMARY KEY,
  nome               TEXT NOT NULL,
  codigo_hash        TEXT NOT NULL,
  expira_em          TEXT NOT NULL,
  usado_em           TEXT,
  tentativas_erradas INTEGER NOT NULL DEFAULT 0,
  criado_em          TEXT NOT NULL
);

CREATE TABLE sessoes (
  id         INTEGER PRIMARY KEY,
  tipo       TEXT NOT NULL CHECK (tipo IN ('escritorio', 'tablet')),
  ref_id     INTEGER NOT NULL,
  token_hash TEXT NOT NULL UNIQUE,
  expira_em  TEXT NOT NULL,
  criado_em  TEXT NOT NULL
);
CREATE INDEX idx_sessoes_ref ON sessoes(tipo, ref_id);

CREATE TABLE tentativas (
  chave         TEXT PRIMARY KEY,
  janela_inicio TEXT NOT NULL,
  contagem      INTEGER NOT NULL
);

CREATE TABLE relatorios (
  id                  INTEGER PRIMARY KEY,
  numero_os           TEXT NOT NULL,
  equipamento_id      INTEGER NOT NULL REFERENCES equipamentos(id),
  tipo_id             INTEGER NOT NULL REFERENCES tipos_redutor(id),
  defeito_relatado    TEXT,
  observacoes         TEXT,
  status              TEXT NOT NULL DEFAULT 'em_andamento'
                      CHECK (status IN ('em_andamento', 'enviado', 'recebido', 'orcado')),
  criado_por          INTEGER NOT NULL REFERENCES tecnicos(id),
  criado_em           TEXT NOT NULL,
  atualizado_por      INTEGER REFERENCES tecnicos(id),
  atualizado_em       TEXT NOT NULL,
  enviado_por         INTEGER REFERENCES tecnicos(id),
  enviado_em          TEXT,
  visto_escritorio_em TEXT
);
CREATE INDEX idx_relatorios_status ON relatorios(status, atualizado_em);
CREATE INDEX idx_relatorios_equipamento ON relatorios(equipamento_id);
CREATE INDEX idx_relatorios_os ON relatorios(numero_os);

CREATE TABLE relatorio_itens (
  id             INTEGER PRIMARY KEY,
  relatorio_id   INTEGER NOT NULL REFERENCES relatorios(id),
  secao          TEXT NOT NULL,
  ordem          INTEGER NOT NULL,
  rotulo         TEXT NOT NULL,
  formato        TEXT NOT NULL CHECK (formato IN ('estado', 'medida', 'texto')),
  unidade        TEXT,
  referencia     TEXT,
  valor_estado   TEXT CHECK (valor_estado IS NULL OR valor_estado IN ('ok', 'atencao', 'substituir', 'na')),
  valor_numero   REAL,
  valor_texto    TEXT,
  observacao     TEXT,
  atualizado_por INTEGER REFERENCES tecnicos(id),
  atualizado_em  TEXT
);
CREATE INDEX idx_relatorio_itens_relatorio ON relatorio_itens(relatorio_id, ordem);

CREATE TABLE fotos (
  id           INTEGER PRIMARY KEY,
  relatorio_id INTEGER NOT NULL REFERENCES relatorios(id),
  r2_chave     TEXT NOT NULL UNIQUE,
  mime         TEXT NOT NULL,
  etapa        TEXT NOT NULL CHECK (etapa IN ('chegada', 'desmontagem', 'dano', 'montagem', 'outro')),
  legenda      TEXT,
  bytes        INTEGER NOT NULL,
  enviado_por  INTEGER NOT NULL REFERENCES tecnicos(id),
  criado_em    TEXT NOT NULL
);
CREATE INDEX idx_fotos_relatorio ON fotos(relatorio_id);

CREATE TABLE pecas (
  id             INTEGER PRIMARY KEY,
  relatorio_id   INTEGER NOT NULL REFERENCES relatorios(id),
  descricao      TEXT NOT NULL,
  quantidade     REAL NOT NULL,
  situacao       TEXT NOT NULL CHECK (situacao IN ('trocada', 'necessaria')),
  atualizado_por INTEGER REFERENCES tecnicos(id),
  atualizado_em  TEXT,
  criado_em      TEXT NOT NULL
);
CREATE INDEX idx_pecas_relatorio ON pecas(relatorio_id);

CREATE TABLE horas (
  id           INTEGER PRIMARY KEY,
  relatorio_id INTEGER NOT NULL REFERENCES relatorios(id),
  tecnico_id   INTEGER NOT NULL REFERENCES tecnicos(id),
  data         TEXT NOT NULL,
  horas        REAL NOT NULL,
  atividade    TEXT,
  criado_em    TEXT NOT NULL
);
CREATE INDEX idx_horas_relatorio ON horas(relatorio_id);

CREATE TABLE eventos (
  id           INTEGER PRIMARY KEY,
  relatorio_id INTEGER NOT NULL REFERENCES relatorios(id),
  ator_tipo    TEXT NOT NULL CHECK (ator_tipo IN ('tecnico', 'escritorio')),
  ator_id      INTEGER NOT NULL,
  acao         TEXT NOT NULL CHECK (acao IN ('criado', 'enviado', 'status', 'reaberto')),
  detalhe      TEXT,
  criado_em    TEXT NOT NULL
);
CREATE INDEX idx_eventos_relatorio ON eventos(relatorio_id);
```

- [ ] **Step 11: Rodar e confirmar que passa**

Run: `npx vitest run test/fundacao.test.js`
Expected: PASS (3 testes).

- [ ] **Step 12: Commit**

```bash
git add wrangler.toml package.json package-lock.json .gitignore vitest.config.mjs migrations/0001_inicial.sql test/setup.js test/fundacao.test.js
git commit -m "Adiciona fundação do sistema de relatórios: D1, R2 e testes"
```

---

### Task 2: Núcleo HTTP (erros, validação, roteador, utilitários de banco)

**Files:**
- Create: `servidor/http.js`
- Create: `servidor/validar.js`
- Create: `servidor/roteador.js`
- Create: `servidor/db.js`
- Test: `test/nucleo.test.js`

**Interfaces:**
- Produces:
  - `http.js`: `class ErroHttp(status, mensagem, extra = {})` com `.status` e `.extra`; `json(dados, status = 200, cabecalhos = {}) → Response`; `respostaErro(erro) → Response`; `lerJson(request) → Promise<object>`; `agoraIso() → string`; `daquiA(ms) → string`; `ipDe(request) → string`.
  - `validar.js`: `erroCampo(campo, motivo) → ErroHttp`; `presente(dados, campo) → boolean`; `texto(dados, campo, { obrigatorio, max }) → string|null`; `textos(dados, regras, { parcial }) → object`; `numero(dados, campo, { obrigatorio, min, max, inteiro, passo }) → number|null`; `opcao(dados, campo, opcoes, { obrigatorio }) → string|null`; `booleano(dados, campo) → boolean`; `dataIso(dados, campo, { obrigatorio }) → string|null`; `idDaRota(valor) → number`; `exigirAlgo(valores) → object`.
  - `roteador.js`: `criarRoteador() → { add(metodo, padrao, papeis, handler), achar(metodo, caminho) → { rota, params } | { rota: null, metodoErrado: boolean } }`. `papeis` é `"publico"` ou um array com `"escritorio"` e/ou `"tablet"`.
  - `db.js`: `stmtAtualizar(env, tabela, id, valores) → D1PreparedStatement`; `primeiroOu404(env, sql, params, mensagem) → Promise<object>`; `padraoLike(q) → string` (usar com `ESCAPE '\'`); `comAtivo(linha) → object` com `ativo` booleano.

- [ ] **Step 1: Escrever os testes do núcleo (vão falhar)**

Arquivo `test/nucleo.test.js`:

```js
import { describe, it, expect } from "vitest";
import { ErroHttp, json, respostaErro, lerJson } from "../servidor/http.js";
import { texto, textos, numero, opcao, booleano, dataIso, idDaRota, exigirAlgo, presente } from "../servidor/validar.js";
import { criarRoteador } from "../servidor/roteador.js";
import { padraoLike, comAtivo } from "../servidor/db.js";

const motivo = (fn) => { try { fn(); } catch (e) { return { status: e.status, ...e.extra }; } return null; };

describe("http", () => {
  it("json responde com tipo e status", async () => {
    const r = json({ a: 1 }, 201, { "X-Teste": "1" });
    expect(r.status).toBe(201);
    expect(r.headers.get("Content-Type")).toBe("application/json; charset=utf-8");
    expect(r.headers.get("X-Teste")).toBe("1");
    expect(await r.json()).toEqual({ a: 1 });
  });

  it("respostaErro usa status e extras do ErroHttp", async () => {
    const r = respostaErro(new ErroHttp(409, "Conflito.", { codigo: "x" }));
    expect(r.status).toBe(409);
    expect(await r.json()).toEqual({ erro: "Conflito.", codigo: "x" });
  });

  it("respostaErro esconde erros inesperados atrás de 500 genérico", async () => {
    const r = respostaErro(new TypeError("detalhe interno"));
    expect(r.status).toBe(500);
    expect(await r.json()).toEqual({ erro: "Erro interno. Tente de novo." });
  });

  it("lerJson recusa corpo que não é objeto", async () => {
    const req = (corpo) => new Request("https://x/", { method: "POST", body: corpo });
    expect(await lerJson(req('{"a":1}'))).toEqual({ a: 1 });
    await expect(lerJson(req("[1]"))).rejects.toMatchObject({ status: 400 });
    await expect(lerJson(req("não é json"))).rejects.toMatchObject({ status: 400 });
  });
});

describe("validar", () => {
  it("texto apara, aplica obrigatório e tamanho", () => {
    expect(texto({ n: "  Ana  " }, "n")).toBe("Ana");
    expect(texto({ n: "   " }, "n")).toBeNull();
    expect(motivo(() => texto({}, "n", { obrigatorio: true }))).toEqual({ status: 400, campos: { n: "obrigatório" } });
    expect(motivo(() => texto({ n: "abcd" }, "n", { max: 3 }))).toEqual({ status: 400, campos: { n: "máximo de 3 caracteres" } });
    expect(motivo(() => texto({ n: 5 }, "n"))).toEqual({ status: 400, campos: { n: "deve ser texto" } });
  });

  it("textos lê só os campos presentes no modo parcial", () => {
    const regras = { a: { obrigatorio: true }, b: {} };
    expect(textos({ a: "x" }, regras)).toEqual({ a: "x", b: null });
    expect(textos({ b: "y" }, regras, { parcial: true })).toEqual({ b: "y" });
  });

  it("numero valida tipo, faixa, inteiro e passo", () => {
    expect(numero({ h: 1.25 }, "h", { passo: 0.25 })).toBe(1.25);
    expect(numero({}, "h")).toBeNull();
    expect(motivo(() => numero({ h: "1" }, "h"))).toEqual({ status: 400, campos: { h: "deve ser número" } });
    expect(motivo(() => numero({ h: 1.3 }, "h", { passo: 0.25 }))).toEqual({ status: 400, campos: { h: "deve ser múltiplo de 0.25" } });
    expect(motivo(() => numero({ h: 1.5 }, "h", { inteiro: true }))).toEqual({ status: 400, campos: { h: "deve ser número inteiro" } });
    expect(motivo(() => numero({ h: 0 }, "h", { min: 1, max: 5 }))).toEqual({ status: 400, campos: { h: "deve estar entre 1 e 5" } });
  });

  it("opcao, booleano e dataIso", () => {
    expect(opcao({ s: "ok" }, "s", ["ok", "na"])).toBe("ok");
    expect(motivo(() => opcao({ s: "x" }, "s", ["ok", "na"]))).toEqual({ status: 400, campos: { s: "deve ser um de: ok, na" } });
    expect(booleano({ a: false }, "a")).toBe(false);
    expect(motivo(() => booleano({ a: 1 }, "a"))).toEqual({ status: 400, campos: { a: "deve ser verdadeiro ou falso" } });
    expect(dataIso({ d: "2026-11-27" }, "d")).toBe("2026-11-27");
    expect(motivo(() => dataIso({ d: "2026-02-30" }, "d"))).toEqual({ status: 400, campos: { d: "data inválida (use AAAA-MM-DD)" } });
    expect(motivo(() => dataIso({ d: "27/11/2026" }, "d"))).toEqual({ status: 400, campos: { d: "data inválida (use AAAA-MM-DD)" } });
  });

  it("idDaRota aceita só inteiros positivos e devolve 404 para o resto", () => {
    expect(idDaRota("12")).toBe(12);
    expect(motivo(() => idDaRota("abc")).status).toBe(404);
    expect(motivo(() => idDaRota("0")).status).toBe(404);
  });

  it("exigirAlgo e presente", () => {
    expect(motivo(() => exigirAlgo({}))).toEqual({ status: 400 });
    expect(exigirAlgo({ a: 1 })).toEqual({ a: 1 });
    expect(presente({ a: undefined }, "a")).toBe(true);
    expect(presente({}, "a")).toBe(false);
  });
});

describe("roteador", () => {
  const r = criarRoteador();
  const h = () => null;
  r.add("GET", "/api/coisas/contagem", ["escritorio"], h);
  r.add("GET", "/api/coisas/:id", ["escritorio"], h);
  r.add("PATCH", "/api/coisas/:id/itens/:item_id", ["tablet"], h);

  it("acha a rota e extrai parâmetros", () => {
    const a = r.achar("PATCH", "/api/coisas/7/itens/9");
    expect(a.params).toEqual({ id: "7", item_id: "9" });
    expect(a.rota.papeis).toEqual(["tablet"]);
  });

  it("respeita a ordem de registro", () => {
    expect(r.achar("GET", "/api/coisas/contagem").params).toEqual({});
  });

  it("distingue caminho inexistente de método errado", () => {
    expect(r.achar("GET", "/api/nada")).toEqual({ rota: null, metodoErrado: false });
    expect(r.achar("DELETE", "/api/coisas/7")).toEqual({ rota: null, metodoErrado: true });
  });
});

describe("db", () => {
  it("padraoLike escapa curingas", () => {
    expect(padraoLike("50%_a\\b")).toBe("%50\\%\\_a\\\\b%");
  });
  it("comAtivo converte 0/1 em booleano", () => {
    expect(comAtivo({ id: 1, ativo: 1 })).toEqual({ id: 1, ativo: true });
    expect(comAtivo({ id: 1, ativo: 0 })).toEqual({ id: 1, ativo: false });
  });
});
```

- [ ] **Step 2: Rodar e confirmar a falha**

Run: `npx vitest run test/nucleo.test.js`
Expected: FAIL com "Failed to load url ../servidor/http.js" (ou similar).

- [ ] **Step 3: Criar `servidor/http.js`**

Arquivo `servidor/http.js`:

```js
/**
 * http.js | Utilitários HTTP da API do sistema: respostas JSON, erro com
 * status, leitura segura do corpo, relógio e IP do cliente.
 */

export class ErroHttp extends Error {
  /**
   * @param {number} status  código HTTP
   * @param {string} mensagem  texto para o usuário (português)
   * @param {object} extra  campos extras na resposta (campos, codigo, faltando...)
   */
  constructor(status, mensagem, extra = {}) {
    super(mensagem);
    this.status = status;
    this.extra = extra;
  }
}

export function json(dados, status = 200, cabecalhos = {}) {
  return new Response(JSON.stringify(dados), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", ...cabecalhos },
  });
}

export function respostaErro(erro) {
  if (erro instanceof ErroHttp) {
    return json({ erro: erro.message, ...erro.extra }, erro.status);
  }
  // Só o tipo e a mensagem técnica vão para o log — nunca dados de cliente.
  console.error("[api] erro interno:", erro?.name, erro?.message);
  return json({ erro: "Erro interno. Tente de novo." }, 500);
}

export async function lerJson(request) {
  let dados = null;
  try {
    dados = await request.json();
  } catch {
    dados = null;
  }
  if (!dados || typeof dados !== "object" || Array.isArray(dados)) {
    throw new ErroHttp(400, "Corpo da requisição inválido.");
  }
  return dados;
}

export const agoraIso = () => new Date().toISOString();
export const daquiA = (ms) => new Date(Date.now() + ms).toISOString();
export const ipDe = (request) => request.headers.get("CF-Connecting-IP") || "local";
```

- [ ] **Step 4: Criar `servidor/validar.js`**

Arquivo `servidor/validar.js`:

```js
/**
 * validar.js | Validação dos campos que chegam no corpo das requisições.
 * Todo erro vira 400 com { campos: { <campo>: <motivo> } }.
 */
import { ErroHttp } from "./http.js";

export function erroCampo(campo, motivo) {
  return new ErroHttp(400, "Dados inválidos.", { campos: { [campo]: motivo } });
}

const vazio = (v) => v === undefined || v === null || (typeof v === "string" && v.trim() === "");

export const presente = (dados, campo) => Object.hasOwn(dados, campo);

export function texto(dados, campo, { obrigatorio = false, max = 200 } = {}) {
  const v = dados[campo];
  if (vazio(v)) {
    if (obrigatorio) throw erroCampo(campo, "obrigatório");
    return null;
  }
  if (typeof v !== "string") throw erroCampo(campo, "deve ser texto");
  const t = v.trim();
  if (t.length > max) throw erroCampo(campo, `máximo de ${max} caracteres`);
  return t;
}

/** Lê vários campos de texto. regras = { campo: { obrigatorio, max } }. */
export function textos(dados, regras, { parcial = false } = {}) {
  const valores = {};
  for (const [campo, regra] of Object.entries(regras)) {
    if (parcial && !presente(dados, campo)) continue;
    valores[campo] = texto(dados, campo, regra);
  }
  return valores;
}

export function numero(dados, campo, { obrigatorio = false, min = -1e9, max = 1e9, inteiro = false, passo = null } = {}) {
  const v = dados[campo];
  if (vazio(v)) {
    if (obrigatorio) throw erroCampo(campo, "obrigatório");
    return null;
  }
  if (typeof v !== "number" || !Number.isFinite(v)) throw erroCampo(campo, "deve ser número");
  if (inteiro && !Number.isInteger(v)) throw erroCampo(campo, "deve ser número inteiro");
  if (v < min || v > max) throw erroCampo(campo, `deve estar entre ${min} e ${max}`);
  if (passo !== null && Math.abs(v / passo - Math.round(v / passo)) > 1e-9) {
    throw erroCampo(campo, `deve ser múltiplo de ${passo}`);
  }
  return v;
}

export function opcao(dados, campo, opcoes, { obrigatorio = false } = {}) {
  const v = dados[campo];
  if (vazio(v)) {
    if (obrigatorio) throw erroCampo(campo, "obrigatório");
    return null;
  }
  if (!opcoes.includes(v)) throw erroCampo(campo, `deve ser um de: ${opcoes.join(", ")}`);
  return v;
}

export function booleano(dados, campo) {
  const v = dados[campo];
  if (typeof v !== "boolean") throw erroCampo(campo, "deve ser verdadeiro ou falso");
  return v;
}

export function dataIso(dados, campo, { obrigatorio = false } = {}) {
  const v = dados[campo];
  if (vazio(v)) {
    if (obrigatorio) throw erroCampo(campo, "obrigatório");
    return null;
  }
  const valida =
    typeof v === "string" &&
    /^\d{4}-\d{2}-\d{2}$/.test(v) &&
    !Number.isNaN(Date.parse(`${v}T00:00:00Z`)) &&
    new Date(`${v}T00:00:00Z`).toISOString().slice(0, 10) === v;
  if (!valida) throw erroCampo(campo, "data inválida (use AAAA-MM-DD)");
  return v;
}

/** Parâmetro :id da URL. Qualquer coisa que não seja inteiro positivo é 404. */
export function idDaRota(valor) {
  const n = Number(valor);
  if (!Number.isInteger(n) || n < 1) throw new ErroHttp(404, "Não encontrado.");
  return n;
}

export function exigirAlgo(valores) {
  if (Object.keys(valores).length === 0) throw new ErroHttp(400, "Nada para salvar.");
  return valores;
}
```

- [ ] **Step 5: Criar `servidor/roteador.js`**

Arquivo `servidor/roteador.js`:

```js
/**
 * roteador.js | Roteador mínimo: padrões com :parametro, testados na ordem
 * de registro. Cada rota declara os papéis que podem usá-la.
 */

export function criarRoteador() {
  const rotas = [];

  /**
   * @param {string} metodo  "GET" | "POST" | "PUT" | "PATCH" | "DELETE"
   * @param {string} padrao  ex.: "/api/relatorios/:id/itens/:item_id"
   * @param {"publico" | string[]} papeis  "publico" ou ["escritorio", "tablet"]
   * @param {(ctx) => Promise<Response>} handler
   */
  function add(metodo, padrao, papeis, handler) {
    const nomes = [];
    const fonte = padrao.replace(/:(\w+)/g, (_, nome) => {
      nomes.push(nome);
      return "([^/]+)";
    });
    rotas.push({ metodo, re: new RegExp(`^${fonte}$`), nomes, papeis, handler });
  }

  function achar(metodo, caminho) {
    let caminhoExiste = false;
    for (const rota of rotas) {
      const m = caminho.match(rota.re);
      if (!m) continue;
      caminhoExiste = true;
      if (rota.metodo !== metodo) continue;
      const params = Object.fromEntries(rota.nomes.map((nome, i) => [nome, decodeURIComponent(m[i + 1])]));
      return { rota, params };
    }
    return { rota: null, metodoErrado: caminhoExiste };
  }

  return { add, achar };
}
```

- [ ] **Step 6: Criar `servidor/db.js`**

Arquivo `servidor/db.js`:

```js
/**
 * db.js | Pequenos utilitários sobre o D1.
 */
import { ErroHttp } from "./http.js";

/**
 * UPDATE <tabela> SET col = ?, ... WHERE id = ?
 * ATENÇÃO: tabela e nomes de coluna vêm SEMPRE do código (regras de
 * validação), nunca do corpo da requisição — só os valores são parâmetros.
 */
export function stmtAtualizar(env, tabela, id, valores) {
  const colunas = Object.keys(valores);
  if (colunas.length === 0) throw new ErroHttp(400, "Nada para salvar.");
  return env.DB.prepare(`UPDATE ${tabela} SET ${colunas.map((c) => `${c} = ?`).join(", ")} WHERE id = ?`)
    .bind(...colunas.map((c) => valores[c]), id);
}

export async function primeiroOu404(env, sql, params, mensagem = "Não encontrado.") {
  const linha = await env.DB.prepare(sql).bind(...params).first();
  if (!linha) throw new ErroHttp(404, mensagem);
  return linha;
}

/** Padrão para LIKE com os curingas do usuário escapados. Use com ESCAPE '\'. */
export const padraoLike = (q) => `%${q.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;

export const comAtivo = (linha) => ({ ...linha, ativo: linha.ativo === 1 });
```

- [ ] **Step 7: Rodar e confirmar que passa**

Run: `npx vitest run test/nucleo.test.js`
Expected: PASS.

- [ ] **Step 8: Commit**

```bash
git add servidor/http.js servidor/validar.js servidor/roteador.js servidor/db.js test/nucleo.test.js
git commit -m "Adiciona núcleo HTTP da API: erros, validação e roteador"
```

---

### Task 3: Criptografia e script do primeiro usuário

**Files:**
- Create: `servidor/cripto.js`
- Create: `scripts/criar-usuario.mjs`
- Test: `test/cripto.test.js`

**Interfaces:**
- Produces: `hex(buf) → string`; `gerarToken() → string` (64 hex); `sha256Hex(texto) → Promise<string>`; `derivar(senha, saltHex) → Promise<string>`; `hashSenha(senha) → Promise<{ hash, salt }>`; `conferirSenha(senha, hash, salt) → Promise<boolean>`; `gerarCodigo6() → string`.

- [ ] **Step 1: Escrever os testes (vão falhar)**

Arquivo `test/cripto.test.js`:

```js
import { it, expect } from "vitest";
import { gerarToken, sha256Hex, hashSenha, conferirSenha, gerarCodigo6 } from "../servidor/cripto.js";

it("sha256Hex bate com o vetor conhecido", async () => {
  expect(await sha256Hex("abc")).toBe("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
});

it("gerarToken produz 64 hex diferentes a cada chamada", () => {
  const a = gerarToken();
  expect(a).toMatch(/^[0-9a-f]{64}$/);
  expect(gerarToken()).not.toBe(a);
});

it("hashSenha + conferirSenha", async () => {
  const { hash, salt } = await hashSenha("senha-forte-123");
  expect(hash).toMatch(/^[0-9a-f]{64}$/);
  expect(salt).toMatch(/^[0-9a-f]{32}$/);
  expect(await conferirSenha("senha-forte-123", hash, salt)).toBe(true);
  expect(await conferirSenha("senha-errada", hash, salt)).toBe(false);
  const outro = await hashSenha("senha-forte-123");
  expect(outro.salt).not.toBe(salt);
});

it("gerarCodigo6 gera 6 dígitos", () => {
  for (let i = 0; i < 50; i++) expect(gerarCodigo6()).toMatch(/^\d{6}$/);
});
```

- [ ] **Step 2: Rodar e confirmar a falha**

Run: `npx vitest run test/cripto.test.js`
Expected: FAIL (módulo `servidor/cripto.js` inexistente).

- [ ] **Step 3: Criar `servidor/cripto.js`**

Arquivo `servidor/cripto.js`:

```js
/**
 * cripto.js | Tokens, hash e senhas com WebCrypto. Funciona igual no
 * runtime da Cloudflare e no Node 20+ (globalThis.crypto).
 */

const codificador = new TextEncoder();

// O Workers recusa PBKDF2 acima de 100 000 iterações.
export const ITERACOES_PBKDF2 = 100000;

export const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");

const deHex = (texto) => new Uint8Array(texto.match(/../g).map((par) => parseInt(par, 16)));

export function gerarToken() {
  return hex(crypto.getRandomValues(new Uint8Array(32)));
}

export async function sha256Hex(texto) {
  return hex(await crypto.subtle.digest("SHA-256", codificador.encode(texto)));
}

export async function derivar(senha, saltHex) {
  const chave = await crypto.subtle.importKey("raw", codificador.encode(senha), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", hash: "SHA-256", salt: deHex(saltHex), iterations: ITERACOES_PBKDF2 },
    chave,
    256
  );
  return hex(bits);
}

export async function hashSenha(senha) {
  const salt = hex(crypto.getRandomValues(new Uint8Array(16)));
  return { hash: await derivar(senha, salt), salt };
}

function iguaisEmTempoConstante(a, b) {
  if (a.length !== b.length) return false;
  let diferenca = 0;
  for (let i = 0; i < a.length; i++) diferenca |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diferenca === 0;
}

export async function conferirSenha(senha, hash, salt) {
  return iguaisEmTempoConstante(await derivar(senha, salt), hash);
}

export function gerarCodigo6() {
  const n = crypto.getRandomValues(new Uint32Array(1))[0] % 1000000;
  return String(n).padStart(6, "0");
}
```

- [ ] **Step 4: Rodar e confirmar que passa**

Run: `npx vitest run test/cripto.test.js`
Expected: PASS.

- [ ] **Step 5: Criar o script do primeiro usuário**

Arquivo `scripts/criar-usuario.mjs`:

```js
/**
 * criar-usuario.mjs | Gera o SQL que cria um usuário do escritório.
 * Usado só para o PRIMEIRO usuário; os demais são criados pela tela.
 *
 *   node scripts/criar-usuario.mjs "Nome" email@atraseven.com.br "senha com 10+ caracteres" > usuario.sql
 *   npx wrangler d1 execute atraseven-sistema --local --file usuario.sql    (ou --remote)
 *
 * O .sql contém o hash da senha: apague depois de usar (o .gitignore já o
 * ignora — o repositório é público).
 */
import { hashSenha } from "../servidor/cripto.js";

const [nome, email, senha] = process.argv.slice(2);
if (!nome || !email || !senha || senha.length < 10) {
  console.error('Uso: node scripts/criar-usuario.mjs "Nome" email "senha (mínimo 10 caracteres)" > usuario.sql');
  process.exit(1);
}

const sql = (s) => `'${s.replace(/'/g, "''")}'`;
const { hash, salt } = await hashSenha(senha);
console.log(
  "INSERT INTO usuarios_escritorio (nome, email, senha_hash, senha_salt, ativo, criado_em) VALUES " +
    `(${sql(nome)}, ${sql(email.trim().toLowerCase())}, ${sql(hash)}, ${sql(salt)}, 1, ${sql(new Date().toISOString())});`
);
```

- [ ] **Step 6: Conferir o script à mão**

Run: `node scripts/criar-usuario.mjs "Teste" Teste@Local.dev "senha-local-123"`
Expected: uma linha começando com `INSERT INTO usuarios_escritorio (...) VALUES ('Teste', 'teste@local.dev', '<64 hex>', '<32 hex>', 1, '<data ISO>');`

Run: `node scripts/criar-usuario.mjs "Teste" a@b.c curta; echo "saida=$?"`
Expected: mensagem de uso e `saida=1`.

- [ ] **Step 7: Commit**

```bash
git add servidor/cripto.js scripts/criar-usuario.mjs test/cripto.test.js
git commit -m "Adiciona criptografia de senhas e script do primeiro usuário"
```

---

### Task 4: Sessão, aplicação HTTP e login do escritório

**Files:**
- Create: `servidor/sessao.js`
- Create: `servidor/limites.js`
- Create: `servidor/app.js`
- Create: `servidor/rotas/index.js`
- Create: `servidor/rotas/sessao.js`
- Create: `functions/api/[[rota]].js`
- Create: `test/ajuda.js`
- Test: `test/sessao.test.js`

**Interfaces:**
- Consumes: `http.js`, `validar.js`, `roteador.js`, `cripto.js` (Tasks 2 e 3).
- Produces:
  - `sessao.js`: `NOME_COOKIE = "atra_sessao"`; `DURACAO_MS = { escritorio, tablet }`; `cookieSessao(token, tipo) → string`; `COOKIE_APAGAR`; `lerToken(request) → string|null`; `criarSessao(env, tipo, refId) → Promise<token>`; `carregarSessao(env, request) → Promise<{ id, tipo, refId, nome, token } | null>`; `encerrarSessao(env, sessaoId)`.
  - `limites.js`: `estaBloqueado(env, chave, maximo, janelaMs) → Promise<boolean>`; `registrarTentativa(env, chave, janelaMs)`; `limparTentativas(env, chave)`.
  - `app.js`: `handle(request, env) → Promise<Response>`.
  - `rotas/index.js`: `registradores` (array de `registrar(add)`). Cada tarefa seguinte reescreve este arquivo acrescentando o seu registrador.
  - O handler de rota recebe `ctx = { request, env, url, params, sessao }`.
  - `test/ajuda.js`: `BASE`; `chamar(metodo, caminho, { corpo, cookie, tecnico, cabecalhos, form }) → { status, dados, res }`; `cookieDe(res)`; `criarUsuario(opcoes) → { id, email, senha }`; `entrarEscritorio(opcoes) → { id, email, senha, cookie }`; `criarTecnico(nome, ativo = true) → id`; `ativarTablet(cookieEscritorio, nome) → cookie` (usa as rotas da Task 5).
  - Rotas: `POST /api/escritorio/login`, `POST /api/escritorio/logout`, `GET /api/sessao`.

- [ ] **Step 1: Criar os auxiliares de teste**

Arquivo `test/ajuda.js`:

```js
/**
 * ajuda.js | Auxiliares dos testes da API: chamam handle() direto, com os
 * bindings locais do D1/R2.
 */
import { env } from "cloudflare:test";
import { handle } from "../servidor/app.js";
import { hashSenha } from "../servidor/cripto.js";

export const BASE = "https://teste.local";

export async function chamar(metodo, caminho, { corpo, cookie, tecnico, cabecalhos = {}, form } = {}) {
  const h = new Headers(cabecalhos);
  if (metodo !== "GET" && !h.has("Origin")) h.set("Origin", BASE);
  if (cookie) h.set("Cookie", cookie);
  if (tecnico) h.set("X-Tecnico", String(tecnico));
  let body;
  if (form) {
    body = form;
  } else if (corpo !== undefined) {
    h.set("Content-Type", "application/json");
    body = typeof corpo === "string" ? corpo : JSON.stringify(corpo);
  }
  const res = await handle(new Request(BASE + caminho, { method: metodo, headers: h, body }), env);
  const tipo = res.headers.get("Content-Type") || "";
  const dados = tipo.includes("application/json") ? await res.json() : null;
  return { status: res.status, dados, res };
}

export function cookieDe(res) {
  const valor = res.headers.get("Set-Cookie");
  return valor ? valor.split(";")[0] : null;
}

export async function criarUsuario({ nome = "Ana Escritório", email = "ana@atraseven.com.br", senha = "senha-forte-123", ativo = true } = {}) {
  const { hash, salt } = await hashSenha(senha);
  const linha = await env.DB.prepare(
    "INSERT INTO usuarios_escritorio (nome, email, senha_hash, senha_salt, ativo, criado_em) VALUES (?, ?, ?, ?, ?, ?) RETURNING id"
  ).bind(nome, email, hash, salt, ativo ? 1 : 0, new Date().toISOString()).first();
  return { id: linha.id, email, senha };
}

export async function entrarEscritorio(opcoes) {
  const usuario = await criarUsuario(opcoes);
  const { res } = await chamar("POST", "/api/escritorio/login", { corpo: { email: usuario.email, senha: usuario.senha } });
  return { ...usuario, cookie: cookieDe(res) };
}

export async function criarTecnico(nome = "João Técnico", ativo = true) {
  const linha = await env.DB.prepare("INSERT INTO tecnicos (nome, ativo, criado_em) VALUES (?, ?, ?) RETURNING id")
    .bind(nome, ativo ? 1 : 0, new Date().toISOString()).first();
  return linha.id;
}

export async function ativarTablet(cookieEscritorio, nome = "Tablet 1") {
  const { dados } = await chamar("POST", "/api/tablets/codigo", { corpo: { nome }, cookie: cookieEscritorio });
  const { res } = await chamar("POST", "/api/tablets/ativar", { corpo: { codigo: dados.codigo } });
  return cookieDe(res);
}
```

- [ ] **Step 2: Escrever os testes de sessão (vão falhar)**

Arquivo `test/sessao.test.js`:

```js
import { env } from "cloudflare:test";
import { describe, it, expect } from "vitest";
import { BASE, chamar, cookieDe, criarUsuario, entrarEscritorio } from "./ajuda.js";
import { onRequest } from "../functions/api/[[rota]].js";

const login = (corpo, cabecalhos) => chamar("POST", "/api/escritorio/login", { corpo, cabecalhos });

describe("login do escritório", () => {
  it("entra com e-mail (sem diferenciar maiúsculas) e senha certos", async () => {
    const u = await criarUsuario();
    const { status, dados, res } = await login({ email: "ANA@atraseven.com.br", senha: u.senha });
    expect(status).toBe(200);
    expect(dados).toEqual({ papel: "escritorio", nome: "Ana Escritório" });
    expect(res.headers.get("Set-Cookie")).toMatch(
      /^atra_sessao=[0-9a-f]{64}; Path=\/; HttpOnly; Secure; SameSite=Strict; Max-Age=28800$/
    );
  });

  it("senha errada e e-mail inexistente recebem a mesma resposta", async () => {
    await criarUsuario();
    const errada = await login({ email: "ana@atraseven.com.br", senha: "outra-senha-1" });
    const inexistente = await login({ email: "ninguem@atraseven.com.br", senha: "outra-senha-1" });
    expect(errada.status).toBe(401);
    expect(inexistente.status).toBe(401);
    expect(errada.dados).toEqual({ erro: "E-mail ou senha inválidos." });
    expect(inexistente.dados).toEqual(errada.dados);
  });

  it("usuário desativado não entra", async () => {
    const u = await criarUsuario({ ativo: false });
    expect((await login({ email: u.email, senha: u.senha })).status).toBe(401);
  });

  it("bloqueia o IP após 5 falhas e libera depois de 15 minutos", async () => {
    const u = await criarUsuario();
    const ip = { "CF-Connecting-IP": "200.1.2.3" };
    for (let i = 0; i < 5; i++) {
      expect((await login({ email: u.email, senha: "errada-123456" }, ip)).status).toBe(401);
    }
    const bloqueado = await login({ email: u.email, senha: u.senha }, ip);
    expect(bloqueado.status).toBe(429);
    expect(bloqueado.dados.erro).toBe("Muitas tentativas. Aguarde 15 minutos e tente de novo.");

    const ha16min = new Date(Date.now() - 16 * 60 * 1000).toISOString();
    await env.DB.prepare("UPDATE tentativas SET janela_inicio = ?").bind(ha16min).run();
    expect((await login({ email: u.email, senha: u.senha }, ip)).status).toBe(200);
  });

  it("bloqueia o e-mail após 5 falhas vindas de IPs diferentes", async () => {
    const u = await criarUsuario();
    for (let i = 0; i < 5; i++) {
      await login({ email: u.email, senha: "errada-123456" }, { "CF-Connecting-IP": `10.0.0.${i}` });
    }
    expect((await login({ email: u.email, senha: u.senha }, { "CF-Connecting-IP": "10.0.0.99" })).status).toBe(429);
  });
});

describe("sessão", () => {
  it("sem cookie, /api/sessao responde 401 com codigo sem_sessao", async () => {
    const { status, dados } = await chamar("GET", "/api/sessao");
    expect(status).toBe(401);
    expect(dados).toEqual({ erro: "Sessão expirada. Entre novamente.", codigo: "sem_sessao" });
  });

  it("com cookie, devolve o papel e renova o cookie", async () => {
    const { cookie } = await entrarEscritorio();
    const { status, dados, res } = await chamar("GET", "/api/sessao", { cookie });
    expect(status).toBe(200);
    expect(dados).toEqual({ papel: "escritorio", nome: "Ana Escritório" });
    expect(cookieDe(res)).toBe(cookie);
  });

  it("sessão expirada é recusada", async () => {
    const { cookie } = await entrarEscritorio();
    await env.DB.prepare("UPDATE sessoes SET expira_em = ?").bind(new Date(Date.now() - 1000).toISOString()).run();
    expect((await chamar("GET", "/api/sessao", { cookie })).status).toBe(401);
  });

  it("logout apaga a sessão e o cookie", async () => {
    const { cookie } = await entrarEscritorio();
    const { status, res } = await chamar("POST", "/api/escritorio/logout", { cookie });
    expect(status).toBe(200);
    expect(res.headers.get("Set-Cookie")).toContain("Max-Age=0");
    expect((await chamar("GET", "/api/sessao", { cookie })).status).toBe(401);
  });
});

describe("proteções gerais", () => {
  it("escrita com Origin de outro site é recusada (CSRF)", async () => {
    const u = await criarUsuario();
    const { status, dados } = await login({ email: u.email, senha: u.senha }, { Origin: "https://malicioso.example" });
    expect(status).toBe(403);
    expect(dados).toEqual({ erro: "Origem não permitida." });
  });

  it("rota inexistente é 404 e método errado é 405, ambos em JSON", async () => {
    expect(await chamar("GET", "/api/nada")).toMatchObject({ status: 404, dados: { erro: "Não encontrado." } });
    expect(await chamar("PUT", "/api/sessao")).toMatchObject({ status: 405, dados: { erro: "Método não permitido." } });
  });

  it("corpo inválido é 400", async () => {
    expect((await chamar("POST", "/api/escritorio/login", { corpo: "{quebrado" })).status).toBe(400);
  });

  it("toda resposta tem no-store, nosniff e noindex", async () => {
    const { res } = await chamar("GET", "/api/sessao");
    expect(res.headers.get("Cache-Control")).toBe("no-store");
    expect(res.headers.get("X-Content-Type-Options")).toBe("nosniff");
    expect(res.headers.get("X-Robots-Tag")).toBe("noindex, nofollow");
  });

  it("a Pages Function repassa para o servidor", async () => {
    const res = await onRequest({ request: new Request(`${BASE}/api/sessao`), env });
    expect(res.status).toBe(401);
  });
});
```

- [ ] **Step 3: Rodar e confirmar a falha**

Run: `npx vitest run test/sessao.test.js`
Expected: FAIL (módulos `servidor/app.js` e `functions/api/[[rota]].js` inexistentes).

- [ ] **Step 4: Criar `servidor/sessao.js`**

Arquivo `servidor/sessao.js`:

```js
/**
 * sessao.js | Sessões do escritório (8 h) e dos tablets (365 dias), ambas
 * deslizantes. O cookie leva um token aleatório; o banco guarda só o
 * SHA-256 dele.
 */
import { gerarToken, sha256Hex } from "./cripto.js";
import { agoraIso, daquiA } from "./http.js";

export const NOME_COOKIE = "atra_sessao";
export const DURACAO_MS = {
  escritorio: 8 * 60 * 60 * 1000,
  tablet: 365 * 24 * 60 * 60 * 1000,
};

export function cookieSessao(token, tipo) {
  const maxAge = Math.floor(DURACAO_MS[tipo] / 1000);
  return `${NOME_COOKIE}=${token}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${maxAge}`;
}

export const COOKIE_APAGAR = `${NOME_COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=0`;

export function lerToken(request) {
  const cabecalho = request.headers.get("Cookie") || "";
  for (const parte of cabecalho.split(";")) {
    const [nome, ...resto] = parte.trim().split("=");
    if (nome !== NOME_COOKIE) continue;
    const valor = resto.join("=");
    return /^[0-9a-f]{64}$/.test(valor) ? valor : null;
  }
  return null;
}

export async function criarSessao(env, tipo, refId) {
  const token = gerarToken();
  await env.DB.prepare("INSERT INTO sessoes (tipo, ref_id, token_hash, expira_em, criado_em) VALUES (?, ?, ?, ?, ?)")
    .bind(tipo, refId, await sha256Hex(token), daquiA(DURACAO_MS[tipo]), agoraIso())
    .run();
  return token;
}

/** Devolve a sessão válida (e renova a validade) ou null. */
export async function carregarSessao(env, request) {
  const token = lerToken(request);
  if (!token) return null;
  const agora = agoraIso();
  const sessao = await env.DB.prepare("SELECT id, tipo, ref_id FROM sessoes WHERE token_hash = ? AND expira_em > ?")
    .bind(await sha256Hex(token), agora)
    .first();
  if (!sessao) return null;

  const dono =
    sessao.tipo === "escritorio"
      ? await env.DB.prepare("SELECT nome FROM usuarios_escritorio WHERE id = ? AND ativo = 1").bind(sessao.ref_id).first()
      : await env.DB.prepare("SELECT nome FROM tablets WHERE id = ? AND revogado_em IS NULL").bind(sessao.ref_id).first();
  if (!dono) return null;

  const renovacoes = [
    env.DB.prepare("UPDATE sessoes SET expira_em = ? WHERE id = ?").bind(daquiA(DURACAO_MS[sessao.tipo]), sessao.id),
  ];
  if (sessao.tipo === "tablet") {
    renovacoes.push(env.DB.prepare("UPDATE tablets SET ultimo_uso_em = ? WHERE id = ?").bind(agora, sessao.ref_id));
  }
  await env.DB.batch(renovacoes);

  return { id: sessao.id, tipo: sessao.tipo, refId: sessao.ref_id, nome: dono.nome, token };
}

export async function encerrarSessao(env, sessaoId) {
  await env.DB.prepare("DELETE FROM sessoes WHERE id = ?").bind(sessaoId).run();
}
```

- [ ] **Step 5: Criar `servidor/limites.js`**

Arquivo `servidor/limites.js`:

```js
/**
 * limites.js | Contagem de tentativas por chave (ex.: "login-ip:1.2.3.4")
 * numa janela de tempo, guardada no D1 — vale para todas as instâncias.
 */
import { agoraIso } from "./http.js";

export async function estaBloqueado(env, chave, maximo, janelaMs) {
  const t = await env.DB.prepare("SELECT janela_inicio, contagem FROM tentativas WHERE chave = ?").bind(chave).first();
  if (!t) return false;
  if (Date.parse(t.janela_inicio) + janelaMs <= Date.now()) return false;
  return t.contagem >= maximo;
}

export async function registrarTentativa(env, chave, janelaMs) {
  const limite = new Date(Date.now() - janelaMs).toISOString();
  // No SQLite, todas as expressões do SET leem os valores ANTIGOS da linha.
  await env.DB.prepare(
    `INSERT INTO tentativas (chave, janela_inicio, contagem) VALUES (?1, ?2, 1)
     ON CONFLICT(chave) DO UPDATE SET
       contagem      = CASE WHEN janela_inicio <= ?3 THEN 1  ELSE contagem + 1 END,
       janela_inicio = CASE WHEN janela_inicio <= ?3 THEN ?2 ELSE janela_inicio END`
  ).bind(chave, agoraIso(), limite).run();
}

export async function limparTentativas(env, chave) {
  await env.DB.prepare("DELETE FROM tentativas WHERE chave = ?").bind(chave).run();
}
```

- [ ] **Step 6: Criar a rota de sessão**

Arquivo `servidor/rotas/sessao.js`:

```js
/**
 * rotas/sessao.js | Login e logout do escritório e consulta da sessão.
 */
import { json, lerJson, ErroHttp, ipDe } from "../http.js";
import { texto } from "../validar.js";
import { conferirSenha, derivar } from "../cripto.js";
import { criarSessao, cookieSessao, encerrarSessao, COOKIE_APAGAR } from "../sessao.js";
import { estaBloqueado, registrarTentativa, limparTentativas } from "../limites.js";

const QUINZE_MIN = 15 * 60 * 1000;
const MAX_FALHAS = 5;
// Com e-mail inexistente o PBKDF2 roda do mesmo jeito, com este salt
// descartável, para o tempo de resposta não revelar quais e-mails existem.
const SALT_DESCARTAVEL = "0".repeat(32);

export function registrar(add) {
  add("POST", "/api/escritorio/login", "publico", async ({ request, env }) => {
    const dados = await lerJson(request);
    const email = texto(dados, "email", { obrigatorio: true, max: 200 }).toLowerCase();
    const senha = typeof dados.senha === "string" ? dados.senha : "";
    const chaveIp = `login-ip:${ipDe(request)}`;
    const chaveEmail = `login-email:${email}`;

    if ((await estaBloqueado(env, chaveIp, MAX_FALHAS, QUINZE_MIN)) || (await estaBloqueado(env, chaveEmail, MAX_FALHAS, QUINZE_MIN))) {
      throw new ErroHttp(429, "Muitas tentativas. Aguarde 15 minutos e tente de novo.");
    }

    const usuario = await env.DB.prepare(
      "SELECT id, nome, senha_hash, senha_salt FROM usuarios_escritorio WHERE email = ? AND ativo = 1"
    ).bind(email).first();

    let ok = false;
    if (usuario) ok = await conferirSenha(senha, usuario.senha_hash, usuario.senha_salt);
    else await derivar(senha, SALT_DESCARTAVEL);

    if (!ok) {
      await registrarTentativa(env, chaveIp, QUINZE_MIN);
      await registrarTentativa(env, chaveEmail, QUINZE_MIN);
      throw new ErroHttp(401, "E-mail ou senha inválidos.");
    }

    await limparTentativas(env, chaveEmail);
    const token = await criarSessao(env, "escritorio", usuario.id);
    return json({ papel: "escritorio", nome: usuario.nome }, 200, { "Set-Cookie": cookieSessao(token, "escritorio") });
  });

  add("POST", "/api/escritorio/logout", ["escritorio"], async ({ env, sessao }) => {
    await encerrarSessao(env, sessao.id);
    return json({ ok: true }, 200, { "Set-Cookie": COOKIE_APAGAR });
  });

  add("GET", "/api/sessao", ["escritorio", "tablet"], async ({ sessao }) => json({ papel: sessao.tipo, nome: sessao.nome }));
}
```

- [ ] **Step 7: Criar a lista de rotas**

Arquivo `servidor/rotas/index.js`:

```js
/**
 * rotas/index.js | Todos os registradores de rota, na ordem de registro.
 */
import { registrar as sessao } from "./sessao.js";

export const registradores = [sessao];
```

- [ ] **Step 8: Criar `servidor/app.js`**

Arquivo `servidor/app.js`:

```js
/**
 * app.js | Porta de entrada da API do sistema: checagem de Origin, rota,
 * sessão, papel e cabeçalhos de segurança. Chamado pela Pages Function
 * functions/api/[[rota]].js e direto pelos testes.
 */
import { criarRoteador } from "./roteador.js";
import { ErroHttp, respostaErro } from "./http.js";
import { carregarSessao, cookieSessao } from "./sessao.js";
import { registradores } from "./rotas/index.js";

const roteador = criarRoteador();
for (const registrar of registradores) registrar(roteador.add);

const ESCRITA = new Set(["POST", "PUT", "PATCH", "DELETE"]);

export async function handle(request, env) {
  let resposta;
  try {
    resposta = await processar(request, env);
  } catch (erro) {
    resposta = respostaErro(erro);
  }
  const cabecalhos = new Headers(resposta.headers);
  if (!cabecalhos.has("Cache-Control")) cabecalhos.set("Cache-Control", "no-store");
  cabecalhos.set("X-Content-Type-Options", "nosniff");
  cabecalhos.set("X-Robots-Tag", "noindex, nofollow");
  return new Response(resposta.body, { status: resposta.status, headers: cabecalhos });
}

async function processar(request, env) {
  const url = new URL(request.url);

  // Front e API têm a mesma origem. Escrita vinda de outra origem é
  // recusada (CSRF), somada ao SameSite=Strict do cookie.
  if (ESCRITA.has(request.method) && request.headers.get("Origin") !== url.origin) {
    throw new ErroHttp(403, "Origem não permitida.");
  }

  const achado = roteador.achar(request.method, url.pathname);
  if (!achado.rota) {
    throw achado.metodoErrado ? new ErroHttp(405, "Método não permitido.") : new ErroHttp(404, "Não encontrado.");
  }

  const ctx = { request, env, url, params: achado.params, sessao: null };
  if (achado.rota.papeis !== "publico") {
    ctx.sessao = await carregarSessao(env, request);
    if (!ctx.sessao) throw new ErroHttp(401, "Sessão expirada. Entre novamente.", { codigo: "sem_sessao" });
    if (!achado.rota.papeis.includes(ctx.sessao.tipo)) throw new ErroHttp(403, "Sem permissão para esta ação.");
  }

  const resposta = await achado.rota.handler(ctx);

  // Sessão deslizante: o cookie é reemitido a cada resposta autenticada.
  if (!ctx.sessao || resposta.headers.has("Set-Cookie")) return resposta;
  const cabecalhos = new Headers(resposta.headers);
  cabecalhos.append("Set-Cookie", cookieSessao(ctx.sessao.token, ctx.sessao.tipo));
  return new Response(resposta.body, { status: resposta.status, headers: cabecalhos });
}
```

- [ ] **Step 9: Criar a Pages Function**

Arquivo `functions/api/[[rota]].js`:

```js
/**
 * Pages Function catch-all: toda requisição /api/* cai aqui e segue para
 * o servidor do sistema. As regras ficam em servidor/ (testáveis).
 * O _headers do Pages NÃO se aplica a respostas de Functions — os
 * cabeçalhos de segurança da API são postos em servidor/app.js.
 */
import { handle } from "../../servidor/app.js";

export const onRequest = ({ request, env }) => handle(request, env);
```

- [ ] **Step 10: Rodar e confirmar que passa**

Run: `npx vitest run test/sessao.test.js`
Expected: PASS.

- [ ] **Step 11: Rodar todos os testes**

Run: `npm test`
Expected: PASS em todos os arquivos.

- [ ] **Step 12: Commit**

```bash
git add servidor/sessao.js servidor/limites.js servidor/app.js servidor/rotas/index.js servidor/rotas/sessao.js "functions/api/[[rota]].js" test/ajuda.js test/sessao.test.js
git commit -m "Adiciona sessão, login do escritório e porta de entrada da API"
```

---

### Task 5: Tablets (código de ativação, ativar, listar, revogar)

**Files:**
- Create: `servidor/rotas/tablets.js`
- Modify: `servidor/rotas/index.js` (reescrever)
- Test: `test/tablets.test.js`

**Interfaces:**
- Consumes: `criarSessao`, `cookieSessao` (Task 4); `estaBloqueado`, `registrarTentativa` (Task 4); `gerarCodigo6`, `sha256Hex` (Task 3).
- Produces: rotas `POST /api/tablets/codigo` (escritório) `{ nome } → 201 { codigo, expira_em }`; `POST /api/tablets/ativar` (público) `{ codigo } → 201 { papel: "tablet", nome }` + cookie; `GET /api/tablets` (escritório) → `[{ id, nome, criado_em, ultimo_uso_em, revogado_em }]`; `POST /api/tablets/:id/revogar` (escritório) → `{ ok: true }`.

- [ ] **Step 1: Escrever os testes (vão falhar)**

Arquivo `test/tablets.test.js`:

```js
import { env } from "cloudflare:test";
import { describe, it, expect } from "vitest";
import { chamar, cookieDe, entrarEscritorio, ativarTablet } from "./ajuda.js";

const gerar = (cookie, nome = "Tablet 1") => chamar("POST", "/api/tablets/codigo", { corpo: { nome }, cookie });
const ativar = (codigo, ip = "local") => chamar("POST", "/api/tablets/ativar", { corpo: { codigo }, cabecalhos: { "CF-Connecting-IP": ip } });

describe("código de ativação", () => {
  it("o escritório gera um código de 6 dígitos válido por 10 minutos", async () => {
    const { cookie } = await entrarEscritorio();
    const { status, dados } = await gerar(cookie);
    expect(status).toBe(201);
    expect(dados.codigo).toMatch(/^\d{6}$/);
    const minutos = (Date.parse(dados.expira_em) - Date.now()) / 60000;
    expect(minutos).toBeGreaterThan(9.9);
    expect(minutos).toBeLessThanOrEqual(10);
  });

  it("exige nome do tablet", async () => {
    const { cookie } = await entrarEscritorio();
    expect((await chamar("POST", "/api/tablets/codigo", { corpo: {}, cookie })).status).toBe(400);
  });

  it("o banco guarda só o hash do código", async () => {
    const { cookie } = await entrarEscritorio();
    const { dados } = await gerar(cookie);
    const linha = await env.DB.prepare("SELECT codigo_hash FROM codigos_ativacao").first();
    expect(linha.codigo_hash).not.toContain(dados.codigo);
    expect(linha.codigo_hash).toMatch(/^[0-9a-f]{64}$/);
  });
});

describe("ativação", () => {
  it("ativa o tablet com o código e dá cookie de 365 dias", async () => {
    const { cookie } = await entrarEscritorio();
    const { dados: c } = await gerar(cookie, "Tablet Galpão");
    const { status, dados, res } = await ativar(c.codigo);
    expect(status).toBe(201);
    expect(dados).toEqual({ papel: "tablet", nome: "Tablet Galpão" });
    expect(res.headers.get("Set-Cookie")).toContain("Max-Age=31536000");
    const sessao = await chamar("GET", "/api/sessao", { cookie: cookieDe(res) });
    expect(sessao.dados).toEqual({ papel: "tablet", nome: "Tablet Galpão" });
  });

  it("o código só serve uma vez", async () => {
    const { cookie } = await entrarEscritorio();
    const { dados: c } = await gerar(cookie);
    expect((await ativar(c.codigo)).status).toBe(201);
    const segunda = await ativar(c.codigo);
    expect(segunda.status).toBe(400);
    expect(segunda.dados.erro).toBe("Código inválido ou expirado. Peça um novo código ao escritório.");
  });

  it("código expirado não serve", async () => {
    const { cookie } = await entrarEscritorio();
    const { dados: c } = await gerar(cookie);
    await env.DB.prepare("UPDATE codigos_ativacao SET expira_em = ?").bind(new Date(Date.now() - 1000).toISOString()).run();
    expect((await ativar(c.codigo)).status).toBe(400);
  });

  it("5 códigos errados invalidam o código válido", async () => {
    const { cookie } = await entrarEscritorio();
    const { dados: c } = await gerar(cookie);
    const errado = c.codigo === "000000" ? "111111" : "000000";
    for (let i = 0; i < 5; i++) expect((await ativar(errado)).status).toBe(400);
    expect((await ativar(c.codigo)).status).toBe(400);
  });

  it("limita a 10 tentativas por hora por IP", async () => {
    for (let i = 0; i < 10; i++) expect((await ativar("123", "9.9.9.9")).status).toBe(400);
    const r = await ativar("123", "9.9.9.9");
    expect(r.status).toBe(429);
    expect(r.dados.erro).toBe("Muitas tentativas. Aguarde uma hora e tente de novo.");
  });
});

describe("gestão de tablets", () => {
  it("lista e revoga; o tablet revogado perde o acesso na hora", async () => {
    const { cookie } = await entrarEscritorio();
    const tablet = await ativarTablet(cookie, "Tablet 1");
    const lista = await chamar("GET", "/api/tablets", { cookie });
    expect(lista.dados).toHaveLength(1);
    expect(lista.dados[0]).toMatchObject({ nome: "Tablet 1", revogado_em: null });
    expect(lista.dados[0].ultimo_uso_em).not.toBeNull();

    const r = await chamar("POST", `/api/tablets/${lista.dados[0].id}/revogar`, { cookie });
    expect(r).toMatchObject({ status: 200, dados: { ok: true } });
    expect((await chamar("GET", "/api/sessao", { cookie: tablet })).status).toBe(401);
    const depois = await chamar("GET", "/api/tablets", { cookie });
    expect(depois.dados[0].revogado_em).not.toBeNull();
  });

  it("revogar tablet inexistente é 404", async () => {
    const { cookie } = await entrarEscritorio();
    expect((await chamar("POST", "/api/tablets/999/revogar", { cookie })).status).toBe(404);
  });

  it("tablet não gera código nem lista tablets", async () => {
    const { cookie } = await entrarEscritorio();
    const tablet = await ativarTablet(cookie);
    expect((await gerar(tablet)).status).toBe(403);
    expect((await chamar("GET", "/api/tablets", { cookie: tablet })).status).toBe(403);
  });
});
```

- [ ] **Step 2: Rodar e confirmar a falha**

Run: `npx vitest run test/tablets.test.js`
Expected: FAIL (rotas inexistentes → 404).

- [ ] **Step 3: Criar `servidor/rotas/tablets.js`**

Arquivo `servidor/rotas/tablets.js`:

```js
/**
 * rotas/tablets.js | Autorização de tablets: o escritório gera um código
 * de 6 dígitos (10 min, uso único) e o tablet troca o código por uma
 * credencial de longa duração, que o escritório pode revogar.
 */
import { json, lerJson, ErroHttp, agoraIso, daquiA, ipDe } from "../http.js";
import { texto, idDaRota } from "../validar.js";
import { gerarCodigo6, sha256Hex } from "../cripto.js";
import { criarSessao, cookieSessao } from "../sessao.js";
import { estaBloqueado, registrarTentativa } from "../limites.js";
import { primeiroOu404 } from "../db.js";

const DEZ_MIN = 10 * 60 * 1000;
const UMA_HORA = 60 * 60 * 1000;
const MAX_TENTATIVAS_IP = 10;
const MAX_ERROS_CODIGO = 5;
const CODIGO_INVALIDO = "Código inválido ou expirado. Peça um novo código ao escritório.";

export function registrar(add) {
  add("POST", "/api/tablets/codigo", ["escritorio"], async ({ request, env }) => {
    const nome = texto(await lerJson(request), "nome", { obrigatorio: true, max: 60 });
    const codigo = gerarCodigo6();
    const expiraEm = daquiA(DEZ_MIN);
    await env.DB.prepare("INSERT INTO codigos_ativacao (nome, codigo_hash, expira_em, criado_em) VALUES (?, ?, ?, ?)")
      .bind(nome, await sha256Hex(codigo), expiraEm, agoraIso())
      .run();
    return json({ codigo, expira_em: expiraEm }, 201);
  });

  add("POST", "/api/tablets/ativar", "publico", async ({ request, env }) => {
    const chave = `ativar-ip:${ipDe(request)}`;
    if (await estaBloqueado(env, chave, MAX_TENTATIVAS_IP, UMA_HORA)) {
      throw new ErroHttp(429, "Muitas tentativas. Aguarde uma hora e tente de novo.");
    }
    await registrarTentativa(env, chave, UMA_HORA);

    const dados = await lerJson(request);
    const codigo = typeof dados.codigo === "string" ? dados.codigo.trim() : "";
    const agora = agoraIso();
    const achado = /^\d{6}$/.test(codigo)
      ? await env.DB.prepare(
          "SELECT id, nome FROM codigos_ativacao WHERE codigo_hash = ? AND usado_em IS NULL AND expira_em > ? AND tentativas_erradas < ?"
        ).bind(await sha256Hex(codigo), agora, MAX_ERROS_CODIGO).first()
      : null;

    if (!achado) {
      // Cada erro conta contra TODOS os códigos válidos no momento: com 5
      // erros eles deixam de valer, o que torna o chute inviável.
      await env.DB.prepare("UPDATE codigos_ativacao SET tentativas_erradas = tentativas_erradas + 1 WHERE usado_em IS NULL AND expira_em > ?")
        .bind(agora)
        .run();
      throw new ErroHttp(400, CODIGO_INVALIDO);
    }

    const marcado = await env.DB.prepare("UPDATE codigos_ativacao SET usado_em = ? WHERE id = ? AND usado_em IS NULL")
      .bind(agora, achado.id)
      .run();
    if (marcado.meta.changes !== 1) throw new ErroHttp(400, CODIGO_INVALIDO);

    const tablet = await env.DB.prepare("INSERT INTO tablets (nome, criado_em, ultimo_uso_em) VALUES (?, ?, ?) RETURNING id")
      .bind(achado.nome, agora, agora)
      .first();
    const token = await criarSessao(env, "tablet", tablet.id);
    return json({ papel: "tablet", nome: achado.nome }, 201, { "Set-Cookie": cookieSessao(token, "tablet") });
  });

  add("GET", "/api/tablets", ["escritorio"], async ({ env }) => {
    const { results } = await env.DB.prepare(
      "SELECT id, nome, criado_em, ultimo_uso_em, revogado_em FROM tablets ORDER BY revogado_em IS NOT NULL, nome, id"
    ).all();
    return json(results);
  });

  add("POST", "/api/tablets/:id/revogar", ["escritorio"], async ({ env, params }) => {
    const id = idDaRota(params.id);
    await primeiroOu404(env, "SELECT id FROM tablets WHERE id = ?", [id], "Tablet não encontrado.");
    await env.DB.batch([
      env.DB.prepare("UPDATE tablets SET revogado_em = ? WHERE id = ? AND revogado_em IS NULL").bind(agoraIso(), id),
      env.DB.prepare("DELETE FROM sessoes WHERE tipo = 'tablet' AND ref_id = ?").bind(id),
    ]);
    return json({ ok: true });
  });
}
```

- [ ] **Step 4: Registrar as rotas**

Arquivo `servidor/rotas/index.js`:

```js
/**
 * rotas/index.js | Todos os registradores de rota, na ordem de registro.
 */
import { registrar as sessao } from "./sessao.js";
import { registrar as tablets } from "./tablets.js";

export const registradores = [sessao, tablets];
```

- [ ] **Step 5: Rodar e confirmar que passa**

Run: `npx vitest run test/tablets.test.js`
Expected: PASS.

- [ ] **Step 6: Rodar todos os testes e fazer commit**

Run: `npm test`
Expected: PASS.

```bash
git add servidor/rotas/tablets.js servidor/rotas/index.js test/tablets.test.js
git commit -m "Adiciona autorização de tablets por código de 6 dígitos"
```

---

### Task 6: Usuários do escritório e técnicos

**Files:**
- Create: `servidor/rotas/usuarios.js`
- Create: `servidor/rotas/tecnicos.js`
- Modify: `servidor/rotas/index.js` (reescrever)
- Test: `test/usuarios-tecnicos.test.js`

**Interfaces:**
- Consumes: `hashSenha` (Task 3); `stmtAtualizar`, `primeiroOu404`, `comAtivo` (Task 2).
- Produces:
  - `GET /api/usuarios` → `[{ id, nome, email, ativo }]`; `POST /api/usuarios` `{ nome, email, senha }` → 201; `PATCH /api/usuarios/:id` `{ nome?, senha?, ativo? }`. Todas só para o escritório.
  - `GET /api/tecnicos` (escritório: todos; tablet: só ativos) → `[{ id, nome, ativo }]`; `POST /api/tecnicos` `{ nome }` → 201; `PATCH /api/tecnicos/:id` `{ nome?, ativo? }`. POST e PATCH só para o escritório.

- [ ] **Step 1: Escrever os testes (vão falhar)**

Arquivo `test/usuarios-tecnicos.test.js`:

```js
import { describe, it, expect } from "vitest";
import { chamar, entrarEscritorio, ativarTablet, criarTecnico } from "./ajuda.js";

describe("usuários do escritório", () => {
  it("cria usuário, que consegue entrar", async () => {
    const { cookie } = await entrarEscritorio();
    const novo = await chamar("POST", "/api/usuarios", { corpo: { nome: "Bia", email: "Bia@AtraSeven.com.br", senha: "outra-senha-123" }, cookie });
    expect(novo.status).toBe(201);
    expect(novo.dados).toMatchObject({ nome: "Bia", email: "bia@atraseven.com.br", ativo: true });
    expect(novo.dados).not.toHaveProperty("senha_hash");
    const login = await chamar("POST", "/api/escritorio/login", { corpo: { email: "bia@atraseven.com.br", senha: "outra-senha-123" } });
    expect(login.status).toBe(200);
    const lista = await chamar("GET", "/api/usuarios", { cookie });
    expect(lista.dados.map((u) => u.nome)).toEqual(["Ana Escritório", "Bia"]);
  });

  it("recusa senha curta, e-mail inválido e e-mail repetido", async () => {
    const { cookie } = await entrarEscritorio();
    const criar = (corpo) => chamar("POST", "/api/usuarios", { corpo, cookie });
    expect((await criar({ nome: "X", email: "x@a.com", senha: "curta" })).dados.campos).toEqual({ senha: "mínimo de 10 caracteres" });
    expect((await criar({ nome: "X", email: "sem-arroba", senha: "senha-longa-123" })).dados.campos).toEqual({ email: "e-mail inválido" });
    const repetido = await criar({ nome: "X", email: "ANA@atraseven.com.br", senha: "senha-longa-123" });
    expect(repetido.status).toBe(409);
    expect(repetido.dados.erro).toBe("Já existe um usuário com este e-mail.");
  });

  it("desativar um usuário derruba a sessão dele; não dá para desativar a si mesmo", async () => {
    const ana = await entrarEscritorio();
    const bia = await entrarEscritorio({ nome: "Bia", email: "bia@atraseven.com.br" });
    const r = await chamar("PATCH", `/api/usuarios/${bia.id}`, { corpo: { ativo: false }, cookie: ana.cookie });
    expect(r.dados.ativo).toBe(false);
    expect((await chamar("GET", "/api/sessao", { cookie: bia.cookie })).status).toBe(401);
    const proprio = await chamar("PATCH", `/api/usuarios/${ana.id}`, { corpo: { ativo: false }, cookie: ana.cookie });
    expect(proprio.status).toBe(409);
    expect(proprio.dados.erro).toBe("Você não pode desativar o próprio usuário.");
  });

  it("trocar a senha faz a antiga parar de funcionar", async () => {
    const ana = await entrarEscritorio();
    await chamar("PATCH", `/api/usuarios/${ana.id}`, { corpo: { senha: "senha-nova-456" }, cookie: ana.cookie });
    const login = (senha) => chamar("POST", "/api/escritorio/login", { corpo: { email: ana.email, senha } });
    expect((await login(ana.senha)).status).toBe(401);
    expect((await login("senha-nova-456")).status).toBe(200);
    expect((await chamar("GET", "/api/sessao", { cookie: ana.cookie })).status).toBe(200);
  });

  it("PATCH em usuário inexistente é 404 e tablet não acessa usuários", async () => {
    const { cookie } = await entrarEscritorio();
    expect((await chamar("PATCH", "/api/usuarios/999", { corpo: { nome: "X" }, cookie })).status).toBe(404);
    const tablet = await ativarTablet(cookie);
    expect((await chamar("GET", "/api/usuarios", { cookie: tablet })).status).toBe(403);
  });
});

describe("técnicos", () => {
  it("o escritório cria, renomeia e desativa", async () => {
    const { cookie } = await entrarEscritorio();
    const novo = await chamar("POST", "/api/tecnicos", { corpo: { nome: "Carlos" }, cookie });
    expect(novo.status).toBe(201);
    expect(novo.dados).toMatchObject({ nome: "Carlos", ativo: true });
    const renomeado = await chamar("PATCH", `/api/tecnicos/${novo.dados.id}`, { corpo: { nome: "Carlos Souza" }, cookie });
    expect(renomeado.dados.nome).toBe("Carlos Souza");
    const desativado = await chamar("PATCH", `/api/tecnicos/${novo.dados.id}`, { corpo: { ativo: false }, cookie });
    expect(desativado.dados.ativo).toBe(false);
  });

  it("o tablet vê só os ativos, em ordem alfabética, e não cria", async () => {
    const { cookie } = await entrarEscritorio();
    await criarTecnico("Zé");
    await criarTecnico("André");
    await criarTecnico("Inativo", false);
    const tablet = await ativarTablet(cookie);
    const lista = await chamar("GET", "/api/tecnicos", { cookie: tablet });
    expect(lista.dados.map((t) => t.nome)).toEqual(["André", "Zé"]);
    expect((await chamar("GET", "/api/tecnicos", { cookie })).dados).toHaveLength(3);
    expect((await chamar("POST", "/api/tecnicos", { corpo: { nome: "X" }, cookie: tablet })).status).toBe(403);
  });

  it("PATCH sem campos é 400", async () => {
    const { cookie } = await entrarEscritorio();
    const id = await criarTecnico();
    const r = await chamar("PATCH", `/api/tecnicos/${id}`, { corpo: {}, cookie });
    expect(r).toMatchObject({ status: 400, dados: { erro: "Nada para salvar." } });
  });
});
```

- [ ] **Step 2: Rodar e confirmar a falha**

Run: `npx vitest run test/usuarios-tecnicos.test.js`
Expected: FAIL (rotas inexistentes).

- [ ] **Step 3: Criar `servidor/rotas/usuarios.js`**

Arquivo `servidor/rotas/usuarios.js`:

```js
/**
 * rotas/usuarios.js | Usuários do escritório (e-mail + senha).
 */
import { json, lerJson, ErroHttp, agoraIso } from "../http.js";
import { texto, textos, booleano, presente, idDaRota, erroCampo, exigirAlgo } from "../validar.js";
import { hashSenha } from "../cripto.js";
import { stmtAtualizar, primeiroOu404, comAtivo } from "../db.js";

const CAMPOS = "id, nome, email, ativo";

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
  add("GET", "/api/usuarios", ["escritorio"], async ({ env }) => {
    const { results } = await env.DB.prepare(`SELECT ${CAMPOS} FROM usuarios_escritorio ORDER BY nome, id`).all();
    return json(results.map(comAtivo));
  });

  add("POST", "/api/usuarios", ["escritorio"], async ({ request, env }) => {
    const dados = await lerJson(request);
    const nome = texto(dados, "nome", { obrigatorio: true, max: 120 });
    const email = emailValido(dados);
    const senha = senhaValida(dados);
    const existe = await env.DB.prepare("SELECT 1 FROM usuarios_escritorio WHERE email = ?").bind(email).first();
    if (existe) throw new ErroHttp(409, "Já existe um usuário com este e-mail.");
    const { hash, salt } = await hashSenha(senha);
    const novo = await env.DB.prepare(
      `INSERT INTO usuarios_escritorio (nome, email, senha_hash, senha_salt, ativo, criado_em) VALUES (?, ?, ?, ?, 1, ?) RETURNING ${CAMPOS}`
    ).bind(nome, email, hash, salt, agoraIso()).first();
    return json(comAtivo(novo), 201);
  });

  add("PATCH", "/api/usuarios/:id", ["escritorio"], async ({ request, env, params, sessao }) => {
    const id = idDaRota(params.id);
    await primeiroOu404(env, "SELECT id FROM usuarios_escritorio WHERE id = ?", [id], "Usuário não encontrado.");
    const dados = await lerJson(request);
    const valores = textos(dados, { nome: { obrigatorio: true, max: 120 } }, { parcial: true });
    let derrubarOutrasSessoes = false;

    if (presente(dados, "senha")) {
      const { hash, salt } = await hashSenha(senhaValida(dados));
      valores.senha_hash = hash;
      valores.senha_salt = salt;
      derrubarOutrasSessoes = true;
    }
    if (presente(dados, "ativo")) {
      const ativo = booleano(dados, "ativo");
      if (!ativo && id === sessao.refId) throw new ErroHttp(409, "Você não pode desativar o próprio usuário.");
      valores.ativo = ativo ? 1 : 0;
      if (!ativo) derrubarOutrasSessoes = true;
    }

    const lote = [stmtAtualizar(env, "usuarios_escritorio", id, exigirAlgo(valores))];
    if (derrubarOutrasSessoes) {
      // Mantém só a sessão de quem fez a alteração.
      lote.push(env.DB.prepare("DELETE FROM sessoes WHERE tipo = 'escritorio' AND ref_id = ? AND id <> ?").bind(id, sessao.id));
    }
    await env.DB.batch(lote);
    return json(comAtivo(await buscar(env, id)));
  });
}
```

- [ ] **Step 4: Criar `servidor/rotas/tecnicos.js`**

Arquivo `servidor/rotas/tecnicos.js`:

```js
/**
 * rotas/tecnicos.js | Técnicos do galpão. Não têm senha: o técnico só
 * toca no próprio nome num tablet já autorizado.
 */
import { json, lerJson, agoraIso } from "../http.js";
import { texto, textos, booleano, presente, idDaRota, exigirAlgo } from "../validar.js";
import { stmtAtualizar, primeiroOu404, comAtivo } from "../db.js";

const CAMPOS = "id, nome, ativo";

export function registrar(add) {
  add("GET", "/api/tecnicos", ["escritorio", "tablet"], async ({ env, sessao }) => {
    const filtro = sessao.tipo === "tablet" ? "WHERE ativo = 1" : "";
    const { results } = await env.DB.prepare(`SELECT ${CAMPOS} FROM tecnicos ${filtro} ORDER BY nome, id`).all();
    return json(results.map(comAtivo));
  });

  add("POST", "/api/tecnicos", ["escritorio"], async ({ request, env }) => {
    const nome = texto(await lerJson(request), "nome", { obrigatorio: true, max: 80 });
    const novo = await env.DB.prepare(`INSERT INTO tecnicos (nome, ativo, criado_em) VALUES (?, 1, ?) RETURNING ${CAMPOS}`)
      .bind(nome, agoraIso())
      .first();
    return json(comAtivo(novo), 201);
  });

  add("PATCH", "/api/tecnicos/:id", ["escritorio"], async ({ request, env, params }) => {
    const id = idDaRota(params.id);
    await primeiroOu404(env, "SELECT id FROM tecnicos WHERE id = ?", [id], "Técnico não encontrado.");
    const dados = await lerJson(request);
    const valores = textos(dados, { nome: { obrigatorio: true, max: 80 } }, { parcial: true });
    if (presente(dados, "ativo")) valores.ativo = booleano(dados, "ativo") ? 1 : 0;
    await stmtAtualizar(env, "tecnicos", id, exigirAlgo(valores)).run();
    return json(comAtivo(await env.DB.prepare(`SELECT ${CAMPOS} FROM tecnicos WHERE id = ?`).bind(id).first()));
  });
}
```

- [ ] **Step 5: Registrar as rotas**

Arquivo `servidor/rotas/index.js`:

```js
/**
 * rotas/index.js | Todos os registradores de rota, na ordem de registro.
 */
import { registrar as sessao } from "./sessao.js";
import { registrar as tablets } from "./tablets.js";
import { registrar as usuarios } from "./usuarios.js";
import { registrar as tecnicos } from "./tecnicos.js";

export const registradores = [sessao, tablets, usuarios, tecnicos];
```

- [ ] **Step 6: Rodar e confirmar que passa**

Run: `npx vitest run test/usuarios-tecnicos.test.js`
Expected: PASS.

- [ ] **Step 7: Rodar todos os testes e fazer commit**

Run: `npm test`
Expected: PASS.

```bash
git add servidor/rotas/usuarios.js servidor/rotas/tecnicos.js servidor/rotas/index.js test/usuarios-tecnicos.test.js
git commit -m "Adiciona cadastro de usuários do escritório e de técnicos"
```

---

### Task 7: Clientes e equipamentos

**Files:**
- Create: `servidor/rotas/clientes.js`
- Create: `servidor/rotas/equipamentos.js`
- Modify: `servidor/rotas/index.js` (reescrever)
- Test: `test/clientes-equipamentos.test.js`

**Interfaces:**
- Consumes: `textos`, `numero`, `exigirAlgo`, `erroCampo` (Task 2); `padraoLike`, `stmtAtualizar`, `primeiroOu404` (Task 2).
- Produces (escritório e tablet):
  - `GET /api/clientes?q=` → `[{ id, nome, cnpj, cidade, contato, criado_em, atualizado_em }]` (até 200, por nome); `GET /api/clientes/:id`; `POST /api/clientes` `{ nome, cnpj?, cidade?, contato? }` → 201; `PATCH /api/clientes/:id`.
  - `GET /api/equipamentos?cliente_id=` (obrigatório) → `[{ id, cliente_id, tipo_id, fabricante, modelo, numero_serie, tag, observacoes, criado_em, atualizado_em, cliente_nome, tipo_nome }]`; `GET /api/equipamentos/:id`; `POST /api/equipamentos` `{ cliente_id, tipo_id, fabricante?, modelo?, numero_serie?, tag?, observacoes? }` → 201; `PATCH /api/equipamentos/:id` (`cliente_id` não muda); `GET /api/equipamentos/:id/historico` → `[{ id, numero_os, status, defeito_relatado, criado_em, enviado_em }]`, do mais novo para o mais antigo.

- [ ] **Step 1: Escrever os testes (vão falhar)**

Arquivo `test/clientes-equipamentos.test.js`:

```js
import { env } from "cloudflare:test";
import { describe, it, expect, beforeEach } from "vitest";
import { chamar, entrarEscritorio, ativarTablet, criarTecnico } from "./ajuda.js";

let tablet;
let escritorio;
beforeEach(async () => {
  escritorio = (await entrarEscritorio()).cookie;
  tablet = await ativarTablet(escritorio);
});

const agora = () => new Date().toISOString();
async function criarTipo(nome = "Coroa e sem-fim", ativo = 1) {
  return (await env.DB.prepare("INSERT INTO tipos_redutor (nome, ativo, criado_em) VALUES (?, ?, ?) RETURNING id").bind(nome, ativo, agora()).first()).id;
}

describe("clientes", () => {
  it("o tablet cadastra cliente; nome é obrigatório", async () => {
    const r = await chamar("POST", "/api/clientes", { corpo: { nome: " Mineradora Alfa ", cidade: "Itabira" }, cookie: tablet });
    expect(r.status).toBe(201);
    expect(r.dados).toMatchObject({ nome: "Mineradora Alfa", cidade: "Itabira", cnpj: null, contato: null });
    const sem = await chamar("POST", "/api/clientes", { corpo: { cidade: "X" }, cookie: tablet });
    expect(sem.dados.campos).toEqual({ nome: "obrigatório" });
  });

  it("busca por nome, cidade ou CNPJ, tratando % como texto", async () => {
    for (const nome of ["Siderúrgica Beta", "Alimentos 100% Gama", "Mineradora Alfa"]) {
      await chamar("POST", "/api/clientes", { corpo: { nome }, cookie: tablet });
    }
    const todos = await chamar("GET", "/api/clientes", { cookie: escritorio });
    expect(todos.dados.map((c) => c.nome)).toEqual(["Alimentos 100% Gama", "Mineradora Alfa", "Siderúrgica Beta"]);
    const pct = await chamar("GET", "/api/clientes?q=100%25", { cookie: tablet });
    expect(pct.dados.map((c) => c.nome)).toEqual(["Alimentos 100% Gama"]);
    const parte = await chamar("GET", "/api/clientes?q=mineradora", { cookie: tablet });
    expect(parte.dados).toHaveLength(1);
  });

  it("PATCH parcial mantém os outros campos; inexistente é 404", async () => {
    const { dados: c } = await chamar("POST", "/api/clientes", { corpo: { nome: "Alfa", cidade: "Itabira" }, cookie: tablet });
    const r = await chamar("PATCH", `/api/clientes/${c.id}`, { corpo: { contato: "Pedro (31) 9999-0000" }, cookie: escritorio });
    expect(r.dados).toMatchObject({ nome: "Alfa", cidade: "Itabira", contato: "Pedro (31) 9999-0000" });
    expect((await chamar("GET", `/api/clientes/${c.id}`, { cookie: tablet })).dados.contato).toBe("Pedro (31) 9999-0000");
    expect((await chamar("GET", "/api/clientes/999", { cookie: tablet })).status).toBe(404);
    expect((await chamar("PATCH", `/api/clientes/${c.id}`, { corpo: {}, cookie: tablet })).status).toBe(400);
  });
});

describe("equipamentos", () => {
  it("cadastra com tipo ativo e devolve nomes do cliente e do tipo", async () => {
    const tipoId = await criarTipo();
    const { dados: c } = await chamar("POST", "/api/clientes", { corpo: { nome: "Alfa" }, cookie: tablet });
    const r = await chamar("POST", "/api/equipamentos", {
      corpo: { cliente_id: c.id, tipo_id: tipoId, fabricante: "SEW", modelo: "S67", numero_serie: "SN-1", tag: "TR-01" },
      cookie: tablet,
    });
    expect(r.status).toBe(201);
    expect(r.dados).toMatchObject({ cliente_nome: "Alfa", tipo_nome: "Coroa e sem-fim", tag: "TR-01" });
    const lista = await chamar("GET", `/api/equipamentos?cliente_id=${c.id}`, { cookie: escritorio });
    expect(lista.dados).toHaveLength(1);
  });

  it("recusa cliente inexistente e tipo inativo; lista exige cliente_id", async () => {
    const inativo = await criarTipo("Antigo", 0);
    const { dados: c } = await chamar("POST", "/api/clientes", { corpo: { nome: "Alfa" }, cookie: tablet });
    const semCliente = await chamar("POST", "/api/equipamentos", { corpo: { cliente_id: 999, tipo_id: inativo }, cookie: tablet });
    expect(semCliente.dados.campos).toEqual({ cliente_id: "cliente não encontrado" });
    const tipoInativo = await chamar("POST", "/api/equipamentos", { corpo: { cliente_id: c.id, tipo_id: inativo }, cookie: tablet });
    expect(tipoInativo.dados.campos).toEqual({ tipo_id: "tipo de redutor não encontrado ou inativo" });
    const lista = await chamar("GET", "/api/equipamentos", { cookie: tablet });
    expect(lista.dados.campos).toEqual({ cliente_id: "obrigatório" });
  });

  it("PATCH altera campos e tipo; GET de inexistente é 404", async () => {
    const t1 = await criarTipo("T1");
    const t2 = await criarTipo("T2");
    const { dados: c } = await chamar("POST", "/api/clientes", { corpo: { nome: "Alfa" }, cookie: tablet });
    const { dados: e } = await chamar("POST", "/api/equipamentos", { corpo: { cliente_id: c.id, tipo_id: t1 }, cookie: tablet });
    const r = await chamar("PATCH", `/api/equipamentos/${e.id}`, { corpo: { tipo_id: t2, tag: "TR-9" }, cookie: tablet });
    expect(r.dados).toMatchObject({ tipo_nome: "T2", tag: "TR-9" });
    expect((await chamar("GET", "/api/equipamentos/999", { cookie: tablet })).status).toBe(404);
  });

  it("histórico lista os relatórios do equipamento, do mais novo ao mais antigo", async () => {
    const tipoId = await criarTipo();
    const tecnico = await criarTecnico();
    const { dados: c } = await chamar("POST", "/api/clientes", { corpo: { nome: "Alfa" }, cookie: tablet });
    const { dados: e } = await chamar("POST", "/api/equipamentos", { corpo: { cliente_id: c.id, tipo_id: tipoId }, cookie: tablet });
    for (const [os, quando] of [["OS-1", "2026-01-10T12:00:00.000Z"], ["OS-2", "2026-06-10T12:00:00.000Z"]]) {
      await env.DB.prepare(
        "INSERT INTO relatorios (numero_os, equipamento_id, tipo_id, criado_por, criado_em, atualizado_em) VALUES (?, ?, ?, ?, ?, ?)"
      ).bind(os, e.id, tipoId, tecnico, quando, quando).run();
    }
    const h = await chamar("GET", `/api/equipamentos/${e.id}/historico`, { cookie: tablet });
    expect(h.dados.map((r) => r.numero_os)).toEqual(["OS-2", "OS-1"]);
    expect(h.dados[0]).toMatchObject({ status: "em_andamento", enviado_em: null });
    expect((await chamar("GET", "/api/equipamentos/999/historico", { cookie: tablet })).status).toBe(404);
  });
});
```

- [ ] **Step 2: Rodar e confirmar a falha**

Run: `npx vitest run test/clientes-equipamentos.test.js`
Expected: FAIL (rotas inexistentes).

- [ ] **Step 3: Criar `servidor/rotas/clientes.js`**

Arquivo `servidor/rotas/clientes.js`:

```js
/**
 * rotas/clientes.js | Clientes da ATRA SEVEN. Escritório e tablet
 * cadastram e editam (o galpão abre relatórios de clientes novos).
 */
import { json, lerJson, agoraIso } from "../http.js";
import { textos, idDaRota, exigirAlgo } from "../validar.js";
import { stmtAtualizar, primeiroOu404, padraoLike } from "../db.js";

const CAMPOS = "id, nome, cnpj, cidade, contato, criado_em, atualizado_em";
const REGRAS = {
  nome: { obrigatorio: true, max: 120 },
  cnpj: { max: 20 },
  cidade: { max: 80 },
  contato: { max: 200 },
};
const LIMITE = 200;

const buscar = (env, id) =>
  primeiroOu404(env, `SELECT ${CAMPOS} FROM clientes WHERE id = ?`, [id], "Cliente não encontrado.");

export function registrar(add) {
  add("GET", "/api/clientes", ["escritorio", "tablet"], async ({ env, url }) => {
    const q = (url.searchParams.get("q") || "").trim();
    const stmt = q
      ? env.DB.prepare(
          `SELECT ${CAMPOS} FROM clientes
           WHERE nome LIKE ?1 ESCAPE '\\' OR cnpj LIKE ?1 ESCAPE '\\' OR cidade LIKE ?1 ESCAPE '\\'
           ORDER BY nome, id LIMIT ${LIMITE}`
        ).bind(padraoLike(q))
      : env.DB.prepare(`SELECT ${CAMPOS} FROM clientes ORDER BY nome, id LIMIT ${LIMITE}`);
    const { results } = await stmt.all();
    return json(results);
  });

  add("GET", "/api/clientes/:id", ["escritorio", "tablet"], async ({ env, params }) => json(await buscar(env, idDaRota(params.id))));

  add("POST", "/api/clientes", ["escritorio", "tablet"], async ({ request, env }) => {
    const v = textos(await lerJson(request), REGRAS);
    const agora = agoraIso();
    const novo = await env.DB.prepare(
      `INSERT INTO clientes (nome, cnpj, cidade, contato, criado_em, atualizado_em) VALUES (?, ?, ?, ?, ?, ?) RETURNING ${CAMPOS}`
    ).bind(v.nome, v.cnpj, v.cidade, v.contato, agora, agora).first();
    return json(novo, 201);
  });

  add("PATCH", "/api/clientes/:id", ["escritorio", "tablet"], async ({ request, env, params }) => {
    const id = idDaRota(params.id);
    await buscar(env, id);
    const valores = exigirAlgo(textos(await lerJson(request), REGRAS, { parcial: true }));
    valores.atualizado_em = agoraIso();
    await stmtAtualizar(env, "clientes", id, valores).run();
    return json(await buscar(env, id));
  });
}
```

- [ ] **Step 4: Criar `servidor/rotas/equipamentos.js`**

Arquivo `servidor/rotas/equipamentos.js`:

```js
/**
 * rotas/equipamentos.js | Redutores de cada cliente e o histórico de
 * relatórios de cada equipamento.
 */
import { json, lerJson, agoraIso } from "../http.js";
import { textos, numero, presente, idDaRota, erroCampo, exigirAlgo } from "../validar.js";
import { stmtAtualizar, primeiroOu404 } from "../db.js";

const REGRAS = {
  fabricante: { max: 80 },
  modelo: { max: 80 },
  numero_serie: { max: 80 },
  tag: { max: 80 },
  observacoes: { max: 2000 },
};

const SELECT_EQUIPAMENTO = `SELECT e.id, e.cliente_id, e.tipo_id, e.fabricante, e.modelo, e.numero_serie, e.tag,
    e.observacoes, e.criado_em, e.atualizado_em, c.nome AS cliente_nome, t.nome AS tipo_nome
  FROM equipamentos e
  JOIN clientes c ON c.id = e.cliente_id
  JOIN tipos_redutor t ON t.id = e.tipo_id`;

const buscar = (env, id) =>
  primeiroOu404(env, `${SELECT_EQUIPAMENTO} WHERE e.id = ?`, [id], "Equipamento não encontrado.");

async function tipoAtivo(env, dados) {
  const tipoId = numero(dados, "tipo_id", { obrigatorio: true, inteiro: true, min: 1 });
  const tipo = await env.DB.prepare("SELECT id FROM tipos_redutor WHERE id = ? AND ativo = 1").bind(tipoId).first();
  if (!tipo) throw erroCampo("tipo_id", "tipo de redutor não encontrado ou inativo");
  return tipoId;
}

export function registrar(add) {
  add("GET", "/api/equipamentos", ["escritorio", "tablet"], async ({ env, url }) => {
    const bruto = url.searchParams.get("cliente_id");
    const clienteId = numero({ cliente_id: bruto === null ? null : Number(bruto) }, "cliente_id", { obrigatorio: true, inteiro: true, min: 1 });
    const { results } = await env.DB.prepare(`${SELECT_EQUIPAMENTO} WHERE e.cliente_id = ? ORDER BY e.tag, e.modelo, e.id`)
      .bind(clienteId)
      .all();
    return json(results);
  });

  add("GET", "/api/equipamentos/:id", ["escritorio", "tablet"], async ({ env, params }) => json(await buscar(env, idDaRota(params.id))));

  add("GET", "/api/equipamentos/:id/historico", ["escritorio", "tablet"], async ({ env, params }) => {
    const id = idDaRota(params.id);
    await buscar(env, id);
    const { results } = await env.DB.prepare(
      `SELECT id, numero_os, status, defeito_relatado, criado_em, enviado_em
       FROM relatorios WHERE equipamento_id = ? ORDER BY criado_em DESC, id DESC`
    ).bind(id).all();
    return json(results);
  });

  add("POST", "/api/equipamentos", ["escritorio", "tablet"], async ({ request, env }) => {
    const dados = await lerJson(request);
    const clienteId = numero(dados, "cliente_id", { obrigatorio: true, inteiro: true, min: 1 });
    const cliente = await env.DB.prepare("SELECT id FROM clientes WHERE id = ?").bind(clienteId).first();
    if (!cliente) throw erroCampo("cliente_id", "cliente não encontrado");
    const tipoId = await tipoAtivo(env, dados);
    const v = textos(dados, REGRAS);
    const agora = agoraIso();
    const novo = await env.DB.prepare(
      `INSERT INTO equipamentos (cliente_id, tipo_id, fabricante, modelo, numero_serie, tag, observacoes, criado_em, atualizado_em)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING id`
    ).bind(clienteId, tipoId, v.fabricante, v.modelo, v.numero_serie, v.tag, v.observacoes, agora, agora).first();
    return json(await buscar(env, novo.id), 201);
  });

  add("PATCH", "/api/equipamentos/:id", ["escritorio", "tablet"], async ({ request, env, params }) => {
    const id = idDaRota(params.id);
    await buscar(env, id);
    const dados = await lerJson(request);
    const valores = textos(dados, REGRAS, { parcial: true });
    if (presente(dados, "tipo_id")) valores.tipo_id = await tipoAtivo(env, dados);
    exigirAlgo(valores);
    valores.atualizado_em = agoraIso();
    await stmtAtualizar(env, "equipamentos", id, valores).run();
    return json(await buscar(env, id));
  });
}
```

- [ ] **Step 5: Registrar as rotas**

Arquivo `servidor/rotas/index.js`:

```js
/**
 * rotas/index.js | Todos os registradores de rota, na ordem de registro.
 */
import { registrar as sessao } from "./sessao.js";
import { registrar as tablets } from "./tablets.js";
import { registrar as usuarios } from "./usuarios.js";
import { registrar as tecnicos } from "./tecnicos.js";
import { registrar as clientes } from "./clientes.js";
import { registrar as equipamentos } from "./equipamentos.js";

export const registradores = [sessao, tablets, usuarios, tecnicos, clientes, equipamentos];
```

- [ ] **Step 6: Rodar e confirmar que passa**

Run: `npx vitest run test/clientes-equipamentos.test.js`
Expected: PASS.

- [ ] **Step 7: Rodar todos os testes e fazer commit**

Run: `npm test`
Expected: PASS.

```bash
git add servidor/rotas/clientes.js servidor/rotas/equipamentos.js servidor/rotas/index.js test/clientes-equipamentos.test.js
git commit -m "Adiciona cadastro de clientes, equipamentos e histórico"
```

---

### Task 8: Tipos de redutor e itens de checklist

**Files:**
- Create: `servidor/rotas/tipos.js`
- Modify: `servidor/rotas/index.js` (reescrever)
- Test: `test/tipos.test.js`

**Interfaces:**
- Consumes: utilitários da Task 2.
- Produces:
  - `GET /api/tipos` (escritório: todos; tablet: só ativos) → `[{ id, nome, ativo, criado_em }]`.
  - Só escritório: `GET /api/tipos/:id` → `{ id, nome, ativo, criado_em, itens: [{ id, secao, ordem, rotulo, formato, unidade, referencia, ativo }] }`; `POST /api/tipos` `{ nome }` → 201; `PATCH /api/tipos/:id` `{ nome?, ativo? }`; `POST /api/tipos/:id/itens` `{ secao, rotulo, formato, unidade?, referencia? }` → 201 com `ordem` = maior + 1; `PATCH /api/itens/:id` `{ secao?, rotulo?, formato?, unidade?, referencia?, ativo? }`; `PUT /api/tipos/:id/ordem` `{ ids: number[] }` → item completo do tipo.
  - Regra: `formato = "medida"` exige `unidade`; outros formatos gravam `unidade = null`.

- [ ] **Step 1: Escrever os testes (vão falhar)**

Arquivo `test/tipos.test.js`:

```js
import { describe, it, expect, beforeEach } from "vitest";
import { chamar, entrarEscritorio, ativarTablet } from "./ajuda.js";

let cookie;
beforeEach(async () => {
  cookie = (await entrarEscritorio()).cookie;
});

const criarTipo = async (nome = "Coroa e sem-fim") => (await chamar("POST", "/api/tipos", { corpo: { nome }, cookie })).dados;
const criarItem = (tipoId, corpo) => chamar("POST", `/api/tipos/${tipoId}/itens`, { corpo, cookie });

describe("tipos de redutor", () => {
  it("cria tipo e recusa nome repetido sem diferenciar maiúsculas", async () => {
    const t = await criarTipo();
    expect(t).toMatchObject({ nome: "Coroa e sem-fim", ativo: true });
    const repetido = await chamar("POST", "/api/tipos", { corpo: { nome: "COROA E SEM-FIM" }, cookie });
    expect(repetido.status).toBe(409);
    expect(repetido.dados.erro).toBe("Já existe um tipo com este nome.");
  });

  it("o tablet vê só tipos ativos e não cria", async () => {
    const a = await criarTipo("Helicoidal");
    const b = await criarTipo("Planetário");
    await chamar("PATCH", `/api/tipos/${b.id}`, { corpo: { ativo: false }, cookie });
    const tablet = await ativarTablet(cookie);
    const lista = await chamar("GET", "/api/tipos", { cookie: tablet });
    expect(lista.dados.map((t) => t.id)).toEqual([a.id]);
    expect((await chamar("GET", "/api/tipos", { cookie })).dados).toHaveLength(2);
    expect((await chamar("POST", "/api/tipos", { corpo: { nome: "X" }, cookie: tablet })).status).toBe(403);
  });

  it("renomear para nome de outro tipo é 409", async () => {
    await criarTipo("A");
    const b = await criarTipo("B");
    expect((await chamar("PATCH", `/api/tipos/${b.id}`, { corpo: { nome: "a" }, cookie })).status).toBe(409);
  });
});

describe("itens de checklist", () => {
  it("adiciona itens com ordem crescente e GET traz todos em ordem", async () => {
    const t = await criarTipo();
    const i1 = await criarItem(t.id, { secao: "Engrenagens", rotulo: "Coroa", formato: "estado", unidade: "ignorada" });
    const i2 = await criarItem(t.id, { secao: "Engrenagens", rotulo: "Folga", formato: "medida", unidade: "mm", referencia: "0,10–0,25" });
    expect(i1.status).toBe(201);
    expect(i1.dados).toMatchObject({ ordem: 1, unidade: null, ativo: true });
    expect(i2.dados).toMatchObject({ ordem: 2, unidade: "mm", referencia: "0,10–0,25" });
    const tipo = await chamar("GET", `/api/tipos/${t.id}`, { cookie });
    expect(tipo.dados.itens.map((i) => i.rotulo)).toEqual(["Coroa", "Folga"]);
  });

  it("medida sem unidade e formato inválido são 400", async () => {
    const t = await criarTipo();
    expect((await criarItem(t.id, { secao: "S", rotulo: "R", formato: "medida" })).dados.campos).toEqual({ unidade: "obrigatória para itens de medida" });
    expect((await criarItem(t.id, { secao: "S", rotulo: "R", formato: "foto" })).dados.campos).toEqual({ formato: "deve ser um de: estado, medida, texto" });
    expect((await criarItem(999, { secao: "S", rotulo: "R", formato: "texto" })).status).toBe(404);
  });

  it("PATCH valida a combinação formato/unidade e desativa item", async () => {
    const t = await criarTipo();
    const { dados: item } = await criarItem(t.id, { secao: "S", rotulo: "R", formato: "texto" });
    expect((await chamar("PATCH", `/api/itens/${item.id}`, { corpo: { formato: "medida" }, cookie })).status).toBe(400);
    const ok = await chamar("PATCH", `/api/itens/${item.id}`, { corpo: { formato: "medida", unidade: "°C" }, cookie });
    expect(ok.dados).toMatchObject({ formato: "medida", unidade: "°C" });
    const volta = await chamar("PATCH", `/api/itens/${item.id}`, { corpo: { formato: "estado" }, cookie });
    expect(volta.dados.unidade).toBeNull();
    const off = await chamar("PATCH", `/api/itens/${item.id}`, { corpo: { ativo: false }, cookie });
    expect(off.dados.ativo).toBe(false);
  });

  it("PUT ordem reordena; lista com ids diferentes do tipo é 400", async () => {
    const t = await criarTipo();
    const ids = [];
    for (const rotulo of ["A", "B", "C"]) ids.push((await criarItem(t.id, { secao: "S", rotulo, formato: "texto" })).dados.id);
    const r = await chamar("PUT", `/api/tipos/${t.id}/ordem`, { corpo: { ids: [ids[2], ids[0], ids[1]] }, cookie });
    expect(r.dados.itens.map((i) => i.rotulo)).toEqual(["C", "A", "B"]);
    const errado = await chamar("PUT", `/api/tipos/${t.id}/ordem`, { corpo: { ids: [ids[0], ids[1]] }, cookie });
    expect(errado.dados.campos).toEqual({ ids: "deve conter exatamente os itens do tipo" });
  });
});
```

- [ ] **Step 2: Rodar e confirmar a falha**

Run: `npx vitest run test/tipos.test.js`
Expected: FAIL (rotas inexistentes).

- [ ] **Step 3: Criar `servidor/rotas/tipos.js`**

Arquivo `servidor/rotas/tipos.js`:

```js
/**
 * rotas/tipos.js | Tipos de redutor e seus itens de checklist (modelos).
 * Mudanças aqui só valem para relatórios criados DEPOIS: cada relatório
 * guarda a própria cópia do checklist.
 */
import { json, lerJson, ErroHttp, agoraIso } from "../http.js";
import { texto, textos, opcao, booleano, presente, idDaRota, erroCampo, exigirAlgo } from "../validar.js";
import { stmtAtualizar, primeiroOu404, comAtivo } from "../db.js";

const FORMATOS = ["estado", "medida", "texto"];
const CAMPOS_TIPO = "id, nome, ativo, criado_em";
const CAMPOS_ITEM = "id, secao, ordem, rotulo, formato, unidade, referencia, ativo";
const REGRAS_ITEM = {
  secao: { obrigatorio: true, max: 60 },
  rotulo: { obrigatorio: true, max: 120 },
  unidade: { max: 20 },
  referencia: { max: 60 },
};

const buscarTipo = (env, id) =>
  primeiroOu404(env, `SELECT ${CAMPOS_TIPO} FROM tipos_redutor WHERE id = ?`, [id], "Tipo de redutor não encontrado.");

async function tipoComItens(env, id) {
  const tipo = await buscarTipo(env, id);
  const { results } = await env.DB.prepare(`SELECT ${CAMPOS_ITEM} FROM itens_checklist WHERE tipo_id = ? ORDER BY ordem, id`)
    .bind(id)
    .all();
  return { ...comAtivo(tipo), itens: results.map(comAtivo) };
}

async function nomeLivre(env, nome, ignorarId = 0) {
  const outro = await env.DB.prepare("SELECT id FROM tipos_redutor WHERE nome = ? AND id <> ?").bind(nome, ignorarId).first();
  if (outro) throw new ErroHttp(409, "Já existe um tipo com este nome.");
}

/** Medida exige unidade; os outros formatos não têm unidade. */
function ajustarUnidade(item) {
  if (item.formato === "medida" && !item.unidade) throw erroCampo("unidade", "obrigatória para itens de medida");
  if (item.formato !== "medida") item.unidade = null;
  return item;
}

export function registrar(add) {
  add("GET", "/api/tipos", ["escritorio", "tablet"], async ({ env, sessao }) => {
    const filtro = sessao.tipo === "tablet" ? "WHERE ativo = 1" : "";
    const { results } = await env.DB.prepare(`SELECT ${CAMPOS_TIPO} FROM tipos_redutor ${filtro} ORDER BY nome, id`).all();
    return json(results.map(comAtivo));
  });

  add("GET", "/api/tipos/:id", ["escritorio"], async ({ env, params }) => json(await tipoComItens(env, idDaRota(params.id))));

  add("POST", "/api/tipos", ["escritorio"], async ({ request, env }) => {
    const nome = texto(await lerJson(request), "nome", { obrigatorio: true, max: 80 });
    await nomeLivre(env, nome);
    const novo = await env.DB.prepare(`INSERT INTO tipos_redutor (nome, ativo, criado_em) VALUES (?, 1, ?) RETURNING ${CAMPOS_TIPO}`)
      .bind(nome, agoraIso())
      .first();
    return json(comAtivo(novo), 201);
  });

  add("PATCH", "/api/tipos/:id", ["escritorio"], async ({ request, env, params }) => {
    const id = idDaRota(params.id);
    await buscarTipo(env, id);
    const dados = await lerJson(request);
    const valores = textos(dados, { nome: { obrigatorio: true, max: 80 } }, { parcial: true });
    if (valores.nome) await nomeLivre(env, valores.nome, id);
    if (presente(dados, "ativo")) valores.ativo = booleano(dados, "ativo") ? 1 : 0;
    await stmtAtualizar(env, "tipos_redutor", id, exigirAlgo(valores)).run();
    return json(comAtivo(await buscarTipo(env, id)));
  });

  add("POST", "/api/tipos/:id/itens", ["escritorio"], async ({ request, env, params }) => {
    const tipoId = idDaRota(params.id);
    await buscarTipo(env, tipoId);
    const dados = await lerJson(request);
    const item = ajustarUnidade({ ...textos(dados, REGRAS_ITEM), formato: opcao(dados, "formato", FORMATOS, { obrigatorio: true }) });
    const novo = await env.DB.prepare(
      `INSERT INTO itens_checklist (tipo_id, secao, ordem, rotulo, formato, unidade, referencia, ativo, criado_em)
       VALUES (?, ?, (SELECT COALESCE(MAX(ordem), 0) + 1 FROM itens_checklist WHERE tipo_id = ?), ?, ?, ?, ?, 1, ?)
       RETURNING ${CAMPOS_ITEM}`
    ).bind(tipoId, item.secao, tipoId, item.rotulo, item.formato, item.unidade, item.referencia, agoraIso()).first();
    return json(comAtivo(novo), 201);
  });

  add("PATCH", "/api/itens/:id", ["escritorio"], async ({ request, env, params }) => {
    const id = idDaRota(params.id);
    const atual = await primeiroOu404(env, `SELECT ${CAMPOS_ITEM} FROM itens_checklist WHERE id = ?`, [id], "Item não encontrado.");
    const dados = await lerJson(request);
    const valores = textos(dados, REGRAS_ITEM, { parcial: true });
    if (presente(dados, "formato")) valores.formato = opcao(dados, "formato", FORMATOS, { obrigatorio: true });
    if (presente(dados, "ativo")) valores.ativo = booleano(dados, "ativo") ? 1 : 0;
    exigirAlgo(valores);
    if ("formato" in valores || "unidade" in valores) {
      valores.unidade = ajustarUnidade({ formato: atual.formato, unidade: atual.unidade, ...valores }).unidade;
    }
    await stmtAtualizar(env, "itens_checklist", id, valores).run();
    return json(comAtivo(await env.DB.prepare(`SELECT ${CAMPOS_ITEM} FROM itens_checklist WHERE id = ?`).bind(id).first()));
  });

  add("PUT", "/api/tipos/:id/ordem", ["escritorio"], async ({ request, env, params }) => {
    const tipoId = idDaRota(params.id);
    await buscarTipo(env, tipoId);
    const { ids } = await lerJson(request);
    const { results } = await env.DB.prepare("SELECT id FROM itens_checklist WHERE tipo_id = ?").bind(tipoId).all();
    const existentes = new Set(results.map((r) => r.id));
    const valido =
      Array.isArray(ids) &&
      ids.length === existentes.size &&
      new Set(ids).size === ids.length &&
      ids.every((id) => existentes.has(id));
    if (!valido) throw erroCampo("ids", "deve conter exatamente os itens do tipo");
    if (ids.length) {
      await env.DB.batch(
        ids.map((id, i) => env.DB.prepare("UPDATE itens_checklist SET ordem = ? WHERE id = ? AND tipo_id = ?").bind(i + 1, id, tipoId))
      );
    }
    return json(await tipoComItens(env, tipoId));
  });
}
```

- [ ] **Step 4: Registrar as rotas**

Arquivo `servidor/rotas/index.js`:

```js
/**
 * rotas/index.js | Todos os registradores de rota, na ordem de registro.
 */
import { registrar as sessao } from "./sessao.js";
import { registrar as tablets } from "./tablets.js";
import { registrar as usuarios } from "./usuarios.js";
import { registrar as tecnicos } from "./tecnicos.js";
import { registrar as clientes } from "./clientes.js";
import { registrar as equipamentos } from "./equipamentos.js";
import { registrar as tipos } from "./tipos.js";

export const registradores = [sessao, tablets, usuarios, tecnicos, clientes, equipamentos, tipos];
```

- [ ] **Step 5: Rodar e confirmar que passa**

Run: `npx vitest run test/tipos.test.js`
Expected: PASS.

- [ ] **Step 6: Rodar todos os testes e fazer commit**

Run: `npm test`
Expected: PASS.

```bash
git add servidor/rotas/tipos.js servidor/rotas/index.js test/tipos.test.js
git commit -m "Adiciona tipos de redutor e editor de checklist na API"
```

---

### Task 9: Relatórios (criar, listar, obter, editar identificação)

**Files:**
- Create: `servidor/tecnico.js`
- Create: `servidor/relatorio-base.js`
- Create: `servidor/rotas/relatorios.js`
- Modify: `servidor/rotas/index.js` (reescrever)
- Create: `test/cenario.js`
- Test: `test/relatorios.test.js`

**Interfaces:**
- Consumes: utilitários das Tasks 2 e 4; tabelas da Task 1.
- Produces:
  - `tecnico.js`: `tecnicoAtual(ctx) → Promise<{ id, nome }>`. Lê `X-Tecnico`; se faltar ou o técnico estiver inativo: 400 `{ codigo: "tecnico_invalido" }`.
  - `relatorio-base.js`: `relatorioOu404(env, id) → Promise<linha de relatorios + enviado_por_nome>`; `relatorioEditavel(env, id)` (409 `codigo: "nao_editavel"` se não estiver em andamento); `tocar(env, relatorioId, tecnicoId) → D1PreparedStatement`; `evento(env, relatorioId, atorTipo, atorId, acao, detalhe = null) → D1PreparedStatement`; `relatorioCompleto(env, id) → Promise<object>`; `CONSULTA_PECAS`; `CONSULTA_HORAS` (SQL com alias `x`, termina antes do `WHERE`).
  - Formato de `relatorioCompleto`: todas as colunas de `relatorios` + `cliente_id, cliente_nome, fabricante, modelo, numero_serie, tag, tipo_nome, criado_por_nome, atualizado_por_nome, enviado_por_nome`, mais `itens[]` (`id, secao, ordem, rotulo, formato, unidade, referencia, valor_estado, valor_numero, valor_texto, observacao, atualizado_em, atualizado_por_nome`), `fotos[]` (`id, etapa, legenda, bytes, mime, criado_em, enviado_por_nome, url`), `pecas[]` (`id, descricao, quantidade, situacao, atualizado_em, atualizado_por_nome`), `horas[]` (`id, tecnico_id, tecnico_nome, data, horas, atividade`) e `eventos[]` (`id, acao, detalhe, ator_tipo, criado_em, ator_nome`).
  - Rotas: `GET /api/relatorios/contagem` (escritório) → `{ nao_vistos }`; `GET /api/relatorios?status=&cliente_id=&os=&tecnico_id=&de=&ate=&q=&pagina=` (ambos) → `{ itens, total, pagina, por_pagina: 50 }`; `POST /api/relatorios` (tablet) `{ equipamento_id, numero_os, defeito_relatado? }` → 201 relatório completo; `GET /api/relatorios/:id` (ambos; o escritório marca `visto_escritorio_em` quando o relatório não está em andamento); `PATCH /api/relatorios/:id` (tablet) `{ numero_os?, defeito_relatado?, observacoes? }` → `{ ok: true }`.
  - `test/cenario.js`: `cenario() → { escritorio, tablet, tecnico, clienteId, tipoId, itens: [idEstado, idMedida, idTexto], equipamentoId }`; `novoRelatorio(c, numero_os = "OS-1001") → relatório completo`.

- [ ] **Step 1: Criar o cenário de testes**

Arquivo `test/cenario.js`:

```js
/**
 * cenario.js | Monta um cenário completo para os testes de relatório:
 * escritório logado, tablet ativo, técnico, cliente, tipo com 3 itens
 * (estado, medida, texto) e um equipamento.
 */
import { env } from "cloudflare:test";
import { chamar, entrarEscritorio, ativarTablet, criarTecnico } from "./ajuda.js";

export async function cenario() {
  const escritorio = await entrarEscritorio();
  const tablet = await ativarTablet(escritorio.cookie);
  const tecnico = await criarTecnico("João Técnico");
  const agora = new Date().toISOString();
  const db = env.DB;

  const cliente = await db.prepare("INSERT INTO clientes (nome, cidade, criado_em, atualizado_em) VALUES ('Mineradora Alfa', 'Itabira', ?, ?) RETURNING id")
    .bind(agora, agora).first();
  const tipo = await db.prepare("INSERT INTO tipos_redutor (nome, ativo, criado_em) VALUES ('Coroa e sem-fim', 1, ?) RETURNING id")
    .bind(agora).first();

  const itens = [];
  const modelos = [
    [1, "Engrenagens", "Coroa", "estado", null],
    [2, "Engrenagens", "Folga coroa/sem-fim", "medida", "mm"],
    [3, "Geral", "Parecer técnico", "texto", null],
  ];
  for (const [ordem, secao, rotulo, formato, unidade] of modelos) {
    const item = await db.prepare(
      "INSERT INTO itens_checklist (tipo_id, secao, ordem, rotulo, formato, unidade, ativo, criado_em) VALUES (?, ?, ?, ?, ?, ?, 1, ?) RETURNING id"
    ).bind(tipo.id, secao, ordem, rotulo, formato, unidade, agora).first();
    itens.push(item.id);
  }
  // Item inativo: NÃO deve ser copiado para relatórios novos.
  await db.prepare("INSERT INTO itens_checklist (tipo_id, secao, ordem, rotulo, formato, ativo, criado_em) VALUES (?, 'Geral', 4, 'Item antigo', 'texto', 0, ?)")
    .bind(tipo.id, agora).run();

  const equipamento = await db.prepare(
    "INSERT INTO equipamentos (cliente_id, tipo_id, fabricante, modelo, numero_serie, tag, criado_em, atualizado_em) VALUES (?, ?, 'SEW', 'S67', 'SN-123', 'TR-01', ?, ?) RETURNING id"
  ).bind(cliente.id, tipo.id, agora, agora).first();

  return { escritorio, tablet, tecnico, clienteId: cliente.id, tipoId: tipo.id, itens, equipamentoId: equipamento.id };
}

export async function novoRelatorio(c, numero_os = "OS-1001") {
  const { dados } = await chamar("POST", "/api/relatorios", {
    corpo: { equipamento_id: c.equipamentoId, numero_os, defeito_relatado: "Ruído alto" },
    cookie: c.tablet,
    tecnico: c.tecnico,
  });
  return dados;
}
```

- [ ] **Step 2: Escrever os testes (vão falhar)**

Arquivo `test/relatorios.test.js`:

```js
import { env } from "cloudflare:test";
import { describe, it, expect, beforeEach } from "vitest";
import { chamar, criarTecnico } from "./ajuda.js";
import { cenario, novoRelatorio } from "./cenario.js";

let c;
beforeEach(async () => {
  c = await cenario();
});

describe("criar relatório", () => {
  it("copia só os itens ativos do tipo e registra o evento", async () => {
    const r = await chamar("POST", "/api/relatorios", {
      corpo: { equipamento_id: c.equipamentoId, numero_os: " OS-1001 ", defeito_relatado: "Ruído alto" },
      cookie: c.tablet,
      tecnico: c.tecnico,
    });
    expect(r.status).toBe(201);
    expect(r.dados).toMatchObject({
      numero_os: "OS-1001",
      status: "em_andamento",
      cliente_nome: "Mineradora Alfa",
      tipo_nome: "Coroa e sem-fim",
      tag: "TR-01",
      criado_por_nome: "João Técnico",
      atualizado_por_nome: "João Técnico",
      defeito_relatado: "Ruído alto",
    });
    expect(r.dados.itens.map((i) => [i.secao, i.rotulo, i.formato, i.unidade])).toEqual([
      ["Engrenagens", "Coroa", "estado", null],
      ["Engrenagens", "Folga coroa/sem-fim", "medida", "mm"],
      ["Geral", "Parecer técnico", "texto", null],
    ]);
    expect(r.dados.eventos).toMatchObject([{ acao: "criado", ator_tipo: "tecnico", ator_nome: "João Técnico" }]);
    expect(r.dados).toMatchObject({ fotos: [], pecas: [], horas: [] });
  });

  it("exige técnico escolhido e ativo", async () => {
    const corpo = { equipamento_id: c.equipamentoId, numero_os: "OS-1" };
    const sem = await chamar("POST", "/api/relatorios", { corpo, cookie: c.tablet });
    expect(sem.status).toBe(400);
    expect(sem.dados).toEqual({ erro: "Escolha quem você é antes de continuar.", codigo: "tecnico_invalido" });
    const inativo = await criarTecnico("Fulano", false);
    expect((await chamar("POST", "/api/relatorios", { corpo, cookie: c.tablet, tecnico: inativo })).dados.codigo).toBe("tecnico_invalido");
  });

  it("valida equipamento e OS; o escritório não cria", async () => {
    const r = await chamar("POST", "/api/relatorios", { corpo: { equipamento_id: 999, numero_os: "OS-1" }, cookie: c.tablet, tecnico: c.tecnico });
    expect(r.dados.campos).toEqual({ equipamento_id: "equipamento não encontrado" });
    const semOs = await chamar("POST", "/api/relatorios", { corpo: { equipamento_id: c.equipamentoId }, cookie: c.tablet, tecnico: c.tecnico });
    expect(semOs.dados.campos).toEqual({ numero_os: "obrigatório" });
    const doEscritorio = await chamar("POST", "/api/relatorios", { corpo: { equipamento_id: c.equipamentoId, numero_os: "X" }, cookie: c.escritorio.cookie });
    expect(doEscritorio.status).toBe(403);
  });

  it("mudar o modelo depois não altera o relatório já criado", async () => {
    const rel = await novoRelatorio(c);
    await env.DB.prepare("UPDATE itens_checklist SET rotulo = 'Mudou' WHERE id = ?").bind(c.itens[0]).run();
    const depois = await chamar("GET", `/api/relatorios/${rel.id}`, { cookie: c.tablet });
    expect(depois.dados.itens[0].rotulo).toBe("Coroa");
  });
});

describe("listar relatórios", () => {
  it("filtra por status, cliente, OS exata e busca por texto", async () => {
    await novoRelatorio(c, "OS-1");
    await novoRelatorio(c, "OS-2");
    await env.DB.prepare("UPDATE relatorios SET status = 'enviado' WHERE numero_os = 'OS-2'").run();
    const lista = (q) => chamar("GET", `/api/relatorios${q}`, { cookie: c.escritorio.cookie });

    expect((await lista("")).dados).toMatchObject({ total: 2, pagina: 1, por_pagina: 50 });
    expect((await lista("?status=enviado")).dados.itens.map((r) => r.numero_os)).toEqual(["OS-2"]);
    expect((await lista(`?cliente_id=${c.clienteId}`)).dados.total).toBe(2);
    expect((await lista("?os=OS-1")).dados.itens.map((r) => r.numero_os)).toEqual(["OS-1"]);
    expect((await lista("?q=mineradora")).dados.total).toBe(2);
    expect((await lista("?q=SN-123")).dados.total).toBe(2);
    expect((await lista("?q=inexistente")).dados.total).toBe(0);
    expect((await lista("?status=xyz")).status).toBe(400);
  });

  it("cada item da lista traz cliente, equipamento e técnicos", async () => {
    await novoRelatorio(c);
    const { dados } = await chamar("GET", "/api/relatorios", { cookie: c.tablet });
    expect(dados.itens[0]).toMatchObject({
      numero_os: "OS-1001",
      cliente_nome: "Mineradora Alfa",
      fabricante: "SEW",
      modelo: "S67",
      tag: "TR-01",
      criado_por_nome: "João Técnico",
      atualizado_por_nome: "João Técnico",
      enviado_por_nome: null,
    });
  });

  it("filtro de data usa o dia de Brasília", async () => {
    const rel = await novoRelatorio(c);
    // 01:30 UTC do dia 11 = 22:30 do dia 10 em Brasília.
    await env.DB.prepare("UPDATE relatorios SET criado_em = '2026-11-11T01:30:00.000Z' WHERE id = ?").bind(rel.id).run();
    const lista = (q) => chamar("GET", `/api/relatorios${q}`, { cookie: c.escritorio.cookie });
    expect((await lista("?de=2026-11-10&ate=2026-11-10")).dados.total).toBe(1);
    expect((await lista("?de=2026-11-11")).dados.total).toBe(0);
    expect((await lista("?de=10/11/2026")).status).toBe(400);
  });

  it("filtro por técnico considera quem criou, enviou ou preencheu", async () => {
    const outro = await criarTecnico("Maria");
    const rel = await novoRelatorio(c);
    const lista = (id) => chamar("GET", `/api/relatorios?tecnico_id=${id}`, { cookie: c.escritorio.cookie });
    expect((await lista(outro)).dados.total).toBe(0);
    await env.DB.prepare("UPDATE relatorio_itens SET atualizado_por = ? WHERE relatorio_id = ?").bind(outro, rel.id).run();
    expect((await lista(outro)).dados.total).toBe(1);
    expect((await lista(c.tecnico)).dados.total).toBe(1);
  });

  it("pagina de 50 em 50", async () => {
    for (let i = 0; i < 51; i++) await novoRelatorio(c, `OS-${i}`);
    const p2 = await chamar("GET", "/api/relatorios?pagina=2", { cookie: c.escritorio.cookie });
    expect(p2.dados).toMatchObject({ total: 51, pagina: 2 });
    expect(p2.dados.itens).toHaveLength(1);
  });
});

describe("obter e editar", () => {
  it("relatório inexistente é 404", async () => {
    expect((await chamar("GET", "/api/relatorios/999", { cookie: c.tablet })).status).toBe(404);
  });

  it("o escritório abrir relatório em andamento NÃO marca como visto", async () => {
    const rel = await novoRelatorio(c);
    const r = await chamar("GET", `/api/relatorios/${rel.id}`, { cookie: c.escritorio.cookie });
    expect(r.dados.visto_escritorio_em).toBeNull();
    expect((await chamar("GET", "/api/relatorios/contagem", { cookie: c.escritorio.cookie })).dados).toEqual({ nao_vistos: 0 });
  });

  it("PATCH altera a identificação e registra quem alterou", async () => {
    const rel = await novoRelatorio(c);
    const maria = await criarTecnico("Maria");
    const r = await chamar("PATCH", `/api/relatorios/${rel.id}`, {
      corpo: { numero_os: "OS-2000", observacoes: "Cliente pediu urgência" },
      cookie: c.tablet,
      tecnico: maria,
    });
    expect(r.dados).toEqual({ ok: true });
    const depois = (await chamar("GET", `/api/relatorios/${rel.id}`, { cookie: c.tablet })).dados;
    expect(depois).toMatchObject({ numero_os: "OS-2000", observacoes: "Cliente pediu urgência", defeito_relatado: "Ruído alto", atualizado_por_nome: "Maria" });
    const vazio = await chamar("PATCH", `/api/relatorios/${rel.id}`, { corpo: { numero_os: "" }, cookie: c.tablet, tecnico: maria });
    expect(vazio.dados.campos).toEqual({ numero_os: "obrigatório" });
  });

  it("relatório enviado não pode ser editado pelo tablet", async () => {
    const rel = await novoRelatorio(c);
    await env.DB.prepare("UPDATE relatorios SET status = 'enviado', enviado_por = ? WHERE id = ?").bind(c.tecnico, rel.id).run();
    const r = await chamar("PATCH", `/api/relatorios/${rel.id}`, { corpo: { observacoes: "x" }, cookie: c.tablet, tecnico: c.tecnico });
    expect(r.status).toBe(409);
    expect(r.dados).toEqual({ erro: "Este relatório já foi enviado por João Técnico.", codigo: "nao_editavel" });
  });
});
```

- [ ] **Step 3: Rodar e confirmar a falha**

Run: `npx vitest run test/relatorios.test.js`
Expected: FAIL (rotas inexistentes).

- [ ] **Step 4: Criar `servidor/tecnico.js`**

Arquivo `servidor/tecnico.js`:

```js
/**
 * tecnico.js | Técnico que está usando o tablet. É identificação, não
 * autenticação (decisão do cliente): a segurança vem do tablet autorizado.
 * O front manda o id no cabeçalho X-Tecnico em toda escrita.
 */
import { ErroHttp } from "./http.js";

const tecnicoInvalido = () =>
  new ErroHttp(400, "Escolha quem você é antes de continuar.", { codigo: "tecnico_invalido" });

export async function tecnicoAtual(ctx) {
  const id = Number(ctx.request.headers.get("X-Tecnico"));
  if (!Number.isInteger(id) || id < 1) throw tecnicoInvalido();
  const tecnico = await ctx.env.DB.prepare("SELECT id, nome FROM tecnicos WHERE id = ? AND ativo = 1").bind(id).first();
  if (!tecnico) throw tecnicoInvalido();
  return tecnico;
}
```

- [ ] **Step 5: Criar `servidor/relatorio-base.js`**

Arquivo `servidor/relatorio-base.js`:

```js
/**
 * relatorio-base.js | Peças compartilhadas pelas rotas de relatório:
 * carregar, exigir "em andamento", marcar alteração, registrar evento e
 * montar o relatório completo.
 */
import { ErroHttp, agoraIso } from "./http.js";

export const CONSULTA_ITENS = `SELECT x.id, x.secao, x.ordem, x.rotulo, x.formato, x.unidade, x.referencia,
    x.valor_estado, x.valor_numero, x.valor_texto, x.observacao, x.atualizado_em, t.nome AS atualizado_por_nome
  FROM relatorio_itens x LEFT JOIN tecnicos t ON t.id = x.atualizado_por`;

export const CONSULTA_FOTOS = `SELECT x.id, x.etapa, x.legenda, x.bytes, x.mime, x.criado_em, t.nome AS enviado_por_nome
  FROM fotos x LEFT JOIN tecnicos t ON t.id = x.enviado_por`;

export const CONSULTA_PECAS = `SELECT x.id, x.descricao, x.quantidade, x.situacao, x.atualizado_em, t.nome AS atualizado_por_nome
  FROM pecas x LEFT JOIN tecnicos t ON t.id = x.atualizado_por`;

export const CONSULTA_HORAS = `SELECT x.id, x.tecnico_id, t.nome AS tecnico_nome, x.data, x.horas, x.atividade
  FROM horas x JOIN tecnicos t ON t.id = x.tecnico_id`;

const CONSULTA_EVENTOS = `SELECT x.id, x.acao, x.detalhe, x.ator_tipo, x.criado_em,
    CASE x.ator_tipo
      WHEN 'tecnico' THEN (SELECT nome FROM tecnicos WHERE id = x.ator_id)
      ELSE (SELECT nome FROM usuarios_escritorio WHERE id = x.ator_id)
    END AS ator_nome
  FROM eventos x`;

export const urlFoto = (id) => `/api/fotos/${id}`;

export async function relatorioOu404(env, id) {
  const r = await env.DB.prepare(
    "SELECT r.*, t.nome AS enviado_por_nome FROM relatorios r LEFT JOIN tecnicos t ON t.id = r.enviado_por WHERE r.id = ?"
  ).bind(id).first();
  if (!r) throw new ErroHttp(404, "Relatório não encontrado.");
  return r;
}

export async function relatorioEditavel(env, id) {
  const r = await relatorioOu404(env, id);
  if (r.status !== "em_andamento") {
    const mensagem = r.enviado_por_nome
      ? `Este relatório já foi enviado por ${r.enviado_por_nome}.`
      : "Este relatório não está mais em andamento.";
    throw new ErroHttp(409, mensagem, { codigo: "nao_editavel" });
  }
  return r;
}

/** Marca quem mexeu por último no relatório (aparece nos cartões do tablet). */
export function tocar(env, relatorioId, tecnicoId) {
  return env.DB.prepare("UPDATE relatorios SET atualizado_em = ?, atualizado_por = ? WHERE id = ?").bind(agoraIso(), tecnicoId, relatorioId);
}

export function evento(env, relatorioId, atorTipo, atorId, acao, detalhe = null) {
  return env.DB.prepare("INSERT INTO eventos (relatorio_id, ator_tipo, ator_id, acao, detalhe, criado_em) VALUES (?, ?, ?, ?, ?, ?)")
    .bind(relatorioId, atorTipo, atorId, acao, detalhe, agoraIso());
}

export async function relatorioCompleto(env, id) {
  const r = await env.DB.prepare(
    `SELECT r.*, c.id AS cliente_id, c.nome AS cliente_nome, e.fabricante, e.modelo, e.numero_serie, e.tag, tr.nome AS tipo_nome,
       (SELECT nome FROM tecnicos WHERE id = r.criado_por) AS criado_por_nome,
       (SELECT nome FROM tecnicos WHERE id = r.atualizado_por) AS atualizado_por_nome,
       (SELECT nome FROM tecnicos WHERE id = r.enviado_por) AS enviado_por_nome
     FROM relatorios r
     JOIN equipamentos e ON e.id = r.equipamento_id
     JOIN clientes c ON c.id = e.cliente_id
     JOIN tipos_redutor tr ON tr.id = r.tipo_id
     WHERE r.id = ?`
  ).bind(id).first();
  if (!r) throw new ErroHttp(404, "Relatório não encontrado.");

  const [itens, fotos, pecas, horas, eventos] = await env.DB.batch([
    env.DB.prepare(`${CONSULTA_ITENS} WHERE x.relatorio_id = ? ORDER BY x.ordem, x.id`).bind(id),
    env.DB.prepare(`${CONSULTA_FOTOS} WHERE x.relatorio_id = ? ORDER BY x.id`).bind(id),
    env.DB.prepare(`${CONSULTA_PECAS} WHERE x.relatorio_id = ? ORDER BY x.id`).bind(id),
    env.DB.prepare(`${CONSULTA_HORAS} WHERE x.relatorio_id = ? ORDER BY x.data, x.id`).bind(id),
    env.DB.prepare(`${CONSULTA_EVENTOS} WHERE x.relatorio_id = ? ORDER BY x.id`).bind(id),
  ]);

  return {
    ...r,
    itens: itens.results,
    fotos: fotos.results.map((f) => ({ ...f, url: urlFoto(f.id) })),
    pecas: pecas.results,
    horas: horas.results,
    eventos: eventos.results,
  };
}
```

- [ ] **Step 6: Criar `servidor/rotas/relatorios.js`**

Arquivo `servidor/rotas/relatorios.js`:

```js
/**
 * rotas/relatorios.js | Criar, listar, obter e editar a identificação dos
 * relatórios. Preenchimento, fotos e ciclo ficam em arquivos próprios.
 */
import { json, lerJson, agoraIso } from "../http.js";
import { texto, textos, numero, opcao, dataIso, idDaRota, erroCampo } from "../validar.js";
import { stmtAtualizar, padraoLike } from "../db.js";
import { tecnicoAtual } from "../tecnico.js";
import { relatorioEditavel, relatorioCompleto, tocar, evento } from "../relatorio-base.js";

const STATUS = ["em_andamento", "enviado", "recebido", "orcado"];
const POR_PAGINA = 50;

const FROM_LISTA = `FROM relatorios r
  JOIN equipamentos e ON e.id = r.equipamento_id
  JOIN clientes c ON c.id = e.cliente_id`;

const SELECT_LISTA = `SELECT r.id, r.numero_os, r.status, r.criado_em, r.atualizado_em, r.enviado_em, r.visto_escritorio_em,
    c.id AS cliente_id, c.nome AS cliente_nome,
    e.id AS equipamento_id, e.fabricante, e.modelo, e.numero_serie, e.tag,
    (SELECT nome FROM tecnicos WHERE id = r.criado_por) AS criado_por_nome,
    (SELECT nome FROM tecnicos WHERE id = r.atualizado_por) AS atualizado_por_nome,
    (SELECT nome FROM tecnicos WHERE id = r.enviado_por) AS enviado_por_nome`;

const COLUNAS_BUSCA = ["r.numero_os", "r.defeito_relatado", "r.observacoes", "c.nome", "e.fabricante", "e.modelo", "e.numero_serie", "e.tag"];

// Os filtros de data são dias de Brasília (UTC−3, sem horário de verão
// desde 2019). criado_em é UTC: 00:00 em Brasília = 03:00 UTC.
const inicioDoDiaBrasilia = (dia) => `${dia}T03:00:00.000Z`;
function diaSeguinte(dia) {
  const d = new Date(`${dia}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}

const idDaQuery = (p, campo) => numero({ [campo]: Number(p[campo]) }, campo, { inteiro: true, min: 1 });

function filtros(url) {
  const p = Object.fromEntries(url.searchParams);
  const where = [];
  const params = [];
  if (p.status) {
    where.push("r.status = ?");
    params.push(opcao(p, "status", STATUS));
  }
  if (p.cliente_id) {
    where.push("c.id = ?");
    params.push(idDaQuery(p, "cliente_id"));
  }
  if (p.os && p.os.trim()) {
    where.push("r.numero_os = ?");
    params.push(p.os.trim());
  }
  if (p.tecnico_id) {
    const t = idDaQuery(p, "tecnico_id");
    where.push("(r.criado_por = ? OR r.enviado_por = ? OR EXISTS (SELECT 1 FROM relatorio_itens i WHERE i.relatorio_id = r.id AND i.atualizado_por = ?))");
    params.push(t, t, t);
  }
  if (p.de) {
    where.push("r.criado_em >= ?");
    params.push(inicioDoDiaBrasilia(dataIso(p, "de")));
  }
  if (p.ate) {
    where.push("r.criado_em < ?");
    params.push(inicioDoDiaBrasilia(diaSeguinte(dataIso(p, "ate"))));
  }
  if (p.q && p.q.trim()) {
    const padrao = padraoLike(p.q.trim());
    where.push(`(${COLUNAS_BUSCA.map((col) => `${col} LIKE ? ESCAPE '\\'`).join(" OR ")})`);
    params.push(...COLUNAS_BUSCA.map(() => padrao));
  }
  return { where: where.length ? ` WHERE ${where.join(" AND ")}` : "", params };
}

export function registrar(add) {
  // Registrada ANTES de /api/relatorios/:id, senão ":id" capturaria "contagem".
  add("GET", "/api/relatorios/contagem", ["escritorio"], async ({ env }) => {
    const r = await env.DB.prepare("SELECT COUNT(*) AS n FROM relatorios WHERE status = 'enviado' AND visto_escritorio_em IS NULL").first();
    return json({ nao_vistos: r.n });
  });

  add("GET", "/api/relatorios", ["escritorio", "tablet"], async ({ env, url }) => {
    const { where, params } = filtros(url);
    const pagina = Math.max(1, Number.parseInt(url.searchParams.get("pagina") || "1", 10) || 1);
    const [lista, total] = await env.DB.batch([
      env.DB.prepare(`${SELECT_LISTA} ${FROM_LISTA}${where} ORDER BY r.atualizado_em DESC, r.id DESC LIMIT ? OFFSET ?`)
        .bind(...params, POR_PAGINA, (pagina - 1) * POR_PAGINA),
      env.DB.prepare(`SELECT COUNT(*) AS total ${FROM_LISTA}${where}`).bind(...params),
    ]);
    return json({ itens: lista.results, total: total.results[0].total, pagina, por_pagina: POR_PAGINA });
  });

  add("POST", "/api/relatorios", ["tablet"], async (ctx) => {
    const { env } = ctx;
    const tecnico = await tecnicoAtual(ctx);
    const dados = await lerJson(ctx.request);
    const equipamentoId = numero(dados, "equipamento_id", { obrigatorio: true, inteiro: true, min: 1 });
    const numeroOs = texto(dados, "numero_os", { obrigatorio: true, max: 30 });
    const defeito = texto(dados, "defeito_relatado", { max: 2000 });
    const equipamento = await env.DB.prepare("SELECT id, tipo_id FROM equipamentos WHERE id = ?").bind(equipamentoId).first();
    if (!equipamento) throw erroCampo("equipamento_id", "equipamento não encontrado");

    const agora = agoraIso();
    const novo = await env.DB.prepare(
      `INSERT INTO relatorios (numero_os, equipamento_id, tipo_id, defeito_relatado, status, criado_por, criado_em, atualizado_por, atualizado_em)
       VALUES (?, ?, ?, ?, 'em_andamento', ?, ?, ?, ?) RETURNING id`
    ).bind(numeroOs, equipamento.id, equipamento.tipo_id, defeito, tecnico.id, agora, tecnico.id, agora).first();

    try {
      // Cópia do checklist: o relatório fica imune a mudanças futuras no modelo.
      await env.DB.batch([
        env.DB.prepare(
          `INSERT INTO relatorio_itens (relatorio_id, secao, ordem, rotulo, formato, unidade, referencia)
           SELECT ?, secao, ordem, rotulo, formato, unidade, referencia FROM itens_checklist
           WHERE tipo_id = ? AND ativo = 1 ORDER BY ordem, id`
        ).bind(novo.id, equipamento.tipo_id),
        evento(env, novo.id, "tecnico", tecnico.id, "criado"),
      ]);
    } catch (erro) {
      await env.DB.prepare("DELETE FROM relatorios WHERE id = ?").bind(novo.id).run();
      throw erro;
    }
    return json(await relatorioCompleto(env, novo.id), 201);
  });

  add("GET", "/api/relatorios/:id", ["escritorio", "tablet"], async ({ env, params, sessao }) => {
    const id = idDaRota(params.id);
    const r = await relatorioCompleto(env, id);
    if (sessao.tipo === "escritorio" && r.status !== "em_andamento" && !r.visto_escritorio_em) {
      r.visto_escritorio_em = agoraIso();
      await env.DB.prepare("UPDATE relatorios SET visto_escritorio_em = ? WHERE id = ? AND visto_escritorio_em IS NULL")
        .bind(r.visto_escritorio_em, id)
        .run();
    }
    return json(r);
  });

  add("PATCH", "/api/relatorios/:id", ["tablet"], async (ctx) => {
    const { env } = ctx;
    const tecnico = await tecnicoAtual(ctx);
    const id = idDaRota(ctx.params.id);
    await relatorioEditavel(env, id);
    const valores = textos(
      await lerJson(ctx.request),
      { numero_os: { obrigatorio: true, max: 30 }, defeito_relatado: { max: 2000 }, observacoes: { max: 4000 } },
      { parcial: true }
    );
    await env.DB.batch([stmtAtualizar(env, "relatorios", id, valores), tocar(env, id, tecnico.id)]);
    return json({ ok: true });
  });
}
```

- [ ] **Step 7: Registrar as rotas**

Arquivo `servidor/rotas/index.js`:

```js
/**
 * rotas/index.js | Todos os registradores de rota, na ordem de registro.
 */
import { registrar as sessao } from "./sessao.js";
import { registrar as tablets } from "./tablets.js";
import { registrar as usuarios } from "./usuarios.js";
import { registrar as tecnicos } from "./tecnicos.js";
import { registrar as clientes } from "./clientes.js";
import { registrar as equipamentos } from "./equipamentos.js";
import { registrar as tipos } from "./tipos.js";
import { registrar as relatorios } from "./relatorios.js";

export const registradores = [sessao, tablets, usuarios, tecnicos, clientes, equipamentos, tipos, relatorios];
```

- [ ] **Step 8: Rodar e confirmar que passa**

Run: `npx vitest run test/relatorios.test.js`
Expected: PASS.

- [ ] **Step 9: Rodar todos os testes e fazer commit**

Run: `npm test`
Expected: PASS.

```bash
git add servidor/tecnico.js servidor/relatorio-base.js servidor/rotas/relatorios.js servidor/rotas/index.js test/cenario.js test/relatorios.test.js
git commit -m "Adiciona criação, listagem e edição de relatórios"
```

---

### Task 10: Preenchimento (respostas do checklist, peças e horas)

**Files:**
- Create: `servidor/rotas/preenchimento.js`
- Modify: `servidor/rotas/index.js` (reescrever)
- Test: `test/preenchimento.test.js`

**Interfaces:**
- Consumes: `tecnicoAtual` (Task 9); `relatorioEditavel`, `tocar`, `CONSULTA_PECAS`, `CONSULTA_HORAS` (Task 9); utilitários da Task 2.
- Produces (todas só para o tablet, e só com relatório em andamento):
  - `PATCH /api/relatorios/:id/itens/:item_id` `{ valor_estado? | valor_numero? | valor_texto?, observacao? }` → `{ ok: true, atualizado_em, atualizado_por_nome }`. O campo de valor precisa bater com o formato do item. `null` limpa o valor.
  - `POST /api/relatorios/:id/pecas` `{ descricao, quantidade, situacao }` → 201 `{ id, descricao, quantidade, situacao, atualizado_em, atualizado_por_nome }`; `PATCH` e `DELETE /api/relatorios/:id/pecas/:sub_id`.
  - `POST /api/relatorios/:id/horas` `{ tecnico_id, data, horas, atividade? }` → 201 `{ id, tecnico_id, tecnico_nome, data, horas, atividade }`; `PATCH` e `DELETE /api/relatorios/:id/horas/:sub_id`.

- [ ] **Step 1: Escrever os testes (vão falhar)**

Arquivo `test/preenchimento.test.js`:

```js
import { env } from "cloudflare:test";
import { describe, it, expect, beforeEach } from "vitest";
import { chamar, criarTecnico } from "./ajuda.js";
import { cenario, novoRelatorio } from "./cenario.js";

let c;
let rel;
beforeEach(async () => {
  c = await cenario();
  rel = await novoRelatorio(c);
});

const doTablet = (metodo, caminho, corpo, tecnico = c.tecnico) => chamar(metodo, caminho, { corpo, cookie: c.tablet, tecnico });
const obter = async () => (await chamar("GET", `/api/relatorios/${rel.id}`, { cookie: c.tablet })).dados;
const item = (i) => `/api/relatorios/${rel.id}/itens/${rel.itens[i].id}`;

describe("respostas do checklist", () => {
  it("salva estado, medida e texto, registrando quem preencheu", async () => {
    const maria = await criarTecnico("Maria");
    const r = await doTablet("PATCH", item(0), { valor_estado: "substituir", observacao: "Dentes gastos" }, maria);
    expect(r.dados).toMatchObject({ ok: true, atualizado_por_nome: "Maria" });
    await doTablet("PATCH", item(1), { valor_numero: 0.18 });
    await doTablet("PATCH", item(2), { valor_texto: "Trocar coroa e rolamentos" });
    const d = await obter();
    expect(d.itens.map((i) => [i.valor_estado, i.valor_numero, i.valor_texto])).toEqual([
      ["substituir", null, null],
      [null, 0.18, null],
      [null, null, "Trocar coroa e rolamentos"],
    ]);
    expect(d.itens[0]).toMatchObject({ observacao: "Dentes gastos", atualizado_por_nome: "Maria" });
    expect(d.atualizado_por_nome).toBe("João Técnico");
  });

  it("null limpa o valor", async () => {
    await doTablet("PATCH", item(0), { valor_estado: "ok" });
    await doTablet("PATCH", item(0), { valor_estado: null });
    expect((await obter()).itens[0].valor_estado).toBeNull();
  });

  it("recusa campo de outro formato, estado inválido e corpo vazio", async () => {
    expect((await doTablet("PATCH", item(0), { valor_numero: 1 })).dados.campos).toEqual({ valor_numero: "não se aplica a itens do formato estado" });
    expect((await doTablet("PATCH", item(0), { valor_estado: "quebrado" })).status).toBe(400);
    expect((await doTablet("PATCH", item(1), { valor_numero: "0,18" })).dados.campos).toEqual({ valor_numero: "deve ser número" });
    expect((await doTablet("PATCH", item(0), {})).dados.erro).toBe("Nada para salvar.");
  });

  it("item de outro relatório é 404", async () => {
    const outro = await novoRelatorio(c, "OS-2");
    expect((await doTablet("PATCH", `/api/relatorios/${rel.id}/itens/${outro.itens[0].id}`, { valor_estado: "ok" })).status).toBe(404);
  });

  it("relatório enviado não aceita respostas", async () => {
    await env.DB.prepare("UPDATE relatorios SET status = 'enviado', enviado_por = ? WHERE id = ?").bind(c.tecnico, rel.id).run();
    const r = await doTablet("PATCH", item(0), { valor_estado: "ok" });
    expect(r.status).toBe(409);
    expect(r.dados.codigo).toBe("nao_editavel");
  });

  it("o escritório não preenche", async () => {
    const r = await chamar("PATCH", item(0), { corpo: { valor_estado: "ok" }, cookie: c.escritorio.cookie });
    expect(r.status).toBe(403);
  });
});

describe("peças", () => {
  it("adiciona, edita e remove", async () => {
    const nova = await doTablet("POST", `/api/relatorios/${rel.id}/pecas`, { descricao: "Rolamento 6310", quantidade: 2, situacao: "necessaria" });
    expect(nova.status).toBe(201);
    expect(nova.dados).toMatchObject({ descricao: "Rolamento 6310", quantidade: 2, situacao: "necessaria", atualizado_por_nome: "João Técnico" });
    const editada = await doTablet("PATCH", `/api/relatorios/${rel.id}/pecas/${nova.dados.id}`, { situacao: "trocada" });
    expect(editada.dados).toMatchObject({ descricao: "Rolamento 6310", situacao: "trocada" });
    expect((await obter()).pecas).toHaveLength(1);
    const removida = await doTablet("DELETE", `/api/relatorios/${rel.id}/pecas/${nova.dados.id}`);
    expect(removida.dados).toEqual({ ok: true });
    expect((await obter()).pecas).toHaveLength(0);
  });

  it("valida quantidade e situação; peça de outro relatório é 404", async () => {
    const base = `/api/relatorios/${rel.id}/pecas`;
    expect((await doTablet("POST", base, { descricao: "X", quantidade: 0, situacao: "trocada" })).status).toBe(400);
    expect((await doTablet("POST", base, { descricao: "X", quantidade: 1, situacao: "talvez" })).status).toBe(400);
    expect((await doTablet("PATCH", `${base}/999`, { quantidade: 1 })).status).toBe(404);
    const { dados } = await doTablet("POST", base, { descricao: "X", quantidade: 1, situacao: "trocada" });
    expect((await doTablet("PATCH", `${base}/${dados.id}`, {})).dados.erro).toBe("Nada para salvar.");
  });
});

describe("horas", () => {
  it("lança horas de qualquer técnico ativo, em passos de 15 minutos", async () => {
    const maria = await criarTecnico("Maria");
    const base = `/api/relatorios/${rel.id}/horas`;
    const nova = await doTablet("POST", base, { tecnico_id: maria, data: "2026-11-27", horas: 3.75, atividade: "Desmontagem" });
    expect(nova.status).toBe(201);
    expect(nova.dados).toMatchObject({ tecnico_id: maria, tecnico_nome: "Maria", data: "2026-11-27", horas: 3.75, atividade: "Desmontagem" });
    expect((await doTablet("PATCH", `${base}/${nova.dados.id}`, { horas: 4 })).dados.horas).toBe(4);
    expect((await obter()).horas).toHaveLength(1);
    expect((await doTablet("DELETE", `${base}/${nova.dados.id}`)).dados).toEqual({ ok: true });
  });

  it("recusa técnico inativo, horas fora do passo e data inválida", async () => {
    const inativo = await criarTecnico("Saiu", false);
    const base = `/api/relatorios/${rel.id}/horas`;
    expect((await doTablet("POST", base, { tecnico_id: inativo, data: "2026-11-27", horas: 1 })).dados.campos).toEqual({ tecnico_id: "técnico não encontrado ou inativo" });
    expect((await doTablet("POST", base, { tecnico_id: c.tecnico, data: "2026-11-27", horas: 1.3 })).dados.campos).toEqual({ horas: "deve ser múltiplo de 0.25" });
    expect((await doTablet("POST", base, { tecnico_id: c.tecnico, data: "27/11", horas: 1 })).status).toBe(400);
    expect((await doTablet("POST", base, { tecnico_id: c.tecnico, data: "2026-11-27", horas: 25 })).status).toBe(400);
  });
});
```

- [ ] **Step 2: Rodar e confirmar a falha**

Run: `npx vitest run test/preenchimento.test.js`
Expected: FAIL (rotas inexistentes).

- [ ] **Step 3: Criar `servidor/rotas/preenchimento.js`**

Arquivo `servidor/rotas/preenchimento.js`:

```js
/**
 * rotas/preenchimento.js | O que o técnico preenche no relatório:
 * respostas do checklist, peças e horas. Cada campo é salvo sozinho
 * (vale a última gravação), o que permite vários técnicos no mesmo
 * relatório sem um apagar o trabalho do outro.
 */
import { json, lerJson, ErroHttp, agoraIso } from "../http.js";
import { texto, numero, opcao, dataIso, presente, idDaRota, erroCampo } from "../validar.js";
import { stmtAtualizar } from "../db.js";
import { tecnicoAtual } from "../tecnico.js";
import { relatorioEditavel, tocar, CONSULTA_PECAS, CONSULTA_HORAS } from "../relatorio-base.js";

const ESTADOS = ["ok", "atencao", "substituir", "na"];
const SITUACOES = ["trocada", "necessaria"];
const CAMPO_DO_FORMATO = { estado: "valor_estado", medida: "valor_numero", texto: "valor_texto" };

function lerValor(dados, formato) {
  if (formato === "estado") return opcao(dados, "valor_estado", ESTADOS);
  if (formato === "medida") return numero(dados, "valor_numero");
  return texto(dados, "valor_texto", { max: 2000 });
}

function lerPeca(dados, parcial) {
  const v = {};
  if (!parcial || presente(dados, "descricao")) v.descricao = texto(dados, "descricao", { obrigatorio: true, max: 200 });
  if (!parcial || presente(dados, "quantidade")) v.quantidade = numero(dados, "quantidade", { obrigatorio: true, min: 0.01, max: 100000 });
  if (!parcial || presente(dados, "situacao")) v.situacao = opcao(dados, "situacao", SITUACOES, { obrigatorio: true });
  return v;
}

async function lerHora(env, dados, parcial) {
  const v = {};
  if (!parcial || presente(dados, "tecnico_id")) {
    v.tecnico_id = numero(dados, "tecnico_id", { obrigatorio: true, inteiro: true, min: 1 });
    const t = await env.DB.prepare("SELECT 1 FROM tecnicos WHERE id = ? AND ativo = 1").bind(v.tecnico_id).first();
    if (!t) throw erroCampo("tecnico_id", "técnico não encontrado ou inativo");
  }
  if (!parcial || presente(dados, "data")) v.data = dataIso(dados, "data", { obrigatorio: true });
  if (!parcial || presente(dados, "horas")) v.horas = numero(dados, "horas", { obrigatorio: true, min: 0.25, max: 24, passo: 0.25 });
  if (!parcial || presente(dados, "atividade")) v.atividade = texto(dados, "atividade", { max: 200 });
  return v;
}

/**
 * POST / PATCH / DELETE de uma lista do relatório (peças, horas).
 * carimbo(tecnico, agora, criando) devolve as colunas de auditoria.
 */
function registrarLista(add, { caminho, tabela, ler, consulta, carimbo }) {
  const base = `/api/relatorios/:id/${caminho}`;

  add("POST", base, ["tablet"], async (ctx) => {
    const { env } = ctx;
    const tecnico = await tecnicoAtual(ctx);
    const id = idDaRota(ctx.params.id);
    await relatorioEditavel(env, id);
    const valores = {
      ...(await ler(env, await lerJson(ctx.request), false)),
      ...carimbo(tecnico, agoraIso(), true),
      relatorio_id: id,
    };
    const colunas = Object.keys(valores);
    const novo = await env.DB.prepare(
      `INSERT INTO ${tabela} (${colunas.join(", ")}) VALUES (${colunas.map(() => "?").join(", ")}) RETURNING id`
    ).bind(...colunas.map((col) => valores[col])).first();
    await tocar(env, id, tecnico.id).run();
    return json(await env.DB.prepare(`${consulta} WHERE x.id = ?`).bind(novo.id).first(), 201);
  });

  async function carregar(ctx) {
    const tecnico = await tecnicoAtual(ctx);
    const id = idDaRota(ctx.params.id);
    const subId = idDaRota(ctx.params.sub_id);
    await relatorioEditavel(ctx.env, id);
    const existe = await ctx.env.DB.prepare(`SELECT id FROM ${tabela} WHERE id = ? AND relatorio_id = ?`).bind(subId, id).first();
    if (!existe) throw new ErroHttp(404, "Não encontrado.");
    return { tecnico, id, subId };
  }

  add("PATCH", `${base}/:sub_id`, ["tablet"], async (ctx) => {
    const { env } = ctx;
    const { tecnico, id, subId } = await carregar(ctx);
    const valores = await ler(env, await lerJson(ctx.request), true);
    if (Object.keys(valores).length === 0) throw new ErroHttp(400, "Nada para salvar.");
    Object.assign(valores, carimbo(tecnico, agoraIso(), false));
    await env.DB.batch([stmtAtualizar(env, tabela, subId, valores), tocar(env, id, tecnico.id)]);
    return json(await env.DB.prepare(`${consulta} WHERE x.id = ?`).bind(subId).first());
  });

  add("DELETE", `${base}/:sub_id`, ["tablet"], async (ctx) => {
    const { env } = ctx;
    const { tecnico, id, subId } = await carregar(ctx);
    await env.DB.batch([env.DB.prepare(`DELETE FROM ${tabela} WHERE id = ?`).bind(subId), tocar(env, id, tecnico.id)]);
    return json({ ok: true });
  });
}

export function registrar(add) {
  add("PATCH", "/api/relatorios/:id/itens/:item_id", ["tablet"], async (ctx) => {
    const { env } = ctx;
    const tecnico = await tecnicoAtual(ctx);
    const id = idDaRota(ctx.params.id);
    const itemId = idDaRota(ctx.params.item_id);
    await relatorioEditavel(env, id);
    const item = await env.DB.prepare("SELECT id, formato FROM relatorio_itens WHERE id = ? AND relatorio_id = ?").bind(itemId, id).first();
    if (!item) throw new ErroHttp(404, "Item não encontrado.");

    const dados = await lerJson(ctx.request);
    for (const [formato, campo] of Object.entries(CAMPO_DO_FORMATO)) {
      if (formato !== item.formato && presente(dados, campo)) {
        throw erroCampo(campo, `não se aplica a itens do formato ${item.formato}`);
      }
    }
    const valores = {};
    const campoValor = CAMPO_DO_FORMATO[item.formato];
    if (presente(dados, campoValor)) valores[campoValor] = lerValor(dados, item.formato);
    if (presente(dados, "observacao")) valores.observacao = texto(dados, "observacao", { max: 2000 });
    if (Object.keys(valores).length === 0) throw new ErroHttp(400, "Nada para salvar.");

    valores.atualizado_por = tecnico.id;
    valores.atualizado_em = agoraIso();
    await env.DB.batch([stmtAtualizar(env, "relatorio_itens", itemId, valores), tocar(env, id, tecnico.id)]);
    return json({ ok: true, atualizado_em: valores.atualizado_em, atualizado_por_nome: tecnico.nome });
  });

  registrarLista(add, {
    caminho: "pecas",
    tabela: "pecas",
    ler: async (_env, dados, parcial) => lerPeca(dados, parcial),
    consulta: CONSULTA_PECAS,
    carimbo: (tecnico, agora, criando) => ({ atualizado_por: tecnico.id, atualizado_em: agora, ...(criando ? { criado_em: agora } : {}) }),
  });

  registrarLista(add, {
    caminho: "horas",
    tabela: "horas",
    ler: lerHora,
    consulta: CONSULTA_HORAS,
    carimbo: (_tecnico, agora, criando) => (criando ? { criado_em: agora } : {}),
  });
}
```

- [ ] **Step 4: Registrar as rotas**

Arquivo `servidor/rotas/index.js`:

```js
/**
 * rotas/index.js | Todos os registradores de rota, na ordem de registro.
 */
import { registrar as sessao } from "./sessao.js";
import { registrar as tablets } from "./tablets.js";
import { registrar as usuarios } from "./usuarios.js";
import { registrar as tecnicos } from "./tecnicos.js";
import { registrar as clientes } from "./clientes.js";
import { registrar as equipamentos } from "./equipamentos.js";
import { registrar as tipos } from "./tipos.js";
import { registrar as relatorios } from "./relatorios.js";
import { registrar as preenchimento } from "./preenchimento.js";

export const registradores = [sessao, tablets, usuarios, tecnicos, clientes, equipamentos, tipos, relatorios, preenchimento];
```

- [ ] **Step 5: Rodar e confirmar que passa**

Run: `npx vitest run test/preenchimento.test.js`
Expected: PASS.

- [ ] **Step 6: Rodar todos os testes e fazer commit**

Run: `npm test`
Expected: PASS.

```bash
git add servidor/rotas/preenchimento.js servidor/rotas/index.js test/preenchimento.test.js
git commit -m "Adiciona preenchimento do checklist, peças e horas"
```

---

### Task 11: Fotos (upload, download, legenda, exclusão)

**Files:**
- Create: `servidor/rotas/fotos.js`
- Modify: `servidor/rotas/index.js` (reescrever)
- Test: `test/fotos.test.js`

**Interfaces:**
- Consumes: `tecnicoAtual`, `relatorioEditavel`, `relatorioOu404`, `tocar`, `CONSULTA_FOTOS`, `urlFoto` (Task 9).
- Produces:
  - `POST /api/relatorios/:id/fotos` (tablet, multipart com `arquivo`, `etapa` e `legenda?`) → 201 `{ id, etapa, legenda, bytes, mime, criado_em, enviado_por_nome, url }`. Erros: 400 (sem arquivo, etapa inválida), 413 (> 5 MB), 415 (tipo não aceito ou bytes que não batem com o tipo declarado), 409 (60 fotos).
  - `GET /api/fotos/:id` (ambos) → bytes com `Content-Type` do banco e `Cache-Control: private, max-age=86400`.
  - `PATCH /api/fotos/:id` (tablet) `{ etapa?, legenda? }` → foto; `DELETE /api/fotos/:id` (tablet) → `{ ok: true }`. Ambos exigem relatório em andamento.
  - Chave no R2: `relatorios/<relatorio_id>/<uuid>.<jpg|png|webp>`.

- [ ] **Step 1: Escrever os testes (vão falhar)**

Arquivo `test/fotos.test.js`:

```js
import { env } from "cloudflare:test";
import { describe, it, expect, beforeEach } from "vitest";
import { chamar } from "./ajuda.js";
import { cenario, novoRelatorio } from "./cenario.js";

let c;
let rel;
beforeEach(async () => {
  c = await cenario();
  rel = await novoRelatorio(c);
});

const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 16, 74, 70, 73, 70, 0, 1]);
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
const SVG = new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>');

// etapa: null = não manda o campo (undefined cairia no valor padrão).
function enviar(bytes, tipo, { etapa = "chegada", legenda } = {}) {
  const form = new FormData();
  form.append("arquivo", new File([bytes], "foto", { type: tipo }));
  if (etapa !== null) form.append("etapa", etapa);
  if (legenda !== undefined) form.append("legenda", legenda);
  return chamar("POST", `/api/relatorios/${rel.id}/fotos`, { form, cookie: c.tablet, tecnico: c.tecnico });
}

describe("upload", () => {
  it("guarda JPEG no R2 privado e registra no relatório", async () => {
    const r = await enviar(JPEG, "image/jpeg", { etapa: "dano", legenda: "Coroa trincada" });
    expect(r.status).toBe(201);
    expect(r.dados).toMatchObject({ etapa: "dano", legenda: "Coroa trincada", bytes: JPEG.length, mime: "image/jpeg", enviado_por_nome: "João Técnico" });
    expect(r.dados.url).toBe(`/api/fotos/${r.dados.id}`);
    const { r2_chave } = await env.DB.prepare("SELECT r2_chave FROM fotos WHERE id = ?").bind(r.dados.id).first();
    expect(r2_chave).toMatch(new RegExp(`^relatorios/${rel.id}/[0-9a-f-]{36}\\.jpg$`));
    const objeto = await env.FOTOS.get(r2_chave);
    expect(objeto.httpMetadata.contentType).toBe("image/jpeg");
    const completo = await chamar("GET", `/api/relatorios/${rel.id}`, { cookie: c.tablet });
    expect(completo.dados.fotos).toHaveLength(1);
    expect(completo.dados.fotos[0]).not.toHaveProperty("r2_chave");
  });

  it("aceita PNG", async () => {
    expect((await enviar(PNG, "image/png")).status).toBe(201);
  });

  it("recusa SVG e arquivo cujo conteúdo não bate com o tipo", async () => {
    const svg = await enviar(SVG, "image/svg+xml");
    expect(svg.status).toBe(415);
    expect(svg.dados.erro).toBe("Formato não aceito. Envie JPEG, PNG ou WebP.");
    expect((await enviar(PNG, "image/jpeg")).status).toBe(415);
    expect((await enviar(SVG, "image/jpeg")).status).toBe(415);
  });

  it("recusa foto acima de 5 MB", async () => {
    const grande = new Uint8Array(5 * 1024 * 1024 + 1);
    grande.set(JPEG);
    const r = await enviar(grande, "image/jpeg");
    expect(r.status).toBe(413);
    expect(r.dados.erro).toBe("A foto passa de 5 MB.");
  });

  it("exige arquivo e etapa válida", async () => {
    expect((await enviar(JPEG, "image/jpeg", { etapa: "festa" })).status).toBe(400);
    expect((await enviar(JPEG, "image/jpeg", { etapa: null })).dados.campos).toEqual({ etapa: "obrigatório" });
    const form = new FormData();
    form.append("etapa", "chegada");
    const semArquivo = await chamar("POST", `/api/relatorios/${rel.id}/fotos`, { form, cookie: c.tablet, tecnico: c.tecnico });
    expect(semArquivo.dados.campos).toEqual({ arquivo: "obrigatório" });
  });

  it("limita a 60 fotos por relatório", async () => {
    const agora = new Date().toISOString();
    await env.DB.batch(
      Array.from({ length: 60 }, (_, i) =>
        env.DB.prepare("INSERT INTO fotos (relatorio_id, r2_chave, mime, etapa, bytes, enviado_por, criado_em) VALUES (?, ?, 'image/jpeg', 'outro', 1, ?, ?)")
          .bind(rel.id, `x/${i}`, c.tecnico, agora)
      )
    );
    const r = await enviar(JPEG, "image/jpeg");
    expect(r.status).toBe(409);
    expect(r.dados.erro).toBe("Limite de 60 fotos por relatório.");
  });
});

describe("download, legenda e exclusão", () => {
  it("serve a foto só para quem tem sessão", async () => {
    const { dados } = await enviar(JPEG, "image/jpeg");
    const { res, status } = await chamar("GET", dados.url, { cookie: c.escritorio.cookie });
    expect(status).toBe(200);
    expect(res.headers.get("Content-Type")).toBe("image/jpeg");
    expect(res.headers.get("Cache-Control")).toBe("private, max-age=86400");
    expect(new Uint8Array(await res.arrayBuffer())).toEqual(JPEG);
    expect((await chamar("GET", dados.url)).status).toBe(401);
    expect((await chamar("GET", "/api/fotos/999", { cookie: c.tablet })).status).toBe(404);
  });

  it("edita legenda e etapa; remove do banco e do R2", async () => {
    const { dados } = await enviar(JPEG, "image/jpeg");
    const { r2_chave } = await env.DB.prepare("SELECT r2_chave FROM fotos WHERE id = ?").bind(dados.id).first();
    const editada = await chamar("PATCH", `/api/fotos/${dados.id}`, { corpo: { legenda: "Montagem final", etapa: "montagem" }, cookie: c.tablet, tecnico: c.tecnico });
    expect(editada.dados).toMatchObject({ legenda: "Montagem final", etapa: "montagem" });
    const removida = await chamar("DELETE", `/api/fotos/${dados.id}`, { cookie: c.tablet, tecnico: c.tecnico });
    expect(removida.dados).toEqual({ ok: true });
    expect(await env.FOTOS.get(r2_chave)).toBeNull();
    expect((await chamar("GET", `/api/relatorios/${rel.id}`, { cookie: c.tablet })).dados.fotos).toHaveLength(0);
  });

  it("relatório enviado não aceita nova foto nem exclusão", async () => {
    const { dados } = await enviar(JPEG, "image/jpeg");
    await env.DB.prepare("UPDATE relatorios SET status = 'enviado', enviado_por = ? WHERE id = ?").bind(c.tecnico, rel.id).run();
    expect((await enviar(JPEG, "image/jpeg")).status).toBe(409);
    expect((await chamar("DELETE", `/api/fotos/${dados.id}`, { cookie: c.tablet, tecnico: c.tecnico })).status).toBe(409);
  });
});
```

- [ ] **Step 2: Rodar e confirmar a falha**

Run: `npx vitest run test/fotos.test.js`
Expected: FAIL (rotas inexistentes).

- [ ] **Step 3: Criar `servidor/rotas/fotos.js`**

Arquivo `servidor/rotas/fotos.js`:

```js
/**
 * rotas/fotos.js | Fotos dos relatórios no bucket R2 PRIVADO. O tipo é
 * conferido pelos primeiros bytes (nada de SVG, que executa script), a
 * chave é gerada pelo servidor e o download só sai pela API autenticada.
 */
import { json, ErroHttp, lerJson, agoraIso } from "../http.js";
import { texto, opcao, idDaRota, erroCampo, exigirAlgo, presente } from "../validar.js";
import { stmtAtualizar, primeiroOu404 } from "../db.js";
import { tecnicoAtual } from "../tecnico.js";
import { relatorioEditavel, tocar, CONSULTA_FOTOS, urlFoto } from "../relatorio-base.js";

const EXTENSAO = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };
const ETAPAS = ["chegada", "desmontagem", "dano", "montagem", "outro"];
const MAX_BYTES = 5 * 1024 * 1024;
const MAX_FOTOS = 60;
const FORMATO_NAO_ACEITO = "Formato não aceito. Envie JPEG, PNG ou WebP.";

function tipoPelosBytes(b) {
  if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  if (b.length >= 8 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return "image/png";
  const ascii = (ini, fim) => String.fromCharCode(...b.slice(ini, fim));
  if (b.length >= 12 && ascii(0, 4) === "RIFF" && ascii(8, 12) === "WEBP") return "image/webp";
  return null;
}

async function fotoOu404(env, id) {
  return primeiroOu404(env, "SELECT id, relatorio_id, r2_chave, mime FROM fotos WHERE id = ?", [id], "Foto não encontrada.");
}

const fotoParaResposta = async (env, id) => {
  const f = await env.DB.prepare(`${CONSULTA_FOTOS} WHERE x.id = ?`).bind(id).first();
  return { ...f, url: urlFoto(f.id) };
};

export function registrar(add) {
  add("POST", "/api/relatorios/:id/fotos", ["tablet"], async (ctx) => {
    const { env, request } = ctx;
    const tecnico = await tecnicoAtual(ctx);
    const id = idDaRota(ctx.params.id);
    await relatorioEditavel(env, id);

    let form;
    try {
      form = await request.formData();
    } catch {
      throw new ErroHttp(400, "Envio de foto inválido.");
    }
    const arquivo = form.get("arquivo");
    if (!arquivo || typeof arquivo === "string") throw erroCampo("arquivo", "obrigatório");
    const etapa = opcao({ etapa: form.get("etapa") }, "etapa", ETAPAS, { obrigatorio: true });
    const legenda = texto({ legenda: form.get("legenda") }, "legenda", { max: 200 });
    if (arquivo.size > MAX_BYTES) throw new ErroHttp(413, "A foto passa de 5 MB.");

    const bytes = new Uint8Array(await arquivo.arrayBuffer());
    const mime = tipoPelosBytes(bytes);
    if (!mime || mime !== arquivo.type) throw new ErroHttp(415, FORMATO_NAO_ACEITO);

    const { n } = await env.DB.prepare("SELECT COUNT(*) AS n FROM fotos WHERE relatorio_id = ?").bind(id).first();
    if (n >= MAX_FOTOS) throw new ErroHttp(409, "Limite de 60 fotos por relatório.");

    const chave = `relatorios/${id}/${crypto.randomUUID()}.${EXTENSAO[mime]}`;
    await env.FOTOS.put(chave, bytes, { httpMetadata: { contentType: mime } });
    let nova;
    try {
      nova = await env.DB.prepare(
        "INSERT INTO fotos (relatorio_id, r2_chave, mime, etapa, legenda, bytes, enviado_por, criado_em) VALUES (?, ?, ?, ?, ?, ?, ?, ?) RETURNING id"
      ).bind(id, chave, mime, etapa, legenda, bytes.length, tecnico.id, agoraIso()).first();
      await tocar(env, id, tecnico.id).run();
    } catch (erro) {
      await env.FOTOS.delete(chave);
      throw erro;
    }
    return json(await fotoParaResposta(env, nova.id), 201);
  });

  add("GET", "/api/fotos/:id", ["escritorio", "tablet"], async ({ env, params }) => {
    const foto = await fotoOu404(env, idDaRota(params.id));
    const objeto = await env.FOTOS.get(foto.r2_chave);
    if (!objeto) throw new ErroHttp(404, "Foto não encontrada.");
    return new Response(objeto.body, {
      headers: {
        "Content-Type": foto.mime,
        "Content-Disposition": "inline",
        "Cache-Control": "private, max-age=86400",
      },
    });
  });

  add("PATCH", "/api/fotos/:id", ["tablet"], async (ctx) => {
    const { env } = ctx;
    const tecnico = await tecnicoAtual(ctx);
    const foto = await fotoOu404(env, idDaRota(ctx.params.id));
    await relatorioEditavel(env, foto.relatorio_id);
    const dados = await lerJson(ctx.request);
    const valores = {};
    if (presente(dados, "etapa")) valores.etapa = opcao(dados, "etapa", ETAPAS, { obrigatorio: true });
    if (presente(dados, "legenda")) valores.legenda = texto(dados, "legenda", { max: 200 });
    await env.DB.batch([stmtAtualizar(env, "fotos", foto.id, exigirAlgo(valores)), tocar(env, foto.relatorio_id, tecnico.id)]);
    return json(await fotoParaResposta(env, foto.id));
  });

  add("DELETE", "/api/fotos/:id", ["tablet"], async (ctx) => {
    const { env } = ctx;
    const tecnico = await tecnicoAtual(ctx);
    const foto = await fotoOu404(env, idDaRota(ctx.params.id));
    await relatorioEditavel(env, foto.relatorio_id);
    await env.DB.batch([env.DB.prepare("DELETE FROM fotos WHERE id = ?").bind(foto.id), tocar(env, foto.relatorio_id, tecnico.id)]);
    await env.FOTOS.delete(foto.r2_chave);
    return json({ ok: true });
  });
}
```

- [ ] **Step 4: Registrar as rotas**

Arquivo `servidor/rotas/index.js`:

```js
/**
 * rotas/index.js | Todos os registradores de rota, na ordem de registro.
 */
import { registrar as sessao } from "./sessao.js";
import { registrar as tablets } from "./tablets.js";
import { registrar as usuarios } from "./usuarios.js";
import { registrar as tecnicos } from "./tecnicos.js";
import { registrar as clientes } from "./clientes.js";
import { registrar as equipamentos } from "./equipamentos.js";
import { registrar as tipos } from "./tipos.js";
import { registrar as relatorios } from "./relatorios.js";
import { registrar as preenchimento } from "./preenchimento.js";
import { registrar as fotos } from "./fotos.js";

export const registradores = [sessao, tablets, usuarios, tecnicos, clientes, equipamentos, tipos, relatorios, preenchimento, fotos];
```

- [ ] **Step 5: Rodar e confirmar que passa**

Run: `npx vitest run test/fotos.test.js`
Expected: PASS.

- [ ] **Step 6: Rodar todos os testes e fazer commit**

Run: `npm test`
Expected: PASS.

```bash
git add servidor/rotas/fotos.js servidor/rotas/index.js test/fotos.test.js
git commit -m "Adiciona fotos dos relatórios no R2 privado"
```

---

### Task 12: Ciclo do relatório (enviar, status, reabrir) e matriz de permissões

**Files:**
- Create: `servidor/rotas/ciclo.js`
- Modify: `servidor/rotas/index.js` (reescrever)
- Test: `test/ciclo.test.js`
- Test: `test/permissoes.test.js`

**Interfaces:**
- Consumes: `tecnicoAtual`, `relatorioOu404`, `relatorioEditavel`, `evento` (Task 9).
- Produces:
  - `POST /api/relatorios/:id/enviar` (tablet) → `{ ok: true, status: "enviado" }`; ou 422 `{ erro, faltando: [{ tipo: "item", id, secao, rotulo } | { tipo: "campo", campo, rotulo }] }`.
  - `POST /api/relatorios/:id/status` (escritório) `{ status: "recebido" | "orcado" }` → `{ ok: true, status }`; transição fora de `enviado → recebido → orcado` é 409 `codigo: "transicao_invalida"`.
  - `POST /api/relatorios/:id/reabrir` (escritório) → `{ ok: true, status: "em_andamento" }`; a partir de `em_andamento` é 409 `codigo: "transicao_invalida"`.

- [ ] **Step 1: Escrever os testes do ciclo (vão falhar)**

Arquivo `test/ciclo.test.js`:

```js
import { describe, it, expect, beforeEach } from "vitest";
import { chamar } from "./ajuda.js";
import { cenario, novoRelatorio } from "./cenario.js";

let c;
let rel;
beforeEach(async () => {
  c = await cenario();
  rel = await novoRelatorio(c);
});

const tablet = (metodo, caminho, corpo) => chamar(metodo, caminho, { corpo, cookie: c.tablet, tecnico: c.tecnico });
const escritorio = (metodo, caminho, corpo) => chamar(metodo, caminho, { corpo, cookie: c.escritorio.cookie });
const enviar = () => tablet("POST", `/api/relatorios/${rel.id}/enviar`);

async function preencherTudo() {
  await tablet("PATCH", `/api/relatorios/${rel.id}/itens/${rel.itens[0].id}`, { valor_estado: "ok" });
  // Medida sem número, mas com observação, conta como respondida.
  await tablet("PATCH", `/api/relatorios/${rel.id}/itens/${rel.itens[1].id}`, { observacao: "Sem acesso para medir" });
  await tablet("PATCH", `/api/relatorios/${rel.id}/itens/${rel.itens[2].id}`, { valor_texto: "Revisão completa" });
}

describe("enviar", () => {
  it("aponta o que falta preencher", async () => {
    await tablet("PATCH", `/api/relatorios/${rel.id}/itens/${rel.itens[0].id}`, { valor_estado: "ok" });
    const r = await enviar();
    expect(r.status).toBe(422);
    expect(r.dados).toEqual({
      erro: "Ainda falta preencher alguns itens.",
      faltando: [
        { tipo: "item", id: rel.itens[1].id, secao: "Engrenagens", rotulo: "Folga coroa/sem-fim" },
        { tipo: "item", id: rel.itens[2].id, secao: "Geral", rotulo: "Parecer técnico" },
      ],
    });
  });

  it("envia quando tudo está respondido e trava a edição no tablet", async () => {
    await preencherTudo();
    expect((await enviar()).dados).toEqual({ ok: true, status: "enviado" });
    const d = (await escritorio("GET", `/api/relatorios/${rel.id}`)).dados;
    expect(d).toMatchObject({ status: "enviado", enviado_por_nome: "João Técnico" });
    expect(d.enviado_em).not.toBeNull();
    expect(d.eventos.map((e) => e.acao)).toEqual(["criado", "enviado"]);
    const edicao = await tablet("PATCH", `/api/relatorios/${rel.id}`, { observacoes: "x" });
    expect(edicao.status).toBe(409);
    expect((await enviar()).status).toBe(409);
  });

  it("o escritório abrir o relatório enviado marca como visto", async () => {
    await preencherTudo();
    await enviar();
    expect((await escritorio("GET", "/api/relatorios/contagem")).dados).toEqual({ nao_vistos: 1 });
    await tablet("GET", `/api/relatorios/${rel.id}`);
    expect((await escritorio("GET", "/api/relatorios/contagem")).dados).toEqual({ nao_vistos: 1 });
    const aberto = await escritorio("GET", `/api/relatorios/${rel.id}`);
    expect(aberto.dados.visto_escritorio_em).not.toBeNull();
    expect((await escritorio("GET", "/api/relatorios/contagem")).dados).toEqual({ nao_vistos: 0 });
  });
});

describe("status e reabrir", () => {
  beforeEach(async () => {
    await preencherTudo();
    await enviar();
  });

  it("segue enviado → recebido → orcado, só para frente", async () => {
    const pulo = await escritorio("POST", `/api/relatorios/${rel.id}/status`, { status: "orcado" });
    expect(pulo.status).toBe(409);
    expect(pulo.dados).toEqual({ erro: "Mudança de status não permitida.", codigo: "transicao_invalida", status_atual: "enviado" });
    expect((await escritorio("POST", `/api/relatorios/${rel.id}/status`, { status: "recebido" })).dados).toEqual({ ok: true, status: "recebido" });
    expect((await escritorio("POST", `/api/relatorios/${rel.id}/status`, { status: "orcado" })).dados).toEqual({ ok: true, status: "orcado" });
    expect((await escritorio("POST", `/api/relatorios/${rel.id}/status`, { status: "recebido" })).status).toBe(409);
    expect((await escritorio("POST", `/api/relatorios/${rel.id}/status`, { status: "em_andamento" })).status).toBe(400);
    const eventos = (await escritorio("GET", `/api/relatorios/${rel.id}`)).dados.eventos;
    expect(eventos.slice(-2)).toMatchObject([
      { acao: "status", detalhe: "recebido", ator_tipo: "escritorio", ator_nome: "Ana Escritório" },
      { acao: "status", detalhe: "orcado" },
    ]);
  });

  it("reabrir volta para em andamento, libera o tablet e permite reenviar", async () => {
    await escritorio("POST", `/api/relatorios/${rel.id}/status`, { status: "recebido" });
    expect((await escritorio("POST", `/api/relatorios/${rel.id}/reabrir`)).dados).toEqual({ ok: true, status: "em_andamento" });
    const d = (await tablet("GET", `/api/relatorios/${rel.id}`)).dados;
    expect(d).toMatchObject({ status: "em_andamento", enviado_em: null, enviado_por: null, visto_escritorio_em: null });
    expect(d.eventos.at(-1)).toMatchObject({ acao: "reaberto", ator_nome: "Ana Escritório" });
    expect((await tablet("PATCH", `/api/relatorios/${rel.id}`, { observacoes: "Faltou foto" })).status).toBe(200);
    expect((await escritorio("POST", `/api/relatorios/${rel.id}/reabrir`)).dados.codigo).toBe("transicao_invalida");
    expect((await enviar()).status).toBe(200);
    expect((await escritorio("GET", "/api/relatorios/contagem")).dados).toEqual({ nao_vistos: 1 });
  });

  it("relatório inexistente é 404", async () => {
    expect((await escritorio("POST", "/api/relatorios/999/status", { status: "recebido" })).status).toBe(404);
    expect((await escritorio("POST", "/api/relatorios/999/reabrir")).status).toBe(404);
  });
});
```

- [ ] **Step 2: Escrever a matriz de permissões (vai falhar)**

Arquivo `test/permissoes.test.js`:

```js
/**
 * Matriz de permissões da spec (tabela 4.4): sem sessão → 401; papel
 * errado → 403; papel certo → passa pela autorização (pode dar 400/404
 * porque os ids não existem, mas nunca 401/403).
 */
import { describe, it, expect, beforeEach } from "vitest";
import { chamar, entrarEscritorio, ativarTablet, criarTecnico } from "./ajuda.js";

const E = ["escritorio"];
const T = ["tablet"];
const AMBOS = ["escritorio", "tablet"];

const ROTAS = [
  ["POST", "/api/escritorio/logout", E],
  ["GET", "/api/sessao", AMBOS],
  ["POST", "/api/tablets/codigo", E],
  ["GET", "/api/tablets", E],
  // 999: revogar o id 1 derrubaria o próprio tablet do teste.
  ["POST", "/api/tablets/999/revogar", E],
  ["GET", "/api/usuarios", E],
  ["POST", "/api/usuarios", E],
  ["PATCH", "/api/usuarios/1", E],
  ["GET", "/api/tecnicos", AMBOS],
  ["POST", "/api/tecnicos", E],
  ["PATCH", "/api/tecnicos/1", E],
  ["GET", "/api/clientes", AMBOS],
  ["POST", "/api/clientes", AMBOS],
  ["PATCH", "/api/clientes/1", AMBOS],
  ["GET", "/api/equipamentos/1", AMBOS],
  ["POST", "/api/equipamentos", AMBOS],
  ["GET", "/api/equipamentos/1/historico", AMBOS],
  ["GET", "/api/tipos", AMBOS],
  ["GET", "/api/tipos/1", E],
  ["POST", "/api/tipos", E],
  ["PATCH", "/api/tipos/1", E],
  ["POST", "/api/tipos/1/itens", E],
  ["PATCH", "/api/itens/1", E],
  ["PUT", "/api/tipos/1/ordem", E],
  ["GET", "/api/relatorios", AMBOS],
  ["GET", "/api/relatorios/contagem", E],
  ["POST", "/api/relatorios", T],
  ["GET", "/api/relatorios/1", AMBOS],
  ["PATCH", "/api/relatorios/1", T],
  ["PATCH", "/api/relatorios/1/itens/1", T],
  ["POST", "/api/relatorios/1/pecas", T],
  ["PATCH", "/api/relatorios/1/pecas/1", T],
  ["DELETE", "/api/relatorios/1/pecas/1", T],
  ["POST", "/api/relatorios/1/horas", T],
  ["DELETE", "/api/relatorios/1/horas/1", T],
  ["POST", "/api/relatorios/1/fotos", T],
  ["GET", "/api/fotos/1", AMBOS],
  ["PATCH", "/api/fotos/1", T],
  ["DELETE", "/api/fotos/1", T],
  ["POST", "/api/relatorios/1/enviar", T],
  ["POST", "/api/relatorios/1/status", E],
  ["POST", "/api/relatorios/1/reabrir", E],
];

let cookies;
let tecnico;
beforeEach(async () => {
  const escritorio = (await entrarEscritorio()).cookie;
  cookies = { escritorio, tablet: await ativarTablet(escritorio) };
  tecnico = await criarTecnico();
});

describe("matriz de permissões", () => {
  for (const [metodo, caminho, permitidos] of ROTAS) {
    it(`${metodo} ${caminho} → ${permitidos.join(" e ")}`, async () => {
      const corpo = metodo === "GET" || metodo === "DELETE" ? undefined : {};
      expect((await chamar(metodo, caminho, { corpo })).status).toBe(401);
      for (const papel of ["escritorio", "tablet"]) {
        const { status } = await chamar(metodo, caminho, { corpo, cookie: cookies[papel], tecnico });
        if (permitidos.includes(papel)) expect([401, 403]).not.toContain(status);
        else expect(status).toBe(403);
      }
    });
  }
});
```

- [ ] **Step 3: Rodar e confirmar a falha**

Run: `npx vitest run test/ciclo.test.js test/permissoes.test.js`
Expected: FAIL. As rotas de ciclo não existem (404), e na matriz as linhas de `enviar`, `status` e `reabrir` falham.

- [ ] **Step 4: Criar `servidor/rotas/ciclo.js`**

Arquivo `servidor/rotas/ciclo.js`:

```js
/**
 * rotas/ciclo.js | Ciclo do relatório:
 *   em_andamento ──[tablet: enviar]──► enviado ──► recebido ──► orcado
 *   o escritório pode reabrir (volta a em_andamento) a partir de qualquer
 *   status enviado.
 */
import { json, lerJson, ErroHttp, agoraIso } from "../http.js";
import { opcao, idDaRota } from "../validar.js";
import { tecnicoAtual } from "../tecnico.js";
import { relatorioOu404, relatorioEditavel, evento } from "../relatorio-base.js";

const PROXIMO = { enviado: "recebido", recebido: "orcado" };

// Item respondido: estado com valor; medida com número OU observação;
// texto não vazio.
const ITENS_FALTANDO = `SELECT id, secao, rotulo FROM relatorio_itens
  WHERE relatorio_id = ? AND NOT (
    (formato = 'estado' AND valor_estado IS NOT NULL) OR
    (formato = 'medida' AND (valor_numero IS NOT NULL OR (observacao IS NOT NULL AND observacao <> ''))) OR
    (formato = 'texto'  AND valor_texto IS NOT NULL AND valor_texto <> '')
  )
  ORDER BY ordem, id`;

const naoEditavel = () => new ErroHttp(409, "Este relatório não está mais em andamento.", { codigo: "nao_editavel" });

export function registrar(add) {
  add("POST", "/api/relatorios/:id/enviar", ["tablet"], async (ctx) => {
    const { env } = ctx;
    const tecnico = await tecnicoAtual(ctx);
    const id = idDaRota(ctx.params.id);
    const r = await relatorioEditavel(env, id);

    const faltando = [];
    if (!r.numero_os) faltando.push({ tipo: "campo", campo: "numero_os", rotulo: "Nº da OS" });
    const { results } = await env.DB.prepare(ITENS_FALTANDO).bind(id).all();
    faltando.push(...results.map((i) => ({ tipo: "item", id: i.id, secao: i.secao, rotulo: i.rotulo })));
    if (faltando.length) throw new ErroHttp(422, "Ainda falta preencher alguns itens.", { faltando });

    const agora = agoraIso();
    const atualizado = await env.DB.prepare(
      `UPDATE relatorios SET status = 'enviado', enviado_por = ?, enviado_em = ?, visto_escritorio_em = NULL,
         atualizado_por = ?, atualizado_em = ?
       WHERE id = ? AND status = 'em_andamento'`
    ).bind(tecnico.id, agora, tecnico.id, agora, id).run();
    if (atualizado.meta.changes !== 1) throw naoEditavel();
    await evento(env, id, "tecnico", tecnico.id, "enviado").run();
    return json({ ok: true, status: "enviado" });
  });

  add("POST", "/api/relatorios/:id/status", ["escritorio"], async ({ request, env, params, sessao }) => {
    const id = idDaRota(params.id);
    const novo = opcao(await lerJson(request), "status", ["recebido", "orcado"], { obrigatorio: true });
    const r = await relatorioOu404(env, id);
    if (PROXIMO[r.status] !== novo) {
      throw new ErroHttp(409, "Mudança de status não permitida.", { codigo: "transicao_invalida", status_atual: r.status });
    }
    const atualizado = await env.DB.prepare("UPDATE relatorios SET status = ? WHERE id = ? AND status = ?").bind(novo, id, r.status).run();
    if (atualizado.meta.changes !== 1) {
      throw new ErroHttp(409, "O relatório mudou enquanto você mexia. Recarregue.", { codigo: "transicao_invalida" });
    }
    await evento(env, id, "escritorio", sessao.refId, "status", novo).run();
    return json({ ok: true, status: novo });
  });

  add("POST", "/api/relatorios/:id/reabrir", ["escritorio"], async ({ env, params, sessao }) => {
    const id = idDaRota(params.id);
    const r = await relatorioOu404(env, id);
    if (r.status === "em_andamento") {
      throw new ErroHttp(409, "O relatório já está em andamento.", { codigo: "transicao_invalida", status_atual: r.status });
    }
    const atualizado = await env.DB.prepare(
      `UPDATE relatorios SET status = 'em_andamento', enviado_por = NULL, enviado_em = NULL, visto_escritorio_em = NULL
       WHERE id = ? AND status = ?`
    ).bind(id, r.status).run();
    if (atualizado.meta.changes !== 1) {
      throw new ErroHttp(409, "O relatório mudou enquanto você mexia. Recarregue.", { codigo: "transicao_invalida" });
    }
    await evento(env, id, "escritorio", sessao.refId, "reaberto").run();
    return json({ ok: true, status: "em_andamento" });
  });
}
```

- [ ] **Step 5: Registrar as rotas**

Arquivo `servidor/rotas/index.js`:

```js
/**
 * rotas/index.js | Todos os registradores de rota, na ordem de registro.
 */
import { registrar as sessao } from "./sessao.js";
import { registrar as tablets } from "./tablets.js";
import { registrar as usuarios } from "./usuarios.js";
import { registrar as tecnicos } from "./tecnicos.js";
import { registrar as clientes } from "./clientes.js";
import { registrar as equipamentos } from "./equipamentos.js";
import { registrar as tipos } from "./tipos.js";
import { registrar as relatorios } from "./relatorios.js";
import { registrar as preenchimento } from "./preenchimento.js";
import { registrar as fotos } from "./fotos.js";
import { registrar as ciclo } from "./ciclo.js";

export const registradores = [
  sessao, tablets, usuarios, tecnicos, clientes, equipamentos, tipos, relatorios, preenchimento, fotos, ciclo,
];
```

- [ ] **Step 6: Rodar e confirmar que passa**

Run: `npx vitest run test/ciclo.test.js test/permissoes.test.js`
Expected: PASS.

- [ ] **Step 7: Rodar todos os testes e fazer commit**

Run: `npm test`
Expected: PASS em todos os arquivos.

```bash
git add servidor/rotas/ciclo.js servidor/rotas/index.js test/ciclo.test.js test/permissoes.test.js
git commit -m "Adiciona ciclo do relatório e matriz de permissões"
```

---

### Task 13: Verificação de ponta a ponta no `wrangler pages dev` e documentação

**Files:**
- Modify: `README.md` (nova seção no fim)

**Interfaces:**
- Consumes: todas as rotas anteriores, servidas pela Pages Function de verdade.

- [ ] **Step 1: Preparar o banco local e o primeiro usuário**

```bash
npm run sistema:migrar-local
node scripts/criar-usuario.mjs "Teste Local" teste@local.dev "senha-local-123" > usuario-local.sql
npx wrangler d1 execute atraseven-sistema --local --file usuario-local.sql
rm usuario-local.sql
```

Expected: a migração `0001_inicial.sql` é aplicada e o `execute` informa 1 comando executado. `git status` não mostra nenhum `.sql` novo.

- [ ] **Step 2: Subir o servidor local em segundo plano**

Run: `npm run sistema:dev`
Expected: `Ready on http://127.0.0.1:8788`, com as bindings `env.DB (atraseven-sistema)` e `env.FOTOS (atraseven-sistema)` listadas no modo `local`. Deixe rodando.

- [ ] **Step 3: Exercitar a API pela Function real**

Em outro terminal (Git Bash), de dentro da pasta do repositório:

```bash
B=http://localhost:8788
O="Origin: $B"
curl -s -c /tmp/esc.txt -H "$O" -H "Content-Type: application/json" -d '{"email":"teste@local.dev","senha":"senha-local-123"}' $B/api/escritorio/login; echo
curl -s -b /tmp/esc.txt -H "$O" -H "Content-Type: application/json" -d '{"nome":"Carlos"}' $B/api/tecnicos; echo
COD=$(curl -s -b /tmp/esc.txt -H "$O" -H "Content-Type: application/json" -d '{"nome":"Tablet Teste"}' $B/api/tablets/codigo | sed -E 's/.*"codigo":"([0-9]{6})".*/\1/')
curl -s -c /tmp/tab.txt -H "$O" -H "Content-Type: application/json" -d "{\"codigo\":\"$COD\"}" $B/api/tablets/ativar; echo
curl -s -b /tmp/tab.txt $B/api/sessao; echo
curl -s -i -H "Origin: https://malicioso.example" -H "Content-Type: application/json" -d '{}' $B/api/escritorio/login | head -1
curl -s -i $B/api/sessao | grep -iE "^(HTTP|cache-control|x-robots-tag)"
```

Expected, nesta ordem:
1. `{"papel":"escritorio","nome":"Teste Local"}`
2. `{"id":1,"nome":"Carlos","ativo":true}`
3. `{"papel":"tablet","nome":"Tablet Teste"}`
4. `{"papel":"tablet","nome":"Tablet Teste"}`
5. `HTTP/1.1 403 Forbidden`
6. `HTTP/1.1 401 Unauthorized`, `Cache-Control: no-store`, `X-Robots-Tag: noindex, nofollow`

- [ ] **Step 4: Conferir que o site continua igual**

Run: `curl -s -o /dev/null -w "%{http_code}\n" http://localhost:8788/`
Expected: `200` (o `index.html` do site, servido de `public/`).

Pare o `npm run sistema:dev` (Ctrl+C).

- [ ] **Step 5: Documentar no README**

Acrescente ao final do `README.md`:

````markdown
## Sistema de relatórios de manutenção (`/sistema` e `/api`)

Sistema interno para a equipe do galpão (tablets) montar relatórios de
manutenção que o escritório recebe e acompanha. Desenho completo em
`docs/superpowers/specs/2026-11-27-sistema-relatorios-manutencao-design.md`.

| Pasta | O quê |
|---|---|
| `servidor/` | API (módulos ES, sem dependências npm de runtime) |
| `functions/api/[[rota]].js` | Pages Function que repassa `/api/*` para `servidor/app.js` |
| `migrations/` | Esquema do banco D1 |
| `scripts/criar-usuario.mjs` | Gera o SQL do primeiro usuário do escritório |
| `test/` | Testes da API (Vitest no runtime da Cloudflare) |

```bash
npm test                      # testes da API
npm run sistema:migrar-local  # aplica as migrações no D1 local
npm run sistema:dev           # site + API em http://localhost:8788
```

> **O `database_id` do D1 no `wrangler.toml` é provisório (zeros).** Antes de
> fazer merge na `main`, crie o banco real (`npx wrangler d1 create
> atraseven-sistema`) e o bucket privado (`npx wrangler r2 bucket create
> atraseven-sistema`) e troque o ID. Um deploy com o ID provisório falha e
> derruba a publicação do site junto.

Decisões que não devem ser desfeitas:

| Onde | Regra | Por quê |
|---|---|---|
| `servidor/app.js` | Escrita só com `Origin` igual à do próprio site | Proteção contra CSRF, somada ao `SameSite=Strict` |
| `servidor/app.js` | Cabeçalhos de segurança postos no código | O `_headers` do Pages não se aplica a respostas de Functions |
| `servidor/rotas/fotos.js` | Tipo conferido pelos bytes, sem SVG | SVG executa script; o tipo declarado pelo navegador não é confiável |
| `servidor/rotas/fotos.js` | Bucket `atraseven-sistema` privado, download só pela API | Fotos de equipamentos de clientes não podem ficar públicas |
| `servidor/cripto.js` | PBKDF2 com 100 000 iterações | É o máximo que o Workers aceita |
| `servidor/rotas/sessao.js` | PBKDF2 roda mesmo com e-mail inexistente | Tempo de resposta igual não revela quais e-mails existem |
| `servidor/rotas/relatorios.js` | Checklist copiado na criação do relatório | Editar o modelo não pode mudar relatórios antigos |
````

- [ ] **Step 6: Rodar todos os testes uma última vez**

Run: `npm test`
Expected: PASS em todos os arquivos de `test/`.

- [ ] **Step 7: Commit**

```bash
git add README.md
git commit -m "Documenta a API do sistema de relatórios no README"
```

---

## Próximo passo

Com o Plano 1 executado e revisado, escrever o **Plano 2 (app do tablet)** a partir das rotas reais em `servidor/rotas/` e do contrato de erro descrito no topo deste plano.
