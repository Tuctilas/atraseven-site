# Escritório no celular — andamento

**Concluído em:** 2026-11-30 (Tasks 1 a 5; revisão final do branch feita e corrigida).
**Branch:** `site-no-sistema-fase-1`
**Spec:** `docs/superpowers/specs/2026-11-29-escritorio-celular-design.md`
**Plano:** `docs/superpowers/plans/2026-11-29-escritorio-celular.md`

## O que entrou

Menu ☰ com gaveta, tabelas como cartões, botões de 48 px, folha de baixo para
as liberações de Tablets e Usuários, e o teste `e2e/uso-no-celular.spec.mjs`
(rolagem lateral e menu). Tudo só até 800 px; no PC e na impressão nada muda.

## O `public/`

`public/sistema/**` é saída do `node build.mjs` e é commitado à parte, num
commit só ("Monta o public/ do escritório no celular"), como nos outros lotes.

## Melhorias futuras

- Na tela Usuários, no PC a 1280 px, a tabela passa cerca de 35 px da largura
  (coluna de ações com `white-space: nowrap`; já era assim antes).
- Links que são título do cartão (OS, cliente) e o "‹ Voltar" ficam abaixo de
  48 px no celular.
- A caixa de marcar desabilitada ao salvar tira o foco de dentro da folha.
