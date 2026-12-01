# Caixa e dashboard — onde paramos

**Data:** 2026-12-01
**Plano:** `docs/superpowers/plans/2026-11-30-caixa-dashboard.md` (9 tarefas)
**Spec:** `docs/superpowers/specs/2026-11-29-caixa-dashboard-design.md`

## Em uma frase

**Concluído:** as 9 de 9 tarefas estão prontas, testadas e comitadas, e a revisão
final do branch inteiro foi feita e corrigida. Falta só juntar o branch e aplicar
as migrações nos bancos da Cloudflare (por sua conta, veja abaixo).

## Onde o trabalho está

| Item | Valor |
|---|---|
| Pasta de trabalho | `.superpowers/worktrees/caixa-dashboard` (dentro do projeto; o git ignora) |
| Branch | `caixa-dashboard`. Já contém tudo do `site-no-sistema-fase-1` (último merge: `6bc999c`) |
| Testes | `npm test` (530) e `npm run e2e` (24) passando |

A pasta principal do projeto continua no branch `site-no-sistema-fase-1`.
**Nada do caixa aparece lá até o branch `caixa-dashboard` ser juntado.**

## O que foi feito

| Tarefa | O que faz | Commit |
|---|---|---|
| 1 | Tabelas do caixa e as contas em centavos | `ab33506` |
| 2 | Categorias (API) | `1ea4ced` |
| 3 | Abrir, fechar e reabrir o dia (API) | `7963b4c` |
| 4 | Lançamentos: criar, baixa, estorno, trava do dia fechado (API) | `5addd43` |
| 5 | Números do dashboard (API) | `f59815d` |
| 6 | Regras da tela e os endereços `#/caixa` e `#/dashboard` | `45b190c` |
| 7 | Tela Caixa | `8ad1b06` |
| 8 | Tela Dashboard, com gráficos em SVG | `1e90455` |
| 9 | Teste no navegador (E2E), documentação e pasta `public/` | `5ddb717`, `29c1e69` |

### Revisão final e correções

A revisão do branch inteiro achou um ponto importante: as rotas liam o estado,
conferiam e depois gravavam, sem repetir a conferência na gravação. Com dois
pedidos ao mesmo tempo (duplo clique, PC e celular abertos), dava para fechar ou
reabrir o dia duas vezes, dar baixa duas vezes, pagar num dia já fechado, mudar o
valor de um lançamento que acabou de ser pago e gravar eventos repetidos.

Corrigido:

- Cada regra agora também vai no `WHERE` da própria gravação, e o evento vai no
  mesmo batch, só quando a gravação mudou alguma coisa. O segundo pedido recebe
  `409` com o motivo e não deixa evento.
- Fechar confere de novo o saldo na gravação: um pagamento que entra no meio dá
  `409 saldo_mudou` em vez de gravar o esperado errado.
- Abrir não passa se outro pedido reabriu um dia no meio (nunca ficam dois dias abertos).
- Categoria com o mesmo nome salva ao mesmo tempo: `409 categoria_repetida`.
- Tela: "Lançar ajuste" e os botões da lista (baixa, estorno, excluir) travam
  enquanto enviam; Enter na busca de cliente escolhe o primeiro achado em vez de
  enviar o formulário; o rodapé sem filtro de situação diz "Resultado (pagos e a vencer)".

## Melhorias para depois (não bloqueiam)

- **Reenvio depois de tempo esgotado** pode duplicar um lançamento: a criação não
  tem chave de idempotência (o duplo clique já está travado na tela).
- **Vencimento editável em lançamento pago**: hoje dá para mudar; não afeta o saldo,
  mas pode confundir.
- **Vencidos de meses anteriores** ficam fora da lista padrão (o mês atual). Ideia:
  um atalho "Vencidos" que busca sem limite de período.
- **Evento "editado"** só registra o valor (antes → depois); as outras mudanças
  aparecem sem detalhe.
- **`de` maior que `ate`** na lista e no dashboard é aceito sem `400` (volta vazio).
- **Gráficos no celular:** acessibilidade (texto para leitor de tela) e tamanho dos
  rótulos.
- **Ids de lançamento reaproveitados:** sem `AUTOINCREMENT`, um lançamento novo pode
  ganhar o id de um excluído, e o histórico de `caixa_eventos` dos dois se mistura
  (mesmo `alvo_id`).

## O que falta fazer (por sua conta)

1. **Juntar o branch** `caixa-dashboard` (ele já traz o `site-no-sistema-fase-1`).
2. **Aplicar as migrações** `0007_caixa.sql` (caixa) e `0008_tipo_laudo_completo.sql`
   (tipo Laudo completo, que veio do merge) nos bancos da Cloudflare:

```powershell
npx wrangler d1 migrations apply atraseven-sistema --remote
```

```powershell
npx wrangler d1 migrations apply atraseven-sistema-preview --remote --env preview
```

## Como conferir

```powershell
cd "C:\Users\gusta\Documents\Projetos pessoais\atraseven-site\.superpowers\worktrees\caixa-dashboard"
git log --oneline -5; npm test; npm run e2e
```

Antes do `npm run e2e`, confira que nada está na porta 8799
(`netstat -ano | findstr :8799`; se houver, `taskkill /PID <pid> /T /F`).

## Detalhes vistos na última conferência (para uma próxima rodada)

- Depois de um 409 `saldo_mudou` ou `lancamento_mudou`, a tela mostra o aviso mas não recarrega a faixa do dia ou o formulário; é preciso recarregar a página para ver o valor novo.
- No PATCH, editar só a descrição de um lançamento a vencer bem na hora de uma baixa responde `ja_pago` com o texto "Estorne antes…"; salvar de novo resolve.
- O Enter na busca de cliente escolhe o primeiro achado, que pode ser de um texto anterior (a busca espera 300 ms).
- O botão "Reabrir o dia" não trava enquanto envia (o servidor já barra o segundo pedido com 409).
- Vale conferir uma vez no preview que abrir o dia grava um só evento com o id certo do dia (`changes()` e `last_insert_rowid()` foram provados no D1 local).
