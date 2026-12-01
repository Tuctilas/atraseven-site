# Escritório no celular — onde paramos

**Pausado em:** 2026-11-30, a pedido do Gustavo, antes da Task 5.
**Branch:** `site-no-sistema-fase-1` · **Último commit do trabalho:** `b0e5853`
**Spec:** `docs/superpowers/specs/2026-11-29-escritorio-celular-design.md`
**Plano:** `docs/superpowers/plans/2026-11-29-escritorio-celular.md`
**Registro dos subagentes:** `.superpowers/sdd/2026-11-29-escritorio-celular/progress.md`
(essa pasta está ignorada só nesta máquina, em `.git/info/exclude`; `git clean -fdx` apaga)

## Para retomar

Diga "continuar o escritório no celular" e o próximo passo é a **Task 5
(verificação final)** do plano, mais os itens de "Pendências" abaixo. O método
é o da skill `subagent-driven-development`: um subagente por tarefa, revisão
depois de cada uma, e no fim uma revisão do branch inteiro.

## O que já está pronto (Tasks 1 a 4, todas revisadas e aprovadas)

| Commit | O que entrou |
|---|---|
| `58f6b05` | `resumoDeLiberacoes` em `regras.js` + testes unitários |
| `10d4157` | Folha de baixo (`FolhaDeBaixo` em `ui.js`) e botão-resumo em Tablets e Usuários |
| `5460619` | Menu ☰ numa barra no topo, com gaveta (até 800 px) |
| `11ce861` | Correção: no celular a página deixa de ser grade, para a barra ficar presa no topo |
| `e7dc05a` | Tabelas viram cartões no celular (`data-rotulo` + CSS), botões com 48 px, ajustes de tamanho |
| `05ec2c2` | Teste de rolagem lateral passa a cobrir relatório, equipamento e histórico do site |
| `b0e5853` | Correção: cada tela do teste espera por algo que só existe nela |

`8d0b230`, no meio desses, é de outra sessão (plano do caixa e acerto do spec) e
não tem relação com este trabalho.

**Testes:** `npm run e2e` com 20 de 20 passando e `npx vitest run test/sistema/escritorio.test.js`
com 24 de 24, na última execução (commit `b0e5853`).

**Arquivos mexidos** (em relação a `d0f7854`): `sistema/css/escritorio.css`,
`sistema/js/escritorio/{app,cadastros,clientes,regras,relatorio,relatorios,site,tipos,ui}.js`,
`test/sistema/escritorio.test.js`, `e2e/site.spec.mjs` e o novo `e2e/uso-no-celular.spec.mjs`.

## Pendências

### 1. `public/sistema/**` sem commit (decidir)

Dez arquivos de `public/sistema/` estão modificados e fora de commit. Eles são
saída do `node build.mjs`, que roda a cada execução do e2e, mas ficam no git.
O histórico do projeto commita essa pasta num commit separado, no fim de cada
lote ("Monta o public/ do lote E…"). Então falta decidir: rodar `npm run build`
e commitar `public/` num commit só, do tipo "Monta o public/ do escritório no
celular". Nenhuma tarefa staged esses arquivos de propósito.

### 2. Task 5 — verificação final (não feita)

- `npm test` e `npm run e2e` de novo, do zero.
- Conferência visual com o servidor de testes (`node e2e/servidor.mjs`, porta
  8799, admin `teste@atraseven.local` / `senha-local-123`), em 375×812 e
  1280×800, nos temas claro e escuro: Relatórios, um relatório (checklist,
  peças, horas), Clientes, um cliente, um equipamento, Tablets (abrir a folha),
  Usuários (abrir a folha), Tipos, um tipo, Site e a aba Histórico.
- Conferir no PC que o menu lateral e as tabelas estão como antes, e que a
  folha aparece no centro.
- Conferir a pré-visualização de impressão de um relatório.

### 3. Ajuste visual já conhecido, para fazer na Task 5

Na tela de um tipo (`#/tipos/<id>`), a primeira coluna é "Ordem", com as setas
↑↓, então ela recebe o destaque de título do cartão e o nome do item fica como
uma linha comum. Correção sugerida pela revisão: mover "Ordem" para o fim da
linha, ou tirar `.e-ordem` da regra de primeira célula. Também há um espaço
duplicado entre as setas (12 px do `gap` mais 6 px de margem = 18 px).

### 4. Revisão do branch inteiro (depois da Task 5)

Ainda falta a revisão final, do branch todo, no modelo mais capaz, apontando
para a lista de "minor (deferred)" do registro dos subagentes.

## Itens menores anotados nas revisões (nenhum bloqueia)

- A caixa de marcar fica desabilitada enquanto salva, o que tira o foco de
  dentro da folha (`BotaoDeLiberacoes`, em `cadastros.js`).
- O e2e não cobre o desfazer quando a gravação falha, nem o fechar tocando no
  fundo da folha.
- A gaveta usa `top: 56px` fixo, acoplado à altura da barra; e `100vh` em vez de
  `100dvh`, que lida melhor com a barra do navegador do celular.
- Ao abrir a gaveta, o foco não vai para dentro dela (o spec só pede que o Esc
  devolva o foco ao ☰).
- O clique no fundo, no teste do menu, usa coordenada fixa (187, 780).
- Na espera da lista de relatórios, `.e-tabela tbody tr, .vazio` pode casar com
  a tabela da tela anterior e pular a verificação em silêncio; juntar com o
  título da página resolveria.
- `data-rotulo` repete o texto do `<th>` em 14 tabelas e nada testa se os dois
  continuam iguais quando um cabeçalho é renomeado.
- `display: block` nas tabelas pode fazer alguns leitores de tela perderem a
  semântica de tabela (foi o que o plano pediu, sem `role=` de reserva).
- O teste de rolagem olha só o documento; um container rolando por dentro
  passaria.
- Teste unitário: `opcoes` vazio devolve "Nada liberado" sem teste, e o caso
  "2 de 6" depende de `MODULOS` ter 6 itens.

## Aviso sobre a outra sessão

O plano do caixa e do dashboard (`docs/superpowers/plans/2026-11-30-caixa-dashboard.md`,
de outra sessão) deve acrescentar itens ao menu em `sistema/js/escritorio/app.js`,
o mesmo arquivo que a Task 3 reescreveu. Se os dois trabalhos andarem juntos no
mesmo branch, esse arquivo é o ponto de conflito provável.
