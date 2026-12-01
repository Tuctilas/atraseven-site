# Caixa e dashboard da empresa — plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Dar ao admin, dentro do `/sistema`, um controle de caixa completo (entradas, saídas, a vencer, abrir e fechar o dia) e um dashboard financeiro da empresa, invisível e proibido (403) para a equipe e para os tablets.

**Architecture:** Tabelas novas no D1 (migração 0007), contas puras em `servidor/caixa-regras.js`, consultas comuns em `servidor/caixa-db.js` e quatro arquivos de rota (`caixa-categorias`, `caixa-dias`, `caixa-lancamentos`, `caixa-dashboard`), todos com o papel `["admin"]`. No escritório, regras de tela puras em `sistema/js/escritorio/caixa-regras.js`, a tela Caixa (`caixa.js`, `caixa-form.js`, `caixa-abas.js`) e a tela Dashboard (`dashboard.js` + `graficos.js` em SVG). O menu mostra os dois itens só para o admin, porque essas telas ficam fora de `MODULO_DA_TELA`.

**Tech Stack:** Cloudflare Pages Functions + D1, Vitest com `@cloudflare/vitest-plugin` (workerd), Preact + htm (sem build), Playwright (Edge).

**Spec:** `docs/superpowers/specs/2026-11-29-caixa-dashboard-design.md`

## Global Constraints

- Acesso: todas as rotas `/api/caixa/*` com `["admin"]`. Não é módulo `mod:`: nada muda em `servidor/modulos.js` nem na tela Usuários.
- Dinheiro sempre em **centavos inteiros** (`INTEGER`), de 1 a `1_000_000_000` (R$ 10 milhões) por lançamento. Nunca `REAL`.
- "Hoje" é a data de Brasília, UTC−3 fixo (mesma regra de `sistema/js/formato.js`).
- Texto de reais: `"R$ 1.234,56"` com espaço comum, feito à mão (sem `Intl`), igual no servidor e na tela; negativo: `"-R$ 15,00"`.
- O caixa só **lê** `clientes`. Nenhuma rota fora de `/api/caixa/*` lê tabelas `caixa_*`.
- CSP do `/sistema`: `style-src 'self'` sem `'unsafe-inline'`. **Nada de atributo `style=`**; cores dos gráficos por classe CSS e variáveis de `sistema.css` (o modo escuro já vem delas).
- Erros no padrão do projeto: `ErroHttp(400, "Dados inválidos.", { campos })` via `erroCampo`; 409 com `{ codigo }`; textos em português.
- Toda escrita do caixa grava uma linha em `caixa_eventos` (quem e o quê).
- Tabelas da tela: cada `<td>` com `data-rotulo="<texto do th>"` (a coluna de ações, de `th` vazio, sem rótulo), para virarem cartões no celular (plano `2026-11-29-escritorio-celular.md`).
- **Convívio com o plano do celular:** ele também mexe em `sistema/js/escritorio/app.js` (menu) e no fim de `sistema/css/escritorio.css`. Se ele já tiver entrado, adicione os itens do menu e o bloco de CSS do caixa sem desfazer nada dele (o bloco do caixa vai **antes** de qualquer `@media` do fim do arquivo).
- Commits: este computador não tem `user.name`/`user.email` no git. Faça cada commit repetindo o autor do último commit, sem mudar a configuração:
  `git -c user.name="$(git log -1 --format=%an)" -c user.email="$(git log -1 --format=%ae)" commit -m "..."`
  Mensagem em português, no estilo do histórico ("Cria…", "Deixa…"), terminando com a linha `Co-Authored-By:` que o **seu próprio ambiente** indicar (ela nomeia o modelo que fez o trabalho; nos blocos de commit abaixo ela aparece como um espaço a preencher).
- Testes: `npx vitest run <arquivo>` para um arquivo; `npm test` para todos; `npm run e2e` para o E2E (Edge instalado, porta 8799).
- O repositório é **público**: nada de dado real ou segredo em teste, semente ou doc.

## Arquivos

| Arquivo | Responsabilidade |
|---|---|
| `migrations/0007_caixa.sql` (novo) | Tabelas `caixa_categorias`, `caixa_dias`, `caixa_lancamentos`, `caixa_eventos` e as categorias iniciais |
| `servidor/caixa-regras.js` (novo) | Contas sem banco: hoje em Brasília, datas, meses, situação visível, reais, leitura de centavos |
| `servidor/caixa-db.js` (novo) | Saldo, dia aberto, "exige o dia de hoje aberto" e o INSERT de evento |
| `servidor/rotas/caixa-categorias.js` (novo) | `GET/POST /api/caixa/categorias`, `PATCH /api/caixa/categorias/:id` |
| `servidor/rotas/caixa-dias.js` (novo) | `GET /api/caixa/dia`, abrir, fechar, `GET /api/caixa/dias`, reabrir |
| `servidor/rotas/caixa-lancamentos.js` (novo) | Lista, cria, edita, exclui, baixa, estorno |
| `servidor/rotas/caixa-dashboard.js` (novo) | `GET /api/caixa/dashboard` |
| `servidor/rotas/index.js` | Registra as quatro rotas novas |
| `sistema/js/escritorio/caixa-regras.js` (novo) | Regras de tela sem DOM: reais, "1.234,56" ↔ centavos, faixa do dia, ações, escala dos gráficos |
| `sistema/js/escritorio/rotas.js` | `#/caixa` e `#/dashboard` |
| `sistema/js/escritorio/caixa.js` (novo) | Tela Caixa: faixa do dia, abas, lista de lançamentos |
| `sistema/js/escritorio/caixa-form.js` (novo) | Formulário de lançamento e busca de cliente |
| `sistema/js/escritorio/caixa-abas.js` (novo) | Abas Dias e Categorias e a paginação por botões |
| `sistema/js/escritorio/graficos.js` (novo) | Gráficos SVG (meses e categorias) |
| `sistema/js/escritorio/dashboard.js` (novo) | Tela Dashboard |
| `sistema/js/escritorio/app.js` | Menu (Dashboard e Caixa depois de Relatórios) e as telas |
| `sistema/css/escritorio.css` | Bloco "Caixa e dashboard" (`cx-*`, `g-*`) |
| `test/caixa-*.test.js`, `test/sistema/caixa.test.js`, `test/permissoes.test.js` | Testes |
| `e2e/caixa.spec.mjs` (novo) | Fluxo do admin e bloqueio da equipe |
| `docs/sistema-api.md`, `README.md`, `.claude/launch.json`, `public/` | Documentação, servidor local para conferir e o site montado |

---

### Task 1: Regras e migração do caixa (servidor)

**Files:**
- Create: `migrations/0007_caixa.sql`
- Create: `servidor/caixa-regras.js`
- Test: `test/caixa-regras.test.js`

**Interfaces:**
- Consumes: `numero(dados, campo, { obrigatorio, inteiro, min, max })` de `servidor/validar.js`.
- Produces (`servidor/caixa-regras.js`):
  - `MAX_CENTAVOS = 1_000_000_000`, `TIPOS = ["entrada", "saida"]`, `FORMAS = ["dinheiro", "pix", "cartao", "boleto", "transferencia", "outro"]`
  - `hojeBrasilia(agora?: Date): string` → `"AAAA-MM-DD"`
  - `somarDias(iso: string, dias: number): string`
  - `periodoDoMes(mes: "AAAA-MM"): { de: string, ate: string }`
  - `mesesAte(iso: string, n = 12): string[]` → `["AAAA-MM", …]`, do mais antigo ao mês de `iso`
  - `situacaoVisivel(l: { situacao, vencimento }, hoje: string): "pago" | "a_vencer" | "vencido"`
  - `reais(centavos: number): string`
  - `dataBr(iso: string): string` → `"29/11/2026"`
  - `lerCentavos(dados, campo, { obrigatorio }?): number | null` (lança 400)
  - `lerContado(dados): number` (campo `contado`, aceita 0; lança 400)

- [ ] **Step 1: Escrever o teste que falha**

`test/caixa-regras.test.js`:

```js
/**
 * caixa-regras.test.js | Contas do caixa sem banco (dia de Brasília, meses,
 * situação, reais, centavos) e a migração 0007.
 */
import { env } from "cloudflare:test";
import { describe, it, expect } from "vitest";
import { criarUsuario } from "./ajuda.js";
import {
  hojeBrasilia, somarDias, periodoDoMes, mesesAte, situacaoVisivel, reais, dataBr, lerCentavos, lerContado, MAX_CENTAVOS,
} from "../servidor/caixa-regras.js";

describe("caixa: regras sem banco", () => {
  it("hoje é a data de Brasília (UTC−3), não a de UTC", () => {
    expect(hojeBrasilia(new Date("2026-11-30T02:59:00Z"))).toBe("2026-11-29");
    expect(hojeBrasilia(new Date("2026-11-30T03:00:00Z"))).toBe("2026-11-30");
  });

  it("soma dias atravessando mês, ano e fevereiro", () => {
    expect(somarDias("2026-11-29", 7)).toBe("2026-12-06");
    expect(somarDias("2026-12-31", 1)).toBe("2027-01-01");
    expect(somarDias("2026-03-01", -1)).toBe("2026-02-28");
  });

  it("período do mês (com ano bissexto) e os 12 meses até um dia", () => {
    expect(periodoDoMes("2026-02")).toEqual({ de: "2026-02-01", ate: "2026-02-28" });
    expect(periodoDoMes("2028-02")).toEqual({ de: "2028-02-01", ate: "2028-02-29" });
    expect(periodoDoMes("2026-12")).toEqual({ de: "2026-12-01", ate: "2026-12-31" });
    const meses = mesesAte("2026-11-15", 12);
    expect(meses).toHaveLength(12);
    expect(meses[0]).toBe("2025-12");
    expect(meses[11]).toBe("2026-11");
    expect(mesesAte("2026-01-31", 3)).toEqual(["2025-11", "2025-12", "2026-01"]);
  });

  it("situação: pago, a vencer (hoje ou depois) ou vencido (antes de hoje)", () => {
    expect(situacaoVisivel({ situacao: "pago", vencimento: "2020-01-01" }, "2026-11-29")).toBe("pago");
    expect(situacaoVisivel({ situacao: "a_vencer", vencimento: "2026-11-28" }, "2026-11-29")).toBe("vencido");
    expect(situacaoVisivel({ situacao: "a_vencer", vencimento: "2026-11-29" }, "2026-11-29")).toBe("a_vencer");
  });

  it("reais com ponto de milhar, vírgula e espaço comum", () => {
    expect(reais(0)).toBe("R$ 0,00");
    expect(reais(5)).toBe("R$ 0,05");
    expect(reais(150000)).toBe("R$ 1.500,00");
    expect(reais(123456789)).toBe("R$ 1.234.567,89");
    expect(reais(-1500)).toBe("-R$ 15,00");
    expect(dataBr("2026-11-27")).toBe("27/11/2026");
  });

  it("valor: centavos inteiros de 1 até 10 milhões de reais", () => {
    expect(lerCentavos({ valor: 150 }, "valor", { obrigatorio: true })).toBe(150);
    expect(lerCentavos({ valor: MAX_CENTAVOS }, "valor", { obrigatorio: true })).toBe(MAX_CENTAVOS);
    expect(lerCentavos({}, "valor")).toBe(null);
    for (const valor of [0, -1, 1.5, "150", MAX_CENTAVOS + 1]) {
      expect(() => lerCentavos({ valor }, "valor", { obrigatorio: true }), String(valor)).toThrow();
    }
    expect(() => lerCentavos({}, "valor", { obrigatorio: true })).toThrow();
  });

  it("contado aceita zero, mas não negativo nem vazio", () => {
    expect(lerContado({ contado: 0 })).toBe(0);
    expect(lerContado({ contado: 2550 })).toBe(2550);
    expect(() => lerContado({ contado: -1 })).toThrow();
    expect(() => lerContado({ contado: "10" })).toThrow();
    expect(() => lerContado({})).toThrow();
  });
});

describe("caixa: migração 0007", () => {
  it("cria as categorias iniciais, todas ativas", async () => {
    const { results } = await env.DB.prepare("SELECT tipo, nome FROM caixa_categorias WHERE ativo = 1 ORDER BY tipo, nome").all();
    expect(results).toEqual([
      { tipo: "entrada", nome: "Ajuste de caixa" },
      { tipo: "entrada", nome: "Outras entradas" },
      { tipo: "entrada", nome: "Serviço/Manutenção" },
      { tipo: "entrada", nome: "Venda de peças" },
      { tipo: "saida", nome: "Ajuste de caixa" },
      { tipo: "saida", nome: "Aluguel" },
      { tipo: "saida", nome: "Contas (luz, água, internet)" },
      { tipo: "saida", nome: "Impostos" },
      { tipo: "saida", nome: "Outras saídas" },
      { tipo: "saida", nome: "Peças e material" },
      { tipo: "saida", nome: "Salários" },
    ]);
  });

  it("o banco recusa valor zero e lançamento pago sem dia de caixa", async () => {
    const { id: usuario } = await criarUsuario();
    const cat = await env.DB.prepare("SELECT id FROM caixa_categorias WHERE tipo = 'entrada' LIMIT 1").first();
    const agora = new Date().toISOString();
    const inserir = (valor, situacao, pagoEm) =>
      env.DB.prepare(
        "INSERT INTO caixa_lancamentos (tipo, descricao, valor, categoria_id, vencimento, situacao, pago_em, criado_por, criado_em, atualizado_em) VALUES ('entrada', 'x', ?, ?, '2026-11-29', ?, ?, ?, ?, ?)"
      ).bind(valor, cat.id, situacao, pagoEm, usuario, agora, agora).run();
    await expect(inserir(0, "a_vencer", null)).rejects.toThrow(/CHECK/);
    await expect(inserir(100, "pago", "2026-11-29")).rejects.toThrow(/CHECK/);
    await expect(inserir(100, "a_vencer", null)).resolves.toBeTruthy();
  });

  it("nome repetido no mesmo tipo é recusado (sem diferenciar maiúsculas)", async () => {
    const agora = new Date().toISOString();
    await expect(
      env.DB.prepare("INSERT INTO caixa_categorias (nome, tipo, ativo, criado_em) VALUES ('ALUGUEL', 'saida', 1, ?)").bind(agora).run()
    ).rejects.toThrow(/UNIQUE/);
  });
});
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `npx vitest run test/caixa-regras.test.js`
Expected: FAIL — `Failed to resolve import "../servidor/caixa-regras.js"`.

- [ ] **Step 3: Escrever a migração**

`migrations/0007_caixa.sql`:

```sql
-- Caixa e dashboard da empresa (só o admin). Valores em centavos inteiros.
-- Spec: docs/superpowers/specs/2026-11-29-caixa-dashboard-design.md
CREATE TABLE caixa_categorias (
  id        INTEGER PRIMARY KEY,
  nome      TEXT NOT NULL,
  tipo      TEXT NOT NULL CHECK (tipo IN ('entrada', 'saida')),
  ativo     INTEGER NOT NULL DEFAULT 1,
  criado_em TEXT NOT NULL,
  UNIQUE (tipo, nome COLLATE NOCASE)
);

-- Um dia de caixa por data (horário de Brasília). Aberto = fechado_em nulo.
CREATE TABLE caixa_dias (
  id                  INTEGER PRIMARY KEY,
  data                TEXT NOT NULL UNIQUE,
  abertura_esperado   INTEGER NOT NULL,
  abertura_contado    INTEGER NOT NULL,
  aberto_por          INTEGER NOT NULL REFERENCES usuarios_escritorio(id),
  aberto_em           TEXT NOT NULL,
  fechamento_esperado INTEGER,
  fechamento_contado  INTEGER,
  fechado_por         INTEGER REFERENCES usuarios_escritorio(id),
  fechado_em          TEXT,
  reaberturas         INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE caixa_lancamentos (
  id            INTEGER PRIMARY KEY,
  tipo          TEXT NOT NULL CHECK (tipo IN ('entrada', 'saida')),
  descricao     TEXT NOT NULL,
  valor         INTEGER NOT NULL CHECK (valor > 0),
  categoria_id  INTEGER NOT NULL REFERENCES caixa_categorias(id),
  cliente_id    INTEGER REFERENCES clientes(id),
  forma         TEXT CHECK (forma IS NULL OR forma IN ('dinheiro', 'pix', 'cartao', 'boleto', 'transferencia', 'outro')),
  vencimento    TEXT NOT NULL,
  situacao      TEXT NOT NULL CHECK (situacao IN ('a_vencer', 'pago')),
  pago_em       TEXT,
  dia_id        INTEGER REFERENCES caixa_dias(id),
  observacao    TEXT,
  criado_por    INTEGER NOT NULL REFERENCES usuarios_escritorio(id),
  criado_em     TEXT NOT NULL,
  atualizado_em TEXT NOT NULL,
  CHECK ((situacao = 'pago') = (pago_em IS NOT NULL AND dia_id IS NOT NULL))
);

CREATE INDEX idx_caixa_lanc_vencimento ON caixa_lancamentos (vencimento);
CREATE INDEX idx_caixa_lanc_pago_em ON caixa_lancamentos (pago_em);
CREATE INDEX idx_caixa_lanc_cliente ON caixa_lancamentos (cliente_id);

CREATE TABLE caixa_eventos (
  id         INTEGER PRIMARY KEY,
  alvo       TEXT NOT NULL CHECK (alvo IN ('lancamento', 'dia')),
  alvo_id    INTEGER NOT NULL,
  acao       TEXT NOT NULL,
  detalhe    TEXT,
  usuario_id INTEGER NOT NULL REFERENCES usuarios_escritorio(id),
  criado_em  TEXT NOT NULL
);

INSERT INTO caixa_categorias (nome, tipo, ativo, criado_em) VALUES
  ('Ajuste de caixa', 'entrada', 1, strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  ('Serviço/Manutenção', 'entrada', 1, strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  ('Venda de peças', 'entrada', 1, strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  ('Outras entradas', 'entrada', 1, strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  ('Ajuste de caixa', 'saida', 1, strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  ('Peças e material', 'saida', 1, strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  ('Salários', 'saida', 1, strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  ('Aluguel', 'saida', 1, strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  ('Impostos', 'saida', 1, strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  ('Contas (luz, água, internet)', 'saida', 1, strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  ('Outras saídas', 'saida', 1, strftime('%Y-%m-%dT%H:%M:%fZ', 'now'));
```

- [ ] **Step 4: Escrever as regras**

`servidor/caixa-regras.js`:

```js
/**
 * caixa-regras.js | Contas do caixa sem banco: o dia de hoje em Brasília,
 * datas e meses, a situação que a tela mostra (vencido é calculado, não
 * gravado), o texto em reais e a leitura de valores em centavos. Dinheiro é
 * sempre centavo inteiro, nunca número quebrado.
 */
import { numero } from "./validar.js";

// Brasília é UTC−3 o ano todo (sem horário de verão desde 2019), igual à tela.
const BRASILIA_MS = -3 * 60 * 60 * 1000;

/** R$ 10 milhões, em centavos: o maior valor de um lançamento ou de uma contagem. */
export const MAX_CENTAVOS = 1_000_000_000;
export const TIPOS = ["entrada", "saida"];
export const FORMAS = ["dinheiro", "pix", "cartao", "boleto", "transferencia", "outro"];

/** "2026-11-29": o dia de hoje em Brasília. */
export const hojeBrasilia = (agora = new Date()) => new Date(agora.getTime() + BRASILIA_MS).toISOString().slice(0, 10);

const meiaNoiteUtc = (iso) => new Date(`${iso}T00:00:00Z`);

/** A data `dias` dias depois (ou antes, se negativo) de `iso`. */
export function somarDias(iso, dias) {
  const d = meiaNoiteUtc(iso);
  d.setUTCDate(d.getUTCDate() + dias);
  return d.toISOString().slice(0, 10);
}

/** "2026-02" → { de: "2026-02-01", ate: "2026-02-28" }. */
export function periodoDoMes(mes) {
  const [ano, m] = mes.split("-").map(Number);
  const ultimo = new Date(Date.UTC(ano, m, 0)).getUTCDate();
  return { de: `${mes}-01`, ate: `${mes}-${String(ultimo).padStart(2, "0")}` };
}

/** Os `n` meses que terminam no mês de `iso`, do mais antigo para o mais novo. */
export function mesesAte(iso, n = 12) {
  const [ano, m] = iso.split("-").map(Number);
  return Array.from({ length: n }, (_, i) => new Date(Date.UTC(ano, m - 1 - (n - 1 - i), 1)).toISOString().slice(0, 7));
}

/** O que a tela mostra: pago; a vencer (vence hoje ou depois); vencido (venceu antes de hoje). */
export const situacaoVisivel = (l, hoje) => (l.situacao === "pago" ? "pago" : l.vencimento < hoje ? "vencido" : "a_vencer");

/** 123456 → "R$ 1.234,56"; -1500 → "-R$ 15,00". O mesmo texto da tela (escritorio/caixa-regras.js). */
export function reais(centavos) {
  const v = Math.abs(centavos);
  const inteiro = String(Math.floor(v / 100)).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return `${centavos < 0 ? "-" : ""}R$ ${inteiro},${String(v % 100).padStart(2, "0")}`;
}

/** "2026-11-27" → "27/11/2026". */
export const dataBr = (iso) => iso.split("-").reverse().join("/");

/** Valor de lançamento: centavos inteiros de 1 até MAX_CENTAVOS (400 fora disso). */
export const lerCentavos = (dados, campo, { obrigatorio = false } = {}) =>
  numero(dados, campo, { obrigatorio, inteiro: true, min: 1, max: MAX_CENTAVOS });

/** Dinheiro contado na abertura ou no fechamento: centavos inteiros, zero vale. */
export const lerContado = (dados) => numero(dados, "contado", { obrigatorio: true, inteiro: true, min: 0, max: MAX_CENTAVOS });
```

- [ ] **Step 5: Rodar e ver passar**

Run: `npx vitest run test/caixa-regras.test.js`
Expected: PASS (10 testes).

- [ ] **Step 6: Rodar a suíte inteira**

Run: `npm test`
Expected: PASS (nenhum teste antigo quebra; `fundacao.test.js` usa `arrayContaining`).

- [ ] **Step 7: Commit**

```bash
git add migrations/0007_caixa.sql servidor/caixa-regras.js test/caixa-regras.test.js
git -c user.name="$(git log -1 --format=%an)" -c user.email="$(git log -1 --format=%ae)" commit -m "Cria as tabelas do caixa e as contas em centavos (dia de Brasília, meses e reais)

Co-Authored-By: <a linha de autoria que o seu ambiente indicar>"
```

---

### Task 2: Categorias do caixa (API)

**Files:**
- Create: `servidor/caixa-db.js`
- Create: `servidor/rotas/caixa-categorias.js`
- Modify: `servidor/rotas/index.js`
- Modify: `test/permissoes.test.js` (linhas novas no fim de `ROTAS`)
- Test: `test/caixa-categorias.test.js`

**Interfaces:**
- Consumes: `TIPOS` de `servidor/caixa-regras.js` (Task 1).
- Produces (`servidor/caixa-db.js`):
  - `stmtSaldo(env): D1PreparedStatement` → linha `{ saldo }` (entradas pagas − saídas pagas)
  - `saldoAtual(env): Promise<number>`
  - `stmtEvento(env, { alvo: "lancamento"|"dia", alvoId, acao, detalhe?, usuarioId }): D1PreparedStatement`
- Produces (API): `GET /api/caixa/categorias` → `[{ id, nome, tipo, ativo: boolean, criado_em }]`; `POST` `{ nome, tipo }` → 201; `PATCH /:id` `{ nome?, ativo? }`; 409 `categoria_repetida`.

- [ ] **Step 1: Escrever o teste que falha**

`test/caixa-categorias.test.js`:

```js
/**
 * caixa-categorias.test.js | Categorias de entrada e saída do caixa (só o
 * admin): as iniciais, criar, renomear, desativar e nome repetido.
 */
import { describe, it, expect, beforeEach } from "vitest";
import { chamar, entrarEscritorio } from "./ajuda.js";

let admin;
beforeEach(async () => {
  admin = (await entrarEscritorio()).cookie;
});

const listar = async () => (await chamar("GET", "/api/caixa/categorias", { cookie: admin })).dados;
const criar = (corpo) => chamar("POST", "/api/caixa/categorias", { corpo, cookie: admin });
const mudar = (id, corpo) => chamar("PATCH", `/api/caixa/categorias/${id}`, { corpo, cookie: admin });

describe("caixa: categorias", () => {
  it("lista as iniciais por tipo e nome, todas ativas", async () => {
    const lista = await listar();
    expect(lista.filter((c) => c.tipo === "entrada").map((c) => c.nome)).toEqual(["Ajuste de caixa", "Outras entradas", "Serviço/Manutenção", "Venda de peças"]);
    expect(lista.filter((c) => c.tipo === "saida")).toHaveLength(7);
    expect(lista.every((c) => c.ativo === true)).toBe(true);
  });

  it("cria, renomeia e desativa; o tipo não muda", async () => {
    const r = await criar({ nome: " Frete ", tipo: "saida" });
    expect(r.status).toBe(201);
    expect(r.dados).toMatchObject({ nome: "Frete", tipo: "saida", ativo: true });
    const renomeada = await mudar(r.dados.id, { nome: "Frete e entrega", tipo: "entrada" });
    expect(renomeada.status).toBe(200);
    expect(renomeada.dados).toMatchObject({ nome: "Frete e entrega", tipo: "saida" });
    const desativada = await mudar(r.dados.id, { ativo: false });
    expect(desativada.dados.ativo).toBe(false);
  });

  it("nome repetido no mesmo tipo é 409 (sem diferenciar maiúsculas); em outro tipo pode", async () => {
    const repetida = await criar({ nome: "aluguel", tipo: "saida" });
    expect(repetida.status).toBe(409);
    expect(repetida.dados.codigo).toBe("categoria_repetida");
    expect((await criar({ nome: "Aluguel", tipo: "entrada" })).status).toBe(201);
    const outra = await criar({ nome: "Frete", tipo: "saida" });
    const renomear = await mudar(outra.dados.id, { nome: "IMPOSTOS" });
    expect(renomear.status).toBe(409);
    expect(renomear.dados.codigo).toBe("categoria_repetida");
  });

  it("validação: tipo, nome e nada para salvar", async () => {
    expect((await criar({ nome: "X", tipo: "outro" })).dados.campos).toEqual({ tipo: "deve ser um de: entrada, saida" });
    expect((await criar({ tipo: "saida" })).dados.campos).toEqual({ nome: "obrigatório" });
    const [primeira] = await listar();
    expect((await mudar(primeira.id, {})).status).toBe(400);
    expect((await mudar(9999, { nome: "X" })).status).toBe(404);
  });
});
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `npx vitest run test/caixa-categorias.test.js`
Expected: FAIL — as chamadas a `/api/caixa/categorias` voltam 404 (rota não existe).

- [ ] **Step 3: Escrever `servidor/caixa-db.js`**

```js
/**
 * caixa-db.js | Consultas que mais de uma rota do caixa usa: o saldo, o dia
 * de caixa aberto e o registro de cada ação em caixa_eventos.
 */
import { agoraIso } from "./http.js";

/** Saldo do caixa: entradas pagas menos saídas pagas, de todas as datas. Linha { saldo }. */
export const stmtSaldo = (env) =>
  env.DB.prepare("SELECT COALESCE(SUM(CASE WHEN tipo = 'entrada' THEN valor ELSE -valor END), 0) AS saldo FROM caixa_lancamentos WHERE situacao = 'pago'");

export async function saldoAtual(env) {
  return (await stmtSaldo(env).first()).saldo;
}

/** Linha de caixa_eventos: quem fez o quê (criado, editado, baixa, estorno, excluido, aberto, fechado, reaberto). */
export const stmtEvento = (env, { alvo, alvoId, acao, detalhe = null, usuarioId }) =>
  env.DB.prepare("INSERT INTO caixa_eventos (alvo, alvo_id, acao, detalhe, usuario_id, criado_em) VALUES (?, ?, ?, ?, ?, ?)")
    .bind(alvo, alvoId, acao, detalhe, usuarioId, agoraIso());
```

- [ ] **Step 4: Escrever `servidor/rotas/caixa-categorias.js`**

```js
/**
 * rotas/caixa-categorias.js | Categorias de entrada e de saída do caixa (só
 * o admin). Nada é apagado: a categoria é desativada e some dos lançamentos
 * novos, mas continua nos antigos. O tipo não muda depois de criada.
 */
import { json, lerJson, agoraIso, ErroHttp } from "../http.js";
import { texto, opcao, booleano, presente, idDaRota, exigirAlgo } from "../validar.js";
import { stmtAtualizar, primeiroOu404, comAtivo } from "../db.js";
import { TIPOS } from "../caixa-regras.js";

const ADMIN = ["admin"];
const CAMPOS = "id, nome, tipo, ativo, criado_em";
const NOME = { obrigatorio: true, max: 60 };

const buscar = (env, id) =>
  primeiroOu404(env, `SELECT ${CAMPOS} FROM caixa_categorias WHERE id = ?`, [id], "Categoria não encontrada.");

/** Outra categoria do mesmo tipo com este nome (sem diferenciar maiúsculas) é 409. */
async function exigirNomeLivre(env, tipo, nome, menosId = 0) {
  const outra = await env.DB.prepare("SELECT id FROM caixa_categorias WHERE tipo = ? AND nome = ? COLLATE NOCASE AND id <> ?")
    .bind(tipo, nome, menosId)
    .first();
  if (outra) throw new ErroHttp(409, "Já existe uma categoria com este nome.", { codigo: "categoria_repetida" });
}

export function registrar(add) {
  add("GET", "/api/caixa/categorias", ADMIN, async ({ env }) => {
    const { results } = await env.DB.prepare(`SELECT ${CAMPOS} FROM caixa_categorias ORDER BY tipo, nome, id`).all();
    return json(results.map(comAtivo));
  });

  add("POST", "/api/caixa/categorias", ADMIN, async ({ request, env }) => {
    const dados = await lerJson(request);
    const nome = texto(dados, "nome", NOME);
    const tipo = opcao(dados, "tipo", TIPOS, { obrigatorio: true });
    await exigirNomeLivre(env, tipo, nome);
    const nova = await env.DB.prepare(`INSERT INTO caixa_categorias (nome, tipo, ativo, criado_em) VALUES (?, ?, 1, ?) RETURNING ${CAMPOS}`)
      .bind(nome, tipo, agoraIso())
      .first();
    return json(comAtivo(nova), 201);
  });

  add("PATCH", "/api/caixa/categorias/:id", ADMIN, async ({ request, env, params }) => {
    const id = idDaRota(params.id);
    const atual = await buscar(env, id);
    const dados = await lerJson(request);
    const valores = {};
    if (presente(dados, "nome")) {
      valores.nome = texto(dados, "nome", NOME);
      await exigirNomeLivre(env, atual.tipo, valores.nome, id);
    }
    if (presente(dados, "ativo")) valores.ativo = booleano(dados, "ativo") ? 1 : 0;
    await stmtAtualizar(env, "caixa_categorias", id, exigirAlgo(valores)).run();
    return json(comAtivo(await buscar(env, id)));
  });
}
```

- [ ] **Step 5: Registrar a rota**

Em `servidor/rotas/index.js`, depois do import de `site`:

```js
import { registrar as caixaCategorias } from "./caixa-categorias.js";
```

e no fim da lista `registradores`:

```js
export const registradores = [
  sessao, senha, tablets, usuarios, tecnicos, clientes, equipamentos, tipos, relatorios, preenchimento, fotos, ciclo, site,
  caixaCategorias,
];
```

- [ ] **Step 6: Rodar e ver passar**

Run: `npx vitest run test/caixa-categorias.test.js`
Expected: PASS (4 testes).

- [ ] **Step 7: Pôr as rotas na matriz de permissões**

Em `test/permissoes.test.js`, no fim do array `ROTAS` (depois de `["POST", "/api/site/versoes/1/restaurar", M("site")],`):

```js
  // Caixa: só o admin, sempre (não é módulo; nem a equipe com todos os módulos passa).
  ["GET", "/api/caixa/categorias", A],
  ["POST", "/api/caixa/categorias", A],
  ["PATCH", "/api/caixa/categorias/1", A],
```

Run: `npx vitest run test/permissoes.test.js`
Expected: PASS — sem sessão 401; tablet e equipe (em todas as rodadas de módulos) 403; admin passa (400/404 com corpo vazio).

- [ ] **Step 8: Commit**

```bash
git add servidor/caixa-db.js servidor/rotas/caixa-categorias.js servidor/rotas/index.js test/caixa-categorias.test.js test/permissoes.test.js
git -c user.name="$(git log -1 --format=%an)" -c user.email="$(git log -1 --format=%ae)" commit -m "Cria as categorias do caixa (só o admin)

Co-Authored-By: <a linha de autoria que o seu ambiente indicar>"
```

---

### Task 3: Dias de caixa — abrir, fechar e reabrir (API)

**Files:**
- Modify: `servidor/caixa-db.js` (funções `diaAberto` e `exigirDiaDeHoje`)
- Create: `servidor/rotas/caixa-dias.js`
- Modify: `servidor/rotas/index.js`
- Modify: `test/permissoes.test.js`
- Test: `test/caixa-dias.test.js`

**Interfaces:**
- Consumes: `hojeBrasilia`, `lerContado`, `reais`, `dataBr` (Task 1); `saldoAtual`, `stmtEvento` (Task 2).
- Produces (`servidor/caixa-db.js`):
  - `diaAberto(env): Promise<linha de caixa_dias | null>` (o aberto mais recente)
  - `exigirDiaDeHoje(env, hoje): Promise<linha>`; lança 409 `sem_dia_aberto` ou `dia_anterior_aberto`
- Produces (API), dia na resposta: `{ id, data, abertura_esperado, abertura_contado, abertura_diferenca, aberto_em, aberto_por_nome, fechamento_esperado, fechamento_contado, fechamento_diferenca (null se aberto), fechado_em, fechado_por_nome, reaberturas }`
  - `GET /api/caixa/dia` → `{ hoje, saldo, dia: <aberto, senão o de hoje, senão null> }`
  - `POST /api/caixa/dia/abrir` `{ contado }` → 201 dia; 409 `dia_ja_aberto` | `dia_anterior_aberto` | `dia_ja_fechado`
  - `POST /api/caixa/dia/fechar` `{ contado }` → dia; 409 `sem_dia_aberto`
  - `GET /api/caixa/dias?pagina=` → `{ dias, total, pagina, por_pagina: 30 }`
  - `POST /api/caixa/dias/:id/reabrir` → dia; 409 `nao_e_o_ultimo_dia` | `dia_ja_aberto`

- [ ] **Step 1: Escrever o teste que falha**

`test/caixa-dias.test.js`:

```js
/**
 * caixa-dias.test.js | Abertura e fechamento do caixa por dia: o esperado
 * vem do saldo, o contado vem do admin, e a diferença fica gravada. Dia
 * esquecido aberto, reabertura só do último e histórico.
 */
import { env } from "cloudflare:test";
import { describe, it, expect, beforeEach } from "vitest";
import { chamar, entrarEscritorio } from "./ajuda.js";
import { hojeBrasilia, somarDias } from "../servidor/caixa-regras.js";

let admin;
let adminId;
beforeEach(async () => {
  const a = await entrarEscritorio();
  admin = a.cookie;
  adminId = a.id;
});

const abrir = (contado) => chamar("POST", "/api/caixa/dia/abrir", { corpo: { contado }, cookie: admin });
const fechar = (contado) => chamar("POST", "/api/caixa/dia/fechar", { corpo: { contado }, cookie: admin });
const reabrir = (id) => chamar("POST", `/api/caixa/dias/${id}/reabrir`, { corpo: {}, cookie: admin });
const agora = () => new Date().toISOString();

/** Lançamento pago gravado direto no banco (os de lançamentos usam a API). */
async function pago(tipo, valor, diaId) {
  const cat = await env.DB.prepare("SELECT id FROM caixa_categorias WHERE tipo = ? LIMIT 1").bind(tipo).first();
  const hoje = hojeBrasilia();
  await env.DB.prepare(
    "INSERT INTO caixa_lancamentos (tipo, descricao, valor, categoria_id, vencimento, situacao, pago_em, dia_id, criado_por, criado_em, atualizado_em) VALUES (?, 'teste', ?, ?, ?, 'pago', ?, ?, ?, ?, ?)"
  ).bind(tipo, valor, cat.id, hoje, hoje, diaId, adminId, agora(), agora()).run();
}

/** Dia de outra data gravado direto no banco (aberto ou fechado). */
async function diaAntigo(data, { fechado }) {
  const linha = await env.DB.prepare(
    "INSERT INTO caixa_dias (data, abertura_esperado, abertura_contado, aberto_por, aberto_em, fechamento_esperado, fechamento_contado, fechado_por, fechado_em) VALUES (?, 0, 0, ?, ?, ?, ?, ?, ?) RETURNING id"
  ).bind(data, adminId, agora(), fechado ? 0 : null, fechado ? 0 : null, fechado ? adminId : null, fechado ? agora() : null).first();
  return linha.id;
}

describe("caixa: dias", () => {
  it("sem nenhum dia: traz hoje, saldo zero e dia nulo", async () => {
    const r = await chamar("GET", "/api/caixa/dia", { cookie: admin });
    expect(r.status).toBe(200);
    expect(r.dados).toEqual({ hoje: hojeBrasilia(), saldo: 0, dia: null });
  });

  it("abrir grava o esperado (o saldo) e o contado, com a diferença; abrir de novo é 409", async () => {
    const r = await abrir(5000);
    expect(r.status).toBe(201);
    expect(r.dados).toMatchObject({
      data: hojeBrasilia(), abertura_esperado: 0, abertura_contado: 5000, abertura_diferenca: 5000,
      aberto_por_nome: "Ana Escritório", fechado_em: null, fechamento_diferenca: null, reaberturas: 0,
    });
    expect((await chamar("GET", "/api/caixa/dia", { cookie: admin })).dados.dia.id).toBe(r.dados.id);
    const deNovo = await abrir(5000);
    expect(deNovo.status).toBe(409);
    expect(deNovo.dados.codigo).toBe("dia_ja_aberto");
  });

  it("fechar calcula o esperado pelo saldo e grava a diferença; sem dia aberto é 409", async () => {
    const semDia = await fechar(0);
    expect(semDia.status).toBe(409);
    expect(semDia.dados.codigo).toBe("sem_dia_aberto");

    const dia = (await abrir(0)).dados;
    await pago("entrada", 20000, dia.id);
    await pago("saida", 5000, dia.id);
    const r = await fechar(14000);
    expect(r.status).toBe(200);
    expect(r.dados).toMatchObject({ fechamento_esperado: 15000, fechamento_contado: 14000, fechamento_diferenca: -1000, fechado_por_nome: "Ana Escritório" });
    expect(r.dados.fechado_em).not.toBe(null);

    const hojeDeNovo = await abrir(0);
    expect(hojeDeNovo.status).toBe(409);
    expect(hojeDeNovo.dados.codigo).toBe("dia_ja_fechado");
    expect((await chamar("GET", "/api/caixa/dia", { cookie: admin })).dados).toMatchObject({ saldo: 15000, dia: { id: dia.id } });
  });

  it("dia anterior esquecido aberto: não abre hoje, mas fecha aquele dia", async () => {
    const ontem = somarDias(hojeBrasilia(), -1);
    await diaAntigo(ontem, { fechado: false });
    const r = await abrir(0);
    expect(r.status).toBe(409);
    expect(r.dados.codigo).toBe("dia_anterior_aberto");
    expect(r.dados.erro).toContain(ontem.split("-").reverse().join("/"));
    const fechou = await fechar(0);
    expect(fechou.status).toBe(200);
    expect(fechou.dados.data).toBe(ontem);
    expect((await abrir(0)).status).toBe(201);
  });

  it("reabrir: só o mais recente e só fechado; conta as reaberturas e registra", async () => {
    const ontemId = await diaAntigo(somarDias(hojeBrasilia(), -1), { fechado: true });
    const hoje = (await abrir(0)).dados;
    expect((await reabrir(ontemId)).dados.codigo).toBe("nao_e_o_ultimo_dia");
    expect((await reabrir(hoje.id)).dados.codigo).toBe("dia_ja_aberto");
    await fechar(0);
    const r = await reabrir(hoje.id);
    expect(r.status).toBe(200);
    expect(r.dados).toMatchObject({ fechado_em: null, fechamento_contado: null, fechamento_diferenca: null, reaberturas: 1 });
    expect((await reabrir(9999)).status).toBe(404);
    const { results } = await env.DB.prepare("SELECT acao FROM caixa_eventos WHERE alvo = 'dia' AND alvo_id = ? ORDER BY id").bind(hoje.id).all();
    expect(results.map((e) => e.acao)).toEqual(["aberto", "fechado", "reaberto"]);
  });

  it("contado inválido é 400", async () => {
    for (const contado of [-1, "10", 1.5, undefined]) {
      const r = await abrir(contado);
      expect(r.status, String(contado)).toBe(400);
      expect(r.dados.campos).toHaveProperty("contado");
    }
  });

  it("histórico: o mais recente primeiro, com o total", async () => {
    await diaAntigo(somarDias(hojeBrasilia(), -1), { fechado: true });
    await abrir(0);
    const r = await chamar("GET", "/api/caixa/dias", { cookie: admin });
    expect(r.dados.total).toBe(2);
    expect(r.dados.por_pagina).toBe(30);
    expect(r.dados.dias.map((d) => d.data)).toEqual([hojeBrasilia(), somarDias(hojeBrasilia(), -1)]);
  });
});
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `npx vitest run test/caixa-dias.test.js`
Expected: FAIL — as rotas `/api/caixa/dia*` voltam 404.

- [ ] **Step 3: Completar `servidor/caixa-db.js`**

Trocar a linha de import do topo por:

```js
import { ErroHttp, agoraIso } from "./http.js";
import { dataBr } from "./caixa-regras.js";
```

e acrescentar no fim:

```js
/** O dia de caixa aberto (fechado_em nulo), o mais recente; null se não houver. */
export const diaAberto = (env) =>
  env.DB.prepare("SELECT * FROM caixa_dias WHERE fechado_em IS NULL ORDER BY data DESC LIMIT 1").first();

/**
 * Pagar (dar baixa ou criar já pago) exige o caixa de HOJE aberto. Sem dia
 * aberto: 409 sem_dia_aberto. Com um dia anterior esquecido aberto: 409
 * dia_anterior_aberto (feche aquele dia e abra o de hoje).
 */
export async function exigirDiaDeHoje(env, hoje) {
  const dia = await diaAberto(env);
  if (!dia) throw new ErroHttp(409, "Abra o caixa de hoje antes de registrar um pagamento.", { codigo: "sem_dia_aberto" });
  if (dia.data !== hoje) {
    throw new ErroHttp(409, `O caixa de ${dataBr(dia.data)} ficou aberto. Feche aquele dia e abra o de hoje.`, { codigo: "dia_anterior_aberto" });
  }
  return dia;
}
```

- [ ] **Step 4: Escrever `servidor/rotas/caixa-dias.js`**

```js
/**
 * rotas/caixa-dias.js | Abertura e fechamento do caixa por dia (só o admin).
 * Ao abrir e ao fechar, o admin informa o dinheiro contado; o esperado é o
 * saldo do sistema naquele momento, e a diferença (contado − esperado) fica
 * na resposta. Só um dia fica aberto por vez. Reabrir vale só para o dia mais
 * recente e fica registrado em caixa_eventos.
 */
import { json, lerJson, agoraIso, ErroHttp } from "../http.js";
import { idDaRota, pagina } from "../validar.js";
import { primeiroOu404 } from "../db.js";
import { hojeBrasilia, lerContado, reais, dataBr } from "../caixa-regras.js";
import { saldoAtual, diaAberto, stmtEvento } from "../caixa-db.js";

const ADMIN = ["admin"];
const POR_PAGINA = 30;
const CAMPOS = `d.id, d.data, d.abertura_esperado, d.abertura_contado, d.aberto_em, ua.nome AS aberto_por_nome,
  d.fechamento_esperado, d.fechamento_contado, d.fechado_em, uf.nome AS fechado_por_nome, d.reaberturas`;
const DE = `FROM caixa_dias d
  JOIN usuarios_escritorio ua ON ua.id = d.aberto_por
  LEFT JOIN usuarios_escritorio uf ON uf.id = d.fechado_por`;

/** O dia com as diferenças (contado − esperado); a do fechamento é null enquanto o dia está aberto. */
const comDiferencas = (d) => ({
  ...d,
  abertura_diferenca: d.abertura_contado - d.abertura_esperado,
  fechamento_diferenca: d.fechado_em ? d.fechamento_contado - d.fechamento_esperado : null,
});

const buscarDia = async (env, id) =>
  comDiferencas(await primeiroOu404(env, `SELECT ${CAMPOS} ${DE} WHERE d.id = ?`, [id], "Dia não encontrado."));

const conflito = (mensagem, codigo) => new ErroHttp(409, mensagem, { codigo });
const diaDaData = (env, data) => env.DB.prepare("SELECT id FROM caixa_dias WHERE data = ?").bind(data).first();

export function registrar(add) {
  add("GET", "/api/caixa/dia", ADMIN, async ({ env }) => {
    const hoje = hojeBrasilia();
    const linha = (await diaAberto(env)) ?? (await diaDaData(env, hoje));
    return json({ hoje, saldo: await saldoAtual(env), dia: linha ? await buscarDia(env, linha.id) : null });
  });

  add("POST", "/api/caixa/dia/abrir", ADMIN, async ({ request, env, sessao }) => {
    const contado = lerContado(await lerJson(request));
    const hoje = hojeBrasilia();
    const aberto = await diaAberto(env);
    if (aberto) {
      throw aberto.data === hoje
        ? conflito("O caixa de hoje já está aberto.", "dia_ja_aberto")
        : conflito(`O caixa de ${dataBr(aberto.data)} ficou aberto. Feche aquele dia antes de abrir o de hoje.`, "dia_anterior_aberto");
    }
    if (await diaDaData(env, hoje)) throw conflito("O caixa de hoje já foi fechado. Para mexer nele, reabra o dia.", "dia_ja_fechado");
    const esperado = await saldoAtual(env);
    let novo;
    try {
      novo = await env.DB.prepare(
        "INSERT INTO caixa_dias (data, abertura_esperado, abertura_contado, aberto_por, aberto_em) VALUES (?, ?, ?, ?, ?) RETURNING id"
      ).bind(hoje, esperado, contado, sessao.refId, agoraIso()).first();
    } catch (erro) {
      // Dois cliques ao mesmo tempo: o segundo bate no UNIQUE da data.
      if (/UNIQUE/.test(erro?.message)) throw conflito("O caixa de hoje já está aberto.", "dia_ja_aberto");
      throw erro;
    }
    await stmtEvento(env, { alvo: "dia", alvoId: novo.id, acao: "aberto", detalhe: `contado ${reais(contado)} · esperado ${reais(esperado)}`, usuarioId: sessao.refId }).run();
    return json(await buscarDia(env, novo.id), 201);
  });

  add("POST", "/api/caixa/dia/fechar", ADMIN, async ({ request, env, sessao }) => {
    const contado = lerContado(await lerJson(request));
    const aberto = await diaAberto(env);
    if (!aberto) throw conflito("Não há caixa aberto para fechar.", "sem_dia_aberto");
    const esperado = await saldoAtual(env);
    await env.DB.batch([
      env.DB.prepare("UPDATE caixa_dias SET fechamento_esperado = ?, fechamento_contado = ?, fechado_por = ?, fechado_em = ? WHERE id = ? AND fechado_em IS NULL")
        .bind(esperado, contado, sessao.refId, agoraIso(), aberto.id),
      stmtEvento(env, { alvo: "dia", alvoId: aberto.id, acao: "fechado", detalhe: `contado ${reais(contado)} · esperado ${reais(esperado)}`, usuarioId: sessao.refId }),
    ]);
    return json(await buscarDia(env, aberto.id));
  });

  add("GET", "/api/caixa/dias", ADMIN, async ({ env, url }) => {
    const p = pagina(url);
    const [lista, total] = await env.DB.batch([
      env.DB.prepare(`SELECT ${CAMPOS} ${DE} ORDER BY d.data DESC LIMIT ${POR_PAGINA} OFFSET ${(p - 1) * POR_PAGINA}`),
      env.DB.prepare("SELECT COUNT(*) AS total FROM caixa_dias"),
    ]);
    return json({ dias: lista.results.map(comDiferencas), total: total.results[0].total, pagina: p, por_pagina: POR_PAGINA });
  });

  add("POST", "/api/caixa/dias/:id/reabrir", ADMIN, async ({ env, params, sessao }) => {
    const id = idDaRota(params.id);
    const dia = await buscarDia(env, id);
    const ultimo = await env.DB.prepare("SELECT id FROM caixa_dias ORDER BY data DESC LIMIT 1").first();
    if (ultimo.id !== id) throw conflito("Só dá para reabrir o dia mais recente.", "nao_e_o_ultimo_dia");
    if (!dia.fechado_em) throw conflito("Este dia já está aberto.", "dia_ja_aberto");
    await env.DB.batch([
      env.DB.prepare(
        "UPDATE caixa_dias SET fechamento_esperado = NULL, fechamento_contado = NULL, fechado_por = NULL, fechado_em = NULL, reaberturas = reaberturas + 1 WHERE id = ?"
      ).bind(id),
      stmtEvento(env, { alvo: "dia", alvoId: id, acao: "reaberto", detalhe: `estava fechado com ${reais(dia.fechamento_contado)}`, usuarioId: sessao.refId }),
    ]);
    return json(await buscarDia(env, id));
  });
}
```

- [ ] **Step 5: Registrar a rota**

Em `servidor/rotas/index.js`: `import { registrar as caixaDias } from "./caixa-dias.js";` e `caixaCategorias, caixaDias,` no fim de `registradores`.

- [ ] **Step 6: Rodar e ver passar**

Run: `npx vitest run test/caixa-dias.test.js`
Expected: PASS (7 testes).

- [ ] **Step 7: Matriz de permissões**

No fim de `ROTAS` em `test/permissoes.test.js`:

```js
  ["GET", "/api/caixa/dia", A],
  ["POST", "/api/caixa/dia/abrir", A],
  ["POST", "/api/caixa/dia/fechar", A],
  ["GET", "/api/caixa/dias", A],
  ["POST", "/api/caixa/dias/1/reabrir", A],
```

Run: `npx vitest run test/permissoes.test.js`
Expected: PASS.

- [ ] **Step 8: Commit**

```bash
git add servidor/caixa-db.js servidor/rotas/caixa-dias.js servidor/rotas/index.js test/caixa-dias.test.js test/permissoes.test.js
git -c user.name="$(git log -1 --format=%an)" -c user.email="$(git log -1 --format=%ae)" commit -m "Deixa o admin abrir, fechar e reabrir o caixa do dia com a conferência do dinheiro

Co-Authored-By: <a linha de autoria que o seu ambiente indicar>"
```

---

### Task 4: Lançamentos (API)

**Files:**
- Create: `servidor/rotas/caixa-lancamentos.js`
- Modify: `servidor/rotas/index.js`
- Modify: `test/permissoes.test.js`
- Test: `test/caixa-lancamentos.test.js`

**Interfaces:**
- Consumes: `TIPOS`, `FORMAS`, `hojeBrasilia`, `periodoDoMes`, `situacaoVisivel`, `reais`, `lerCentavos` (Task 1); `stmtEvento` (Task 2); `exigirDiaDeHoje` (Task 3).
- Produces (API), lançamento na resposta: `{ id, tipo, descricao, valor, categoria_id, categoria_nome, cliente_id, cliente_nome, cliente_cnpj, forma, vencimento, situacao, situacao_visivel, pago_em, dia_id, travado: boolean, observacao, criado_em, atualizado_em }`
  - `GET /api/caixa/lancamentos?de=&ate=&tipo=&situacao=pago|a_vencer|vencido&categoria=<id>&cliente=<id>&pagina=` → `{ lancamentos, total, totais: { entradas, saidas }, de, ate, pagina, por_pagina: 50 }` (padrão: o mês atual; o período vale para `pago_em`, ou `vencimento` se não pago)
  - `POST /api/caixa/lancamentos` `{ tipo, descricao, valor, categoria_id, cliente_id?, forma?, vencimento? (padrão hoje), observacao?, pago? }` → 201
  - `PATCH /api/caixa/lancamentos/:id` (mesmos campos, parcial; sem `pago`)
  - `DELETE /api/caixa/lancamentos/:id` → `{ ok: true }`
  - `POST /api/caixa/lancamentos/:id/baixa`, `POST /api/caixa/lancamentos/:id/estorno` → lançamento
  - 409: `sem_dia_aberto`, `dia_anterior_aberto`, `dia_fechado`, `ja_pago`, `nao_pago`

- [ ] **Step 1: Escrever o teste que falha**

`test/caixa-lancamentos.test.js`:

```js
/**
 * caixa-lancamentos.test.js | Entradas e saídas: criar (a vencer ou já
 * pago), validar, dar baixa, estornar, editar, excluir, a trava do dia
 * fechado e a lista com filtros e totais.
 */
import { env } from "cloudflare:test";
import { describe, it, expect, beforeEach } from "vitest";
import { chamar, entrarEscritorio } from "./ajuda.js";
import { hojeBrasilia, somarDias } from "../servidor/caixa-regras.js";

let admin;
let cat;
beforeEach(async () => {
  admin = (await entrarEscritorio()).cookie;
  const { results } = await env.DB.prepare("SELECT id, nome, tipo FROM caixa_categorias").all();
  const id = (nome, tipo) => results.find((c) => c.nome === nome && c.tipo === tipo).id;
  cat = { servico: id("Serviço/Manutenção", "entrada"), pecas: id("Peças e material", "saida"), aluguel: id("Aluguel", "saida") };
});

const hoje = () => hojeBrasilia();
const criar = (corpo) => chamar("POST", "/api/caixa/lancamentos", { corpo, cookie: admin });
const entrada = (extra = {}) => criar({ tipo: "entrada", descricao: "Revisão do redutor", valor: 150000, categoria_id: cat.servico, ...extra });
const saida = (extra = {}) => criar({ tipo: "saida", descricao: "Rolamentos", valor: 30000, categoria_id: cat.pecas, ...extra });
const editar = (id, corpo) => chamar("PATCH", `/api/caixa/lancamentos/${id}`, { corpo, cookie: admin });
const excluir = (id) => chamar("DELETE", `/api/caixa/lancamentos/${id}`, { cookie: admin });
const acao = (id, qual) => chamar("POST", `/api/caixa/lancamentos/${id}/${qual}`, { corpo: {}, cookie: admin });
const abrir = () => chamar("POST", "/api/caixa/dia/abrir", { corpo: { contado: 0 }, cookie: admin });
const fechar = (contado) => chamar("POST", "/api/caixa/dia/fechar", { corpo: { contado }, cookie: admin });
const listar = async (busca = "") => (await chamar("GET", `/api/caixa/lancamentos${busca}`, { cookie: admin })).dados;
const novoCliente = async () =>
  (await chamar("POST", "/api/clientes", { corpo: { nome: "Mineradora Alfa", cnpj: "00.000.000/0001-00" }, cookie: admin })).dados.id;

describe("caixa: lançamentos", () => {
  it("cria a vencer (vencimento padrão: hoje) com categoria e cliente", async () => {
    const clienteId = await novoCliente();
    const r = await entrada({ cliente_id: clienteId, forma: "pix", observacao: "Metade na entrega" });
    expect(r.status).toBe(201);
    expect(r.dados).toMatchObject({
      tipo: "entrada", descricao: "Revisão do redutor", valor: 150000, categoria_nome: "Serviço/Manutenção",
      cliente_id: clienteId, cliente_nome: "Mineradora Alfa", cliente_cnpj: "00.000.000/0001-00", forma: "pix",
      vencimento: hoje(), situacao: "a_vencer", situacao_visivel: "a_vencer", pago_em: null, dia_id: null,
      travado: false, observacao: "Metade na entrega",
    });
    expect(r.dados).not.toHaveProperty("dia_fechado_em");
  });

  it("validação: valor, categoria, cliente, forma, data e pago", async () => {
    const casos = [
      [{ valor: 0 }, "valor"],
      [{ valor: 10.5 }, "valor"],
      [{ categoria_id: cat.pecas }, "categoria_id"],
      [{ categoria_id: 99999 }, "categoria_id"],
      [{ cliente_id: 99999 }, "cliente_id"],
      [{ forma: "cheque" }, "forma"],
      [{ vencimento: "2026-02-30" }, "vencimento"],
      [{ pago: "sim" }, "pago"],
      [{ descricao: "" }, "descricao"],
      [{ tipo: "troca" }, "tipo"],
    ];
    for (const [extra, campo] of casos) {
      const r = await entrada(extra);
      expect(r.status, JSON.stringify(extra)).toBe(400);
      expect(r.dados.campos, JSON.stringify(extra)).toHaveProperty(campo);
    }
    await env.DB.prepare("UPDATE caixa_categorias SET ativo = 0 WHERE id = ?").bind(cat.servico).run();
    expect((await entrada()).dados.campos).toEqual({ categoria_id: "categoria desativada" });
  });

  it("pago na criação exige o caixa de hoje aberto", async () => {
    const semDia = await entrada({ pago: true });
    expect(semDia.status).toBe(409);
    expect(semDia.dados.codigo).toBe("sem_dia_aberto");
    const dia = (await abrir()).dados;
    const r = await entrada({ pago: true });
    expect(r.status).toBe(201);
    expect(r.dados).toMatchObject({ situacao: "pago", situacao_visivel: "pago", pago_em: hoje(), dia_id: dia.id, travado: false });
  });

  it("baixa e estorno", async () => {
    const l = (await entrada()).dados;
    expect((await acao(l.id, "baixa")).dados.codigo).toBe("sem_dia_aberto");
    await abrir();
    const paga = await acao(l.id, "baixa");
    expect(paga.status).toBe(200);
    expect(paga.dados).toMatchObject({ situacao: "pago", pago_em: hoje() });
    expect((await acao(l.id, "baixa")).dados.codigo).toBe("ja_pago");
    const estornada = await acao(l.id, "estorno");
    expect(estornada.dados).toMatchObject({ situacao: "a_vencer", pago_em: null, dia_id: null });
    expect((await acao(l.id, "estorno")).dados.codigo).toBe("nao_pago");
    expect((await acao(9999, "baixa")).status).toBe(404);
  });

  it("pago: muda descrição, mas não valor nem tipo, e só exclui depois de estornar", async () => {
    await abrir();
    const l = (await entrada({ pago: true })).dados;
    expect((await editar(l.id, { descricao: "Revisão completa" })).dados.descricao).toBe("Revisão completa");
    expect((await editar(l.id, { valor: 1 })).dados.codigo).toBe("ja_pago");
    expect((await editar(l.id, { tipo: "saida", categoria_id: cat.pecas })).dados.codigo).toBe("ja_pago");
    expect((await excluir(l.id)).dados.codigo).toBe("ja_pago");
    await acao(l.id, "estorno");
    expect((await editar(l.id, { valor: 2000 })).dados.valor).toBe(2000);
    expect((await excluir(l.id)).dados).toEqual({ ok: true });
    expect(await env.DB.prepare("SELECT id FROM caixa_lancamentos WHERE id = ?").bind(l.id).first()).toBe(null);
  });

  it("dia fechado trava o que foi pago nele; reabrir o dia destrava", async () => {
    const dia = (await abrir()).dados;
    const l = (await entrada({ pago: true })).dados;
    await fechar(150000);
    const travado = (await listar()).lancamentos.find((x) => x.id === l.id);
    expect(travado.travado).toBe(true);
    expect((await editar(l.id, { descricao: "x" })).dados.codigo).toBe("dia_fechado");
    expect((await acao(l.id, "estorno")).dados.codigo).toBe("dia_fechado");
    expect((await excluir(l.id)).dados.codigo).toBe("dia_fechado");
    await chamar("POST", `/api/caixa/dias/${dia.id}/reabrir`, { corpo: {}, cookie: admin });
    expect((await editar(l.id, { descricao: "x" })).status).toBe(200);
  });

  it("a vencer: edita, troca de tipo com categoria do novo tipo, tira o cliente e exclui; tudo fica registrado", async () => {
    const clienteId = await novoCliente();
    const l = (await entrada({ cliente_id: clienteId })).dados;
    expect((await editar(l.id, { tipo: "saida" })).dados.campos).toEqual({ categoria_id: "categoria de entrada" });
    const trocada = await editar(l.id, { tipo: "saida", categoria_id: cat.pecas, valor: 9900 });
    expect(trocada.dados).toMatchObject({ tipo: "saida", categoria_nome: "Peças e material", valor: 9900 });
    expect((await editar(l.id, { cliente_id: null })).dados.cliente_nome).toBe(null);
    expect((await editar(l.id, {})).status).toBe(400);
    await excluir(l.id);
    const { results } = await env.DB.prepare("SELECT acao, detalhe FROM caixa_eventos WHERE alvo = 'lancamento' AND alvo_id = ? ORDER BY id").bind(l.id).all();
    expect(results.map((e) => e.acao)).toEqual(["criado", "editado", "editado", "excluido"]);
    expect(results[1].detalhe).toBe("R$ 1.500,00 → R$ 99,00");
  });

  it("lista: período (padrão: o mês atual), filtros, totais e ordem", async () => {
    const clienteId = await novoCliente();
    const h = hoje();
    await entrada({ valor: 1000, vencimento: h, cliente_id: clienteId });
    await saida({ valor: 300, vencimento: h });
    await entrada({ valor: 500, vencimento: somarDias(h, -1), descricao: "Atrasada" });
    await entrada({ valor: 700, vencimento: somarDias(h, 10), descricao: "Futura" });
    const periodo = `de=${somarDias(h, -40)}&ate=${somarDias(h, 40)}`;

    const tudo = await listar(`?${periodo}`);
    expect(tudo.total).toBe(4);
    expect(tudo.totais).toEqual({ entradas: 2200, saidas: 300 });
    expect(tudo.lancamentos[0].descricao).toBe("Futura");

    expect((await listar(`?${periodo}&situacao=vencido`)).lancamentos.map((l) => l.valor)).toEqual([500]);
    expect((await listar(`?${periodo}&situacao=a_vencer`)).total).toBe(3);
    expect((await listar(`?${periodo}&situacao=pago`)).total).toBe(0);
    expect((await listar(`?${periodo}&tipo=saida`)).total).toBe(1);
    expect((await listar(`?${periodo}&categoria=${cat.pecas}`)).total).toBe(1);
    expect((await listar(`?${periodo}&cliente=${clienteId}`)).lancamentos.map((l) => l.valor)).toEqual([1000]);

    const padrao = await listar();
    expect(padrao.de).toBe(`${h.slice(0, 7)}-01`);
    expect(padrao.por_pagina).toBe(50);

    for (const busca of ["?situacao=xyz", "?cliente=abc", "?de=2026-13-01", "?tipo=troca"]) {
      expect((await chamar("GET", `/api/caixa/lancamentos${busca}`, { cookie: admin })).status, busca).toBe(400);
    }
  });
});
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `npx vitest run test/caixa-lancamentos.test.js`
Expected: FAIL — `/api/caixa/lancamentos` volta 404.

- [ ] **Step 3: Escrever `servidor/rotas/caixa-lancamentos.js`**

```js
/**
 * rotas/caixa-lancamentos.js | Entradas e saídas do caixa (só o admin).
 * Lançamento a vencer muda à vontade. Pagar (baixa ou criar já pago) exige
 * o caixa de hoje aberto. Pago: só muda descrição, categoria, cliente,
 * forma, vencimento e observação; valor e tipo, e excluir, só depois de
 * estornar. Pago num dia de caixa já fechado fica travado até reabrir o dia.
 * O cliente vem do cadastro (só leitura). Tudo vai para caixa_eventos.
 */
import { json, lerJson, agoraIso, ErroHttp } from "../http.js";
import { texto, opcao, booleano, presente, dataIso, numero, idDaRota, pagina, erroCampo } from "../validar.js";
import { stmtAtualizar } from "../db.js";
import { TIPOS, FORMAS, hojeBrasilia, periodoDoMes, situacaoVisivel, reais, lerCentavos } from "../caixa-regras.js";
import { exigirDiaDeHoje, stmtEvento } from "../caixa-db.js";

const ADMIN = ["admin"];
const POR_PAGINA = 50;
const SITUACOES = ["pago", "a_vencer", "vencido"];
const MAX_ID = 9_999_999_999;

const SELECT = `SELECT l.id, l.tipo, l.descricao, l.valor, l.categoria_id, c.nome AS categoria_nome,
  l.cliente_id, cl.nome AS cliente_nome, cl.cnpj AS cliente_cnpj, l.forma, l.vencimento, l.situacao, l.pago_em,
  l.dia_id, d.fechado_em AS dia_fechado_em, l.observacao, l.criado_em, l.atualizado_em
  FROM caixa_lancamentos l
  JOIN caixa_categorias c ON c.id = l.categoria_id
  LEFT JOIN clientes cl ON cl.id = l.cliente_id
  LEFT JOIN caixa_dias d ON d.id = l.dia_id`;

/** Linha do banco → resposta: situação que a tela mostra e "travado" (pago num dia já fechado). */
function paraResposta(linha, hoje) {
  const { dia_fechado_em: diaFechadoEm, ...resto } = linha;
  return { ...resto, situacao_visivel: situacaoVisivel(linha, hoje), travado: Boolean(diaFechadoEm) };
}

async function buscar(env, id) {
  const linha = await env.DB.prepare(`${SELECT} WHERE l.id = ?`).bind(id).first();
  if (!linha) throw new ErroHttp(404, "Lançamento não encontrado.");
  return paraResposta(linha, hojeBrasilia());
}

const conflito = (mensagem, codigo) => new ErroHttp(409, mensagem, { codigo });
const diaFechado = () => conflito("Este lançamento foi pago num dia de caixa já fechado. Reabra o dia para mexer nele.", "dia_fechado");
const jaPago = () => conflito("Lançamento já pago. Estorne antes de mudar o valor ou o tipo, ou de excluir.", "ja_pago");

/** Os campos do corpo. parcial (PATCH): só os que vieram, e o vencimento, se vier, não pode ser vazio. */
function lerCampos(dados, { parcial }) {
  const v = {};
  const ler = (campo, fazer) => {
    if (!parcial || presente(dados, campo)) v[campo] = fazer();
  };
  ler("tipo", () => opcao(dados, "tipo", TIPOS, { obrigatorio: true }));
  ler("descricao", () => texto(dados, "descricao", { obrigatorio: true, max: 120 }));
  ler("valor", () => lerCentavos(dados, "valor", { obrigatorio: true }));
  ler("categoria_id", () => numero(dados, "categoria_id", { obrigatorio: true, inteiro: true, min: 1, max: MAX_ID }));
  ler("cliente_id", () => numero(dados, "cliente_id", { inteiro: true, min: 1, max: MAX_ID }));
  ler("forma", () => opcao(dados, "forma", FORMAS));
  ler("vencimento", () => dataIso(dados, "vencimento", { obrigatorio: parcial }));
  ler("observacao", () => texto(dados, "observacao", { max: 500 }));
  return v;
}

/** A categoria precisa existir e ser do tipo do lançamento; para passar a usá-la, precisa estar ativa. */
async function conferirCategoria(env, categoriaId, tipo, { nova }) {
  const c = await env.DB.prepare("SELECT tipo, ativo FROM caixa_categorias WHERE id = ?").bind(categoriaId).first();
  if (!c) throw erroCampo("categoria_id", "categoria não encontrada");
  if (c.tipo !== tipo) throw erroCampo("categoria_id", c.tipo === "entrada" ? "categoria de entrada" : "categoria de saída");
  if (nova && c.ativo !== 1) throw erroCampo("categoria_id", "categoria desativada");
}

/** O cliente vem do cadastro: só confere que existe (null tira o cliente). */
async function conferirCliente(env, clienteId) {
  if (clienteId === null || clienteId === undefined) return;
  if (!(await env.DB.prepare("SELECT id FROM clientes WHERE id = ?").bind(clienteId).first())) throw erroCampo("cliente_id", "cliente não encontrado");
}

/** ?categoria= e ?cliente= da lista: id positivo ou 400. */
function idDoFiltro(q, campo) {
  if (!q[campo]) return null;
  if (!/^[1-9]\d{0,9}$/.test(q[campo])) throw erroCampo(campo, "deve ser um id");
  return Number(q[campo]);
}

export function registrar(add) {
  add("GET", "/api/caixa/lancamentos", ADMIN, async ({ env, url }) => {
    const q = Object.fromEntries(url.searchParams);
    const hoje = hojeBrasilia();
    const mes = periodoDoMes(hoje.slice(0, 7));
    const de = dataIso(q, "de") ?? mes.de;
    const ate = dataIso(q, "ate") ?? mes.ate;
    const filtros = ["COALESCE(l.pago_em, l.vencimento) BETWEEN ? AND ?"];
    const valores = [de, ate];
    const tipo = opcao(q, "tipo", TIPOS);
    if (tipo) {
      filtros.push("l.tipo = ?");
      valores.push(tipo);
    }
    const situacao = opcao(q, "situacao", SITUACOES);
    if (situacao === "pago") filtros.push("l.situacao = 'pago'");
    if (situacao === "a_vencer") {
      filtros.push("l.situacao = 'a_vencer' AND l.vencimento >= ?");
      valores.push(hoje);
    }
    if (situacao === "vencido") {
      filtros.push("l.situacao = 'a_vencer' AND l.vencimento < ?");
      valores.push(hoje);
    }
    for (const [campo, coluna] of [["categoria", "l.categoria_id"], ["cliente", "l.cliente_id"]]) {
      const id = idDoFiltro(q, campo);
      if (id) {
        filtros.push(`${coluna} = ?`);
        valores.push(id);
      }
    }
    const where = `WHERE ${filtros.join(" AND ")}`;
    const p = pagina(url);
    const [lista, totais] = await env.DB.batch([
      env.DB.prepare(`${SELECT} ${where} ORDER BY COALESCE(l.pago_em, l.vencimento) DESC, l.id DESC LIMIT ${POR_PAGINA} OFFSET ${(p - 1) * POR_PAGINA}`)
        .bind(...valores),
      env.DB.prepare(
        `SELECT COUNT(*) AS total,
          COALESCE(SUM(CASE WHEN l.tipo = 'entrada' THEN l.valor END), 0) AS entradas,
          COALESCE(SUM(CASE WHEN l.tipo = 'saida' THEN l.valor END), 0) AS saidas
        FROM caixa_lancamentos l ${where}`
      ).bind(...valores),
    ]);
    const t = totais.results[0];
    return json({
      lancamentos: lista.results.map((l) => paraResposta(l, hoje)),
      total: t.total,
      totais: { entradas: t.entradas, saidas: t.saidas },
      de,
      ate,
      pagina: p,
      por_pagina: POR_PAGINA,
    });
  });

  add("POST", "/api/caixa/lancamentos", ADMIN, async ({ request, env, sessao }) => {
    const dados = await lerJson(request);
    const v = lerCampos(dados, { parcial: false });
    const pago = presente(dados, "pago") ? booleano(dados, "pago") : false;
    const hoje = hojeBrasilia();
    v.vencimento ??= hoje;
    await conferirCategoria(env, v.categoria_id, v.tipo, { nova: true });
    await conferirCliente(env, v.cliente_id);
    const dia = pago ? await exigirDiaDeHoje(env, hoje) : null;
    const agora = agoraIso();
    const novo = await env.DB.prepare(
      `INSERT INTO caixa_lancamentos (tipo, descricao, valor, categoria_id, cliente_id, forma, vencimento, situacao, pago_em, dia_id, observacao, criado_por, criado_em, atualizado_em)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING id`
    ).bind(
      v.tipo, v.descricao, v.valor, v.categoria_id, v.cliente_id, v.forma, v.vencimento,
      pago ? "pago" : "a_vencer", pago ? hoje : null, dia?.id ?? null, v.observacao, sessao.refId, agora, agora
    ).first();
    const detalhe = `${v.tipo === "entrada" ? "Entrada" : "Saída"} de ${reais(v.valor)}${pago ? " (paga)" : ""}`;
    await stmtEvento(env, { alvo: "lancamento", alvoId: novo.id, acao: "criado", detalhe, usuarioId: sessao.refId }).run();
    return json(await buscar(env, novo.id), 201);
  });

  add("PATCH", "/api/caixa/lancamentos/:id", ADMIN, async ({ request, env, params, sessao }) => {
    const id = idDaRota(params.id);
    const atual = await buscar(env, id);
    if (atual.travado) throw diaFechado();
    const v = lerCampos(await lerJson(request), { parcial: true });
    if (Object.keys(v).length === 0) throw new ErroHttp(400, "Nada para salvar.");
    const mudou = (campo) => campo in v && v[campo] !== atual[campo];
    if (atual.situacao === "pago" && (mudou("valor") || mudou("tipo"))) throw jaPago();
    if (mudou("tipo") || mudou("categoria_id")) {
      await conferirCategoria(env, v.categoria_id ?? atual.categoria_id, v.tipo ?? atual.tipo, { nova: mudou("categoria_id") });
    }
    if (mudou("cliente_id")) await conferirCliente(env, v.cliente_id);
    const detalhe = mudou("valor") ? `${reais(atual.valor)} → ${reais(v.valor)}` : null;
    v.atualizado_em = agoraIso();
    await env.DB.batch([
      stmtAtualizar(env, "caixa_lancamentos", id, v),
      stmtEvento(env, { alvo: "lancamento", alvoId: id, acao: "editado", detalhe, usuarioId: sessao.refId }),
    ]);
    return json(await buscar(env, id));
  });

  add("DELETE", "/api/caixa/lancamentos/:id", ADMIN, async ({ env, params, sessao }) => {
    const id = idDaRota(params.id);
    const atual = await buscar(env, id);
    if (atual.travado) throw diaFechado();
    if (atual.situacao === "pago") throw jaPago();
    await env.DB.batch([
      env.DB.prepare("DELETE FROM caixa_lancamentos WHERE id = ? AND situacao = 'a_vencer'").bind(id),
      stmtEvento(env, { alvo: "lancamento", alvoId: id, acao: "excluido", detalhe: `${atual.descricao} · ${reais(atual.valor)}`, usuarioId: sessao.refId }),
    ]);
    return json({ ok: true });
  });

  add("POST", "/api/caixa/lancamentos/:id/baixa", ADMIN, async ({ env, params, sessao }) => {
    const id = idDaRota(params.id);
    const atual = await buscar(env, id);
    if (atual.situacao === "pago") throw conflito("Este lançamento já está pago.", "ja_pago");
    const hoje = hojeBrasilia();
    const dia = await exigirDiaDeHoje(env, hoje);
    await env.DB.batch([
      env.DB.prepare("UPDATE caixa_lancamentos SET situacao = 'pago', pago_em = ?, dia_id = ?, atualizado_em = ? WHERE id = ? AND situacao = 'a_vencer'")
        .bind(hoje, dia.id, agoraIso(), id),
      stmtEvento(env, { alvo: "lancamento", alvoId: id, acao: "baixa", detalhe: reais(atual.valor), usuarioId: sessao.refId }),
    ]);
    return json(await buscar(env, id));
  });

  add("POST", "/api/caixa/lancamentos/:id/estorno", ADMIN, async ({ env, params, sessao }) => {
    const id = idDaRota(params.id);
    const atual = await buscar(env, id);
    if (atual.situacao !== "pago") throw conflito("Este lançamento ainda não foi pago.", "nao_pago");
    if (atual.travado) throw diaFechado();
    await env.DB.batch([
      env.DB.prepare("UPDATE caixa_lancamentos SET situacao = 'a_vencer', pago_em = NULL, dia_id = NULL, atualizado_em = ? WHERE id = ? AND situacao = 'pago'")
        .bind(agoraIso(), id),
      stmtEvento(env, { alvo: "lancamento", alvoId: id, acao: "estorno", detalhe: reais(atual.valor), usuarioId: sessao.refId }),
    ]);
    return json(await buscar(env, id));
  });
}
```

- [ ] **Step 4: Registrar a rota**

Em `servidor/rotas/index.js`: `import { registrar as caixaLancamentos } from "./caixa-lancamentos.js";` e `caixaCategorias, caixaDias, caixaLancamentos,` no fim de `registradores`.

- [ ] **Step 5: Rodar e ver passar**

Run: `npx vitest run test/caixa-lancamentos.test.js`
Expected: PASS (8 testes).

- [ ] **Step 6: Matriz de permissões**

No fim de `ROTAS`:

```js
  ["GET", "/api/caixa/lancamentos", A],
  ["POST", "/api/caixa/lancamentos", A],
  ["PATCH", "/api/caixa/lancamentos/1", A],
  ["DELETE", "/api/caixa/lancamentos/1", A],
  ["POST", "/api/caixa/lancamentos/1/baixa", A],
  ["POST", "/api/caixa/lancamentos/1/estorno", A],
```

Run: `npx vitest run test/permissoes.test.js`
Expected: PASS.

- [ ] **Step 7: Commit**

```bash
git add servidor/rotas/caixa-lancamentos.js servidor/rotas/index.js test/caixa-lancamentos.test.js test/permissoes.test.js
git -c user.name="$(git log -1 --format=%an)" -c user.email="$(git log -1 --format=%ae)" commit -m "Cria as entradas e saídas do caixa, com baixa, estorno e a trava do dia fechado

Co-Authored-By: <a linha de autoria que o seu ambiente indicar>"
```

---

### Task 5: Dashboard (API)

**Files:**
- Create: `servidor/rotas/caixa-dashboard.js`
- Modify: `servidor/rotas/index.js`
- Modify: `test/permissoes.test.js`
- Test: `test/caixa-dashboard.test.js`

**Interfaces:**
- Consumes: `hojeBrasilia`, `periodoDoMes`, `mesesAte`, `somarDias` (Task 1); `stmtSaldo` (Task 2).
- Produces: `GET /api/caixa/dashboard?de=&ate=` →
  ```
  { de, ate, hoje, saldo,
    periodo: { entradas, saidas, resultado },
    a_receber: { vencido, ate_7_dias, ate_30_dias },
    a_pagar:   { vencido, ate_7_dias, ate_30_dias },
    meses: [{ mes: "AAAA-MM", entradas, saidas }] (12, do mais antigo ao mês de `ate`),
    saidas_por_categoria: [{ categoria, total }],
    top_clientes: [{ cliente_id, nome, cnpj, total }] (até 10),
    clientes_em_aberto: [{ cliente_id, nome, cnpj, total, vencimento_mais_antigo }] (até 50) }
  ```
  `ate_7_dias` e `ate_30_dias` são acumulados (de hoje até hoje+7 / hoje+30) e não incluem o vencido.

- [ ] **Step 1: Escrever o teste que falha**

`test/caixa-dashboard.test.js`:

```js
/**
 * caixa-dashboard.test.js | Os números do dashboard com dados conhecidos:
 * saldo, período, a receber e a pagar, 12 meses, saídas por categoria e
 * clientes.
 */
import { env } from "cloudflare:test";
import { describe, it, expect, beforeEach } from "vitest";
import { chamar, entrarEscritorio } from "./ajuda.js";
import { hojeBrasilia, somarDias } from "../servidor/caixa-regras.js";

let admin;
let adminId;
let diaId;
let cat;
let clientes;
beforeEach(async () => {
  const a = await entrarEscritorio();
  admin = a.cookie;
  adminId = a.id;
  const agora = new Date().toISOString();
  diaId = (await env.DB.prepare("INSERT INTO caixa_dias (data, abertura_esperado, abertura_contado, aberto_por, aberto_em) VALUES ('2000-01-01', 0, 0, ?, ?) RETURNING id").bind(adminId, agora).first()).id;
  const { results } = await env.DB.prepare("SELECT id, nome, tipo FROM caixa_categorias").all();
  const id = (nome, tipo) => results.find((c) => c.nome === nome && c.tipo === tipo).id;
  cat = { servico: id("Serviço/Manutenção", "entrada"), venda: id("Venda de peças", "entrada"), pecas: id("Peças e material", "saida"), aluguel: id("Aluguel", "saida") };
  const cliente = async (nome, cnpj) =>
    (await env.DB.prepare("INSERT INTO clientes (nome, cnpj, criado_em, atualizado_em) VALUES (?, ?, ?, ?) RETURNING id").bind(nome, cnpj, agora, agora).first()).id;
  clientes = { a: await cliente("Alfa Mineração", "11.111.111/0001-11"), b: await cliente("Beta Siderurgia", null) };
});

/** Lançamento gravado direto: pago (pago_em = data) ou a vencer (vencimento = data). */
async function lancar(tipo, valor, categoria, data, { cliente = null, pago = true } = {}) {
  const agora = new Date().toISOString();
  await env.DB.prepare(
    "INSERT INTO caixa_lancamentos (tipo, descricao, valor, categoria_id, cliente_id, vencimento, situacao, pago_em, dia_id, criado_por, criado_em, atualizado_em) VALUES (?, 'x', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)"
  ).bind(tipo, valor, categoria, cliente, data, pago ? "pago" : "a_vencer", pago ? data : null, pago ? diaId : null, adminId, agora, agora).run();
}

describe("caixa: dashboard", () => {
  it("soma o período, os 12 meses, as categorias, os clientes e o que está em aberto", async () => {
    await lancar("entrada", 100000, cat.servico, "2026-06-10", { cliente: clientes.a });
    await lancar("entrada", 50000, cat.venda, "2026-06-20", { cliente: clientes.b });
    await lancar("entrada", 30000, cat.servico, "2026-06-25", { cliente: clientes.a });
    await lancar("saida", 20000, cat.pecas, "2026-06-05");
    await lancar("saida", 5000, cat.aluguel, "2026-06-15");
    await lancar("saida", 15000, cat.pecas, "2026-06-16");
    await lancar("entrada", 70000, cat.servico, "2026-01-15");
    await lancar("entrada", 99999, cat.servico, "2025-06-30");
    const h = hojeBrasilia();
    await lancar("entrada", 1000, cat.servico, somarDias(h, -1), { cliente: clientes.b, pago: false });
    await lancar("entrada", 2000, cat.servico, somarDias(h, 5), { cliente: clientes.a, pago: false });
    await lancar("entrada", 4000, cat.servico, somarDias(h, 20), { cliente: clientes.a, pago: false });
    await lancar("saida", 3000, cat.pecas, somarDias(h, 3), { pago: false });
    await lancar("saida", 6000, cat.aluguel, somarDias(h, -2), { pago: false });

    const r = await chamar("GET", "/api/caixa/dashboard?de=2026-06-01&ate=2026-06-30", { cookie: admin });
    expect(r.status).toBe(200);
    const d = r.dados;
    expect(d).toMatchObject({ de: "2026-06-01", ate: "2026-06-30", hoje: h, saldo: 309999 });
    expect(d.periodo).toEqual({ entradas: 180000, saidas: 40000, resultado: 140000 });
    expect(d.a_receber).toEqual({ vencido: 1000, ate_7_dias: 2000, ate_30_dias: 6000 });
    expect(d.a_pagar).toEqual({ vencido: 6000, ate_7_dias: 3000, ate_30_dias: 3000 });
    expect(d.meses).toHaveLength(12);
    expect(d.meses[0]).toEqual({ mes: "2025-07", entradas: 0, saidas: 0 });
    expect(d.meses.find((m) => m.mes === "2026-01")).toEqual({ mes: "2026-01", entradas: 70000, saidas: 0 });
    expect(d.meses[11]).toEqual({ mes: "2026-06", entradas: 180000, saidas: 40000 });
    expect(d.saidas_por_categoria).toEqual([{ categoria: "Peças e material", total: 35000 }, { categoria: "Aluguel", total: 5000 }]);
    expect(d.top_clientes).toEqual([
      { cliente_id: clientes.a, nome: "Alfa Mineração", cnpj: "11.111.111/0001-11", total: 130000 },
      { cliente_id: clientes.b, nome: "Beta Siderurgia", cnpj: null, total: 50000 },
    ]);
    expect(d.clientes_em_aberto).toEqual([
      { cliente_id: clientes.b, nome: "Beta Siderurgia", cnpj: null, total: 1000, vencimento_mais_antigo: somarDias(h, -1) },
      { cliente_id: clientes.a, nome: "Alfa Mineração", cnpj: "11.111.111/0001-11", total: 6000, vencimento_mais_antigo: somarDias(h, 5) },
    ]);
  });

  it("sem lançamentos: tudo zero e listas vazias; sem período, usa o mês atual", async () => {
    const r = await chamar("GET", "/api/caixa/dashboard", { cookie: admin });
    const h = hojeBrasilia();
    expect(r.dados.de).toBe(`${h.slice(0, 7)}-01`);
    expect(r.dados.saldo).toBe(0);
    expect(r.dados.periodo).toEqual({ entradas: 0, saidas: 0, resultado: 0 });
    expect(r.dados.a_receber).toEqual({ vencido: 0, ate_7_dias: 0, ate_30_dias: 0 });
    expect(r.dados.meses.every((m) => m.entradas === 0 && m.saidas === 0)).toBe(true);
    expect(r.dados.meses[11].mes).toBe(h.slice(0, 7));
    expect(r.dados.saidas_por_categoria).toEqual([]);
    expect(r.dados.top_clientes).toEqual([]);
    expect(r.dados.clientes_em_aberto).toEqual([]);
  });

  it("data inválida é 400", async () => {
    expect((await chamar("GET", "/api/caixa/dashboard?de=2026-02-30", { cookie: admin })).status).toBe(400);
  });
});
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `npx vitest run test/caixa-dashboard.test.js`
Expected: FAIL — `/api/caixa/dashboard` volta 404.

- [ ] **Step 3: Escrever `servidor/rotas/caixa-dashboard.js`**

```js
/**
 * rotas/caixa-dashboard.js | Números do dashboard da empresa (só o admin),
 * calculados no banco: saldo, entradas e saídas pagas no período, o que
 * vence (e o que já venceu) a receber e a pagar, os 12 meses até o fim do
 * período, saídas por categoria e os clientes (quem mais trouxe receita e
 * quem tem valor em aberto). Padrão: o mês atual.
 */
import { json } from "../http.js";
import { dataIso } from "../validar.js";
import { hojeBrasilia, periodoDoMes, mesesAte, somarDias } from "../caixa-regras.js";
import { stmtSaldo } from "../caixa-db.js";

const ADMIN = ["admin"];
const SOMA = (tipo) => `COALESCE(SUM(CASE WHEN tipo = '${tipo}' THEN valor END), 0)`;

export function registrar(add) {
  add("GET", "/api/caixa/dashboard", ADMIN, async ({ env, url }) => {
    const q = Object.fromEntries(url.searchParams);
    const hoje = hojeBrasilia();
    const mes = periodoDoMes(hoje.slice(0, 7));
    const de = dataIso(q, "de") ?? mes.de;
    const ate = dataIso(q, "ate") ?? mes.ate;
    const meses = mesesAte(ate, 12);
    const inicioMeses = `${meses[0]}-01`;
    const fimMeses = periodoDoMes(meses[11]).ate;
    const db = env.DB;

    const [saldo, periodo, abertos, porMes, categorias, top, emAberto] = await db.batch([
      stmtSaldo(env),
      db.prepare(`SELECT ${SOMA("entrada")} AS entradas, ${SOMA("saida")} AS saidas FROM caixa_lancamentos WHERE situacao = 'pago' AND pago_em BETWEEN ? AND ?`)
        .bind(de, ate),
      db.prepare(
        `SELECT tipo,
          COALESCE(SUM(CASE WHEN vencimento < ?1 THEN valor END), 0) AS vencido,
          COALESCE(SUM(CASE WHEN vencimento >= ?1 AND vencimento <= ?2 THEN valor END), 0) AS ate_7_dias,
          COALESCE(SUM(CASE WHEN vencimento >= ?1 AND vencimento <= ?3 THEN valor END), 0) AS ate_30_dias
        FROM caixa_lancamentos WHERE situacao = 'a_vencer' GROUP BY tipo`
      ).bind(hoje, somarDias(hoje, 7), somarDias(hoje, 30)),
      db.prepare(
        `SELECT substr(pago_em, 1, 7) AS mes, ${SOMA("entrada")} AS entradas, ${SOMA("saida")} AS saidas
        FROM caixa_lancamentos WHERE situacao = 'pago' AND pago_em BETWEEN ? AND ? GROUP BY mes`
      ).bind(inicioMeses, fimMeses),
      db.prepare(
        `SELECT c.nome AS categoria, SUM(l.valor) AS total
        FROM caixa_lancamentos l JOIN caixa_categorias c ON c.id = l.categoria_id
        WHERE l.tipo = 'saida' AND l.situacao = 'pago' AND l.pago_em BETWEEN ? AND ?
        GROUP BY c.id ORDER BY total DESC, c.nome`
      ).bind(de, ate),
      db.prepare(
        `SELECT cl.id AS cliente_id, cl.nome, cl.cnpj, SUM(l.valor) AS total
        FROM caixa_lancamentos l JOIN clientes cl ON cl.id = l.cliente_id
        WHERE l.tipo = 'entrada' AND l.situacao = 'pago' AND l.pago_em BETWEEN ? AND ?
        GROUP BY cl.id ORDER BY total DESC, cl.nome LIMIT 10`
      ).bind(de, ate),
      db.prepare(
        `SELECT cl.id AS cliente_id, cl.nome, cl.cnpj, SUM(l.valor) AS total, MIN(l.vencimento) AS vencimento_mais_antigo
        FROM caixa_lancamentos l JOIN clientes cl ON cl.id = l.cliente_id
        WHERE l.tipo = 'entrada' AND l.situacao = 'a_vencer'
        GROUP BY cl.id ORDER BY vencimento_mais_antigo, cl.nome LIMIT 50`
      ),
    ]);

    const p = periodo.results[0];
    const emAbertoDo = (tipo) => {
      const linha = abertos.results.find((l) => l.tipo === tipo);
      return { vencido: linha?.vencido ?? 0, ate_7_dias: linha?.ate_7_dias ?? 0, ate_30_dias: linha?.ate_30_dias ?? 0 };
    };
    const doMes = new Map(porMes.results.map((m) => [m.mes, m]));

    return json({
      de,
      ate,
      hoje,
      saldo: saldo.results[0].saldo,
      periodo: { entradas: p.entradas, saidas: p.saidas, resultado: p.entradas - p.saidas },
      a_receber: emAbertoDo("entrada"),
      a_pagar: emAbertoDo("saida"),
      meses: meses.map((m) => ({ mes: m, entradas: doMes.get(m)?.entradas ?? 0, saidas: doMes.get(m)?.saidas ?? 0 })),
      saidas_por_categoria: categorias.results,
      top_clientes: top.results,
      clientes_em_aberto: emAberto.results,
    });
  });
}
```

- [ ] **Step 4: Registrar a rota**

Em `servidor/rotas/index.js`: `import { registrar as caixaDashboard } from "./caixa-dashboard.js";` e `caixaCategorias, caixaDias, caixaLancamentos, caixaDashboard,` no fim de `registradores`.

- [ ] **Step 5: Rodar e ver passar**

Run: `npx vitest run test/caixa-dashboard.test.js`
Expected: PASS (3 testes).

- [ ] **Step 6: Matriz de permissões**

No fim de `ROTAS`: `["GET", "/api/caixa/dashboard", A],`

Run: `npm test`
Expected: PASS (suíte inteira).

- [ ] **Step 7: Commit**

```bash
git add servidor/rotas/caixa-dashboard.js servidor/rotas/index.js test/caixa-dashboard.test.js test/permissoes.test.js
git -c user.name="$(git log -1 --format=%an)" -c user.email="$(git log -1 --format=%ae)" commit -m "Cria os números do dashboard da empresa (saldo, período, a vencer, meses, categorias e clientes)

Co-Authored-By: <a linha de autoria que o seu ambiente indicar>"
```

---

### Task 6: Regras da tela do caixa e rotas do escritório (front, sem DOM)

**Files:**
- Create: `sistema/js/escritorio/caixa-regras.js`
- Modify: `sistema/js/escritorio/rotas.js:9,18` (comentário e `SIMPLES`)
- Test: `test/sistema/caixa.test.js`

**Interfaces:**
- Produces (`sistema/js/escritorio/caixa-regras.js`):
  - `ROTULO_TIPO`, `ROTULO_FORMA`, `ROTULO_SITUACAO` (objetos chave → texto)
  - `reais(centavos): string` (o mesmo texto do servidor)
  - `lerReais(texto): { ok: true, centavos: number | null } | { ok: false }`
  - `textoDoCampo(centavos | null): string` → `"1234,56"`
  - `dataBr(iso): string`
  - `acoesDoLancamento(l): { baixa, editar, estornar, excluir }` (booleanos)
  - `faixaDoDia({ hoje, dia }): { estado: "fechado"|"aberto"|"anterior"|"encerrado", texto, acao: "abrir"|"fechar"|"reabrir" }`
  - `textoDiferenca(centavos): string`
  - `ajusteDaDiferenca(diferenca): { tipo, valor } | null`
  - `periodoDoMes(mes): { de, ate }`, `rotuloMes("AAAA-MM"): "nov/26"`
  - `tetoDoEixo(maximo): number`, `escalaY({ teto, piso, topo, altura }): (valor) => y`
- Produces (rotas): `lerRotaEscritorio("#/caixa")` → `{ nome: "caixa" }`; `"#/dashboard"` → `{ nome: "dashboard" }`.

- [ ] **Step 1: Escrever o teste que falha**

`test/sistema/caixa.test.js`:

```js
/**
 * sistema/caixa.test.js | Regras da tela do caixa e do dashboard (sem DOM),
 * as rotas #/caixa e #/dashboard e o acesso só do admin.
 */
import { describe, it, expect } from "vitest";
import {
  reais, lerReais, textoDoCampo, dataBr, acoesDoLancamento, faixaDoDia, textoDiferenca, ajusteDaDiferenca,
  periodoDoMes, rotuloMes, tetoDoEixo, escalaY, ROTULO_SITUACAO,
} from "../../sistema/js/escritorio/caixa-regras.js";
import { reais as reaisDoServidor } from "../../servidor/caixa-regras.js";
import { lerRotaEscritorio } from "../../sistema/js/escritorio/rotas.js";
import { podeAbrir, telaInicial } from "../../sistema/js/escritorio/regras.js";

const TODOS = ["relatorios", "clientes", "tecnicos", "tipos", "tablets", "site"];
const ADMIN = { admin: true, modulos: TODOS };
const equipe = (modulos) => ({ admin: false, modulos });

describe("caixa: regras da tela", () => {
  it("reais igual ao do servidor", () => {
    for (const c of [0, 1, 99, 100, 150000, 123456789, -1500]) expect(reais(c)).toBe(reaisDoServidor(c));
  });

  it("lê o valor digitado em reais", () => {
    expect(lerReais("1.234,56")).toEqual({ ok: true, centavos: 123456 });
    expect(lerReais("1234,5")).toEqual({ ok: true, centavos: 123450 });
    expect(lerReais("R$ 15")).toEqual({ ok: true, centavos: 1500 });
    expect(lerReais("1.5")).toEqual({ ok: true, centavos: 150 });
    expect(lerReais("1.500")).toEqual({ ok: true, centavos: 150000 });
    expect(lerReais("0,00")).toEqual({ ok: true, centavos: 0 });
    expect(lerReais("  ")).toEqual({ ok: true, centavos: null });
    for (const ruim of ["12,345", "abc", "1,2,3", "-5", "1.23.4"]) expect(lerReais(ruim), ruim).toEqual({ ok: false });
    expect(textoDoCampo(123456)).toBe("1234,56");
    expect(textoDoCampo(5)).toBe("0,05");
    expect(textoDoCampo(null)).toBe("");
    expect(dataBr("2026-11-29")).toBe("29/11/2026");
  });

  it("ações de cada lançamento", () => {
    expect(acoesDoLancamento({ situacao: "a_vencer", travado: false })).toEqual({ baixa: true, editar: true, estornar: false, excluir: true });
    expect(acoesDoLancamento({ situacao: "pago", travado: false })).toEqual({ baixa: false, editar: true, estornar: true, excluir: false });
    expect(acoesDoLancamento({ situacao: "pago", travado: true })).toEqual({ baixa: false, editar: false, estornar: false, excluir: false });
    expect(ROTULO_SITUACAO).toEqual({ pago: "Pago", a_vencer: "A vencer", vencido: "Vencido" });
  });

  it("faixa do dia: fechado, aberto, anterior esquecido e encerrado hoje", () => {
    const hoje = "2026-11-29";
    expect(faixaDoDia({ hoje, dia: null })).toEqual({ estado: "fechado", texto: "Caixa fechado", acao: "abrir" });
    expect(faixaDoDia({ hoje, dia: { data: hoje, fechado_em: null } })).toEqual({ estado: "aberto", texto: "Caixa aberto", acao: "fechar" });
    expect(faixaDoDia({ hoje, dia: { data: "2026-11-27", fechado_em: null } })).toEqual({
      estado: "anterior", texto: "O caixa de 27/11/2026 ficou aberto. Feche aquele dia para abrir o de hoje.", acao: "fechar",
    });
    expect(faixaDoDia({ hoje, dia: { data: hoje, fechado_em: "2026-11-29T21:00:00Z" } })).toEqual({
      estado: "encerrado", texto: "O caixa de hoje já foi fechado.", acao: "reabrir",
    });
  });

  it("diferença e ajuste", () => {
    expect(textoDiferenca(0)).toBe("Sem diferença");
    expect(textoDiferenca(1050)).toBe("Sobra de R$ 10,50");
    expect(textoDiferenca(-200)).toBe("Falta de R$ 2,00");
    expect(ajusteDaDiferenca(0)).toBe(null);
    expect(ajusteDaDiferenca(500)).toEqual({ tipo: "entrada", valor: 500 });
    expect(ajusteDaDiferenca(-500)).toEqual({ tipo: "saida", valor: 500 });
  });

  it("meses e escala dos gráficos", () => {
    expect(periodoDoMes("2026-11")).toEqual({ de: "2026-11-01", ate: "2026-11-30" });
    expect(rotuloMes("2026-11")).toBe("nov/26");
    expect(rotuloMes("2027-01")).toBe("jan/27");
    expect(tetoDoEixo(0)).toBe(0);
    expect(tetoDoEixo(1)).toBe(1);
    expect(tetoDoEixo(7)).toBe(10);
    expect(tetoDoEixo(1000)).toBe(1000);
    expect(tetoDoEixo(150000)).toBe(200000);
    expect(tetoDoEixo(450000)).toBe(500000);
    const y = escalaY({ teto: 100, piso: 0, topo: 10, altura: 200 });
    expect([y(100), y(50), y(0)]).toEqual([10, 110, 210]);
    const comNegativo = escalaY({ teto: 100, piso: -100, topo: 10, altura: 200 });
    expect([comNegativo(100), comNegativo(0), comNegativo(-100)]).toEqual([10, 110, 210]);
    expect(escalaY({ teto: 0, piso: 0, topo: 10, altura: 200 })(0)).toBe(210);
  });
});

describe("caixa: rotas e acesso", () => {
  it("#/caixa e #/dashboard", () => {
    expect(lerRotaEscritorio("#/caixa")).toEqual({ nome: "caixa" });
    expect(lerRotaEscritorio("#/dashboard")).toEqual({ nome: "dashboard" });
  });

  it("só o admin abre; a equipe com todos os módulos não", () => {
    for (const nome of ["caixa", "dashboard"]) {
      expect(podeAbrir(nome, ADMIN)).toBe(true);
      expect(podeAbrir(nome, equipe(TODOS))).toBe(false);
      expect(podeAbrir(nome, null)).toBe(false);
    }
    expect(telaInicial(ADMIN)).toBe("relatorios");
  });
});
```

- [ ] **Step 2: Rodar e ver falhar**

Run: `npx vitest run test/sistema/caixa.test.js`
Expected: FAIL — `Failed to resolve import "../../sistema/js/escritorio/caixa-regras.js"`.

- [ ] **Step 3: Escrever `sistema/js/escritorio/caixa-regras.js`**

```js
/**
 * escritorio/caixa-regras.js | Regras de tela do caixa e do dashboard, sem
 * DOM (testáveis): reais ↔ texto digitado, o que a faixa do dia mostra, as
 * ações de cada lançamento, a diferença da contagem e a escala dos gráficos.
 * Dinheiro é sempre centavo inteiro, como na API.
 */

export const ROTULO_TIPO = { entrada: "Entrada", saida: "Saída" };
export const ROTULO_FORMA = { dinheiro: "Dinheiro", pix: "Pix", cartao: "Cartão", boleto: "Boleto", transferencia: "Transferência", outro: "Outro" };
export const ROTULO_SITUACAO = { pago: "Pago", a_vencer: "A vencer", vencido: "Vencido" };
const MESES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];

/** 123456 → "R$ 1.234,56"; -1500 → "-R$ 15,00". O mesmo texto do servidor (servidor/caixa-regras.js). */
export function reais(centavos) {
  const v = Math.abs(centavos);
  const inteiro = String(Math.floor(v / 100)).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return `${centavos < 0 ? "-" : ""}R$ ${inteiro},${String(v % 100).padStart(2, "0")}`;
}

/**
 * O que foi digitado no campo de valor: "1.234,56", "1234,5", "R$ 15",
 * "1.5" (ponto decimal, sem vírgula) ou "1.500" (milhar). Vazio →
 * { ok: true, centavos: null }; inválido ou negativo → { ok: false }.
 */
export function lerReais(texto) {
  let t = String(texto ?? "").replace(/R\$|\s/g, "");
  if (t === "") return { ok: true, centavos: null };
  if (t.includes(",")) t = t.replace(/\./g, "").replace(",", ".");
  else if (/^\d{1,3}(\.\d{3})+$/.test(t)) t = t.replace(/\./g, "");
  if (!/^\d+(\.\d{1,2})?$/.test(t)) return { ok: false };
  return { ok: true, centavos: Math.round(Number(t) * 100) };
}

/** Centavos → texto para pôr de volta no campo ao editar ("1234,56"). */
export const textoDoCampo = (c) => (c === null || c === undefined ? "" : `${Math.floor(c / 100)},${String(c % 100).padStart(2, "0")}`);

/** "2026-11-29" → "29/11/2026". */
export const dataBr = (iso) => (iso ? iso.split("-").reverse().join("/") : "");

/** Botões da linha. Pago num dia fechado (travado) não tem nenhum: é preciso reabrir o dia. */
export function acoesDoLancamento(l) {
  const pago = l.situacao === "pago";
  return { baixa: !pago, editar: !l.travado, estornar: pago && !l.travado, excluir: !pago };
}

/** A faixa do topo da tela Caixa, a partir de GET /api/caixa/dia ({ hoje, dia }). */
export function faixaDoDia({ hoje, dia }) {
  if (!dia) return { estado: "fechado", texto: "Caixa fechado", acao: "abrir" };
  if (!dia.fechado_em) {
    return dia.data === hoje
      ? { estado: "aberto", texto: "Caixa aberto", acao: "fechar" }
      : { estado: "anterior", texto: `O caixa de ${dataBr(dia.data)} ficou aberto. Feche aquele dia para abrir o de hoje.`, acao: "fechar" };
  }
  return { estado: "encerrado", texto: "O caixa de hoje já foi fechado.", acao: "reabrir" };
}

/** Contado − esperado em palavras. */
export function textoDiferenca(diferenca) {
  if (diferenca === 0) return "Sem diferença";
  return diferenca > 0 ? `Sobra de ${reais(diferenca)}` : `Falta de ${reais(-diferenca)}`;
}

/** O lançamento de "Ajuste de caixa" que acerta a diferença da abertura (null se não houver). */
export function ajusteDaDiferenca(diferenca) {
  if (diferenca === 0) return null;
  return diferenca > 0 ? { tipo: "entrada", valor: diferenca } : { tipo: "saida", valor: -diferenca };
}

/** "2026-11" → { de: "2026-11-01", ate: "2026-11-30" }. */
export function periodoDoMes(mes) {
  const [ano, m] = mes.split("-").map(Number);
  const ultimo = new Date(Date.UTC(ano, m, 0)).getUTCDate();
  return { de: `${mes}-01`, ate: `${mes}-${String(ultimo).padStart(2, "0")}` };
}

/** "2026-11" → "nov/26". */
export function rotuloMes(mes) {
  const [ano, m] = mes.split("-");
  return `${MESES[Number(m) - 1]}/${ano.slice(2)}`;
}

/** Topo do eixo: o maior valor arredondado para cima em 1, 2 ou 5 × 10ⁿ. 0 → 0. */
export function tetoDoEixo(maximo) {
  if (maximo <= 0) return 0;
  let potencia = 1;
  while (potencia * 10 <= maximo) potencia *= 10;
  return [1, 2, 5, 10].map((f) => f * potencia).find((v) => v >= maximo);
}

/**
 * Converte um valor na coordenada y do SVG: `teto` fica em `topo`, `piso`
 * (zero ou negativo) em `topo + altura`. Sem faixa (tudo zero), tudo vai
 * para a base.
 */
export function escalaY({ teto, piso = 0, topo = 0, altura }) {
  const faixa = teto - piso;
  return (valor) => topo + (faixa > 0 ? ((teto - valor) / faixa) * altura : altura);
}
```

- [ ] **Step 4: Rotas `#/caixa` e `#/dashboard`**

Em `sistema/js/escritorio/rotas.js`, trocar a linha do comentário

```js
 *   #/tecnicos  #/tipos  #/tipos/2 (editor de checklist)  #/tablets  #/usuarios  #/site
```

por

```js
 *   #/tecnicos  #/tipos  #/tipos/2 (editor de checklist)  #/tablets  #/usuarios  #/site
 *   #/caixa  #/dashboard      (só o admin)
```

e a constante

```js
const SIMPLES = ["tecnicos", "tipos", "tablets", "usuarios", "site"];
```

por

```js
const SIMPLES = ["tecnicos", "tipos", "tablets", "usuarios", "site", "caixa", "dashboard"];
```

`regras.js` **não muda**: `caixa` e `dashboard` ficam fora de `MODULO_DA_TELA`, e por isso só o admin abre (a regra que já existe).

- [ ] **Step 5: Rodar e ver passar**

Run: `npx vitest run test/sistema/caixa.test.js test/sistema/escritorio.test.js`
Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add sistema/js/escritorio/caixa-regras.js sistema/js/escritorio/rotas.js test/sistema/caixa.test.js
git -c user.name="$(git log -1 --format=%an)" -c user.email="$(git log -1 --format=%ae)" commit -m "Cria as regras de tela do caixa e as rotas #/caixa e #/dashboard

Co-Authored-By: <a linha de autoria que o seu ambiente indicar>"
```

---

### Task 7: Tela Caixa

**Files:**
- Create: `sistema/js/escritorio/caixa-form.js`
- Create: `sistema/js/escritorio/caixa-abas.js`
- Create: `sistema/js/escritorio/caixa.js`
- Modify: `sistema/js/escritorio/app.js` (import, `MENU`, `tela()`)
- Modify: `sistema/css/escritorio.css` (bloco novo "Caixa e dashboard")
- Modify: `.claude/launch.json` (servidor local do sistema, para conferir)

**Interfaces:**
- Consumes: Task 6 (`caixa-regras.js`); API das Tasks 2–4; `api`, `avisar` (`servicos.js`); `useCarga`, `Carregando`, `ErroCarga` (`componentes.js`); `Pagina`, `Formulario` (`ui.js`); `query` (`api.js`); `hojeBrasilia`, `dataHora` (`formato.js`).
- Produces:
  - `caixa-form.js`: `BuscaCliente({ id, rotulo, cliente, aoEscolher })`, `FormLancamento({ inicial, categorias, podePagar, aoSalvar, aoCancelar })`
  - `caixa-abas.js`: `Paginas({ pagina, total, porPagina, aoMudar })`, `AbaDias({ aoMudar })`, `AbaCategorias({ categorias })`
  - `caixa.js`: `TelaCaixa()`
  - Textos que o E2E usa: botões "Abrir o dia", "Fechar o dia", "Abrir", "Fechar", "+ Entrada", "+ Saída", "Salvar", "Editar", "Estornar"; campo "Valor contado no caixa (R$)"; formulário com título "Nova entrada" e campos "Descrição", "Valor (R$)", "Categoria", "Cliente (opcional)", "Já pago (entra no caixa de hoje)"; `.cx-faixa`, `.cx-resultado`.

Esta task não tem teste automático próprio (o projeto testa regras sem DOM, que já estão na Task 6, e telas pelo E2E, na Task 9). A verificação é a suíte, o build e a conferência no navegador (Steps 7–9).

- [ ] **Step 1: Escrever `sistema/js/escritorio/caixa-form.js`**

```js
/**
 * escritorio/caixa-form.js | Formulário de entrada ou saída do caixa e a
 * busca de cliente no cadastro (só leitura: o caixa guarda o id do cliente).
 */
import { html, useState, useEffect, useRef } from "../preact.js";
import { api } from "../servicos.js";
import { query } from "../api.js";
import { hojeBrasilia } from "../formato.js";
import { lerReais, textoDoCampo, ROTULO_TIPO, ROTULO_FORMA } from "./caixa-regras.js";

const ROTULO_CAMPO = {
  tipo: "Tipo", descricao: "Descrição", valor: "Valor", categoria_id: "Categoria", cliente_id: "Cliente",
  forma: "Forma de pagamento", vencimento: "Vencimento", observacao: "Observação", pago: "Já pago",
};

const textoDoCliente = (c) => `${c.nome}${c.cnpj ? ` · ${c.cnpj}` : ""}`;

/**
 * Busca no cadastro de clientes (nome ou CNPJ, a partir de 2 letras). Com
 * um cliente escolhido, mostra ele e um ✕ para tirar.
 */
export function BuscaCliente({ id, rotulo = "Cliente (opcional)", cliente, aoEscolher }) {
  const [texto, setTexto] = useState("");
  const [achados, setAchados] = useState([]);
  const ultima = useRef(0);

  useEffect(() => {
    const t = texto.trim();
    if (t.length < 2) {
      setAchados([]);
      return undefined;
    }
    const n = ++ultima.current;
    const espera = setTimeout(() => {
      api.get(`/api/clientes${query({ q: t })}`).then(
        (d) => n === ultima.current && setAchados(d.clientes.slice(0, 8)), // resposta atrasada não sobrescreve
        () => {}
      );
    }, 300);
    return () => clearTimeout(espera);
  }, [texto]);

  if (cliente) {
    return html`<div class="campo"><span class="campo-rotulo">${rotulo}</span>
      <p class="e-chip">${textoDoCliente(cliente)} <button type="button" class="botao-link" aria-label="Tirar o cliente" onClick=${() => aoEscolher(null)}>✕</button></p>
    </div>`;
  }
  return html`<div class="campo cx-busca">
    <label class="campo-rotulo" for=${id}>${rotulo}</label>
    <input id=${id} class="entrada" type="search" placeholder="Nome ou CNPJ" autocomplete="off" value=${texto} onInput=${(e) => setTexto(e.currentTarget.value)} />
    ${achados.length > 0 &&
    html`<ul class="cx-achados">${achados.map(
      (c) => html`<li key=${c.id}><button type="button" class="botao-link" onClick=${() => {
        aoEscolher({ id: c.id, nome: c.nome, cnpj: c.cnpj });
        setTexto("");
        setAchados([]);
      }}>${textoDoCliente(c)}</button></li>`
    )}</ul>`}
  </div>`;
}

/**
 * Entrada ou saída nova (inicial = { tipo }) ou edição de um lançamento.
 * Já pago: valor e tipo ficam travados (estorne antes). "Já pago" só
 * aparece ao criar e só liga com o caixa de hoje aberto (podePagar).
 * aoSalvar(corpo) devolve uma promessa; se falhar, o motivo aparece aqui.
 */
export function FormLancamento({ inicial, categorias, podePagar, aoSalvar, aoCancelar }) {
  const novo = !inicial.id;
  const pago = inicial.situacao === "pago";
  const [v, setV] = useState({
    tipo: inicial.tipo,
    descricao: inicial.descricao ?? "",
    valor: textoDoCampo(inicial.valor),
    categoria_id: inicial.categoria_id ? String(inicial.categoria_id) : "",
    cliente: inicial.cliente_id ? { id: inicial.cliente_id, nome: inicial.cliente_nome, cnpj: inicial.cliente_cnpj } : null,
    forma: inicial.forma ?? "",
    vencimento: inicial.vencimento ?? hojeBrasilia(),
    observacao: inicial.observacao ?? "",
    pago: false,
  });
  const [erro, setErro] = useState(null);
  const [enviando, setEnviando] = useState(false);
  const mudar = (campo) => (e) => setV({ ...v, [campo]: e.currentTarget.type === "checkbox" ? e.currentTarget.checked : e.currentTarget.value });
  const opcoes = categorias.filter((c) => c.tipo === v.tipo && (c.ativo || c.id === inicial.categoria_id));

  async function enviar(e) {
    e.preventDefault();
    setErro(null);
    const valor = lerReais(v.valor);
    if (!valor.ok || !valor.centavos) return setErro("Valor: use o formato 1.234,56 (maior que zero).");
    if (!v.categoria_id) return setErro("Categoria: escolha uma.");
    const corpo = {
      descricao: v.descricao,
      categoria_id: Number(v.categoria_id),
      cliente_id: v.cliente?.id ?? null,
      forma: v.forma || null,
      vencimento: v.vencimento,
      observacao: v.observacao,
    };
    if (!pago) Object.assign(corpo, { tipo: v.tipo, valor: valor.centavos });
    if (novo) corpo.pago = v.pago;
    setEnviando(true);
    try {
      await aoSalvar(corpo);
    } catch (er) {
      setErro(er.campos ? Object.entries(er.campos).map(([c, m]) => `${ROTULO_CAMPO[c] ?? c}: ${m}`).join("; ") : er.message);
    }
    setEnviando(false);
  }

  return html`<form class="e-form" onSubmit=${enviar}>
    <h2 class="e-subtitulo">${novo ? `Nova ${ROTULO_TIPO[v.tipo].toLowerCase()}` : "Editar lançamento"}</h2>
    ${!novo &&
    html`<label class="campo"><span class="campo-rotulo">Tipo</span>
      <select class="entrada" value=${v.tipo} disabled=${pago} onChange=${(e) => setV({ ...v, tipo: e.currentTarget.value, categoria_id: "" })}>
        <option value="entrada">Entrada</option><option value="saida">Saída</option>
      </select></label>`}
    <label class="campo"><span class="campo-rotulo">Descrição *</span>
      <input class="entrada" required maxlength="120" value=${v.descricao} onInput=${mudar("descricao")} /></label>
    <label class="campo"><span class="campo-rotulo">Valor (R$) *</span>
      <input class="entrada" inputmode="decimal" autocomplete="off" required disabled=${pago} placeholder="1.234,56" value=${v.valor} onInput=${mudar("valor")} /></label>
    ${pago && html`<p class="dica">Já pago: para mudar o valor ou o tipo, estorne antes.</p>`}
    <label class="campo"><span class="campo-rotulo">Categoria *</span>
      <select class="entrada" required value=${v.categoria_id} onChange=${mudar("categoria_id")}>
        <option value="">Escolha…</option>
        ${opcoes.map((c) => html`<option key=${c.id} value=${String(c.id)}>${c.nome}${c.ativo ? "" : " (desativada)"}</option>`)}
      </select></label>
    <${BuscaCliente} id="cx-form-cliente" cliente=${v.cliente} aoEscolher=${(cliente) => setV({ ...v, cliente })} />
    <label class="campo"><span class="campo-rotulo">Forma de pagamento</span>
      <select class="entrada" value=${v.forma} onChange=${mudar("forma")}>
        <option value="">—</option>
        ${Object.entries(ROTULO_FORMA).map(([valor, rotulo]) => html`<option value=${valor}>${rotulo}</option>`)}
      </select></label>
    <label class="campo"><span class="campo-rotulo">Vencimento *</span>
      <input class="entrada" type="date" required value=${v.vencimento} onInput=${mudar("vencimento")} /></label>
    ${novo &&
    html`<label class="e-permissao"><input type="checkbox" checked=${v.pago} disabled=${!podePagar} onChange=${mudar("pago")} /> Já pago (entra no caixa de hoje)</label>
      ${!podePagar && html`<p class="dica">Para lançar já pago, abra o caixa de hoje.</p>`}`}
    <label class="campo"><span class="campo-rotulo">Observação</span>
      <textarea class="entrada" rows="2" maxlength="500" value=${v.observacao} onInput=${mudar("observacao")}></textarea></label>
    ${erro && html`<p class="erro" role="alert">${erro}</p>`}
    <div class="acoes">
      <button type="button" class="botao" onClick=${aoCancelar}>Cancelar</button>
      <button class="botao botao-principal" disabled=${enviando}>${enviando ? "Salvando…" : "Salvar"}</button>
    </div>
  </form>`;
}
```

- [ ] **Step 2: Escrever `sistema/js/escritorio/caixa-abas.js`**

```js
/**
 * escritorio/caixa-abas.js | Abas Dias (histórico de aberturas e
 * fechamentos, com Reabrir no mais recente) e Categorias (criar, renomear,
 * ativar e desativar) da tela Caixa, e a paginação por botões.
 */
import { html, useState } from "../preact.js";
import { api, avisar } from "../servicos.js";
import { dataHora } from "../formato.js";
import { useCarga, Carregando, ErroCarga } from "../componentes.js";
import { Formulario } from "./ui.js";
import { reais, dataBr, textoDiferenca, ROTULO_TIPO } from "./caixa-regras.js";

/** "Página 2 de 5" com Anterior/Próxima (a página fica no estado da tela, não no endereço). */
export function Paginas({ pagina, total, porPagina, aoMudar }) {
  const paginas = Math.max(1, Math.ceil(total / porPagina));
  if (paginas === 1) return null;
  return html`<nav class="cx-paginas" aria-label="Páginas">
    <button type="button" class="botao botao-pequeno" disabled=${pagina <= 1} onClick=${() => aoMudar(pagina - 1)}>‹ Anterior</button>
    <span>Página ${pagina} de ${paginas} · ${total} no total</span>
    <button type="button" class="botao botao-pequeno" disabled=${pagina >= paginas} onClick=${() => aoMudar(pagina + 1)}>Próxima ›</button>
  </nav>`;
}

export function AbaDias({ aoMudar }) {
  const [pagina, setPagina] = useState(1);
  const { dados, erro, carregando, recarregar } = useCarga(() => api.get(`/api/caixa/dias?pagina=${pagina}`), [pagina]);

  async function reabrir(dia) {
    if (!confirm(`Reabrir o caixa de ${dataBr(dia.data)}? Fica registrado.`)) return;
    try {
      await api.post(`/api/caixa/dias/${dia.id}/reabrir`);
      avisar("Dia reaberto.", "ok");
    } catch (e) {
      avisar(e.message, "erro");
    }
    recarregar();
    aoMudar();
  }

  return html`<div>
    ${erro && html`<${ErroCarga} erro=${erro} tentarDeNovo=${recarregar} />`}
    ${carregando && !dados && html`<${Carregando} />`}
    ${dados && dados.dias.length === 0 && html`<p class="vazio">O caixa ainda não foi aberto nenhuma vez.</p>`}
    ${dados &&
    dados.dias.length > 0 &&
    html`<table class="e-tabela">
      <thead><tr><th>Dia</th><th>Abertura</th><th>Fechamento</th><th>Quem</th><th></th></tr></thead>
      <tbody>${dados.dias.map(
        (d, i) => html`<tr key=${d.id}>
          <td data-rotulo="Dia">${dataBr(d.data)}${d.reaberturas > 0 && html`<span class="cx-nota">Reaberto ${d.reaberturas}×</span>`}</td>
          <td data-rotulo="Abertura">${reais(d.abertura_contado)}<span class="cx-nota">${textoDiferenca(d.abertura_diferenca)}</span></td>
          <td data-rotulo="Fechamento">${d.fechado_em
            ? html`${reais(d.fechamento_contado)}<span class="cx-nota">esperado ${reais(d.fechamento_esperado)} · ${textoDiferenca(d.fechamento_diferenca)}</span>`
            : "Aberto"}</td>
          <td data-rotulo="Quem">${d.aberto_por_nome}${d.fechado_por_nome && d.fechado_por_nome !== d.aberto_por_nome ? ` / ${d.fechado_por_nome}` : ""}
            <span class="cx-nota">${dataHora(d.aberto_em)}${d.fechado_em ? ` → ${dataHora(d.fechado_em)}` : ""}</span></td>
          <td class="e-acoes-linha">${pagina === 1 && i === 0 && d.fechado_em && html`<button class="botao botao-pequeno" onClick=${() => reabrir(d)}>Reabrir</button>`}</td>
        </tr>`
      )}</tbody>
    </table>
    <${Paginas} pagina=${pagina} total=${dados.total} porPagina=${dados.por_pagina} aoMudar=${setPagina} />`}
  </div>`;
}

/** categorias: o resultado de useCarga(GET /api/caixa/categorias), compartilhado com a tela. */
export function AbaCategorias({ categorias }) {
  const [editando, setEditando] = useState(null); // null | "nova" | categoria
  const { dados, erro, carregando, recarregar } = categorias;

  async function salvar(valores) {
    if (editando === "nova") await api.post("/api/caixa/categorias", { nome: valores.nome, tipo: valores.tipo });
    else await api.patch(`/api/caixa/categorias/${editando.id}`, { nome: valores.nome });
    avisar("Categoria salva.", "ok");
    setEditando(null);
    recarregar();
  }

  async function alternar(c) {
    try {
      await api.patch(`/api/caixa/categorias/${c.id}`, { ativo: !c.ativo });
      avisar(c.ativo ? "Categoria desativada." : "Categoria ativada.", "ok");
    } catch (e) {
      avisar(e.message, "erro");
    }
    recarregar();
  }

  const nome = { nome: "nome", rotulo: "Nome", obrigatorio: true, max: 60 };
  const campos = editando === "nova" ? [nome, { nome: "tipo", rotulo: "Tipo", tipo: "select", opcoes: [["entrada", "Entrada"], ["saida", "Saída"]] }] : [nome];

  return html`<div>
    <p class="dica">Desativar esconde a categoria dos lançamentos novos; os antigos continuam com ela.</p>
    ${editando === null && html`<p><button class="botao botao-principal" onClick=${() => setEditando("nova")}>+ Nova categoria</button></p>`}
    ${editando !== null &&
    html`<div class="e-cartao"><${Formulario} key=${editando === "nova" ? "nova" : editando.id} campos=${campos}
      inicial=${editando === "nova" ? { tipo: "entrada" } : editando} aoSalvar=${salvar} aoCancelar=${() => setEditando(null)} /></div>`}
    ${erro && html`<${ErroCarga} erro=${erro} tentarDeNovo=${recarregar} />`}
    ${carregando && !dados && html`<${Carregando} />`}
    ${dados &&
    html`<table class="e-tabela">
      <thead><tr><th>Nome</th><th>Tipo</th><th>Situação</th><th></th></tr></thead>
      <tbody>${dados.map(
        (c) => html`<tr key=${c.id} class=${c.ativo ? "" : "e-inativo"}>
          <td data-rotulo="Nome">${c.nome}</td>
          <td data-rotulo="Tipo">${ROTULO_TIPO[c.tipo]}</td>
          <td data-rotulo="Situação">${c.ativo ? "Ativa" : "Desativada"}</td>
          <td class="e-acoes-linha">
            <button class="botao botao-pequeno" onClick=${() => setEditando(c)}>Renomear</button>
            <button class="botao botao-pequeno" onClick=${() => alternar(c)}>${c.ativo ? "Desativar" : "Ativar"}</button>
          </td>
        </tr>`
      )}</tbody>
    </table>`}
  </div>`;
}
```

- [ ] **Step 3: Escrever `sistema/js/escritorio/caixa.js`**

```js
/**
 * escritorio/caixa.js | Caixa da empresa (só o admin): a faixa do dia
 * (abrir, fechar ou reabrir, com o dinheiro contado e a diferença), os
 * lançamentos com filtros e totais, e as abas Dias e Categorias. O servidor
 * barra (403) quem não é admin; o menu só esconde.
 */
import { html, useState } from "../preact.js";
import { api, avisar } from "../servicos.js";
import { query } from "../api.js";
import { hojeBrasilia, dataHora } from "../formato.js";
import { useCarga, Carregando, ErroCarga } from "../componentes.js";
import { Pagina } from "./ui.js";
import { FormLancamento, BuscaCliente } from "./caixa-form.js";
import { AbaDias, AbaCategorias, Paginas } from "./caixa-abas.js";
import {
  reais, lerReais, dataBr, faixaDoDia, textoDiferenca, acoesDoLancamento, ajusteDaDiferenca, periodoDoMes,
  ROTULO_SITUACAO, ROTULO_FORMA,
} from "./caixa-regras.js";

const ABAS = [["lancamentos", "Lançamentos"], ["dias", "Dias"], ["categorias", "Categorias"]];

export function TelaCaixa() {
  const [aba, setAba] = useState("lancamentos");
  // versao: muda quando o dia abre, fecha ou reabre (ou entra um ajuste), para a lista recarregar (o "travado" muda).
  const [versao, setVersao] = useState(0);
  const dia = useCarga(() => api.get("/api/caixa/dia"), []);
  const categorias = useCarga(() => api.get("/api/caixa/categorias"), []);
  const diaMudou = () => {
    dia.recarregar();
    setVersao((n) => n + 1);
  };
  const podePagar = dia.dados ? faixaDoDia(dia.dados).estado === "aberto" : false;

  return html`<${Pagina} titulo="Caixa">
    ${dia.erro && html`<${ErroCarga} erro=${dia.erro} tentarDeNovo=${dia.recarregar} />`}
    ${dia.carregando && !dia.dados && html`<${Carregando} />`}
    ${dia.dados && html`<${FaixaDoDia} estado=${dia.dados} categorias=${categorias.dados ?? []} aoMudar=${diaMudou} />`}
    <div class="e-abas" role="tablist" aria-label="Partes do caixa">
      ${ABAS.map(
        ([chave, rotulo]) => html`<button type="button" role="tab" key=${chave} aria-selected=${aba === chave}
          class=${`e-aba ${aba === chave ? "e-aba-atual" : ""}`} onClick=${() => setAba(chave)}>${rotulo}</button>`
      )}
    </div>
    ${aba === "lancamentos" && html`<${Lancamentos} categorias=${categorias.dados ?? []} podePagar=${podePagar} versao=${versao} aoMudarSaldo=${dia.recarregar} />`}
    ${aba === "dias" && html`<${AbaDias} aoMudar=${diaMudou} />`}
    ${aba === "categorias" && html`<${AbaCategorias} categorias=${categorias} />`}
  <//>`;
}

function FaixaDoDia({ estado, categorias, aoMudar }) {
  const faixa = faixaDoDia(estado);
  const [contando, setContando] = useState(false);
  const [texto, setTexto] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [resultado, setResultado] = useState(null); // { titulo, diferenca, ajuste }

  async function confirmar(e) {
    e.preventDefault();
    const lido = lerReais(texto);
    if (!lido.ok || lido.centavos === null) return avisar("Informe o valor contado, como 1.234,56.", "erro");
    const abrindo = faixa.acao === "abrir";
    setEnviando(true);
    try {
      const d = await api.post(`/api/caixa/dia/${abrindo ? "abrir" : "fechar"}`, { contado: lido.centavos });
      const diferenca = abrindo ? d.abertura_diferenca : d.fechamento_diferenca;
      setResultado({ titulo: abrindo ? "Caixa aberto." : `Caixa de ${dataBr(d.data)} fechado.`, diferenca, ajuste: abrindo ? ajusteDaDiferenca(diferenca) : null });
      setContando(false);
      setTexto("");
      aoMudar();
    } catch (er) {
      avisar(er.message, "erro");
    }
    setEnviando(false);
  }

  async function reabrir() {
    if (!confirm("Reabrir o caixa de hoje? Fica registrado.")) return;
    try {
      await api.post(`/api/caixa/dias/${estado.dia.id}/reabrir`);
      avisar("Dia reaberto.", "ok");
      setResultado(null);
      aoMudar();
    } catch (er) {
      avisar(er.message, "erro");
    }
  }

  async function lancarAjuste() {
    const { tipo, valor } = resultado.ajuste;
    const categoria = categorias.find((c) => c.tipo === tipo && c.nome === "Ajuste de caixa" && c.ativo);
    if (!categoria) return avisar('Crie ou ative a categoria "Ajuste de caixa" para lançar o ajuste.', "erro");
    try {
      await api.post("/api/caixa/lancamentos", { tipo, descricao: "Ajuste na abertura do caixa", valor, categoria_id: categoria.id, forma: "dinheiro", pago: true });
      avisar("Ajuste lançado.", "ok");
      setResultado(null);
      aoMudar();
    } catch (er) {
      avisar(er.message, "erro");
    }
  }

  const abrindo = faixa.acao === "abrir";
  return html`<div class=${`e-cartao cx-faixa cx-faixa-${faixa.estado}`}>
    <div class="cx-faixa-linha">
      <p class="cx-faixa-texto"><b>${faixa.texto}</b>${faixa.estado === "aberto" && ` desde ${dataHora(estado.dia.aberto_em).slice(11)}`} · Saldo do caixa: <b>${reais(estado.saldo)}</b></p>
      ${!contando && faixa.acao !== "reabrir" && html`<button class="botao botao-principal" onClick=${() => setContando(true)}>${abrindo ? "Abrir o dia" : "Fechar o dia"}</button>`}
      ${faixa.acao === "reabrir" && html`<button class="botao" onClick=${reabrir}>Reabrir o dia</button>`}
    </div>
    ${contando &&
    html`<form class="cx-contagem" onSubmit=${confirmar}>
      <label class="campo"><span class="campo-rotulo">Valor contado no caixa (R$)</span>
        <input class="entrada" inputmode="decimal" autocomplete="off" placeholder="1.234,56" value=${texto} onInput=${(e) => setTexto(e.currentTarget.value)} /></label>
      <div class="acoes">
        <button type="button" class="botao" onClick=${() => setContando(false)}>Cancelar</button>
        <button class="botao botao-principal" disabled=${enviando}>${abrindo ? "Abrir" : "Fechar"}</button>
      </div>
    </form>`}
    ${resultado &&
    html`<p class="cx-resultado" role="status">${resultado.titulo} ${textoDiferenca(resultado.diferenca)}.
      ${resultado.ajuste && html` <button class="botao botao-pequeno" onClick=${lancarAjuste}>Lançar ajuste de ${reais(resultado.ajuste.valor)}</button>`}</p>`}
  </div>`;
}

function Lancamentos({ categorias, podePagar, versao, aoMudarSaldo }) {
  const inicial = { ...periodoDoMes(hojeBrasilia().slice(0, 7)), tipo: "", situacao: "", categoria: "", cliente: null };
  const [form, setForm] = useState(inicial);
  const [filtros, setFiltros] = useState(inicial);
  const [pagina, setPagina] = useState(1);
  const [editando, setEditando] = useState(null); // null | { tipo } (novo) | lançamento
  const busca = { de: filtros.de, ate: filtros.ate, tipo: filtros.tipo, situacao: filtros.situacao, categoria: filtros.categoria, cliente: filtros.cliente?.id, pagina };
  const lista = useCarga(() => api.get(`/api/caixa/lancamentos${query(busca)}`), [JSON.stringify(busca), versao]);

  const atualizar = () => {
    lista.recarregar();
    aoMudarSaldo();
  };
  async function fazer(acao, aviso) {
    try {
      await acao();
      avisar(aviso, "ok");
    } catch (e) {
      avisar(e.message, "erro");
    }
    atualizar();
  }
  async function salvar(corpo) {
    if (editando.id) await api.patch(`/api/caixa/lancamentos/${editando.id}`, corpo);
    else await api.post("/api/caixa/lancamentos", corpo);
    avisar("Lançamento salvo.", "ok");
    setEditando(null);
    atualizar();
  }

  const mudar = (campo) => (e) => setForm({ ...form, [campo]: e.currentTarget.value });
  function filtrar(e) {
    e.preventDefault();
    setFiltros(form);
    setPagina(1);
  }
  function limpar() {
    setForm(inicial);
    setFiltros(inicial);
    setPagina(1);
  }

  const { dados } = lista;
  return html`<div>
    ${editando === null &&
    html`<div class="acoes cx-novos">
      <button class="botao botao-principal" onClick=${() => setEditando({ tipo: "entrada" })}>+ Entrada</button>
      <button class="botao" onClick=${() => setEditando({ tipo: "saida" })}>+ Saída</button>
    </div>`}
    ${editando !== null &&
    html`<div class="e-cartao"><${FormLancamento} key=${editando.id ?? `novo-${editando.tipo}`} inicial=${editando} categorias=${categorias}
      podePagar=${podePagar} aoSalvar=${salvar} aoCancelar=${() => setEditando(null)} /></div>`}
    <form class="e-filtros" onSubmit=${filtrar}>
      <label class="campo"><span class="campo-rotulo">De</span><input class="entrada" type="date" value=${form.de} onInput=${mudar("de")} /></label>
      <label class="campo"><span class="campo-rotulo">Até</span><input class="entrada" type="date" value=${form.ate} onInput=${mudar("ate")} /></label>
      <label class="campo"><span class="campo-rotulo">Tipo</span>
        <select class="entrada" value=${form.tipo} onChange=${mudar("tipo")}><option value="">Todos</option><option value="entrada">Entradas</option><option value="saida">Saídas</option></select></label>
      <label class="campo"><span class="campo-rotulo">Situação</span>
        <select class="entrada" value=${form.situacao} onChange=${mudar("situacao")}>
          <option value="">Todas</option>${Object.entries(ROTULO_SITUACAO).map(([v, r]) => html`<option value=${v}>${r}</option>`)}
        </select></label>
      <label class="campo"><span class="campo-rotulo">Categoria</span>
        <select class="entrada" value=${form.categoria} onChange=${mudar("categoria")}>
          <option value="">Todas</option>${categorias.filter((c) => !form.tipo || c.tipo === form.tipo).map((c) => html`<option value=${String(c.id)}>${c.nome} (${c.tipo === "entrada" ? "entrada" : "saída"})</option>`)}
        </select></label>
      <${BuscaCliente} id="cx-filtro-cliente" rotulo="Cliente" cliente=${form.cliente} aoEscolher=${(cliente) => setForm({ ...form, cliente })} />
      <div class="acoes">
        <button class="botao botao-principal">Filtrar</button>
        <button type="button" class="botao" onClick=${limpar}>Limpar</button>
      </div>
    </form>
    ${lista.erro && html`<${ErroCarga} erro=${lista.erro} tentarDeNovo=${lista.recarregar} />`}
    ${lista.carregando && !dados && html`<${Carregando} />`}
    ${dados && dados.lancamentos.length === 0 && html`<p class="vazio">Nenhum lançamento neste período.</p>`}
    ${dados &&
    dados.lancamentos.length > 0 &&
    html`<table class="e-tabela">
      <thead><tr><th>Data</th><th>Descrição</th><th>Categoria</th><th>Situação</th><th class="cx-valor">Valor</th><th></th></tr></thead>
      <tbody>${dados.lancamentos.map((l) => {
        const a = acoesDoLancamento(l);
        return html`<tr key=${l.id}>
          <td data-rotulo="Data">${dataBr(l.pago_em ?? l.vencimento)}${!l.pago_em && html`<span class="cx-nota">vencimento</span>`}</td>
          <td data-rotulo="Descrição">${l.descricao}${l.cliente_nome && html`<span class="cx-nota">${l.cliente_nome}${l.cliente_cnpj ? ` · ${l.cliente_cnpj}` : ""}</span>`}</td>
          <td data-rotulo="Categoria">${l.categoria_nome}${l.forma && html`<span class="cx-nota">${ROTULO_FORMA[l.forma]}</span>`}</td>
          <td data-rotulo="Situação"><span class=${`e-status cx-situacao-${l.situacao_visivel}`}>${ROTULO_SITUACAO[l.situacao_visivel]}</span>${l.travado && html`<span class="cx-nota">dia fechado</span>`}</td>
          <td data-rotulo="Valor" class=${`cx-valor cx-${l.tipo}`}>${l.tipo === "saida" ? "− " : "+ "}${reais(l.valor)}</td>
          <td class="e-acoes-linha">
            ${a.baixa &&
            html`<button class="botao botao-pequeno" disabled=${!podePagar} title=${podePagar ? undefined : "Abra o caixa de hoje para dar baixa"}
              onClick=${() => fazer(() => api.post(`/api/caixa/lancamentos/${l.id}/baixa`), "Baixa registrada.")}>Dar baixa</button>`}
            ${a.editar && html`<button class="botao botao-pequeno" onClick=${() => setEditando(l)}>Editar</button>`}
            ${a.estornar &&
            html`<button class="botao botao-pequeno" onClick=${() =>
              confirm("Estornar? O lançamento volta para a vencer e sai do saldo.") && fazer(() => api.post(`/api/caixa/lancamentos/${l.id}/estorno`), "Lançamento estornado.")}>Estornar</button>`}
            ${a.excluir &&
            html`<button class="botao botao-pequeno" onClick=${() =>
              confirm(`Excluir "${l.descricao}"?`) && fazer(() => api.del(`/api/caixa/lancamentos/${l.id}`), "Lançamento excluído.")}>Excluir</button>`}
          </td>
        </tr>`;
      })}</tbody>
    </table>
    <p class="cx-totais">
      <span class="cx-entrada">Entradas ${reais(dados.totais.entradas)}</span>
      <span class="cx-saida">Saídas ${reais(dados.totais.saidas)}</span>
      <span>Resultado ${reais(dados.totais.entradas - dados.totais.saidas)}</span>
    </p>
    <${Paginas} pagina=${pagina} total=${dados.total} porPagina=${dados.por_pagina} aoMudar=${setPagina} />`}
  </div>`;
}
```

- [ ] **Step 4: Ligar a tela no app do escritório**

Em `sistema/js/escritorio/app.js`:

1. No comentário do topo, depois de "No endereço vazio abre a tela inicial (…)", acrescentar a linha: ` * Caixa e Dashboard aparecem só para o admin (ficam fora de MODULO_DA_TELA).`
2. Depois de `import { TelaSite } from "./site.js";`: `import { TelaCaixa } from "./caixa.js";`
3. Em `MENU`, depois de `["relatorios", "Relatórios"],`: `["caixa", "Caixa"],` (o Dashboard entra na Task 8, entre os dois).
4. Em `tela()`, antes de `default:`:

```js
    case "caixa":
      return html`<${TelaCaixa} />`;
```

Se o plano do celular já entrou e `MENU`/`tela()` mudaram de forma, mantenha a forma nova e só acrescente o item e o `case`.

- [ ] **Step 5: CSS do caixa**

Em `sistema/css/escritorio.css`, depois da regra `.e-permissao` (linha ~218) e **antes** de qualquer `@media` do fim do arquivo:

```css
/* Caixa e dashboard (só o admin) */
.cx-faixa-linha { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 12px; }
.cx-faixa-texto { margin: 0; }
.cx-faixa-aberto { border-color: var(--primaria); }
.cx-faixa-anterior { border-color: var(--alerta-borda); background: var(--alerta-fundo); }
.cx-contagem { display: flex; flex-wrap: wrap; align-items: flex-end; gap: 12px; margin-top: 12px; }
.cx-resultado { margin: 12px 0 0; }
.cx-novos { margin-bottom: 16px; }
.cx-nota { display: block; color: var(--texto-2); font-size: 14px; }
.cx-valor { text-align: right; white-space: nowrap; font-variant-numeric: tabular-nums; }
.cx-entrada { color: var(--ok); }
.cx-saida { color: var(--perigo); }
.cx-situacao-pago { background: var(--primaria-suave); color: var(--primaria-escura); }
.cx-situacao-a_vencer { background: var(--info-fundo); color: var(--info-texto); }
.cx-situacao-vencido { background: var(--alerta-fundo); color: var(--perigo); }
.cx-busca { position: relative; }
.cx-achados { list-style: none; margin: 4px 0 0; padding: 4px 12px; border: 1px solid var(--borda); border-radius: var(--raio); background: var(--fundo); }
.cx-totais { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 8px 24px; font: 600 18px var(--font-cond); }
.cx-paginas { display: flex; flex-wrap: wrap; align-items: center; justify-content: center; gap: 12px; color: var(--texto-2); }
```

- [ ] **Step 6: Servidor local para conferir**

Em `.claude/launch.json`, acrescentar à lista `configurations`:

```json
    {
      "name": "sistema",
      "runtimeExecutable": "npm",
      "runtimeArgs": ["run", "sistema:dev"],
      "port": 8788
    }
```

- [ ] **Step 7: Suíte**

Run: `npm test`
Expected: PASS.

- [ ] **Step 8: Banco local e servidor**

Run: `npm run sistema:migrar-local` e depois `npm run sistema:semear-local`
Expected: a migração `0007_caixa.sql` aplicada sem erro.

Depois, abrir o servidor `sistema` (preview_start `{ name: "sistema" }`, porta 8788) em `/sistema/#/entrar` e entrar com `teste@atraseven.local` / `senha-local-123` (semente local).

- [ ] **Step 9: Conferir no navegador**

- O menu tem **Caixa** logo depois de Relatórios.
- Caixa: "Caixa fechado · Saldo do caixa: R$ 0,00" → **Abrir o dia** com `50,00` → "Caixa aberto. Sobra de R$ 50,00." e o botão **Lançar ajuste de R$ 50,00** → clicar → o saldo vira R$ 50,00 e a lista mostra o ajuste pago.
- **+ Entrada**: descrição, `1.500,00`, categoria Serviço/Manutenção, cliente "Mineradora" → escolher, "Já pago" → **Salvar** → linha "+ R$ 1.500,00", Pago, com o cliente embaixo.
- **+ Saída** a vencer para ontem → aparece "Vencido" em destaque; **Dar baixa** funciona.
- **Fechar o dia** com `1.550,00` → "Caixa de … fechado. Sem diferença." A linha paga perde Editar e Estornar e mostra "dia fechado". **Reabrir o dia** volta os botões.
- Abas **Dias** (aberturas e fechamentos, Reabrir no mais recente) e **Categorias** (criar "Frete" de saída, renomear, desativar).
- Modo escuro (botão do tema): cores legíveis.
- `read_console_messages` sem erro; nenhum aviso de CSP.
- Sair e entrar com `equipe@atraseven.local`: sem Caixa no menu; `#/caixa` mostra "Sem permissão".

- [ ] **Step 10: Commit**

```bash
git add sistema/js/escritorio/caixa.js sistema/js/escritorio/caixa-form.js sistema/js/escritorio/caixa-abas.js sistema/js/escritorio/app.js sistema/css/escritorio.css .claude/launch.json
git -c user.name="$(git log -1 --format=%an)" -c user.email="$(git log -1 --format=%ae)" commit -m "Cria a tela Caixa do admin (dia, lançamentos, dias e categorias)

Co-Authored-By: <a linha de autoria que o seu ambiente indicar>"
```

---

### Task 8: Tela Dashboard com gráficos SVG

**Files:**
- Create: `sistema/js/escritorio/graficos.js`
- Create: `sistema/js/escritorio/dashboard.js`
- Modify: `sistema/js/escritorio/app.js` (import, `MENU`, `tela()`)
- Modify: `sistema/css/escritorio.css` (continua o bloco "Caixa e dashboard")

**Interfaces:**
- Consumes: `reais`, `rotuloMes`, `tetoDoEixo`, `escalaY`, `periodoDoMes`, `dataBr` (Task 6); `GET /api/caixa/dashboard` (Task 5).
- Produces: `GraficoMeses({ meses })`, `GraficoCategorias({ itens })`, `TelaDashboard()`. Textos que o E2E usa: título "Dashboard", cartões `.cx-cartao` com "Saldo do caixa" e "Entradas no mês", `.cx-grafico`, tabela `.cx-top`.

- [ ] **Step 1: Escrever `sistema/js/escritorio/graficos.js`**

```js
/**
 * escritorio/graficos.js | Gráficos do dashboard em SVG, sem biblioteca. As
 * cores vêm de classes (g-entrada, g-saida…) e das variáveis do tema, nunca
 * de style= (a CSP do sistema não deixa): o modo escuro vale sozinho. Cada
 * barra tem <title>, que o navegador mostra ao passar o mouse.
 */
import { html } from "../preact.js";
import { reais, rotuloMes, tetoDoEixo, escalaY } from "./caixa-regras.js";

const LARGURA = 640;

/** Entradas × saídas pagas por mês (barras lado a lado) e a linha do resultado (pode ser negativo). */
export function GraficoMeses({ meses }) {
  const ALTURA = 260;
  const M = { esq: 8, dir: 8, topo: 16, base: 28 };
  const resultados = meses.map((m) => m.entradas - m.saidas);
  const teto = tetoDoEixo(Math.max(0, ...meses.flatMap((m) => [m.entradas, m.saidas])));
  const piso = -tetoDoEixo(Math.max(0, -Math.min(0, ...resultados)));
  const y = escalaY({ teto, piso, topo: M.topo, altura: ALTURA - M.topo - M.base });
  const passo = (LARGURA - M.esq - M.dir) / meses.length;
  const barra = Math.max(4, passo * 0.32);
  const zero = y(0);
  const centro = (i) => M.esq + passo * i + passo / 2;
  const pontos = resultados.map((r, i) => `${centro(i).toFixed(1)},${y(r).toFixed(1)}`).join(" ");

  return html`<svg class="cx-grafico" viewBox=${`0 0 ${LARGURA} ${ALTURA}`} role="img" aria-label="Entradas e saídas pagas nos últimos 12 meses">
    <line class="g-eixo" x1=${M.esq} x2=${LARGURA - M.dir} y1=${zero} y2=${zero} />
    ${meses.map(
      (m, i) => html`<g key=${m.mes}>
        <rect class="g-entrada" x=${centro(i) - barra} y=${y(m.entradas)} width=${barra} height=${Math.max(0, zero - y(m.entradas))}>
          <title>${rotuloMes(m.mes)} · entradas ${reais(m.entradas)}</title>
        </rect>
        <rect class="g-saida" x=${centro(i)} y=${y(m.saidas)} width=${barra} height=${Math.max(0, zero - y(m.saidas))}>
          <title>${rotuloMes(m.mes)} · saídas ${reais(m.saidas)}</title>
        </rect>
        <text class="g-texto" x=${centro(i)} y=${ALTURA - 8} text-anchor="middle">${rotuloMes(m.mes)}</text>
      </g>`
    )}
    <polyline class="g-linha" points=${pontos} />
    ${resultados.map(
      (r, i) => html`<circle class="g-ponto" key=${meses[i].mes} cx=${centro(i)} cy=${y(r)} r="3"><title>${rotuloMes(meses[i].mes)} · resultado ${reais(r)}</title></circle>`
    )}
  </svg>`;
}

/** Saídas pagas por categoria, em barras deitadas, da maior para a menor. */
export function GraficoCategorias({ itens }) {
  const LINHA = 30;
  const ROTULO = 210;
  const VALOR = 110;
  const altura = Math.max(1, itens.length) * LINHA + 8;
  const teto = tetoDoEixo(Math.max(0, ...itens.map((i) => i.total)));
  const espaco = LARGURA - ROTULO - VALOR;

  return html`<svg class="cx-grafico" viewBox=${`0 0 ${LARGURA} ${altura}`} role="img" aria-label="Saídas por categoria no período">
    ${itens.map((item, i) => {
      const w = teto > 0 ? (item.total / teto) * espaco : 0;
      const topo = 4 + i * LINHA;
      return html`<g key=${item.categoria}>
        <text class="g-texto" x=${ROTULO - 8} y=${topo + 19} text-anchor="end">${item.categoria}</text>
        <rect class="g-saida" x=${ROTULO} y=${topo + 6} width=${Math.max(2, w)} height="18" rx="3"><title>${item.categoria} · ${reais(item.total)}</title></rect>
        <text class="g-texto" x=${ROTULO + Math.max(2, w) + 8} y=${topo + 19}>${reais(item.total)}</text>
      </g>`;
    })}
  </svg>`;
}
```

- [ ] **Step 2: Escrever `sistema/js/escritorio/dashboard.js`**

```js
/**
 * escritorio/dashboard.js | Dashboard da empresa (só o admin): cartões com
 * o saldo e o mês escolhido, o que vence e o que venceu, os gráficos dos 12
 * meses e das saídas por categoria, e os clientes (quem mais trouxe receita
 * e quem tem valor em aberto). Os números vêm prontos de
 * GET /api/caixa/dashboard.
 */
import { html, useState } from "../preact.js";
import { api } from "../servicos.js";
import { query } from "../api.js";
import { hojeBrasilia } from "../formato.js";
import { useCarga, Carregando, ErroCarga } from "../componentes.js";
import { Pagina } from "./ui.js";
import { GraficoMeses, GraficoCategorias } from "./graficos.js";
import { reais, dataBr, periodoDoMes } from "./caixa-regras.js";

const Cartao = ({ rotulo, valor, classe = "", extra, alerta = false }) => html`<div class=${`cx-cartao ${alerta ? "cx-cartao-alerta" : ""}`}>
  <p class="cx-cartao-rotulo">${rotulo}</p>
  <p class=${`cx-cartao-valor ${classe}`}>${reais(valor)}</p>
  ${extra && html`<p class="cx-nota">${extra}</p>`}
</div>`;

export function TelaDashboard() {
  const hoje = hojeBrasilia();
  const [mes, setMes] = useState(hoje.slice(0, 7));
  const painel = useCarga(() => api.get(`/api/caixa/dashboard${query(periodoDoMes(mes))}`), [mes]);
  const d = painel.dados;
  const seletor = html`<label class="campo"><span class="campo-rotulo">Mês</span>
    <input class="entrada" type="month" value=${mes} max=${hoje.slice(0, 7)} onInput=${(e) => e.currentTarget.value && setMes(e.currentTarget.value)} /></label>`;

  return html`<${Pagina} titulo="Dashboard" acoes=${seletor}>
    ${painel.erro && html`<${ErroCarga} erro=${painel.erro} tentarDeNovo=${painel.recarregar} />`}
    ${painel.carregando && !d && html`<${Carregando} />`}
    ${d &&
    html`<div class="cx-cartoes">
        <${Cartao} rotulo="Saldo do caixa" valor=${d.saldo} classe=${d.saldo < 0 ? "cx-saida" : ""} />
        <${Cartao} rotulo="Entradas no mês" valor=${d.periodo.entradas} classe="cx-entrada" />
        <${Cartao} rotulo="Saídas no mês" valor=${d.periodo.saidas} classe="cx-saida" />
        <${Cartao} rotulo="Resultado do mês" valor=${d.periodo.resultado} classe=${d.periodo.resultado < 0 ? "cx-saida" : "cx-entrada"} />
        <${Cartao} rotulo="A receber em 7 dias" valor=${d.a_receber.ate_7_dias} extra=${`Em 30 dias: ${reais(d.a_receber.ate_30_dias)}`} />
        <${Cartao} rotulo="A pagar em 7 dias" valor=${d.a_pagar.ate_7_dias} extra=${`Em 30 dias: ${reais(d.a_pagar.ate_30_dias)}`} />
        <${Cartao} rotulo="A receber vencido" valor=${d.a_receber.vencido} alerta=${d.a_receber.vencido > 0} classe=${d.a_receber.vencido > 0 ? "cx-saida" : ""} />
        <${Cartao} rotulo="A pagar vencido" valor=${d.a_pagar.vencido} alerta=${d.a_pagar.vencido > 0} classe=${d.a_pagar.vencido > 0 ? "cx-saida" : ""} />
      </div>
      ${d.periodo.entradas === 0 && d.periodo.saidas === 0 && html`<p class="vazio">Nenhum lançamento pago neste mês.</p>`}
      <div class="cx-graficos">
        <section class="e-cartao">
          <h2 class="cx-titulo-bloco">Entradas × saídas (12 meses)</h2>
          <${GraficoMeses} meses=${d.meses} />
          <p class="g-legenda"><span><i class="g-amostra g-amostra-entrada"></i>Entradas</span><span><i class="g-amostra g-amostra-saida"></i>Saídas</span><span><i class="g-amostra g-amostra-linha"></i>Resultado</span></p>
        </section>
        <section class="e-cartao">
          <h2 class="cx-titulo-bloco">Saídas por categoria</h2>
          ${d.saidas_por_categoria.length > 0 ? html`<${GraficoCategorias} itens=${d.saidas_por_categoria} />` : html`<p class="vazio">Nenhuma saída paga neste mês.</p>`}
        </section>
      </div>
      <div class="cx-graficos">
        <section class="e-cartao">
          <h2 class="cx-titulo-bloco">Clientes que mais trouxeram receita</h2>
          ${d.top_clientes.length === 0
            ? html`<p class="vazio">Nenhuma entrada de cliente neste mês.</p>`
            : html`<table class="e-tabela cx-top"><thead><tr><th>Cliente</th><th>CNPJ</th><th class="cx-valor">Total</th></tr></thead>
              <tbody>${d.top_clientes.map((c) => html`<tr key=${c.cliente_id}>
                <td data-rotulo="Cliente"><a href=${`#/clientes/${c.cliente_id}`}>${c.nome}</a></td>
                <td data-rotulo="CNPJ">${c.cnpj ?? "—"}</td>
                <td data-rotulo="Total" class="cx-valor cx-entrada">${reais(c.total)}</td>
              </tr>`)}</tbody></table>`}
        </section>
        <section class="e-cartao">
          <h2 class="cx-titulo-bloco">Clientes com valor em aberto</h2>
          ${d.clientes_em_aberto.length === 0
            ? html`<p class="vazio">Nenhum valor a receber de cliente.</p>`
            : html`<table class="e-tabela cx-aberto"><thead><tr><th>Cliente</th><th>Vence desde</th><th class="cx-valor">Total</th></tr></thead>
              <tbody>${d.clientes_em_aberto.map((c) => html`<tr key=${c.cliente_id}>
                <td data-rotulo="Cliente"><a href=${`#/clientes/${c.cliente_id}`}>${c.nome}</a>${c.cnpj && html`<span class="cx-nota">${c.cnpj}</span>`}</td>
                <td data-rotulo="Vence desde" class=${c.vencimento_mais_antigo < d.hoje ? "cx-saida" : ""}>${dataBr(c.vencimento_mais_antigo)}</td>
                <td data-rotulo="Total" class="cx-valor">${reais(c.total)}</td>
              </tr>`)}</tbody></table>`}
        </section>
      </div>`}
  <//>`;
}
```

- [ ] **Step 3: Ligar no app**

Em `sistema/js/escritorio/app.js`:

1. Depois de `import { TelaCaixa } from "./caixa.js";`: `import { TelaDashboard } from "./dashboard.js";`
2. Em `MENU`, entre `["relatorios", "Relatórios"],` e `["caixa", "Caixa"],`: `["dashboard", "Dashboard"],`
3. Em `tela()`, junto do `case "caixa"`:

```js
    case "dashboard":
      return html`<${TelaDashboard} />`;
```

- [ ] **Step 4: CSS do dashboard**

Continuando o bloco "Caixa e dashboard" de `sistema/css/escritorio.css` (ainda antes dos `@media` do fim):

```css
.cx-cartoes { display: grid; grid-template-columns: repeat(auto-fill, minmax(200px, 1fr)); gap: 12px; margin-bottom: 16px; }
.cx-cartao { padding: 14px 16px; border: 1px solid var(--borda); border-radius: var(--raio); background: var(--superficie); }
.cx-cartao-alerta { border-color: var(--perigo); }
.cx-cartao-rotulo { margin: 0; color: var(--texto-2); font: 600 16px var(--font-cond); }
.cx-cartao-valor { margin: 4px 0 0; font: 32px/1.1 var(--font-display); letter-spacing: 0.02em; }
.cx-graficos { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 420px), 1fr)); gap: 16px; }
.cx-titulo-bloco { margin: 0 0 10px; font: 600 20px/1.2 var(--font-cond); }
.cx-grafico { display: block; width: 100%; height: auto; }
.g-entrada { fill: var(--ok); }
.g-saida { fill: var(--perigo); }
.g-linha { fill: none; stroke: var(--texto); stroke-width: 2; }
.g-ponto { fill: var(--texto); }
.g-eixo { stroke: var(--borda); stroke-width: 1; }
.g-texto { fill: var(--texto-2); font: 13px var(--font-body); }
.g-legenda { display: flex; flex-wrap: wrap; gap: 6px 18px; margin: 8px 0 0; color: var(--texto-2); }
.g-amostra { display: inline-block; width: 12px; height: 12px; margin-right: 6px; border-radius: 3px; vertical-align: -1px; }
.g-amostra-entrada { background: var(--ok); }
.g-amostra-saida { background: var(--perigo); }
.g-amostra-linha { height: 3px; vertical-align: 3px; background: var(--texto); }
```

- [ ] **Step 5: Suíte**

Run: `npm test`
Expected: PASS.

- [ ] **Step 6: Conferir no navegador** (servidor `sistema`, admin)

- Menu: Relatórios, **Dashboard**, Caixa, Clientes…
- Dashboard: os oito cartões com os valores lançados na Task 7; gráfico dos 12 meses com o mês atual com barras; saídas por categoria; os dois quadros de clientes com links para a ficha.
- Trocar o mês para um sem lançamento: zeros, "Nenhum lançamento pago neste mês.", gráfico de meses ainda com o histórico.
- Passar o mouse numa barra mostra o valor.
- Modo escuro: barras, linha e textos legíveis.
- `read_console_messages` sem erro nem aviso de CSP.
- Equipe: sem Dashboard no menu; `#/dashboard` mostra "Sem permissão".
- Screenshot para o relatório da task.

- [ ] **Step 7: Commit**

```bash
git add sistema/js/escritorio/graficos.js sistema/js/escritorio/dashboard.js sistema/js/escritorio/app.js sistema/css/escritorio.css
git -c user.name="$(git log -1 --format=%an)" -c user.email="$(git log -1 --format=%ae)" commit -m "Cria o dashboard da empresa com gráficos em SVG (só o admin)

Co-Authored-By: <a linha de autoria que o seu ambiente indicar>"
```

---

### Task 9: E2E, documentação e public/

**Files:**
- Create: `e2e/caixa.spec.mjs`
- Modify: `docs/sistema-api.md` (códigos de erro e seção nova "Caixa e dashboard")
- Modify: `README.md` (papéis, telas e migração)
- Modify: `public/` (via `npm run build`)

**Interfaces:**
- Consumes: os textos das Tasks 7 e 8; a semente local (`teste@atraseven.local` admin, `equipe@atraseven.local` equipe, senha `senha-local-123`, cliente "Mineradora Alfa").

- [ ] **Step 1: Escrever o E2E**

`e2e/caixa.spec.mjs`:

```js
/**
 * e2e/caixa.spec.mjs | Caixa e dashboard (spec do caixa, seção 9): o admin
 * abre o dia, lança uma entrada paga para um cliente, fecha o dia sem
 * diferença e vê o valor no dashboard; a equipe não vê nem abre as telas.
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

  test("o admin abre o dia, lança uma entrada paga para um cliente e fecha o dia", async () => {
    await entrar(admin, "teste@atraseven.local");
    await admin.getByRole("link", { name: "Caixa", exact: true }).click();
    await expect(admin.getByRole("heading", { name: "Caixa", exact: true })).toBeVisible();
    const faixa = admin.locator(".cx-faixa");
    await expect(faixa).toContainText("Caixa fechado");

    await admin.getByRole("button", { name: "Abrir o dia" }).click();
    await admin.getByLabel("Valor contado no caixa (R$)").fill("0,00");
    await admin.getByRole("button", { name: "Abrir", exact: true }).click();
    await expect(admin.locator(".cx-resultado")).toHaveText(/Caixa aberto\. Sem diferença\./);

    await admin.getByRole("button", { name: "+ Entrada" }).click();
    const form = admin.locator("form", { hasText: "Nova entrada" });
    await form.getByLabel("Descrição").fill("Revisão do redutor TR-01");
    await form.getByLabel("Valor (R$)").fill("1.500,00");
    await form.getByLabel("Categoria").selectOption({ label: "Serviço/Manutenção" });
    await form.getByLabel("Cliente (opcional)").fill("Mineradora");
    await form.getByRole("button", { name: /^Mineradora Alfa/ }).click();
    await form.getByLabel("Já pago (entra no caixa de hoje)").check();
    await form.getByRole("button", { name: "Salvar" }).click();

    const linha = admin.locator(".e-tabela tbody tr", { hasText: "Revisão do redutor TR-01" });
    await expect(linha).toContainText("R$ 1.500,00");
    await expect(linha).toContainText("Mineradora Alfa");
    await expect(linha).toContainText("Pago");
    await expect(faixa).toContainText("Saldo do caixa: R$ 1.500,00");

    await admin.getByRole("button", { name: "Fechar o dia" }).click();
    await admin.getByLabel("Valor contado no caixa (R$)").fill("1.500,00");
    await admin.getByRole("button", { name: "Fechar", exact: true }).click();
    await expect(admin.locator(".cx-resultado")).toHaveText(/fechado\. Sem diferença\./);
    await expect(linha).toContainText("dia fechado");
    await expect(linha.getByRole("button", { name: "Editar" })).toHaveCount(0);
    await expect(linha.getByRole("button", { name: "Estornar" })).toHaveCount(0);
  });

  test("o dashboard mostra o saldo, a entrada do mês e o cliente", async () => {
    await admin.getByRole("link", { name: "Dashboard", exact: true }).click();
    await expect(admin.getByRole("heading", { name: "Dashboard", exact: true })).toBeVisible();
    await expect(admin.locator(".cx-cartao", { hasText: "Saldo do caixa" })).toContainText("R$ 1.500,00");
    await expect(admin.locator(".cx-cartao", { hasText: "Entradas no mês" })).toContainText("R$ 1.500,00");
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
```

- [ ] **Step 2: Rodar o E2E**

Run: `npm run e2e`
Expected: PASS em todos os arquivos (`caixa`, `convite`, `fluxo`, `site`, `tema` e o do celular, se já existir). Se o `fluxo`/`site` quebrar por causa do menu novo (por exemplo, um seletor por posição no menu), corrigir o seletor no teste deles e anotar no relatório.

- [ ] **Step 3: Documentar a API**

Em `docs/sistema-api.md`:

1. Na tabela de `codigo` da seção **Erros**, acrescentar:

```markdown
| 409 | `sem_dia_aberto` | Caixa: pagar exige o caixa de hoje aberto. A tela pede para abrir o dia |
| 409 | `dia_anterior_aberto` | Caixa: um dia anterior ficou aberto. A tela oferece fechar aquele dia |
| 409 | `dia_ja_aberto` | Caixa: o dia já está aberto (abrir de novo ou reabrir um dia aberto) |
| 409 | `dia_ja_fechado` | Caixa: o caixa de hoje já foi fechado. Para mexer, reabra |
| 409 | `dia_fechado` | Caixa: o lançamento foi pago num dia fechado e está travado. Reabra o dia |
| 409 | `ja_pago` | Caixa: lançamento pago. Estorne antes de mudar valor ou tipo, ou de excluir |
| 409 | `nao_pago` | Caixa: estorno de um lançamento que não está pago |
| 409 | `nao_e_o_ultimo_dia` | Caixa: só o dia mais recente pode ser reaberto |
| 409 | `categoria_repetida` | Caixa: já existe categoria com este nome no mesmo tipo |
```

2. No fim do arquivo, a seção nova:

````markdown
### Caixa e dashboard (só o admin)

Todas as rotas abaixo exigem o papel `admin`. Não é módulo: a equipe (mesmo
com todos os módulos) e o tablet recebem `403`. Valores sempre em
**centavos inteiros**; datas `AAAA-MM-DD` no dia de Brasília. O caixa só lê
`clientes` (nome e CNPJ); nenhuma outra rota mostra dados do caixa. Toda
escrita fica em `caixa_eventos`.

| Rota | O que faz |
|---|---|
| `GET /api/caixa/categorias` | Todas, inclusive desativadas: `[{ id, nome, tipo, ativo, criado_em }]` |
| `POST /api/caixa/categorias` | `{ nome, tipo: "entrada"\|"saida" }` → 201. Nome repetido no tipo: `409 categoria_repetida` |
| `PATCH /api/caixa/categorias/:id` | `{ nome?, ativo? }`. O tipo não muda |
| `GET /api/caixa/dia` | `{ hoje, saldo, dia }`: o dia aberto, senão o de hoje, senão `null` |
| `POST /api/caixa/dia/abrir` | `{ contado }` → 201 dia. `409 dia_ja_aberto`, `dia_anterior_aberto`, `dia_ja_fechado` |
| `POST /api/caixa/dia/fechar` | `{ contado }` → dia (fecha o dia aberto, mesmo de outra data). `409 sem_dia_aberto` |
| `GET /api/caixa/dias?pagina=` | `{ dias, total, pagina, por_pagina: 30 }`, o mais recente primeiro |
| `POST /api/caixa/dias/:id/reabrir` | Só o mais recente e fechado. `409 nao_e_o_ultimo_dia`, `dia_ja_aberto` |
| `GET /api/caixa/lancamentos?de=&ate=&tipo=&situacao=&categoria=&cliente=&pagina=` | `{ lancamentos, total, totais: { entradas, saidas }, de, ate, pagina, por_pagina: 50 }`. Padrão: o mês atual; o período vale para `pago_em` (ou `vencimento`, se não pago). `situacao`: `pago`, `a_vencer`, `vencido` |
| `POST /api/caixa/lancamentos` | `{ tipo, descricao, valor, categoria_id, cliente_id?, forma?, vencimento? (hoje), observacao?, pago? }` → 201. `pago: true` exige o caixa de hoje aberto |
| `PATCH /api/caixa/lancamentos/:id` | Os mesmos campos, parcial (sem `pago`). Pago: valor e tipo só depois de estornar (`409 ja_pago`). Travado: `409 dia_fechado` |
| `DELETE /api/caixa/lancamentos/:id` | Só a vencer → `{ ok: true }` |
| `POST /api/caixa/lancamentos/:id/baixa` | A vencer → pago hoje. `409 ja_pago`, `sem_dia_aberto`, `dia_anterior_aberto` |
| `POST /api/caixa/lancamentos/:id/estorno` | Pago → a vencer. `409 nao_pago`, `dia_fechado` |
| `GET /api/caixa/dashboard?de=&ate=` | Saldo, período, a receber/a pagar (vencido, 7 e 30 dias), 12 meses, saídas por categoria, top 10 clientes e clientes em aberto |

**Dia de caixa (resposta):** `{ id, data, abertura_esperado, abertura_contado,
abertura_diferenca, aberto_em, aberto_por_nome, fechamento_esperado,
fechamento_contado, fechamento_diferenca, fechado_em, fechado_por_nome,
reaberturas }`. Esperado = saldo do sistema naquele momento; diferença =
contado − esperado (`null` no fechamento enquanto aberto).

**Lançamento (resposta):** `{ id, tipo, descricao, valor, categoria_id,
categoria_nome, cliente_id, cliente_nome, cliente_cnpj, forma, vencimento,
situacao, situacao_visivel, pago_em, dia_id, travado, observacao, criado_em,
atualizado_em }`. `situacao_visivel` acrescenta `vencido` (a vencer com
vencimento antes de hoje); `travado` é pago num dia já fechado.

**Saldo** = entradas pagas − saídas pagas, de todas as datas. A categoria
**Ajuste de caixa** (uma de entrada, uma de saída) acerta o saldo inicial e a
diferença da abertura.
````

- [ ] **Step 4: README**

Em `README.md`:

1. Na linha que começa com `- **Papéis:**`, trocar "`admin` vê e muda tudo (técnicos, tipos, tablets, usuários e o site)" por "`admin` vê e muda tudo (técnicos, tipos, tablets, usuários, o site, o caixa e o dashboard)".
2. Depois da linha `- **Tela Site** …`, acrescentar:

```markdown
- **Caixa e Dashboard** (`/sistema/#/caixa` e `#/dashboard`, **só o admin**, não é módulo): entradas e saídas (pagas ou a vencer), abertura e fechamento do caixa por dia com o dinheiro contado e a diferença, e o dashboard com saldo, resultado do mês, o que vence, gráficos de 12 meses e por categoria e os clientes que mais trouxeram receita ou têm valor em aberto. O lançamento pode ser ligado a um cliente do cadastro, mas nada do caixa aparece em Clientes, Relatórios ou no tablet. Valores em centavos; detalhes em `docs/sistema-api.md`.
```

3. No bloco "Banco e fotos na Cloudflare", depois de "Migração nova: …", acrescentar a frase: "A do caixa é a `0007_caixa.sql` (rode nos dois bancos, produção e preview)."

- [ ] **Step 5: Montar o public/**

Run: `npm run build`
Expected: `✔ public/ pronto` e, em `git status`, os arquivos novos em `public/sistema/js/escritorio/` (`caixa*.js`, `dashboard.js`, `graficos.js`) e o `escritorio.css` atualizado.

- [ ] **Step 6: Suíte final**

Run: `npm test` e `npm run e2e`
Expected: PASS nos dois.

- [ ] **Step 7: Commit**

```bash
git add e2e/caixa.spec.mjs docs/sistema-api.md README.md public/
git -c user.name="$(git log -1 --format=%an)" -c user.email="$(git log -1 --format=%ae)" commit -m "Monta o public/ do caixa e do dashboard, com E2E e documentação

Co-Authored-By: <a linha de autoria que o seu ambiente indicar>"
```

- [ ] **Step 8: Passos que ficam com o usuário (não executar)**

Dizer no relatório final, sem rodar:
- Migração remota: `npx wrangler d1 migrations apply atraseven-sistema --remote` e `npx wrangler d1 migrations apply atraseven-sistema-preview --remote --env preview`.
- Push e deploy seguem o fluxo de sempre do branch.
