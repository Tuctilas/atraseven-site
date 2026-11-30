# Escritório no celular — ATRA SEVEN

**Data:** 2026-11-29
**Status:** aprovada em 2026-11-29 (falta o plano de implementação)
**Repositório:** `Tuctilas/atraseven-site` (**público**: nada de dado real ou segredo no repositório)

## 1. Objetivo

Deixar o app do escritório (`/sistema`, sessão `escritorio`) confortável de
usar no celular, sem mudar o que ele faz. Hoje o celular já entra (nada
bloqueia o aparelho), mas abaixo de 800 px o menu vira uma barra de links que
quebra em várias linhas, as tabelas rolam para o lado e, em Tablets e
Usuários, a coluna de liberações empilha todas as caixas de marcar dentro de
cada linha, deixando a tabela alta e larga.

### Critérios de sucesso

- Num celular (375 px de largura), todas as telas do escritório abrem sem
  rolagem horizontal da página.
- O menu ocupa uma barra fina no topo; o ☰ abre todos os itens, o nome da
  pessoa, o tema, "Sair" e "Sair de todos os computadores".
- Em Tablets e Usuários, a linha mostra só um botão-resumo das liberações;
  tocar nele abre uma folha que sobe do rodapé com as caixas de marcar. Isso
  vale também no PC (lá a folha aparece como janela no centro).
- As caixas continuam salvando na hora e voltando ao valor anterior se der erro.
- No PC (acima de 800 px), menu lateral, tabelas e impressão ficam como hoje,
  exceto a coluna de liberações, que passa a ser o botão-resumo.

### Fora do escopo

- O app do tablet (`sistema/js/telas/`), que já é feito para toque.
- O site institucional.
- Qualquer mudança de API, banco ou permissão.

## 2. Menu no celular (até 800 px)

**Arquivos:** `sistema/js/escritorio/app.js`, `sistema/css/escritorio.css`.

- Em `AppEscritorio`, um estado `menuAberto` (começa `false`).
- Uma barra nova, `.e-barra-celular` (só visível até 800 px, fixa no topo,
  `position: sticky`): logo + nome da seção atual (o rótulo do `MENU` da
  `secao`) + botão ☰ (`aria-expanded`, `aria-controls` da `<nav>`, rótulo
  "Abrir menu"/"Fechar menu"). Quando há relatórios não vistos, o selo com o
  número aparece no botão ☰.
- A `<nav class="e-menu">` continua a mesma. Até 800 px ela fica escondida e,
  com `menuAberto`, aparece como gaveta descendo da barra (lista em coluna,
  largura toda, com o rodapé do menu no fim) sobre um fundo escurecido.
- A gaveta fecha: ao tocar num item (troca de rota, `hashchange`), ao tocar no
  fundo e com Esc. Ao fechar, o foco volta para o ☰.
- Acima de 800 px a barra some e o menu lateral é o de hoje; o estado
  `menuAberto` não tem efeito.
- O bloco `@media (max-width: 800px)` atual que transforma o menu em barra de
  links é substituído por este.
- Itens futuros do menu (ex.: Dashboard e Caixa do spec
  `2026-11-29-caixa-dashboard-design.md`) entram na mesma lista sem mudança
  nesta estrutura.

## 3. Folha de baixo para as liberações

**Arquivos:** `sistema/js/escritorio/ui.js` (componente),
`sistema/js/escritorio/cadastros.js` (uso), `sistema/js/escritorio/regras.js`
(texto do resumo), `sistema/css/escritorio.css`.

### Componente `FolhaDeBaixo`

```
FolhaDeBaixo({ aberta, titulo, aoFechar, children })
```

- Usa `<dialog>` nativo com `showModal()` quando `aberta` vira `true` e
  `close()` quando vira `false`: foco preso, Esc e fundo (`::backdrop`) vêm do
  navegador.
- O evento `close` do diálogo (Esc) e o toque no fundo chamam `aoFechar`.
- Conteúdo: título (`h2`), `children` e o botão "Pronto" (fecha).
- CSS: até 800 px, preso ao rodapé (`margin: auto 0 0`, largura toda, cantos
  de cima arredondados, `max-height: 85vh` com rolagem interna, respeitando
  `env(safe-area-inset-bottom)`); acima de 800 px, janela no centro com
  largura de até 420 px.
- Dentro da folha, cada caixa de marcar é uma linha inteira tocável (mín. 48 px
  de altura, caixa de 22 px).

### Botão-resumo na linha

- `PermissoesDoTablet` e `ModulosDoUsuario` deixam de desenhar as caixas na
  célula. Cada um desenha um botão `.botao.botao-pequeno` com o resumo e "▾",
  e a `FolhaDeBaixo` com as caixas.
- O estado das caixas (`valores` / `marcados`), o salvar na hora e a volta ao
  valor anterior em caso de erro continuam dentro desses componentes, como
  hoje. O botão-resumo lê o mesmo estado, então atualiza logo ao marcar.
- Títulos da folha: "O que o {nome do tablet} pode fazer" e
  "O que {nome da pessoa} pode ver".
- Texto do resumo (função pura `resumoDeLiberacoes(marcados, opcoes)` em
  `regras.js`, onde `opcoes` é a lista `[{ chave, rotulo }]` na ordem da tela):
  - nada marcado → "Nada liberado";
  - tudo marcado → "Tudo liberado";
  - só 1 marcado (e não é tudo) → o rótulo dele (ex.: "Só Relatórios");
  - os demais casos → "{n} de {total} liberados" (ex.: "2 de 3 liberados").
  Os rótulos do tablet são longos ("Cadastrar equipamentos"): por isso só um
  nome cabe no botão.
- `PERMISSOES` (tablets) passa a ser lista de `{ chave, rotulo }`, igual a
  `MODULOS`, para usar a mesma função.
- Admin continua mostrando "Tudo (admin)" sem botão; tablet revogado, "—".

## 4. Tabelas viram cartões (até 800 px)

**Arquivos:** os que desenham `.e-tabela` em `sistema/js/escritorio/`
(`cadastros.js`, `clientes.js`, `relatorio.js`, `relatorios.js`, `site.js`,
`tipos.js`) e `sistema/css/escritorio.css`.

- Cada `<td>` ganha `data-rotulo="{texto do th}"`. Coluna de ações (`th`
  vazio) não recebe rótulo.
- CSS até 800 px, dentro de `@media screen and (max-width: 800px)`:
  - `thead` escondido visualmente (fica para leitores de tela);
  - cada `tr` vira um cartão (borda, raio, fundo `--superficie`, espaçamento);
  - cada `td` vira uma linha "rótulo : valor", com `td::before {
    content: attr(data-rotulo) }` em letra pequena e maiúscula;
  - a primeira célula fica em destaque (maior, sem rótulo);
  - a célula `.e-acoes-linha` vai para o pé do cartão, com os botões quebrando
    em linhas e alinhados à esquerda;
  - `tfoot` (totais de horas) vira a última linha, também em cartão;
  - as larguras fixas de `.e-checklist` só valem acima de 800 px.
- O link que abre o item (OS, cliente, equipamento) fica na primeira célula,
  como hoje; no cartão ele é o título em destaque. O cartão inteiro não vira
  link.
- O destaque de "não visto" (`.e-nao-visto`) passa para o cartão (fundo
  `--nao-visto` no `tr`).
- A regra antiga `.e-tabela { display: block; overflow-x: auto; }` sai.
- Impressão (`@media print`) não muda: lá continua tabela.

## 5. Ajustes menores no celular (até 800 px)

- `.e-titulo`: 40 px → 30 px.
- `.e-filtros`: uma coluna; botões dos filtros podem quebrar linha.
- `.e-acoes` do topo: botões com largura toda.
- `.e-ampliada` e `.e-barra-publicar`: conferir que cabem em 375 px
  (só ajustar se quebrarem).

## 6. Testes

- **Unitário** (`test/sistema/escritorio.test.js`): `resumoDeLiberacoes` nos
  quatro casos (nada, tudo, só 1, vários sem ser tudo), mais o caso de lista
  com uma opção só (1 marcado = "Tudo liberado").
- **E2E** (`e2e/`, Playwright no Edge): novo teste com viewport 375×812
  logado como admin: abre o ☰, vai em Tablets, confere que a página não tem
  rolagem horizontal (`scrollWidth <= clientWidth`), abre a folha de um
  tablet, desmarca uma caixa, fecha com "Pronto" e confere que o resumo mudou
  e que, ao recarregar, o valor ficou salvo. O mesmo em Usuários para um
  usuário da equipe.
- Os testes existentes (`npm test`, `npm run e2e`) continuam passando; os que
  procuram as caixas de marcar direto na tabela passam a abrir a folha antes
  (hoje: `e2e/site.spec.mjs`, a caixa "Site" na linha de
  `equipe@atraseven.local`).
- **Conferência visual** no navegador com 375 px e 1280 px, nos temas claro e
  escuro, em Relatórios, um relatório, Clientes, Tablets e Usuários.
