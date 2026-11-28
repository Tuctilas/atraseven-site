# Sistema de Relatórios de Manutenção — ATRA SEVEN

**Data:** 2026-11-27
**Status:** desenho aprovado, aguardando revisão da spec
**Repositório:** `Tuctilas/atraseven-site` (mesmo repositório do site institucional — **público**)

## 1. Objetivo

Substituir o processo atual (fotos e texto soltos pelo WhatsApp, montados à mão
pelo escritório) por um sistema em que a equipe do galpão monta o relatório de
manutenção de cada redutor num tablet Android e o escritório recebe, consulta,
busca e acompanha esses relatórios num PC com Windows.

O relatório é de **uso interno** (orçamento, controle e histórico). Ele não é
enviado ao cliente final.

### Critérios de sucesso

- Um técnico abre um relatório no tablet, outro técnico continua de outro
  tablet, e alguém envia ao escritório — sem perder nada no caminho.
- O escritório encontra qualquer relatório por cliente, OS, técnico, período
  ou texto, e vê o histórico de manutenções de um equipamento.
- O escritório edita os checklists por tipo de redutor sem precisar de
  programador.
- Custo de hospedagem: **R$ 0/mês**.

## 2. Contexto e restrições

| Item | Decisão |
|---|---|
| Usuários do galpão | Tablets Android **compartilhados**; o técnico só escolhe o nome (sem senha) |
| Usuários do escritório | PCs Windows, navegador |
| Internet | Sempre há sinal (galpão e in loco). Modo offline completo **não** é requisito |
| Quem abre o relatório | O próprio galpão |
| Relatório | Preenchido ao longo de dias, por um ou mais técnicos |
| Checklist | Varia por **tipo de redutor**; mantido pelo escritório numa tela |
| Cadastros | Clientes → equipamentos → relatórios (histórico por equipamento) |
| Escritório faz | Ver, buscar, marcar status, imprimir/salvar PDF |
| Volume de fotos | Baixo |
| Custo | Zero — planos gratuitos da Cloudflare (mesma conta do site) |

## 3. Abordagem escolhida

**PWA (app web responsivo) dentro do site, com back-end em Cloudflare Pages
Functions + D1 + R2.**

Alternativas descartadas:

- **PWA + API Express do Render (existente):** o plano gratuito dorme (30–60 s
  na primeira requisição) e não tem banco gratuito permanente; JSON no R2 não
  suporta vários técnicos editando ao mesmo tempo.
- **App Android nativo + painel web:** dois sistemas para manter, distribuição
  por APK/loja e bem mais tempo; a vantagem principal (offline) não é
  necessária.

## 4. Arquitetura

### 4.1 Estrutura no repositório

```
atraseven-site/
├── (site atual — intocado)
├── sistema/                     ← front-end do sistema
│   ├── index.html               ← app único (SPA), rotas por hash (#/...)
│   ├── css/sistema.css
│   ├── js/                      ← componentes e telas (ES modules)
│   ├── vendor/                  ← Preact + htm, arquivos baixados no repo
│   ├── manifest.webmanifest     ← "Adicionar à tela inicial"
│   ├── sw.js                    ← service worker: cache só dos arquivos estáticos
│   └── icones/                  ← engrenagem da marca (192/512 px, maskable)
├── functions/api/               ← back-end: Pages Functions (rotas /api/...)
│   ├── _middleware.js           ← autenticação, Origin, erros em JSON
│   └── ...                      ← um arquivo por recurso
├── migrations/                  ← SQL do D1, numerado (0001_inicial.sql, ...)
├── scripts/criar-usuario.mjs    ← gera o SQL do primeiro usuário do escritório
├── test/                        ← testes da API (Vitest) e E2E (Playwright)
└── build.mjs                    ← passa a copiar sistema/ → public/sistema/
```

- `build.mjs` continua com lista de permissão: `sistema/` entra como diretório
  explícito. `functions/`, `migrations/`, `scripts/` e `test/` nunca vão para
  `public/`.
- `public/` continua comitada (o Pages não roda build). `functions/` fica na
  raiz do projeto, onde o Pages a detecta.
- O `wrangler.toml` continua no **formato de Pages** (`pages_build_output_dir`)
  e ganha os bindings `[[d1_databases]]` (binding `DB`) e `[[r2_buckets]]`
  (binding `FOTOS`). Não converter para o formato de Worker (`[assets]`) — o
  aviso do README continua valendo.

### 4.2 Componentes

| Componente | Tecnologia | Responsabilidade |
|---|---|---|
| Front-end | Preact + htm (sem build, sem CDN) | Telas do tablet e do escritório, fila de salvamento local, compressão de fotos |
| API | Cloudflare Pages Functions | Autenticação, regras de negócio, validação, acesso ao D1 e R2 |
| Banco | Cloudflare D1 (SQLite) | Cadastros, relatórios, sessões, eventos |
| Arquivos | Cloudflare R2, bucket **novo e privado** `atraseven-sistema` | Fotos dos relatórios (nunca públicas) |
| Backup | D1 Time Travel | Restauração do banco a um ponto no tempo |

- Endereço: `https://www.atraseven.com.br/sistema` (tablet e PC usam o mesmo).
- O bucket de fotos do site (público) **não** é usado pelo sistema.
- Fontes carregadas do Google Fonts, como no site (já permitido pela CSP).

### 4.3 Acesso e identificação

**Escritório:** e-mail + senha.
- Senha com hash PBKDF2-SHA256 (WebCrypto, 100 000 iterações, salt por usuário).
- Sessão: token aleatório de 32 bytes no cookie `HttpOnly; Secure;
  SameSite=Strict; Path=/`; no banco só o SHA-256 do token.
- Expira após 8 h sem uso (renovada a cada requisição).
- O primeiro usuário é criado por `scripts/criar-usuario.mjs` (gera o SQL com o
  hash) e aplicado com `wrangler d1 execute`. Os demais são criados pela tela
  de usuários.

**Tablet:** autorizado uma vez por dispositivo.
1. No escritório, *Cadastros → Tablets → Autorizar tablet* gera um **código de
   6 dígitos** válido por **10 minutos**, de uso único.
2. No tablet, a tela *Ativar tablet* recebe o código e o servidor devolve uma
   credencial de tablet (mesmo esquema de cookie, hoje vale 90 dias sem uso,
   renovada a cada uso, conforme a auditoria de segurança de 2026-11-28).
3. O escritório vê a lista de tablets (nome, último uso) e pode **revogar**.

**Técnico:** no tablet autorizado, toca no próprio nome na tela *Quem é você?*.
- É identificação, não autenticação (decisão do cliente): a segurança vem do
  tablet autorizado.
- O front envia o técnico escolhido no cabeçalho `X-Tecnico` em toda
  requisição que altera dados; o servidor confere que o técnico existe e está
  ativo e grava o `tecnico_id` em cada alteração.
- Após **10 minutos sem toque**, o app volta para *Quem é você?*.

### 4.4 Permissões por papel

| Ação | Tablet (técnico) | Escritório |
|---|---|---|
| Criar relatório | ✔ | — |
| Editar relatório *em andamento* (identificação, checklist, fotos, peças, horas) | ✔ | — |
| Excluir foto/peça/hora de relatório *em andamento* | ✔ | — |
| Enviar relatório ao escritório | ✔ | — |
| Ver relatórios e histórico de equipamentos | ✔ | ✔ |
| Cadastrar/editar clientes e equipamentos | ✔ | ✔ |
| Marcar status (Recebido, Orçado) e Reabrir | — | ✔ |
| Técnicos, tipos de redutor e checklists, tablets, usuários do escritório | — | ✔ |

Nenhum papel exclui relatórios, clientes ou equipamentos (técnicos, tipos e
itens de checklist são **desativados**, não apagados).

## 5. Dados

### 5.1 Tabelas

Todas as tabelas têm `id` (INTEGER PK) e `criado_em` (ISO-8601 UTC) salvo
quando indicado o contrário.

**Cadastros**
- `clientes`: `nome` (obrigatório), `cnpj`, `cidade`, `contato`, `atualizado_em`
- `equipamentos`: `cliente_id`, `tipo_id`, `fabricante`, `modelo`,
  `numero_serie`, `tag`, `observacoes`, `atualizado_em`
- `tipos_redutor`: `nome` (único), `ativo`
- `itens_checklist`: `tipo_id`, `secao`, `ordem`, `rotulo`, `formato`
  (`estado` | `medida` | `texto`), `unidade` (só `medida`), `referencia`
  (texto livre opcional, ex.: "0,10–0,25"), `ativo`
- `tecnicos`: `nome`, `ativo`
- `usuarios_escritorio`: `nome`, `email` (único), `senha_hash`, `senha_salt`, `ativo`
- `tablets`: `nome`, `ultimo_uso_em`, `revogado_em`
- `codigos_ativacao`: `nome` (nome que o tablet vai receber), `codigo_hash`,
  `expira_em`, `usado_em`, `tentativas_erradas`
- `sessoes`: `tipo` (`escritorio` | `tablet`), `ref_id`, `token_hash`, `expira_em`
- `tentativas`: `chave` (ex.: `login-ip:<ip>`, `login-email:<email>`,
  `ativar-ip:<ip>`), `janela_inicio`, `contagem` (sem `id` nem `criado_em`)

**Relatório**
- `relatorios`: `id_local`, `numero_os`, `equipamento_id`, `tipo_id` (tipo no
  momento da criação), `defeito_relatado`, `observacoes`, `status`,
  `criado_por` (técnico), `atualizado_por`, `atualizado_em`, `enviado_por`,
  `enviado_em`, `visto_escritorio_em`
- `relatorio_itens`: `relatorio_id`, `secao`, `ordem`, `rotulo`, `formato`,
  `unidade`, `referencia` (copiados do modelo), `valor_estado`
  (`ok` | `atencao` | `substituir` | `na`), `valor_numero`, `valor_texto`,
  `observacao`, `atualizado_por`, `atualizado_em`
- `fotos`: `relatorio_id`, `id_local`, `r2_chave`, `mime`, `etapa` (`chegada` |
  `desmontagem` | `dano` | `montagem` | `outro`), `legenda`, `bytes`, `enviado_por`
- `pecas`: `relatorio_id`, `id_local`, `descricao`, `quantidade`, `situacao`
  (`trocada` | `necessaria`), `atualizado_por`, `atualizado_em`
- `horas`: `relatorio_id`, `id_local`, `tecnico_id`, `data`, `horas` (decimal,
  passo 0,25), `atividade`
- `eventos`: `relatorio_id`, `ator_tipo` (`tecnico` | `escritorio`),
  `ator_id`, `acao` (`criado` | `enviado` | `status` | `reaberto`), `detalhe`

`id_local` é o identificador que o tablet gera ao criar o registro (único
quando presente): o reenvio da fila devolve o registro existente em vez de
duplicar.

### 5.2 Regras

- **Cópia do checklist:** ao criar o relatório, os itens **ativos** do tipo do
  equipamento são copiados para `relatorio_itens`. Mudanças posteriores no
  modelo não alteram relatórios existentes.
- **Nº da OS** é obrigatório e não é único no banco; ao criar, se já existir
  relatório com a mesma OS, o app avisa ("Já existe o relatório X com esta
  OS") e deixa continuar.
- **Salvamento por campo:** cada resposta, peça, hora ou campo de
  identificação é salvo isoladamente. No mesmo campo vale a última gravação; a
  tela mostra quem preencheu e quando.

### 5.3 Ciclo do relatório

```
em_andamento ──[tablet: Enviar]──► enviado ──► recebido ──► orcado
      ▲                               │           │
      └────────[escritório: Reabrir]──┴───────────┘
```

- **Enviar** (tablet) exige: `numero_os`, `equipamento_id` e **todos** os
  `relatorio_itens` respondidos (`estado` com valor; `medida` com número ou
  observação; `texto` não vazio). Se faltar algo, a API devolve a lista do que
  falta e o app leva o técnico até cada item.
- Depois de enviado, o relatório é **só leitura** para o tablet.
- O escritório avança o status `enviado → recebido → orcado` (só para frente)
  e pode **Reabrir** a partir de `enviado`, `recebido` ou `orcado`, voltando a
  `em_andamento`.
- Toda criação, envio, mudança de status e reabertura gera um `evento`.
- `visto_escritorio_em` é preenchido na primeira vez que o escritório abre um
  relatório enviado; a lista destaca os enviados ainda não vistos.

## 6. API

Todas as rotas em `/api`, JSON (exceto upload e download de foto). Erros sempre
como `{ "erro": "mensagem" }` com o status HTTP adequado, mais `campos`
(validação), `codigo` (situações que o front trata), `status_atual` e
`faltando` quando se aplicam. O contrato completo (formatos de resposta,
códigos de erro, `X-Tecnico`, reenvio com `id_local`) está em
`docs/sistema-api.md`; a lista abaixo é o resumo.

**Sessão**
- `POST /api/escritorio/login` · `POST /api/escritorio/logout`
- `POST /api/tablets/ativar` `{ codigo }`
- `GET /api/sessao` → papel, nome do tablet/usuário

**Tablets e usuários (escritório)**
- `POST /api/tablets/codigo` → `{ codigo, expira_em }`
- `GET /api/tablets` · `POST /api/tablets/:id/revogar`
- `GET|POST /api/usuarios` · `PATCH /api/usuarios/:id`

**Cadastros**
- `GET|POST /api/tecnicos` · `PATCH /api/tecnicos/:id`
- `GET|POST /api/clientes?q=&pagina=` · `GET|PATCH /api/clientes/:id`
- `GET|POST /api/equipamentos?cliente_id=` · `GET|PATCH /api/equipamentos/:id`
- `GET /api/equipamentos/:id/historico` → relatórios do equipamento
- `GET|POST /api/tipos` · `GET|PATCH /api/tipos/:id`
- `POST /api/tipos/:id/itens` · `PATCH /api/itens/:id` · `PUT /api/tipos/:id/ordem`

**Relatórios**
- `GET /api/relatorios?status=&cliente_id=&os=&tecnico_id=&de=&ate=&q=&pagina=`
- `GET /api/relatorios/contagem` → enviados ainda não vistos pelo escritório
- `POST /api/relatorios` `{ equipamento_id, numero_os, defeito_relatado }`
- `GET /api/relatorios/:id` → relatório completo (itens, fotos, peças, horas, eventos)
- `PATCH /api/relatorios/:id` (identificação)
- `PATCH /api/relatorios/:id/itens/:item_id`
- `POST|PATCH|DELETE /api/relatorios/:id/pecas[/:peca_id]`
- `POST|PATCH|DELETE /api/relatorios/:id/horas[/:hora_id]`
- `POST /api/relatorios/:id/fotos` (multipart) · `PATCH|DELETE /api/fotos/:id`
- `GET /api/fotos/:id` → imagem do R2 (exige sessão)
- `POST /api/relatorios/:id/enviar`
- `POST /api/relatorios/:id/status` `{ status }` · `POST /api/relatorios/:id/reabrir`

## 7. Telas

### 7.1 Tablet (galpão)

Alvos de toque de **no mínimo 56 px**, texto base de 18 px, layout para
tablet em retrato e paisagem.

1. **Ativar tablet** (primeira vez): campo de 6 dígitos com teclado numérico.
2. **Quem é você?**: grade de botões com os nomes dos técnicos ativos.
3. **Início**: botão **Novo relatório** e cartões dos relatórios
   *em andamento* (OS, cliente, equipamento, "atualizado por X há 2 h").
   Topo: nome do técnico atual e **Trocar**.
4. **Novo relatório**, em 3 passos:
   1. cliente: busca ou **Novo cliente**;
   2. equipamento: entre os do cliente ou **Novo equipamento** (com tipo);
   3. nº da OS e defeito relatado → **Criar**.
5. **Relatório**, com abas:
   - **Identificação**: OS, equipamento, defeito, observações gerais.
   - **Checklist**: itens por seção; `estado` = 4 botões coloridos (OK verde,
     Atenção amarelo, Substituir vermelho, N.A. cinza) + observação; `medida` =
     teclado numérico com unidade e referência; `texto` = área de texto.
   - **Fotos**: botão que abre a câmera (`<input type="file" accept="image/*"
     capture="environment">`), escolha da etapa, legenda opcional, miniaturas
     com progresso do envio.
   - **Peças e horas**: listas com adicionar/editar/remover.
   - **Enviar**: resumo do que falta; quando completo, **Enviar ao escritório**.
   - Topo: indicador de salvamento ("Salvo ✓" / "Salvando…" / "Sem conexão,
     tentando de novo…") e link **Histórico deste equipamento**.

### 7.2 PC (escritório)

1. **Login**.
2. **Relatórios**: tabela (OS, cliente, equipamento, status, técnico,
   atualizado em) com filtros por status, cliente, OS, técnico, período e
   busca por texto; enviados não vistos destacados e contados no menu.
3. **Ver relatório**: leitura completa, fotos ampliáveis, eventos, botões de
   status e **Reabrir**, e **Imprimir / Salvar PDF** (`window.print()` com folha
   de estilo de impressão própria: cabeçalho com logo, seções, fotos em grade).
4. **Cadastros**:
   - clientes e equipamentos (com histórico do equipamento);
   - técnicos (criar, renomear, desativar);
   - tipos de redutor e **editor de checklist** (criar seção/item, escolher
     formato, unidade e referência, reordenar, desativar);
   - tablets (autorizar com código, ver último uso, revogar);
   - usuários do escritório.

### 7.3 Identidade visual (do site)

| Token | Valor |
|---|---|
| Fundo | `#ffffff`; superfícies `#f5f6f5` / `#eceeec` |
| Primária (ações) | `#168a63`; hover/realce `#2e9e7a`; fundo suave `rgba(22,138,99,0.10)` |
| Texto | `#161a1c`; secundário `#5f6b66` |
| Borda | `rgba(0,0,0,0.10)` |
| Títulos de tela | Bebas Neue (pilha do site: `'Bebas Neue', 'Oswald', 'Arial Narrow', Impact, sans-serif`) |
| Botões e rótulos | Barlow Condensed (`'Barlow Condensed', 'Roboto Condensed', 'Arial Narrow', sans-serif`) |
| Texto corrido | Barlow (`'Barlow', 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif`) |
| Marca | Engrenagem branca sobre quadrado verde arredondado (`favicon.svg`) + "ATRA **SEVEN**" |

Sem o fundo animado do redutor e sem o ruído do site: o foco é leitura e
velocidade. As cores de estado do checklist (amarelo, vermelho, cinza) devem
manter contraste AA sobre branco.

## 8. Tratamento de erros

- **Fila local de salvamento:** toda alteração entra numa fila no
  `localStorage` (por relatório) e só sai quando a API confirma. Em falha de
  rede, a fila é reenviada com espera crescente (1 s, 2 s, 5 s, 10 s, depois a
  cada 30 s) e ao voltar o foco/conexão. Fechar o app não perde a fila.
- **Fotos:** comprimidas no tablet (lado maior 1600 px, JPEG qualidade 0,8,
  ~300 KB). Falha de envio mantém a miniatura com **Tentar de novo**; a foto
  fica em memória/IndexedDB até ser enviada.
- **Sessão inválida** (tablet revogado, sessão do escritório expirada): mensagem
  clara e retorno à tela de entrada correspondente; a fila local é preservada.
- **Relatório enviado enquanto alguém editava:** a API recusa a alteração com
  409 e o app mostra "Este relatório já foi enviado por X" e passa a só leitura.
- **API:** handlers de 404 e de erro devolvem JSON, sem stack. Logs nunca
  contêm dados de cliente — só rota, código e motivo.

## 9. Segurança

- Toda rota `/api` (exceto login e ativação) exige sessão de escritório ou de
  tablet, e o papel é conferido por rota conforme a tabela 4.4.
- Requisições que alteram dados exigem `Origin` igual à origem da própria
  requisição (front e API ficam no mesmo endereço, inclusive em
  desenvolvimento); somado ao `SameSite=Strict`, cobre CSRF.
- **Limite de tentativas** (tabela `tentativas`): login do escritório, 5 falhas
  por 15 min por IP e por e-mail; ativação de tablet, 10 tentativas por hora
  por IP, e o código é invalidado após 5 erros.
- Login com e-mail inexistente roda o PBKDF2 do mesmo jeito (tempo igual),
  como o site já faz com bcrypt.
- **Fotos:** só `image/jpeg`, `image/png`, `image/webp` (sem SVG), conferidos
  pelo tipo e pelos primeiros bytes; máximo 5 MB e 60 fotos por relatório.
  Chave no R2 gerada pelo servidor (`relatorios/<id>/<uuid>.<ext>`); download
  só pela API autenticada, com `Content-Type` fixo e `X-Content-Type-Options:
  nosniff`.
- **Cabeçalhos próprios para `/sistema/*` e `/api/*`** em `_headers`:
  `Permissions-Policy` liberando `camera=(self)` (o site bloqueia `camera=()`),
  `X-Robots-Tag: noindex, nofollow`, `Cache-Control: no-store` na API, e CSP
  sem `'unsafe-inline'` em `script-src`.
- `robots.txt` **não** bloqueia `/sistema` nem `/api`, seguindo a regra já
  documentada nele: bloquear por robots impediria o Google de ler o
  `noindex`. O sinal fica no `X-Robots-Tag: noindex, nofollow` (API e
  `/sistema/*`) e no `<meta name="robots">` do `sistema/index.html`.
- O repositório é **público**: nenhum dado, backup ou segredo é comitado.
  IDs do D1/R2 no `wrangler.toml` não são segredos.

## 10. Testes

- **API** — Vitest com `@cloudflare/vitest-plugin` (D1 e R2 locais,
  banco zerado e migrações aplicadas antes de cada teste):
  - permissões por papel em cada rota (tabela 4.4);
  - ciclo de status e transições proibidas;
  - validação do envio (lista do que falta);
  - cópia do checklist e imutabilidade após mudar o modelo;
  - upload: tipos aceitos/recusados (SVG recusado), limite de tamanho;
  - limite de tentativas no login e na ativação;
  - código de ativação expirado/usado.
- **E2E** — Playwright:
  - viewport de tablet: ativar → escolher técnico → criar relatório →
    preencher checklist → foto (arquivo simulado) → peça e hora → enviar;
  - segundo "tablet" continua um relatório em andamento;
  - viewport de PC: login → ver relatório enviado → marcar Recebido →
    Reabrir.
- **Manual** num tablet Android real antes de liberar: câmera, "Adicionar à
  tela inicial", tamanho dos alvos de toque, impressão/PDF no Windows.

## 11. Implantação

1. Cloudflare (mesma conta do site): criar o D1 `atraseven-sistema` e o bucket
   R2 privado `atraseven-sistema`; colocar os IDs no `wrangler.toml`.
2. `wrangler d1 migrations apply atraseven-sistema --remote`.
3. Criar o primeiro usuário do escritório com `scripts/criar-usuario.mjs`.
4. `npm run build`, commit de `public/` e push na `main` (deploy automático do
   Pages, como hoje).
5. No escritório, cadastrar técnicos, tipos de redutor e checklists; autorizar
   cada tablet com o código e adicioná-lo à tela inicial.

Desenvolvimento local: `wrangler pages dev public` com D1/R2 locais
(`--local`).

## 12. Fora do escopo (agora)

- Modo offline completo (preencher sem internet).
- Aviso por e-mail quando chega um relatório.
- Orçamento com preços dentro do sistema.
- Relatório para o cliente final.
- Exclusão de relatórios (um relatório aberto por engano fica registrado; se
  virar problema, entra numa próxima versão).
- Login com PIN/senha por técnico.
