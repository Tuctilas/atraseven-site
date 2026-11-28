# Sistema de Relatórios — Plano 3: App do escritório e implantação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Entregar as telas do escritório em `/sistema` (login, relatórios com filtros, ver relatório com status, reabrir e impressão/PDF, cadastros), testar o caminho completo tablet → escritório com Playwright e colocar o sistema no ar: D1 e R2 reais (produção e preview), primeiro usuário e merge na `main`.

**Architecture:** O escritório é outro app dentro do mesmo `/sistema`: `app.js` abre o app do tablet ou o do escritório pelo papel da sessão. As telas do escritório ficam em `sistema/js/escritorio/`, com rotas próprias por hash (os filtros da lista ficam no endereço) e regras puras testáveis (`rotas.js`, `regras.js`). Os cadastros usam um formulário genérico (`Formulario` em `escritorio/ui.js`). A impressão é a do navegador, com folha própria em `escritorio.css`. O E2E sobe um servidor do Pages com banco local só dos testes e usa o Edge já instalado. A implantação cria os recursos na conta Cloudflare e publica pela `main`, **sempre com o OK do usuário a cada passo**.

**Tech Stack:** Preact 10.29.8 + htm 3.1.1 (sem build), Cloudflare Pages + D1 + R2, Wrangler 4.169.0, Vitest 5.1.2, Playwright 1.65.1 (`channel: "msedge"`).

**Spec:** `docs/superpowers/specs/2026-11-27-sistema-relatorios-manutencao-design.md` (seções 7.2, 9, 10 e 11). **Contrato da API:** `docs/sistema-api.md`.

## Roteiro dos planos

| Plano | Entrega | Situação |
|---|---|---|
| 1 — Fundação e API | Banco, fotos, todas as rotas `/api`, testes da API | concluído |
| 2 — App do tablet | `sistema/` com Preact+htm, PWA, telas do galpão, fila local, fotos | concluído |
| **3 — App do escritório e implantação** (este) | Telas do escritório, impressão/PDF, E2E Playwright, D1/R2 reais, merge na `main` | agora |

## Global Constraints

- Tasks 1–6 no branch `sistema-relatorios`, sem push. **Push e merge na `main` só nas Tasks 8 e 9, com o OK explícito do usuário na hora.**
- **Implantação (Tasks 7–9):** cada passo que cria recurso na conta Cloudflare, envia ao GitHub ou publica o site **para e pede o OK do usuário antes**, dizendo o que vai acontecer. Um OK vale só para aquele passo.
- **Senhas reais nunca passam pelo agente:** o primeiro usuário de produção (e o do preview) é criado pelo próprio usuário, no terminal dele, com `scripts/criar-usuario.mjs`.
- O repositório é **público**: nada de dado real, `.sql` com hash de senha ou segredo. IDs do D1 e nomes de bucket não são segredo (vão no `wrangler.toml`).
- Versões exatas (devDependencies, `--save-exact`): `@playwright/test@1.65.1`. O Playwright usa o Edge do PC (`channel: "msedge"`): **não** rode `npx playwright install`.
- Sem build e sem CDN para scripts; a CSP de `/sistema/*` não aceita script inline (nada de `onclick=`, `javascript:`, `<style>` inline).
- Módulos de regras (`escritorio/rotas.js`, `escritorio/regras.js`) não importam `preact.js` nem `servicos.js` (rodam nos testes, sem DOM).
- Não alterar o site (`index.html`, `adm.html`, `privacidade.html`, `css/`, `js/`, `robots.txt`, `_redirects`, `_headers` fora do bloco `/sistema/*`).
- `public/` é gerada por `node build.mjs` e é comitada só na Task 6 (e de novo se `sistema/` mudar depois).
- Textos em português do Brasil. Escritório: PC com mouse (alvos menores que no tablet).
- Se o git do PC não tiver identidade configurada, faça os commits com `git -c user.name="..." -c user.email="..." commit ...`, usando o autor dos commits anteriores.

## Mapa de arquivos

| Arquivo | Responsabilidade |
|---|---|
| `sistema/js/escritorio/rotas.js` | Rotas `#/...` do escritório, com filtros no endereço |
| `sistema/js/escritorio/regras.js` | Próximo status, não visto, totais, ordem do checklist, texto dos eventos |
| `sistema/js/escritorio/ui.js` | `Pagina`, `Formulario` (cadastros), `Paginacao`, `SeloStatus` |
| `sistema/js/escritorio/app.js` | Menu lateral com contagem de não vistos e a tela de cada rota |
| `sistema/js/escritorio/entrar.js` | Login do escritório |
| `sistema/js/escritorio/relatorios.js` | Lista com filtros e paginação |
| `sistema/js/escritorio/relatorio.js` | Ver relatório: status, reabrir, fotos ampliadas, imprimir |
| `sistema/js/escritorio/clientes.js` | Clientes, equipamentos e histórico do equipamento |
| `sistema/js/escritorio/cadastros.js` | Técnicos, tablets (autorizar/revogar) e usuários |
| `sistema/js/escritorio/tipos.js` | Tipos de redutor e editor de checklist |
| `sistema/css/escritorio.css` | Visual do escritório e folha de impressão |
| `sistema/js/app.js` (substituir) | Abre o app do tablet ou do escritório; login em `#/entrar` |
| `sistema/js/componentes.js`, `telas/novo.js`, `telas/ativar.js`, `servicos.js`, `index.html` (modificar) | Pequenos ajustes (rota parametrizável, `textoErro` compartilhado, link para o login, CSS) |
| `test/sistema/escritorio.test.js` | Testes de `rotas.js` e `regras.js` |
| `playwright.config.mjs`, `e2e/servidor.mjs`, `e2e/fluxo.spec.mjs` | E2E: dois tablets e o escritório no mesmo relatório |
| `wrangler.toml` (modificar, Task 7) | IDs reais e `[env.preview]` com banco e bucket próprios |
| `README.md` (modificar) | Escritório, E2E e implantação |

---

### Task 1: Regras do escritório (rotas e regras de tela)

**Files:**
- Create: `sistema/js/escritorio/rotas.js`, `sistema/js/escritorio/regras.js`
- Test: `test/sistema/escritorio.test.js`

**Interfaces:**
- Produces:
  - `rotas.js`: `lerRotaEscritorio(hash) → { nome: "relatorios", filtros } | { nome: "entrar" } | { nome: "relatorio"|"cliente"|"equipamento"|"tipo", id } | { nome: "clientes", q, pagina } | { nome: "tecnicos"|"tipos"|"tablets"|"usuarios" }` (o que não reconhece vira a lista); `hashRelatorios(filtros) → "#/relatorios?..."`.
  - `regras.js`: `acaoDeStatus(status) → { novo, rotulo } | null`, `naoVisto(relatorio) → boolean`, `totalHoras(horas) → number`, `resumoEstados(itens) → { ok, atencao, substituir, na }`, `moverNaOrdem(ids, indice, delta) → number[] | null`, `secoesDe(itens) → string[]`, `textoEvento(evento) → string`.

- [ ] **Step 1: Escrever os testes (vão falhar)**

Arquivo `test/sistema/escritorio.test.js`:

```js
import { describe, it, expect } from "vitest";
import { lerRotaEscritorio, hashRelatorios } from "../../sistema/js/escritorio/rotas.js";
import { acaoDeStatus, naoVisto, totalHoras, moverNaOrdem, secoesDe, textoEvento, resumoEstados } from "../../sistema/js/escritorio/regras.js";

describe("rotas do escritório", () => {
  it("lista de relatórios com filtros vindos do endereço", () => {
    expect(lerRotaEscritorio("")).toEqual({ nome: "relatorios", filtros: {} });
    expect(lerRotaEscritorio("#/relatorios?status=enviado&q=alfa&pagina=2&lixo=1&os=")).toEqual({
      nome: "relatorios",
      filtros: { status: "enviado", q: "alfa", pagina: "2" },
    });
    expect(hashRelatorios({ status: "enviado", q: "alfa beta", os: "" })).toBe("#/relatorios?status=enviado&q=alfa+beta");
    expect(hashRelatorios({})).toBe("#/relatorios");
  });

  it("cada tela e o que não reconhece cai na lista", () => {
    expect(lerRotaEscritorio("#/entrar")).toEqual({ nome: "entrar" });
    expect(lerRotaEscritorio("#/relatorios/12")).toEqual({ nome: "relatorio", id: 12 });
    expect(lerRotaEscritorio("#/clientes?q=mina&pagina=3")).toEqual({ nome: "clientes", q: "mina", pagina: 3 });
    expect(lerRotaEscritorio("#/clientes")).toEqual({ nome: "clientes", q: "", pagina: 1 });
    expect(lerRotaEscritorio("#/clientes/4")).toEqual({ nome: "cliente", id: 4 });
    expect(lerRotaEscritorio("#/equipamentos/9")).toEqual({ nome: "equipamento", id: 9 });
    expect(lerRotaEscritorio("#/tipos/2")).toEqual({ nome: "tipo", id: 2 });
    for (const nome of ["tecnicos", "tipos", "tablets", "usuarios"]) expect(lerRotaEscritorio(`#/${nome}`)).toEqual({ nome });
    for (const ruim of ["#/relatorios/abc", "#/clientes/0", "#/qualquer", "#/tipos/2/x"]) {
      expect(lerRotaEscritorio(ruim)).toEqual({ nome: "relatorios", filtros: {} });
    }
  });
});

describe("regras do escritório", () => {
  it("o status só anda para a frente", () => {
    expect(acaoDeStatus("enviado")).toEqual({ novo: "recebido", rotulo: "Marcar como recebido" });
    expect(acaoDeStatus("recebido")).toEqual({ novo: "orcado", rotulo: "Marcar como orçado" });
    expect(acaoDeStatus("orcado")).toBeNull();
    expect(acaoDeStatus("em_andamento")).toBeNull();
  });

  it("não visto = enviado e ainda não aberto pelo escritório", () => {
    expect(naoVisto({ status: "enviado", visto_escritorio_em: null })).toBe(true);
    expect(naoVisto({ status: "enviado", visto_escritorio_em: "2026-11-27T10:00:00.000Z" })).toBe(false);
    expect(naoVisto({ status: "recebido", visto_escritorio_em: null })).toBe(false);
  });

  it("total de horas e resumo dos estados do checklist", () => {
    expect(totalHoras([{ horas: 1.5 }, { horas: 0.25 }])).toBe(1.75);
    expect(totalHoras([])).toBe(0);
    const itens = [{ formato: "estado", valor_estado: "ok" }, { formato: "estado", valor_estado: "substituir" }, { formato: "estado", valor_estado: "ok" }, { formato: "medida", valor_numero: 1 }];
    expect(resumoEstados(itens)).toEqual({ ok: 2, atencao: 0, substituir: 1, na: 0 });
  });

  it("mover na ordem troca com o vizinho e ignora as bordas", () => {
    expect(moverNaOrdem([1, 2, 3], 1, -1)).toEqual([2, 1, 3]);
    expect(moverNaOrdem([1, 2, 3], 1, 1)).toEqual([1, 3, 2]);
    expect(moverNaOrdem([1, 2, 3], 0, -1)).toBeNull();
    expect(moverNaOrdem([1, 2, 3], 2, 1)).toBeNull();
  });

  it("seções distintas na ordem em que aparecem", () => {
    expect(secoesDe([{ secao: "A" }, { secao: "B" }, { secao: "A" }])).toEqual(["A", "B"]);
  });

  it("texto de cada evento do relatório", () => {
    expect(textoEvento({ acao: "criado", ator_nome: "João" })).toBe("Criado por João");
    expect(textoEvento({ acao: "enviado", ator_nome: "Maria" })).toBe("Enviado ao escritório por Maria");
    expect(textoEvento({ acao: "status", detalhe: "recebido", ator_nome: "Ana" })).toBe("Marcado como Recebido por Ana");
    expect(textoEvento({ acao: "reaberto", ator_nome: "Ana" })).toBe("Reaberto por Ana");
    expect(textoEvento({ acao: "criado", ator_nome: null })).toBe("Criado por —");
  });
});
```

- [ ] **Step 2: Rodar e confirmar a falha**

Run: `npx vitest run test/sistema/escritorio.test.js`
Expected: FAIL (`sistema/js/escritorio/rotas.js` inexistente).

- [ ] **Step 3: Criar os módulos**

Arquivo `sistema/js/escritorio/rotas.js`:

```js
/**
 * escritorio/rotas.js | Rotas do app do escritório por hash (#/...). Os
 * filtros da lista ficam no endereço: dá para voltar, recarregar e
 * guardar nos favoritos sem perder a busca.
 *
 *   #/relatorios[?status=&cliente_id=&os=&tecnico_id=&de=&ate=&q=&pagina=]
 *   #/relatorios/12           ver relatório
 *   #/clientes[?q=&pagina=]   #/clientes/4    #/equipamentos/9
 *   #/tecnicos  #/tipos  #/tipos/2 (editor de checklist)  #/tablets  #/usuarios
 *   #/entrar                  login (sem sessão)
 */
import { query } from "../api.js";

const FILTROS = ["status", "cliente_id", "os", "tecnico_id", "de", "ate", "q", "pagina"];
const SIMPLES = ["tecnicos", "tipos", "tablets", "usuarios"];

const id = (texto) => (/^[1-9]\d{0,9}$/.test(texto ?? "") ? Number(texto) : null);
const pagina = (texto) => id(texto) ?? 1;

export function lerRotaEscritorio(hash) {
  const [caminho, busca = ""] = String(hash || "").replace(/^#\/?/, "").split("?");
  const partes = caminho.split("/").filter(Boolean);
  const params = Object.fromEntries(new URLSearchParams(busca));
  const [primeira, segunda] = partes;
  const lista = { nome: "relatorios", filtros: {} };

  if (partes.length > 2) return lista;
  if (partes.length === 0 || (primeira === "relatorios" && segunda === undefined)) {
    return { nome: "relatorios", filtros: Object.fromEntries(FILTROS.filter((f) => params[f]).map((f) => [f, params[f]])) };
  }
  if (segunda === undefined) {
    if (primeira === "entrar") return { nome: "entrar" };
    if (primeira === "clientes") return { nome: "clientes", q: params.q ?? "", pagina: pagina(params.pagina) };
    if (SIMPLES.includes(primeira)) return { nome: primeira };
    return lista;
  }
  const n = id(segunda);
  if (!n) return lista;
  const detalhe = { relatorios: "relatorio", clientes: "cliente", equipamentos: "equipamento", tipos: "tipo" }[primeira];
  return detalhe ? { nome: detalhe, id: n } : lista;
}

/** Endereço da lista de relatórios com estes filtros (vazios ficam de fora). */
export const hashRelatorios = (filtros) => `#/relatorios${query(filtros)}`;
```

Arquivo `sistema/js/escritorio/regras.js`:

```js
/**
 * escritorio/regras.js | Regras de tela do escritório, sem DOM (testáveis):
 * próximo status, "não visto", totais, ordem do checklist, eventos.
 */
import { ROTULO_STATUS } from "../formato.js";

const PROXIMO = { enviado: "recebido", recebido: "orcado" };

/** O botão de status do relatório (só para a frente), ou null. */
export function acaoDeStatus(status) {
  const novo = PROXIMO[status];
  return novo ? { novo, rotulo: `Marcar como ${ROTULO_STATUS[novo].toLowerCase()}` } : null;
}

/** Enviado e ainda não aberto pelo escritório (destacado na lista e contado no menu). */
export const naoVisto = (r) => r.status === "enviado" && !r.visto_escritorio_em;

export const totalHoras = (horas) => horas.reduce((soma, h) => soma + h.horas, 0);

/** Quantos itens de "estado" em cada resposta. */
export function resumoEstados(itens) {
  const resumo = { ok: 0, atencao: 0, substituir: 0, na: 0 };
  for (const i of itens) if (i.formato === "estado" && i.valor_estado in resumo) resumo[i.valor_estado]++;
  return resumo;
}

/** Nova ordem com o item da posição `indice` trocado com o vizinho; null nas bordas. */
export function moverNaOrdem(ids, indice, delta) {
  const alvo = indice + delta;
  if (alvo < 0 || alvo >= ids.length) return null;
  const novos = [...ids];
  [novos[indice], novos[alvo]] = [novos[alvo], novos[indice]];
  return novos;
}

/** Seções distintas na ordem em que aparecem (sugestões ao criar item). */
export const secoesDe = (itens) => [...new Set(itens.map((i) => i.secao))];

const ACAO = {
  criado: () => "Criado",
  enviado: () => "Enviado ao escritório",
  status: (e) => `Marcado como ${ROTULO_STATUS[e.detalhe] ?? e.detalhe}`,
  reaberto: () => "Reaberto",
};

export const textoEvento = (e) => `${(ACAO[e.acao] ?? (() => e.acao))(e)} por ${e.ator_nome ?? "—"}`;
```

- [ ] **Step 4: Rodar e confirmar que passa**

Run: `npx vitest run test/sistema/escritorio.test.js`
Expected: PASS (8 testes).

- [ ] **Step 5: Commit**

```bash
git add sistema/js/escritorio/rotas.js sistema/js/escritorio/regras.js test/sistema/escritorio.test.js
git commit -m "Adiciona as rotas e regras de tela do escritório"
```

---

### Task 2: Entrada do escritório (login, menu e lista de relatórios)

**Files:**
- Modify: `sistema/js/componentes.js`, `sistema/js/telas/novo.js`, `sistema/js/servicos.js`, `sistema/js/telas/ativar.js`, `sistema/index.html`
- Create: `sistema/js/escritorio/ui.js`, `sistema/js/escritorio/entrar.js`, `sistema/js/escritorio/relatorios.js`, `sistema/js/escritorio/app.js` (versão desta task), `sistema/css/escritorio.css`
- Replace: `sistema/js/app.js`

**Interfaces:**
- Consumes: `rotas.js`, `regras.js` (Task 1); `api`, `avisar`, `eventos` de `servicos.js`; `useCarga`, `useRota`, `irPara` de `componentes.js`.
- Produces:
  - `componentes.js`: `useRota(ler = lerRota)` (aceita o leitor de rotas) e `textoErro(erro)`.
  - `escritorio/ui.js`: `Pagina({ titulo, voltar?, acoes?, children })`, `SeloStatus({ status })`, `Formulario({ campos, inicial?, aoSalvar, aoCancelar?, textoBotao? })` com `campos: [{ nome, rotulo, tipo?: "texto"|"area"|"senha"|"email"|"select", max?, obrigatorio?, opcoes?, sugestoes? }]` (cada entrada tem `id="campo-<nome>"`), `Paginacao({ pagina, total, porPagina, hashDaPagina })`.
  - `TelaEntrar({ aoEntrar, aviso? })`, `TelaRelatorios({ filtros })`, `AppEscritorio({ sessao, aoSair })`.
  - Evento `"contagem"` em `servicos.eventos`: o menu reconta os não vistos.

- [ ] **Step 1: Pequenos ajustes nos arquivos do tablet**

Em `sistema/js/componentes.js`, troque o `useRota` para aceitar o leitor de rotas:

```js
/** Rota atual; muda quando o hash muda. ler: o leitor de rotas (tablet ou escritório). */
export function useRota(ler = lerRota) {
  const [rota, setRota] = useState(() => ler(location.hash));
  useEffect(() => {
    const mudar = () => setRota(ler(location.hash));
```

(o resto da função não muda) e, logo depois de `export const irPara = ...;`, acrescente:

```js

/** Mensagem de erro da API para mostrar no formulário (com o motivo de cada campo, se houver). */
export const textoErro = (e) => (e.campos ? Object.entries(e.campos).map(([c, m]) => `${c}: ${m}`).join("; ") : e.message);
```

Em `sistema/js/telas/novo.js`, importe `textoErro` de `../componentes.js` (acrescente ao import existente) e apague a cópia local:

```js
/** Erros de campo da API ("campos") viram texto embaixo do formulário. */
const textoErro = (e) => (e.campos ? Object.entries(e.campos).map(([c, m]) => `${c}: ${m}`).join("; ") : e.message);
```

Em `sistema/js/servicos.js`, troque o comentário de `eventos` por:

```js
/** Eventos do app: "sessao-perdida", "aviso", "contagem" (escritório: reconta os não vistos). */
```

Em `sistema/js/telas/ativar.js`, logo depois do `</form>`, acrescente:

```js
    <p class="dica"><a href="#/entrar">É do escritório? Entrar com e-mail e senha</a></p>
```

Em `sistema/index.html`, logo depois da linha do `sistema.css`, acrescente:

```html
<link rel="stylesheet" href="./css/escritorio.css">
```

- [ ] **Step 2: Peças de tela, login e lista**

Arquivo `sistema/js/escritorio/ui.js`:

```js
/**
 * escritorio/ui.js | Peças de tela do escritório: página com título e
 * ações, formulário genérico (cadastros), paginação e selo de status.
 */
import { html, useState, useEffect } from "../preact.js";
import { ROTULO_STATUS } from "../formato.js";

export function Pagina({ titulo, voltar, acoes, children }) {
  return html`<section class="e-pagina">
    <header class="e-topo">
      ${voltar && html`<a class="e-voltar nao-imprimir" href=${voltar}>‹ Voltar</a>`}
      <h1 class="e-titulo">${titulo}</h1>
      <div class="e-acoes nao-imprimir">${acoes}</div>
    </header>
    ${children}
  </section>`;
}

export const SeloStatus = ({ status }) => html`<span class=${`e-status e-status-${status}`}>${ROTULO_STATUS[status]}</span>`;

/**
 * Formulário dos cadastros. campos: [{ nome, rotulo, tipo?: "texto"|"area"|"senha"|"email"|"select",
 * max?, obrigatorio?, opcoes?: [[valor, rotulo]], sugestoes?: [texto] }].
 * aoSalvar(valores) devolve uma promessa; se falhar, a mensagem (com os
 * campos recusados pela API) aparece no formulário.
 */
export function Formulario({ campos, inicial = {}, aoSalvar, aoCancelar, textoBotao = "Salvar" }) {
  const vazio = Object.fromEntries(campos.map((c) => [c.nome, inicial[c.nome] ?? ""]));
  const [valores, setValores] = useState(vazio);
  const [erro, setErro] = useState(null);
  const [enviando, setEnviando] = useState(false);
  useEffect(() => setValores(vazio), [JSON.stringify(inicial)]);

  async function enviar(e) {
    e.preventDefault();
    setEnviando(true);
    setErro(null);
    try {
      await aoSalvar(valores);
    } catch (er) {
      // O motivo de cada campo recusado aparece com o rótulo do formulário.
      const rotulo = (nome) => (campos.find((c) => c.nome === nome)?.rotulo ?? nome).replace(/ \(.*\)$/, "");
      setErro(er.campos ? Object.entries(er.campos).map(([c, m]) => `${rotulo(c)}: ${m}`).join("; ") : er.message);
    } finally {
      setEnviando(false);
    }
  }

  const mudar = (nome) => (e) => setValores({ ...valores, [nome]: e.currentTarget.value });
  return html`<form class="e-form" onSubmit=${enviar}>
    ${campos.map((c) => {
      const comum = { id: `campo-${c.nome}`, class: "entrada", value: valores[c.nome], required: c.obrigatorio, maxlength: c.max, onInput: mudar(c.nome) };
      let entrada;
      if (c.tipo === "area") entrada = html`<textarea rows="3" ...${comum}></textarea>`;
      else if (c.tipo === "select")
        entrada = html`<select ...${comum} onChange=${mudar(c.nome)}>
          ${c.opcoes.map(([v, r]) => html`<option value=${v}>${r}</option>`)}
        </select>`;
      else {
        const tipo = { senha: "password", email: "email" }[c.tipo] ?? "text";
        entrada = html`<input type=${tipo} list=${c.sugestoes ? `lista-${c.nome}` : undefined} autocomplete=${c.tipo === "senha" ? "new-password" : "off"} ...${comum} />
          ${c.sugestoes && html`<datalist id=${`lista-${c.nome}`}>${c.sugestoes.map((s) => html`<option value=${s} />`)}</datalist>`}`;
      }
      return html`<label class="campo" key=${c.nome}><span class="campo-rotulo">${c.rotulo}${c.obrigatorio ? " *" : ""}</span>${entrada}</label>`;
    })}
    ${erro && html`<p class="erro" role="alert">${erro}</p>`}
    <div class="acoes">
      ${aoCancelar && html`<button type="button" class="botao" onClick=${aoCancelar}>Cancelar</button>`}
      <button class="botao botao-principal" disabled=${enviando}>${enviando ? "Salvando…" : textoBotao}</button>
    </div>
  </form>`;
}

/** "Página 2 de 5" com Anterior/Próxima. hashDaPagina(n) devolve o endereço. */
export function Paginacao({ pagina, total, porPagina, hashDaPagina }) {
  const paginas = Math.max(1, Math.ceil(total / porPagina));
  if (paginas === 1) return null;
  return html`<nav class="e-paginacao" aria-label="Páginas">
    ${pagina > 1 ? html`<a class="botao botao-pequeno" href=${hashDaPagina(pagina - 1)}>‹ Anterior</a>` : html`<span></span>`}
    <span>Página ${pagina} de ${paginas} · ${total} no total</span>
    ${pagina < paginas ? html`<a class="botao botao-pequeno" href=${hashDaPagina(pagina + 1)}>Próxima ›</a>` : html`<span></span>`}
  </nav>`;
}
```

Arquivo `sistema/js/escritorio/entrar.js`:

```js
/**
 * escritorio/entrar.js | Login do escritório (e-mail e senha). O limite de
 * tentativas é do servidor; aqui só aparece a mensagem.
 */
import { html, useState } from "../preact.js";
import { api } from "../servicos.js";

export function TelaEntrar({ aoEntrar, aviso = null }) {
  const [email, setEmail] = useState("");
  const [senha, setSenha] = useState("");
  const [erro, setErro] = useState(null);
  const [enviando, setEnviando] = useState(false);

  async function entrar(e) {
    e.preventDefault();
    setEnviando(true);
    setErro(null);
    try {
      aoEntrar(await api.post("/api/escritorio/login", { email, senha }));
    } catch (er) {
      setErro(er.message);
      setEnviando(false);
    }
  }

  return html`<main class="tela tela-estreita">
    <div class="marca"><img src="/favicon.svg" alt="" width="56" height="56" /><span>ATRA <b>SEVEN</b></span></div>
    <h1 class="titulo-tela">Escritório</h1>
    ${aviso && html`<p class="alerta" role="alert">${aviso}</p>`}
    <form class="formulario" onSubmit=${entrar}>
      <label class="campo"><span class="campo-rotulo">E-mail</span>
        <input class="entrada" type="email" autocomplete="username" required value=${email} onInput=${(e) => setEmail(e.currentTarget.value)} />
      </label>
      <label class="campo"><span class="campo-rotulo">Senha</span>
        <input class="entrada" type="password" autocomplete="current-password" required value=${senha} onInput=${(e) => setSenha(e.currentTarget.value)} />
      </label>
      ${erro && html`<p class="erro" role="alert">${erro}</p>`}
      <button class="botao botao-principal" disabled=${enviando}>${enviando ? "Entrando…" : "Entrar"}</button>
    </form>
    <p class="dica"><a href="#/">É um tablet do galpão? Ativar tablet</a></p>
  </main>`;
}
```

Arquivo `sistema/js/escritorio/relatorios.js`:

```js
/**
 * escritorio/relatorios.js | Lista de relatórios com filtros por status,
 * cliente, OS, técnico, período e texto. Os enviados ainda não vistos
 * aparecem destacados. Os filtros ficam no endereço (#/relatorios?...).
 */
import { html, useState, useEffect } from "../preact.js";
import { api } from "../servicos.js";
import { query } from "../api.js";
import { haQuanto, dataHora, nomeEquipamento, ROTULO_STATUS } from "../formato.js";
import { useCarga, Carregando, ErroCarga, irPara } from "../componentes.js";
import { hashRelatorios } from "./rotas.js";
import { naoVisto } from "./regras.js";
import { Pagina, Paginacao, SeloStatus } from "./ui.js";

const CAMPOS_FORM = ["status", "tecnico_id", "os", "de", "ate", "q"];

export function TelaRelatorios({ filtros }) {
  const chave = JSON.stringify(filtros);
  const lista = useCarga(() => api.get(`/api/relatorios${query(filtros)}`), [chave]);
  const tecnicos = useCarga(() => api.get("/api/tecnicos"), []);
  const cliente = useCarga(() => (filtros.cliente_id ? api.get(`/api/clientes/${filtros.cliente_id}`) : null), [filtros.cliente_id]);

  // O formulário edita uma cópia; "Filtrar" leva para o endereço novo (página 1).
  const [form, setForm] = useState(filtros);
  useEffect(() => setForm(filtros), [chave]);
  const mudar = (campo) => (e) => setForm({ ...form, [campo]: e.currentTarget.value });

  function filtrar(e) {
    e.preventDefault();
    const novos = Object.fromEntries(CAMPOS_FORM.map((c) => [c, (form[c] ?? "").trim()]));
    irPara(hashRelatorios({ ...novos, cliente_id: filtros.cliente_id }));
  }

  const { dados } = lista;
  return html`<${Pagina} titulo="Relatórios">
    <form class="e-filtros" onSubmit=${filtrar}>
      <label class="campo"><span class="campo-rotulo">Status</span>
        <select class="entrada" value=${form.status ?? ""} onChange=${mudar("status")}>
          <option value="">Todos</option>
          ${Object.entries(ROTULO_STATUS).map(([v, r]) => html`<option value=${v}>${r}</option>`)}
        </select>
      </label>
      <label class="campo"><span class="campo-rotulo">Técnico</span>
        <select class="entrada" value=${form.tecnico_id ?? ""} onChange=${mudar("tecnico_id")}>
          <option value="">Todos</option>
          ${tecnicos.dados?.map((t) => html`<option value=${t.id}>${t.nome}${t.ativo ? "" : " (inativo)"}</option>`)}
        </select>
      </label>
      <label class="campo"><span class="campo-rotulo">Nº da OS</span><input class="entrada" value=${form.os ?? ""} onInput=${mudar("os")} /></label>
      <label class="campo"><span class="campo-rotulo">De</span><input class="entrada" type="date" value=${form.de ?? ""} onInput=${mudar("de")} /></label>
      <label class="campo"><span class="campo-rotulo">Até</span><input class="entrada" type="date" value=${form.ate ?? ""} onInput=${mudar("ate")} /></label>
      <label class="campo e-filtro-busca"><span class="campo-rotulo">Busca</span>
        <input class="entrada" type="search" placeholder="Cliente, equipamento, TAG, defeito…" value=${form.q ?? ""} onInput=${mudar("q")} />
      </label>
      <div class="acoes">
        <button class="botao botao-principal">Filtrar</button>
        <a class="botao" href="#/relatorios">Limpar</a>
      </div>
    </form>
    ${filtros.cliente_id &&
    html`<p class="e-chip">Cliente: <b>${cliente.dados?.nome ?? `#${filtros.cliente_id}`}</b>
      <a href=${hashRelatorios({ ...filtros, cliente_id: undefined, pagina: undefined })} aria-label="Tirar o filtro de cliente">✕</a></p>`}
    ${lista.erro && html`<${ErroCarga} erro=${lista.erro} tentarDeNovo=${lista.recarregar} />`}
    ${lista.carregando && !dados && html`<${Carregando} />`}
    ${dados && dados.relatorios.length === 0 && html`<p class="vazio">Nenhum relatório encontrado.</p>`}
    ${dados &&
    dados.relatorios.length > 0 &&
    html`<table class="e-tabela">
      <thead><tr><th>OS</th><th>Cliente</th><th>Equipamento</th><th>Status</th><th>Técnico</th><th>Atualizado</th></tr></thead>
      <tbody>
        ${dados.relatorios.map(
          (r) => html`<tr key=${r.id} class=${naoVisto(r) ? "e-nao-visto" : ""}>
            <td><a href=${`#/relatorios/${r.id}`}>${naoVisto(r) && html`<span class="e-ponto" title="Ainda não visto"></span>`}${r.numero_os}</a></td>
            <td>${r.cliente_nome}</td>
            <td>${nomeEquipamento(r)}</td>
            <td><${SeloStatus} status=${r.status} /></td>
            <td>${r.enviado_por_nome ?? r.atualizado_por_nome ?? r.criado_por_nome ?? "—"}</td>
            <td title=${dataHora(r.atualizado_em)}>${haQuanto(r.atualizado_em)}</td>
          </tr>`
        )}
      </tbody>
    </table>
    <${Paginacao} pagina=${dados.pagina} total=${dados.total} porPagina=${dados.por_pagina} hashDaPagina=${(p) => hashRelatorios({ ...filtros, pagina: p })} />`}
  <//>`;
}
```

Arquivo `sistema/css/escritorio.css` (o visual inteiro do escritório, inclusive a impressão usada na Task 3):

```css
/* escritorio.css | App do escritório (PC, mouse): menu lateral, tabelas,
   filtros, foto ampliada e a folha de impressão do relatório. Usa os
   tokens de sistema.css; o escritório tem texto e alvos menores que o
   tablet. */

.e-app { display: grid; grid-template-columns: 230px 1fr; min-height: 100vh; font-size: 16px; }
.e-app .botao { min-height: 44px; padding: 0 16px; font-size: 18px; }
.e-app .botao-pequeno { min-height: 36px; padding: 0 12px; font-size: 16px; }
.e-app .entrada { min-height: 42px; padding: 6px 10px; }
.e-app .campo-rotulo { font-size: 15px; }

/* ── Menu ─────────────────────────────────────────────────── */
.e-menu {
  position: sticky; top: 0; height: 100vh; display: flex; flex-direction: column; gap: 2px;
  padding: 16px 12px; background: var(--superficie); border-right: 1px solid var(--borda);
}
.e-marca { font-size: 26px; margin: 0 6px 18px; }
.e-menu-item {
  display: flex; align-items: center; gap: 8px; padding: 10px 12px; border-radius: 8px;
  color: var(--texto); text-decoration: none; font: 600 18px var(--font-cond);
}
.e-menu-item:hover { background: var(--superficie-2); }
.e-menu-atual { background: var(--primaria-suave); color: var(--primaria-escura); }
.e-menu-rodape { margin-top: auto; display: flex; flex-direction: column; gap: 4px; padding: 12px; color: var(--texto-2); }
.e-menu-rodape .botao-link { min-height: 32px; text-align: left; }

/* ── Páginas ──────────────────────────────────────────────── */
.e-conteudo { padding: 24px 32px 64px; min-width: 0; }
.e-pagina { max-width: 1200px; }
.e-topo { display: flex; flex-wrap: wrap; align-items: center; gap: 12px 20px; margin-bottom: 16px; }
.e-titulo { flex: 1; margin: 0; font: 40px/1.05 var(--font-display); letter-spacing: 0.02em; }
.e-voltar { width: 100%; color: var(--texto-2); text-decoration: none; font: 600 16px var(--font-cond); }
.e-acoes { display: flex; flex-wrap: wrap; gap: 8px; }
.e-subtitulo { font: 600 22px/1.2 var(--font-cond); margin: 24px 0 10px; }
.e-bloco { margin-bottom: 8px; }
.e-cartao { padding: 16px 20px; margin-bottom: 16px; border: 1px solid var(--borda); border-radius: var(--raio); background: var(--superficie); }
.e-colunas { display: grid; grid-template-columns: minmax(280px, 380px) 1fr; gap: 24px; align-items: start; }
.e-colunas .e-subtitulo:first-child { margin-top: 0; }
.e-linha-status { color: var(--texto-2); margin: 0 0 8px; }
.e-texto-longo { white-space: pre-wrap; }
.e-form { display: flex; flex-direction: column; gap: 12px; }

/* ── Filtros ──────────────────────────────────────────────── */
.e-filtros {
  display: grid; grid-template-columns: repeat(auto-fill, minmax(160px, 1fr)); gap: 10px 14px; align-items: end;
  padding: 14px 16px; margin-bottom: 16px; border-radius: var(--raio); background: var(--superficie);
}
.e-filtro-busca { grid-column: span 2; }
.e-filtros .acoes { flex-wrap: nowrap; }
.e-chip { display: inline-flex; gap: 10px; padding: 6px 12px; border-radius: 16px; background: var(--primaria-suave); }
.e-chip a { text-decoration: none; font-weight: 700; }

/* ── Tabelas ──────────────────────────────────────────────── */
.e-tabela { width: 100%; border-collapse: collapse; margin-bottom: 12px; }
.e-tabela caption { text-align: left; font: 600 18px var(--font-cond); padding: 12px 0 6px; }
.e-tabela th, .e-tabela td { padding: 8px 10px; border-bottom: 1px solid var(--borda); text-align: left; vertical-align: top; }
.e-tabela th { font: 600 15px var(--font-cond); color: var(--texto-2); text-transform: uppercase; letter-spacing: 0.04em; }
.e-tabela tbody tr:hover { background: var(--superficie); }
.e-tabela tfoot td { font-weight: 700; border-bottom: 0; }
.e-nao-visto td { font-weight: 700; background: #f2faf6; }
.e-ponto { display: inline-block; width: 9px; height: 9px; margin-right: 6px; border-radius: 50%; background: var(--primaria); }
.e-inativo td { color: var(--texto-2); }
.e-acoes-linha { white-space: nowrap; text-align: right; }
.e-acoes-linha .botao + .botao { margin-left: 6px; }
.e-ordem { white-space: nowrap; }
/* Mesmas larguras em todas as seções (uma tabela por seção). */
.e-checklist { table-layout: fixed; }
.e-checklist th:nth-child(1) { width: 38%; }
.e-checklist th:nth-child(2) { width: 22%; }
.e-checklist th:nth-child(4) { width: 14%; }
.e-paginacao { display: flex; justify-content: space-between; align-items: center; gap: 12px; color: var(--texto-2); }

/* ── Status e estados ─────────────────────────────────────── */
.e-status { display: inline-block; padding: 2px 10px; border-radius: 12px; font: 600 15px var(--font-cond); background: var(--superficie-2); }
.e-status-enviado { background: #fff7d6; color: #6b5600; }
.e-status-recebido { background: #e3eefc; color: #1b4f8a; }
.e-status-orcado { background: var(--primaria-suave); color: var(--primaria-escura); }
.e-resumo { display: flex; flex-wrap: wrap; gap: 8px; }
.e-estado { display: inline-block; padding: 1px 8px; border-radius: 10px; font: 600 15px var(--font-cond); border: 1px solid; }
.e-estado-ok { color: var(--ok); border-color: var(--ok); }
.e-estado-atencao { color: #6b5600; border-color: #b38f00; background: #fff7d6; }
.e-estado-substituir { color: var(--substituir); border-color: var(--substituir); }
.e-estado-na { color: var(--na); border-color: var(--na); }

/* ── Fotos e eventos ──────────────────────────────────────── */
.e-fotos { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(auto-fill, minmax(200px, 1fr)); gap: 14px; }
.e-foto { display: flex; flex-direction: column; gap: 6px; width: 100%; padding: 0; border: 0; background: none; text-align: left; cursor: zoom-in; color: var(--texto-2); font-size: 14px; }
.e-foto img { width: 100%; aspect-ratio: 4 / 3; object-fit: cover; border-radius: 8px; background: var(--superficie-2); }
.e-eventos { list-style: none; padding: 0; margin: 0; }
.e-eventos li { padding: 6px 0; border-bottom: 1px solid var(--borda); }
.e-eventos span { color: var(--texto-2); margin-right: 8px; }
.e-ampliada {
  position: fixed; inset: 0; z-index: 30; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 12px;
  padding: 24px; background: rgba(0, 0, 0, 0.88); color: #fff;
}
.e-ampliada img { max-width: 100%; max-height: calc(100vh - 140px); object-fit: contain; }
.e-ampliada .botao { background: #fff; }
.e-codigo { text-align: center; }
.e-codigo-numero { margin: 8px 0; font: 72px/1 var(--font-display); letter-spacing: 0.3em; color: var(--primaria-escura); }

.so-impressao { display: none; }

@media (max-width: 800px) {
  .e-app { grid-template-columns: 1fr; }
  .e-menu { position: static; height: auto; flex-direction: row; flex-wrap: wrap; }
  .e-marca, .e-menu-rodape { display: none; }
  .e-conteudo { padding: 16px; }
  .e-colunas { grid-template-columns: 1fr; }
  .e-filtro-busca { grid-column: auto; }
}

/* ── Impressão / PDF (Imprimir no relatório) ──────────────── */
@media print {
  @page { margin: 14mm 12mm; }
  body { font-size: 11pt; }
  .e-app { display: block; font-size: 11pt; }
  .nao-imprimir, .avisos, .e-ampliada { display: none !important; }
  .so-impressao { display: flex; }
  /* A marca vem antes do título no papel. */
  .e-pagina { display: flex; flex-direction: column; }
  .e-cabecalho-impressao { order: -1; }
  .e-cabecalho-impressao { align-items: center; gap: 12px; padding-bottom: 8px; margin-bottom: 12px; border-bottom: 2px solid var(--primaria); }
  .e-conteudo { padding: 0; }
  .e-titulo { font-size: 26pt; }
  .e-subtitulo { font-size: 14pt; margin: 14px 0 6px; break-after: avoid; }
  .e-tabela th, .e-tabela td { padding: 4px 6px; }
  .e-tabela tr, .e-foto, .dados { break-inside: avoid; }
  .e-fotos { grid-template-columns: repeat(3, 1fr); gap: 8px; }
  .e-foto { font-size: 9pt; color: #000; }
  a { color: inherit; text-decoration: none; }
  .e-nao-visto td { background: none; }
  .e-status, .e-estado, .e-status-enviado, .e-estado-atencao { print-color-adjust: exact; -webkit-print-color-adjust: exact; }
}
```

- [ ] **Step 3: App do escritório (versão desta task) e raiz do sistema**

Arquivo `sistema/js/escritorio/app.js` (a Task 3 e a Task 4 substituem; até lá, os outros itens do menu caem na lista):

```js
/**
 * escritorio/app.js | O app do escritório (PC): menu lateral com a contagem
 * de relatórios enviados ainda não vistos, e a tela de cada rota.
 */
import { html, useState, useEffect } from "../preact.js";
import { api, eventos } from "../servicos.js";
import { useRota } from "../componentes.js";
import { lerRotaEscritorio } from "./rotas.js";
import { TelaRelatorios } from "./relatorios.js";

const MENU = [
  ["relatorios", "Relatórios"],
  ["clientes", "Clientes"],
  ["tecnicos", "Técnicos"],
  ["tipos", "Tipos e checklists"],
  ["tablets", "Tablets"],
  ["usuarios", "Usuários"],
];

/** Item do menu aceso para cada rota. */
const SECAO = { relatorio: "relatorios", cliente: "clientes", equipamento: "clientes", tipo: "tipos" };

function tela(rota) {
  switch (rota.nome) {
    default:
      return html`<${TelaRelatorios} filtros=${rota.filtros ?? {}} />`;
  }
}

export function AppEscritorio({ sessao, aoSair }) {
  const rota = useRota(lerRotaEscritorio);
  const [naoVistos, setNaoVistos] = useState(0);

  // Conta a cada troca de tela, a cada minuto e quando um relatório é aberto (evento "contagem").
  useEffect(() => {
    const contar = () =>
      api.get("/api/relatorios/contagem").then(
        (d) => setNaoVistos(d.nao_vistos),
        () => {}
      );
    contar();
    const intervalo = setInterval(contar, 60 * 1000);
    eventos.addEventListener("contagem", contar);
    return () => {
      clearInterval(intervalo);
      eventos.removeEventListener("contagem", contar);
    };
  }, [location.hash]);

  async function sair() {
    try {
      await api.post("/api/escritorio/logout");
    } catch {
      // Mesmo sem resposta, a tela volta para o login; o cookie expira sozinho.
    }
    aoSair();
  }

  const secao = SECAO[rota.nome] ?? rota.nome;
  return html`<div class="e-app">
    <nav class="e-menu nao-imprimir" aria-label="Menu do escritório">
      <div class="marca e-marca"><img src="/favicon.svg" alt="" width="36" height="36" /><span>ATRA <b>SEVEN</b></span></div>
      ${MENU.map(
        ([chave, rotulo]) => html`<a key=${chave} class=${`e-menu-item ${secao === chave ? "e-menu-atual" : ""}`} aria-current=${secao === chave ? "page" : undefined} href=${`#/${chave}`}>
          ${rotulo}${chave === "relatorios" && naoVistos > 0 && html` <span class="selo" title="Enviados ainda não vistos">${naoVistos}</span>`}
        </a>`
      )}
      <div class="e-menu-rodape">
        <span>${sessao.nome}</span>
        <button type="button" class="botao-link" onClick=${sair}>Sair</button>
      </div>
    </nav>
    <main class="e-conteudo">${tela(rota)}</main>
  </div>`;
}
```

Substitua `sistema/js/app.js` por:

```js
/**
 * app.js | Raiz do sistema (/sistema): confere a sessão e abre o app do
 * tablet ou o do escritório. Sem sessão: "Ativar tablet", ou o login do
 * escritório em #/entrar. No tablet, pede o técnico, escolhe a tela pela
 * rota e liga as filas às telas de entrada (sessão perdida → Ativar;
 * técnico inválido → Quem é você?).
 */
import { html, render, useState, useEffect, useRef } from "./preact.js";
import { api, eventos, fila, filaFotos, tecnico, avisar } from "./servicos.js";
import { useRota, irPara, Carregando, ErroCarga, Avisos } from "./componentes.js";
import { TelaAtivar } from "./telas/ativar.js";
import { TelaQuem } from "./telas/quem.js";
import { TelaInicio } from "./telas/inicio.js";
import { TelaNovo } from "./telas/novo.js";
import { TelaRelatorio } from "./telas/relatorio.js";
import { TelaHistorico } from "./telas/historico.js";
import { TelaEntrar } from "./escritorio/entrar.js";
import { AppEscritorio } from "./escritorio/app.js";

const AVISO_PERDA = {
  tablet: "Este tablet não está mais autorizado. Peça um novo código ao escritório. O que não foi salvo continua guardado e sobe depois da ativação.",
  escritorio: "Sua sessão expirou. Entre novamente.",
};

function App() {
  const rota = useRota();
  // undefined: carregando · null: sem sessão · { papel, nome }
  const [sessao, setSessao] = useState(undefined);
  const [erroSessao, setErroSessao] = useState(null);
  // Papel da sessão que caiu ("tablet" | "escritorio"), para o aviso certo.
  const [perdeuSessao, setPerdeuSessao] = useState(null);
  // O aviso só faz sentido se já havia sessão (o 401 da primeira consulta
  // de um aparelho novo também dispara o evento).
  const papelAtual = useRef(null);
  const [tec, setTec] = useState(() => tecnico.obter());

  async function carregarSessao() {
    setErroSessao(null);
    try {
      const s = await api.get("/api/sessao");
      papelAtual.current = s.papel;
      setSessao(s);
    } catch (erro) {
      if (erro.codigo === "sem_sessao") setSessao(null);
      else setErroSessao(erro);
    }
  }

  useEffect(() => {
    carregarSessao();
    const perdeu = () => {
      // Várias requisições podem receber o 401 juntas: só a primeira conta
      // (as outras apagariam o aviso).
      if (papelAtual.current) {
        setPerdeuSessao(papelAtual.current);
        if (papelAtual.current === "escritorio") irPara("#/entrar");
        papelAtual.current = null;
      }
      setSessao(null);
    };
    eventos.addEventListener("sessao-perdida", perdeu);
    const sairTecnico = tecnico.assinar(setTec);
    // Técnico desativado no meio do trabalho (em qualquer das duas filas):
    // volta para "Quem é você?"; quem for escolhido assume o que ficou.
    const tecnicoRecusado = (e) => {
      if (e.tipo === "pausa" && e.motivo === "tecnico_invalido" && tecnico.obter()) {
        avisar("Este técnico não está mais ativo. Escolha quem você é para continuar salvando.", "erro");
        tecnico.limpar();
      }
    };
    const sairFila = fila.assinar(tecnicoRecusado);
    const sairFotos = filaFotos.assinar(tecnicoRecusado);
    return () => {
      eventos.removeEventListener("sessao-perdida", perdeu);
      sairTecnico();
      sairFila();
      sairFotos();
    };
  }, []);

  if (erroSessao) return html`<${ErroCarga} erro=${erroSessao} tentarDeNovo=${carregarSessao} />`;
  if (sessao === undefined) return html`<${Carregando} />`;

  /** Entrou (tablet ativado ou login do escritório). */
  const entrou = (s) => {
    setPerdeuSessao(null);
    papelAtual.current = s.papel;
    setSessao(s);
  };

  if (sessao === null && location.hash.startsWith("#/entrar")) {
    return html`<${TelaEntrar}
      aviso=${perdeuSessao === "escritorio" ? AVISO_PERDA.escritorio : null}
      aoEntrar=${(s) => {
        entrou(s);
        irPara("#/relatorios");
      }}
    />`;
  }

  if (sessao === null) {
    return html`<${TelaAtivar}
      aviso=${perdeuSessao === "tablet" ? AVISO_PERDA.tablet : null}
      aoAtivar=${(s) => {
        entrou(s);
        fila.retomar();
        filaFotos.acordar();
        irPara("#/quem");
      }}
    />`;
  }

  if (sessao.papel === "escritorio") {
    return html`<${AppEscritorio}
      sessao=${sessao}
      aoSair=${() => {
        papelAtual.current = null;
        setSessao(null);
        irPara("#/entrar");
      }}
    />`;
  }

  if (!tec || rota.nome === "quem") {
    return html`<${TelaQuem}
      nomeTablet=${sessao.nome}
      aoEscolher=${(t) => {
        tecnico.definir(t);
        fila.retomar({ tecnicoId: t.id });
        filaFotos.retomar({ tecnicoId: t.id });
        if (rota.nome === "quem") irPara("#/");
      }}
    />`;
  }

  switch (rota.nome) {
    case "novo":
      return html`<${TelaNovo} tecnico=${tec} />`;
    case "relatorio":
      return html`<${TelaRelatorio} key=${rota.id} id=${rota.id} aba=${rota.aba} tecnico=${tec} />`;
    case "historico":
      return html`<${TelaHistorico} key=${rota.id} id=${rota.id} />`;
    default:
      return html`<${TelaInicio} tecnico=${tec} />`;
  }
}

const raiz = document.getElementById("app");
raiz.textContent = ""; // tira o "Carregando…" do HTML: o Preact não apaga o que não criou
render(html`<${App} /><${Avisos} />`, raiz);

if ("serviceWorker" in navigator) {
  navigator.serviceWorker.register("./sw.js").catch(() => {
    // Sem service worker o app funciona; só não fica "instalável".
  });
}
```

- [ ] **Step 4: Verificação no navegador**

Run: `npm test` → tudo passa (os testes do tablet continuam iguais).

Com `npm run sistema:semear-local` e `npm run sistema:dev`, num navegador de PC (1366×800):

1. `http://localhost:8788/sistema/` sem sessão → "Ativar tablet" com o link "É do escritório? Entrar com e-mail e senha" → `#/entrar`.
2. Entrar com `teste@atraseven.local` / `senha-local-123` → `#/relatorios`, menu lateral com "Relatórios", "Clientes", "Técnicos", "Tipos e checklists", "Tablets", "Usuários", o nome do usuário e "Sair".
3. Com relatórios na base (crie alguns pelo tablet, como na Task 8 do Plano 2): a tabela mostra OS, cliente, equipamento, status, técnico e "há X min"; os enviados não vistos ficam em negrito com um ponto verde, e o menu mostra o selo com a quantidade.
4. Filtro "Status: Enviado" → "Filtrar" → endereço `#/relatorios?status=enviado` e só os enviados; recarregar a página mantém o filtro; "Limpar" volta a todos. Busca por "SN-123" acha pelos dados do equipamento.
5. "Sair" → `#/entrar`. Apagar as sessões (`npx wrangler d1 execute atraseven-sistema --local --command "DELETE FROM sessoes"`) com o escritório logado e trocar de tela → `#/entrar` com o aviso "Sua sessão expirou. Entre novamente."

- [ ] **Step 5: Commit**

```bash
git add sistema/js/componentes.js sistema/js/telas/novo.js sistema/js/servicos.js sistema/js/telas/ativar.js sistema/index.html sistema/js/app.js sistema/js/escritorio/ sistema/css/escritorio.css
git commit -m "Adiciona a entrada do escritório: login, menu e lista de relatórios"
```

---

### Task 3: Ver relatório (status, reabrir, fotos ampliadas, impressão)

**Files:**
- Create: `sistema/js/escritorio/relatorio.js`
- Replace: `sistema/js/escritorio/app.js` (versão desta task)

**Interfaces:**
- Consumes: `regras.js`, `ui.js`, `agruparPorSecao` (Plano 2), `formato.js`.
- Produces: `TelaRelatorioEscritorio({ id })`. Abrir o relatório dispara `"contagem"` (a API marca o enviado como visto). "Imprimir / Salvar PDF" carrega todas as fotos (`loading="lazy"`) antes de chamar `print()`.

- [ ] **Step 1: Tela do relatório**

Arquivo `sistema/js/escritorio/relatorio.js`:

```js
/**
 * escritorio/relatorio.js | O relatório para o escritório: leitura completa,
 * fotos ampliáveis, eventos, status (Recebido, Orçado), Reabrir e
 * Imprimir / Salvar PDF (window.print com a folha de impressão de
 * escritorio.css). Abrir um relatório enviado o marca como visto (API).
 */
import { html, useState, useEffect } from "../preact.js";
import { api, avisar, eventos } from "../servicos.js";
import { dataHora, dataCurta, nomeEquipamento, numeroBr, ROTULO_ESTADO, ROTULO_ETAPA, ROTULO_SITUACAO } from "../formato.js";
import { agruparPorSecao } from "../relatorio-local.js";
import { useCarga, Carregando, ErroCarga } from "../componentes.js";
import { acaoDeStatus, totalHoras, resumoEstados, textoEvento } from "./regras.js";
import { Pagina, SeloStatus } from "./ui.js";

export function TelaRelatorioEscritorio({ id }) {
  const { dados: r, erro, carregando, recarregar } = useCarga(async () => {
    const relatorio = await api.get(`/api/relatorios/${id}`);
    // Abrir um enviado o marca como visto: o menu reconta os não vistos.
    eventos.dispatchEvent(new Event("contagem"));
    return relatorio;
  }, [id]);
  const [ocupado, setOcupado] = useState(false);
  const [ampliada, setAmpliada] = useState(null); // índice da foto aberta

  async function acao(fazer, aviso) {
    setOcupado(true);
    try {
      await fazer();
      avisar(aviso, "ok");
    } catch (e) {
      avisar(e.message, "erro");
    } finally {
      setOcupado(false);
      recarregar();
    }
  }

  if (erro && !r) return html`<${Pagina} titulo="Relatório" voltar="#/relatorios"><${ErroCarga} erro=${erro} tentarDeNovo=${recarregar} /><//>`;
  if (!r) return html`<${Pagina} titulo="Relatório" voltar="#/relatorios">${carregando && html`<${Carregando} />`}<//>`;

  const status = acaoDeStatus(r.status);
  const resumo = resumoEstados(r.itens);
  const acoes = html`
    ${status && html`<button class="botao botao-principal" disabled=${ocupado} onClick=${() => acao(() => api.post(`/api/relatorios/${id}/status`, { status: status.novo }), "Status atualizado.")}>${status.rotulo}</button>`}
    ${r.status !== "em_andamento" &&
    html`<button class="botao" disabled=${ocupado} onClick=${() => confirm("Reabrir o relatório? Ele volta para os tablets como em andamento.") && acao(() => api.post(`/api/relatorios/${id}/reabrir`), "Relatório reaberto.")}>Reabrir</button>`}
    <button class="botao" onClick=${imprimir}>Imprimir / Salvar PDF</button>`;

  return html`<${Pagina} titulo=${`OS ${r.numero_os}`} voltar="#/relatorios" acoes=${acoes}>
    <div class="so-impressao e-cabecalho-impressao">
      <img src="/favicon.svg" alt="" width="40" height="40" />
      <div><b>ATRA SEVEN</b> · Relatório de manutenção<br />Impresso em ${dataHora(new Date().toISOString())}</div>
    </div>
    <p class="e-linha-status"><${SeloStatus} status=${r.status} />
      ${r.enviado_em && html` Enviado por ${r.enviado_por_nome ?? "—"} em ${dataHora(r.enviado_em)}`}</p>

    <section class="e-bloco">
      <h2 class="e-subtitulo">Identificação</h2>
      <dl class="dados">
        <dt>OS</dt><dd>${r.numero_os}</dd>
        <dt>Cliente</dt><dd><a href=${`#/clientes/${r.cliente_id}`}>${r.cliente_nome}</a></dd>
        <dt>Equipamento</dt><dd><a href=${`#/equipamentos/${r.equipamento_id}`}>${nomeEquipamento(r)}</a></dd>
        <dt>Tipo</dt><dd>${r.tipo_nome}</dd>
        <dt>Defeito relatado</dt><dd>${r.defeito_relatado ?? "—"}</dd>
        <dt>Observações</dt><dd class="e-texto-longo">${r.observacoes ?? "—"}</dd>
        <dt>Aberto</dt><dd>${dataHora(r.criado_em)} por ${r.criado_por_nome ?? "—"}</dd>
      </dl>
    </section>

    <section class="e-bloco">
      <h2 class="e-subtitulo">Checklist</h2>
      <p class="e-resumo">
        ${Object.entries(resumo).map(([v, n]) => html`<span class=${`e-estado e-estado-${v}`}>${ROTULO_ESTADO[v]}: ${n}</span>`)}
      </p>
      ${agruparPorSecao(r.itens).map(
        (g) => html`<table class="e-tabela e-checklist" key=${g.secao}>
          <caption>${g.secao}</caption>
          <thead><tr><th>Item</th><th>Resposta</th><th>Observação</th><th class="nao-imprimir">Por</th></tr></thead>
          <tbody>${g.itens.map((i) => html`<tr key=${i.id}><td>${i.rotulo}</td><td>${resposta(i)}</td><td>${i.observacao ?? ""}</td><td class="nao-imprimir">${i.atualizado_por_nome ?? ""}</td></tr>`)}</tbody>
        </table>`
      )}
    </section>

    <section class="e-bloco">
      <h2 class="e-subtitulo">Peças</h2>
      ${r.pecas.length === 0
        ? html`<p class="vazio">Nenhuma peça.</p>`
        : html`<table class="e-tabela"><thead><tr><th>Descrição</th><th>Qtd.</th><th>Situação</th></tr></thead>
            <tbody>${r.pecas.map((p) => html`<tr key=${p.id}><td>${p.descricao}</td><td>${numeroBr(p.quantidade)}</td><td>${ROTULO_SITUACAO[p.situacao]}</td></tr>`)}</tbody></table>`}
      <h2 class="e-subtitulo">Horas</h2>
      ${r.horas.length === 0
        ? html`<p class="vazio">Nenhuma hora lançada.</p>`
        : html`<table class="e-tabela"><thead><tr><th>Técnico</th><th>Data</th><th>Horas</th><th>Atividade</th></tr></thead>
            <tbody>${r.horas.map((h) => html`<tr key=${h.id}><td>${h.tecnico_nome}</td><td>${dataCurta(`${h.data}T12:00:00.000Z`)}</td><td>${numeroBr(h.horas)}</td><td>${h.atividade ?? ""}</td></tr>`)}</tbody>
            <tfoot><tr><td colspan="2">Total</td><td>${numeroBr(totalHoras(r.horas))} h</td><td></td></tr></tfoot></table>`}
    </section>

    <section class="e-bloco">
      <h2 class="e-subtitulo">Fotos (${r.fotos.length})</h2>
      ${r.fotos.length === 0 && html`<p class="vazio">Nenhuma foto.</p>`}
      <ul class="e-fotos">
        ${r.fotos.map(
          (f, i) => html`<li key=${f.id}><button type="button" class="e-foto" onClick=${() => setAmpliada(i)}>
            <img src=${f.url} alt=${f.legenda || ROTULO_ETAPA[f.etapa]} loading="lazy" />
            <span>${ROTULO_ETAPA[f.etapa]}${f.legenda ? ` · ${f.legenda}` : ""}</span>
          </button></li>`
        )}
      </ul>
    </section>

    <section class="e-bloco nao-imprimir">
      <h2 class="e-subtitulo">Histórico do relatório</h2>
      <ul class="e-eventos">${r.eventos.map((e) => html`<li key=${e.id}><span>${dataHora(e.criado_em)}</span> ${textoEvento(e)}</li>`)}</ul>
    </section>

    ${ampliada !== null && html`<${Ampliada} fotos=${r.fotos} indice=${ampliada} mudar=${setAmpliada} />`}
  <//>`;
}

/**
 * As fotos carregam só quando aparecem na tela (loading="lazy"); antes de
 * imprimir, carrega todas, senão saem em branco no papel/PDF.
 */
async function imprimir() {
  const imagens = [...document.querySelectorAll(".e-fotos img")];
  for (const img of imagens) img.loading = "eager";
  await Promise.all(imagens.map((img) => img.decode().catch(() => {})));
  print();
}

function resposta(i) {
  if (i.formato === "estado") return i.valor_estado ? html`<span class=${`e-estado e-estado-${i.valor_estado}`}>${ROTULO_ESTADO[i.valor_estado]}</span>` : "—";
  if (i.formato === "medida") {
    const valor = i.valor_numero === null ? "—" : `${numeroBr(i.valor_numero)} ${i.unidade ?? ""}`;
    return i.referencia ? `${valor} (ref. ${i.referencia})` : valor;
  }
  return html`<span class="e-texto-longo">${i.valor_texto ?? "—"}</span>`;
}

/** Foto em tela cheia, com anterior/próxima (setas do teclado) e Esc para fechar. */
function Ampliada({ fotos, indice, mudar }) {
  const f = fotos[indice];
  useEffect(() => {
    const tecla = (e) => {
      if (e.key === "Escape") mudar(null);
      if (e.key === "ArrowLeft" && indice > 0) mudar(indice - 1);
      if (e.key === "ArrowRight" && indice < fotos.length - 1) mudar(indice + 1);
    };
    addEventListener("keydown", tecla);
    return () => removeEventListener("keydown", tecla);
  }, [indice]);
  return html`<div class="e-ampliada" role="dialog" aria-modal="true" aria-label="Foto ampliada" onClick=${(e) => e.target === e.currentTarget && mudar(null)}>
    <img src=${f.url} alt=${f.legenda || ROTULO_ETAPA[f.etapa]} />
    <p>${indice + 1} de ${fotos.length} · ${ROTULO_ETAPA[f.etapa]}${f.legenda ? ` · ${f.legenda}` : ""}</p>
    <div class="acoes">
      <button class="botao" disabled=${indice === 0} onClick=${() => mudar(indice - 1)}>‹ Anterior</button>
      <button class="botao" onClick=${() => mudar(null)}>Fechar</button>
      <button class="botao" disabled=${indice === fotos.length - 1} onClick=${() => mudar(indice + 1)}>Próxima ›</button>
    </div>
  </div>`;
}
```

- [ ] **Step 2: Substituir `sistema/js/escritorio/app.js`**

```js
/**
 * escritorio/app.js | O app do escritório (PC): menu lateral com a contagem
 * de relatórios enviados ainda não vistos, e a tela de cada rota.
 */
import { html, useState, useEffect } from "../preact.js";
import { api, eventos } from "../servicos.js";
import { useRota } from "../componentes.js";
import { lerRotaEscritorio } from "./rotas.js";
import { TelaRelatorios } from "./relatorios.js";
import { TelaRelatorioEscritorio } from "./relatorio.js";

const MENU = [
  ["relatorios", "Relatórios"],
  ["clientes", "Clientes"],
  ["tecnicos", "Técnicos"],
  ["tipos", "Tipos e checklists"],
  ["tablets", "Tablets"],
  ["usuarios", "Usuários"],
];

/** Item do menu aceso para cada rota. */
const SECAO = { relatorio: "relatorios", cliente: "clientes", equipamento: "clientes", tipo: "tipos" };

function tela(rota) {
  switch (rota.nome) {
    case "relatorio":
      return html`<${TelaRelatorioEscritorio} key=${rota.id} id=${rota.id} />`;
    default:
      return html`<${TelaRelatorios} filtros=${rota.filtros ?? {}} />`;
  }
}

export function AppEscritorio({ sessao, aoSair }) {
  const rota = useRota(lerRotaEscritorio);
  const [naoVistos, setNaoVistos] = useState(0);

  // Conta a cada troca de tela, a cada minuto e quando um relatório é aberto (evento "contagem").
  useEffect(() => {
    const contar = () =>
      api.get("/api/relatorios/contagem").then(
        (d) => setNaoVistos(d.nao_vistos),
        () => {}
      );
    contar();
    const intervalo = setInterval(contar, 60 * 1000);
    eventos.addEventListener("contagem", contar);
    return () => {
      clearInterval(intervalo);
      eventos.removeEventListener("contagem", contar);
    };
  }, [location.hash]);

  async function sair() {
    try {
      await api.post("/api/escritorio/logout");
    } catch {
      // Mesmo sem resposta, a tela volta para o login; o cookie expira sozinho.
    }
    aoSair();
  }

  const secao = SECAO[rota.nome] ?? rota.nome;
  return html`<div class="e-app">
    <nav class="e-menu nao-imprimir" aria-label="Menu do escritório">
      <div class="marca e-marca"><img src="/favicon.svg" alt="" width="36" height="36" /><span>ATRA <b>SEVEN</b></span></div>
      ${MENU.map(
        ([chave, rotulo]) => html`<a key=${chave} class=${`e-menu-item ${secao === chave ? "e-menu-atual" : ""}`} aria-current=${secao === chave ? "page" : undefined} href=${`#/${chave}`}>
          ${rotulo}${chave === "relatorios" && naoVistos > 0 && html` <span class="selo" title="Enviados ainda não vistos">${naoVistos}</span>`}
        </a>`
      )}
      <div class="e-menu-rodape">
        <span>${sessao.nome}</span>
        <button type="button" class="botao-link" onClick=${sair}>Sair</button>
      </div>
    </nav>
    <main class="e-conteudo">${tela(rota)}</main>
  </div>`;
}
```

- [ ] **Step 3: Verificação no navegador**

Logado no escritório, com um relatório enviado e com foto, peça e hora:

1. Abrir pela lista → título "OS ...", selo "Enviado" com quem enviou e quando, seções Identificação, Checklist (resumo OK/Atenção/Substituir/N.A. e uma tabela por seção, colunas alinhadas), Peças, Horas com total, Fotos e Histórico do relatório. O selo do menu diminui na hora.
2. Clicar numa foto → tela escura com a foto, "1 de N", setas ←/→ e Esc fecham/navegam.
3. "Marcar como recebido" → selo "Recebido" e o botão vira "Marcar como orçado"; depois "Orçado" sem botão de status. "Reabrir" (confirma) → "Em andamento", sem botão de status nem de reabrir; o histórico ganha os eventos.
4. **Impressão:** com `npm run sistema:dev` rodando, gere o PDF num Edge headless com este script, salvo **fora do repositório** e rodado com `node <arquivo> <pasta-de-perfil-temporária> <id-do-relatório> <saida.pdf>`:

```js
// Edge headless: entra como escritório, abre um relatório e salva o PDF da impressão.
import { spawn } from "child_process";
import { writeFile } from "fs/promises";
const EDGE = "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe";
const [perfil, relatorioId, saida] = process.argv.slice(2);
const edge = spawn(EDGE, ["--headless=new", "--disable-gpu", "--remote-debugging-port=9334", `--user-data-dir=${perfil}`, "about:blank"], { stdio: "ignore" });
const espera = (ms) => new Promise((r) => setTimeout(r, ms));
try {
  let alvos;
  for (let i = 0; i < 30; i++) {
    try { alvos = await (await fetch("http://127.0.0.1:9334/json")).json(); break; } catch { await espera(300); }
  }
  const ws = new WebSocket(alvos.find((a) => a.type === "page").webSocketDebuggerUrl);
  await new Promise((r) => (ws.onopen = r));
  let n = 0;
  const pendentes = new Map();
  ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id && pendentes.has(d.id)) { pendentes.get(d.id)(d); pendentes.delete(d.id); } };
  const cmd = (method, params = {}) => new Promise((r) => { const id = ++n; pendentes.set(id, r); ws.send(JSON.stringify({ id, method, params })); });
  const avaliar = async (expr) => (await cmd("Runtime.evaluate", { expression: expr, awaitPromise: true, returnByValue: true })).result?.result?.value;
  await cmd("Page.enable");
  await cmd("Page.navigate", { url: "http://localhost:8788/sistema/#/entrar" });
  await espera(2500);
  console.log("login:", await avaliar(`fetch('/api/escritorio/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: 'teste@atraseven.local', senha: 'senha-local-123' }) }).then(r => r.status)`));
  await cmd("Page.navigate", { url: `http://localhost:8788/sistema/#/relatorios/${relatorioId}` });
  await cmd("Page.reload");
  await espera(3500);
  console.log("título:", await avaliar("document.querySelector('.e-titulo')?.textContent"));
  // Mesmo preparo do botão Imprimir: carrega todas as fotos antes.
  console.log("fotos carregadas:", await avaliar("(async () => { const imgs = [...document.querySelectorAll('.e-fotos img')]; imgs.forEach(i => i.loading = 'eager'); await Promise.all(imgs.map(i => i.decode().catch(() => {}))); return imgs.filter(i => i.naturalWidth > 0).length + ' de ' + imgs.length; })()"));
  const pdf = await cmd("Page.printToPDF", { printBackground: true, preferCSSPageSize: true });
  await writeFile(saida, Buffer.from(pdf.result.data, "base64"));
  console.log("PDF salvo:", saida);
  ws.close();
} finally {
  edge.kill();
}
```

Expected: `login: 200`, `fotos carregadas: N de N`, e o PDF com a faixa "ATRA SEVEN · Relatório de manutenção / Impresso em ..." no topo, **antes** do título; sem menu nem botões; tabelas legíveis; fotos visíveis em grade de 3.

- [ ] **Step 4: Commit**

```bash
git add sistema/js/escritorio/relatorio.js sistema/js/escritorio/app.js
git commit -m "Adiciona o relatório no escritório: status, reabrir, fotos e impressão"
```

---

### Task 4: Cadastros (clientes, equipamentos, técnicos, tipos e checklists, tablets, usuários)

**Files:**
- Create: `sistema/js/escritorio/clientes.js`, `sistema/js/escritorio/cadastros.js`, `sistema/js/escritorio/tipos.js`
- Replace: `sistema/js/escritorio/app.js` (versão final)

**Interfaces:**
- Consumes: `Formulario`, `Pagina`, `Paginacao`, `SeloStatus` (Task 2), `moverNaOrdem`, `secoesDe` (Task 1).
- Produces: `TelaClientes({ q, pagina })`, `TelaCliente({ id })`, `TelaEquipamento({ id })`, `TelaTecnicos`, `TelaTablets`, `TelaUsuarios`, `TelaTipos`, `TelaTipo({ id })`.

- [ ] **Step 1: Telas**

Arquivo `sistema/js/escritorio/clientes.js`:

```js
/**
 * escritorio/clientes.js | Clientes (lista, busca, cadastro, edição),
 * equipamentos de cada cliente e o histórico de cada equipamento.
 */
import { html, useState } from "../preact.js";
import { api, avisar } from "../servicos.js";
import { query } from "../api.js";
import { dataCurta, nomeEquipamento } from "../formato.js";
import { useCarga, Carregando, ErroCarga, irPara } from "../componentes.js";
import { hashRelatorios } from "./rotas.js";
import { Pagina, Formulario, Paginacao, SeloStatus } from "./ui.js";

const CAMPOS_CLIENTE = [
  { nome: "nome", rotulo: "Nome", obrigatorio: true, max: 120 },
  { nome: "cidade", rotulo: "Cidade", max: 80 },
  { nome: "cnpj", rotulo: "CNPJ", max: 20 },
  { nome: "contato", rotulo: "Contato", max: 200 },
];

const camposEquipamento = (tipos) => [
  { nome: "tipo_id", rotulo: "Tipo de redutor", tipo: "select", obrigatorio: true, opcoes: [["", "Escolha…"], ...tipos.map((t) => [String(t.id), t.nome])] },
  { nome: "fabricante", rotulo: "Fabricante", max: 80 },
  { nome: "modelo", rotulo: "Modelo", max: 80 },
  { nome: "numero_serie", rotulo: "Nº de série", max: 80 },
  { nome: "tag", rotulo: "TAG", max: 80 },
  { nome: "observacoes", rotulo: "Observações", tipo: "area", max: 2000 },
];

/** O formulário trabalha com texto; a API quer tipo_id numérico. */
const comTipoNumerico = (v) => ({ ...v, tipo_id: Number(v.tipo_id) });

export function TelaClientes({ q, pagina }) {
  const [novo, setNovo] = useState(false);
  const [busca, setBusca] = useState(q);
  const { dados, erro, carregando, recarregar } = useCarga(() => api.get(`/api/clientes${query({ q, pagina })}`), [q, pagina]);

  async function criar(valores) {
    const c = await api.post("/api/clientes", valores);
    avisar("Cliente cadastrado.", "ok");
    irPara(`#/clientes/${c.id}`);
  }

  return html`<${Pagina} titulo="Clientes" acoes=${!novo && html`<button class="botao botao-principal" onClick=${() => setNovo(true)}>+ Novo cliente</button>`}>
    ${novo && html`<div class="e-cartao"><h2 class="e-subtitulo">Novo cliente</h2><${Formulario} campos=${CAMPOS_CLIENTE} aoSalvar=${criar} aoCancelar=${() => setNovo(false)} textoBotao="Cadastrar" /></div>`}
    <form class="e-filtros" onSubmit=${(e) => (e.preventDefault(), irPara(`#/clientes${query({ q: busca.trim() })}`))}>
      <label class="campo e-filtro-busca"><span class="campo-rotulo">Busca</span>
        <input class="entrada" type="search" placeholder="Nome, cidade ou CNPJ" value=${busca} onInput=${(e) => setBusca(e.currentTarget.value)} />
      </label>
      <div class="acoes"><button class="botao botao-principal">Buscar</button></div>
    </form>
    ${erro && html`<${ErroCarga} erro=${erro} tentarDeNovo=${recarregar} />`}
    ${carregando && !dados && html`<${Carregando} />`}
    ${dados && dados.clientes.length === 0 && html`<p class="vazio">Nenhum cliente encontrado.</p>`}
    ${dados &&
    dados.clientes.length > 0 &&
    html`<table class="e-tabela">
        <thead><tr><th>Nome</th><th>Cidade</th><th>CNPJ</th><th>Contato</th></tr></thead>
        <tbody>${dados.clientes.map((c) => html`<tr key=${c.id}><td><a href=${`#/clientes/${c.id}`}>${c.nome}</a></td><td>${c.cidade ?? ""}</td><td>${c.cnpj ?? ""}</td><td>${c.contato ?? ""}</td></tr>`)}</tbody>
      </table>
      <${Paginacao} pagina=${dados.pagina} total=${dados.total} porPagina=${dados.por_pagina} hashDaPagina=${(p) => `#/clientes${query({ q, pagina: p })}`} />`}
  <//>`;
}

export function TelaCliente({ id }) {
  const [novoEquipamento, setNovoEquipamento] = useState(false);
  const { dados, erro, recarregar } = useCarga(async () => {
    const [cliente, equipamentos, tipos] = await Promise.all([
      api.get(`/api/clientes/${id}`),
      api.get(`/api/equipamentos${query({ cliente_id: id })}`),
      api.get("/api/tipos"),
    ]);
    return { cliente, equipamentos, tipos: tipos.filter((t) => t.ativo) };
  }, [id]);

  if (erro && !dados) return html`<${Pagina} titulo="Cliente" voltar="#/clientes"><${ErroCarga} erro=${erro} tentarDeNovo=${recarregar} /><//>`;
  if (!dados) return html`<${Pagina} titulo="Cliente" voltar="#/clientes"><${Carregando} /><//>`;
  const { cliente, equipamentos, tipos } = dados;

  async function salvar(valores) {
    await api.patch(`/api/clientes/${id}`, valores);
    avisar("Cliente salvo.", "ok");
    recarregar();
  }

  async function criarEquipamento(valores) {
    const e = await api.post("/api/equipamentos", { ...comTipoNumerico(valores), cliente_id: id });
    avisar("Equipamento cadastrado.", "ok");
    irPara(`#/equipamentos/${e.id}`);
  }

  return html`<${Pagina} titulo=${cliente.nome} voltar="#/clientes" acoes=${html`<a class="botao" href=${hashRelatorios({ cliente_id: id })}>Relatórios deste cliente</a>`}>
    <div class="e-colunas">
      <div class="e-cartao"><h2 class="e-subtitulo">Dados</h2><${Formulario} campos=${CAMPOS_CLIENTE} inicial=${cliente} aoSalvar=${salvar} /></div>
      <div>
        <h2 class="e-subtitulo">Equipamentos</h2>
        ${equipamentos.length === 0 && html`<p class="vazio">Nenhum equipamento.</p>`}
        ${equipamentos.length > 0 &&
        html`<table class="e-tabela"><thead><tr><th>Equipamento</th><th>Tipo</th></tr></thead>
          <tbody>${equipamentos.map((e) => html`<tr key=${e.id}><td><a href=${`#/equipamentos/${e.id}`}>${nomeEquipamento(e)}</a></td><td>${e.tipo_nome}</td></tr>`)}</tbody></table>`}
        ${novoEquipamento
          ? html`<div class="e-cartao"><h2 class="e-subtitulo">Novo equipamento</h2>
              <${Formulario} campos=${camposEquipamento(tipos)} aoSalvar=${criarEquipamento} aoCancelar=${() => setNovoEquipamento(false)} textoBotao="Cadastrar" /></div>`
          : html`<button class="botao" onClick=${() => setNovoEquipamento(true)}>+ Novo equipamento</button>`}
      </div>
    </div>
  <//>`;
}

export function TelaEquipamento({ id }) {
  const { dados, erro, recarregar } = useCarga(async () => {
    const [equipamento, historico, tipos] = await Promise.all([api.get(`/api/equipamentos/${id}`), api.get(`/api/equipamentos/${id}/historico`), api.get("/api/tipos")]);
    // O tipo atual entra mesmo se estiver inativo (só não pode ser escolhido de novo).
    return { equipamento, historico, tipos: tipos.filter((t) => t.ativo || t.id === equipamento.tipo_id) };
  }, [id]);

  if (erro && !dados) return html`<${Pagina} titulo="Equipamento" voltar="#/clientes"><${ErroCarga} erro=${erro} tentarDeNovo=${recarregar} /><//>`;
  if (!dados) return html`<${Pagina} titulo="Equipamento" voltar="#/clientes"><${Carregando} /><//>`;
  const { equipamento: e, historico, tipos } = dados;

  async function salvar(valores) {
    const mudancas = comTipoNumerico(valores);
    if (mudancas.tipo_id === e.tipo_id) delete mudancas.tipo_id;
    await api.patch(`/api/equipamentos/${id}`, mudancas);
    avisar("Equipamento salvo.", "ok");
    recarregar();
  }

  const inicial = { ...e, tipo_id: String(e.tipo_id) };
  return html`<${Pagina} titulo=${nomeEquipamento(e)} voltar=${`#/clientes/${e.cliente_id}`}>
    <p class="e-linha-status">Cliente: <a href=${`#/clientes/${e.cliente_id}`}>${e.cliente_nome}</a></p>
    <div class="e-colunas">
      <div class="e-cartao"><h2 class="e-subtitulo">Dados</h2><${Formulario} campos=${camposEquipamento(tipos)} inicial=${inicial} aoSalvar=${salvar} /></div>
      <div>
        <h2 class="e-subtitulo">Histórico de manutenções</h2>
        ${historico.length === 0 && html`<p class="vazio">Nenhum relatório deste equipamento.</p>`}
        ${historico.length > 0 &&
        html`<table class="e-tabela"><thead><tr><th>OS</th><th>Status</th><th>Aberto</th><th>Enviado</th><th>Defeito</th></tr></thead>
          <tbody>${historico.map(
            (r) => html`<tr key=${r.id}><td><a href=${`#/relatorios/${r.id}`}>${r.numero_os}</a></td><td><${SeloStatus} status=${r.status} /></td>
              <td>${dataCurta(r.criado_em)}</td><td>${r.enviado_em ? dataCurta(r.enviado_em) : "—"}</td><td>${r.defeito_relatado ?? ""}</td></tr>`
          )}</tbody></table>`}
      </div>
    </div>
  <//>`;
}
```

Arquivo `sistema/js/escritorio/cadastros.js`:

```js
/**
 * escritorio/cadastros.js | Técnicos, tablets e usuários do escritório.
 * Nada é apagado: técnicos e usuários são desativados; tablets, revogados.
 */
import { html, useState } from "../preact.js";
import { api, avisar } from "../servicos.js";
import { dataHora, haQuanto } from "../formato.js";
import { useCarga, Carregando, ErroCarga } from "../componentes.js";
import { Pagina, Formulario } from "./ui.js";

/** Executa uma ação da lista, avisa o resultado e recarrega. */
async function executar(fazer, aviso, recarregar) {
  try {
    await fazer();
    avisar(aviso, "ok");
  } catch (e) {
    avisar(e.message, "erro");
  }
  recarregar();
}

export function TelaTecnicos() {
  const { dados, erro, carregando, recarregar } = useCarga(() => api.get("/api/tecnicos"), []);
  const [editando, setEditando] = useState(null); // null | "novo" | técnico

  async function salvar({ nome }) {
    if (editando === "novo") await api.post("/api/tecnicos", { nome });
    else await api.patch(`/api/tecnicos/${editando.id}`, { nome });
    avisar("Técnico salvo.", "ok");
    setEditando(null);
    recarregar();
  }

  return html`<${Pagina} titulo="Técnicos" acoes=${editando === null && html`<button class="botao botao-principal" onClick=${() => setEditando("novo")}>+ Novo técnico</button>`}>
    <p class="dica">Os técnicos ativos aparecem em "Quem é você?" nos tablets. Desativar não apaga o histórico.</p>
    ${editando !== null &&
    html`<div class="e-cartao"><${Formulario} campos=${[{ nome: "nome", rotulo: "Nome", obrigatorio: true, max: 80 }]} inicial=${editando === "novo" ? {} : editando} aoSalvar=${salvar} aoCancelar=${() => setEditando(null)} /></div>`}
    ${erro && html`<${ErroCarga} erro=${erro} tentarDeNovo=${recarregar} />`}
    ${carregando && !dados && html`<${Carregando} />`}
    ${dados &&
    html`<table class="e-tabela"><thead><tr><th>Nome</th><th>Situação</th><th></th></tr></thead>
      <tbody>${dados.map(
        (t) => html`<tr key=${t.id} class=${t.ativo ? "" : "e-inativo"}><td>${t.nome}</td><td>${t.ativo ? "Ativo" : "Inativo"}</td>
          <td class="e-acoes-linha">
            <button class="botao botao-pequeno" onClick=${() => setEditando(t)}>Renomear</button>
            <button class="botao botao-pequeno" onClick=${() => executar(() => api.patch(`/api/tecnicos/${t.id}`, { ativo: !t.ativo }), t.ativo ? "Técnico desativado." : "Técnico ativado.", recarregar)}>${t.ativo ? "Desativar" : "Ativar"}</button>
          </td></tr>`
      )}</tbody></table>`}
  <//>`;
}

export function TelaTablets() {
  const { dados, erro, carregando, recarregar } = useCarga(() => api.get("/api/tablets"), []);
  const [autorizando, setAutorizando] = useState(false);
  const [codigo, setCodigo] = useState(null); // { codigo, expira_em, nome }

  async function autorizar({ nome }) {
    const c = await api.post("/api/tablets/codigo", { nome });
    setCodigo({ ...c, nome });
    setAutorizando(false);
  }

  function revogar(t) {
    if (confirm(`Revogar "${t.nome}"? O tablet sai do sistema na hora e precisa de um código novo para voltar.`)) {
      executar(() => api.post(`/api/tablets/${t.id}/revogar`), "Tablet revogado.", recarregar);
    }
  }

  return html`<${Pagina} titulo="Tablets" acoes=${!autorizando && html`<button class="botao botao-principal" onClick=${() => (setAutorizando(true), setCodigo(null))}>Autorizar tablet</button>`}>
    ${autorizando &&
    html`<div class="e-cartao"><${Formulario} campos=${[{ nome: "nome", rotulo: "Nome do tablet (ex.: Tablet 2)", obrigatorio: true, max: 60 }]} aoSalvar=${autorizar} aoCancelar=${() => setAutorizando(false)} textoBotao="Gerar código" /></div>`}
    ${codigo &&
    html`<div class="e-cartao e-codigo" role="status">
      <p>No tablet <b>${codigo.nome}</b>, abra o sistema e digite:</p>
      <p class="e-codigo-numero">${codigo.codigo}</p>
      <p class="dica">Vale uma vez, até ${dataHora(codigo.expira_em)}. Depois de 5 erros, o código deixa de valer.</p>
      <button class="botao" onClick=${() => (setCodigo(null), recarregar())}>Pronto</button>
    </div>`}
    ${erro && html`<${ErroCarga} erro=${erro} tentarDeNovo=${recarregar} />`}
    ${carregando && !dados && html`<${Carregando} />`}
    ${dados && dados.length === 0 && html`<p class="vazio">Nenhum tablet autorizado.</p>`}
    ${dados &&
    dados.length > 0 &&
    html`<table class="e-tabela"><thead><tr><th>Tablet</th><th>Autorizado em</th><th>Último uso</th><th>Situação</th><th></th></tr></thead>
      <tbody>${dados.map(
        (t) => html`<tr key=${t.id} class=${t.revogado_em ? "e-inativo" : ""}><td>${t.nome}</td><td>${dataHora(t.criado_em)}</td>
          <td title=${t.ultimo_uso_em ? dataHora(t.ultimo_uso_em) : ""}>${t.ultimo_uso_em ? haQuanto(t.ultimo_uso_em) : "—"}</td>
          <td>${t.revogado_em ? `Revogado em ${dataHora(t.revogado_em)}` : "Ativo"}</td>
          <td class="e-acoes-linha">${!t.revogado_em && html`<button class="botao botao-pequeno perigo" onClick=${() => revogar(t)}>Revogar</button>`}</td></tr>`
      )}</tbody></table>`}
  <//>`;
}

const CAMPOS_USUARIO = [
  { nome: "nome", rotulo: "Nome", obrigatorio: true, max: 120 },
  { nome: "email", rotulo: "E-mail", tipo: "email", obrigatorio: true, max: 200 },
  { nome: "senha", rotulo: "Senha (mínimo 10 caracteres)", tipo: "senha", obrigatorio: true, max: 200 },
];

export function TelaUsuarios() {
  const { dados, erro, carregando, recarregar } = useCarga(() => api.get("/api/usuarios"), []);
  // null | { modo: "novo" } | { modo: "nome" | "senha", usuario }
  const [editando, setEditando] = useState(null);

  async function salvar(valores) {
    if (editando.modo === "novo") await api.post("/api/usuarios", valores);
    else if (editando.modo === "nome") await api.patch(`/api/usuarios/${editando.usuario.id}`, { nome: valores.nome });
    else await api.patch(`/api/usuarios/${editando.usuario.id}`, { senha: valores.senha });
    avisar(editando.modo === "senha" ? "Senha trocada. As outras sessões desse usuário foram encerradas." : "Usuário salvo.", "ok");
    setEditando(null);
    recarregar();
  }

  const campos = !editando ? [] : editando.modo === "novo" ? CAMPOS_USUARIO : CAMPOS_USUARIO.filter((c) => c.nome === editando.modo);
  return html`<${Pagina} titulo="Usuários do escritório" acoes=${editando === null && html`<button class="botao botao-principal" onClick=${() => setEditando({ modo: "novo" })}>+ Novo usuário</button>`}>
    ${editando &&
    html`<div class="e-cartao">
      <h2 class="e-subtitulo">${editando.modo === "novo" ? "Novo usuário" : `${editando.modo === "nome" ? "Renomear" : "Trocar a senha de"} ${editando.usuario.nome}`}</h2>
      <${Formulario} campos=${campos} inicial=${editando.modo === "nome" ? editando.usuario : {}} aoSalvar=${salvar} aoCancelar=${() => setEditando(null)} />
    </div>`}
    ${erro && html`<${ErroCarga} erro=${erro} tentarDeNovo=${recarregar} />`}
    ${carregando && !dados && html`<${Carregando} />`}
    ${dados &&
    html`<table class="e-tabela"><thead><tr><th>Nome</th><th>E-mail</th><th>Situação</th><th></th></tr></thead>
      <tbody>${dados.map(
        (u) => html`<tr key=${u.id} class=${u.ativo ? "" : "e-inativo"}><td>${u.nome}</td><td>${u.email}</td><td>${u.ativo ? "Ativo" : "Inativo"}</td>
          <td class="e-acoes-linha">
            <button class="botao botao-pequeno" onClick=${() => setEditando({ modo: "nome", usuario: u })}>Renomear</button>
            <button class="botao botao-pequeno" onClick=${() => setEditando({ modo: "senha", usuario: u })}>Trocar senha</button>
            <button class="botao botao-pequeno" onClick=${() => executar(() => api.patch(`/api/usuarios/${u.id}`, { ativo: !u.ativo }), u.ativo ? "Usuário desativado." : "Usuário ativado.", recarregar)}>${u.ativo ? "Desativar" : "Ativar"}</button>
          </td></tr>`
      )}</tbody></table>`}
  <//>`;
}
```

Arquivo `sistema/js/escritorio/tipos.js`:

```js
/**
 * escritorio/tipos.js | Tipos de redutor e o editor de checklist de cada
 * um: criar e editar itens (seção, rótulo, formato, unidade, referência),
 * reordenar e desativar. Mudanças valem só para relatórios novos (cada
 * relatório guarda a própria cópia do checklist).
 */
import { html, useState } from "../preact.js";
import { api, avisar } from "../servicos.js";
import { useCarga, Carregando, ErroCarga } from "../componentes.js";
import { moverNaOrdem, secoesDe } from "./regras.js";
import { Pagina, Formulario } from "./ui.js";

const FORMATOS = [["estado", "Estado (OK / Atenção / Substituir / N.A.)"], ["medida", "Medida (número com unidade)"], ["texto", "Texto livre"]];
const ROTULO_FORMATO = { estado: "Estado", medida: "Medida", texto: "Texto" };

async function executar(fazer, aviso, recarregar) {
  try {
    await fazer();
    if (aviso) avisar(aviso, "ok");
  } catch (e) {
    avisar(e.message, "erro");
  }
  recarregar();
}

export function TelaTipos() {
  const { dados, erro, carregando, recarregar } = useCarga(() => api.get("/api/tipos"), []);
  const [editando, setEditando] = useState(null); // null | "novo" | tipo

  async function salvar({ nome }) {
    if (editando === "novo") await api.post("/api/tipos", { nome });
    else await api.patch(`/api/tipos/${editando.id}`, { nome });
    avisar("Tipo salvo.", "ok");
    setEditando(null);
    recarregar();
  }

  return html`<${Pagina} titulo="Tipos de redutor e checklists" acoes=${editando === null && html`<button class="botao botao-principal" onClick=${() => setEditando("novo")}>+ Novo tipo</button>`}>
    ${editando !== null &&
    html`<div class="e-cartao"><${Formulario} campos=${[{ nome: "nome", rotulo: "Nome do tipo", obrigatorio: true, max: 80 }]} inicial=${editando === "novo" ? {} : editando} aoSalvar=${salvar} aoCancelar=${() => setEditando(null)} /></div>`}
    ${erro && html`<${ErroCarga} erro=${erro} tentarDeNovo=${recarregar} />`}
    ${carregando && !dados && html`<${Carregando} />`}
    ${dados &&
    html`<table class="e-tabela"><thead><tr><th>Tipo</th><th>Situação</th><th></th></tr></thead>
      <tbody>${dados.map(
        (t) => html`<tr key=${t.id} class=${t.ativo ? "" : "e-inativo"}><td><a href=${`#/tipos/${t.id}`}>${t.nome}</a></td><td>${t.ativo ? "Ativo" : "Inativo"}</td>
          <td class="e-acoes-linha">
            <a class="botao botao-pequeno" href=${`#/tipos/${t.id}`}>Checklist</a>
            <button class="botao botao-pequeno" onClick=${() => setEditando(t)}>Renomear</button>
            <button class="botao botao-pequeno" onClick=${() => executar(() => api.patch(`/api/tipos/${t.id}`, { ativo: !t.ativo }), t.ativo ? "Tipo desativado." : "Tipo ativado.", recarregar)}>${t.ativo ? "Desativar" : "Ativar"}</button>
          </td></tr>`
      )}</tbody></table>`}
  <//>`;
}

const camposItem = (secoes) => [
  { nome: "secao", rotulo: "Seção", obrigatorio: true, max: 60, sugestoes: secoes },
  { nome: "rotulo", rotulo: "Item", obrigatorio: true, max: 120 },
  { nome: "formato", rotulo: "Formato", tipo: "select", obrigatorio: true, opcoes: FORMATOS },
  { nome: "unidade", rotulo: "Unidade (só para medida, ex.: mm)", max: 20 },
  { nome: "referencia", rotulo: "Referência (opcional, ex.: 0,10–0,25)", max: 60 },
];

export function TelaTipo({ id }) {
  const { dados: tipo, erro, carregando, recarregar } = useCarga(() => api.get(`/api/tipos/${id}`), [id]);
  const [editando, setEditando] = useState(null); // null | "novo" | item
  const [ocupado, setOcupado] = useState(false);

  if (erro && !tipo) return html`<${Pagina} titulo="Checklist" voltar="#/tipos"><${ErroCarga} erro=${erro} tentarDeNovo=${recarregar} /><//>`;
  if (!tipo) return html`<${Pagina} titulo="Checklist" voltar="#/tipos">${carregando && html`<${Carregando} />`}<//>`;

  async function salvar(valores) {
    if (editando === "novo") await api.post(`/api/tipos/${id}/itens`, valores);
    else await api.patch(`/api/itens/${editando.id}`, valores);
    avisar("Item salvo.", "ok");
    setEditando(null);
    recarregar();
  }

  async function mover(indice, delta) {
    const ids = moverNaOrdem(tipo.itens.map((i) => i.id), indice, delta);
    if (!ids) return;
    setOcupado(true);
    await executar(() => api.chamar("PUT", `/api/tipos/${id}/ordem`, { corpo: { ids } }), null, recarregar);
    setOcupado(false);
  }

  return html`<${Pagina} titulo=${`Checklist · ${tipo.nome}`} voltar="#/tipos" acoes=${editando === null && html`<button class="botao botao-principal" onClick=${() => setEditando("novo")}>+ Novo item</button>`}>
    <p class="dica">Os itens ativos são copiados para cada relatório novo deste tipo, nesta ordem. Mudanças aqui não alteram relatórios já abertos.</p>
    ${editando !== null &&
    html`<div class="e-cartao"><h2 class="e-subtitulo">${editando === "novo" ? "Novo item" : "Editar item"}</h2>
      <${Formulario} campos=${camposItem(secoesDe(tipo.itens))} inicial=${editando === "novo" ? { formato: "estado" } : editando} aoSalvar=${salvar} aoCancelar=${() => setEditando(null)} /></div>`}
    ${tipo.itens.length === 0 && html`<p class="vazio">Nenhum item ainda.</p>`}
    ${tipo.itens.length > 0 &&
    html`<table class="e-tabela"><thead><tr><th>Ordem</th><th>Seção</th><th>Item</th><th>Formato</th><th>Unidade</th><th>Referência</th><th></th></tr></thead>
      <tbody>${tipo.itens.map(
        (i, n) => html`<tr key=${i.id} class=${i.ativo ? "" : "e-inativo"}>
          <td class="e-ordem">
            <button class="botao botao-pequeno" aria-label=${`Subir ${i.rotulo}`} disabled=${ocupado || n === 0} onClick=${() => mover(n, -1)}>↑</button>
            <button class="botao botao-pequeno" aria-label=${`Descer ${i.rotulo}`} disabled=${ocupado || n === tipo.itens.length - 1} onClick=${() => mover(n, 1)}>↓</button>
          </td>
          <td>${i.secao}</td><td>${i.rotulo}${i.ativo ? "" : " (inativo)"}</td><td>${ROTULO_FORMATO[i.formato]}</td><td>${i.unidade ?? ""}</td><td>${i.referencia ?? ""}</td>
          <td class="e-acoes-linha">
            <button class="botao botao-pequeno" onClick=${() => setEditando(i)}>Editar</button>
            <button class="botao botao-pequeno" onClick=${() => executar(() => api.patch(`/api/itens/${i.id}`, { ativo: !i.ativo }), i.ativo ? "Item desativado." : "Item ativado.", recarregar)}>${i.ativo ? "Desativar" : "Ativar"}</button>
          </td></tr>`
      )}</tbody></table>`}
  <//>`;
}
```

- [ ] **Step 2: Substituir `sistema/js/escritorio/app.js` (versão final)**

```js
/**
 * escritorio/app.js | O app do escritório (PC): menu lateral com a contagem
 * de relatórios enviados ainda não vistos, e a tela de cada rota.
 */
import { html, useState, useEffect } from "../preact.js";
import { api, eventos } from "../servicos.js";
import { useRota } from "../componentes.js";
import { lerRotaEscritorio } from "./rotas.js";
import { TelaRelatorios } from "./relatorios.js";
import { TelaRelatorioEscritorio } from "./relatorio.js";
import { TelaClientes, TelaCliente, TelaEquipamento } from "./clientes.js";
import { TelaTecnicos, TelaTablets, TelaUsuarios } from "./cadastros.js";
import { TelaTipos, TelaTipo } from "./tipos.js";

const MENU = [
  ["relatorios", "Relatórios"],
  ["clientes", "Clientes"],
  ["tecnicos", "Técnicos"],
  ["tipos", "Tipos e checklists"],
  ["tablets", "Tablets"],
  ["usuarios", "Usuários"],
];

/** Item do menu aceso para cada rota. */
const SECAO = { relatorio: "relatorios", cliente: "clientes", equipamento: "clientes", tipo: "tipos" };

function tela(rota) {
  switch (rota.nome) {
    case "relatorio":
      return html`<${TelaRelatorioEscritorio} key=${rota.id} id=${rota.id} />`;
    case "clientes":
      return html`<${TelaClientes} q=${rota.q} pagina=${rota.pagina} />`;
    case "cliente":
      return html`<${TelaCliente} key=${rota.id} id=${rota.id} />`;
    case "equipamento":
      return html`<${TelaEquipamento} key=${rota.id} id=${rota.id} />`;
    case "tecnicos":
      return html`<${TelaTecnicos} />`;
    case "tipos":
      return html`<${TelaTipos} />`;
    case "tipo":
      return html`<${TelaTipo} key=${rota.id} id=${rota.id} />`;
    case "tablets":
      return html`<${TelaTablets} />`;
    case "usuarios":
      return html`<${TelaUsuarios} />`;
    default:
      return html`<${TelaRelatorios} filtros=${rota.filtros ?? {}} />`;
  }
}

export function AppEscritorio({ sessao, aoSair }) {
  const rota = useRota(lerRotaEscritorio);
  const [naoVistos, setNaoVistos] = useState(0);

  // Conta a cada troca de tela, a cada minuto e quando um relatório é aberto (evento "contagem").
  useEffect(() => {
    const contar = () =>
      api.get("/api/relatorios/contagem").then(
        (d) => setNaoVistos(d.nao_vistos),
        () => {}
      );
    contar();
    const intervalo = setInterval(contar, 60 * 1000);
    eventos.addEventListener("contagem", contar);
    return () => {
      clearInterval(intervalo);
      eventos.removeEventListener("contagem", contar);
    };
  }, [location.hash]);

  async function sair() {
    try {
      await api.post("/api/escritorio/logout");
    } catch {
      // Mesmo sem resposta, a tela volta para o login; o cookie expira sozinho.
    }
    aoSair();
  }

  const secao = SECAO[rota.nome] ?? rota.nome;
  return html`<div class="e-app">
    <nav class="e-menu nao-imprimir" aria-label="Menu do escritório">
      <div class="marca e-marca"><img src="/favicon.svg" alt="" width="36" height="36" /><span>ATRA <b>SEVEN</b></span></div>
      ${MENU.map(
        ([chave, rotulo]) => html`<a key=${chave} class=${`e-menu-item ${secao === chave ? "e-menu-atual" : ""}`} aria-current=${secao === chave ? "page" : undefined} href=${`#/${chave}`}>
          ${rotulo}${chave === "relatorios" && naoVistos > 0 && html` <span class="selo" title="Enviados ainda não vistos">${naoVistos}</span>`}
        </a>`
      )}
      <div class="e-menu-rodape">
        <span>${sessao.nome}</span>
        <button type="button" class="botao-link" onClick=${sair}>Sair</button>
      </div>
    </nav>
    <main class="e-conteudo">${tela(rota)}</main>
  </div>`;
}
```

- [ ] **Step 3: Verificação no navegador**

Logado no escritório (1366×800):

1. **Clientes:** busca por nome; "+ Novo cliente" (nome obrigatório) → abre o cliente; editar e "Salvar"; "+ Novo equipamento" (tipo ativo obrigatório) → abre o equipamento; editar o nº de série e salvar muda o título; o histórico lista os relatórios; "Relatórios deste cliente" abre a lista filtrada com o chip "Cliente: ... ✕".
2. **Técnicos:** criar, renomear, desativar (linha em cinza, "Inativo"; some de "Quem é você?" no tablet) e ativar.
3. **Tipos e checklists:** criar tipo, "Checklist" → "+ Novo item"; item de medida sem unidade → "Unidade: obrigatória para itens de medida" (com o rótulo do formulário, não o nome técnico); com "mm" → salva; a seção sugere as já usadas; ↑/↓ reordenam (a ordem persiste ao recarregar); desativar item o marca "(inativo)".
4. **Tablets:** "Autorizar tablet" → nome → código de 6 dígitos grande com a validade; ativar um tablet com ele (Plano 2) e ver a linha nova com "Último uso"; "Revogar" (confirma) → "Revogado em ...", e o tablet volta para "Ativar tablet" com o aviso.
5. **Usuários:** criar com senha curta → "Senha: mínimo de 10 caracteres"; com senha válida → aparece na lista; renomear; trocar senha; desativar a si mesmo → aviso "Você não pode desativar o próprio usuário."

- [ ] **Step 4: Commit**

```bash
git add sistema/js/escritorio/
git commit -m "Adiciona os cadastros do escritório: clientes, equipamentos, técnicos, checklists, tablets e usuários"
```

---

### Task 5: Testes E2E com Playwright (Edge do PC)

**Files:**
- Modify: `package.json` (devDependency e script `e2e`), `.gitignore`
- Create: `playwright.config.mjs`, `e2e/servidor.mjs`, `e2e/fluxo.spec.mjs`

**Interfaces:**
- Produces: `npm run e2e` — sobe um Pages local na porta **8799** com banco próprio em `.wrangler/e2e` (apagado a cada execução, migrações e semente aplicadas) e roda o caminho completo da spec 10.

- [ ] **Step 1: Instalar o Playwright sem baixar navegador**

Run (PowerShell): `$env:PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD = "1"; npm install -D --save-exact @playwright/test@1.65.1`
Expected: `"@playwright/test": "1.65.1"` em `devDependencies`. Não rode `npx playwright install`.

Em `package.json`, acrescente aos scripts:

```json
    "e2e": "playwright test"
```

Ao fim do `.gitignore`, acrescente:

```
# Resultados dos testes E2E (Playwright)
test-results/
playwright-report/
```

- [ ] **Step 2: Configuração e servidor dos testes**

Arquivo `playwright.config.mjs`:

```js
/**
 * playwright.config.mjs | Testes E2E do sistema (/sistema) no Edge já
 * instalado no PC (channel "msedge": nenhum navegador é baixado).
 *
 *   npm run e2e
 *
 * Um teste depende do outro (o mesmo relatório passa do tablet para o
 * escritório), por isso rodam em série, num servidor e banco próprios.
 */
import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "e2e",
  timeout: 90_000,
  expect: { timeout: 10_000 },
  workers: 1,
  fullyParallel: false,
  reporter: [["list"]],
  use: {
    baseURL: "http://localhost:8799",
    channel: "msedge",
    locale: "pt-BR",
    timezoneId: "America/Sao_Paulo",
    trace: "retain-on-failure",
  },
  webServer: {
    command: "node e2e/servidor.mjs",
    url: "http://localhost:8799/sistema/",
    reuseExistingServer: false,
    timeout: 180_000,
  },
});
```

Arquivo `e2e/servidor.mjs`:

```js
/**
 * e2e/servidor.mjs | Servidor dos testes E2E (chamado pelo Playwright).
 * Usa um banco local SÓ dos testes (.wrangler/e2e), apagado a cada
 * execução: os testes não mexem no banco de desenvolvimento.
 *   1. monta public/;  2. aplica as migrações;  3. aplica a semente
 *   (scripts/semear-local.mjs);  4. sobe o Pages na porta 8799.
 */
import { spawn, spawnSync } from "child_process";
import { rmSync } from "fs";

const ESTADO = ".wrangler/e2e";
const rodar = (comando) => {
  const r = spawnSync(comando, { stdio: "inherit", shell: true });
  if (r.status !== 0) process.exit(r.status ?? 1);
};

rmSync(ESTADO, { recursive: true, force: true });
rodar("node build.mjs");
rodar(`npx wrangler d1 migrations apply atraseven-sistema --local --persist-to ${ESTADO}`);
rodar("node scripts/semear-local.mjs");
rodar(`npx wrangler d1 execute atraseven-sistema --local --persist-to ${ESTADO} --file=.wrangler/semente-local.sql`);

const servidor = spawn(`npx wrangler pages dev public --port 8799 --persist-to ${ESTADO}`, { stdio: "inherit", shell: true });
const parar = () => servidor.kill();
process.on("SIGINT", parar);
process.on("SIGTERM", parar);
servidor.on("exit", (codigo) => process.exit(codigo ?? 0));
```

- [ ] **Step 3: O fluxo**

Arquivo `e2e/fluxo.spec.mjs`:

```js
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
    await p.getByLabel("Senha").fill("senha-local-123");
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
```

- [ ] **Step 4: Rodar duas vezes**

Run: `npm run e2e` (com nenhum outro servidor na porta 8799)
Expected: `5 passed`. Rode de novo: `5 passed` (o banco dos testes é recriado a cada vez). `npm test` continua passando (os arquivos de `e2e/` não entram no Vitest).

- [ ] **Step 5: Commit**

```bash
git add package.json package-lock.json .gitignore playwright.config.mjs e2e/
git commit -m "Adiciona os testes E2E do sistema com Playwright no Edge"
```

---

### Task 6: Documentação, `public/` e revisão do que vai ao ar

**Files:**
- Modify: `README.md`, `public/` (gerada)

- [ ] **Step 1: README**

Ao fim do README (depois da subseção "App do tablet"), acrescente:

````markdown
### App do escritório e testes E2E

- No PC, abra `/sistema/#/entrar` (ou o link "É do escritório?" da tela de ativação). Localmente, entre com `teste@atraseven.local` / `senha-local-123`.
- O menu mostra quantos relatórios enviados ainda não foram abertos. Os filtros da lista ficam no endereço: dá para recarregar e guardar nos favoritos.
- "Imprimir / Salvar PDF", no relatório, usa a impressão do navegador com uma folha própria (marca no topo, sem menu, fotos em grade).
- `npm run e2e` roda o caminho completo no Edge do PC (Playwright, sem baixar navegador): o escritório autoriza um tablet, dois tablets preenchem e enviam o mesmo relatório, e o escritório recebe e reabre. Ele sobe um servidor próprio na porta 8799, com banco em `.wrangler/e2e`, recriado a cada execução.
````

Na tabela "Decisões que não devem ser desfeitas", acrescente ao fim:

```markdown
| `sistema/js/escritorio/relatorio.js` | "Imprimir" carrega todas as fotos antes de chamar `print()` | As fotos carregam só quando aparecem na tela; sem isso, saem em branco no PDF |
| `sistema/js/escritorio/app.js` | O menu reconta os não vistos a cada troca de tela e ao abrir um relatório | Abrir o relatório é o que o marca como visto; contar só de minuto em minuto deixava o número errado |
| `playwright.config.mjs` | E2E no Edge do PC (`channel: "msedge"`), com banco próprio em `.wrangler/e2e` | Nada de navegador baixado, e os testes nunca mexem no banco de desenvolvimento |
```

- [ ] **Step 2: Suítes e `public/`**

Run: `npm test` → tudo passa. Run: `npm run e2e` → `5 passed`.
Run: `node build.mjs` e `git status --short public/` → só arquivos de `public/sistema/` mudam.

- [ ] **Step 3: Revisão final do branch antes de publicar**

Peça uma revisão independente de `sistema/js/escritorio/`, `e2e/` e das mudanças desta etapa (correção, contrato da API, segurança, manutenção). Corrija o que for importante antes de seguir.

- [ ] **Step 4: Commit**

```bash
git add README.md public/
git commit -m "Documenta o escritório e os testes E2E e publica /sistema em public/"
```

---

### Task 7: Implantação — banco e bucket reais (produção e preview)

> **Pare e peça o OK do usuário antes de cada comando que cria recurso.** Diga o que será criado (nome, tipo, conta) e espere a resposta.

**Files:**
- Modify: `wrangler.toml`, `README.md`

- [ ] **Step 1: Conferir a conta (só leitura)**

Run: `npx wrangler whoami` → a conta da ATRA SEVEN. Run: `npx wrangler d1 list` e `npx wrangler r2 bucket list` → nenhum `atraseven-sistema*` ainda (se já existir, use o existente e não crie outro).

- [ ] **Step 2: Criar os recursos (com OK)**

```bash
npx wrangler d1 create atraseven-sistema
npx wrangler d1 create atraseven-sistema-preview
npx wrangler r2 bucket create atraseven-sistema
npx wrangler r2 bucket create atraseven-sistema-preview
```

Anote os dois `database_id` que o `d1 create` imprime. Os buckets nascem **privados** (sem domínio público nem `r2.dev`); confira com `npx wrangler r2 bucket info atraseven-sistema` e não ligue acesso público.

- [ ] **Step 3: `wrangler.toml`**

Troque o bloco do sistema pelo abaixo, com os IDs anotados (os IDs não são segredo):

```toml
# ── Sistema de relatórios (/sistema e /api) ─────────────────────────────
# Produção (main): banco e bucket reais. Os IDs não são segredo.
[[d1_databases]]
binding = "DB"
database_name = "atraseven-sistema"
database_id = "COLE-AQUI-O-ID-DE-atraseven-sistema"
migrations_dir = "migrations"

# Fotos dos relatórios. Bucket PRIVADO, separado do bucket público do site:
# as fotos só saem pela API, para quem estiver logado.
[[r2_buckets]]
binding = "FOTOS"
bucket_name = "atraseven-sistema"

# Previews (todo branch que não é a main): banco e bucket próprios, para
# testar sem gravar na produção. Bindings não são herdados: repita os dois.
[env.preview]

[[env.preview.d1_databases]]
binding = "DB"
database_name = "atraseven-sistema-preview"
database_id = "COLE-AQUI-O-ID-DE-atraseven-sistema-preview"
migrations_dir = "migrations"

[[env.preview.r2_buckets]]
binding = "FOTOS"
bucket_name = "atraseven-sistema-preview"
```

- [ ] **Step 4: Aplicar as migrações (com OK)**

```bash
npx wrangler d1 migrations apply atraseven-sistema --remote
npx wrangler d1 migrations apply atraseven-sistema-preview --remote --env preview
```

Expected: `0001_inicial.sql ✅` em cada um. Se o segundo não achar o banco pelo `--env preview`, pare e mostre o erro ao usuário antes de tentar outro caminho.

- [ ] **Step 5: Desenvolvimento local continua funcionando**

O D1 local é guardado pelo `database_id`: com o ID novo, o banco local começa vazio. Run: `npm run sistema:migrar-local`, `npm run sistema:semear-local`, `npm test` (passa) e `npm run e2e` (`5 passed`).

- [ ] **Step 6: README**

No README, troque os dois avisos (o do `database_id` provisório e o "Deploys de preview usam o banco de produção") por:

```markdown
> **Banco e fotos na Cloudflare.** Produção (`main`): D1 `atraseven-sistema` e bucket R2 privado `atraseven-sistema`. Previews (os outros branches): D1 `atraseven-sistema-preview` e bucket `atraseven-sistema-preview`, declarados em `[env.preview]` no `wrangler.toml`, para testar sem gravar na produção. Migração nova: `npx wrangler d1 migrations apply atraseven-sistema --remote` e `npx wrangler d1 migrations apply atraseven-sistema-preview --remote --env preview`. Para voltar o banco a um ponto no tempo, use o Time Travel do D1 (`npx wrangler d1 time-travel info atraseven-sistema`).
```

- [ ] **Step 7: Commit (local, sem push)**

```bash
git add wrangler.toml README.md
git commit -m "Liga o sistema ao D1 e ao R2 reais, com banco e bucket próprios para o preview"
```

---

### Task 8: Implantação — primeiro usuário e teste no preview

> **Pare e peça o OK do usuário antes do push.** O push do branch dispara um deploy de preview no Pages (não mexe no site publicado).

- [ ] **Step 1: Primeiro usuário (o usuário faz)**

Peça ao usuário que rode, **no terminal dele** (a senha não passa pelo agente), com nome, e-mail e uma senha forte:

```powershell
node scripts/criar-usuario.mjs "Nome" email@atraseven.com.br "senha com 10+ caracteres" | Out-File -Encoding utf8 usuario.sql
npx wrangler d1 execute atraseven-sistema --remote --file usuario.sql
Remove-Item usuario.sql
```

E, para testar o preview, um usuário de teste no banco do preview (outra senha):

```powershell
node scripts/criar-usuario.mjs "Teste Preview" teste-preview@atraseven.com.br "outra senha de teste" | Out-File -Encoding utf8 usuario.sql
npx wrangler d1 execute atraseven-sistema-preview --remote --env preview --file usuario.sql
Remove-Item usuario.sql
```

Confira só a contagem (sem ler hash): `npx wrangler d1 execute atraseven-sistema --remote --command "SELECT COUNT(*) AS n FROM usuarios_escritorio"` → `1`.

- [ ] **Step 2: Enviar o branch (com OK)**

```bash
git push -u origin sistema-relatorios
```

Espere o deploy de preview do Pages (`npx wrangler pages deployment list --project-name atraseven-site` mostra o do branch). O endereço é `https://sistema-relatorios.atraseven-site.pages.dev`.

- [ ] **Step 3: Conferir o preview**

1. `curl -sI https://sistema-relatorios.atraseven-site.pages.dev/sistema/` → `200`, CSP do `/sistema` com `camera=(self)` e `x-robots-tag: noindex, nofollow`.
2. `curl -s https://sistema-relatorios.atraseven-site.pages.dev/api/sessao` → `{"erro":"Sessão expirada. Entre novamente.","codigo":"sem_sessao"}`.
3. O usuário entra no preview com o usuário de teste, autoriza um tablet, ativa no celular/tablet com o código, cria um relatório com uma foto e envia; o escritório recebe. Depois, confirme que o banco de **produção** continua só com o primeiro usuário e sem relatórios: `npx wrangler d1 execute atraseven-sistema --remote --command "SELECT (SELECT COUNT(*) FROM relatorios) AS relatorios, (SELECT COUNT(*) FROM tablets) AS tablets"` → `0` e `0`.

---

### Task 9: Implantação — produção (merge na `main`)

> **Pare e peça o OK do usuário antes do merge e antes do push.** O push na `main` publica o site e o sistema em `www.atraseven.com.br`.

- [ ] **Step 1: Merge local**

```bash
git checkout main
git merge --no-ff sistema-relatorios -m "Sistema de relatórios de manutenção (/sistema e /api)"
npm test
```

Expected: tudo passa na `main`. Run: `node build.mjs` e `git status --short` → nada a comitar (o `public/` já foi comitado no branch).

- [ ] **Step 2: Publicar (com OK)**

```bash
git push origin main
```

Espere o deploy de produção (`npx wrangler pages deployment list --project-name atraseven-site --environment production`).

- [ ] **Step 3: Conferir a produção**

1. `curl -sI https://www.atraseven.com.br/` → `200` com a CSP do site de antes (com `challenges.cloudflare.com`) e `camera=()`: o site não mudou.
2. `curl -sI https://www.atraseven.com.br/sistema/` → `200`, CSP do sistema, `camera=(self)`, `noindex`.
3. `curl -s https://www.atraseven.com.br/api/sessao` → JSON com `"codigo":"sem_sessao"`.
4. O usuário entra em `https://www.atraseven.com.br/sistema/#/entrar`, cadastra técnicos, tipos e checklists e autoriza o primeiro tablet.
5. **Teste manual num Android real (spec 10):** ativar, "Adicionar à tela inicial", câmera, alvos de toque, criar e enviar um relatório de teste; no escritório, imprimir / salvar PDF. O relatório de teste fica registrado (a spec não prevê exclusão); marque na OS que é teste.

## Correções da revisão antes de publicar

A revisão da Task 6 achou dois problemas importantes e vários menores, corrigidos num commit próprio antes do push. O código das tasks acima é o de antes; o do repositório é o corrigido.

1. **Sessão do escritório que nunca expirava:** a contagem de não vistos, de minuto em minuto, renovava a sessão para sempre. Agora ela só conta de minuto em minuto com a aba visível e alguém mexendo nos últimos 15 min (e a cada troca de tela).
2. **Fila do tablet descartada com sessão de escritório no aparelho:** as filas só trabalham com sessão de tablet (`ativarFilas()` em `servicos.js`, chamado pelo `app.js`), e um 403 pausa a fila (`sem_permissao`) e deixa a foto como "falhou", em vez de descartar.

Menores: endereço do escritório sem sessão abre o login e volta para o mesmo endereço depois; o `Formulario` reinicia por registro (`key`), sem levar a senha de um usuário para outro; "Sair" sem rede avisa em vez de fingir que saiu; `useCarga` e a contagem descartam respostas atrasadas; ↑/↓ do checklist espera a lista nova; Ctrl+P acerta "Impresso em" e pede as fotos; a foto ampliada prende o foco e trava a rolagem; "Filtrar"/"Buscar" sem mudar o endereço recarrega; a busca de clientes acompanha voltar/avançar; o servidor do E2E encerra a árvore de processos no Windows.

## Próximo passo

Fora do escopo agora (spec 12): modo offline completo, aviso por e-mail, orçamento com preços, relatório para o cliente final, exclusão de relatórios e PIN por técnico.
