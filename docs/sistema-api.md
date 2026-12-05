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
| 403 | — | Papel sem permissão (inclusive a equipe sem o módulo da rota) ou `Origin` errado (bug do front) |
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
| 409 | `admin_tem_tudo` | Módulos para quem é (ou continua) admin: "O admin já vê tudo." |
| 409 | `ja_tem_senha` | Reenviar convite para quem já criou a senha: mandar o link de nova senha |
| 409 | `convite_pendente` | Link de nova senha para quem ainda não criou a senha: reenviar o convite |
| 409 | `usuario_inativo` | Convite ou link de nova senha para usuário desativado (o link não valeria): ativar antes |
| 409 | `site_alterado` | Outra pessoa publicou o site depois que a tela carregou: recarregar |
| 409 | `nome_em_uso` | Já existe tipo de redutor com o nome |
| 409 | `sem_dia_aberto` | Caixa: pagar exige o caixa de hoje aberto. A tela pede para abrir o dia |
| 409 | `dia_anterior_aberto` | Caixa: um dia anterior ficou aberto (ao abrir, pagar ou reabrir). A tela oferece fechar aquele dia |
| 409 | `dia_ja_aberto` | Caixa: o dia já está aberto (abrir de novo ou reabrir um dia aberto) |
| 409 | `dia_ja_fechado` | Caixa: o caixa de hoje já foi fechado. Para mexer, reabra |
| 409 | `dia_fechado` | Caixa: o lançamento foi pago num dia fechado e está travado. Reabra o dia |
| 409 | `ja_pago` | Caixa: lançamento pago. Estorne antes de mudar valor ou tipo, ou de excluir |
| 409 | `nao_pago` | Caixa: estorno de um lançamento que não está pago |
| 409 | `nao_e_o_ultimo_dia` | Caixa: só o dia mais recente pode ser reaberto |
| 409 | `saldo_mudou` | Caixa: um pagamento ou estorno entrou enquanto o dia era fechado; conferir e fechar de novo |
| 409 | `lancamento_mudou` | Caixa: o lançamento pago foi estornado enquanto era editado; conferir e salvar de novo |
| 409 | `categoria_repetida` | Caixa: já existe categoria com este nome no mesmo tipo (também quando os dois são salvos ao mesmo tempo) |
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

Papéis: **A** = só o admin; **E** = todo o escritório (admin e equipe, com
ou sem módulo); **M:`<módulo>`** = o admin e quem da equipe tem o módulo
marcado na tela Usuários (seção **Módulos do escritório**, logo abaixo);
**T** = tablet. Papel sem acesso: `403`. O papel e os módulos são lidos a
cada requisição (vale na hora, sem novo login). Corpo em JSON salvo
indicação.

### Módulos do escritório

O admin vê e muda tudo. Cada pessoa da equipe vê e usa só os módulos que o
admin marcou na tela Usuários. O padrão, para quem já existia e para quem é
cadastrado, é `relatorios` e `clientes`. **Usuários** não é módulo: fica só
com o admin, para ninguém conseguir se dar mais acesso.

| Chave | Na tela | Rotas que exigem o módulo |
|---|---|---|
| `relatorios` | Relatórios | `GET /api/relatorios`, `GET /api/relatorios/:id`, `GET /api/relatorios/contagem`, `GET /api/fotos/:id`, `GET /api/equipamentos/:id/historico`, `POST /api/relatorios/:id/status`, `POST /api/relatorios/:id/reabrir` |
| `clientes` | Clientes | `POST /api/clientes`, `PATCH /api/clientes/:id`, `POST /api/equipamentos`, `PATCH /api/equipamentos/:id` |
| `tecnicos` | Técnicos | `POST /api/tecnicos`, `PATCH /api/tecnicos/:id` |
| `tipos` | Tipos e checklists | `GET /api/tipos/:id`, `POST /api/tipos`, `PATCH /api/tipos/:id`, `DELETE /api/tipos/:id`, `POST /api/tipos/:id/itens`, `PATCH /api/itens/:id`, `DELETE /api/itens/:id`, `PUT /api/tipos/:id/ordem` |
| `tablets` | Tablets | `GET /api/tablets`, `POST /api/tablets/codigo`, `PATCH /api/tablets/:id`, `POST /api/tablets/:id/revogar` |
| `site` | Site | `GET /api/site/admin`, `PUT /api/site/admin`, `POST /api/site/fotos`, `GET /api/site/versoes`, `POST /api/site/versoes/:id/restaurar` |

- **Listas comuns** (todo o escritório, com ou sem módulo, porque várias
  telas usam os nomes): `GET /api/clientes`, `GET /api/clientes/:id`,
  `GET /api/equipamentos`, `GET /api/equipamentos/:id`, `GET /api/tecnicos`
  e `GET /api/tipos`. A sessão, o logout e o "sair de todos" também ficam
  com todo o escritório. O módulo controla a tela e as ações dele.
- No servidor, cada módulo vira o papel `mod:<chave>` da sessão (o admin
  tem todos), e as rotas da tabela exigem esse papel. As que o tablet
  também usa continuam aceitando o tablet, que não tem módulos.
- A sessão do escritório (login, senha criada pelo link e `GET
  /api/sessao`) traz `modulos`: a lista de chaves, na ordem da tabela (o
  admin, todas). A tela usa isso só para o menu e para a tela inicial;
  quem barra é o servidor.
- Quem muda é o admin, por `PATCH /api/usuarios/:id` com `modulos` (tabela
  de usuários, abaixo). Módulos para quem é (ou vai continuar) admin:
  `409 admin_tem_tudo`. Quem vira admin ganha tudo; quem volta para a
  equipe volta aos módulos que estavam gravados.

### Sessão

| Rota | Papel | Corpo | Resposta |
|---|---|---|---|
| `POST /api/escritorio/login` | público | `{ email, senha, manter? }` (`manter: true`: 30 dias) | `200 { papel: "escritorio", nome, admin, modulos }` (a mesma sessão de `GET /api/sessao`) + cookie · `401` · `429` |
| `POST /api/escritorio/logout` | E | — | `{ ok: true }`; apaga o cookie (os dois nomes) e manda `Clear-Site-Data: "cache"` |
| `POST /api/escritorio/sair-de-todos` | E | — | `{ ok: true }`; apaga todas as sessões de escritório da pessoa, inclusive a atual (as dos tablets e as de outras pessoas ficam), apaga o cookie (os dois nomes) e manda `Clear-Site-Data: "cache"` |
| `POST /api/tablets/ativar` | público | `{ codigo }` (6 dígitos) | `201 { papel: "tablet", nome }` + cookie · `400` · `429` |
| `GET /api/sessao` | E, T | — | escritório: `{ papel: "escritorio", nome, admin, modulos }` (`admin`: `true` ou `false`; `modulos`: as chaves liberadas, na ordem de **Módulos do escritório**, e todas para o admin); tablet: `{ papel: "tablet", nome, permissoes }` (`permissoes`: `{ cadastrar_clientes, cadastrar_equipamentos, ver_historico }`, todos `true` ou `false`) |
| `POST /api/escritorio/esqueci` | público | `{ email }` | sempre `200 { ok: true }`, com ou sem cadastro · `400` (sem `email`) · `429` |
| `POST /api/escritorio/senha/consultar` | público | `{ token }` | `200 { nome, finalidade }` (`convite` ou `redefinicao`) · `404 link_invalido` |
| `POST /api/escritorio/senha` | público | `{ token, senha, manter? }` (senha: a regra de **Senha**, mais abaixo) | a mesma resposta e o mesmo cookie do login: `200 { papel: "escritorio", nome, admin, modulos }` · `400 campos.senha` · `404 link_invalido` · `429` |

#### Senha por e-mail

- **Links:** `<site>/sistema/#/senha/<token>`. O token (64 caracteres
  hexadecimais) fica só depois do `#`: não vai ao servidor nem aos logs. O
  front manda o token no corpo de um `POST`, nunca no endereço da API. O
  banco guarda só o SHA-256 dele.
- **`<site>`** é a origem do próprio pedido: na produção, sempre
  `https://www.atraseven.com.br`, porque a API só atende ali (`HOSTS_DA_API`);
  no preview, o endereço do preview; no computador, o servidor local (por
  exemplo `http://localhost:8788`, com a porta). Fora de `localhost` e
  `127.0.0.1`, o link sai sempre como `https://<hostname>`, sem porta, mesmo
  que o pedido tenha chegado por `http` ou numa porta de teste.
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
  antigo voltar a valer. Mandar `ativo` com o valor que a pessoa já tem não
  derruba os links.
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
  enviado. Quem ainda está com o convite pendente (sem senha) recebe um
  convite novo (72 h), no lugar da redefinição.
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
  texto do convite (72 horas); o link de nova senha mandado pelo admin tem
  texto próprio (diz que foi o administrador, 1 hora); o "Esqueci minha senha"
  pedido pela própria pessoa diz "Recebemos um pedido…" (1 hora).

### Tablets e usuários

| Rota | Papel | Corpo | Resposta |
|---|---|---|---|
| `POST /api/tablets/codigo` | M:`tablets` | `{ nome }` (nome que o tablet vai ter) | `201 { codigo, expira_em }` (10 min, uso único) |
| `GET /api/tablets` | M:`tablets` | — | `[{ id, nome, criado_em, ultimo_uso_em, revogado_em, permissoes }]` |
| `PATCH /api/tablets/:id` | M:`tablets` | `{ cadastrar_clientes?, cadastrar_equipamentos?, ver_historico? }` (só booleanos, parcial) | `{ id, nome, permissoes }` · `400` (corpo vazio, chave desconhecida ou valor que não é booleano) · `404` · `409 tablet_revogado` |
| `POST /api/tablets/:id/revogar` | M:`tablets` | — | `{ ok: true }` |
| `GET /api/usuarios` | A | — | `[usuário]` |
| `POST /api/usuarios` | A | `{ nome, email, papel? }` (**sem senha**; sem `papel`, nasce `equipe`, com o padrão de módulos) | `201` usuário, com `convite_pendente: true` e `convite: { link, email_enviado }`: a pessoa nasce sem senha, e o convite (72 h) sai por e-mail · `400 campos.senha` ("a pessoa cria a própria senha pelo convite") se vier `senha` · `400 campos.email` ou `campos.papel` · `409 email_em_uso`. Se gravar o link falhar, `500`, e a pessoa fica cadastrada com o convite pendente (reenviar) |
| `POST /api/usuarios/:id/convite` | A | — | `200 { link, email_enviado }`: convite novo (72 h), e o anterior deixa de valer · `404` · `409 ja_tem_senha` · `409 usuario_inativo` |
| `POST /api/usuarios/:id/link-senha` | A | — | `200 { link, email_enviado }`: link de nova senha (1 h), e o anterior deixa de valer; a senha de hoje vale até o link ser usado · `404` · `409 convite_pendente` · `409 usuario_inativo` |
| `PATCH /api/usuarios/:id` | A | `{ nome?, senha?, ativo?, papel?, modulos? }` (`papel`: `admin` ou `equipe`; `modulos`: lista de chaves, que pode ser vazia, sozinha ou junto com os outros campos) | usuário · `400 campos.senha` · `400 campos.modulos` ("módulo desconhecido": chave que não existe, ou `modulos` que não é lista) · `409 proprio_usuario` (desativar a si mesmo ou tirar o próprio admin) · `409 ultimo_admin` · `409 admin_tem_tudo` (`modulos` para quem é admin e continua admin depois do pedido; o pedido inteiro é recusado). Trocar senha ou desativar derruba as outras sessões dele; trocar senha, desativar ou reativar derruba os links pendentes dele. A tela Usuários não troca mais a senha (manda o link de nova senha), mas a API continua aceitando |

- **usuário**: `{ id, nome, email, ativo, papel, modulos, convite_pendente }`.
  `papel` é `admin` ou `equipe`; `modulos`, as chaves liberadas, na ordem de
  **Módulos do escritório** (o admin, todas; quem volta para a equipe, as
  que estavam gravadas); `convite_pendente` é `true` enquanto a pessoa não
  criou a senha pelo convite.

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
ativar o tablet de novo. Sessão do escritório não é afetada (ela segue os
**Módulos do escritório**).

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
- `PATCH` de cliente e de equipamento é só do escritório (módulo `clientes`); o tablet recebe `403`.

### Cadastros

| Rota | Papel | Corpo / query | Resposta |
|---|---|---|---|
| `GET /api/tecnicos` | E, T | — | `[{ id, nome, ativo }]` (o tablet só recebe os ativos) |
| `POST /api/tecnicos` | M:`tecnicos` | `{ nome }` | `201` técnico |
| `PATCH /api/tecnicos/:id` | M:`tecnicos` | `{ nome?, ativo? }` | técnico |
| `GET /api/clientes` | E, T | `?q=` (nome, CNPJ ou cidade) `&pagina=` | `{ clientes: [cliente], total, pagina, por_pagina: 50 }` |
| `GET /api/clientes/:id` | E, T | — | cliente |
| `POST /api/clientes` | M:`clientes`, T (permissão `cadastrar_clientes`) | `{ nome, cnpj?, cidade?, contato? }` | `201` cliente |
| `PATCH /api/clientes/:id` | M:`clientes` | os mesmos, parciais | cliente |
| `GET /api/equipamentos` | E, T | `?cliente_id=` (obrigatório) | `[equipamento]` |
| `GET /api/equipamentos/:id` | E, T | — | equipamento |
| `GET /api/equipamentos/:id/historico` | M:`relatorios`, T (permissão `ver_historico`) | — | `[{ id, numero_os, status, defeito_relatado, criado_em, enviado_em }]`, do mais novo |
| `POST /api/equipamentos` | M:`clientes`, T (permissão `cadastrar_equipamentos`) | `{ cliente_id, tipo_id, fabricante?, modelo?, numero_serie?, tag?, observacoes? }` | `201` equipamento |
| `PATCH /api/equipamentos/:id` | M:`clientes` | os mesmos menos `cliente_id`, parciais | equipamento |
| `GET /api/tipos` | E, T | — | `[{ id, nome, ativo, criado_em }]` (o tablet só recebe os ativos) |
| `GET /api/tipos/:id` | M:`tipos` | — | tipo + `itens: [item de checklist]` |
| `POST /api/tipos` | M:`tipos` | `{ nome }` | `201` tipo · `409 nome_em_uso` |
| `PATCH /api/tipos/:id` | M:`tipos` | `{ nome?, ativo? }` | tipo · `409 nome_em_uso` |
| `DELETE /api/tipos/:id` | M:`tipos` | — | `{ ok: true }`, apaga o tipo e os itens dele · `409 tipo_em_uso` se algum equipamento ou relatório usa o tipo (aí, desative) |
| `POST /api/tipos/:id/itens` | M:`tipos` | `{ secao, rotulo, formato, unidade?, referencia? }` | `201` item de checklist |
| `PATCH /api/itens/:id` | M:`tipos` | os mesmos + `ativo?`, parciais | item de checklist |
| `DELETE /api/itens/:id` | M:`tipos` | — | `{ ok: true }`; os relatórios já abertos guardam a própria cópia e não mudam |
| `PUT /api/tipos/:id/ordem` | M:`tipos` | `{ ids: [...] }` (todos os itens do tipo, na ordem nova) | tipo com itens |

- **cliente**: `{ id, nome, cnpj, cidade, contato, criado_em, atualizado_em }`
- **equipamento**: `{ id, cliente_id, cliente_nome, tipo_id, tipo_nome, fabricante, modelo, numero_serie, tag, observacoes, criado_em, atualizado_em }`
- **item de checklist** (modelo): `{ id, secao, ordem, rotulo, formato, unidade, referencia, ativo }`.
  `formato` é `estado`, `medida` ou `texto`; `unidade` é obrigatória em
  `medida` e sempre `null` nos outros.

Nada é apagado: técnicos, tipos e itens de checklist são desativados.

### Relatórios

| Rota | Papel | Corpo / query | Resposta |
|---|---|---|---|
| `GET /api/relatorios` | M:`relatorios`, T | filtros abaixo | `{ relatorios: [resumo], total, pagina, por_pagina: 50 }`, da alteração mais recente para a mais antiga |
| `GET /api/relatorios/contagem` | M:`relatorios` | — | `{ nao_vistos }` (enviados que o escritório ainda não abriu) |
| `POST /api/relatorios` | T | `{ equipamento_id, numero_os, defeito_relatado?, id_local? }` | `201` relatório completo (`200` no reenvio) |
| `GET /api/relatorios/:id` | M:`relatorios`, T | — | relatório completo. O escritório abrir um relatório enviado marca `visto_escritorio_em` |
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
| `GET /api/fotos/:id` | M:`relatorios`, T (permissão `ver_historico` se o relatório não está em andamento) | — | a imagem, com `ETag`; `304` sem corpo se o `If-None-Match` bater. Escritório: `Cache-Control: private, no-cache` (o navegador guarda, mas confere a cada uso; depois de sair, recebe `401`). Tablet: `private, max-age=86400` (aparelho da empresa, às vezes sem rede) |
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
| `POST /api/relatorios/:id/status` | M:`relatorios` | `{ status: "recebido" \| "orcado" }` | `{ ok: true, status }` · `409 transicao_invalida` |
| `POST /api/relatorios/:id/reabrir` | M:`relatorios` | — | `{ ok: true, status: "em_andamento" }` · `409 transicao_invalida` |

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
| `GET /api/site/admin` | M:`site` | — | a versão no ar: `{ id, conteudo, origem, salvo_em, salvo_por_nome }` |
| `PUT /api/site/admin` | M:`site` | `{ base, conteudo }` (`base`: o `id` que a tela carregou) | a versão nova, no mesmo formato · `400` (`campos.email`, `campos.base` ou `campos.conteudo`) · `409 site_alterado` |
| `POST /api/site/fotos` | M:`site` | multipart, campo `foto` (até 5 MB) | `201 { url: "/fotos/<arquivo>" }` · `400` · `413` · `415` |
| `GET /api/site/versoes` | M:`site` | — | `[{ id, origem, salvo_em, salvo_por_nome, mudancas }]`, da mais nova; `mudancas`: `["Contato", "Apresentação", "Serviço 3"]` |
| `POST /api/site/versoes/:id/restaurar` | M:`site` | `{ base }` | a versão nova, cópia da escolhida (`origem: "restauracao"`) · `404` · `409 site_alterado` |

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

### Caixa e dashboard (só o admin)

Todas as rotas abaixo exigem o papel `admin`. Não é módulo: a equipe (mesmo
com todos os módulos) e o tablet recebem `403`. Valores sempre em
**centavos inteiros**; datas `AAAA-MM-DD` no dia de Brasília. O caixa só lê
`clientes` (nome e CNPJ); nenhuma outra rota mostra dados do caixa. Toda
escrita em dias e lançamentos fica em `caixa_eventos` (categorias não).
Cada regra é conferida de novo no `WHERE` da própria gravação, com o evento no
mesmo batch: dois pedidos ao mesmo tempo (duplo clique, PC e celular) não
gravam duas vezes; o segundo recebe `409` com o motivo e não deixa evento.

| Rota | O que faz |
|---|---|
| `GET /api/caixa/categorias` | Todas, inclusive desativadas: `[{ id, nome, tipo, ativo, criado_em }]` |
| `POST /api/caixa/categorias` | `{ nome, tipo: "entrada"\|"saida" }` → 201. Nome repetido no tipo: `409 categoria_repetida` |
| `PATCH /api/caixa/categorias/:id` | `{ nome?, ativo? }`. O tipo não muda |
| `GET /api/caixa/dia` | `{ hoje, saldo, dia }`: o dia aberto, senão o de hoje, senão `null` |
| `POST /api/caixa/dia/abrir` | `{ contado }` → 201 dia. `409 dia_ja_aberto`, `dia_anterior_aberto`, `dia_ja_fechado` |
| `POST /api/caixa/dia/fechar` | `{ contado }` → dia (fecha o dia aberto, mesmo de outra data). `409 sem_dia_aberto`, `saldo_mudou` |
| `GET /api/caixa/dias?pagina=` | `{ dias, total, pagina, por_pagina: 30 }`, o mais recente primeiro |
| `POST /api/caixa/dias/:id/reabrir` | Só o mais recente e fechado, sem outro dia aberto. `409 nao_e_o_ultimo_dia`, `dia_ja_aberto`, `dia_anterior_aberto` |
| `GET /api/caixa/lancamentos?de=&ate=&tipo=&situacao=&categoria=&cliente=&pagina=` | `{ lancamentos, total, totais: { entradas, saidas }, de, ate, pagina, por_pagina: 50 }`. Padrão: o mês atual; o período vale para `pago_em` (ou `vencimento`, se não pago). `situacao`: `pago`, `a_vencer`, `vencido` |
| `POST /api/caixa/lancamentos` | `{ tipo, descricao, valor, categoria_id, cliente_id?, forma?, vencimento? (hoje), observacao?, pago? }` → 201. `pago: true` exige o caixa de hoje aberto (`409 sem_dia_aberto`, `dia_anterior_aberto`) |
| `PATCH /api/caixa/lancamentos/:id` | Os mesmos campos, parcial (sem `pago`). Pago: valor e tipo só depois de estornar (`409 ja_pago`). Travado: `409 dia_fechado`. Estornado no meio: `409 lancamento_mudou` |
| `DELETE /api/caixa/lancamentos/:id` | Só a vencer → `{ ok: true }`. Pago: `409 ja_pago`; travado: `409 dia_fechado`; já excluído: `404` |
| `POST /api/caixa/lancamentos/:id/baixa` | A vencer → pago hoje. `409 ja_pago`, `sem_dia_aberto`, `dia_anterior_aberto` |
| `POST /api/caixa/lancamentos/:id/estorno` | Pago → a vencer. `409 nao_pago`, `dia_fechado` |
| `GET /api/caixa/dashboard?de=&ate=` | Saldo, período, a receber/a pagar (vencido, 7 e 30 dias), 12 meses, saídas por categoria, top 10 clientes e clientes em aberto |

**Dia de caixa (resposta):** `{ id, data, abertura_esperado, abertura_contado,
abertura_diferenca, aberto_em, aberto_por_nome, fechamento_esperado,
fechamento_contado, fechamento_diferenca, fechado_em, fechado_por_nome,
reaberturas }`. Esperado = saldo do sistema naquele momento; diferença =
contado − esperado (`null` no fechamento enquanto aberto).

**Lançamento (resposta):** `{ id, tipo, descricao, valor, categoria_id,
categoria_nome, cliente_id, cliente_nome, cliente_cnpj, forma, vencimento,
situacao, situacao_visivel, pago_em, dia_id, travado, observacao, criado_em,
atualizado_em }`. `situacao_visivel` acrescenta `vencido` (a vencer com
vencimento antes de hoje); `travado` é pago num dia já fechado.

**Saldo** = entradas pagas − saídas pagas, de todas as datas. A categoria
**Ajuste de caixa** (uma de entrada, uma de saída) acerta o saldo inicial e a
diferença da abertura.
