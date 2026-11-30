# Caixa e dashboard da empresa — ATRA SEVEN

**Data:** 2026-11-29
**Status:** aprovada em 2026-11-29 (falta o plano de implementação)
**Repositório:** `Tuctilas/atraseven-site` (**público**: nada de dado real ou segredo no repositório)
**Complementa:** `2026-11-28-site-dentro-do-sistema-design.md`

## 1. Objetivo

Dar ao **admin** um controle de caixa completo dentro do sistema (`/sistema`,
app do escritório): entradas, saídas, contas a vencer, abertura e fechamento
do caixa por dia, com conferência do dinheiro. E um **dashboard** com a saúde
financeira da empresa. Os lançamentos podem ser ligados a um cliente do
cadastro (nome e CNPJ), mas o caixa só **lê** os clientes: nenhuma outra tela
mostra nada do caixa.

### Critérios de sucesso

- Só o admin vê os itens **Dashboard** e **Caixa** no menu. Qualquer rota
  `/api/caixa/*` chamada pela equipe (mesmo com todos os módulos) ou por um
  tablet responde 403.
- O admin abre o dia informando o dinheiro contado, lança entradas e saídas
  (pagas ou a vencer), dá baixa, fecha o dia e vê a diferença entre o
  esperado e o contado.
- O que foi pago num dia fechado não muda sem reabrir o dia, e a reabertura
  fica registrada.
- O dashboard mostra o saldo, o resultado do período, o que vence e o que
  está vencido, os gráficos do caixa e os números por cliente.
- Clientes, Relatórios, o tablet e a tela Usuários continuam iguais.

## 2. Decisões

| Item | Decisão |
|---|---|
| Acesso | **Só o admin, sempre.** Rotas com o papel `["admin"]` (como Usuários). **Não** é um módulo `mod:`: a tela Usuários não ganha caixinha nova e ninguém da equipe pode receber o acesso |
| Onde fica o dinheiro | **Um caixa só**: um saldo único. A forma de pagamento (dinheiro, Pix, cartão, boleto, transferência, outro) é só informação |
| Tipo de controle | Completo: entradas e saídas, situação `a_vencer` ou `pago`, e abertura e fechamento por dia |
| Clientes | O lançamento pode ter `cliente_id`. O caixa lê nome e CNPJ do cadastro e nunca grava em `clientes` |
| Valores | Sempre em **centavos inteiros** no banco e na API |
| Gráficos | SVG feito em Preact, sem biblioteca nova. Sem `style=` inline (a CSP do `/sistema` não tem `'unsafe-inline'` em `style-src`): as cores vêm de classes e variáveis do `sistema.css`, que já trata o modo escuro |
| Fora do escopo | Várias contas ou bancos, transferências, contas que se repetem todo mês, conciliação bancária, nota fiscal, ligar o lançamento a um relatório, exportar para planilha |

## 3. Dados — migração `0007_caixa.sql`

```sql
CREATE TABLE caixa_categorias (
  id        INTEGER PRIMARY KEY,
  nome      TEXT NOT NULL,
  tipo      TEXT NOT NULL CHECK (tipo IN ('entrada', 'saida')),
  ativo     INTEGER NOT NULL DEFAULT 1,
  criado_em TEXT NOT NULL,
  UNIQUE (tipo, nome COLLATE NOCASE)
);

CREATE TABLE caixa_dias (
  id               INTEGER PRIMARY KEY,
  data             TEXT NOT NULL UNIQUE,      -- AAAA-MM-DD (horário de Brasília)
  abertura_esperado INTEGER NOT NULL,         -- centavos: saldo calculado na hora de abrir
  abertura_contado INTEGER NOT NULL,          -- centavos: o que o admin contou
  aberto_por       INTEGER NOT NULL REFERENCES usuarios_escritorio(id),
  aberto_em        TEXT NOT NULL,
  fechamento_esperado INTEGER,                -- centavos: saldo calculado na hora de fechar
  fechamento_contado  INTEGER,                -- centavos
  fechado_por      INTEGER REFERENCES usuarios_escritorio(id),
  fechado_em       TEXT,
  reaberturas      INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE caixa_lancamentos (
  id             INTEGER PRIMARY KEY,
  tipo           TEXT NOT NULL CHECK (tipo IN ('entrada', 'saida')),
  descricao      TEXT NOT NULL,
  valor          INTEGER NOT NULL CHECK (valor > 0),   -- centavos
  categoria_id   INTEGER NOT NULL REFERENCES caixa_categorias(id),
  cliente_id     INTEGER REFERENCES clientes(id),
  forma          TEXT CHECK (forma IS NULL OR forma IN ('dinheiro', 'pix', 'cartao', 'boleto', 'transferencia', 'outro')),
  vencimento     TEXT NOT NULL,                        -- AAAA-MM-DD
  situacao       TEXT NOT NULL CHECK (situacao IN ('a_vencer', 'pago')),
  pago_em        TEXT,                                 -- AAAA-MM-DD do dia de caixa em que foi pago
  dia_id         INTEGER REFERENCES caixa_dias(id),    -- o dia de caixa da baixa
  observacao     TEXT,
  criado_por     INTEGER NOT NULL REFERENCES usuarios_escritorio(id),
  criado_em      TEXT NOT NULL,
  atualizado_em  TEXT NOT NULL,
  CHECK ((situacao = 'pago') = (pago_em IS NOT NULL AND dia_id IS NOT NULL))
);

CREATE INDEX idx_caixa_lanc_vencimento ON caixa_lancamentos (vencimento);
CREATE INDEX idx_caixa_lanc_pago_em ON caixa_lancamentos (pago_em);
CREATE INDEX idx_caixa_lanc_cliente ON caixa_lancamentos (cliente_id);

CREATE TABLE caixa_eventos (
  id         INTEGER PRIMARY KEY,
  alvo       TEXT NOT NULL CHECK (alvo IN ('lancamento', 'dia')),
  alvo_id    INTEGER NOT NULL,
  acao       TEXT NOT NULL,      -- criado, editado, baixa, estorno, excluido, aberto, fechado, reaberto
  detalhe    TEXT,               -- ex.: "R$ 150,00 → R$ 180,00"
  usuario_id INTEGER NOT NULL REFERENCES usuarios_escritorio(id),
  criado_em  TEXT NOT NULL
);
```

A migração já cria as categorias iniciais: **entrada**: Ajuste de caixa,
Serviço/Manutenção, Venda de peças, Outras entradas; **saída**: Ajuste de
caixa, Peças e material, Salários, Aluguel, Impostos, Contas (luz, água,
internet), Outras saídas.

**Ajuste de caixa** serve para o saldo inicial e para acertar a diferença da
abertura: o saldo do sistema só conta os lançamentos, então no primeiro dia
(ou depois de uma sobra ou falta) o dinheiro contado não bate. Ao abrir o dia
com diferença, a faixa do dia oferece **Lançar ajuste de R$ X**, que cria um
lançamento pago (entrada se sobrou, saída se faltou) nessa categoria.

"Hoje" é a data no horário de Brasília (`America/Sao_Paulo`), calculada no
servidor.

## 4. Regras

- **Saldo do caixa** = soma de `valor` das entradas pagas − soma das saídas
  pagas (todas as datas).
- **Vencido** = `a_vencer` com `vencimento` antes de hoje. Não é gravado: é
  calculado na leitura.
- **Abrir o dia**: só se não houver dia aberto e ainda não houver registro para
  hoje. Grava `abertura_esperado` (o saldo naquele momento) e
  `abertura_contado` (informado). Se der diferença, a tela mostra, mas não
  bloqueia.
- **Dia anterior esquecido aberto**: se o dia aberto não for o de hoje, não dá
  para abrir hoje nem dar baixa (409 `dia_anterior_aberto`). A faixa do dia
  avisa ("O caixa de 27/11 ficou aberto") e oferece **Fechar o dia** para
  aquela data.
- **Dar baixa** (`a_vencer` → `pago`), ou criar um lançamento já pago, exige o
  dia de hoje aberto. Grava `pago_em` = hoje e `dia_id` = o dia aberto.
- **Fechar o dia**: grava `fechamento_esperado` (o saldo naquele momento),
  `fechamento_contado` (informado), quem fechou e quando. A resposta traz a
  diferença (contado − esperado).
- **Dia fechado trava**: um lançamento com `dia_id` de um dia fechado não pode
  ser editado, estornado nem excluído (409 `dia_fechado`).
- **Reabrir um dia**: só o dia mais recente, só se estiver fechado, e só se
  nenhum outro dia estiver aberto. Limpa os campos de fechamento, soma 1 em
  `reaberturas` e registra em `caixa_eventos`.
- **Lançamento `a_vencer`**: pode ser editado e excluído livremente.
- **Lançamento `pago`** (com o dia aberto): pode editar descrição, categoria,
  cliente, forma e observação. Para mudar o valor ou o tipo, ou para excluir,
  é preciso **estornar** antes (volta para `a_vencer`, limpa `pago_em` e
  `dia_id`). Senão, 409 `ja_pago`.
- **Categoria**: o tipo precisa ser o mesmo do lançamento. Categoria inativa
  não aparece para novos lançamentos, mas continua nos antigos. Não há como
  apagar uma categoria: só desativar.
- Toda criação, edição, baixa, estorno, exclusão, abertura, fechamento e
  reabertura grava uma linha em `caixa_eventos`.

As contas puras (saldo, vencido, diferença, validação de centavos, "hoje" em
Brasília) ficam em `servidor/caixa-regras.js`, sem banco.

## 5. API — `servidor/rotas/caixa.js` (todas `["admin"]`)

| Método e rota | O que faz |
|---|---|
| `GET /api/caixa/lancamentos?de=&ate=&tipo=&situacao=&categoria=&cliente=&pagina=` | Lista com os filtros. O período vale para o `vencimento` (ou o `pago_em`, se o lançamento estiver pago). `situacao` aceita `pago`, `a_vencer` e `vencido`. Traz `cliente_nome`, `cliente_cnpj`, `categoria_nome` e os totais do filtro |
| `POST /api/caixa/lancamentos` | Cria. `pago: true` exige o dia aberto |
| `PATCH /api/caixa/lancamentos/:id` | Edita, seguindo as regras da seção 4 |
| `DELETE /api/caixa/lancamentos/:id` | Exclui (só `a_vencer`) |
| `POST /api/caixa/lancamentos/:id/baixa` | `a_vencer` → `pago` |
| `POST /api/caixa/lancamentos/:id/estorno` | `pago` → `a_vencer` (o dia da baixa precisa estar aberto) |
| `GET /api/caixa/dia` | O dia de hoje (ou o último aberto) e o saldo atual |
| `POST /api/caixa/dia/abrir` | `{ contado }` |
| `POST /api/caixa/dia/fechar` | `{ contado }` → traz o esperado e a diferença |
| `GET /api/caixa/dias?pagina=` | Histórico de dias |
| `POST /api/caixa/dias/:id/reabrir` | Reabre o dia mais recente |
| `GET /api/caixa/categorias` | Todas, inclusive as inativas |
| `POST /api/caixa/categorias` / `PATCH /api/caixa/categorias/:id` | Cria / renomeia ou ativa e desativa |
| `GET /api/caixa/dashboard?de=&ate=` | Os totais do painel (seção 6), calculados em SQL |

Validação com os utilitários de `validar.js` (`texto`, `numero` com
`inteiro: true` e `min: 1`, `max: 1_000_000_000` centavos, `opcao`,
`dataIso`). O cliente informado precisa existir (400 com `campos.cliente_id`).

**Erros:** 400 com `campos` (valor inválido, categoria de outro tipo, data
inválida, cliente inexistente). 409 com `codigo`: `sem_dia_aberto`,
`dia_ja_aberto`, `dia_ja_fechado` (o caixa de hoje já foi fechado: reabra),
`dia_anterior_aberto`, `dia_fechado`, `ja_pago`, `nao_pago`,
`nao_e_o_ultimo_dia`, `categoria_repetida` (mesmo nome no mesmo tipo).
404 para id que não existe.

## 6. Dashboard — o que `GET /api/caixa/dashboard` devolve

- `saldo`: o saldo do caixa agora.
- `periodo`: `{ entradas, saidas, resultado }` pagos entre `de` e `ate`
  (padrão: o mês atual).
- `a_receber` e `a_pagar`: `{ vencido, ate_7_dias, ate_30_dias }`, somados
  pelo vencimento.
- `meses`: os últimos 12 meses (até o mês de `ate`), cada um com
  `{ mes: "AAAA-MM", entradas, saidas }` pagos.
- `saidas_por_categoria`: `[{ categoria, total }]` no período, do maior para o
  menor.
- `top_clientes`: os 10 com mais entradas pagas no período
  `[{ cliente_id, nome, cnpj, total }]`.
- `clientes_em_aberto`: os clientes com entradas `a_vencer`
  `[{ cliente_id, nome, cnpj, total, vencimento_mais_antigo }]`, com o
  vencimento mais antigo primeiro.

## 7. Telas — escritório

**Menu:** **Dashboard** e **Caixa** entram depois de Relatórios. Em
`escritorio/regras.js` essas telas ficam **fora** de `MODULO_DA_TELA`, e por
isso só o admin abre (é a regra que já existe: "tela que não está aqui fica só
com o admin"). A tela inicial do admin continua sendo Relatórios.

**Caixa** (`sistema/js/escritorio/caixa.js`)
- Faixa do dia: "Caixa aberto desde 08:12 · saldo R$ X" com **Fechar o dia**,
  ou "Caixa fechado" com **Abrir o dia**. Os dois pedem o valor contado. Ao
  fechar, mostra o esperado, o contado e a diferença (sobra ou falta).
- **+ Entrada** e **+ Saída**: formulário com descrição, valor
  ("1.234,56"), categoria (só as do tipo e ativas), cliente (busca pelo nome
  ou CNPJ em `/api/clientes`), forma, vencimento (padrão: hoje), "Já pago" e
  observação. "Já pago" fica desligado sem o dia aberto, com o motivo ao lado.
- Lista com filtros (período, que por padrão é o mês atual; tipo; situação;
  categoria; cliente), totais filtrados no rodapé e as ações dar baixa,
  editar, estornar e excluir, que só aparecem quando podem ser usadas. Vencido
  ganha destaque.
- Aba **Dias**: o histórico (data, abertura, fechamento, esperado, contado,
  diferença, reaberturas) e **Reabrir** no mais recente.
- Aba **Categorias**: criar, renomear, ativar e desativar.

**Dashboard** (`sistema/js/escritorio/dashboard.js`)
- Seletor de mês (padrão: o atual).
- Cartões: saldo atual · entradas · saídas · resultado do período · a receber
  e a pagar (7 e 30 dias) · vencido (em destaque).
- Gráfico 1 (SVG): barras de entradas × saídas nos 12 meses, com a linha do
  resultado. Dica (`<title>`) com os valores de cada barra.
- Gráfico 2 (SVG): barras horizontais de saídas por categoria no período.
- Tabelas: os 10 clientes com mais receita e os clientes com valor em aberto.
- Sem dados: um aviso simples ("Nenhum lançamento neste período").

Os rótulos, a conversão "1.234,56" ↔ centavos e a escala dos gráficos ficam em
`sistema/js/escritorio/caixa-regras.js` (sem DOM, testável). A formatação em
reais ("R$ 1.234,56", com espaço comum) é feita à mão, igual no servidor
(`servidor/caixa-regras.js`, para o detalhe dos eventos) e na tela: assim o
texto não depende do `Intl` de cada navegador e os testes conferem o texto
exato.

## 8. Segurança

- Todas as rotas `/api/caixa/*` com `["admin"]`. O papel é conferido no
  servidor a cada requisição (`app.js`), e o menu escondido é só conforto.
- Nenhuma rota que não seja do caixa lê as tabelas `caixa_*`. Clientes,
  relatórios e tablet não mudam.
- Valores sempre inteiros em centavos. Nada de `REAL` para dinheiro.
- Nenhum dado de lançamento vai para o log (`respostaErro` já só registra o
  tipo do erro).
- A escrita continua protegida pela checagem de `Origin` e pelo cookie
  `SameSite=Strict` que já existem.

## 9. Testes

- `test/caixa-regras.test.js`: saldo, vencido, diferença, centavos e "hoje"
  em Brasília (virada do dia às 00:00 de Brasília, não em UTC).
- `test/caixa-categorias.test.js`, `test/caixa-dias.test.js`,
  `test/caixa-lancamentos.test.js` e `test/caixa-dashboard.test.js`
  (Vitest + D1 de teste, como os outros): criar, baixa,
  estorno, excluir; abrir e fechar com diferença; a trava `dia_fechado`;
  reabrir só o último; categoria do tipo errado; cliente inexistente; os
  totais do dashboard com dados conhecidos.
- Matriz de permissões: a equipe com **todos** os módulos e o tablet levam
  403 em **todas** as rotas `/api/caixa/*`. Sem sessão, 401.
- `test/sistema/caixa.test.js`: conversão "1.234,56" ↔ centavos, escala do
  gráfico, e `podeAbrir("caixa"/"dashboard")` verdadeiro só para o admin.
- E2E (`e2e/caixa.spec.mjs`): o admin abre o dia, lança uma entrada paga para
  um cliente, fecha o dia e vê o valor no dashboard. Uma pessoa da equipe não
  vê os itens no menu e, pelo endereço, vê "Sem permissão".

## 10. Documentação e publicação

- `docs/sistema-api.md`: a seção Caixa com as rotas, os erros e os códigos.
- `README.md`: o módulo e o comando da migração 0007.
- `public/` é montado com `npm run build` e comitado, como sempre. A migração
  remota (`wrangler d1 migrations apply atraseven-sistema --remote`) quem roda
  é o usuário.
