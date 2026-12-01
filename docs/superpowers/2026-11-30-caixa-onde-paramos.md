# Caixa e dashboard — onde paramos

**Data:** 2026-11-30
**Plano:** `docs/superpowers/plans/2026-11-30-caixa-dashboard.md` (9 tarefas)
**Spec:** `docs/superpowers/specs/2026-11-29-caixa-dashboard-design.md`

## Em uma frase

A Tarefa 1 de 9 está pronta, testada, revisada e comitada. O trabalho corre num
**branch e pasta separados** (`caixa-dashboard`), para não atrapalhar o trabalho do
escritório no celular, que segue no branch `site-no-sistema-fase-1`.

## Onde o trabalho está

| Item | Valor |
|---|---|
| Pasta de trabalho | `.superpowers/worktrees/caixa-dashboard` (dentro do projeto; o git ignora) |
| Branch | `caixa-dashboard`, criado do commit `11ce861` de `site-no-sistema-fase-1` |
| Dependências | `npm install` já rodado nessa pasta |
| Base de testes | `npm test` passando (446 testes) antes de começar |

A pasta principal do projeto continua no branch `site-no-sistema-fase-1`, com o
trabalho do celular. **Nada do caixa aparece lá até os branches serem juntados.**

## O que já está feito

**Tarefa 1 — tabelas do caixa e as contas em centavos** · commit `ab33506`

- `migrations/0007_caixa.sql`: tabelas `caixa_categorias`, `caixa_dias`,
  `caixa_lancamentos` e `caixa_eventos`, com as 11 categorias iniciais.
- `servidor/caixa-regras.js`: contas sem banco (dia de Brasília, somar dias, mês,
  últimos 12 meses, situação, texto em reais, leitura de centavos).
- `test/caixa-regras.test.js`: 10 testes, incluindo as travas do próprio banco.
- Revisão independente: **aprovada**, sem pendências. Nenhuma ressalva importante.

Ajustes de rumo já comitados no plano (`bc86d9b`, `362cd70`): a linha de autoria do
commit passa a ser a que o ambiente de cada agente indicar, em vez de um nome fixo.

## O que falta (tarefas 2 a 9)

| Tarefa | O que faz |
|---|---|
| 2 | Categorias (API) |
| 3 | Abrir, fechar e reabrir o dia (API) |
| 4 | Lançamentos: criar, baixa, estorno, trava do dia fechado (API) |
| 5 | Números do dashboard (API) |
| 6 | Regras da tela e os endereços `#/caixa` e `#/dashboard` |
| 7 | Tela Caixa |
| 8 | Tela Dashboard, com gráficos em SVG |
| 9 | Teste no navegador (E2E), documentação e pasta `public/` |

Cada tarefa no plano já traz o código pronto, o teste e o commit.

## Duas decisões que você aprovou (valem para as próximas tarefas)

1. **Repetir duas contas pequenas** (o texto "R$ 1.234,56" e o último dia do mês) no
   servidor e na tela, porque o navegador não carrega o código do servidor. Um teste
   confere que as duas dão o mesmo resultado.
2. **As telas Caixa e Dashboard não têm teste próprio**: as contas delas são testadas
   à parte (Tarefa 6) e o fluxo é conferido no navegador (Tarefa 9), como o projeto
   já faz com as outras telas.

## Como retomar

1. Abrir a pasta de trabalho:

```powershell
cd "C:\Users\gusta\Documents\Projetos pessoais\atraseven-site\.superpowers\worktrees\caixa-dashboard"
```

2. Conferir que está tudo no lugar:

```powershell
git log --oneline -3; npm test
```

3. Dizer para continuar o plano a partir da **Tarefa 2**, com subagentes por tarefa
   (a skill `subagent-driven-development` monta o resumo de cada tarefa a partir do
   plano; o diário fica em `.superpowers/sdd/2026-11-30-caixa-dashboard/progress.md`,
   que é rascunho e pode ser apagado por limpeza — este documento aqui é o que vale).

## Pontos de atenção para o fim

- **Juntar os branches:** quando o caixa terminar, `caixa-dashboard` precisa ser
  juntado ao `site-no-sistema-fase-1`. As tarefas 7 e 8 mexem em
  `sistema/js/escritorio/app.js` e `sistema/css/escritorio.css`, que o trabalho do
  celular também mexe. O branch do caixa saiu de `11ce861`, então os commits do
  celular feitos depois disso ainda não estão nele.
- **Banco:** a migração `0007_caixa.sql` ainda **não** foi aplicada nos bancos da
  Cloudflare. No fim, por sua conta:

```powershell
npx wrangler d1 migrations apply atraseven-sistema --remote
```

```powershell
npx wrangler d1 migrations apply atraseven-sistema-preview --remote --env preview
```

- **Observações pequenas da revisão** (não bloqueiam, já conferidas): as funções de
  mês não validam o texto recebido, mas nenhuma rota passa valor do usuário para
  elas (o servidor valida a data antes, com `dataIso`); e os testes das travas do
  banco procuram a palavra "CHECK" na mensagem de erro do D1.
