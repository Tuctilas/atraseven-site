# Contrato da API do sistema de relatórios

Referência para quem escreve o front (`/sistema`: tablet e escritório). O
código é a fonte da verdade (`servidor/`); este documento diz **o que o front
pode esperar**. Mudou uma rota? Atualize aqui no mesmo commit.

Desenho geral e motivos: `docs/superpowers/specs/2026-11-27-sistema-relatorios-manutencao-design.md`.

## Convenções

- Tudo em `/api`, JSON em UTF-8 (exceto upload e download de foto).
- **Endereço:** em produção, a API só atende em `www.atraseven.com.br`
  (variável `HOSTS_DA_API` do `wrangler.toml`, lista separada por vírgula).
  Em qualquer outro endereço, como um deploy antigo em
  `<hash>.atraseven-site.pages.dev`, toda rota responde `404`, antes de
  qualquer acesso ao banco. O preview (sem a variável), os testes e
  `localhost`/`127.0.0.1` atendem em qualquer endereço.
- **Sessão** por cookie `__Host-atra_sessao` (`HttpOnly; Secure;
  SameSite=Strict; Path=/`, sem `Domain`): o front não lê nem manda o token;
  basta `fetch(..., { credentials: "same-origin" })`. O nome antigo,
  `atra_sessao`, continua aceito durante a troca (com os dois, vale o novo):
  toda resposta que renova a sessão grava o nome novo e apaga o antigo, então
  computadores e tablets migram no próximo uso, sem novo login.
- **Validade:** escritório, 8 h sem uso, ou 30 dias com "Manter conectado
  neste computador" (`manter: true` no login), e no máximo 24 h desde o login
  (90 dias com "manter conectado"), mesmo em uso. Tablet: 90 dias sem uso, sem
  prazo máximo. Toda resposta autenticada renova o cookie.
- **Corpo JSON** de até 64 KB. Acima disso, `413` "Pedido grande demais.",
  contando os bytes que chegam (com ou sem `Content-Length`). Foto vai por
  `multipart/form-data`, com o limite próprio de 5 MB.
- **Escrita** (`POST`, `PUT`, `PATCH`, `DELETE`) só com `Origin` igual à do
  site (o navegador já manda). Outra origem: `403`.
- **`X-Tecnico: <id>`** é obrigatório em **toda escrita do tablet** (inclusive
  cadastro de cliente e equipamento). É o técnico escolhido em *Quem é você?*.
  Faltando, inválido ou técnico desativado: `400` com `codigo: "tecnico_invalido"`.
  O escritório não manda.
- Datas e horas: ISO-8601 UTC (`2026-11-27T13:45:00.000Z`). Campos só de dia
  (`data`, filtros `de`/`ate`): `AAAA-MM-DD`, no horário de Brasília.
- Booleanos (`ativo`) chegam e saem como `true`/`false`.
- Campos de texto são aparados; texto vazio ou só espaços vira `null`.
- `:id` que não é inteiro positivo dá `404`.

## Erros

Todo erro é JSON:

```json
{ "erro": "Mensagem para mostrar ao usuário.", "codigo": "nao_editavel", "status_atual": "enviado" }
```

`erro` está sempre presente e já pode ir para a tela. O resto é opcional:

| Campo | Quando vem |
|---|---|
| `campos` | `400` de validação: `{ "<campo>": "<motivo>" }` |
| `codigo` | Situações que o front trata de forma específica (tabela abaixo) |
| `status_atual` | Junto de `nao_editavel` e `transicao_invalida`, quando se sabe |
| `faltando` | Junto de `incompleto` (lista do que falta preencher) |

| Status | `codigo` | Significado e o que o front faz |
|---|---|---|
| 400 | — | `campos` diz o que corrigir |
| 400 | `tecnico_invalido` | Voltar para *Quem é você?*, **sem tirar a alteração da fila** (o técnico pode ter sido desativado; outro técnico reenvia) |
| 401 | `sem_sessao` | Sessão expirou ou tablet revogado: tela de entrada, **preservando a fila** |
| 401 | — | Só no login: e-mail ou senha inválidos (também para quem ainda não criou a senha pelo convite) |
| 403 | — | Papel sem permissão ou `Origin` errado (bug do front) |
| 404 | — | Não existe (ou a API foi chamada fora do endereço oficial) |
| 404 | `link_invalido` | Link de senha vencido, já usado, trocado por um mais novo ou de usuário desativado: pedir outro |
| 405 | — | Método errado na rota (bug do front) |
| 409 | `nao_editavel` | Relatório não está mais em andamento: passar para só leitura e tirar a alteração da fila |
| 409 | `transicao_invalida` | Mudança de status fora de ordem ou concorrente: recarregar |
| 409 | `limite_fotos` | Já tem 60 fotos |
| 409 | `id_local_em_uso` | O mesmo `id_local` foi usado em outro relatório (bug do front) |
| 409 | `email_em_uso` | Já existe usuário com o e-mail |
| 409 | `proprio_usuario` | Tentou desativar a si mesmo ou tirar o próprio acesso de admin |
| 409 | `ultimo_admin` | Rebaixar ou desativar deixaria o sistema sem admin ativo |
| 409 | `ja_tem_senha` | Reenviar convite para quem já criou a senha: mandar o link de nova senha |
| 409 | `convite_pendente` | Link de nova senha para quem ainda não criou a senha: reenviar o convite |
| 409 | `usuario_inativo` | Convite ou link de nova senha para usuário desativado (o link não valeria): ativar antes |
| 409 | `site_alterado` | Outra pessoa publicou o site depois que a tela carregou: recarregar |
| 409 | `nome_em_uso` | Já existe tipo de redutor com o nome |
| 413 | — | Foto acima de 5 MB, ou corpo JSON acima de 64 KB ("Pedido grande demais.") |
| 415 | — | Foto que não é JPEG, PNG ou WebP (no site, também GIF e AVIF) |
| 422 | `incompleto` | Envio com itens faltando; `faltando` lista cada um |
| 429 | `muitas_tentativas` | Limite de login (5 a cada 15 min por IP e por e-mail), de ativação (10 por hora por IP), de pedido de link de senha ou de criar senha (o que dá certo não conta). IPv6 conta pelo prefixo /64 |
| 500 | — | Erro interno; pode reenviar |

## Fila do tablet e reenvio

A fila do tablet reenvia quando a rede falha. Para o reenvio ser seguro:

- **Criações** (`POST` de relatório, peça, hora e foto) aceitam `id_local`:
  um identificador gerado no tablet na hora em que o registro nasce
  (`crypto.randomUUID()`), de 8 a 64 letras, números ou hífens, guardado
  junto da alteração na fila. Se o servidor já gravou aquele `id_local`,
  devolve o registro existente com **`200`** em vez de `201`, sem duplicar.
  Isso vale mesmo que o relatório tenha sido enviado nesse meio-tempo. Exceção:
  tablet sem a permissão `ver_historico`, com o relatório já fora de em
  andamento, recebe só `{ id, status }` (`id` do registro, `status` do
  relatório), o que basta para a fila saber que subiu.
  **O app do tablet deve mandar sempre.**
- **`PATCH`** é seguro de repetir: vale a última gravação.
- **`DELETE`** repetido dá `404` (ou `409 nao_editavel`, se o relatório já
  saiu de em andamento): trate como feito.
- **`POST /enviar`** repetido dá `409 nao_editavel` com `status_atual` diferente
  de `em_andamento`: trate como feito.

## Rotas

Papéis: **A** = admin, **E** = escritório (admin e equipe), **T** = tablet. A
equipe vê só Relatórios e Clientes; o admin vê tudo. Rota de admin chamada por
alguém da equipe: `403`. O papel é lido a cada requisição (vale na hora). Corpo
em JSON salvo indicação.

### Sessão

| Rota | Papel | Corpo | Resposta |
|---|---|---|---|
| `POST /api/escritorio/login` | público | `{ email, senha, manter? }` (`manter: true`: 30 dias) | `200 { papel: "escritorio", nome, admin }` + cookie · `401` · `429` |
| `POST /api/escritorio/logout` | E | — | `{ ok: true }`; apaga o cookie (os dois nomes) e manda `Clear-Site-Data: "cache"` |
| `POST /api/escritorio/sair-de-todos` | E | — | `{ ok: true }`; apaga todas as sessões de escritório da pessoa, inclusive a atual (as dos tablets e as de outras pessoas ficam), apaga o cookie (os dois nomes) e manda `Clear-Site-Data: "cache"` |
| `POST /api/tablets/ativar` | público | `{ codigo }` (6 dígitos) | `201 { papel: "tablet", nome }` + cookie · `400` · `429` |
| `GET /api/sessao` | E, T | — | escritório: `{ papel: "escritorio", nome, admin }` (`admin`: `true` ou `false`); tablet: `{ papel: "tablet", nome, permissoes }` (`permissoes`: `{ cadastrar_clientes, cadastrar_equipamentos, ver_historico }`, todos `true` ou `false`) |
| `POST /api/escritorio/esqueci` | público | `{ email }` | sempre `200 { ok: true }`, com ou sem cadastro · `400` (sem `email`) · `429` |
| `POST /api/escritorio/senha/consultar` | público | `{ token }` | `200 { nome, finalidade }` (`convite` ou `redefinicao`) · `404 link_invalido` |
| `POST /api/escritorio/senha` | público | `{ token, senha, manter? }` (senha: a regra de **Senha**, mais abaixo) | a mesma resposta e o mesmo cookie do login: `200 { papel: "escritorio", nome, admin }` · `400 campos.senha` · `404 link_invalido` · `429` |

#### Senha por e-mail

- **Links:** `<site>/sistema/#/senha/<token>`. O token (64 caracteres
  hexadecimais) fica só depois do `#`: não vai ao servidor nem aos logs. O
  front manda o token no corpo de um `POST`, nunca no endereço da API. O
  banco guarda só o SHA-256 dele.
- **`<site>`** é a origem do próprio pedido: na produção, sempre
  `https://www.atraseven.com.br`, porque a API só atende ali (`HOSTS_DA_API`);
  no preview, o endereço do preview; no computador, o servidor local (por
  exemplo `http://localhost:8788`). Fora de `localhost` e `127.0.0.1`, o link
  sai sempre com `https`, mesmo que o pedido tenha chegado por `http`.
- **Validade:** convite, 72 h; senha nova ("Esqueci minha senha" ou link
  mandado pelo admin), 1 h. Cada link vale uma vez, só até vencer e só para
  usuário ativo. Um link novo para a mesma pessoa e a mesma finalidade
  derruba o anterior.
- **Convite e link de nova senha** (tela Usuários, só admin): `POST
  /api/usuarios` cadastra a pessoa sem senha e manda o convite;
  `POST /api/usuarios/:id/convite` manda um convite novo e
  `POST /api/usuarios/:id/link-senha`, um link de nova senha (tabela de
  usuários, abaixo). O admin sempre recebe o link na resposta, para mandar
  pelo WhatsApp, mesmo sem a chave do Resend (`email_enviado: false`).
- **Trocar a senha pelo admin, desativar ou reativar** (`PATCH
  /api/usuarios/:id` com `senha` ou `ativo`) derruba os links pendentes da
  pessoa (convite e senha nova), no mesmo lote: reativar não faz um link
  antigo voltar a valer.
- **Criar a senha** (`POST /api/escritorio/senha`) é tudo ou nada: troca a
  senha, encerra **todas** as sessões da pessoa (inclusive as de 30 dias),
  derruba os outros links pendentes dela e marca o link como usado. Se o
  link deixou de valer nesse meio-tempo (outra aba, clique duplo), responde
  `404 link_invalido` e não muda nada. Com `manter: true`, a sessão nova vale
  30 dias, como no login.
- **`esqueci`:** a resposta é a mesma para e-mail cadastrado, desconhecido ou
  de usuário desativado, e sai antes do e-mail (o tempo também não revela
  quem tem acesso). Procurar a pessoa, criar o link e enviar acontecem depois
  da resposta. Sem a chave do Resend (`RESEND_API_KEY`), nada é criado nem
  enviado.
- **Limites:** `esqueci` aceita 5 pedidos por hora por IP (o 6º recebe `429`
  "Muitos pedidos. Tente de novo em 1 hora.", sem contar o e-mail) e 3 por
  hora por e-mail (do 4º em diante, responde `200` igual, sem criar link nem
  enviar). `senha` aceita 10 pedidos por hora por IP; como no login, a senha
  criada não conta (o IP do escritório é um só para todos). Chave já
  bloqueada não grava mais no banco.
- **Login:** quem ainda não criou a senha pelo convite recebe o mesmo `401`
  de uma senha errada, no mesmo tempo.
- **E-mails:** pelo Resend, em texto simples, com o remetente
  `Sistema ATRA SEVEN <sistema@envio.atraseven.com.br>`. O convite usa o
  texto do convite (72 horas); o link de nova senha mandado pelo admin usa o
  mesmo texto do "Esqueci minha senha" (1 hora).

### Tablets e usuários (só admin)

| Rota | Corpo | Resposta |
|---|---|---|
| `POST /api/tablets/codigo` | `{ nome }` (nome que o tablet vai ter) | `201 { codigo, expira_em }` (10 min, uso único) |
| `GET /api/tablets` | — | `[{ id, nome, criado_em, ultimo_uso_em, revogado_em, permissoes }]` |
| `PATCH /api/tablets/:id` | `{ cadastrar_clientes?, cadastrar_equipamentos?, ver_historico? }` (só booleanos, parcial) | `{ id, nome, permissoes }` · `400` (corpo vazio, chave desconhecida ou valor que não é booleano) · `404` · `409 tablet_revogado` |
| `POST /api/tablets/:id/revogar` | — | `{ ok: true }` |
| `GET /api/usuarios` | — | `[{ id, nome, email, ativo, papel, convite_pendente }]` (`papel`: `admin` ou `equipe`; `convite_pendente`: `true` enquanto a pessoa não criou a senha pelo convite) |
| `POST /api/usuarios` | `{ nome, email, papel? }` (**sem senha**; sem `papel`, nasce `equipe`) | `201 { id, nome, email, ativo, papel, convite_pendente: true, convite: { link, email_enviado } }`: a pessoa nasce sem senha, e o convite (72 h) sai por e-mail · `400 campos.senha` ("a pessoa cria a própria senha pelo convite") se vier `senha` · `400 campos.email` ou `campos.papel` · `409 email_em_uso`. Se gravar o link falhar, `500`, e a pessoa fica cadastrada com o convite pendente (reenviar) |
| `POST /api/usuarios/:id/convite` | — | `200 { link, email_enviado }`: convite novo (72 h), e o anterior deixa de valer · `404` · `409 ja_tem_senha` · `409 usuario_inativo` |
| `POST /api/usuarios/:id/link-senha` | — | `200 { link, email_enviado }`: link de nova senha (1 h), e o anterior deixa de valer; a senha de hoje vale até o link ser usado · `404` · `409 convite_pendente` · `409 usuario_inativo` |
| `PATCH /api/usuarios/:id` | `{ nome?, senha?, ativo?, papel? }` (`papel`: `admin` ou `equipe`) | usuário (com `convite_pendente`) · `400 campos.senha` · `409 proprio_usuario` (desativar a si mesmo ou tirar o próprio admin) · `409 ultimo_admin`. Trocar senha ou desativar derruba as outras sessões dele; trocar senha, desativar ou reativar derruba os links pendentes dele. A tela Usuários não troca mais a senha (manda o link de nova senha), mas a API continua aceitando |

**Senha** (no link de criar senha e na troca pelo admin): de 10 a 200 caracteres (senão, `campos.senha`:
"mínimo de 10 caracteres") e difícil de adivinhar. Em minúsculas e sem
espaços, ela não pode conter `atraseven`, a parte do e-mail antes do `@` (do
dono da senha, quando ela tem 4 letras ou mais), `123456`, `senha`,
`password`, `qwerty` ou `abcdef`, nem ser um caractere só repetido. Nesse
caso, `campos.senha` é "fácil de adivinhar: evite o nome da empresa, o seu
e-mail, palavras como senha e sequências como 123456". Acima de 200 caracteres, `campos.senha` é "máximo de 200 caracteres". A regra fica em `servidor/senha-regras.js`.

### Permissões do tablet

O admin liga e desliga, por tablet, três permissões (padrão: tudo liberado), na
tela Tablets. O servidor lê a permissão a cada requisição: vale na hora, sem
ativar o tablet de novo. Sessão do escritório não é afetada.

| Chave | Barra quando desligada |
|---|---|
| `cadastrar_clientes` | `POST /api/clientes` |
| `cadastrar_equipamentos` | `POST /api/equipamentos` |
| `ver_historico` | `GET /api/equipamentos/:id/historico`, e `GET /api/relatorios/:id` e `GET /api/fotos/:id` de relatório que não está em andamento |

- Sem a permissão, o tablet recebe `403` com `codigo: "sem_permissao"` e a
  mensagem em português, por exemplo "Este tablet não pode cadastrar clientes.
  Peça ao escritório.".
- `GET /api/relatorios` para tablet sem `ver_historico` devolve só relatórios
  em andamento (o filtro entra junto dos que vierem na query; `?status=enviado`
  dá lista vazia).
- No reenvio da fila (`POST` de relatório, peça, hora ou foto com um `id_local`
  já gravado), o tablet sem `ver_historico` recebe só `{ id, status }` quando
  o relatório já não está em andamento.
- `PATCH` de cliente e de equipamento é só do escritório; o tablet recebe `403`.

### Cadastros

| Rota | Papel | Corpo / query | Resposta |
|---|---|---|---|
| `GET /api/tecnicos` | E, T | — | `[{ id, nome, ativo }]` (o tablet só recebe os ativos) |
| `POST /api/tecnicos` | A | `{ nome }` | `201` técnico |
| `PATCH /api/tecnicos/:id` | A | `{ nome?, ativo? }` | técnico |
| `GET /api/clientes` | E, T | `?q=` (nome, CNPJ ou cidade) `&pagina=` | `{ clientes: [cliente], total, pagina, por_pagina: 50 }` |
| `GET /api/clientes/:id` | E, T | — | cliente |
| `POST /api/clientes` | E, T (permissão `cadastrar_clientes`) | `{ nome, cnpj?, cidade?, contato? }` | `201` cliente |
| `PATCH /api/clientes/:id` | E | os mesmos, parciais | cliente |
| `GET /api/equipamentos` | E, T | `?cliente_id=` (obrigatório) | `[equipamento]` |
| `GET /api/equipamentos/:id` | E, T | — | equipamento |
| `GET /api/equipamentos/:id/historico` | E, T (permissão `ver_historico`) | — | `[{ id, numero_os, status, defeito_relatado, criado_em, enviado_em }]`, do mais novo |
| `POST /api/equipamentos` | E, T (permissão `cadastrar_equipamentos`) | `{ cliente_id, tipo_id, fabricante?, modelo?, numero_serie?, tag?, observacoes? }` | `201` equipamento |
| `PATCH /api/equipamentos/:id` | E | os mesmos menos `cliente_id`, parciais | equipamento |
| `GET /api/tipos` | E, T | — | `[{ id, nome, ativo, criado_em }]` (o tablet só recebe os ativos) |
| `GET /api/tipos/:id` | A | — | tipo + `itens: [item de checklist]` |
| `POST /api/tipos` | A | `{ nome }` | `201` tipo · `409 nome_em_uso` |
| `PATCH /api/tipos/:id` | A | `{ nome?, ativo? }` | tipo · `409 nome_em_uso` |
| `POST /api/tipos/:id/itens` | A | `{ secao, rotulo, formato, unidade?, referencia? }` | `201` item de checklist |
| `PATCH /api/itens/:id` | A | os mesmos + `ativo?`, parciais | item de checklist |
| `PUT /api/tipos/:id/ordem` | A | `{ ids: [...] }` (todos os itens do tipo, na ordem nova) | tipo com itens |

- **cliente**: `{ id, nome, cnpj, cidade, contato, criado_em, atualizado_em }`
- **equipamento**: `{ id, cliente_id, cliente_nome, tipo_id, tipo_nome, fabricante, modelo, numero_serie, tag, observacoes, criado_em, atualizado_em }`
- **item de checklist** (modelo): `{ id, secao, ordem, rotulo, formato, unidade, referencia, ativo }`.
  `formato` é `estado`, `medida` ou `texto`; `unidade` é obrigatória em
  `medida` e sempre `null` nos outros.

Nada é apagado: técnicos, tipos e itens de checklist são desativados.

### Relatórios

| Rota | Papel | Corpo / query | Resposta |
|---|---|---|---|
| `GET /api/relatorios` | E, T | filtros abaixo | `{ relatorios: [resumo], total, pagina, por_pagina: 50 }`, da alteração mais recente para a mais antiga |
| `GET /api/relatorios/contagem` | E | — | `{ nao_vistos }` (enviados que o escritório ainda não abriu) |
| `POST /api/relatorios` | T | `{ equipamento_id, numero_os, defeito_relatado?, id_local? }` | `201` relatório completo (`200` no reenvio) |
| `GET /api/relatorios/:id` | E, T | — | relatório completo. O escritório abrir um relatório enviado marca `visto_escritorio_em` |
| `PATCH /api/relatorios/:id` | T | `{ numero_os?, defeito_relatado?, observacoes? }` | `{ ok: true }` · `409 nao_editavel` |

Filtros da lista (todos opcionais, combináveis): `status`, `cliente_id`,
`os` (número exato), `tecnico_id` (criou, enviou ou preencheu algum item),
`de` e `ate` (dia de criação, `AAAA-MM-DD`), `q` (OS, defeito, observações,
cliente, fabricante, modelo, série ou TAG) e `pagina`.

- **resumo**: `{ id, numero_os, status, criado_em, atualizado_em, enviado_em, visto_escritorio_em, cliente_id, cliente_nome, equipamento_id, fabricante, modelo, numero_serie, tag, criado_por_nome, atualizado_por_nome, enviado_por_nome }`
- **relatório completo**: as colunas do relatório (`id`, `id_local`,
  `numero_os`, `equipamento_id`, `tipo_id`, `defeito_relatado`,
  `observacoes`, `status`, `criado_por`, `criado_em`, `atualizado_por`,
  `atualizado_em`, `enviado_por`, `enviado_em`, `visto_escritorio_em`), mais
  `cliente_id`, `cliente_nome`, `fabricante`, `modelo`, `numero_serie`, `tag`,
  `tipo_nome`, `criado_por_nome`, `atualizado_por_nome`, `enviado_por_nome` e
  as listas `itens`, `fotos`, `pecas`, `horas` e `eventos`.
- `status`: `em_andamento` → `enviado` → `recebido` → `orcado`.
- `atualizado_por_nome` é o último técnico que mexeu; fica `null` quando a
  última mudança foi do escritório (status ou reabertura).

### Preenchimento (tablet, relatório em andamento)

Cada campo é salvo sozinho; no mesmo campo vale a última gravação. Toda
alteração marca o relatório com o técnico e a hora (`atualizado_por`/`atualizado_em`).

| Rota | Corpo | Resposta |
|---|---|---|
| `PATCH /api/relatorios/:id/itens/:item_id` | o valor do formato do item (`valor_estado`, `valor_numero` ou `valor_texto`) e/ou `observacao` | `{ ok: true, atualizado_em, atualizado_por_nome }` |
| `POST /api/relatorios/:id/pecas` | `{ descricao, quantidade, situacao, id_local? }` | `201` peça (`200` no reenvio) |
| `PATCH /api/relatorios/:id/pecas/:peca_id` | os mesmos, parciais | peça |
| `DELETE /api/relatorios/:id/pecas/:peca_id` | — | `{ ok: true }` |
| `POST /api/relatorios/:id/horas` | `{ tecnico_id, data, horas, atividade?, id_local? }` | `201` hora (`200` no reenvio) |
| `PATCH /api/relatorios/:id/horas/:hora_id` | os mesmos, parciais | hora |
| `DELETE /api/relatorios/:id/horas/:hora_id` | — | `{ ok: true }` |

- `valor_estado`: `ok`, `atencao`, `substituir` ou `na`. Mandar o campo de
  outro formato dá `400`. Mandar `null` apaga a resposta.
- `situacao` da peça: `trocada` ou `necessaria`. `quantidade` de 0,01 a 100 000.
- `horas`: de 0,25 a 24, em passos de 0,25.
- **item** (do relatório): `{ id, secao, ordem, rotulo, formato, unidade, referencia, valor_estado, valor_numero, valor_texto, observacao, atualizado_em, atualizado_por_nome }`
- **peça**: `{ id, descricao, quantidade, situacao, atualizado_em, atualizado_por_nome }`
- **hora**: `{ id, tecnico_id, tecnico_nome, data, horas, atividade }`
- **evento**: `{ id, acao, detalhe, ator_tipo, ator_nome, criado_em }`;
  `acao` é `criado`, `enviado`, `status` (o novo status em `detalhe`) ou `reaberto`.

### Fotos

| Rota | Papel | Corpo | Resposta |
|---|---|---|---|
| `POST /api/relatorios/:id/fotos` | T | `multipart/form-data`: `arquivo`, `etapa`, `legenda?`, `id_local?` | `201` foto (`200` no reenvio) · `409 limite_fotos` · `413` · `415` |
| `GET /api/fotos/:id` | E, T (permissão `ver_historico` se o relatório não está em andamento) | — | a imagem, com `ETag`; `304` sem corpo se o `If-None-Match` bater. Escritório: `Cache-Control: private, no-cache` (o navegador guarda, mas confere a cada uso; depois de sair, recebe `401`). Tablet: `private, max-age=86400` (aparelho da empresa, às vezes sem rede) |
| `PATCH /api/fotos/:id` | T | `{ etapa?, legenda? }` | foto |
| `DELETE /api/fotos/:id` | T | — | `{ ok: true }` |

- `etapa`: `chegada`, `desmontagem`, `dano`, `montagem` ou `outro`.
- Só JPEG, PNG e WebP, conferidos pelos bytes (o tipo do arquivo tem que
  bater). Até 5 MB e 60 fotos por relatório.
- **foto**: `{ id, etapa, legenda, bytes, mime, criado_em, enviado_por_nome, url }`.
  Use `url` no `<img>`; a imagem só sai com sessão.

### Ciclo

| Rota | Papel | Corpo | Resposta |
|---|---|---|---|
| `POST /api/relatorios/:id/enviar` | T | — | `{ ok: true, status: "enviado" }` · `422 incompleto` · `409 nao_editavel` |
| `POST /api/relatorios/:id/status` | E | `{ status: "recebido" \| "orcado" }` | `{ ok: true, status }` · `409 transicao_invalida` |
| `POST /api/relatorios/:id/reabrir` | E | — | `{ ok: true, status: "em_andamento" }` · `409 transicao_invalida` |

Para enviar, `numero_os` e **todos** os itens precisam estar respondidos:
`estado` com valor; `medida` com número **ou** observação; `texto` não vazio.
`faltando` traz `{ tipo: "campo", campo, rotulo }` ou
`{ tipo: "item", id, secao, rotulo }` para o app levar o técnico até cada um.

O status só anda para a frente (`enviado` → `recebido` → `orcado`). Reabrir
volta qualquer status enviado para `em_andamento` e limpa o envio.

### Site (conteúdo do site institucional)

O conteúdo do site (contato e fotos) fica guardado em versões: cada
publicação grava uma versão nova, e ficam as 30 mais recentes. Na primeira
leitura, o `content.json` antigo (do Render) é importado sozinho.

| Rota | Papel | Corpo | Resposta |
|---|---|---|---|
| `GET /api/site/conteudo` | público | — | `{ contato, apresentacao, servicos }`, com `ETag` da versão e `Cache-Control: no-cache`; `304` se o `If-None-Match` bater |
| `GET /api/site/admin` | A | — | a versão no ar: `{ id, conteudo, origem, salvo_em, salvo_por_nome }` |
| `PUT /api/site/admin` | A | `{ base, conteudo }` (`base`: o `id` que a tela carregou) | a versão nova, no mesmo formato · `400` (`campos.email`, `campos.base` ou `campos.conteudo`) · `409 site_alterado` |
| `POST /api/site/fotos` | A | multipart, campo `foto` (até 5 MB) | `201 { url: "/fotos/<arquivo>" }` · `400` · `413` · `415` |
| `GET /api/site/versoes` | A | — | `[{ id, origem, salvo_em, salvo_por_nome, mudancas }]`, da mais nova; `mudancas`: `["Contato", "Apresentação", "Serviço 3"]` |
| `POST /api/site/versoes/:id/restaurar` | A | `{ base }` | a versão nova, cópia da escolhida (`origem: "restauracao"`) · `404` · `409 site_alterado` |

- **conteudo**: `{ contato: { whatsappRotulo, whatsappNumero, email, linkedin }, apresentacao: [foto], servicos: { "1": [foto], …, "6": [foto] }, textos: {} }`
- **foto**: `{ url: "/fotos/<arquivo>", legenda, posicao }`. `posicao` é o enquadramento (`"50% 50%"`, de `0%` a `100%` nos dois eixos).
- Normalização no servidor: até 10 fotos na apresentação e 2 por serviço; legenda de até 140 caracteres, numa linha; `url` fora de `/fotos/<arquivo>` é descartada; contato com campo vazio volta ao padrão, WhatsApp fica só com dígitos e LinkedIn sem `https://`. E-mail em formato errado: `400`.
- `origem`: `importacao` (do site antigo), `edicao` ou `restauracao`. `salvo_por_nome` é `null` na importação.

**Fotos do site** saem do próprio site, fora da `/api`: `GET /fotos/<arquivo>`
(público) responde com o tipo da imagem, `Cache-Control: public,
max-age=31536000, immutable`, `ETag` e `nosniff` (`304` com o mesmo `ETag`;
`404` se não existir). No envio, o tipo é conferido pelos primeiros bytes
(JPEG, PNG, WebP, GIF ou AVIF), e o nome é gerado pelo servidor. A foto só
aparece no site depois de publicada. Depois de cada publicação ou
restauração, o servidor apaga as fotos que nenhuma versão guardada usa e que
foram enviadas há mais de 24 h.
