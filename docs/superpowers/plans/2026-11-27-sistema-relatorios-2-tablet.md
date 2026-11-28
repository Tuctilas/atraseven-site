# Sistema de Relatórios — Plano 2: App do tablet

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Entregar o app do galpão em `/sistema`: um PWA para tablet Android em que o técnico ativa o tablet, escolhe o próprio nome, abre relatórios, preenche checklist, fotos, peças e horas sem perder nada quando a rede falha, e envia ao escritório.

**Architecture:** Front sem build: módulos ES servidos como estão, com Preact + htm copiados para `sistema/vendor/` (sem CDN). A lógica fica em módulos puros e testáveis (`api`, `fila`, `fotos`, `formato`, `rotas`, `tecnico`, `relatorio-local`), que não tocam no DOM ao carregar e rodam no Vitest já configurado. As telas (`sistema/js/telas/`) usam essa lógica pelas instâncias únicas de `servicos.js`. Toda alteração de relatório entra numa fila no `localStorage`, enviada em ordem e com reenvio seguro (`id_local`); fotos têm fila própria no IndexedDB. Um service worker guarda os arquivos estáticos (rede primeiro) para o app ficar instalável.

**Tech Stack:** Preact 10.29.8 + htm 3.1.1 (arquivos em `sistema/vendor/`), ES modules, IndexedDB, Service Worker, Cloudflare Pages (`_headers`), Vitest 5.1.2 + `@cloudflare/vitest-plugin` 1.10.0 (testes da lógica), Wrangler 4.169.0 (`pages dev`, D1 local).

**Spec:** `docs/superpowers/specs/2026-11-27-sistema-relatorios-manutencao-design.md` (seções 4.1–4.3, 7.1, 7.3, 8 e 9).
**Contrato da API:** `docs/sistema-api.md` — rotas, respostas, códigos de erro, `X-Tecnico` e reenvio com `id_local`. É a referência de tudo o que o app manda e recebe.

## Roteiro dos planos

| Plano | Entrega | Situação |
|---|---|---|
| 1 — Fundação e API | Banco, fotos, todas as rotas `/api`, testes da API | concluído |
| **2 — App do tablet** (este) | `sistema/` com Preact+htm, PWA, telas do galpão, fila local, compressão de fotos, `_headers` de `/sistema` | agora |
| 3 — App do escritório e implantação | Telas do escritório, impressão/PDF, E2E Playwright, criação do D1/R2 reais, merge na `main` | depois deste |

Neste plano o escritório não tem tela: se alguém com sessão de escritório abrir `/sistema`, vê um aviso provisório. Para testar localmente, o código de ativação do tablet vem do script de dados de exemplo (Task 1).

## Global Constraints

- Trabalhar no branch `sistema-relatorios`. **Nunca fazer merge ou push na `main`**: o `wrangler.toml` tem `database_id` provisório e um deploy da `main` com ele derruba a publicação do site junto.
- O repositório é **público**: nenhum dado real, backup, `.sql` com hash de senha ou segredo pode ser comitado. A semente local vai para `.wrangler/` (ignorada).
- Versões exatas (devDependencies, `--save-exact`): `preact@10.29.8`, `htm@3.1.1`. As demais devDependencies não mudam.
- Sem passo de build e sem CDN para scripts: os arquivos de `sistema/vendor/` são gerados por `npm run sistema:vendor` e comitados. Não editar à mão.
- A CSP de `/sistema/*` não tem `'unsafe-inline'`: nada de `<script>` inline, `onclick=` em HTML, URL `javascript:`, import map ou `<style>` inline. Handlers só pelo htm (`onClick=${...}`).
- Não alterar o site: `index.html`, `adm.html`, `privacidade.html`, `css/`, `js/`, `robots.txt` e `_redirects` ficam intocados. `build.mjs` só ganha a lista `DIRS` com `sistema`; `_headers` só ganha o bloco `/sistema/*` no fim.
- Módulos de lógica (`api.js`, `fila.js`, `fotos.js`, `formato.js`, `rotas.js`, `tecnico.js`, `relatorio-local.js`) **não importam** `preact.js` nem `servicos.js` e não tocam em `window`/`document` ao carregar: os testes rodam no runtime da Cloudflare, sem DOM. `comprimir()` e `armazemIndexedDb()` só usam APIs do navegador quando chamadas.
- Textos em português do Brasil. Tablet: alvos de toque de no mínimo 56 px e texto base de 18 px (spec 7.1).
- Toda criação feita pelo tablet (relatório, peça, hora, foto) manda `id_local`. Toda escrita manda `X-Tecnico`; as que passam pela fila vão em nome do técnico que fez a alteração.
- `public/` é gerada por `node build.mjs` e é comitada **só na Task 11**. Nas outras tasks, `npm run sistema:dev` regenera `public/` localmente, mas não faça `git add public`.
- Se o git do PC não tiver identidade configurada, faça os commits com `git -c user.name="..." -c user.email="..." commit ...`, usando o autor dos commits anteriores (`git log -1 --format='%an <%ae>'`).

## Mapa de arquivos

| Arquivo | Responsabilidade |
|---|---|
| `package.json` (modificar) | devDependencies `preact`/`htm`; scripts `sistema:dev` (agora com build), `sistema:semear-local`, `sistema:vendor`, `sistema:icones` |
| `build.mjs` (modificar) | Copia `sistema/` inteira para `public/sistema/` |
| `_headers` (modificar) | CSP, câmera e `noindex` próprios de `/sistema/*` |
| `scripts/copiar-vendor.mjs` | Copia Preact/hooks/htm para `sistema/vendor/`, reescrevendo o import de `preact` |
| `scripts/semear-local.mjs` | Dados de exemplo no D1 local (usuário, técnicos, checklist, cliente, código `123456`) |
| `scripts/gerar-icones.mjs` | Gera `sistema/icones/icone-{192,512}.png` (engrenagem do favicon) |
| `sistema/index.html` | Página única do app |
| `sistema/css/sistema.css` | Visual do app (identidade do site, alvos de 56 px, cores de estado AA) |
| `sistema/vendor/*.module.js` | Preact, hooks e htm (gerados) |
| `sistema/js/preact.js` | Ponto único de import do Preact + htm (`html`, `render`, hooks) |
| `sistema/js/formato.js` | "há 2 h", datas de Brasília, números com vírgula, rótulos |
| `sistema/js/rotas.js` | Leitura das rotas `#/...` |
| `sistema/js/tecnico.js` | Técnico atual e os 10 minutos sem toque |
| `sistema/js/api.js` | `criarApi`, `ErroApi`, `query` |
| `sistema/js/fila.js` | Fila de salvamento no `localStorage` |
| `sistema/js/fotos.js` | Compressão, armazém IndexedDB e fila de fotos |
| `sistema/js/relatorio-local.js` | O que falta, agrupamento por seção, atualização otimista |
| `sistema/js/servicos.js` | Instâncias únicas no navegador (api, técnico, filas, avisos) |
| `sistema/js/componentes.js` | Cabeçalho, carregando, erro, avisos, indicador de salvamento, hooks de rota e carga |
| `sistema/js/app.js` | Raiz: sessão, técnico, rotas; registro do service worker |
| `sistema/js/telas/*.js` | Ativar, Quem é você, Início, Novo relatório, Histórico, Relatório e suas abas |
| `sistema/manifest.webmanifest`, `sistema/sw.js`, `sistema/icones/` | PWA instalável |
| `test/sistema/*.test.js`, `test/sistema/ajuda-sistema.js` | Testes da lógica do front |
| `README.md` (modificar) | Como rodar e testar o app do tablet; decisões que não devem ser desfeitas |

---

### Task 1: Base do front (vendor, build, cabeçalhos, visual e dados de exemplo)

**Files:**
- Modify: `package.json`, `build.mjs`, `_headers`
- Create: `scripts/copiar-vendor.mjs`, `scripts/semear-local.mjs`
- Create: `sistema/index.html`, `sistema/css/sistema.css`, `sistema/js/preact.js`, `sistema/js/app.js` (provisório)
- Create (gerados): `sistema/vendor/preact.module.js`, `sistema/vendor/hooks.module.js`, `sistema/vendor/htm.module.js`

**Interfaces:**
- Produces: `sistema/js/preact.js` exporta `html`, `render`, `useState`, `useEffect`, `useRef`, `useMemo`, `useCallback`. Scripts npm `sistema:dev`, `sistema:semear-local`, `sistema:vendor`. Classes CSS usadas pelas tasks seguintes (todas definidas em `sistema.css`).

- [ ] **Step 1: Instalar Preact e htm com versão exata**

Run: `npm install -D --save-exact preact@10.29.8 htm@3.1.1`
Expected: `package.json` com `"htm": "3.1.1"` e `"preact": "10.29.8"` em `devDependencies`.

- [ ] **Step 2: Criar `scripts/copiar-vendor.mjs`**

```js
/**
 * copiar-vendor.mjs | Copia Preact, hooks e htm de node_modules para
 * sistema/vendor/ (comitado: o site não tem build nem CDN).
 *
 *   npm run sistema:vendor     depois de mudar a versão no package.json
 *
 * O hooks importa "preact" pelo nome do pacote, o que o navegador só
 * resolve com import map — e import map é <script> inline, que a CSP
 * bloqueia. Por isso o import é reescrito para o arquivo vizinho.
 */
import { readFile, writeFile, mkdir } from "fs/promises";
import path from "path";
import { fileURLToPath } from "url";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const DESTINO = path.join(ROOT, "sistema", "vendor");

const ARQUIVOS = [
  ["node_modules/preact/dist/preact.module.js", "preact.module.js"],
  ["node_modules/preact/hooks/dist/hooks.module.js", "hooks.module.js"],
  ["node_modules/htm/dist/htm.module.js", "htm.module.js"],
];

await mkdir(DESTINO, { recursive: true });
for (const [origem, nome] of ARQUIVOS) {
  let codigo = await readFile(path.join(ROOT, origem), "utf8");
  // O .map não é copiado; sem esta linha o navegador procuraria por ele.
  codigo = codigo.replace(/\n?\/\/# sourceMappingURL=.*$/m, "");
  if (nome === "hooks.module.js") {
    const antes = codigo;
    codigo = codigo.replace(/from\s*["']preact["']/g, 'from"./preact.module.js"');
    if (codigo === antes) {
      console.error('✘ hooks.module.js não importa mais "preact" do jeito esperado; revise este script.');
      process.exit(1);
    }
  }
  if (/from\s*["'](?!\.\/)/.test(codigo)) {
    console.error(`✘ ${nome} ainda importa um pacote pelo nome; o navegador não resolve isso.`);
    process.exit(1);
  }
  await writeFile(path.join(DESTINO, nome), codigo);
  console.log(`+ sistema/vendor/${nome}`);
}
```

- [ ] **Step 3: Scripts no `package.json`**

Em `"scripts"`, troque o `sistema:dev` e acrescente três scripts (os outros ficam como estão):

```json
    "sistema:dev": "node build.mjs && wrangler pages dev public --port 8788",
    "sistema:semear-local": "node scripts/semear-local.mjs && wrangler d1 execute atraseven-sistema --local --file=.wrangler/semente-local.sql",
    "sistema:vendor": "node scripts/copiar-vendor.mjs",
    "sistema:icones": "node scripts/gerar-icones.mjs"
```

(`sistema:icones` só funciona depois da Task 10, que cria o script.)

Run: `npm run sistema:vendor`
Expected: três linhas `+ sistema/vendor/...`; `grep -o 'from"[^"]*"' sistema/vendor/hooks.module.js` mostra `from"./preact.module.js"`.

- [ ] **Step 4: `build.mjs` copia `sistema/`**

Em `build.mjs`, logo antes de `// Copiada só se existir (fallback local...`, acrescente:

```js
// Pastas copiadas inteiras. sistema/ é o app do tablet (/sistema); ele só
// tem arquivos do front (o back-end fica em servidor/ e functions/).
const DIRS = ["sistema"];

```

e logo antes de `for (const dir of OPTIONAL_DIRS) {`, acrescente:

```js
for (const dir of DIRS) {
  const src = path.join(ROOT, dir);
  if (!(await exists(src))) {
    console.error(`✘ pasta esperada não encontrada: ${dir}/`);
    process.exit(1);
  }
  await cp(src, path.join(OUT, dir), { recursive: true });
  console.log(`+ ${dir}/`);
}

```

- [ ] **Step 5: Bloco `/sistema/*` no fim do `_headers`**

Acrescente ao **fim** de `_headers` (não mexa no que já existe). O `!` desliga o cabeçalho herdado de `/*`; sem ele o Pages mandaria as duas CSPs e o navegador aplicaria as duas.

```
# Sistema de relatórios (/sistema): app do tablet. Troca a CSP e a
# Permissions-Policy do site ("!" desliga o cabeçalho herdado de /*):
#   - camera=(self): o tablet tira foto pelo navegador (o site bloqueia);
#   - CSP só com o próprio endereço, Google Fonts e blob: (miniatura das
#     fotos que ainda não subiram). Sem 'unsafe-inline' em script nem estilo.
#   - noindex: é sistema interno (o robots.txt não bloqueia de propósito,
#     senão o Google nem leria o noindex).
/sistema/*
  ! Content-Security-Policy
  ! Permissions-Policy
  Content-Security-Policy: default-src 'self'; script-src 'self'; style-src 'self' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' blob: data:; connect-src 'self'; worker-src 'self'; manifest-src 'self'; frame-ancestors 'none'; base-uri 'none'; object-src 'none'; form-action 'self'
  Permissions-Policy: geolocation=(), microphone=(), camera=(self), payment=(), usb=()
  X-Robots-Tag: noindex, nofollow
```

- [ ] **Step 6: Página, ponto de import do Preact e visual**

Arquivo `sistema/index.html`:

```html
<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="robots" content="noindex, nofollow">
<meta name="theme-color" content="#168a63">
<title>Relatórios · ATRA SEVEN</title>
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="manifest" href="./manifest.webmanifest">
<link rel="apple-touch-icon" href="./icones/icone-192.png">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Bebas+Neue&family=Barlow:wght@400;500;600&family=Barlow+Condensed:wght@500;600;700&display=swap" rel="stylesheet">
<link rel="stylesheet" href="./css/sistema.css">
<script type="module" src="./js/app.js"></script>
</head>
<body>
<div id="app"><p class="carregando">Carregando…</p></div>
<noscript>Este sistema precisa de JavaScript.</noscript>
</body>
</html>
```

Arquivo `sistema/js/preact.js`:

```js
/**
 * preact.js | Ponto único de entrada do Preact + htm (arquivos em
 * sistema/vendor, sem build). As telas importam daqui:
 *   import { html, useState } from "./preact.js";
 */
import { h, render } from "../vendor/preact.module.js";
import htm from "../vendor/htm.module.js";

export const html = htm.bind(h);
export { render };
export { useState, useEffect, useRef, useMemo, useCallback } from "../vendor/hooks.module.js";
```

Arquivo `sistema/css/sistema.css` (o visual inteiro do app; as tasks seguintes só usam estas classes):

```css
/* sistema.css | App do tablet. Identidade do site (spec 7.3), sem o fundo
   animado: o foco é leitura e toque. Alvos de toque de no mínimo 56 px e
   texto base de 18 px. Cores de estado com contraste AA sobre branco. */

:root {
  --fundo: #ffffff;
  --superficie: #f5f6f5;
  --superficie-2: #eceeec;
  --primaria: #168a63;
  --primaria-escura: #12734f;
  --primaria-suave: rgba(22, 138, 99, 0.1);
  --texto: #161a1c;
  --texto-2: #5f6b66;
  --borda: rgba(0, 0, 0, 0.1);
  --ok: #12734f;
  --atencao: #f2c200;
  --substituir: #c62828;
  --na: #5f6b66;
  --perigo: #c62828;
  --toque: 56px;
  --raio: 10px;
  --font-display: "Bebas Neue", "Oswald", "Arial Narrow", Impact, sans-serif;
  --font-cond: "Barlow Condensed", "Roboto Condensed", "Arial Narrow", sans-serif;
  --font-body: "Barlow", "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
}

* { box-sizing: border-box; }
html { -webkit-text-size-adjust: 100%; }
body {
  margin: 0;
  background: var(--fundo);
  color: var(--texto);
  font: 18px/1.45 var(--font-body);
}
a { color: var(--primaria-escura); }
button, input, select, textarea { font: inherit; color: inherit; }

/* ── Estrutura ─────────────────────────────────────────────── */
.tela { max-width: 1100px; margin: 0 auto; padding: 16px 20px 96px; }
.tela-estreita { max-width: 520px; padding-top: 48px; }
.titulo-tela { font: 44px/1 var(--font-display); letter-spacing: 0.02em; margin: 8px 0 16px; }
.subtitulo { font: 600 24px/1.2 var(--font-cond); margin: 28px 0 12px; }
.sobretitulo { font: 600 18px var(--font-cond); color: var(--texto-2); margin: 24px 0 0; text-transform: uppercase; letter-spacing: 0.06em; }
.carregando, .vazio, .dica { color: var(--texto-2); }
.dica { font-size: 16px; }
.escondido { position: absolute; width: 1px; height: 1px; opacity: 0; pointer-events: none; }

.marca { display: flex; align-items: center; gap: 12px; font: 32px var(--font-display); letter-spacing: 0.04em; }
.marca b { color: var(--primaria); font-weight: normal; }

.cabecalho {
  position: sticky; top: 0; z-index: 5;
  display: flex; align-items: center; gap: 12px;
  margin: -16px -20px 12px; padding: 8px 20px;
  background: var(--fundo); border-bottom: 1px solid var(--borda);
}
.cabecalho-titulo { flex: 1; font: 34px/1 var(--font-display); letter-spacing: 0.02em; margin: 0; }
.cabecalho-voltar {
  display: inline-flex; align-items: center; justify-content: center;
  width: var(--toque); height: var(--toque); border: 0; background: none;
  font-size: 40px; line-height: 1; text-decoration: none; color: var(--texto); cursor: pointer;
}
.cabecalho-direita { display: flex; align-items: center; gap: 12px; }
.tecnico-atual { font: 600 20px var(--font-cond); }

/* ── Botões e campos ───────────────────────────────────────── */
.botao {
  display: inline-flex; align-items: center; justify-content: center; gap: 8px;
  min-height: var(--toque); padding: 0 22px;
  border: 2px solid var(--primaria); border-radius: var(--raio);
  background: var(--fundo); color: var(--primaria-escura);
  font: 600 20px var(--font-cond); letter-spacing: 0.02em; text-decoration: none;
  cursor: pointer; position: relative;
}
.botao:active { background: var(--primaria-suave); }
.botao:disabled, .botao.desabilitado { opacity: 0.45; cursor: default; }
.botao-principal { background: var(--primaria-escura); border-color: var(--primaria-escura); color: #fff; }
.botao-principal:active { background: var(--primaria); }
.botao-largo { width: 100%; margin: 8px 0; }
.botao-pequeno { min-height: 48px; padding: 0 16px; font-size: 18px; }
.botao-nome { min-height: 88px; font-size: 26px; }
.botao-link { min-height: 48px; border: 0; background: none; color: var(--primaria-escura); font: 600 18px var(--font-cond); padding: 0; cursor: pointer; }
.perigo { color: var(--perigo); border-color: var(--perigo); }

.formulario { display: flex; flex-direction: column; gap: 14px; }
.campo { display: flex; flex-direction: column; gap: 6px; }
.campo-rotulo { font: 600 18px var(--font-cond); color: var(--texto-2); margin: 0; }
.entrada {
  min-height: var(--toque); width: 100%; padding: 10px 14px;
  border: 1px solid rgba(0, 0, 0, 0.25); border-radius: var(--raio); background: #fff;
}
textarea.entrada { resize: vertical; }
.entrada:focus { outline: 3px solid var(--primaria-suave); border-color: var(--primaria); }
.entrada:disabled { background: var(--superficie); color: var(--texto); }
.entrada-codigo { font: 44px var(--font-display); letter-spacing: 0.4em; text-align: center; }
.entrada-medida { width: 160px; text-align: right; }
.acoes { display: flex; flex-wrap: wrap; gap: 12px; }
.erro { color: var(--perigo); margin: 0; font-weight: 500; }
.erro-carga { padding: 16px; border: 1px solid var(--perigo); border-radius: var(--raio); }
.alerta { padding: 12px 16px; background: #fff7d6; border: 1px solid #e0b300; border-radius: var(--raio); }
.pronto { padding: 12px 16px; background: var(--primaria-suave); border-radius: var(--raio); font-weight: 600; }

.escolhas, .grade-nomes { display: flex; flex-wrap: wrap; gap: 10px; }
.grade-nomes { display: grid; grid-template-columns: repeat(auto-fill, minmax(220px, 1fr)); gap: 14px; }
.escolha {
  min-height: var(--toque); padding: 0 18px; border: 2px solid var(--borda); border-radius: var(--raio);
  background: var(--fundo); font: 600 20px var(--font-cond); cursor: pointer;
}
.escolha.escolhida { border-color: var(--primaria-escura); background: var(--primaria-suave); }

/* ── Listas e cartões ──────────────────────────────────────── */
.cartoes, .lista-escolha, .linhas, .grade-fotos { list-style: none; margin: 0; padding: 0; }
.cartoes { display: grid; grid-template-columns: repeat(auto-fill, minmax(300px, 1fr)); gap: 14px; }
.cartao {
  display: flex; flex-direction: column; gap: 4px; padding: 16px 18px; min-height: 120px;
  border: 1px solid var(--borda); border-radius: var(--raio); background: var(--superficie);
  color: var(--texto); text-decoration: none;
}
.cartao:active { background: var(--superficie-2); }
.cartao-os { font: 28px/1 var(--font-display); letter-spacing: 0.03em; }
.cartao-cliente { font-weight: 600; }
.cartao-equipamento { color: var(--texto-2); }
.cartao-rodape { margin-top: auto; font-size: 16px; color: var(--texto-2); }
.cartao-form { padding: 16px; border: 1px solid var(--borda); border-radius: var(--raio); background: var(--superficie); }

.item-escolha {
  display: flex; flex-direction: column; align-items: flex-start; width: 100%; min-height: 64px;
  padding: 10px 16px; margin-bottom: 10px; text-align: left;
  border: 1px solid var(--borda); border-radius: var(--raio); background: var(--superficie); cursor: pointer;
}
.item-escolha span { color: var(--texto-2); font-size: 16px; }

.passos { display: flex; gap: 8px; list-style: none; padding: 0; margin: 0 0 16px; counter-reset: passo; }
.passos li { flex: 1; padding: 8px; border-bottom: 4px solid var(--superficie-2); color: var(--texto-2); font: 600 18px var(--font-cond); counter-increment: passo; }
.passos li::before { content: counter(passo) ". "; }
.passos li.atual { border-color: var(--primaria); color: var(--texto); }
.escolhido { margin: 4px 0; color: var(--texto-2); }
.escolhido b { color: var(--texto); }

.linha { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px; padding: 10px 0; border-bottom: 1px solid var(--borda); }
.linha-acoes { display: flex; gap: 8px; }
.bloco { margin-bottom: 32px; }
.contador { display: flex; align-items: center; gap: 12px; }
.contador-valor { min-width: 90px; text-align: center; font: 600 24px var(--font-cond); }

/* ── Relatório ─────────────────────────────────────────────── */
.relatorio-sub { margin: 0 0 8px; color: var(--texto-2); }
.faixa-leitura { padding: 10px 16px; background: var(--superficie-2); border-radius: var(--raio); font-weight: 600; }
.abas {
  position: sticky; top: 73px; z-index: 4; display: flex; gap: 4px; overflow-x: auto;
  margin: 0 -20px 16px; padding: 0 20px; background: var(--fundo); border-bottom: 1px solid var(--borda);
}
.aba {
  display: inline-flex; align-items: center; gap: 6px; min-height: var(--toque); padding: 0 16px; white-space: nowrap;
  border-bottom: 4px solid transparent; color: var(--texto-2); font: 600 20px var(--font-cond); text-decoration: none;
}
.aba-atual { color: var(--texto); border-color: var(--primaria); }
.selo { display: inline-block; min-width: 26px; padding: 0 6px; border-radius: 13px; background: var(--perigo); color: #fff; font-size: 16px; text-align: center; }

.salvamento { font: 600 18px var(--font-cond); }
.salvamento-salvo { color: var(--primaria-escura); }
.salvamento-salvando { color: var(--texto-2); }
.salvamento-tentando, .salvamento-pausado { color: var(--perigo); }

.dados { display: grid; grid-template-columns: max-content 1fr; gap: 6px 16px; margin: 0 0 8px; }
.dados dt { color: var(--texto-2); }
.dados dd { margin: 0; font-weight: 600; }

.progresso { font: 600 20px var(--font-cond); color: var(--texto-2); }
.secao { border: 0; padding: 0; margin: 0 0 24px; }
.secao-titulo { font: 30px var(--font-display); letter-spacing: 0.03em; padding: 0; margin-bottom: 8px; }
.item { padding: 14px 16px; margin-bottom: 12px; border: 1px solid var(--borda); border-left: 6px solid var(--superficie-2); border-radius: var(--raio); }
.item-ok { border-left-color: var(--primaria); }
.item-rotulo { margin: 0 0 10px; font-weight: 600; }
.item-autor { margin: 8px 0 0; font-size: 15px; color: var(--texto-2); }
.estados { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; }
.estado {
  min-height: var(--toque); border: 2px solid; border-radius: var(--raio); background: #fff;
  font: 700 20px var(--font-cond); cursor: pointer;
}
.estado:disabled { cursor: default; }
.estado-ok { border-color: var(--ok); color: var(--ok); }
.estado-atencao { border-color: #b38f00; color: #6b5600; }
.estado-substituir { border-color: var(--substituir); color: var(--substituir); }
.estado-na { border-color: var(--na); color: var(--na); }
.estado-ok.escolhido { background: var(--ok); color: #fff; }
.estado-atencao.escolhido { background: var(--atencao); color: var(--texto); border-color: var(--atencao); }
.estado-substituir.escolhido { background: var(--substituir); color: #fff; }
.estado-na.escolhido { background: var(--na); color: #fff; }
.medida { display: flex; flex-wrap: wrap; align-items: center; gap: 12px; }
.unidade { font: 600 22px var(--font-cond); }
.referencia { color: var(--texto-2); }

.fotos-acoes { margin-bottom: 16px; }
.fotos-acoes .acoes { margin-top: 12px; }
.grade-fotos { display: grid; grid-template-columns: repeat(auto-fill, minmax(220px, 1fr)); gap: 16px; }
.foto { display: flex; flex-direction: column; gap: 8px; }
.foto img { width: 100%; aspect-ratio: 4 / 3; object-fit: cover; border-radius: var(--raio); background: var(--superficie-2); }
.foto-pendente img { opacity: 0.6; }
.foto-estado { margin: 0; font-weight: 600; font-size: 16px; }
.foto-falhou .foto-estado, .foto-erro .foto-estado { color: var(--perigo); }
.foto-legenda { margin: 0; color: var(--texto-2); font-size: 16px; }

/* ── Avisos (toasts) ───────────────────────────────────────── */
.avisos { position: fixed; left: 50%; bottom: 20px; transform: translateX(-50%); z-index: 20; display: flex; flex-direction: column; gap: 8px; width: min(640px, calc(100% - 32px)); }
.aviso { margin: 0; padding: 14px 18px; border-radius: var(--raio); background: var(--texto); color: #fff; box-shadow: 0 6px 20px rgba(0, 0, 0, 0.2); }
.aviso-erro { background: var(--perigo); }
.aviso-ok { background: var(--primaria-escura); }

@media (max-width: 600px) {
  .estados { grid-template-columns: repeat(2, 1fr); }
  .cabecalho-titulo { font-size: 28px; }
}
```

Arquivo `sistema/js/app.js` **provisório** (a Task 7 substitui):

```js
/**
 * app.js | Provisório: só confirma que Preact + htm carregam sem build.
 */
import { html, render } from "./preact.js";

const raiz = document.getElementById("app");
raiz.textContent = ""; // tira o "Carregando…" do HTML: o Preact não apaga o que não criou
render(html`<main class="tela tela-estreita"><h1 class="titulo-tela">Relatórios</h1><p>App do tablet em construção.</p></main>`, raiz);
```

- [ ] **Step 7: Dados de exemplo para o D1 local**

Arquivo `scripts/semear-local.mjs`:

```js
/**
 * semear-local.mjs | Dados de exemplo para testar o app no D1 LOCAL:
 * usuário do escritório, técnicos, um tipo de redutor com checklist, um
 * cliente com equipamento e um código de ativação de tablet fixo.
 *
 *   npm run sistema:semear-local
 *
 * O SQL vai para .wrangler/ (ignorado pelo git) e é aplicado com
 * --local. NUNCA use em produção: o código de ativação e a senha são
 * conhecidos (estão abaixo).
 *
 *   Escritório: teste@atraseven.local / senha-local-123
 *   Código de ativação do tablet: 123456 (vale até 2099)
 */
import { writeFile, mkdir } from "fs/promises";
import path from "path";
import { fileURLToPath } from "url";
import { hashSenha, sha256Hex } from "../servidor/cripto.js";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const ARQUIVO = path.join(ROOT, ".wrangler", "semente-local.sql");
const agora = new Date().toISOString();
const q = (s) => (s === null ? "NULL" : `'${String(s).replace(/'/g, "''")}'`);

const { hash, salt } = await hashSenha("senha-local-123");
const ITENS = [
  ["Carcaça", "Estado geral da carcaça", "estado", null, null],
  ["Carcaça", "Respiro", "estado", null, null],
  ["Engrenagens", "Coroa", "estado", null, null],
  ["Engrenagens", "Sem-fim", "estado", null, null],
  ["Engrenagens", "Folga coroa/sem-fim", "medida", "mm", "0,10–0,25"],
  ["Rolamentos", "Rolamentos do eixo de entrada", "estado", null, null],
  ["Rolamentos", "Temperatura em teste", "medida", "°C", "até 80"],
  ["Geral", "Parecer técnico", "texto", null, null],
];

const sql = [
  // Só apaga o que este script cria, para poder rodar de novo.
  "DELETE FROM codigos_ativacao WHERE nome = 'Tablet de teste';",
  `INSERT OR IGNORE INTO usuarios_escritorio (nome, email, senha_hash, senha_salt, ativo, criado_em) VALUES ('Escritório Teste', 'teste@atraseven.local', ${q(hash)}, ${q(salt)}, 1, ${q(agora)});`,
  `INSERT INTO codigos_ativacao (nome, codigo_hash, expira_em, criado_em) VALUES ('Tablet de teste', ${q(await sha256Hex("123456"))}, '2099-12-31T00:00:00.000Z', ${q(agora)});`,
  "INSERT INTO tecnicos (nome, ativo, criado_em) SELECT 'João Técnico', 1, " + q(agora) + " WHERE NOT EXISTS (SELECT 1 FROM tecnicos);",
  "INSERT INTO tecnicos (nome, ativo, criado_em) SELECT 'Maria Souza', 1, " + q(agora) + " WHERE (SELECT COUNT(*) FROM tecnicos) = 1;",
  "INSERT INTO tecnicos (nome, ativo, criado_em) SELECT 'Pedro Lima', 1, " + q(agora) + " WHERE (SELECT COUNT(*) FROM tecnicos) = 2;",
  `INSERT OR IGNORE INTO tipos_redutor (nome, ativo, criado_em) VALUES ('Coroa e sem-fim', 1, ${q(agora)});`,
  ...ITENS.map(
    ([secao, rotulo, formato, unidade, referencia], i) =>
      `INSERT INTO itens_checklist (tipo_id, secao, ordem, rotulo, formato, unidade, referencia, ativo, criado_em)
       SELECT id, ${q(secao)}, ${i + 1}, ${q(rotulo)}, ${q(formato)}, ${q(unidade)}, ${q(referencia)}, 1, ${q(agora)}
       FROM tipos_redutor WHERE nome = 'Coroa e sem-fim'
         AND NOT EXISTS (SELECT 1 FROM itens_checklist x JOIN tipos_redutor t ON t.id = x.tipo_id WHERE t.nome = 'Coroa e sem-fim' AND x.rotulo = ${q(rotulo)});`
  ),
  `INSERT INTO clientes (nome, cidade, criado_em, atualizado_em) SELECT 'Mineradora Alfa', 'Itabira', ${q(agora)}, ${q(agora)} WHERE NOT EXISTS (SELECT 1 FROM clientes WHERE nome = 'Mineradora Alfa');`,
  `INSERT INTO equipamentos (cliente_id, tipo_id, fabricante, modelo, numero_serie, tag, criado_em, atualizado_em)
   SELECT c.id, t.id, 'SEW', 'S67', 'SN-123', 'TR-01', ${q(agora)}, ${q(agora)} FROM clientes c, tipos_redutor t
   WHERE c.nome = 'Mineradora Alfa' AND t.nome = 'Coroa e sem-fim' AND NOT EXISTS (SELECT 1 FROM equipamentos WHERE tag = 'TR-01');`,
];

await mkdir(path.dirname(ARQUIVO), { recursive: true });
await writeFile(ARQUIVO, sql.join("\n") + "\n");
console.log(`✔ ${path.relative(ROOT, ARQUIVO)} gerado`);
```

- [ ] **Step 8: Preparar o banco local e semear**

O D1 local precisa ter o esquema atual (com `id_local`). Se ele foi criado antes do commit `8a47307`, a migração diz "No migrations to apply" mas as colunas faltam. Confira:

Run: `npx wrangler d1 execute atraseven-sistema --local --command "SELECT name FROM pragma_table_info('pecas') WHERE name = 'id_local'"`
Expected: uma linha com `"name": "id_local"`. Se vier vazio, apague o estado local (só dados de teste) e migre de novo: `rm -rf .wrangler/state/v3/d1 .wrangler/state/v3/r2` e `npm run sistema:migrar-local`.

Run: `npm run sistema:semear-local`
Expected: `✔ .wrangler\semente-local.sql gerado` e a execução sem erro. Rodar de novo não duplica nada e renova o código `123456`.

- [ ] **Step 9: Conferir no servidor local**

Run (em segundo plano): `npm run sistema:dev`
Depois:
- `curl -sI http://localhost:8788/sistema/` → `200`, **uma** `content-security-policy` com `script-src 'self'`, `permissions-policy` com `camera=(self)` e `x-robots-tag: noindex, nofollow`.
- `curl -sI http://localhost:8788/` → a CSP do site continua a de antes (com `challenges.cloudflare.com`) e `camera=()`.
- Abrir `http://localhost:8788/sistema/` no navegador: título "RELATÓRIOS" e "App do tablet em construção.". No console, só os 404 de `manifest.webmanifest` e dos ícones, que chegam na Task 10.

Encerre o servidor (e o `workerd.exe` filho, se continuar ouvindo a porta 8788).

- [ ] **Step 10: Commit**

```bash
git add package.json package-lock.json build.mjs _headers scripts/copiar-vendor.mjs scripts/semear-local.mjs sistema/
git commit -m "Adiciona a base do app do tablet: Preact sem build, visual e dados de exemplo"
```

---

### Task 2: Formatos, rotas e técnico atual

**Files:**
- Create: `sistema/js/formato.js`, `sistema/js/rotas.js`, `sistema/js/tecnico.js`
- Test: `test/sistema/ajuda-sistema.js`, `test/sistema/basicos.test.js`

**Interfaces:**
- Produces:
  - `formato.js`: `dataCurta(iso) → "27/11/2026"`, `dataHora(iso) → "27/11/2026 14:05"`, `hojeBrasilia(agora?) → "2026-11-27"`, `haQuanto(iso, agora?) → string`, `lerNumero(texto) → { ok: true, valor: number|null } | { ok: false }`, `numeroBr(n) → string`, `nomeEquipamento(e) → string`, `ROTULO_ESTADO`, `ROTULO_ETAPA`, `ROTULO_SITUACAO`, `ROTULO_STATUS`.
  - `rotas.js`: `ABAS`, `lerRota(hash) → { nome: "inicio"|"ativar"|"quem"|"novo" } | { nome: "relatorio", id, aba } | { nome: "historico", id }`, `caminhoRelatorio(id, aba = "checklist") → "#/relatorio/<id>/<aba>"`.
  - `tecnico.js`: `LIMITE_INATIVO_MS`, `criarTecnicoAtual({ armazenamento, agora? }) → { obter() → {id,nome}|null, definir({id,nome}), limpar(), tocar(), conferir(), assinar(fn) → cancelar }`.
  - `ajuda-sistema.js`: `armazenamentoFalso(inicial?)` (localStorage em memória, com `length`/`key`), `agendadorFalso() → { agendar, cancelar, esperas, rodar() }`.

- [ ] **Step 1: Escrever os auxiliares e os testes (vão falhar)**

Arquivo `test/sistema/ajuda-sistema.js`:

```js
/**
 * ajuda-sistema.js | Falsos para testar a lógica do front sem navegador:
 * localStorage em memória, relógio manual e agendador manual.
 */

export function armazenamentoFalso(inicial = {}) {
  const dados = new Map(Object.entries(inicial));
  return {
    get length() {
      return dados.size;
    },
    key: (i) => [...dados.keys()][i] ?? null,
    getItem: (k) => (dados.has(k) ? dados.get(k) : null),
    setItem: (k, v) => dados.set(k, String(v)),
    removeItem: (k) => dados.delete(k),
    dados,
  };
}

/** Agendador que só roda quando o teste manda (avancar). */
export function agendadorFalso() {
  let proximo = 1;
  const pendentes = new Map();
  return {
    agendar: (fn, ms) => {
      const id = proximo++;
      pendentes.set(id, { fn, ms });
      return id;
    },
    cancelar: (id) => pendentes.delete(id),
    /** Esperas agendadas, em ms, na ordem. */
    get esperas() {
      return [...pendentes.values()].map((p) => p.ms);
    },
    /** Roda tudo o que está agendado. */
    rodar() {
      const agora = [...pendentes.entries()];
      pendentes.clear();
      for (const [, p] of agora) p.fn();
    },
  };
}
```

Arquivo `test/sistema/basicos.test.js`:

```js
import { describe, it, expect } from "vitest";
import { haQuanto, dataCurta, dataHora, hojeBrasilia, lerNumero, numeroBr, nomeEquipamento } from "../../sistema/js/formato.js";
import { lerRota } from "../../sistema/js/rotas.js";
import { criarTecnicoAtual, LIMITE_INATIVO_MS } from "../../sistema/js/tecnico.js";
import { armazenamentoFalso } from "./ajuda-sistema.js";

describe("formato", () => {
  const agora = new Date("2026-11-27T15:00:00.000Z");
  const antes = (ms) => new Date(agora.getTime() - ms).toISOString();

  it("haQuanto em faixas", () => {
    expect(haQuanto(antes(20 * 1000), agora)).toBe("agora mesmo");
    expect(haQuanto(antes(5 * 60 * 1000), agora)).toBe("há 5 min");
    expect(haQuanto(antes(2 * 60 * 60 * 1000 + 59 * 60 * 1000), agora)).toBe("há 2 h");
    expect(haQuanto(antes(30 * 60 * 60 * 1000), agora)).toBe("ontem");
    expect(haQuanto(antes(3 * 24 * 60 * 60 * 1000), agora)).toBe("há 3 dias");
    expect(haQuanto("2026-10-01T12:00:00.000Z", agora)).toBe("01/10/2026");
    expect(haQuanto(null, agora)).toBe("");
  });

  it("datas no horário de Brasília (UTC−3)", () => {
    // 01:30 UTC do dia 28 ainda é dia 27 em Brasília.
    expect(dataCurta("2026-11-28T01:30:00.000Z")).toBe("27/11/2026");
    expect(dataHora("2026-11-28T01:30:00.000Z")).toBe("27/11/2026 22:30");
    expect(hojeBrasilia(new Date("2026-11-28T01:30:00.000Z"))).toBe("2026-11-27");
  });

  it("lerNumero aceita vírgula e ponto, vazio vira null", () => {
    expect(lerNumero("1,5")).toEqual({ ok: true, valor: 1.5 });
    expect(lerNumero(" 0.25 ")).toEqual({ ok: true, valor: 0.25 });
    expect(lerNumero("-2")).toEqual({ ok: true, valor: -2 });
    expect(lerNumero("")).toEqual({ ok: true, valor: null });
    expect(lerNumero("1,2,3")).toEqual({ ok: false });
    expect(lerNumero("abc")).toEqual({ ok: false });
    expect(numeroBr(1.5)).toBe("1,5");
    expect(numeroBr(null)).toBe("");
  });

  it("nomeEquipamento junta só o que existe", () => {
    expect(nomeEquipamento({ fabricante: "SEW", modelo: "S67", tag: "TR-01", numero_serie: null })).toBe("SEW S67 · TAG TR-01");
    expect(nomeEquipamento({ fabricante: null, modelo: null, tag: null, numero_serie: "X" })).toBe("Série X");
    expect(nomeEquipamento({})).toBe("Equipamento sem identificação");
  });
});

describe("rotas", () => {
  it("lê cada rota e cai no início quando não reconhece", () => {
    expect(lerRota("")).toEqual({ nome: "inicio" });
    expect(lerRota("#/")).toEqual({ nome: "inicio" });
    expect(lerRota("#/ativar")).toEqual({ nome: "ativar" });
    expect(lerRota("#/quem")).toEqual({ nome: "quem" });
    expect(lerRota("#/novo")).toEqual({ nome: "novo" });
    expect(lerRota("#/relatorio/12")).toEqual({ nome: "relatorio", id: 12, aba: "checklist" });
    expect(lerRota("#/relatorio/12/fotos")).toEqual({ nome: "relatorio", id: 12, aba: "fotos" });
    expect(lerRota("#/equipamento/7/historico")).toEqual({ nome: "historico", id: 7 });
    for (const ruim of ["#/relatorio/abc", "#/relatorio/0", "#/relatorio/12/festa", "#/qualquer", "#/equipamento/7"]) {
      expect(lerRota(ruim)).toEqual({ nome: "inicio" });
    }
  });
});

describe("técnico atual", () => {
  it("fica escolhido até 10 minutos sem toque; o toque adia o prazo", () => {
    let agora = 1_000_000;
    const armazenamento = armazenamentoFalso();
    const t = criarTecnicoAtual({ armazenamento, agora: () => agora });
    expect(t.obter()).toBeNull();
    t.definir({ id: 3, nome: "Maria" });
    expect(t.obter()).toEqual({ id: 3, nome: "Maria" });

    agora += LIMITE_INATIVO_MS - 1000;
    t.tocar();
    agora += LIMITE_INATIVO_MS - 1000;
    expect(t.obter()).toEqual({ id: 3, nome: "Maria" });
    agora += 1000;
    expect(t.obter()).toBeNull();
  });

  it("sobrevive a um recarregamento e avisa quando expira", () => {
    let agora = 0;
    const armazenamento = armazenamentoFalso();
    criarTecnicoAtual({ armazenamento, agora: () => agora }).definir({ id: 5, nome: "João" });
    const t = criarTecnicoAtual({ armazenamento, agora: () => agora });
    expect(t.obter()).toEqual({ id: 5, nome: "João" });

    const avisos = [];
    t.assinar((v) => avisos.push(v));
    agora += LIMITE_INATIVO_MS;
    t.conferir();
    expect(avisos).toEqual([null]);
    expect(armazenamento.getItem("atra_tecnico")).toBeNull();
  });

  it("ignora o que estiver corrompido no armazenamento", () => {
    const t = criarTecnicoAtual({ armazenamento: armazenamentoFalso({ atra_tecnico: "{lixo" }) });
    expect(t.obter()).toBeNull();
  });
});
```

- [ ] **Step 2: Rodar e confirmar a falha**

Run: `npx vitest run test/sistema/basicos.test.js`
Expected: FAIL (módulos `sistema/js/formato.js`, `rotas.js`, `tecnico.js` inexistentes).

- [ ] **Step 3: Criar os módulos**

Arquivo `sistema/js/formato.js`:

```js
/**
 * formato.js | Textos e números para a tela: "há 2 h", datas no horário de
 * Brasília e números com vírgula. Sem dependência do navegador (testável).
 */

// Brasília é UTC−3 o ano todo (sem horário de verão desde 2019), igual à API.
const BRASILIA_MS = -3 * 60 * 60 * 1000;
const MIN = 60 * 1000;
const HORA = 60 * MIN;
const DIA = 24 * HORA;

const doisDigitos = (n) => String(n).padStart(2, "0");
const emBrasilia = (iso) => new Date(Date.parse(iso) + BRASILIA_MS);

/** "27/11/2026" no dia de Brasília. */
export function dataCurta(iso) {
  const d = emBrasilia(iso);
  return `${doisDigitos(d.getUTCDate())}/${doisDigitos(d.getUTCMonth() + 1)}/${d.getUTCFullYear()}`;
}

/** "27/11/2026 14:05" no horário de Brasília. */
export function dataHora(iso) {
  const d = emBrasilia(iso);
  return `${dataCurta(iso)} ${doisDigitos(d.getUTCHours())}:${doisDigitos(d.getUTCMinutes())}`;
}

/** "2026-11-27": o dia de hoje em Brasília (valor padrão do campo de data das horas). */
export function hojeBrasilia(agora = new Date()) {
  return new Date(agora.getTime() + BRASILIA_MS).toISOString().slice(0, 10);
}

/** "agora mesmo", "há 5 min", "há 2 h", "ontem", "há 3 dias" ou a data. */
export function haQuanto(iso, agora = new Date()) {
  if (!iso) return "";
  const passou = Math.max(0, agora.getTime() - Date.parse(iso));
  if (passou < MIN) return "agora mesmo";
  if (passou < HORA) return `há ${Math.floor(passou / MIN)} min`;
  if (passou < DIA) return `há ${Math.floor(passou / HORA)} h`;
  if (passou < 2 * DIA) return "ontem";
  if (passou < 7 * DIA) return `há ${Math.floor(passou / DIA)} dias`;
  return dataCurta(iso);
}

/**
 * Lê o que o técnico digitou num campo numérico ("1,5", "1.5", " 2 ").
 * Vazio → { ok: true, valor: null }; inválido → { ok: false }.
 */
export function lerNumero(texto) {
  const t = String(texto ?? "").trim().replace(",", ".");
  if (t === "") return { ok: true, valor: null };
  if (!/^-?\d+(\.\d+)?$/.test(t)) return { ok: false };
  return { ok: true, valor: Number(t) };
}

/** 1.5 → "1,5"; null → "". */
export const numeroBr = (n) => (n === null || n === undefined ? "" : String(n).replace(".", ","));

export const ROTULO_ESTADO = { ok: "OK", atencao: "Atenção", substituir: "Substituir", na: "N.A." };
export const ROTULO_ETAPA = { chegada: "Chegada", desmontagem: "Desmontagem", dano: "Dano", montagem: "Montagem", outro: "Outro" };
export const ROTULO_SITUACAO = { trocada: "Trocada", necessaria: "Necessária" };
export const ROTULO_STATUS = { em_andamento: "Em andamento", enviado: "Enviado", recebido: "Recebido", orcado: "Orçado" };

/** "SEW S67 · TAG TR-01 · Série SN-1", só com o que existir. */
export function nomeEquipamento(e) {
  const partes = [[e.fabricante, e.modelo].filter(Boolean).join(" ")];
  if (e.tag) partes.push(`TAG ${e.tag}`);
  if (e.numero_serie) partes.push(`Série ${e.numero_serie}`);
  return partes.filter(Boolean).join(" · ") || "Equipamento sem identificação";
}
```

Arquivo `sistema/js/rotas.js`:

```js
/**
 * rotas.js | Rotas do app por hash (#/...). Só a leitura do endereço fica
 * aqui (testável); o hook que acompanha a mudança está em componentes.js.
 *
 *   #/                         início (relatórios em andamento)
 *   #/ativar                   ativar tablet
 *   #/quem                     quem é você?
 *   #/novo                     novo relatório
 *   #/relatorio/12[/aba]       relatório (aba padrão: checklist)
 *   #/equipamento/7/historico  histórico do equipamento
 */

export const ABAS = ["identificacao", "checklist", "fotos", "pecas", "enviar"];

const id = (texto) => (/^[1-9]\d{0,9}$/.test(texto) ? Number(texto) : null);

export function lerRota(hash) {
  const partes = String(hash || "").replace(/^#\/?/, "").split("/").filter(Boolean);
  const [primeira, segunda, terceira] = partes;

  if (partes.length === 0) return { nome: "inicio" };
  if (partes.length === 1 && ["ativar", "quem", "novo"].includes(primeira)) return { nome: primeira };
  if (primeira === "relatorio" && id(segunda) && partes.length <= 3) {
    if (terceira === undefined) return { nome: "relatorio", id: id(segunda), aba: "checklist" };
    if (ABAS.includes(terceira)) return { nome: "relatorio", id: id(segunda), aba: terceira };
  }
  if (primeira === "equipamento" && id(segunda) && terceira === "historico" && partes.length === 3) {
    return { nome: "historico", id: id(segunda) };
  }
  return { nome: "inicio" };
}

export const caminhoRelatorio = (relatorioId, aba = "checklist") => `#/relatorio/${relatorioId}/${aba}`;
```

Arquivo `sistema/js/tecnico.js`:

```js
/**
 * tecnico.js | Quem está usando o tablet agora. É identificação, não login:
 * o técnico toca no nome e fica escolhido até 10 minutos sem toque.
 * Guardado no localStorage para sobreviver a um recarregamento da página.
 */

export const LIMITE_INATIVO_MS = 10 * 60 * 1000;
const CHAVE = "atra_tecnico";
// Gravar a cada toque seria escrita demais; 15 s de folga não mudam nada.
const INTERVALO_GRAVACAO_MS = 15 * 1000;

/**
 * @param {{ armazenamento: Storage, agora?: () => number }} deps
 */
export function criarTecnicoAtual({ armazenamento, agora = () => Date.now() }) {
  const ouvintes = new Set();
  let atual = ler();
  let ultimaGravacao = 0;

  function ler() {
    try {
      const t = JSON.parse(armazenamento.getItem(CHAVE));
      return t && Number.isInteger(t.id) && typeof t.nome === "string" && Number.isFinite(t.ultimoToque) ? t : null;
    } catch {
      return null;
    }
  }

  function gravar() {
    if (atual) armazenamento.setItem(CHAVE, JSON.stringify(atual));
    else armazenamento.removeItem(CHAVE);
  }

  function avisar() {
    for (const fn of ouvintes) fn(obter());
  }

  /** O técnico escolhido, ou null se ninguém escolheu ou passou do limite. */
  function obter() {
    if (atual && agora() - atual.ultimoToque >= LIMITE_INATIVO_MS) {
      atual = null;
      gravar();
    }
    return atual ? { id: atual.id, nome: atual.nome } : null;
  }

  return {
    obter,
    definir({ id, nome }) {
      atual = { id, nome, ultimoToque: agora() };
      gravar();
      avisar();
    },
    limpar() {
      atual = null;
      gravar();
      avisar();
    },
    /** Chamado a cada toque/tecla: adia o fim dos 10 minutos. */
    tocar() {
      if (!obter()) return;
      const t = agora();
      atual.ultimoToque = t;
      if (t - ultimaGravacao >= INTERVALO_GRAVACAO_MS) {
        ultimaGravacao = t;
        gravar();
      }
    },
    /** Confere se os 10 minutos passaram; se sim, avisa (a tela volta para "Quem é você?"). */
    conferir() {
      const antes = atual;
      if (antes && !obter()) avisar();
    },
    assinar(fn) {
      ouvintes.add(fn);
      return () => ouvintes.delete(fn);
    },
  };
}
```

- [ ] **Step 4: Rodar e confirmar que passa**

Run: `npx vitest run test/sistema/basicos.test.js`
Expected: PASS (8 testes).

- [ ] **Step 5: Commit**

```bash
git add sistema/js/formato.js sistema/js/rotas.js sistema/js/tecnico.js test/sistema/ajuda-sistema.js test/sistema/basicos.test.js
git commit -m "Adiciona formatos, rotas e técnico atual do app do tablet"
```

---

### Task 3: Cliente da API

**Files:**
- Create: `sistema/js/api.js`
- Test: `test/sistema/api.test.js`

**Interfaces:**
- Produces:
  - `class ErroApi extends Error` com `status` (0 = sem rede), `codigo` (`"rede"` quando status 0), `campos`, `faltando`, `statusAtual`, e o getter `temporario` (status 0, ≥ 500 ou 429).
  - `criarApi({ fetch, tecnicoId?, aoPerderSessao? }) → { chamar(metodo, caminho, { corpo?, form?, tecnico? }) → Promise<{ status, dados }>, get(caminho), post(caminho, corpo, opcoes?), patch(caminho, corpo, opcoes?), del(caminho, opcoes?) }` — os atalhos devolvem só `dados`. Escrita manda `X-Tecnico` (o `tecnico` das opções vence o técnico atual). 401 `sem_sessao` chama `aoPerderSessao`.
  - `query(params) → "?a=1&b=2"` (ignora vazios).

- [ ] **Step 1: Escrever os testes (vão falhar)**

Arquivo `test/sistema/api.test.js`:

```js
import { describe, it, expect, vi } from "vitest";
import { criarApi, ErroApi, query } from "../../sistema/js/api.js";

const resposta = (status, corpo) =>
  new Response(corpo === undefined ? null : JSON.stringify(corpo), {
    status,
    headers: corpo === undefined ? {} : { "Content-Type": "application/json; charset=utf-8" },
  });

describe("api", () => {
  it("GET devolve os dados e não manda X-Tecnico", async () => {
    const fetch = vi.fn(async () => resposta(200, { papel: "tablet", nome: "Tablet 1" }));
    const api = criarApi({ fetch, tecnicoId: () => 3 });
    expect(await api.get("/api/sessao")).toEqual({ papel: "tablet", nome: "Tablet 1" });
    const [caminho, init] = fetch.mock.calls[0];
    expect(caminho).toBe("/api/sessao");
    expect(init).toMatchObject({ method: "GET", credentials: "same-origin" });
    expect(init.headers).toEqual({});
  });

  it("escrita manda JSON e o X-Tecnico do técnico atual (ou o forçado)", async () => {
    const fetch = vi.fn(async () => resposta(201, { id: 9 }));
    const api = criarApi({ fetch, tecnicoId: () => 3 });
    expect(await api.post("/api/relatorios/1/pecas", { descricao: "x" })).toEqual({ id: 9 });
    expect(fetch.mock.calls[0][1]).toMatchObject({
      method: "POST",
      body: JSON.stringify({ descricao: "x" }),
      headers: { "Content-Type": "application/json", "X-Tecnico": "3" },
    });
    await api.patch("/api/relatorios/1", { observacoes: "y" }, { tecnico: 7 });
    expect(fetch.mock.calls[1][1].headers["X-Tecnico"]).toBe("7");
  });

  it("FormData vai sem Content-Type (o navegador põe o boundary)", async () => {
    const fetch = vi.fn(async () => resposta(201, { id: 1 }));
    const api = criarApi({ fetch, tecnicoId: () => 3 });
    const form = new FormData();
    form.append("etapa", "chegada");
    await api.chamar("POST", "/api/relatorios/1/fotos", { form });
    const init = fetch.mock.calls[0][1];
    expect(init.body).toBe(form);
    expect(init.headers).toEqual({ "X-Tecnico": "3" });
  });

  it("erro da API vira ErroApi com os extras do contrato", async () => {
    const fetch = vi.fn(async () =>
      resposta(409, { erro: "Este relatório já foi enviado por Maria.", codigo: "nao_editavel", status_atual: "enviado" })
    );
    const api = criarApi({ fetch });
    const erro = await api.patch("/api/relatorios/1", {}).catch((e) => e);
    expect(erro).toBeInstanceOf(ErroApi);
    expect(erro).toMatchObject({ status: 409, codigo: "nao_editavel", statusAtual: "enviado", message: "Este relatório já foi enviado por Maria." });
    expect(erro.temporario).toBe(false);
  });

  it("sem rede vira status 0 / rede, e é temporário", async () => {
    const api = criarApi({ fetch: async () => { throw new TypeError("Failed to fetch"); } });
    const erro = await api.get("/api/sessao").catch((e) => e);
    expect(erro).toMatchObject({ status: 0, codigo: "rede", message: "Sem conexão com o servidor." });
    expect(erro.temporario).toBe(true);
    expect(new ErroApi(503).temporario).toBe(true);
    expect(new ErroApi(429, { codigo: "muitas_tentativas" }).temporario).toBe(true);
  });

  it("401 sem_sessao avisa quem cuida da sessão", async () => {
    const aoPerderSessao = vi.fn();
    const api = criarApi({ fetch: async () => resposta(401, { erro: "Sessão expirada.", codigo: "sem_sessao" }), aoPerderSessao });
    await api.get("/api/relatorios").catch(() => {});
    expect(aoPerderSessao).toHaveBeenCalledOnce();
  });

  it("query ignora vazios", () => {
    expect(query({ status: "em_andamento", q: "", pagina: 2, os: null })).toBe("?status=em_andamento&pagina=2");
    expect(query({})).toBe("");
  });
});
```

- [ ] **Step 2: Rodar e confirmar a falha**

Run: `npx vitest run test/sistema/api.test.js`
Expected: FAIL (`sistema/js/api.js` inexistente).

- [ ] **Step 3: Criar `sistema/js/api.js`**

```js
/**
 * api.js | Conversa com a API (/api). Toda resposta de erro vira ErroApi,
 * com status, código e extras do contrato (docs/sistema-api.md). Falta de
 * rede vira ErroApi com status 0 e código "rede".
 */

export class ErroApi extends Error {
  /**
   * @param {number} status  status HTTP (0 = sem conexão)
   * @param {object} dados   corpo de erro da API: { erro, codigo, campos, faltando, status_atual }
   */
  constructor(status, dados = {}) {
    super(dados.erro || (status === 0 ? "Sem conexão com o servidor." : "Algo deu errado. Tente de novo."));
    this.status = status;
    this.codigo = dados.codigo ?? (status === 0 ? "rede" : null);
    this.campos = dados.campos ?? null;
    this.faltando = dados.faltando ?? null;
    this.statusAtual = dados.status_atual ?? null;
  }

  /** Vale tentar de novo mais tarde (rede, servidor fora, limite de tentativas). */
  get temporario() {
    return this.status === 0 || this.status >= 500 || this.status === 429;
  }
}

/**
 * @param {object} deps
 * @param {typeof fetch} deps.fetch
 * @param {() => number|null} [deps.tecnicoId]  técnico atual, para o X-Tecnico
 * @param {(erro: ErroApi) => void} [deps.aoPerderSessao]  chamado em 401 sem_sessao
 */
export function criarApi({ fetch, tecnicoId = () => null, aoPerderSessao = () => {} }) {
  /**
   * @param {string} metodo
   * @param {string} caminho  ex.: "/api/relatorios/12"
   * @param {{ corpo?: object, form?: FormData, tecnico?: number }} [opcoes]
   *   tecnico: força o X-Tecnico (a fila manda o técnico que fez a alteração)
   * @returns {Promise<{ status: number, dados: any }>}
   */
  async function chamar(metodo, caminho, { corpo, form, tecnico } = {}) {
    const cabecalhos = {};
    let body;
    if (form) {
      body = form;
    } else if (corpo !== undefined) {
      cabecalhos["Content-Type"] = "application/json";
      body = JSON.stringify(corpo);
    }
    if (metodo !== "GET") {
      const t = tecnico ?? tecnicoId();
      if (t) cabecalhos["X-Tecnico"] = String(t);
    }

    let resposta;
    try {
      resposta = await fetch(caminho, { method: metodo, headers: cabecalhos, body, credentials: "same-origin" });
    } catch {
      throw new ErroApi(0);
    }
    const tipo = resposta.headers.get("Content-Type") || "";
    const dados = tipo.includes("application/json") ? await resposta.json().catch(() => ({})) : {};
    if (!resposta.ok) {
      const erro = new ErroApi(resposta.status, dados);
      if (erro.codigo === "sem_sessao") aoPerderSessao(erro);
      throw erro;
    }
    return { status: resposta.status, dados };
  }

  const so = (metodo) => async (caminho, corpo, opcoes = {}) => (await chamar(metodo, caminho, { corpo, ...opcoes })).dados;

  return {
    chamar,
    get: async (caminho) => (await chamar("GET", caminho)).dados,
    post: so("POST"),
    patch: so("PATCH"),
    del: async (caminho, opcoes = {}) => (await chamar("DELETE", caminho, opcoes)).dados,
  };
}

/** Monta "?a=1&b=2" ignorando valores vazios. */
export function query(params) {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== null && v !== "") p.set(k, String(v));
  const s = p.toString();
  return s ? `?${s}` : "";
}
```

- [ ] **Step 4: Rodar e confirmar que passa**

Run: `npx vitest run test/sistema/api.test.js`
Expected: PASS (7 testes).

- [ ] **Step 5: Commit**

```bash
git add sistema/js/api.js test/sistema/api.test.js
git commit -m "Adiciona o cliente da API do app do tablet"
```

---

### Task 4: Fila de salvamento

**Files:**
- Create: `sistema/js/fila.js`
- Test: `test/sistema/fila.test.js`

**Interfaces:**
- Consumes: `ErroApi` e o `chamar` de `criarApi` (Task 3).
- Produces:
  - `ESPERAS_MS = [1000, 2000, 5000, 10000, 30000]`; `marcador(idLocal) → "{local:<idLocal>}"`.
  - `criarFila({ api, armazenamento, agendar?, cancelar?, gerarId? })` com:
    - `adicionar(relatorioId, { metodo, caminho, corpo?, tecnicoId, idLocal? }) → Promise` (enfileira, grava e tenta enviar; PATCH seguido no mesmo caminho é mesclado; com `idLocal`, o corpo ganha `id_local`);
    - `pendentes(relatorioId) → number`; `estado(relatorioId) → "salvo"|"salvando"|"tentando"|"pausado"`;
    - `idServidor(relatorioId, idLocal) → number|undefined`;
    - `acordar() → Promise`; `retomar({ tecnicoId? }) → Promise`; `processar() → Promise`; `pausa` (getter: `null`|`"sem_sessao"`|`"tecnico_invalido"`);
    - `assinar(fn) → cancelar`, com eventos `{ tipo: "mudou", relatorioId }`, `{ tipo: "confirmado", relatorioId, op, dados }`, `{ tipo: "descartado", relatorioId, op, erro }`, `{ tipo: "nao_editavel", relatorioId, erro, descartadas }`, `{ tipo: "pausa", motivo, erro }`.
  - Gravação: chave `atra_fila:<relatorioId>` = `{ ops, ids }`, apagada quando a fila esvazia. A fila **não** envia sozinha ao ser criada: quem cria chama `acordar()` (Task 7).

- [ ] **Step 1: Escrever os testes (vão falhar)**

Arquivo `test/sistema/fila.test.js`:

```js
import { describe, it, expect, vi } from "vitest";
import { criarFila, marcador, ESPERAS_MS } from "../../sistema/js/fila.js";
import { ErroApi } from "../../sistema/js/api.js";
import { armazenamentoFalso, agendadorFalso } from "./ajuda-sistema.js";

/** API falsa: cada chamada consome a próxima resposta da lista (dados ou ErroApi). */
function apiFalsa(respostas = []) {
  const chamadas = [];
  return {
    chamadas,
    chamar: vi.fn(async (metodo, caminho, opcoes) => {
      chamadas.push({ metodo, caminho, corpo: opcoes.corpo, tecnico: opcoes.tecnico });
      const r = respostas.length ? respostas.shift() : { ok: true };
      if (r instanceof ErroApi) throw r;
      return { status: 200, dados: r };
    }),
  };
}

function montar(respostas, armazenamento = armazenamentoFalso()) {
  const api = apiFalsa(respostas);
  const relogio = agendadorFalso();
  let n = 0;
  const fila = criarFila({ api, armazenamento, agendar: relogio.agendar, cancelar: relogio.cancelar, gerarId: () => `op${++n}` });
  const eventos = [];
  fila.assinar((e) => e.tipo !== "mudou" && eventos.push(e));
  return { api, relogio, fila, eventos, armazenamento };
}

const patch = (caminho, corpo, tecnicoId = 3) => ({ metodo: "PATCH", caminho, corpo, tecnicoId });

describe("fila de salvamento", () => {
  it("envia em ordem, com o técnico de cada alteração, e limpa o armazenamento", async () => {
    const { api, fila, armazenamento } = montar();
    fila.adicionar(1, patch("/api/relatorios/1/itens/10", { valor_estado: "ok" }, 3));
    fila.adicionar(1, patch("/api/relatorios/1/itens/11", { valor_numero: 0.2 }, 5));
    expect(armazenamento.getItem("atra_fila:1")).not.toBeNull();
    await fila.processar();
    expect(api.chamadas).toEqual([
      { metodo: "PATCH", caminho: "/api/relatorios/1/itens/10", corpo: { valor_estado: "ok" }, tecnico: 3 },
      { metodo: "PATCH", caminho: "/api/relatorios/1/itens/11", corpo: { valor_numero: 0.2 }, tecnico: 5 },
    ]);
    expect(fila.pendentes(1)).toBe(0);
    expect(fila.estado(1)).toBe("salvo");
    expect(armazenamento.getItem("atra_fila:1")).toBeNull();
  });

  it("PATCH seguidos no mesmo caminho viram um só (o que já está no ar não é mexido)", async () => {
    let liberar;
    const api = {
      chamadas: [],
      chamar: vi.fn(async (metodo, caminho, { corpo }) => {
        api.chamadas.push(corpo);
        if (api.chamadas.length === 1) await new Promise((r) => (liberar = r));
        return { status: 200, dados: { ok: true } };
      }),
    };
    const fila = criarFila({ api, armazenamento: armazenamentoFalso(), gerarId: () => crypto.randomUUID() });
    const rodando = fila.adicionar(1, patch("/api/relatorios/1", { observacoes: "a" }));
    fila.adicionar(1, patch("/api/relatorios/1", { observacoes: "ab" }));
    fila.adicionar(1, patch("/api/relatorios/1", { defeito_relatado: "x" }));
    expect(fila.pendentes(1)).toBe(2);
    liberar();
    await rodando;
    expect(api.chamadas).toEqual([{ observacoes: "a" }, { observacoes: "ab", defeito_relatado: "x" }]);
  });

  it("sem rede: espera 1 s, 2 s, 5 s... e volta a zero depois de um sucesso", async () => {
    const { api, relogio, fila } = montar([new ErroApi(0), new ErroApi(0), new ErroApi(503), { ok: true }]);
    await fila.adicionar(1, patch("/api/relatorios/1", { observacoes: "a" }));
    expect(fila.estado(1)).toBe("tentando");
    expect(relogio.esperas).toEqual([ESPERAS_MS[0]]);
    relogio.rodar();
    await fila.processar();
    expect(relogio.esperas).toEqual([ESPERAS_MS[1]]);
    relogio.rodar();
    await fila.processar();
    expect(relogio.esperas).toEqual([ESPERAS_MS[2]]);
    relogio.rodar();
    await fila.processar();
    expect(api.chamadas).toHaveLength(4);
    expect(fila.estado(1)).toBe("salvo");
  });

  it("acordar() tenta na hora, sem esperar o tempo agendado", async () => {
    const { api, relogio, fila } = montar([new ErroApi(0), { ok: true }]);
    await fila.adicionar(1, patch("/api/relatorios/1", { observacoes: "a" }));
    await fila.acordar();
    expect(api.chamadas).toHaveLength(2);
    expect(relogio.esperas).toEqual([]);
  });

  it("o que ficou gravado é enviado por uma fila nova (app reaberto)", async () => {
    const armazenamento = armazenamentoFalso();
    const primeira = montar([new ErroApi(0)], armazenamento);
    await primeira.fila.adicionar(4, patch("/api/relatorios/4", { observacoes: "a" }));

    const segunda = montar([], armazenamento);
    expect(segunda.fila.pendentes(4)).toBe(1);
    await segunda.fila.acordar();
    expect(segunda.api.chamadas.map((c) => c.caminho)).toEqual(["/api/relatorios/4"]);
    expect(armazenamento.getItem("atra_fila:4")).toBeNull();
  });

  it("POST leva id_local e o marcador {local:x} é trocado pelo id do servidor", async () => {
    const { api, fila, eventos } = montar([{ id: 77 }, { id: 77 }, { ok: true }]);
    fila.adicionar(1, { metodo: "POST", caminho: "/api/relatorios/1/pecas", corpo: { descricao: "Retentor" }, tecnicoId: 3, idLocal: "abc-123" });
    fila.adicionar(1, patch(`/api/relatorios/1/pecas/${marcador("abc-123")}`, { quantidade: 2 }));
    fila.adicionar(1, { metodo: "DELETE", caminho: `/api/relatorios/1/pecas/${marcador("abc-123")}`, tecnicoId: 3 });
    await fila.processar();
    expect(api.chamadas.map((c) => [c.metodo, c.caminho])).toEqual([
      ["POST", "/api/relatorios/1/pecas"],
      ["PATCH", "/api/relatorios/1/pecas/77"],
      ["DELETE", "/api/relatorios/1/pecas/77"],
    ]);
    expect(api.chamadas[0].corpo).toEqual({ descricao: "Retentor", id_local: "abc-123" });
    expect(eventos[0]).toMatchObject({ tipo: "confirmado", relatorioId: 1, dados: { id: 77 } });
  });

  it("alteração de registro cujo POST foi descartado também é descartada", async () => {
    const { api, fila, eventos } = montar([new ErroApi(400, { erro: "Dados inválidos.", campos: { quantidade: "obrigatório" } })]);
    fila.adicionar(1, { metodo: "POST", caminho: "/api/relatorios/1/pecas", corpo: {}, tecnicoId: 3, idLocal: "abc-123" });
    fila.adicionar(1, patch(`/api/relatorios/1/pecas/${marcador("abc-123")}`, { quantidade: 2 }));
    await fila.processar();
    expect(api.chamadas).toHaveLength(1);
    expect(eventos.map((e) => e.tipo)).toEqual(["descartado", "descartado"]);
    expect(fila.pendentes(1)).toBe(0);
  });

  it("409 nao_editavel descarta a fila daquele relatório e não mexe na dos outros", async () => {
    const { api, fila, eventos } = montar([new ErroApi(409, { codigo: "nao_editavel", erro: "Já foi enviado." }), { ok: true }]);
    fila.adicionar(1, patch("/api/relatorios/1", { observacoes: "a" }));
    fila.adicionar(1, patch("/api/relatorios/1/itens/3", { valor_estado: "ok" }));
    await fila.processar();
    fila.adicionar(2, patch("/api/relatorios/2", { observacoes: "b" }));
    await fila.processar();
    expect(eventos[0]).toMatchObject({ tipo: "nao_editavel", relatorioId: 1 });
    expect(eventos[0].descartadas).toHaveLength(2);
    expect(api.chamadas.map((c) => c.caminho)).toEqual(["/api/relatorios/1", "/api/relatorios/2"]);
    expect(fila.pendentes(1)).toBe(0);
  });

  it("técnico inválido pausa tudo; retomar com outro técnico reenvia em nome dele", async () => {
    const { api, fila, eventos } = montar([new ErroApi(400, { codigo: "tecnico_invalido" })]);
    await fila.adicionar(1, patch("/api/relatorios/1", { observacoes: "a" }, 3));
    expect(fila.pausa).toBe("tecnico_invalido");
    expect(fila.estado(1)).toBe("pausado");
    expect(eventos).toContainEqual(expect.objectContaining({ tipo: "pausa", motivo: "tecnico_invalido" }));
    await fila.adicionar(2, patch("/api/relatorios/2", { observacoes: "b" }, 3));
    expect(api.chamadas).toHaveLength(1);

    await fila.retomar({ tecnicoId: 8 });
    expect(api.chamadas.slice(1).map((c) => [c.caminho, c.tecnico])).toEqual([
      ["/api/relatorios/1", 8],
      ["/api/relatorios/2", 8],
    ]);
  });

  it("sessão perdida pausa sem trocar o técnico", async () => {
    const { api, fila } = montar([new ErroApi(401, { codigo: "sem_sessao" })]);
    await fila.adicionar(1, patch("/api/relatorios/1", { observacoes: "a" }, 3));
    expect(fila.pausa).toBe("sem_sessao");
    await fila.retomar({ tecnicoId: 8 });
    expect(api.chamadas.map((c) => c.tecnico)).toEqual([3, 3]);
  });

  it("DELETE com 404 conta como feito; 400 de validação descarta só aquela alteração", async () => {
    const { api, fila, eventos } = montar([new ErroApi(404), new ErroApi(400, { erro: "Dados inválidos." }), { ok: true }]);
    fila.adicionar(1, { metodo: "DELETE", caminho: "/api/relatorios/1/pecas/5", tecnicoId: 3 });
    fila.adicionar(1, patch("/api/relatorios/1/pecas/6", { quantidade: -1 }));
    fila.adicionar(1, patch("/api/relatorios/1/pecas/7", { quantidade: 1 }));
    await fila.processar();
    expect(api.chamadas).toHaveLength(3);
    expect(eventos.map((e) => e.tipo)).toEqual(["descartado", "confirmado"]);
    expect(eventos[0].erro.message).toBe("Dados inválidos.");
  });
});
```

- [ ] **Step 2: Rodar e confirmar a falha**

Run: `npx vitest run test/sistema/fila.test.js`
Expected: FAIL (`sistema/js/fila.js` inexistente).

- [ ] **Step 3: Criar `sistema/js/fila.js`**

```js
/**
 * fila.js | Fila de salvamento do tablet. Toda alteração de um relatório
 * entra aqui, fica gravada no localStorage (uma chave por relatório) e só
 * sai quando a API confirma. Fechar o app não perde nada.
 *
 * Regras (contrato em docs/sistema-api.md):
 *   - uma fila por relatório, enviada em ordem, uma alteração por vez;
 *   - rede, 5xx e 429: tenta de novo com espera crescente (1 s, 2 s, 5 s,
 *     10 s, depois a cada 30 s) ou na hora, com acordar();
 *   - 401 sem_sessao e 400 tecnico_invalido: pausa TUDO até retomar();
 *   - 409 nao_editavel: o relatório foi enviado; descarta a fila dele;
 *   - DELETE com 404: já tinha sido apagado; conta como feito;
 *   - outros erros (validação, limite): descarta só aquela alteração.
 *
 * Criações (POST) levam id_local. Uma alteração posterior do mesmo registro
 * pode ser enfileirada antes de o POST voltar: o caminho usa o marcador
 * {local:<id_local>}, trocado pelo id do servidor na hora do envio.
 */
import { ErroApi } from "./api.js";

export const ESPERAS_MS = [1000, 2000, 5000, 10000, 30000];
const PREFIXO = "atra_fila:";
const MARCADOR = /\{local:([A-Za-z0-9-]+)\}/g;

/** Marcador de caminho para um registro que ainda não tem id no servidor. */
export const marcador = (idLocal) => `{local:${idLocal}}`;

/**
 * @param {object} deps
 * @param {{ chamar: Function }} deps.api                 de criarApi()
 * @param {Storage} deps.armazenamento                    localStorage (ou um falso nos testes)
 * @param {(fn: Function, ms: number) => any} [deps.agendar]
 * @param {(t: any) => void} [deps.cancelar]
 * @param {() => string} [deps.gerarId]
 */
export function criarFila({
  api,
  armazenamento,
  agendar = (fn, ms) => setTimeout(fn, ms),
  cancelar = (t) => clearTimeout(t),
  gerarId = () => crypto.randomUUID(),
}) {
  /** relatorioId → { ops, ids, emVoo, tentativa, timer, rodando } */
  const filas = new Map();
  const ouvintes = new Set();
  let pausa = null; // null | "sem_sessao" | "tecnico_invalido"

  // Recupera o que ficou gravado (app fechado com alterações pendentes).
  for (let i = 0; i < armazenamento.length; i++) {
    const chave = armazenamento.key(i);
    if (!chave?.startsWith(PREFIXO)) continue;
    try {
      const { ops, ids } = JSON.parse(armazenamento.getItem(chave));
      if (Array.isArray(ops) && ops.length) filas.set(Number(chave.slice(PREFIXO.length)), novaFila(ops, ids));
    } catch {
      // Chave corrompida: não há o que salvar dela.
    }
  }

  function novaFila(ops = [], ids = {}) {
    return { ops, ids: ids || {}, emVoo: null, tentativa: 0, timer: null, rodando: null };
  }

  function fila(relatorioId) {
    if (!filas.has(relatorioId)) filas.set(relatorioId, novaFila());
    return filas.get(relatorioId);
  }

  function gravar(relatorioId) {
    const f = filas.get(relatorioId);
    if (f && f.ops.length) {
      armazenamento.setItem(PREFIXO + relatorioId, JSON.stringify({ ops: f.ops, ids: f.ids }));
    } else {
      armazenamento.removeItem(PREFIXO + relatorioId);
      if (f && !f.rodando && !f.timer) filas.delete(relatorioId);
    }
  }

  function emitir(evento) {
    for (const fn of ouvintes) fn(evento);
  }

  /** Troca os marcadores {local:x} pelo id do servidor; null se algum ainda não existe. */
  function resolver(f, caminho) {
    let faltou = false;
    const pronto = caminho.replace(MARCADOR, (_, idLocal) => {
      if (f.ids[idLocal] === undefined) faltou = true;
      return String(f.ids[idLocal]);
    });
    return faltou ? null : pronto;
  }

  function tirar(f, op) {
    const i = f.ops.indexOf(op);
    if (i >= 0) f.ops.splice(i, 1);
  }

  async function laco(relatorioId) {
    const f = fila(relatorioId);
    while (!pausa && !f.timer && f.ops.length) {
      const op = f.ops[0];
      const caminho = resolver(f, op.caminho);
      if (caminho === null) {
        // O POST que criaria este registro foi descartado: não há o que alterar.
        tirar(f, op);
        gravar(relatorioId);
        emitir({ tipo: "descartado", relatorioId, op, erro: new ErroApi(404, { erro: "O registro não chegou a ser criado." }) });
        continue;
      }

      f.emVoo = op;
      emitir({ tipo: "mudou", relatorioId });
      try {
        const { dados } = await api.chamar(op.metodo, caminho, { corpo: op.corpo, tecnico: op.tecnicoId });
        if (op.idLocal && dados && dados.id !== undefined) f.ids[op.idLocal] = dados.id;
        tirar(f, op);
        f.tentativa = 0;
        emitir({ tipo: "confirmado", relatorioId, op, dados });
      } catch (e) {
        tratarErro(relatorioId, f, op, e instanceof ErroApi ? e : new ErroApi(0));
      } finally {
        f.emVoo = null;
        gravar(relatorioId);
        emitir({ tipo: "mudou", relatorioId });
      }
    }
  }

  function tratarErro(relatorioId, f, op, erro) {
    if (erro.temporario) {
      const espera = ESPERAS_MS[Math.min(f.tentativa, ESPERAS_MS.length - 1)];
      f.tentativa++;
      f.timer = agendar(() => {
        f.timer = null;
        disparar(relatorioId);
      }, espera);
    } else if (erro.codigo === "sem_sessao" || erro.codigo === "tecnico_invalido") {
      pausa = erro.codigo;
      emitir({ tipo: "pausa", motivo: erro.codigo, erro });
    } else if (erro.codigo === "nao_editavel") {
      const descartadas = f.ops.splice(0);
      emitir({ tipo: "nao_editavel", relatorioId, erro, descartadas });
    } else if (erro.status === 404 && op.metodo === "DELETE") {
      tirar(f, op);
    } else {
      tirar(f, op);
      emitir({ tipo: "descartado", relatorioId, op, erro });
    }
  }

  function disparar(relatorioId) {
    const f = fila(relatorioId);
    if (!f.rodando) {
      f.rodando = laco(relatorioId).finally(() => {
        f.rodando = null;
        gravar(relatorioId);
      });
    }
    return f.rodando;
  }

  function acordar() {
    const promessas = [];
    for (const [relatorioId, f] of filas) {
      if (f.timer) {
        cancelar(f.timer);
        f.timer = null;
      }
      f.tentativa = 0;
      promessas.push(disparar(relatorioId));
    }
    return Promise.all(promessas);
  }

  return {
    /**
     * Enfileira uma alteração e já tenta enviar.
     * @param {number} relatorioId
     * @param {{ metodo: string, caminho: string, corpo?: object, tecnicoId: number, idLocal?: string }} alteracao
     *   idLocal: só em POST de criação (vai também no corpo, como id_local)
     */
    adicionar(relatorioId, { metodo, caminho, corpo, tecnicoId, idLocal }) {
      const f = fila(relatorioId);
      const ultima = f.ops[f.ops.length - 1];
      // Vários PATCH seguidos no mesmo campo (digitação) viram um só.
      if (metodo === "PATCH" && ultima && ultima !== f.emVoo && ultima.metodo === "PATCH" && ultima.caminho === caminho) {
        ultima.corpo = { ...ultima.corpo, ...corpo };
        ultima.tecnicoId = tecnicoId;
      } else {
        const op = { id: gerarId(), metodo, caminho, tecnicoId, criadaEm: new Date().toISOString() };
        if (corpo !== undefined) op.corpo = idLocal ? { ...corpo, id_local: idLocal } : corpo;
        if (idLocal) op.idLocal = idLocal;
        f.ops.push(op);
      }
      gravar(relatorioId);
      emitir({ tipo: "mudou", relatorioId });
      return disparar(relatorioId);
    },

    /** Quantas alterações do relatório ainda não foram confirmadas. */
    pendentes(relatorioId) {
      return filas.get(relatorioId)?.ops.length ?? 0;
    },

    /** "salvo" | "salvando" | "tentando" (sem conexão) | "pausado" */
    estado(relatorioId) {
      const f = filas.get(relatorioId);
      if (!f || !f.ops.length) return "salvo";
      if (pausa) return "pausado";
      if (f.timer) return "tentando";
      return "salvando";
    },

    /** O id do servidor de um registro criado com id_local, se já confirmado. */
    idServidor(relatorioId, idLocal) {
      return filas.get(relatorioId)?.ids[idLocal];
    },

    /** Tenta tudo de novo agora (voltou a conexão, o app voltou ao foco, o app abriu). */
    acordar,

    /**
     * Sai da pausa. Com tecnicoId (depois de "Quem é você?" por técnico
     * inválido), as alterações pendentes passam a ir em nome dele.
     */
    retomar({ tecnicoId } = {}) {
      if (pausa === "tecnico_invalido" && tecnicoId) {
        for (const [relatorioId, f] of filas) {
          for (const op of f.ops) op.tecnicoId = tecnicoId;
          gravar(relatorioId);
        }
      }
      pausa = null;
      return acordar();
    },

    /** Espera as filas pararem (testes e tela de envio). */
    processar() {
      return Promise.all([...filas.keys()].map(disparar));
    },

    get pausa() {
      return pausa;
    },

    /** fn({ tipo: "mudou"|"confirmado"|"descartado"|"nao_editavel"|"pausa", ... }) */
    assinar(fn) {
      ouvintes.add(fn);
      return () => ouvintes.delete(fn);
    },
  };
}
```

- [ ] **Step 4: Rodar e confirmar que passa**

Run: `npx vitest run test/sistema/fila.test.js`
Expected: PASS (11 testes).

- [ ] **Step 5: Commit**

```bash
git add sistema/js/fila.js test/sistema/fila.test.js
git commit -m "Adiciona a fila de salvamento do tablet"
```

---

### Task 5: Fotos (compressão e fila de envio)

**Files:**
- Create: `sistema/js/fotos.js`
- Test: `test/sistema/fotos.test.js`

**Interfaces:**
- Consumes: `ErroApi` e `chamar` (Task 3).
- Produces:
  - `LADO_MAXIMO = 1600`, `QUALIDADE_JPEG = 0.8`, `dimensoesAlvo(largura, altura, ladoMax?) → { largura, altura }`.
  - `comprimir(arquivo) → Promise<Blob>` (só no navegador: JPEG, lado maior 1600).
  - `armazemIndexedDb(nome?)` e `armazemMemoria()` com `{ listar(), salvar(registro), remover(idLocal) }`.
  - `criarFilaFotos({ api, armazem, gerarId? }) → { adicionar({ relatorioId, blob, etapa, legenda?, tecnicoId }) → Promise<idLocal>, listar(relatorioId), tentarDeNovo(idLocal), acordar(), descartar(idLocal), alterar(idLocal, { etapa?, legenda? }), assinar(fn) }`. Registro: `{ idLocal, relatorioId, blob, etapa, legenda, tecnicoId, estado: "pendente"|"enviando"|"falhou"|"erro", mensagem, criadaEm }`. Eventos: `mudou`, `{ tipo: "enviada", relatorioId, idLocal, foto }`, `{ tipo: "nao_editavel", relatorioId, erro }`.

- [ ] **Step 1: Escrever os testes (vão falhar)**

Arquivo `test/sistema/fotos.test.js`:

```js
import { describe, it, expect, vi } from "vitest";
import { dimensoesAlvo, criarFilaFotos, armazemMemoria } from "../../sistema/js/fotos.js";
import { ErroApi } from "../../sistema/js/api.js";

describe("dimensões da foto", () => {
  it("reduz o lado maior para 1600 mantendo a proporção; não amplia", () => {
    expect(dimensoesAlvo(4000, 3000)).toEqual({ largura: 1600, altura: 1200 });
    expect(dimensoesAlvo(3000, 4000)).toEqual({ largura: 1200, altura: 1600 });
    expect(dimensoesAlvo(800, 600)).toEqual({ largura: 800, altura: 600 });
    expect(dimensoesAlvo(1601, 1)).toEqual({ largura: 1600, altura: 1 });
  });
});

describe("fila de fotos", () => {
  const blob = new Blob([new Uint8Array([0xff, 0xd8, 0xff])], { type: "image/jpeg" });

  function montar(respostas) {
    const chamadas = [];
    const api = {
      chamar: vi.fn(async (metodo, caminho, { form, tecnico }) => {
        chamadas.push({ caminho, tecnico, etapa: form.get("etapa"), legenda: form.get("legenda"), idLocal: form.get("id_local"), arquivo: form.get("arquivo") });
        const r = respostas.shift();
        if (r instanceof ErroApi) throw r;
        return { status: 201, dados: r };
      }),
    };
    let n = 0;
    const fila = criarFilaFotos({ api, armazem: armazemMemoria(), gerarId: () => `foto-${++n}` });
    const eventos = [];
    fila.assinar((e) => e.tipo !== "mudou" && eventos.push(e));
    return { fila, chamadas, eventos };
  }

  it("envia com etapa, legenda e id_local, e some da lista quando o servidor confirma", async () => {
    const { fila, chamadas, eventos } = montar([{ id: 40, url: "/api/fotos/40" }]);
    await fila.adicionar({ relatorioId: 1, blob, etapa: "dano", legenda: "Trinca", tecnicoId: 3 });
    expect(chamadas[0]).toMatchObject({ caminho: "/api/relatorios/1/fotos", tecnico: 3, etapa: "dano", legenda: "Trinca", idLocal: "foto-1" });
    expect(chamadas[0].arquivo.type).toBe("image/jpeg");
    expect(eventos).toEqual([{ tipo: "enviada", relatorioId: 1, idLocal: "foto-1", foto: { id: 40, url: "/api/fotos/40" } }]);
    expect(await fila.listar(1)).toEqual([]);
  });

  it("sem rede fica como 'falhou' e o reenvio usa o mesmo id_local", async () => {
    const { fila, chamadas } = montar([new ErroApi(0), { id: 41 }]);
    await fila.adicionar({ relatorioId: 1, blob, etapa: "chegada", tecnicoId: 3 });
    const [pendente] = await fila.listar(1);
    expect(pendente).toMatchObject({ estado: "falhou", mensagem: "Sem conexão com o servidor." });
    await fila.acordar();
    expect(chamadas.map((c) => c.idLocal)).toEqual(["foto-1", "foto-1"]);
    expect(await fila.listar(1)).toEqual([]);
  });

  it("formato recusado vira 'erro' (não adianta reenviar) e pode ser descartado", async () => {
    const { fila } = montar([new ErroApi(415, { erro: "Formato não aceito. Envie JPEG, PNG ou WebP." })]);
    await fila.adicionar({ relatorioId: 1, blob, etapa: "chegada", tecnicoId: 3 });
    const [r] = await fila.listar(1);
    expect(r).toMatchObject({ estado: "erro", mensagem: "Formato não aceito. Envie JPEG, PNG ou WebP." });
    await fila.acordar();
    await fila.descartar(r.idLocal);
    expect(await fila.listar(1)).toEqual([]);
  });

  it("relatório já enviado: descarta e avisa", async () => {
    const { fila, eventos } = montar([new ErroApi(409, { codigo: "nao_editavel", erro: "Já foi enviado." })]);
    await fila.adicionar({ relatorioId: 1, blob, etapa: "chegada", tecnicoId: 3 });
    expect(eventos[0]).toMatchObject({ tipo: "nao_editavel", relatorioId: 1 });
    expect(await fila.listar(1)).toEqual([]);
  });

  it("etapa e legenda podem mudar antes de subir", async () => {
    const { fila, chamadas } = montar([new ErroApi(0), { id: 9 }]);
    const idLocal = await fila.adicionar({ relatorioId: 1, blob, etapa: "chegada", tecnicoId: 3 });
    await fila.alterar(idLocal, { etapa: "montagem", legenda: "Final" });
    await fila.tentarDeNovo(idLocal);
    expect(chamadas[1]).toMatchObject({ etapa: "montagem", legenda: "Final" });
  });
});
```

- [ ] **Step 2: Rodar e confirmar a falha**

Run: `npx vitest run test/sistema/fotos.test.js`
Expected: FAIL (`sistema/js/fotos.js` inexistente).

- [ ] **Step 3: Criar `sistema/js/fotos.js`**

```js
/**
 * fotos.js | Fotos do tablet: compressão (lado maior 1600 px, JPEG 0,8) e
 * fila de envio própria, porque foto é binária e não cabe no localStorage.
 * A foto fica no IndexedDB até o servidor confirmar; falhou, a miniatura
 * mostra "Tentar de novo". Cada foto leva id_local: reenviar não duplica.
 */
import { ErroApi } from "./api.js";

export const LADO_MAXIMO = 1600;
export const QUALIDADE_JPEG = 0.8;

/** Tamanho final mantendo a proporção; foto pequena não é ampliada. */
export function dimensoesAlvo(largura, altura, ladoMax = LADO_MAXIMO) {
  const maior = Math.max(largura, altura);
  if (maior <= ladoMax) return { largura, altura };
  const fator = ladoMax / maior;
  return { largura: Math.round(largura * fator), altura: Math.round(altura * fator) };
}

/** Só no navegador: reduz e converte para JPEG. Devolve um Blob. */
export async function comprimir(arquivo) {
  const imagem = await createImageBitmap(arquivo, { imageOrientation: "from-image" });
  const { largura, altura } = dimensoesAlvo(imagem.width, imagem.height);
  const tela = document.createElement("canvas");
  tela.width = largura;
  tela.height = altura;
  tela.getContext("2d").drawImage(imagem, 0, 0, largura, altura);
  imagem.close();
  return new Promise((ok, falha) =>
    tela.toBlob((blob) => (blob ? ok(blob) : falha(new Error("Não foi possível comprimir a foto."))), "image/jpeg", QUALIDADE_JPEG)
  );
}

/** Armazém no IndexedDB (navegador). Registros: { idLocal, relatorioId, blob, etapa, legenda, tecnicoId, estado, mensagem, criadaEm }. */
export function armazemIndexedDb(nome = "atra_fotos") {
  const aberto = new Promise((ok, falha) => {
    const pedido = indexedDB.open(nome, 1);
    pedido.onupgradeneeded = () => pedido.result.createObjectStore("fotos", { keyPath: "idLocal" });
    pedido.onsuccess = () => ok(pedido.result);
    pedido.onerror = () => falha(pedido.error);
  });
  const operar = (modo, fn) =>
    aberto.then(
      (db) =>
        new Promise((ok, falha) => {
          const tx = db.transaction("fotos", modo);
          const pedido = fn(tx.objectStore("fotos"));
          tx.oncomplete = () => ok(pedido.result);
          tx.onerror = () => falha(tx.error);
        })
    );
  return {
    listar: () => operar("readonly", (s) => s.getAll()),
    salvar: (registro) => operar("readwrite", (s) => s.put(registro)),
    remover: (idLocal) => operar("readwrite", (s) => s.delete(idLocal)),
  };
}

/** Armazém em memória (testes). */
export function armazemMemoria() {
  const dados = new Map();
  return {
    listar: async () => [...dados.values()].map((r) => ({ ...r })),
    salvar: async (r) => void dados.set(r.idLocal, { ...r }),
    remover: async (idLocal) => void dados.delete(idLocal),
  };
}

/**
 * @param {object} deps
 * @param {{ chamar: Function }} deps.api
 * @param {{ listar, salvar, remover }} deps.armazem
 * @param {() => string} [deps.gerarId]
 */
export function criarFilaFotos({ api, armazem, gerarId = () => crypto.randomUUID() }) {
  const ouvintes = new Set();
  const enviando = new Set();

  const emitir = (evento) => {
    for (const fn of ouvintes) fn(evento);
  };

  async function registro(idLocal) {
    return (await armazem.listar()).find((r) => r.idLocal === idLocal) ?? null;
  }

  async function atualizar(r, mudancas) {
    Object.assign(r, mudancas);
    await armazem.salvar(r);
    emitir({ tipo: "mudou", relatorioId: r.relatorioId });
  }

  async function enviar(idLocal) {
    if (enviando.has(idLocal)) return;
    const r = await registro(idLocal);
    if (!r) return;
    enviando.add(idLocal);
    try {
      await atualizar(r, { estado: "enviando", mensagem: null });
      const form = new FormData();
      form.append("arquivo", new File([r.blob], `${r.idLocal}.jpg`, { type: "image/jpeg" }));
      form.append("etapa", r.etapa);
      if (r.legenda) form.append("legenda", r.legenda);
      form.append("id_local", r.idLocal);
      const { dados } = await api.chamar("POST", `/api/relatorios/${r.relatorioId}/fotos`, { form, tecnico: r.tecnicoId });
      await armazem.remover(idLocal);
      emitir({ tipo: "enviada", relatorioId: r.relatorioId, idLocal, foto: dados });
    } catch (e) {
      const erro = e instanceof ErroApi ? e : new ErroApi(0);
      if (erro.codigo === "nao_editavel") {
        await armazem.remover(idLocal);
        emitir({ tipo: "nao_editavel", relatorioId: r.relatorioId, erro });
      } else {
        // Rede, sessão ou técnico: dá para tentar de novo. Formato, tamanho
        // ou limite de 60: não adianta, o técnico descarta.
        const definitivo = !erro.temporario && !["sem_sessao", "tecnico_invalido"].includes(erro.codigo);
        await atualizar(r, { estado: definitivo ? "erro" : "falhou", mensagem: erro.message });
      }
    } finally {
      enviando.delete(idLocal);
      emitir({ tipo: "mudou", relatorioId: r.relatorioId });
    }
  }

  return {
    /** Guarda a foto (já comprimida) e tenta enviar. Devolve o id_local. */
    async adicionar({ relatorioId, blob, etapa, legenda = null, tecnicoId }) {
      const idLocal = gerarId();
      await armazem.salvar({ idLocal, relatorioId, blob, etapa, legenda, tecnicoId, estado: "pendente", mensagem: null, criadaEm: new Date().toISOString() });
      emitir({ tipo: "mudou", relatorioId });
      await enviar(idLocal);
      return idLocal;
    },

    /** Fotos ainda não confirmadas do relatório (mais antigas primeiro). */
    async listar(relatorioId) {
      return (await armazem.listar()).filter((r) => r.relatorioId === relatorioId).sort((a, b) => a.criadaEm.localeCompare(b.criadaEm));
    },

    tentarDeNovo: (idLocal) => enviar(idLocal),

    /** Reenvia tudo o que falhou por rede/sessão (voltou a conexão, app reaberto). */
    async acordar() {
      const falhas = (await armazem.listar()).filter((r) => r.estado !== "erro");
      await Promise.all(falhas.map((r) => enviar(r.idLocal)));
    },

    async descartar(idLocal) {
      const r = await registro(idLocal);
      await armazem.remover(idLocal);
      if (r) emitir({ tipo: "mudou", relatorioId: r.relatorioId });
    },

    /** Muda etapa/legenda de uma foto que ainda não subiu. */
    async alterar(idLocal, { etapa, legenda }) {
      const r = await registro(idLocal);
      if (!r || enviando.has(idLocal)) return;
      await atualizar(r, { ...(etapa !== undefined && { etapa }), ...(legenda !== undefined && { legenda }) });
    },

    assinar(fn) {
      ouvintes.add(fn);
      return () => ouvintes.delete(fn);
    },
  };
}
```

- [ ] **Step 4: Rodar e confirmar que passa**

Run: `npx vitest run test/sistema/fotos.test.js`
Expected: PASS (6 testes).

- [ ] **Step 5: Commit**

```bash
git add sistema/js/fotos.js test/sistema/fotos.test.js
git commit -m "Adiciona compressão e fila de envio das fotos do tablet"
```

---

### Task 6: Regras locais do relatório

**Files:**
- Create: `sistema/js/relatorio-local.js`
- Test: `test/sistema/relatorio-local.test.js`

**Interfaces:**
- Produces: `itemRespondido(item) → boolean` (mesma regra de `ITENS_FALTANDO` em `servidor/rotas/ciclo.js`), `faltandoLocal(relatorio) → [{ tipo: "campo", campo, rotulo } | { tipo: "item", id, secao, rotulo }]` (mesmo formato do 422), `agruparPorSecao(itens) → [{ secao, itens }]`, `progresso(itens) → { feitos, total }`, `aplicarItem(relatorio, itemId, valores, tecnicoNome, agoraIso?) → relatorio novo`.

- [ ] **Step 1: Escrever os testes (vão falhar)**

Arquivo `test/sistema/relatorio-local.test.js`:

```js
import { describe, it, expect } from "vitest";
import { itemRespondido, faltandoLocal, agruparPorSecao, progresso, aplicarItem } from "../../sistema/js/relatorio-local.js";

describe("relatório local", () => {
  const item = (id, formato, extra = {}) => ({ id, secao: "S", rotulo: `R${id}`, formato, valor_estado: null, valor_numero: null, valor_texto: null, observacao: null, ...extra });

  it("itemRespondido segue a regra do envio", () => {
    expect(itemRespondido(item(1, "estado"))).toBe(false);
    expect(itemRespondido(item(1, "estado", { valor_estado: "na" }))).toBe(true);
    expect(itemRespondido(item(2, "medida", { valor_numero: 0 }))).toBe(true);
    expect(itemRespondido(item(2, "medida", { observacao: "Sem acesso" }))).toBe(true);
    expect(itemRespondido(item(2, "medida", { observacao: "" }))).toBe(false);
    expect(itemRespondido(item(3, "texto", { valor_texto: "" }))).toBe(false);
    expect(itemRespondido(item(3, "texto", { valor_texto: "ok" }))).toBe(true);
  });

  it("faltandoLocal tem o mesmo formato do 422 da API", () => {
    const r = { numero_os: "", itens: [item(1, "estado", { valor_estado: "ok" }), { ...item(2, "texto"), secao: "Geral" }] };
    expect(faltandoLocal(r)).toEqual([
      { tipo: "campo", campo: "numero_os", rotulo: "Nº da OS" },
      { tipo: "item", id: 2, secao: "Geral", rotulo: "R2" },
    ]);
  });

  it("agrupa seções consecutivas e conta o progresso", () => {
    const itens = [{ ...item(1, "estado"), secao: "A" }, { ...item(2, "estado", { valor_estado: "ok" }), secao: "A" }, { ...item(3, "texto"), secao: "B" }];
    expect(agruparPorSecao(itens).map((g) => [g.secao, g.itens.map((i) => i.id)])).toEqual([["A", [1, 2]], ["B", [3]]]);
    expect(progresso(itens)).toEqual({ feitos: 1, total: 3 });
  });

  it("aplicarItem muda só o item e assina com o técnico", () => {
    const r = { id: 1, itens: [item(1, "estado"), item(2, "estado")] };
    const novo = aplicarItem(r, 2, { valor_estado: "ok" }, "Maria", "2026-11-27T12:00:00.000Z");
    expect(novo.itens[1]).toMatchObject({ valor_estado: "ok", atualizado_por_nome: "Maria", atualizado_em: "2026-11-27T12:00:00.000Z" });
    expect(novo.itens[0]).toBe(r.itens[0]);
    expect(r.itens[1].valor_estado).toBeNull();
  });
});
```

- [ ] **Step 2: Rodar e confirmar a falha**

Run: `npx vitest run test/sistema/relatorio-local.test.js`
Expected: FAIL (`sistema/js/relatorio-local.js` inexistente).

- [ ] **Step 3: Criar `sistema/js/relatorio-local.js`**

```js
/**
 * relatorio-local.js | Regras do relatório que o tablet aplica sozinho,
 * antes de a API confirmar: o que conta como respondido (mesma regra do
 * /enviar), o que falta, agrupamento por seção e a atualização otimista.
 */

/** Mesma regra de servidor/rotas/ciclo.js (ITENS_FALTANDO). */
export function itemRespondido(item) {
  if (item.formato === "estado") return item.valor_estado !== null && item.valor_estado !== undefined;
  if (item.formato === "medida") return (item.valor_numero !== null && item.valor_numero !== undefined) || Boolean(item.observacao);
  return Boolean(item.valor_texto);
}

/** Mesmo formato do "faltando" do 422 da API. */
export function faltandoLocal(relatorio) {
  const faltando = [];
  if (!relatorio.numero_os) faltando.push({ tipo: "campo", campo: "numero_os", rotulo: "Nº da OS" });
  for (const i of relatorio.itens) {
    if (!itemRespondido(i)) faltando.push({ tipo: "item", id: i.id, secao: i.secao, rotulo: i.rotulo });
  }
  return faltando;
}

/** [{ secao, itens }] na ordem dos itens (que já vêm por "ordem"). */
export function agruparPorSecao(itens) {
  const grupos = [];
  for (const item of itens) {
    const ultimo = grupos[grupos.length - 1];
    if (ultimo && ultimo.secao === item.secao) ultimo.itens.push(item);
    else grupos.push({ secao: item.secao, itens: [item] });
  }
  return grupos;
}

/** Quantos itens já respondidos, de quantos. */
export function progresso(itens) {
  return { feitos: itens.filter(itemRespondido).length, total: itens.length };
}

/** Novo relatório com o item alterado e assinado pelo técnico (sem esperar a API). */
export function aplicarItem(relatorio, itemId, valores, tecnicoNome, agoraIso = new Date().toISOString()) {
  return {
    ...relatorio,
    itens: relatorio.itens.map((i) =>
      i.id === itemId ? { ...i, ...valores, atualizado_por_nome: tecnicoNome, atualizado_em: agoraIso } : i
    ),
  };
}
```

- [ ] **Step 4: Rodar a suíte inteira**

Run: `npm test`
Expected: PASS em tudo — os testes da API continuam passando e os 36 do front também.

- [ ] **Step 5: Commit**

```bash
git add sistema/js/relatorio-local.js test/sistema/relatorio-local.test.js
git commit -m "Adiciona as regras locais do relatório (falta preencher, seções, progresso)"
```

---

### Task 7: Entrada do app (serviços, componentes, Ativar, Quem é você, Início, Novo relatório, Histórico)

**Files:**
- Create: `sistema/js/servicos.js`, `sistema/js/componentes.js`
- Create: `sistema/js/telas/ativar.js`, `sistema/js/telas/quem.js`, `sistema/js/telas/inicio.js`, `sistema/js/telas/novo.js`, `sistema/js/telas/historico.js`
- Modify (substituir o provisório): `sistema/js/app.js`

**Interfaces:**
- Consumes: tudo das Tasks 2–6.
- Produces:
  - `servicos.js`: `eventos` (EventTarget: `"sessao-perdida"`, `"aviso"`), `avisar(texto, tipo = "info"|"ok"|"erro")`, `tecnico`, `api`, `fila`, `filaFotos`, `novoIdLocal()`. Ao carregar: `acordar()` das duas filas, de novo em `online` e ao voltar a ficar visível; toque/tecla chama `tecnico.tocar()`; a cada 30 s `tecnico.conferir()`.
  - `componentes.js`: `useRota()`, `irPara(hash)`, `useCarga(carregar, deps) → { dados, erro, carregando, recarregar }`, `Cabecalho({ titulo, voltar: hash|função, children })`, `Carregando`, `ErroCarga({ erro, tentarDeNovo })`, `Escolhas({ opcoes, valor, aoEscolher, desabilitado?, rotulo })`, `Avisos`, `IndicadorSalvamento({ relatorioId })`.
  - Telas: `TelaAtivar({ aoAtivar, aviso? })`, `TelaQuem({ nomeTablet, aoEscolher })`, `TelaInicio({ tecnico })`, `TelaNovo()`, `TelaHistorico({ id })`.

- [ ] **Step 1: Serviços e componentes**

Arquivo `sistema/js/servicos.js`:

```js
/**
 * servicos.js | As instâncias únicas do app no navegador: API, técnico
 * atual, fila de salvamento, fila de fotos e avisos (toasts). As telas
 * importam daqui; a lógica fica nos módulos testáveis.
 */
import { criarApi } from "./api.js";
import { criarTecnicoAtual } from "./tecnico.js";
import { criarFila } from "./fila.js";
import { criarFilaFotos, armazemIndexedDb } from "./fotos.js";

/** Eventos do app: "sessao-perdida", "aviso". */
export const eventos = new EventTarget();

export function avisar(texto, tipo = "info") {
  eventos.dispatchEvent(new CustomEvent("aviso", { detail: { texto, tipo } }));
}

export const tecnico = criarTecnicoAtual({ armazenamento: localStorage });

export const api = criarApi({
  fetch: (...args) => fetch(...args),
  tecnicoId: () => tecnico.obter()?.id ?? null,
  aoPerderSessao: () => eventos.dispatchEvent(new Event("sessao-perdida")),
});

export const fila = criarFila({ api, armazenamento: localStorage });
export const filaFotos = criarFilaFotos({ api, armazem: armazemIndexedDb() });

/** Novo id_local para uma criação (relatório, peça, hora, foto). */
export const novoIdLocal = () => crypto.randomUUID();

// Voltou a conexão ou o app voltou para a frente: tenta o que ficou pendente.
const acordarTudo = () => {
  fila.acordar();
  filaFotos.acordar();
};
addEventListener("online", acordarTudo);
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible") acordarTudo();
});
acordarTudo();

// Toque ou tecla adia o fim dos 10 minutos do técnico; a cada 30 s confere.
for (const tipo of ["pointerdown", "keydown"]) document.addEventListener(tipo, () => tecnico.tocar(), { passive: true });
setInterval(() => tecnico.conferir(), 30 * 1000);
```

Arquivo `sistema/js/componentes.js`:

```js
/**
 * componentes.js | Peças de tela reaproveitadas: cabeçalho, carregamento,
 * erro com "Tentar de novo", avisos (toasts), indicador de salvamento,
 * escolha em botões, e os hooks de rota e de carga de dados.
 */
import { html, useState, useEffect, useCallback } from "./preact.js";
import { lerRota } from "./rotas.js";
import { eventos, fila, filaFotos } from "./servicos.js";

/** Rota atual; muda quando o hash muda. */
export function useRota() {
  const [rota, setRota] = useState(() => lerRota(location.hash));
  useEffect(() => {
    const mudar = () => setRota(lerRota(location.hash));
    addEventListener("hashchange", mudar);
    return () => removeEventListener("hashchange", mudar);
  }, []);
  return rota;
}

export const irPara = (hash) => {
  location.hash = hash;
};

/**
 * Carrega dados de uma função assíncrona. Devolve { dados, erro, carregando, recarregar }.
 * deps: quando mudam, carrega de novo.
 */
export function useCarga(carregar, deps) {
  const [estado, setEstado] = useState({ dados: null, erro: null, carregando: true });
  const recarregar = useCallback(async () => {
    setEstado((e) => ({ ...e, erro: null, carregando: true }));
    try {
      setEstado({ dados: await carregar(), erro: null, carregando: false });
    } catch (erro) {
      setEstado((e) => ({ ...e, erro, carregando: false }));
    }
  }, deps);
  useEffect(() => {
    recarregar();
  }, [recarregar]);
  return { ...estado, recarregar };
}

/** voltar: um hash ("#/") ou uma função (ex.: () => history.back()). */
export function Cabecalho({ titulo, voltar, children }) {
  return html`<header class="cabecalho">
    ${typeof voltar === "string" && html`<a class="cabecalho-voltar" href=${voltar} aria-label="Voltar">‹</a>`}
    ${typeof voltar === "function" && html`<button class="cabecalho-voltar" onClick=${voltar} aria-label="Voltar">‹</button>`}
    <h1 class="cabecalho-titulo">${titulo}</h1>
    <div class="cabecalho-direita">${children}</div>
  </header>`;
}

export const Carregando = () => html`<p class="carregando">Carregando…</p>`;

export function ErroCarga({ erro, tentarDeNovo }) {
  return html`<div class="erro-carga" role="alert">
    <p>${erro.message}</p>
    ${tentarDeNovo && html`<button class="botao" onClick=${tentarDeNovo}>Tentar de novo</button>`}
  </div>`;
}

/** Botões lado a lado para escolher um valor (etapa da foto, situação da peça...). */
export function Escolhas({ opcoes, valor, aoEscolher, desabilitado = false, rotulo }) {
  return html`<div class="escolhas" role="group" aria-label=${rotulo}>
    ${Object.entries(opcoes).map(
      ([chave, texto]) => html`<button
        type="button"
        class=${`escolha ${valor === chave ? "escolhida" : ""}`}
        aria-pressed=${valor === chave}
        disabled=${desabilitado}
        onClick=${() => aoEscolher(chave)}
      >${texto}</button>`
    )}
  </div>`;
}

/** Toasts no rodapé, alimentados por avisar() de servicos.js. */
export function Avisos() {
  const [lista, setLista] = useState([]);
  useEffect(() => {
    let n = 0;
    const ouvir = (e) => {
      const id = ++n;
      setLista((l) => [...l, { id, ...e.detail }]);
      setTimeout(() => setLista((l) => l.filter((a) => a.id !== id)), 6000);
    };
    eventos.addEventListener("aviso", ouvir);
    return () => eventos.removeEventListener("aviso", ouvir);
  }, []);
  return html`<div class="avisos" aria-live="polite">
    ${lista.map((a) => html`<p key=${a.id} class=${`aviso aviso-${a.tipo}`}>${a.texto}</p>`)}
  </div>`;
}

const TEXTO_SALVAMENTO = {
  salvo: "Salvo ✓",
  salvando: "Salvando…",
  tentando: "Sem conexão, tentando de novo…",
  pausado: "Salvamento pausado",
};

/** "Salvo ✓" / "Salvando…" / "Sem conexão, tentando de novo…" de um relatório (alterações + fotos). */
export function IndicadorSalvamento({ relatorioId }) {
  const [estado, setEstado] = useState(() => fila.estado(relatorioId));
  const [fotosPendentes, setFotosPendentes] = useState(0);
  useEffect(() => {
    const atualizar = async () => {
      setEstado(fila.estado(relatorioId));
      setFotosPendentes((await filaFotos.listar(relatorioId)).length);
    };
    atualizar();
    const sair1 = fila.assinar((e) => (e.relatorioId === undefined || e.relatorioId === relatorioId) && atualizar());
    const sair2 = filaFotos.assinar((e) => e.relatorioId === relatorioId && atualizar());
    return () => {
      sair1();
      sair2();
    };
  }, [relatorioId]);
  const texto = estado === "salvo" && fotosPendentes ? `Enviando ${fotosPendentes} foto(s)…` : TEXTO_SALVAMENTO[estado];
  return html`<span class=${`salvamento salvamento-${estado}`} role="status">${texto}</span>`;
}
```

- [ ] **Step 2: Telas de entrada**

Arquivo `sistema/js/telas/ativar.js`:

```js
/**
 * telas/ativar.js | Primeira vez do tablet: o escritório gera um código de
 * 6 dígitos e o técnico digita aqui. O servidor devolve a credencial
 * (cookie de 365 dias).
 */
import { html, useState } from "../preact.js";
import { api } from "../servicos.js";

export function TelaAtivar({ aoAtivar, aviso = null }) {
  const [codigo, setCodigo] = useState("");
  const [erro, setErro] = useState(null);
  const [enviando, setEnviando] = useState(false);

  async function ativar(evento) {
    evento.preventDefault();
    setEnviando(true);
    setErro(null);
    try {
      aoAtivar(await api.post("/api/tablets/ativar", { codigo }));
    } catch (e) {
      setErro(e.message);
      setEnviando(false);
    }
  }

  return html`<main class="tela tela-estreita">
    <div class="marca"><img src="/favicon.svg" alt="" width="56" height="56" /><span>ATRA <b>SEVEN</b></span></div>
    <h1 class="titulo-tela">Ativar tablet</h1>
    ${aviso && html`<p class="alerta" role="alert">${aviso}</p>`}
    <p>Peça ao escritório o código de 6 dígitos para autorizar este tablet.</p>
    <form onSubmit=${ativar} class="formulario">
      <label class="campo">
        <span class="campo-rotulo">Código</span>
        <input
          class="entrada entrada-codigo"
          inputmode="numeric"
          autocomplete="one-time-code"
          maxlength="6"
          pattern="[0-9]{6}"
          required
          value=${codigo}
          onInput=${(e) => setCodigo(e.currentTarget.value.replace(/\D/g, "").slice(0, 6))}
        />
      </label>
      ${erro && html`<p class="erro" role="alert">${erro}</p>`}
      <button class="botao botao-principal" disabled=${enviando || codigo.length !== 6}>${enviando ? "Ativando…" : "Ativar"}</button>
    </form>
  </main>`;
}
```

Arquivo `sistema/js/telas/quem.js`:

```js
/**
 * telas/quem.js | "Quem é você?": grade com os técnicos ativos. Tocar no
 * nome escolhe o técnico (identificação, sem senha).
 */
import { html } from "../preact.js";
import { api } from "../servicos.js";
import { useCarga, Carregando, ErroCarga } from "../componentes.js";

export function TelaQuem({ nomeTablet, aoEscolher }) {
  const { dados: tecnicos, erro, carregando, recarregar } = useCarga(() => api.get("/api/tecnicos"), []);

  return html`<main class="tela">
    <p class="sobretitulo">${nomeTablet}</p>
    <h1 class="titulo-tela">Quem é você?</h1>
    ${erro && html`<${ErroCarga} erro=${erro} tentarDeNovo=${recarregar} />`}
    ${carregando && !tecnicos && html`<${Carregando} />`}
    ${tecnicos && tecnicos.length === 0 && html`<p>Nenhum técnico cadastrado. Peça ao escritório para cadastrar.</p>`}
    ${tecnicos &&
    html`<div class="grade-nomes">
      ${tecnicos.map((t) => html`<button key=${t.id} class="botao botao-nome" onClick=${() => aoEscolher({ id: t.id, nome: t.nome })}>${t.nome}</button>`)}
    </div>`}
  </main>`;
}
```

Arquivo `sistema/js/telas/inicio.js`:

```js
/**
 * telas/inicio.js | Início do tablet: "Novo relatório" e os relatórios em
 * andamento, do mais recentemente mexido para o mais antigo.
 */
import { html, useState } from "../preact.js";
import { api } from "../servicos.js";
import { query } from "../api.js";
import { haQuanto, nomeEquipamento } from "../formato.js";
import { caminhoRelatorio } from "../rotas.js";
import { useCarga, Cabecalho, Carregando, ErroCarga, irPara } from "../componentes.js";

export function TelaInicio({ tecnico }) {
  const [pagina, setPagina] = useState(1);
  const [anteriores, setAnteriores] = useState([]);
  const { dados, erro, carregando, recarregar } = useCarga(
    () => api.get(`/api/relatorios${query({ status: "em_andamento", pagina })}`),
    [pagina]
  );
  const relatorios = [...anteriores, ...(dados?.relatorios ?? [])];

  function verMais() {
    setAnteriores(relatorios);
    setPagina(pagina + 1);
  }

  return html`<div class="tela">
    <${Cabecalho} titulo="Relatórios">
      <span class="tecnico-atual">${tecnico.nome}</span>
      <a class="botao botao-pequeno" href="#/quem">Trocar</a>
    <//>
    <button class="botao botao-principal botao-largo" onClick=${() => irPara("#/novo")}>+ Novo relatório</button>
    <h2 class="subtitulo">Em andamento</h2>
    ${erro && html`<${ErroCarga} erro=${erro} tentarDeNovo=${recarregar} />`}
    ${carregando && !dados && html`<${Carregando} />`}
    ${dados && relatorios.length === 0 && html`<p class="vazio">Nenhum relatório em andamento.</p>`}
    <ul class="cartoes">
      ${relatorios.map(
        (r) => html`<li key=${r.id}>
          <a class="cartao" href=${caminhoRelatorio(r.id)}>
            <span class="cartao-os">OS ${r.numero_os}</span>
            <span class="cartao-cliente">${r.cliente_nome}</span>
            <span class="cartao-equipamento">${nomeEquipamento(r)}</span>
            <span class="cartao-rodape">Atualizado ${r.atualizado_por_nome ? `por ${r.atualizado_por_nome} ` : ""}${haQuanto(r.atualizado_em)}</span>
          </a>
        </li>`
      )}
    </ul>
    ${dados && relatorios.length < dados.total && html`<button class="botao botao-largo" onClick=${verMais} disabled=${carregando}>Ver mais</button>`}
  </div>`;
}
```

Arquivo `sistema/js/telas/novo.js`:

```js
/**
 * telas/novo.js | Novo relatório em 3 passos: cliente → equipamento →
 * OS e defeito. Esta tela fala direto com a API (precisa do id para abrir
 * o relatório); a fila é só para o preenchimento.
 */
import { html, useState, useEffect, useMemo } from "../preact.js";
import { api, novoIdLocal } from "../servicos.js";
import { query } from "../api.js";
import { nomeEquipamento, ROTULO_STATUS } from "../formato.js";
import { caminhoRelatorio } from "../rotas.js";
import { useCarga, Cabecalho, Carregando, ErroCarga, irPara } from "../componentes.js";

export function TelaNovo() {
  const [cliente, setCliente] = useState(null);
  const [equipamento, setEquipamento] = useState(null);

  const passo = !cliente ? 1 : !equipamento ? 2 : 3;
  const voltar = () => (passo === 3 ? setEquipamento(null) : passo === 2 ? setCliente(null) : irPara("#/"));

  return html`<div class="tela">
    <${Cabecalho} titulo="Novo relatório">
      <button class="botao botao-pequeno" onClick=${voltar}>Voltar</button>
    <//>
    <ol class="passos">
      <li class=${passo === 1 ? "atual" : ""}>Cliente</li>
      <li class=${passo === 2 ? "atual" : ""}>Equipamento</li>
      <li class=${passo === 3 ? "atual" : ""}>OS e defeito</li>
    </ol>
    ${passo > 1 && html`<p class="escolhido">Cliente: <b>${cliente.nome}</b></p>`}
    ${passo > 2 && html`<p class="escolhido">Equipamento: <b>${nomeEquipamento(equipamento)}</b></p>`}
    ${passo === 1 && html`<${PassoCliente} aoEscolher=${setCliente} />`}
    ${passo === 2 && html`<${PassoEquipamento} cliente=${cliente} aoEscolher=${setEquipamento} />`}
    ${passo === 3 && html`<${PassoOs} equipamento=${equipamento} />`}
  </div>`;
}

/** Erros de campo da API ("campos") viram texto embaixo do formulário. */
const textoErro = (e) => (e.campos ? Object.entries(e.campos).map(([c, m]) => `${c}: ${m}`).join("; ") : e.message);

function PassoCliente({ aoEscolher }) {
  const [busca, setBusca] = useState("");
  const [termo, setTermo] = useState("");
  const [novo, setNovo] = useState(false);

  // Espera o técnico parar de digitar antes de buscar.
  useEffect(() => {
    const t = setTimeout(() => setTermo(busca.trim()), 300);
    return () => clearTimeout(t);
  }, [busca]);

  const { dados, erro, carregando, recarregar } = useCarga(() => api.get(`/api/clientes${query({ q: termo })}`), [termo]);

  if (novo) return html`<${FormCliente} nomeInicial=${busca} aoCriar=${aoEscolher} aoCancelar=${() => setNovo(false)} />`;

  return html`<section>
    <input class="entrada" type="search" placeholder="Buscar cliente por nome, cidade ou CNPJ" value=${busca} onInput=${(e) => setBusca(e.currentTarget.value)} />
    <button class="botao botao-largo" onClick=${() => setNovo(true)}>+ Novo cliente</button>
    ${erro && html`<${ErroCarga} erro=${erro} tentarDeNovo=${recarregar} />`}
    ${carregando && !dados && html`<${Carregando} />`}
    <ul class="lista-escolha">
      ${dados?.clientes.map(
        (c) => html`<li key=${c.id}><button class="item-escolha" onClick=${() => aoEscolher(c)}>
          <b>${c.nome}</b>${c.cidade && html`<span>${c.cidade}</span>`}
        </button></li>`
      )}
    </ul>
    ${dados && dados.total > dados.clientes.length && html`<p class="dica">Mostrando ${dados.clientes.length} de ${dados.total}. Digite mais para filtrar.</p>`}
    ${dados && dados.total === 0 && html`<p class="vazio">Nenhum cliente encontrado.</p>`}
  </section>`;
}

function FormCliente({ nomeInicial, aoCriar, aoCancelar }) {
  const [v, setV] = useState({ nome: nomeInicial, cidade: "", cnpj: "", contato: "" });
  const [erro, setErro] = useState(null);
  const [enviando, setEnviando] = useState(false);
  const campo = (nome) => (e) => setV({ ...v, [nome]: e.currentTarget.value });

  async function criar(e) {
    e.preventDefault();
    setEnviando(true);
    setErro(null);
    try {
      aoCriar(await api.post("/api/clientes", v));
    } catch (er) {
      setErro(textoErro(er));
      setEnviando(false);
    }
  }

  return html`<form class="formulario" onSubmit=${criar}>
    <h2 class="subtitulo">Novo cliente</h2>
    <label class="campo"><span class="campo-rotulo">Nome *</span><input class="entrada" required maxlength="120" value=${v.nome} onInput=${campo("nome")} /></label>
    <label class="campo"><span class="campo-rotulo">Cidade</span><input class="entrada" maxlength="80" value=${v.cidade} onInput=${campo("cidade")} /></label>
    <label class="campo"><span class="campo-rotulo">CNPJ</span><input class="entrada" inputmode="numeric" maxlength="20" value=${v.cnpj} onInput=${campo("cnpj")} /></label>
    <label class="campo"><span class="campo-rotulo">Contato</span><input class="entrada" maxlength="200" value=${v.contato} onInput=${campo("contato")} /></label>
    ${erro && html`<p class="erro" role="alert">${erro}</p>`}
    <div class="acoes">
      <button type="button" class="botao" onClick=${aoCancelar}>Cancelar</button>
      <button class="botao botao-principal" disabled=${enviando}>${enviando ? "Salvando…" : "Cadastrar cliente"}</button>
    </div>
  </form>`;
}

function PassoEquipamento({ cliente, aoEscolher }) {
  const [novo, setNovo] = useState(false);
  const { dados, erro, carregando, recarregar } = useCarga(() => api.get(`/api/equipamentos${query({ cliente_id: cliente.id })}`), [cliente.id]);

  if (novo) return html`<${FormEquipamento} cliente=${cliente} aoCriar=${aoEscolher} aoCancelar=${() => setNovo(false)} />`;

  return html`<section>
    <button class="botao botao-largo" onClick=${() => setNovo(true)}>+ Novo equipamento</button>
    ${erro && html`<${ErroCarga} erro=${erro} tentarDeNovo=${recarregar} />`}
    ${carregando && !dados && html`<${Carregando} />`}
    ${dados && dados.length === 0 && html`<p class="vazio">Este cliente ainda não tem equipamentos.</p>`}
    <ul class="lista-escolha">
      ${dados?.map(
        (e) => html`<li key=${e.id}><button class="item-escolha" onClick=${() => aoEscolher(e)}>
          <b>${nomeEquipamento(e)}</b><span>${e.tipo_nome}</span>
        </button></li>`
      )}
    </ul>
  </section>`;
}

function FormEquipamento({ cliente, aoCriar, aoCancelar }) {
  const tipos = useCarga(() => api.get("/api/tipos"), []);
  const [v, setV] = useState({ tipo_id: null, fabricante: "", modelo: "", numero_serie: "", tag: "" });
  const [erro, setErro] = useState(null);
  const [enviando, setEnviando] = useState(false);
  const campo = (nome) => (e) => setV({ ...v, [nome]: e.currentTarget.value });

  async function criar(e) {
    e.preventDefault();
    if (!v.tipo_id) return setErro("Escolha o tipo de redutor.");
    setEnviando(true);
    setErro(null);
    try {
      aoCriar(await api.post("/api/equipamentos", { ...v, cliente_id: cliente.id }));
    } catch (er) {
      setErro(textoErro(er));
      setEnviando(false);
    }
  }

  return html`<form class="formulario" onSubmit=${criar}>
    <h2 class="subtitulo">Novo equipamento</h2>
    <p class="campo-rotulo">Tipo de redutor *</p>
    ${tipos.erro && html`<${ErroCarga} erro=${tipos.erro} tentarDeNovo=${tipos.recarregar} />`}
    <div class="grade-nomes">
      ${tipos.dados?.map(
        (t) => html`<button key=${t.id} type="button" class=${`escolha ${v.tipo_id === t.id ? "escolhida" : ""}`} aria-pressed=${v.tipo_id === t.id} onClick=${() => setV({ ...v, tipo_id: t.id })}>${t.nome}</button>`
      )}
    </div>
    <label class="campo"><span class="campo-rotulo">Fabricante</span><input class="entrada" maxlength="80" value=${v.fabricante} onInput=${campo("fabricante")} /></label>
    <label class="campo"><span class="campo-rotulo">Modelo</span><input class="entrada" maxlength="80" value=${v.modelo} onInput=${campo("modelo")} /></label>
    <label class="campo"><span class="campo-rotulo">Nº de série</span><input class="entrada" maxlength="80" value=${v.numero_serie} onInput=${campo("numero_serie")} /></label>
    <label class="campo"><span class="campo-rotulo">TAG</span><input class="entrada" maxlength="80" value=${v.tag} onInput=${campo("tag")} /></label>
    ${erro && html`<p class="erro" role="alert">${erro}</p>`}
    <div class="acoes">
      <button type="button" class="botao" onClick=${aoCancelar}>Cancelar</button>
      <button class="botao botao-principal" disabled=${enviando}>${enviando ? "Salvando…" : "Cadastrar equipamento"}</button>
    </div>
  </form>`;
}

function PassoOs({ equipamento }) {
  // Gerado uma vez: tocar em "Criar" de novo (rede caiu) não duplica o relatório.
  const idLocal = useMemo(() => novoIdLocal(), []);
  const [os, setOs] = useState("");
  const [defeito, setDefeito] = useState("");
  const [repetidos, setRepetidos] = useState([]);
  const [erro, setErro] = useState(null);
  const [enviando, setEnviando] = useState(false);

  // Nº da OS não é único: só avisa se já existe relatório com ela.
  async function conferirOs() {
    const numero = os.trim();
    if (!numero) return setRepetidos([]);
    try {
      setRepetidos((await api.get(`/api/relatorios${query({ os: numero })}`)).relatorios);
    } catch {
      setRepetidos([]);
    }
  }

  async function criar(e) {
    e.preventDefault();
    setEnviando(true);
    setErro(null);
    try {
      const r = await api.post("/api/relatorios", { equipamento_id: equipamento.id, numero_os: os, defeito_relatado: defeito, id_local: idLocal });
      irPara(caminhoRelatorio(r.id));
    } catch (er) {
      setErro(textoErro(er));
      setEnviando(false);
    }
  }

  return html`<form class="formulario" onSubmit=${criar}>
    <label class="campo"><span class="campo-rotulo">Nº da OS *</span>
      <input class="entrada" required maxlength="30" value=${os} onInput=${(e) => setOs(e.currentTarget.value)} onBlur=${conferirOs} />
    </label>
    ${repetidos.length > 0 &&
    html`<div class="alerta">
      <p>Já existe relatório com esta OS. Você pode continuar mesmo assim.</p>
      <ul>${repetidos.map((r) => html`<li key=${r.id}><a href=${caminhoRelatorio(r.id)}>OS ${r.numero_os} · ${r.cliente_nome} · ${ROTULO_STATUS[r.status]}</a></li>`)}</ul>
    </div>`}
    <label class="campo"><span class="campo-rotulo">Defeito relatado</span>
      <textarea class="entrada" rows="4" maxlength="2000" value=${defeito} onInput=${(e) => setDefeito(e.currentTarget.value)}></textarea>
    </label>
    ${erro && html`<p class="erro" role="alert">${erro}</p>`}
    <button class="botao botao-principal botao-largo" disabled=${enviando}>${enviando ? "Criando…" : "Criar relatório"}</button>
  </form>`;
}
```

Arquivo `sistema/js/telas/historico.js`:

```js
/**
 * telas/historico.js | Histórico de manutenções de um equipamento.
 */
import { html } from "../preact.js";
import { api } from "../servicos.js";
import { dataCurta, nomeEquipamento, ROTULO_STATUS } from "../formato.js";
import { caminhoRelatorio } from "../rotas.js";
import { useCarga, Cabecalho, Carregando, ErroCarga } from "../componentes.js";

export function TelaHistorico({ id }) {
  const { dados, erro, carregando, recarregar } = useCarga(
    async () => {
      const [equipamento, relatorios] = await Promise.all([api.get(`/api/equipamentos/${id}`), api.get(`/api/equipamentos/${id}/historico`)]);
      return { equipamento, relatorios };
    },
    [id]
  );

  return html`<div class="tela">
    <${Cabecalho} titulo="Histórico" voltar=${() => history.back()} />
    ${erro && html`<${ErroCarga} erro=${erro} tentarDeNovo=${recarregar} />`}
    ${carregando && !dados && html`<${Carregando} />`}
    ${dados &&
    html`<p class="escolhido"><b>${nomeEquipamento(dados.equipamento)}</b> · ${dados.equipamento.cliente_nome} · ${dados.equipamento.tipo_nome}</p>
      ${dados.relatorios.length === 0 && html`<p class="vazio">Nenhum relatório deste equipamento.</p>`}
      <ul class="cartoes">
        ${dados.relatorios.map(
          (r) => html`<li key=${r.id}><a class="cartao" href=${caminhoRelatorio(r.id, "identificacao")}>
            <span class="cartao-os">OS ${r.numero_os}</span>
            <span class="cartao-cliente">${ROTULO_STATUS[r.status]} · aberto em ${dataCurta(r.criado_em)}</span>
            ${r.defeito_relatado && html`<span class="cartao-equipamento">${r.defeito_relatado}</span>`}
          </a></li>`
        )}
      </ul>`}
  </div>`;
}
```

- [ ] **Step 3: Substituir `sistema/js/app.js`**

Versão desta task (a Task 8 acrescenta a rota do relatório e a Task 10, o service worker):

```js
/**
 * app.js | Raiz do app do tablet: confere a sessão, pede o técnico e
 * escolhe a tela pela rota. Também liga a fila às telas de entrada
 * (sessão perdida → Ativar; técnico inválido → Quem é você?).
 */
import { html, render, useState, useEffect, useRef } from "./preact.js";
import { api, eventos, fila, tecnico, avisar } from "./servicos.js";
import { useRota, irPara, Carregando, ErroCarga, Avisos } from "./componentes.js";
import { TelaAtivar } from "./telas/ativar.js";
import { TelaQuem } from "./telas/quem.js";
import { TelaInicio } from "./telas/inicio.js";
import { TelaNovo } from "./telas/novo.js";
import { TelaHistorico } from "./telas/historico.js";

function App() {
  const rota = useRota();
  // undefined: carregando · null: sem sessão · { papel, nome }
  const [sessao, setSessao] = useState(undefined);
  const [erroSessao, setErroSessao] = useState(null);
  const [perdeuSessao, setPerdeuSessao] = useState(false);
  // O aviso de "não está mais autorizado" só faz sentido se já havia sessão
  // (o 401 da primeira consulta de um tablet novo também dispara o evento).
  const teveSessao = useRef(false);
  const [tec, setTec] = useState(() => tecnico.obter());

  async function carregarSessao() {
    setErroSessao(null);
    try {
      const s = await api.get("/api/sessao");
      teveSessao.current = true;
      setSessao(s);
    } catch (erro) {
      if (erro.codigo === "sem_sessao") setSessao(null);
      else setErroSessao(erro);
    }
  }

  useEffect(() => {
    carregarSessao();
    const perdeu = () => {
      if (teveSessao.current) setPerdeuSessao(true);
      setSessao(null);
    };
    eventos.addEventListener("sessao-perdida", perdeu);
    const sairTecnico = tecnico.assinar(setTec);
    const sairFila = fila.assinar((e) => {
      if (e.tipo === "pausa" && e.motivo === "tecnico_invalido") {
        avisar("Este técnico não está mais ativo. Escolha quem você é para continuar salvando.", "erro");
        tecnico.limpar();
      }
    });
    return () => {
      eventos.removeEventListener("sessao-perdida", perdeu);
      sairTecnico();
      sairFila();
    };
  }, []);

  if (erroSessao) return html`<${ErroCarga} erro=${erroSessao} tentarDeNovo=${carregarSessao} />`;
  if (sessao === undefined) return html`<${Carregando} />`;

  if (sessao === null) {
    return html`<${TelaAtivar}
      aviso=${perdeuSessao ? "Este tablet não está mais autorizado. Peça um novo código ao escritório. O que não foi salvo continua guardado e sobe depois da ativação." : null}
      aoAtivar=${(s) => {
        setPerdeuSessao(false);
        teveSessao.current = true;
        setSessao(s);
        fila.retomar();
        irPara("#/quem");
      }}
    />`;
  }

  if (sessao.papel === "escritorio") {
    return html`<main class="tela tela-estreita">
      <h1 class="titulo-tela">Área do escritório</h1>
      <p>As telas do escritório ainda estão sendo feitas. Por enquanto, este endereço é usado pelos tablets do galpão.</p>
    </main>`;
  }

  if (!tec || rota.nome === "quem") {
    return html`<${TelaQuem}
      nomeTablet=${sessao.nome}
      aoEscolher=${(t) => {
        tecnico.definir(t);
        fila.retomar({ tecnicoId: t.id });
        if (rota.nome === "quem") irPara("#/");
      }}
    />`;
  }

  switch (rota.nome) {
    case "novo":
      return html`<${TelaNovo} tecnico=${tec} />`;
    case "historico":
      return html`<${TelaHistorico} key=${rota.id} id=${rota.id} />`;
    default:
      return html`<${TelaInicio} tecnico=${tec} />`;
  }
}

const raiz = document.getElementById("app");
raiz.textContent = ""; // tira o "Carregando…" do HTML: o Preact não apaga o que não criou
render(html`<${App} /><${Avisos} />`, raiz);
```

- [ ] **Step 4: Verificação no navegador**

Run (em segundo plano): `npm run sistema:semear-local` e depois `npm run sistema:dev`. Abra `http://localhost:8788/sistema/` num navegador com janela de **1024×768** e confira:

1. Tela "Ativar tablet" **sem** aviso amarelo. Digitar `123456` e "Ativar" → vai para "Quem é você?" com "Tablet de teste" no alto e os três técnicos.
2. Tocar em "Maria Souza" → "Relatórios", com "Maria Souza" e "Trocar" no cabeçalho e "Nenhum relatório em andamento".
3. "+ Novo relatório" → passo 1 lista "Mineradora Alfa"; escolher → passo 2 lista "SEW S67 · TAG TR-01 · Série SN-123"; escolher → passo 3. Digitar OS `OS-5001`, defeito e "Criar relatório" → o endereço muda para `#/relatorio/1/checklist`. Nesta task o app ainda mostra o Início nesse endereço (a rota do relatório chega na Task 8).
4. Voltar a `#/` → o cartão "OS OS-5001 · Mineradora Alfa · ... · Atualizado por Maria Souza agora mesmo".
5. `#/novo` → cliente → equipamento → OS `OS-5001` e sair do campo → aviso "Já existe relatório com esta OS" com o link.
6. `#/equipamento/1/historico` → o relatório OS-5001 "Em andamento".
7. "Trocar" → "Quem é você?" de novo.
8. Revogar o tablet: `npx wrangler d1 execute atraseven-sistema --local --command "DELETE FROM sessoes"` e navegar para `#/novo` → "Ativar tablet" **com** o aviso "Este tablet não está mais autorizado...". `npm run sistema:semear-local` renova o código para reativar.
9. Console sem erro, fora o 401 esperado de `/api/sessao` antes da ativação.

> O painel de navegador embutido do Claude não registra service worker; isso não afeta esta task.

- [ ] **Step 5: Commit**

```bash
git add sistema/js/servicos.js sistema/js/componentes.js sistema/js/app.js sistema/js/telas/
git commit -m "Adiciona as telas de entrada do tablet: ativar, técnico, início, novo relatório e histórico"
```

---

### Task 8: Relatório (abas Identificação, Checklist e Enviar)

**Files:**
- Create: `sistema/js/telas/relatorio.js`, `sistema/js/telas/aba-identificacao.js`, `sistema/js/telas/aba-checklist.js`, `sistema/js/telas/aba-enviar.js`
- Modify: `sistema/js/app.js` (rota do relatório)

**Interfaces:**
- Consumes: `servicos.js`, `componentes.js`, `relatorio-local.js`, `rotas.js`, `formato.js`.
- Produces:
  - `TelaRelatorio({ id, aba, tecnico })`: carrega o relatório, aplica as alterações na hora e as põe na fila; ouve a fila (`confirmado` troca o registro com `id_local` pelo do servidor em `pecas`/`horas`; `nao_editavel` avisa e recarrega; `descartado` avisa e recarrega quando a fila esvaziar) e a fila de fotos (`enviada` acrescenta em `fotos`).
  - Props comuns das abas: `{ relatorio, editavel, salvar(alteracao), alterar(fnOuRelatorio), tecnico, recarregar() }`, em que `salvar` = `fila.adicionar(id, { ...alteracao, tecnicoId: tecnico.id })`.
  - `AbaIdentificacao`, `CampoTexto({ rotulo, valor, max, longo, obrigatorio?, desabilitado, aoSalvar })`, `AbaChecklist`, `pedirRolagem(itemId)`, `AbaEnviar`.

- [ ] **Step 1: Tela do relatório**

Arquivo `sistema/js/telas/relatorio.js` (versão desta task; a Task 9 acrescenta Fotos e Peças e horas — até lá essas duas abas aparecem vazias):

```js
/**
 * telas/relatorio.js | O relatório aberto no tablet: cabeçalho com o
 * indicador de salvamento, abas e a ligação com as filas. Cada alteração
 * aparece na hora (otimista) e vai para a fila; a fila avisa quando o
 * servidor confirma, descarta ou recusa (relatório já enviado).
 */
import { html, useState, useEffect, useRef } from "../preact.js";
import { api, fila, filaFotos, avisar } from "../servicos.js";
import { dataHora, ROTULO_STATUS } from "../formato.js";
import { caminhoRelatorio } from "../rotas.js";
import { faltandoLocal } from "../relatorio-local.js";
import { Cabecalho, Carregando, ErroCarga, IndicadorSalvamento } from "../componentes.js";
import { AbaIdentificacao } from "./aba-identificacao.js";
import { AbaChecklist } from "./aba-checklist.js";
import { AbaEnviar } from "./aba-enviar.js";

const ABAS = [
  ["identificacao", "Identificação"],
  ["checklist", "Checklist"],
  ["fotos", "Fotos"],
  ["pecas", "Peças e horas"],
  ["enviar", "Enviar"],
];

/** Troca o registro criado com id_local pelo que o servidor devolveu. */
const confirmarNaLista = (lista, idLocal, dados) => lista.map((x) => (x.idLocal === idLocal ? { ...dados, idLocal } : x));

export function TelaRelatorio({ id, aba, tecnico }) {
  const [relatorio, setRelatorio] = useState(null);
  const [erro, setErro] = useState(null);
  const recarregarDepois = useRef(false);

  async function carregar() {
    try {
      setRelatorio(await api.get(`/api/relatorios/${id}`));
      setErro(null);
    } catch (e) {
      setErro(e);
    }
  }

  useEffect(() => {
    // Alterações de antes (app fechado sem rede) ainda subindo: o que vem do
    // servidor agora está atrasado; recarrega quando a fila esvaziar.
    if (fila.pendentes(id) > 0) recarregarDepois.current = true;
    carregar();

    const sairFila = fila.assinar((e) => {
      if (e.relatorioId !== id) return;
      if (e.tipo === "confirmado" && e.op.idLocal && e.dados) {
        setRelatorio((r) => r && { ...r, pecas: confirmarNaLista(r.pecas, e.op.idLocal, e.dados), horas: confirmarNaLista(r.horas, e.op.idLocal, e.dados) });
      } else if (e.tipo === "nao_editavel") {
        avisar(`${e.erro.message} ${e.descartadas.length} alteração(ões) não foram salvas.`, "erro");
        carregar();
      } else if (e.tipo === "descartado") {
        avisar(`Não foi possível salvar: ${e.erro.message}`, "erro");
        recarregarDepois.current = true;
      }
      // Depois de um descarte, volta ao que está no servidor quando a fila esvaziar.
      if (recarregarDepois.current && fila.pendentes(id) === 0) {
        recarregarDepois.current = false;
        carregar();
      }
    });

    const sairFotos = filaFotos.assinar((e) => {
      if (e.relatorioId !== id) return;
      if (e.tipo === "enviada") setRelatorio((r) => r && { ...r, fotos: [...r.fotos, e.foto] });
      if (e.tipo === "nao_editavel") {
        avisar(e.erro.message, "erro");
        carregar();
      }
    });

    // Outro tablet pode ter mexido: ao voltar para o app, busca de novo
    // (só sem alterações pendentes, para não apagar o que ainda não subiu).
    const aoVoltar = () => document.visibilityState === "visible" && fila.pendentes(id) === 0 && carregar();
    document.addEventListener("visibilitychange", aoVoltar);

    return () => {
      sairFila();
      sairFotos();
      document.removeEventListener("visibilitychange", aoVoltar);
    };
  }, [id]);

  if (erro && !relatorio) return html`<div class="tela"><${Cabecalho} titulo="Relatório" voltar="#/" /><${ErroCarga} erro=${erro} tentarDeNovo=${carregar} /></div>`;
  if (!relatorio) return html`<div class="tela"><${Cabecalho} titulo="Relatório" voltar="#/" /><${Carregando} /></div>`;

  const editavel = relatorio.status === "em_andamento";
  /** Enfileira uma alteração deste relatório em nome do técnico atual. */
  const salvar = (alteracao) => fila.adicionar(id, { ...alteracao, tecnicoId: tecnico.id });
  const props = { relatorio, editavel, salvar, alterar: setRelatorio, tecnico, recarregar: carregar };
  const faltam = faltandoLocal(relatorio).length;

  return html`<div class="tela tela-relatorio">
    <${Cabecalho} titulo=${`OS ${relatorio.numero_os}`} voltar="#/">
      ${editavel && html`<${IndicadorSalvamento} relatorioId=${id} />`}
    <//>
    <p class="relatorio-sub">
      ${`${relatorio.cliente_nome} · `}<a href=${`#/equipamento/${relatorio.equipamento_id}/historico`}>Histórico deste equipamento</a>
    </p>
    ${!editavel &&
    html`<p class="faixa-leitura" role="status">
      ${ROTULO_STATUS[relatorio.status]}${relatorio.enviado_por_nome ? ` por ${relatorio.enviado_por_nome}` : ""}${relatorio.enviado_em ? ` em ${dataHora(relatorio.enviado_em)}` : ""}. Só leitura.
    </p>`}
    <nav class="abas" aria-label="Partes do relatório">
      ${ABAS.map(
        ([chave, rotulo]) => html`<a key=${chave} class=${`aba ${aba === chave ? "aba-atual" : ""}`} aria-current=${aba === chave ? "page" : undefined} href=${caminhoRelatorio(id, chave)}>
          ${rotulo}${chave === "enviar" && editavel && faltam > 0 && html` <span class="selo">${faltam}</span>`}
        </a>`
      )}
    </nav>
    <main class="aba-conteudo">
      ${aba === "identificacao" && html`<${AbaIdentificacao} ...${props} />`}
      ${aba === "checklist" && html`<${AbaChecklist} ...${props} />`}
      ${aba === "enviar" && html`<${AbaEnviar} ...${props} />`}
    </main>
  </div>`;
}
```

- [ ] **Step 2: Abas**

Arquivo `sistema/js/telas/aba-identificacao.js`:

```js
/**
 * telas/aba-identificacao.js | OS, defeito e observações gerais. Cada
 * campo é salvo sozinho ao sair dele.
 */
import { html, useState, useEffect } from "../preact.js";
import { nomeEquipamento } from "../formato.js";

const CAMPOS = [
  ["numero_os", "Nº da OS *", 30, false],
  ["defeito_relatado", "Defeito relatado", 2000, true],
  ["observacoes", "Observações gerais", 4000, true],
];

export function AbaIdentificacao({ relatorio, editavel, salvar, alterar }) {
  return html`<section class="formulario">
    <dl class="dados">
      <dt>Cliente</dt><dd>${relatorio.cliente_nome}</dd>
      <dt>Equipamento</dt><dd>${nomeEquipamento(relatorio)}</dd>
      <dt>Tipo</dt><dd>${relatorio.tipo_nome}</dd>
    </dl>
    ${CAMPOS.map(
      ([campo, rotulo, max, longo]) => html`<${CampoTexto}
        key=${campo}
        rotulo=${rotulo}
        max=${max}
        longo=${longo}
        valor=${relatorio[campo] ?? ""}
        obrigatorio=${campo === "numero_os"}
        desabilitado=${!editavel}
        aoSalvar=${(valor) => {
          alterar((r) => ({ ...r, [campo]: valor }));
          salvar({ metodo: "PATCH", caminho: `/api/relatorios/${relatorio.id}`, corpo: { [campo]: valor } });
        }}
      />`
    )}
  </section>`;
}

/** Campo de texto que salva ao perder o foco, se mudou. */
export function CampoTexto({ rotulo, valor, max, longo, obrigatorio = false, desabilitado, aoSalvar }) {
  const [texto, setTexto] = useState(valor);
  const [erro, setErro] = useState(null);
  // O relatório foi recarregado (outro tablet mexeu): mostra o valor novo.
  useEffect(() => setTexto(valor), [valor]);

  function sair() {
    const limpo = texto.trim();
    if (limpo === (valor ?? "").trim()) return;
    if (obrigatorio && !limpo) {
      setErro("Obrigatório.");
      return;
    }
    setErro(null);
    aoSalvar(limpo || null);
  }

  const Tag = longo ? "textarea" : "input";
  return html`<label class="campo">
    <span class="campo-rotulo">${rotulo}</span>
    <${Tag} class="entrada" rows=${longo ? 4 : undefined} maxlength=${max} value=${texto} disabled=${desabilitado}
      onInput=${(e) => setTexto(e.currentTarget.value)} onBlur=${sair} />
    ${erro && html`<span class="erro">${erro}</span>`}
  </label>`;
}
```

Arquivo `sistema/js/telas/aba-checklist.js`:

```js
/**
 * telas/aba-checklist.js | Itens do checklist por seção. "estado" = 4
 * botões coloridos; "medida" = número com unidade e referência; "texto" =
 * área de texto. Todos aceitam observação. Cada resposta é salva sozinha.
 */
import { html, useState, useEffect } from "../preact.js";
import { haQuanto, lerNumero, numeroBr, ROTULO_ESTADO } from "../formato.js";
import { agruparPorSecao, aplicarItem, progresso, itemRespondido } from "../relatorio-local.js";

// A aba Enviar pede para rolar até um item que falta.
let rolarPara = null;
export const pedirRolagem = (itemId) => {
  rolarPara = itemId;
};

export function AbaChecklist({ relatorio, editavel, salvar, alterar, tecnico }) {
  useEffect(() => {
    if (rolarPara === null) return;
    document.getElementById(`item-${rolarPara}`)?.scrollIntoView({ block: "center" });
    rolarPara = null;
  }, []);

  function responder(item, valores) {
    alterar((r) => aplicarItem(r, item.id, valores, tecnico.nome));
    salvar({ metodo: "PATCH", caminho: `/api/relatorios/${relatorio.id}/itens/${item.id}`, corpo: valores });
  }

  const { feitos, total } = progresso(relatorio.itens);
  if (total === 0) return html`<p class="vazio">Este tipo de redutor não tem itens de checklist.</p>`;

  return html`<section>
    <p class="progresso">${feitos} de ${total} itens respondidos</p>
    ${agruparPorSecao(relatorio.itens).map(
      (g) => html`<fieldset key=${g.secao} class="secao">
        <legend class="secao-titulo">${g.secao}</legend>
        ${g.itens.map((item) => html`<${Item} key=${item.id} item=${item} editavel=${editavel} responder=${(v) => responder(item, v)} />`)}
      </fieldset>`
    )}
  </section>`;
}

function Item({ item, editavel, responder }) {
  const [verObs, setVerObs] = useState(Boolean(item.observacao));
  return html`<div id=${`item-${item.id}`} class=${`item ${itemRespondido(item) ? "item-ok" : ""}`}>
    <p class="item-rotulo">${item.rotulo}</p>
    ${item.formato === "estado" && html`<${Estado} item=${item} editavel=${editavel} responder=${responder} />`}
    ${item.formato === "medida" && html`<${Medida} item=${item} editavel=${editavel} responder=${responder} />`}
    ${item.formato === "texto" && html`<${TextoLivre} valor=${item.valor_texto} editavel=${editavel} aoSalvar=${(v) => responder({ valor_texto: v })} />`}
    ${verObs
      ? html`<${TextoLivre} valor=${item.observacao} rotulo="Observação" editavel=${editavel} aoSalvar=${(v) => responder({ observacao: v })} />`
      : editavel && html`<button type="button" class="botao-link" onClick=${() => setVerObs(true)}>+ Observação</button>`}
    ${item.atualizado_em && html`<p class="item-autor">${item.atualizado_por_nome ?? "—"} · ${haQuanto(item.atualizado_em)}</p>`}
  </div>`;
}

function Estado({ item, editavel, responder }) {
  return html`<div class="estados" role="group" aria-label=${item.rotulo}>
    ${Object.entries(ROTULO_ESTADO).map(
      ([valor, rotulo]) => html`<button
        type="button"
        class=${`estado estado-${valor} ${item.valor_estado === valor ? "escolhido" : ""}`}
        aria-pressed=${item.valor_estado === valor}
        disabled=${!editavel}
        onClick=${() => item.valor_estado !== valor && responder({ valor_estado: valor })}
      >${rotulo}</button>`
    )}
  </div>`;
}

function Medida({ item, editavel, responder }) {
  const [texto, setTexto] = useState(numeroBr(item.valor_numero));
  const [erro, setErro] = useState(null);
  useEffect(() => setTexto(numeroBr(item.valor_numero)), [item.valor_numero]);

  function sair() {
    const lido = lerNumero(texto);
    if (!lido.ok) return setErro("Número inválido. Use vírgula para decimais (ex.: 0,15).");
    setErro(null);
    if (lido.valor !== item.valor_numero) responder({ valor_numero: lido.valor });
  }

  return html`<div class="medida">
    <input class="entrada entrada-medida" inputmode="decimal" value=${texto} disabled=${!editavel}
      aria-label=${`${item.rotulo} (${item.unidade})`}
      onInput=${(e) => setTexto(e.currentTarget.value)} onBlur=${sair}
      onKeyDown=${(e) => e.key === "Enter" && e.currentTarget.blur()} />
    <span class="unidade">${item.unidade}</span>
    ${item.referencia && html`<span class="referencia">Ref.: ${item.referencia}</span>`}
    ${erro && html`<p class="erro">${erro}</p>`}
  </div>`;
}

/** Área de texto que salva ao sair, se mudou. Vazio vira null. */
function TextoLivre({ valor, rotulo, editavel, aoSalvar }) {
  const [texto, setTexto] = useState(valor ?? "");
  useEffect(() => setTexto(valor ?? ""), [valor]);
  const sair = () => {
    const limpo = texto.trim();
    if (limpo !== (valor ?? "")) aoSalvar(limpo || null);
  };
  return html`<label class="campo">
    ${rotulo && html`<span class="campo-rotulo">${rotulo}</span>`}
    <textarea class="entrada" rows="2" maxlength="2000" value=${texto} disabled=${!editavel}
      onInput=${(e) => setTexto(e.currentTarget.value)} onBlur=${sair}></textarea>
  </label>`;
}
```

Arquivo `sistema/js/telas/aba-enviar.js`:

```js
/**
 * telas/aba-enviar.js | O que falta preencher e o botão "Enviar ao
 * escritório". Só deixa enviar com tudo respondido e tudo já salvo
 * (alterações e fotos), para o escritório receber o relatório completo.
 */
import { html, useState, useEffect } from "../preact.js";
import { api, fila, filaFotos, avisar } from "../servicos.js";
import { faltandoLocal } from "../relatorio-local.js";
import { caminhoRelatorio } from "../rotas.js";
import { irPara } from "../componentes.js";
import { pedirRolagem } from "./aba-checklist.js";

export function AbaEnviar({ relatorio, editavel, recarregar }) {
  const [pendentes, setPendentes] = useState(0);
  const [faltandoServidor, setFaltandoServidor] = useState(null);
  const [confirmando, setConfirmando] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState(null);

  useEffect(() => {
    const atualizar = async () => setPendentes(fila.pendentes(relatorio.id) + (await filaFotos.listar(relatorio.id)).length);
    atualizar();
    const s1 = fila.assinar((e) => e.relatorioId === relatorio.id && atualizar());
    const s2 = filaFotos.assinar((e) => e.relatorioId === relatorio.id && atualizar());
    return () => {
      s1();
      s2();
    };
  }, [relatorio.id]);

  if (!editavel) return html`<p class="vazio">Este relatório já foi enviado ao escritório.</p>`;

  const faltando = faltandoServidor ?? faltandoLocal(relatorio);

  function irAte(f) {
    if (f.tipo === "item") {
      pedirRolagem(f.id);
      irPara(caminhoRelatorio(relatorio.id, "checklist"));
    } else {
      irPara(caminhoRelatorio(relatorio.id, "identificacao"));
    }
  }

  async function enviar() {
    setEnviando(true);
    setErro(null);
    try {
      await api.post(`/api/relatorios/${relatorio.id}/enviar`);
      avisar(`Relatório da OS ${relatorio.numero_os} enviado ao escritório.`, "ok");
      irPara("#/");
    } catch (e) {
      setEnviando(false);
      setConfirmando(false);
      if (e.codigo === "incompleto") setFaltandoServidor(e.faltando);
      else if (e.codigo === "nao_editavel") {
        avisar(e.message, "erro");
        recarregar();
      } else setErro(e.message);
    }
  }

  return html`<section>
    ${faltando.length > 0 &&
    html`<h2 class="subtitulo">Falta preencher (${faltando.length})</h2>
      <ul class="lista-escolha">
        ${faltando.map(
          (f) => html`<li key=${f.tipo === "item" ? f.id : f.campo}><button type="button" class="item-escolha" onClick=${() => irAte(f)}>
            <b>${f.rotulo}</b>${f.secao && html`<span>${f.secao}</span>`}
          </button></li>`
        )}
      </ul>`}
    ${faltando.length === 0 && pendentes > 0 && html`<p class="alerta">Aguarde: ${pendentes} alteração(ões) ou foto(s) ainda sendo salvas.</p>`}
    ${faltando.length === 0 && pendentes === 0 && html`<p class="pronto">Tudo preenchido e salvo.</p>`}
    ${erro && html`<p class="erro" role="alert">${erro}</p>`}
    ${!confirmando
      ? html`<button type="button" class="botao botao-principal botao-largo" disabled=${faltando.length > 0 || pendentes > 0} onClick=${() => setConfirmando(true)}>Enviar ao escritório</button>`
      : html`<div class="alerta">
          <p>Depois de enviado, o relatório não pode mais ser editado no tablet. Enviar?</p>
          <div class="acoes">
            <button type="button" class="botao" onClick=${() => setConfirmando(false)} disabled=${enviando}>Cancelar</button>
            <button type="button" class="botao botao-principal" onClick=${enviar} disabled=${enviando}>${enviando ? "Enviando…" : "Sim, enviar"}</button>
          </div>
        </div>`}
  </section>`;
}
```

- [ ] **Step 3: Rota do relatório no `app.js`**

Depois de `import { TelaNovo } from "./telas/novo.js";`, acrescente:

```js
import { TelaRelatorio } from "./telas/relatorio.js";
```

e no `switch (rota.nome)`, antes de `case "historico":`, acrescente:

```js
    case "relatorio":
      return html`<${TelaRelatorio} key=${rota.id} id=${rota.id} aba=${rota.aba} tecnico=${tec} />`;
```

- [ ] **Step 4: Verificação no navegador**

Com a semente aplicada e `npm run sistema:dev` rodando, ativado e com técnico escolhido (Task 7), em 1024×768:

1. Abrir o relatório OS-5001 → aba "Checklist" com "0 de 8 itens respondidos", seções CARCAÇA, ENGRENAGENS, ROLAMENTOS, GERAL, "Salvo ✓" no cabeçalho e selo vermelho "8" em "Enviar".
2. Tocar OK, Atenção, Substituir e N.A. em quatro itens: o botão fica preenchido na cor (verde, amarelo com texto escuro, vermelho, cinza), aparece "Maria Souza · agora mesmo" e o selo diminui. Conferir no servidor: `fetch('/api/relatorios/1').then(r => r.json())` no console mostra os valores e `atualizado_por_nome`.
3. "Folga coroa/sem-fim": digitar `0,1,2` e sair → "Número inválido..." e nada salvo; digitar `0,18` e sair → salvo `0.18`.
4. "Temperatura em teste": "+ Observação", escrever "Sem acesso para medir" e sair → o item conta como respondido.
5. "Parecer técnico": escrever um texto e sair → salvo.
6. Aba "Identificação": mudar "Observações gerais" e sair → salvo; apagar o "Nº da OS" e sair → "Obrigatório." e nada salvo.
7. Aba "Enviar" com algo faltando → lista do que falta; tocar num item → vai para o checklist rolando até ele.
8. Com tudo respondido → "Tudo preenchido e salvo." → "Enviar ao escritório" → confirmação → "Sim, enviar" → volta ao início com o aviso "Relatório da OS OS-5001 enviado ao escritório." e o cartão some.
9. Abrir o relatório enviado → faixa "Enviado por Maria Souza em ... Só leitura.", botões e campos desabilitados, sem indicador de salvamento.
10. **Concorrência:** criar outro relatório, abrir o checklist, marcar o envio direto no banco (`npx wrangler d1 execute atraseven-sistema --local --command "UPDATE relatorios SET status='enviado', enviado_por=3, enviado_em='2026-11-28T01:00:00.000Z' WHERE id=2"`) e tocar dois itens → aviso "Este relatório já foi enviado por Pedro Lima. 2 alteração(ões) não foram salvas." e a tela passa a só leitura.

- [ ] **Step 5: Commit**

```bash
git add sistema/js/telas/relatorio.js sistema/js/telas/aba-identificacao.js sistema/js/telas/aba-checklist.js sistema/js/telas/aba-enviar.js sistema/js/app.js
git commit -m "Adiciona o relatório no tablet: identificação, checklist e envio ao escritório"
```

---

### Task 9: Fotos, peças e horas

**Files:**
- Create: `sistema/js/telas/aba-fotos.js`, `sistema/js/telas/aba-pecas.js`
- Modify: `sistema/js/telas/relatorio.js` (liga as duas abas)

**Interfaces:**
- Consumes: props das abas (Task 8), `filaFotos`, `comprimir`, `fila.idServidor`, `marcador`, `novoIdLocal`.
- Produces: `AbaFotos`, `AbaPecasHoras`. Registro local recém-criado: `{ ...campos, idLocal }` (sem `id`) até o `confirmado` da fila; caminho de edição/remoção = `id` do servidor, ou `fila.idServidor(...)`, ou `marcador(idLocal)`.

- [ ] **Step 1: Abas**

Arquivo `sistema/js/telas/aba-fotos.js`:

```js
/**
 * telas/aba-fotos.js | Tirar foto (câmera traseira) ou escolher da galeria,
 * com etapa e legenda. A foto é comprimida no tablet e entra na fila de
 * fotos; a miniatura aparece na hora, com o andamento do envio.
 */
import { html, useState, useEffect, useMemo } from "../preact.js";
import { filaFotos, avisar } from "../servicos.js";
import { comprimir } from "../fotos.js";
import { ROTULO_ETAPA } from "../formato.js";
import { Escolhas } from "../componentes.js";

const MAX_FOTOS = 60;
const ESTADO_PENDENTE = { pendente: "Na fila…", enviando: "Enviando…", falhou: "Não enviou", erro: "Recusada" };

export function AbaFotos({ relatorio, editavel, salvar, alterar, tecnico }) {
  const [etapa, setEtapa] = useState("chegada");
  const [pendentes, setPendentes] = useState([]);
  const [preparando, setPreparando] = useState(0);

  useEffect(() => {
    const atualizar = async () => setPendentes(await filaFotos.listar(relatorio.id));
    atualizar();
    return filaFotos.assinar((e) => e.relatorioId === relatorio.id && atualizar());
  }, [relatorio.id]);

  const total = relatorio.fotos.length + pendentes.length;

  async function receber(evento) {
    const arquivos = [...evento.currentTarget.files];
    evento.currentTarget.value = "";
    const cabem = arquivos.slice(0, Math.max(0, MAX_FOTOS - total));
    if (cabem.length < arquivos.length) avisar(`Limite de ${MAX_FOTOS} fotos por relatório.`, "erro");
    for (const arquivo of cabem) {
      setPreparando((n) => n + 1);
      try {
        const blob = await comprimir(arquivo);
        await filaFotos.adicionar({ relatorioId: relatorio.id, blob, etapa, tecnicoId: tecnico.id });
      } catch {
        avisar("Não foi possível ler esta imagem.", "erro");
      } finally {
        setPreparando((n) => n - 1);
      }
    }
  }

  function mudarFoto(foto, valores) {
    alterar((r) => ({ ...r, fotos: r.fotos.map((f) => (f.id === foto.id ? { ...f, ...valores } : f)) }));
    salvar({ metodo: "PATCH", caminho: `/api/fotos/${foto.id}`, corpo: valores });
  }

  function removerFoto(foto) {
    if (!confirm("Remover esta foto?")) return;
    alterar((r) => ({ ...r, fotos: r.fotos.filter((f) => f.id !== foto.id) }));
    salvar({ metodo: "DELETE", caminho: `/api/fotos/${foto.id}` });
  }

  return html`<section>
    ${editavel &&
    html`<div class="fotos-acoes">
      <p class="campo-rotulo">Etapa das próximas fotos</p>
      <${Escolhas} rotulo="Etapa" opcoes=${ROTULO_ETAPA} valor=${etapa} aoEscolher=${setEtapa} />
      <div class="acoes">
        <label class=${`botao botao-principal ${total >= MAX_FOTOS ? "desabilitado" : ""}`}>
          Tirar foto
          <input type="file" accept="image/*" capture="environment" class="escondido" disabled=${total >= MAX_FOTOS} onChange=${receber} />
        </label>
        <label class=${`botao ${total >= MAX_FOTOS ? "desabilitado" : ""}`}>
          Escolher da galeria
          <input type="file" accept="image/*" multiple class="escondido" disabled=${total >= MAX_FOTOS} onChange=${receber} />
        </label>
      </div>
      <p class="dica">${total} de ${MAX_FOTOS} fotos${preparando ? ` · preparando ${preparando}…` : ""}</p>
    </div>`}
    ${total === 0 && html`<p class="vazio">Nenhuma foto ainda.</p>`}
    <ul class="grade-fotos">
      ${pendentes.map((p) => html`<${FotoPendente} key=${p.idLocal} registro=${p} />`)}
      ${relatorio.fotos.map(
        (f) => html`<li key=${f.id} class="foto">
          <a href=${f.url} target="_blank" rel="noopener"><img src=${f.url} alt=${f.legenda || ROTULO_ETAPA[f.etapa]} loading="lazy" /></a>
          ${editavel
            ? html`<select class="entrada" value=${f.etapa} aria-label="Etapa" onChange=${(e) => mudarFoto(f, { etapa: e.currentTarget.value })}>
                ${Object.entries(ROTULO_ETAPA).map(([v, r]) => html`<option value=${v}>${r}</option>`)}
              </select>
              <${Legenda} valor=${f.legenda} aoSalvar=${(legenda) => mudarFoto(f, { legenda })} />
              <button type="button" class="botao-link perigo" onClick=${() => removerFoto(f)}>Remover</button>`
            : html`<p class="foto-legenda">${ROTULO_ETAPA[f.etapa]}${f.legenda ? ` · ${f.legenda}` : ""}</p>`}
        </li>`
      )}
    </ul>
  </section>`;
}

function FotoPendente({ registro }) {
  const url = useMemo(() => URL.createObjectURL(registro.blob), [registro.blob]);
  useEffect(() => () => URL.revokeObjectURL(url), [url]);
  const parado = registro.estado === "falhou" || registro.estado === "erro";
  return html`<li class=${`foto foto-pendente foto-${registro.estado}`}>
    <img src=${url} alt="Foto ainda não enviada" />
    <p class="foto-estado">${ESTADO_PENDENTE[registro.estado]}${registro.mensagem ? `: ${registro.mensagem}` : ""}</p>
    <p class="foto-legenda">${ROTULO_ETAPA[registro.etapa]}</p>
    ${parado &&
    html`<div class="acoes">
      ${registro.estado === "falhou" && html`<button type="button" class="botao botao-pequeno" onClick=${() => filaFotos.tentarDeNovo(registro.idLocal)}>Tentar de novo</button>`}
      <button type="button" class="botao botao-pequeno" onClick=${() => confirm("Descartar esta foto?") && filaFotos.descartar(registro.idLocal)}>Descartar</button>
    </div>`}
  </li>`;
}

function Legenda({ valor, aoSalvar }) {
  const [texto, setTexto] = useState(valor ?? "");
  useEffect(() => setTexto(valor ?? ""), [valor]);
  const sair = () => {
    const limpo = texto.trim();
    if (limpo !== (valor ?? "")) aoSalvar(limpo || null);
  };
  return html`<input class="entrada" placeholder="Legenda (opcional)" maxlength="200" value=${texto} onInput=${(e) => setTexto(e.currentTarget.value)} onBlur=${sair} />`;
}
```

Arquivo `sistema/js/telas/aba-pecas.js`:

```js
/**
 * telas/aba-pecas.js | Peças (trocadas ou necessárias) e horas trabalhadas.
 * Criar, editar e remover entram na fila. Um registro recém-criado ainda
 * sem id do servidor é referenciado pelo marcador {local:<id_local>}.
 */
import { html, useState } from "../preact.js";
import { api, fila, novoIdLocal } from "../servicos.js";
import { marcador } from "../fila.js";
import { lerNumero, numeroBr, dataCurta, hojeBrasilia, ROTULO_SITUACAO } from "../formato.js";
import { Escolhas, useCarga } from "../componentes.js";

/** Caminho de um registro: id do servidor, ou marcador enquanto o POST não volta. */
function refRegistro(relatorioId, x) {
  return x.id ?? fila.idServidor(relatorioId, x.idLocal) ?? marcador(x.idLocal);
}

const mesmo = (a, b) => (a.id !== undefined && a.id === b.id) || (a.idLocal !== undefined && a.idLocal === b.idLocal);

export function AbaPecasHoras(props) {
  return html`<${Pecas} ...${props} /><${Horas} ...${props} />`;
}

function Pecas({ relatorio, editavel, salvar, alterar, tecnico }) {
  const [editando, setEditando] = useState(null); // null | "nova" | peça
  const base = `/api/relatorios/${relatorio.id}/pecas`;

  function gravar(valores) {
    if (editando === "nova") {
      const idLocal = novoIdLocal();
      alterar((r) => ({ ...r, pecas: [...r.pecas, { ...valores, idLocal, atualizado_por_nome: tecnico.nome }] }));
      salvar({ metodo: "POST", caminho: base, corpo: valores, idLocal });
    } else {
      const alvo = editando;
      alterar((r) => ({ ...r, pecas: r.pecas.map((p) => (mesmo(p, alvo) ? { ...p, ...valores, atualizado_por_nome: tecnico.nome } : p)) }));
      salvar({ metodo: "PATCH", caminho: `${base}/${refRegistro(relatorio.id, alvo)}`, corpo: valores });
    }
    setEditando(null);
  }

  function remover(peca) {
    if (!confirm(`Remover "${peca.descricao}"?`)) return;
    alterar((r) => ({ ...r, pecas: r.pecas.filter((p) => !mesmo(p, peca)) }));
    salvar({ metodo: "DELETE", caminho: `${base}/${refRegistro(relatorio.id, peca)}` });
  }

  return html`<section class="bloco">
    <h2 class="subtitulo">Peças</h2>
    ${relatorio.pecas.length === 0 && html`<p class="vazio">Nenhuma peça.</p>`}
    <ul class="linhas">
      ${relatorio.pecas.map(
        (p) => html`<li key=${p.id ?? p.idLocal} class="linha">
          <span class="linha-texto"><b>${p.descricao}</b> · ${numeroBr(p.quantidade)} · ${ROTULO_SITUACAO[p.situacao]}</span>
          ${editavel &&
          html`<span class="linha-acoes">
            <button type="button" class="botao botao-pequeno" onClick=${() => setEditando(p)}>Editar</button>
            <button type="button" class="botao botao-pequeno perigo" onClick=${() => remover(p)}>Remover</button>
          </span>`}
        </li>`
      )}
    </ul>
    ${editavel && editando === null && html`<button type="button" class="botao botao-largo" onClick=${() => setEditando("nova")}>+ Adicionar peça</button>`}
    ${editando !== null && html`<${FormPeca} inicial=${editando === "nova" ? null : editando} aoSalvar=${gravar} aoCancelar=${() => setEditando(null)} />`}
  </section>`;
}

function FormPeca({ inicial, aoSalvar, aoCancelar }) {
  const [descricao, setDescricao] = useState(inicial?.descricao ?? "");
  const [quantidade, setQuantidade] = useState(inicial ? numeroBr(inicial.quantidade) : "1");
  const [situacao, setSituacao] = useState(inicial?.situacao ?? "trocada");
  const [erro, setErro] = useState(null);

  function enviar(e) {
    e.preventDefault();
    const q = lerNumero(quantidade);
    if (!descricao.trim()) return setErro("Descreva a peça.");
    if (!q.ok || q.valor === null || q.valor < 0.01) return setErro("Quantidade inválida.");
    aoSalvar({ descricao: descricao.trim(), quantidade: q.valor, situacao });
  }

  return html`<form class="formulario cartao-form" onSubmit=${enviar}>
    <label class="campo"><span class="campo-rotulo">Descrição *</span><input class="entrada" maxlength="200" value=${descricao} onInput=${(e) => setDescricao(e.currentTarget.value)} /></label>
    <label class="campo"><span class="campo-rotulo">Quantidade *</span><input class="entrada entrada-medida" inputmode="decimal" value=${quantidade} onInput=${(e) => setQuantidade(e.currentTarget.value)} /></label>
    <p class="campo-rotulo">Situação</p>
    <${Escolhas} rotulo="Situação" opcoes=${ROTULO_SITUACAO} valor=${situacao} aoEscolher=${setSituacao} />
    ${erro && html`<p class="erro" role="alert">${erro}</p>`}
    <div class="acoes">
      <button type="button" class="botao" onClick=${aoCancelar}>Cancelar</button>
      <button class="botao botao-principal">Salvar peça</button>
    </div>
  </form>`;
}

function Horas({ relatorio, editavel, salvar, alterar, tecnico }) {
  const [editando, setEditando] = useState(null);
  const tecnicos = useCarga(() => api.get("/api/tecnicos"), []);
  const base = `/api/relatorios/${relatorio.id}/horas`;
  const nomeDe = (id) => tecnicos.dados?.find((t) => t.id === id)?.nome ?? "";

  function gravar(valores) {
    const extra = { tecnico_nome: nomeDe(valores.tecnico_id) };
    if (editando === "nova") {
      const idLocal = novoIdLocal();
      alterar((r) => ({ ...r, horas: [...r.horas, { ...valores, ...extra, idLocal }] }));
      salvar({ metodo: "POST", caminho: base, corpo: valores, idLocal });
    } else {
      const alvo = editando;
      alterar((r) => ({ ...r, horas: r.horas.map((h) => (mesmo(h, alvo) ? { ...h, ...valores, ...extra } : h)) }));
      salvar({ metodo: "PATCH", caminho: `${base}/${refRegistro(relatorio.id, alvo)}`, corpo: valores });
    }
    setEditando(null);
  }

  function remover(hora) {
    if (!confirm("Remover este lançamento de horas?")) return;
    alterar((r) => ({ ...r, horas: r.horas.filter((h) => !mesmo(h, hora)) }));
    salvar({ metodo: "DELETE", caminho: `${base}/${refRegistro(relatorio.id, hora)}` });
  }

  const total = relatorio.horas.reduce((s, h) => s + h.horas, 0);

  return html`<section class="bloco">
    <h2 class="subtitulo">Horas ${total > 0 && html`<span class="dica">(total ${numeroBr(total)} h)</span>`}</h2>
    ${relatorio.horas.length === 0 && html`<p class="vazio">Nenhuma hora lançada.</p>`}
    <ul class="linhas">
      ${relatorio.horas.map(
        (h) => html`<li key=${h.id ?? h.idLocal} class="linha">
          <span class="linha-texto"><b>${h.tecnico_nome}</b> · ${dataCurta(`${h.data}T12:00:00.000Z`)} · ${numeroBr(h.horas)} h${h.atividade ? ` · ${h.atividade}` : ""}</span>
          ${editavel &&
          html`<span class="linha-acoes">
            <button type="button" class="botao botao-pequeno" onClick=${() => setEditando(h)}>Editar</button>
            <button type="button" class="botao botao-pequeno perigo" onClick=${() => remover(h)}>Remover</button>
          </span>`}
        </li>`
      )}
    </ul>
    ${editavel && editando === null && html`<button type="button" class="botao botao-largo" onClick=${() => setEditando("nova")}>+ Lançar horas</button>`}
    ${editando !== null &&
    html`<${FormHora} inicial=${editando === "nova" ? null : editando} tecnicos=${tecnicos.dados ?? []} tecnicoAtual=${tecnico} aoSalvar=${gravar} aoCancelar=${() => setEditando(null)} />`}
  </section>`;
}

function FormHora({ inicial, tecnicos, tecnicoAtual, aoSalvar, aoCancelar }) {
  const [tecnicoId, setTecnicoId] = useState(inicial?.tecnico_id ?? tecnicoAtual.id);
  const [data, setData] = useState(inicial?.data ?? hojeBrasilia());
  const [horas, setHoras] = useState(inicial?.horas ?? 1);
  const [atividade, setAtividade] = useState(inicial?.atividade ?? "");
  const passo = (d) => setHoras((h) => Math.min(24, Math.max(0.25, h + d)));

  function enviar(e) {
    e.preventDefault();
    aoSalvar({ tecnico_id: Number(tecnicoId), data, horas, atividade: atividade.trim() || null });
  }

  const opcoesTecnicos = Object.fromEntries(tecnicos.map((t) => [t.id, t.nome]));
  return html`<form class="formulario cartao-form" onSubmit=${enviar}>
    <p class="campo-rotulo">Técnico</p>
    <${Escolhas} rotulo="Técnico" opcoes=${opcoesTecnicos} valor=${String(tecnicoId)} aoEscolher=${(id) => setTecnicoId(Number(id))} />
    <label class="campo"><span class="campo-rotulo">Data</span><input class="entrada" type="date" required value=${data} onInput=${(e) => setData(e.currentTarget.value)} /></label>
    <div class="campo">
      <span class="campo-rotulo">Horas</span>
      <div class="contador">
        <button type="button" class="botao" onClick=${() => passo(-0.25)} aria-label="Menos 15 minutos">−</button>
        <output class="contador-valor">${numeroBr(horas)} h</output>
        <button type="button" class="botao" onClick=${() => passo(0.25)} aria-label="Mais 15 minutos">+</button>
      </div>
    </div>
    <label class="campo"><span class="campo-rotulo">Atividade</span><input class="entrada" maxlength="200" value=${atividade} onInput=${(e) => setAtividade(e.currentTarget.value)} /></label>
    <div class="acoes">
      <button type="button" class="botao" onClick=${aoCancelar}>Cancelar</button>
      <button class="botao botao-principal">Salvar horas</button>
    </div>
  </form>`;
}
```

- [ ] **Step 2: Ligar as abas no `relatorio.js`**

Depois de `import { AbaChecklist } from "./aba-checklist.js";`, acrescente:

```js
import { AbaFotos } from "./aba-fotos.js";
import { AbaPecasHoras } from "./aba-pecas.js";
```

e depois da linha `${aba === "checklist" && html`<${AbaChecklist} ...${props} />`}`, acrescente:

```js
      ${aba === "fotos" && html`<${AbaFotos} ...${props} />`}
      ${aba === "pecas" && html`<${AbaPecasHoras} ...${props} />`}
```

- [ ] **Step 3: Verificação no navegador (inclui a fila sem rede)**

Com um relatório em andamento aberto, em 1024×768:

1. **Peça sem rede:** no console, faça as escritas falharem como sem conexão:
   ```js
   window.__fetchReal = window.fetch;
   window.fetch = (url, init) => (init?.method && init.method !== "GET" && String(url).startsWith("/api/")) ? Promise.reject(new TypeError("Failed to fetch")) : window.__fetchReal(url, init);
   ```
   Aba "Peças e horas" → "+ Adicionar peça" → "Retentor 45x62x8", quantidade 2, "Trocada" → "Salvar peça". Logo em seguida "Editar" → quantidade 3 → salvar. Esperado: a linha mostra "· 3 ·", o cabeçalho mostra "Sem conexão, tentando de novo…", e `JSON.parse(localStorage.getItem("atra_fila:<id>")).ops` tem um POST com `id_local` e um PATCH em `/pecas/{local:<o mesmo id_local>}`.
2. **App reaberto:** recarregue a página (a rede volta ao normal). Em até 2 s: `localStorage` sem `atra_fila:*`, indicador "Salvo ✓", e no servidor uma única peça com quantidade 3 e `atualizado_por_nome` do técnico.
3. **Horas:** "+ Lançar horas" → técnico atual já escolhido, data de hoje, "+" duas vezes (1,5 h) → salvar → linha "Maria Souza · <hoje> · 1,5 h" e "(total 1,5 h)". Editar e remover funcionam.
4. **Foto:** aba "Fotos" → etapa "Dano" → "Escolher da galeria" com uma imagem grande (ex.: 3000×2000). Esperado: miniatura "Na fila…/Enviando…" e depois a foto do servidor; `fetch('/api/relatorios/<id>').then(r => r.json())` mostra `etapa: "dano"`, `mime: "image/jpeg"`, e a imagem em `url` tem lado maior 1600 px. Legenda salva ao sair do campo; trocar a etapa no seletor salva; "Remover" pede confirmação e remove.
5. **Foto sem rede:** com o `fetch` falso do passo 1, escolher outra foto → "Não enviou: Sem conexão com o servidor." com "Tentar de novo" e "Descartar"; restaurar `window.fetch = window.__fetchReal` e tocar "Tentar de novo" → a foto sobe uma vez só.
6. Num relatório enviado, as duas abas ficam sem botões de adicionar, editar ou remover.

- [ ] **Step 4: Commit**

```bash
git add sistema/js/telas/aba-fotos.js sistema/js/telas/aba-pecas.js sistema/js/telas/relatorio.js
git commit -m "Adiciona fotos, peças e horas ao relatório do tablet"
```

---

### Task 10: PWA (manifest, ícones e service worker)

**Files:**
- Create: `scripts/gerar-icones.mjs`, `sistema/manifest.webmanifest`, `sistema/sw.js`
- Create (gerados): `sistema/icones/icone-192.png`, `sistema/icones/icone-512.png`
- Modify: `sistema/js/app.js` (registro do service worker)

**Interfaces:**
- Produces: app instalável ("Adicionar à tela inicial") com escopo `/sistema/`; cache `atra-sistema-v1` só de GETs em `/sistema/` (rede primeiro, cópia de reserva). A `/api` nunca passa pelo service worker.

- [ ] **Step 1: Ícones**

Arquivo `scripts/gerar-icones.mjs`:

```js
/**
 * gerar-icones.mjs | Gera os ícones PNG do app (192 e 512 px) com a
 * engrenagem branca da marca sobre o verde, desenhada com a mesma
 * geometria do favicon.svg. Sem dependências: rasteriza com 4×4 amostras
 * por pixel (bordas suaves) e grava o PNG com o zlib do Node.
 *
 *   node scripts/gerar-icones.mjs     (só precisa rodar de novo se o desenho mudar)
 *
 * Fundo verde em toda a área ("maskable"): o Android recorta no formato
 * dele. A engrenagem ocupa 64% do lado, dentro da zona segura de 80%.
 */
import { writeFile, mkdir } from "fs/promises";
import { deflateSync } from "zlib";
import path from "path";
import { fileURLToPath } from "url";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const VERDE = [0x16, 0x8a, 0x63];
const BRANCO = [0xff, 0xff, 0xff];

// Geometria do favicon.svg (caixa 40×40, engrenagem escalada 0,8 no centro).
const ESCALA = 0.8;
const DENTES_RETOS = [[18, 4, 22, 8], [18, 32, 22, 36], [4, 18, 8, 22], [32, 18, 36, 22]];
const DENTES_DIAGONAIS = [[9.88, 9.88], [30.12, 30.12], [9.88, 30.12], [30.12, 9.88]];

function naEngrenagem(x, y) {
  // Desfaz a escala: ponto no sistema original do favicon.
  const px = 20 + (x - 20) / ESCALA;
  const py = 20 + (y - 20) / ESCALA;
  const r = Math.hypot(px - 20, py - 20);
  if (r <= 8 && r >= 4) return true;
  if (DENTES_RETOS.some(([x1, y1, x2, y2]) => px >= x1 && px <= x2 && py >= y1 && py <= y2)) return true;
  return DENTES_DIAGONAIS.some(([cx, cy]) => Math.abs(px - cx) + Math.abs(py - cy) <= 2.83);
}

function pixels(tamanho) {
  const linhas = [];
  const N = 4;
  for (let y = 0; y < tamanho; y++) {
    const linha = Buffer.alloc(1 + tamanho * 3); // 1º byte: filtro 0
    for (let x = 0; x < tamanho; x++) {
      let dentro = 0;
      for (let sy = 0; sy < N; sy++) {
        for (let sx = 0; sx < N; sx++) {
          const fx = ((x + (sx + 0.5) / N) / tamanho) * 40;
          const fy = ((y + (sy + 0.5) / N) / tamanho) * 40;
          if (naEngrenagem(fx, fy)) dentro++;
        }
      }
      const a = dentro / (N * N);
      for (let c = 0; c < 3; c++) linha[1 + x * 3 + c] = Math.round(VERDE[c] * (1 - a) + BRANCO[c] * a);
    }
    linhas.push(linha);
  }
  return Buffer.concat(linhas);
}

const TABELA_CRC = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc32(buf) {
  let c = 0xffffffff;
  for (const b of buf) c = TABELA_CRC[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function bloco(tipo, dados) {
  const tamanho = Buffer.alloc(4);
  tamanho.writeUInt32BE(dados.length);
  const corpo = Buffer.concat([Buffer.from(tipo, "ascii"), dados]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(corpo));
  return Buffer.concat([tamanho, corpo, crc]);
}
function png(tamanho) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(tamanho, 0);
  ihdr.writeUInt32BE(tamanho, 4);
  ihdr[8] = 8; // 8 bits por canal
  ihdr[9] = 2; // RGB
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    bloco("IHDR", ihdr),
    bloco("IDAT", deflateSync(pixels(tamanho), { level: 9 })),
    bloco("IEND", Buffer.alloc(0)),
  ]);
}

const destino = path.join(ROOT, "sistema", "icones");
await mkdir(destino, { recursive: true });
for (const tamanho of [192, 512]) {
  await writeFile(path.join(destino, `icone-${tamanho}.png`), png(tamanho));
  console.log(`+ sistema/icones/icone-${tamanho}.png`);
}
```

Run: `npm run sistema:icones`
Expected: `+ sistema/icones/icone-192.png` e `+ sistema/icones/icone-512.png`. Abra o de 192: engrenagem branca do favicon (anel com oito dentes) sobre verde, ocupando o centro com folga nas bordas.

- [ ] **Step 2: Manifest e service worker**

Arquivo `sistema/manifest.webmanifest`:

```json
{
  "name": "Relatórios ATRA SEVEN",
  "short_name": "Relatórios",
  "description": "Relatórios de manutenção do galpão ATRA SEVEN.",
  "lang": "pt-BR",
  "start_url": "/sistema/",
  "scope": "/sistema/",
  "display": "standalone",
  "orientation": "any",
  "background_color": "#ffffff",
  "theme_color": "#168a63",
  "icons": [
    { "src": "icones/icone-192.png", "sizes": "192x192", "type": "image/png", "purpose": "any maskable" },
    { "src": "icones/icone-512.png", "sizes": "512x512", "type": "image/png", "purpose": "any maskable" }
  ]
}
```

Arquivo `sistema/sw.js`:

```js
/**
 * sw.js | Service worker do app do tablet. Só cuida dos arquivos
 * estáticos de /sistema/ (nunca da /api): busca na rede primeiro e guarda
 * uma cópia; sem rede, serve a cópia. Assim uma versão nova chega sempre
 * que há internet, sem precisar trocar o número da versão a cada deploy.
 * Ter um fetch handler é também o que deixa o app "instalável".
 */
const CACHE = "atra-sistema-v1";

self.addEventListener("install", () => self.skipWaiting());

self.addEventListener("activate", (evento) => {
  evento.waitUntil(
    caches
      .keys()
      .then((nomes) => Promise.all(nomes.filter((n) => n !== CACHE).map((n) => caches.delete(n))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (evento) => {
  const { request } = evento;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin || !url.pathname.startsWith("/sistema/")) return;

  evento.respondWith(
    fetch(request)
      .then((resposta) => {
        if (resposta.ok) {
          const copia = resposta.clone();
          caches.open(CACHE).then((cache) => cache.put(request, copia));
        }
        return resposta;
      })
      .catch(() =>
        caches.match(request, { ignoreSearch: true }).then((guardada) => guardada || caches.match("/sistema/"))
      )
  );
});
```

- [ ] **Step 3: Registrar o service worker no `app.js`**

Acrescente ao fim de `sistema/js/app.js`:

```js

if ("serviceWorker" in navigator) {
  navigator.serviceWorker.register("./sw.js").catch(() => {
    // Sem service worker o app funciona; só não fica "instalável".
  });
}
```

- [ ] **Step 4: Conferir num Chromium de verdade**

O painel embutido do Claude não registra service worker; use o Edge em modo headless, controlado pelo protocolo de depuração. Com `npm run sistema:dev` rodando, salve este script **fora do repositório** (ex.: na pasta temporária) e rode com `node <arquivo> <pasta-de-perfil-temporária>`:

```js
// Abre o Edge headless, carrega /sistema/ e confere o service worker via CDP.
import { spawn } from "child_process";
const EDGE = "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe";
const perfil = process.argv[2];
const edge = spawn(EDGE, ["--headless=new", "--disable-gpu", "--remote-debugging-port=9333", `--user-data-dir=${perfil}`, "about:blank"], { stdio: "ignore" });
const espera = (ms) => new Promise((r) => setTimeout(r, ms));
try {
  let alvos;
  for (let i = 0; i < 30; i++) {
    try { alvos = await (await fetch("http://127.0.0.1:9333/json")).json(); break; } catch { await espera(300); }
  }
  const pagina = alvos.find((a) => a.type === "page");
  const ws = new WebSocket(pagina.webSocketDebuggerUrl);
  await new Promise((r) => (ws.onopen = r));
  let n = 0;
  const pendentes = new Map();
  ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id && pendentes.has(d.id)) { pendentes.get(d.id)(d); pendentes.delete(d.id); } };
  const cmd = (method, params = {}) => new Promise((r) => { const id = ++n; pendentes.set(id, r); ws.send(JSON.stringify({ id, method, params })); });
  const avaliar = async (expr) => (await cmd("Runtime.evaluate", { expression: expr, awaitPromise: true, returnByValue: true })).result?.result?.value;
  await cmd("Page.enable");
  await cmd("Page.navigate", { url: "http://localhost:8788/sistema/" });
  await espera(4000);
  console.log("controlado?", await avaliar("(async () => { const reg = await navigator.serviceWorker.ready; return reg.active?.scriptURL + ' estado=' + reg.active?.state; })()"));
  await cmd("Page.reload");
  await espera(3000);
  console.log("controller após reload:", await avaliar("navigator.serviceWorker.controller?.scriptURL || 'nenhum'"));
  console.log("cache:", await avaliar("(async () => { const c = await caches.open('atra-sistema-v1'); return (await c.keys()).map(r => new URL(r.url).pathname).sort().join(', '); })()"));
  console.log("manifest:", await avaliar("fetch('./manifest.webmanifest').then(r => r.json()).then(m => m.icons.length + ' ícones, start_url=' + m.start_url)"));
  ws.close();
} finally {
  edge.kill();
}
```

Expected: `controlado? http://localhost:8788/sistema/sw.js estado=activated`; o controller após o reload é o `sw.js`; o cache lista só caminhos em `/sistema/` (nenhum `/api/`); `2 ícones, start_url=/sistema/`.

- [ ] **Step 5: Commit**

```bash
git add scripts/gerar-icones.mjs sistema/manifest.webmanifest sistema/sw.js sistema/icones/ sistema/js/app.js
git commit -m "Torna o app do tablet instalável: manifest, ícones e service worker"
```

---

### Task 11: Documentação, publicação em `public/` e verificação final

**Files:**
- Modify: `README.md`
- Modify (gerado): `public/` (`node build.mjs`)

- [ ] **Step 1: README**

Na tabela "Decisões que não devem ser desfeitas" (a última coisa do README), acrescente estas linhas ao fim:

```markdown
| `sistema/js/fila.js` | Toda alteração do tablet passa pela fila no `localStorage` e só sai quando a API confirma | A rede do galpão falha; fechar o app ou perder o sinal não pode perder o que o técnico preencheu |
| `sistema/js/` | Criações mandam `id_local`; a fila manda o `X-Tecnico` de quem fez a alteração | Reenviar não duplica, e a autoria fica certa mesmo se outro técnico pegar o tablet antes de a alteração subir |
| `scripts/copiar-vendor.mjs` | Preact e htm em `sistema/vendor/`, com o import de `preact` reescrito | Sem CDN e sem import map: a CSP de `/sistema` não aceita script inline |
| `_headers` | `/sistema/*` desliga (`!`) a CSP e a Permissions-Policy do site e põe as próprias | O site bloqueia a câmera; sem o `!` o navegador aplicaria as duas CSPs juntas |
| `sistema/sw.js` | Service worker só para `/sistema/`, rede primeiro | Versão nova chega sempre que há internet; a `/api` nunca vem do cache |
```

Depois da tabela, no fim do arquivo, acrescente a subseção:

````markdown
### App do tablet (`/sistema`)

Para testar localmente:

```bash
npm run sistema:migrar-local   # esquema do D1 local
npm run sistema:semear-local   # dados de exemplo (também renova o código do tablet)
npm run sistema:dev            # monta public/ e sobe site + API + app
```

Abra `http://localhost:8788/sistema/` e ative com o código **123456**. Os dados de exemplo trazem os técnicos João, Maria e Pedro, o tipo "Coroa e sem-fim" com 8 itens, o cliente "Mineradora Alfa" com um equipamento, e o usuário do escritório `teste@atraseven.local` / `senha-local-123` (só no banco local).

- Se o D1 local foi criado antes da coluna `id_local` (commit `8a47307`), apague `.wrangler/state/v3/d1` e `.wrangler/state/v3/r2` e rode `npm run sistema:migrar-local` de novo.
- O app roda sem build: os arquivos de `sistema/` vão como estão. Depois de mudar algo em `sistema/`, `node build.mjs` (ou `npm run sistema:dev`) atualiza `public/sistema/`, que é comitada.
- Para atualizar o Preact ou o htm: mude a versão no `package.json`, rode `npm install` e `npm run sistema:vendor`.
- Os ícones saem de `npm run sistema:icones`.
- O painel de navegador embutido do Claude não registra service worker. Para conferir o PWA, use o Chrome ou o Edge.
````

- [ ] **Step 2: Suíte inteira**

Run: `npm test`
Expected: PASS em tudo (API + 36 testes do front).

- [ ] **Step 3: Gerar `public/` e conferir o que mudou**

Run: `node build.mjs`
Run: `git status --short public/`
Expected: só arquivos novos em `public/sistema/` e o `public/_headers` atualizado. Nenhum outro arquivo do site muda.

- [ ] **Step 4: Passada final no navegador**

Com `npm run sistema:semear-local` e `npm run sistema:dev`, em **800×1280 (tablet em retrato)** e depois em **1024×768**: ativar → técnico → novo relatório → checklist inteiro → uma foto → uma peça e uma hora → enviar. Conferir que nada estoura a largura, que os alvos de toque são confortáveis e que o console fica limpo (fora o 401 de antes da ativação).

- [ ] **Step 5: Commit**

```bash
git add README.md public/
git commit -m "Documenta o app do tablet e publica /sistema em public/"
```

## Correções depois da revisão final

A revisão final do branch (depois da Task 11) achou cinco problemas reais, corrigidos num commit próprio. O código das tasks acima é o de antes dessas correções; o do repositório é o corrigido.

1. Editar peça ou hora com o formulário aberto antes de o servidor confirmar a criação perdia a edição: o caminho agora sai do registro atual da lista (`caminhoDe` em `aba-pecas.js`).
2. Dois envios simultâneos da mesma foto (ex.: "Tentar de novo" + volta da conexão) duplicavam o POST e podiam regravar a foto: a marca de envio é síncrona e uma foto descartada durante o envio não volta (`fotos.js`).
3. Foto recusada por técnico desativado travava: a fila de fotos emite `pausa` e `retomar({ tecnicoId })` reenvia em nome do novo técnico; a fila de alterações passa só as alterações do técnico recusado (não as de todos).
4. Recarregar o relatório apagava da tela o que ainda estava na fila: `aplicarAlteracao` (em `relatorio-local.js`, testada) aplica cada alteração na hora e reaplica a fila (`fila.ops()`) sobre o GET. As abas não mexem mais no estado por conta própria; só chamam `salvar()`.
5. Sem tempo limite, uma requisição pendurada travava a fila: `criarApi` cancela em 30 s (foto, 2 min). O envio de foto não segura mais a próxima: `filaFotos.adicionar` guarda e devolve; `processar()` espera os envios.

Menores, no mesmo commit: o `id_local` do novo relatório sobrevive a Voltar/Avançar com o mesmo equipamento; um campo único `CampoAoSair` substitui três cópias; o service worker só devolve a página de reserva para navegação; `tx.onabort` no IndexedDB; o "Carregando…" do HTML é limpo antes do primeiro render.

## Próximo passo

Plano 3 — app do escritório (login, lista e filtros, ver relatório, status e reabrir, impressão/PDF, cadastros, autorização de tablets), E2E com Playwright, criação do D1/R2 reais e merge na `main`. Antes de liberar o tablet para a equipe, o teste manual num Android real (spec 10): câmera, "Adicionar à tela inicial" e tamanho dos alvos de toque.
