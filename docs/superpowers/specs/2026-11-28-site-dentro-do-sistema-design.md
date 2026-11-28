# Site dentro do sistema — ATRA SEVEN

**Data:** 2026-11-28
**Status:** aprovada em 2026-11-28. Plano da Fase 1: `docs/superpowers/plans/2026-11-28-site-dentro-do-sistema-fase-1.md`
**Repositório:** `Tuctilas/atraseven-site` (**público**)
**Complementa:** `2026-11-27-sistema-relatorios-manutencao-design.md`

## 1. Objetivo

Levar para o sistema (`/sistema`, app do escritório) tudo o que hoje depende do
servidor no Render — a edição do conteúdo do site (`adm.html`), a leitura desse
conteúdo pelo site e o formulário de contato — e criar papéis no escritório:
só o **admin** edita o site e vê tudo; a **equipe** vê só o que precisa. No fim,
o Render é desligado.

### Critérios de sucesso

- O admin edita contato, fotos e textos do site numa tela do sistema; o
  visitante vê a mudança na próxima vez que abrir a página, sem esperar
  servidor nenhum acordar.
- Um usuário da equipe só vê Relatórios e Clientes; qualquer outra ação dá 403
  no servidor.
- Um pedido de orçamento enviado pelo site chega por e-mail e fica guardado no
  sistema, mesmo se o e-mail falhar.
- Uma publicação errada no site se desfaz em um clique.
- Ninguém precisa digitar (nem saber) a senha de outra pessoa.
- O Render é desligado sem perder nenhuma função. Custo: **R$ 0/mês**.

## 2. Contexto e restrições

| Item | Situação hoje / decisão |
|---|---|
| Conteúdo do site | `content.json` no bucket **público** `atrasevenfotos` (mesma conta Cloudflare do sistema), lido e escrito pela API Express no Render. Hoje: 9 fotos de apresentação e 10 de serviços, em `https://pub-291853dd93d44e30af1ee553fb6378dd.r2.dev/photos/…` |
| Área ADM | `adm.html` + `js/adm.js`, conta única no Render (bcrypt + JWT) |
| Formulário | `POST /api/contact` no Render: honeypot, Turnstile, 5 envios/hora por IP, e-mail pelo Resend |
| DNS | `atraseven.com.br` está na **HostGator**, não na Cloudflare; `www` aponta para o Pages. Por isso não dá para ligar um domínio próprio ao bucket |
| Escritório | Hoje todos os usuários são iguais (papel único `escritorio`) |
| Segredos | Senhas e chaves reais o usuário digita (`wrangler pages secret put`, painel). Nada de segredo ou dado real no repositório, que é público |
| Custo | Planos gratuitos da Cloudflare; Resend no plano atual |

## 3. Abordagem escolhida

**Tudo nas Pages Functions do sistema**, aproveitando o que já existe:

- Conteúdo do site (contato, fotos, textos) no **D1**, com histórico de versões.
  Na primeira leitura, o `content.json` atual é **importado sozinho**.
- Fotos do site continuam no bucket `atrasevenfotos` (binding novo `SITE`) e
  passam a ser servidas pelo **próprio site**, em `/fotos/<arquivo>`.
- Papéis, pedidos de orçamento e tokens de senha no D1.
- Textos aplicados **no servidor** (HTMLRewriter) antes de a página sair.

Alternativas descartadas:

- **Manter o `content.json` no R2 como fonte:** histórico e edição simultânea
  ficariam frágeis (cópias de arquivo, ETag), sem ganho em troca.
- **Manter o Render e o sistema chamar a API dele:** continua a espera do plano
  gratuito e duas pilhas para manter.
- **Domínio próprio para as fotos (`fotos.atraseven.com.br`):** exige o DNS do
  domínio na Cloudflare. Servir pelo próprio site dá o mesmo resultado sem
  mexer no DNS.

## 4. Fases

Cada fase é publicada e usada sozinha, e tem o próprio plano de implementação.

| Fase | Entrega | Depende de |
|---|---|---|
| 1 | Papéis; tela Site (contato, fotos, histórico); site lendo do sistema; fotos em `/fotos`; `adm.html` redireciona; logo nova; prévia ao compartilhar | — |
| 2 | Formulário no sistema; tela Pedidos; senha por e-mail (convite e "esqueci"); política de privacidade; desligar o Render | Secrets `RESEND_API_KEY` e `TURNSTILE_SECRET` no Pages |
| 3 | Textos do site editáveis | Fase 1 |

Na Fase 1 o formulário continua no Render (só sai na Fase 2).

## 5. Papéis no escritório (Fase 1)

### 5.1 Regras

- Coluna nova `papel` em `usuarios_escritorio`: `admin` ou `equipe`.
- A migração transforma todos os usuários existentes em `admin` (hoje há um).
- Usuários novos nascem `equipe`; o admin muda o papel na tela Usuários.
- Sempre existe pelo menos um admin ativo: rebaixar ou desativar o último
  admin ativo → 409 "Precisa haver pelo menos um admin ativo.". Ninguém rebaixa
  nem desativa a si mesmo (evita se trancar fora) → 409.
- O papel é lido do banco a cada requisição, junto com a sessão: a mudança vale
  na hora, sem novo login.
- `scripts/criar-usuario.mjs` cria o usuário como `admin`.

### 5.2 Permissões

No servidor, a declaração de rota passa a aceitar o papel `admin`. Papéis de
cada sessão: tablet → `[tablet]`; equipe → `[escritorio]`; admin →
`[escritorio, admin]`. A rota passa se algum dos papéis dela estiver na sessão.

| Ação | Tablet | Equipe | Admin |
|---|---|---|---|
| Relatórios: ver, buscar, imprimir | ✔ (como hoje) | ✔ | ✔ |
| Relatórios: marcar Recebido/Orçado, reabrir | — | ✔ | ✔ |
| Clientes e equipamentos: ver, cadastrar, editar | ✔ | ✔ | ✔ |
| Listar técnicos e tipos (filtros e tablets) | ✔ | ✔ | ✔ |
| Criar/editar técnicos; tipos, itens e ordem do checklist | — | — | ✔ |
| Tablets: autorizar, listar, revogar | — | — | ✔ |
| Usuários do escritório | — | — | ✔ |
| Site: conteúdo, fotos, histórico, textos | — | — | ✔ |
| Pedidos de orçamento | — | — | ✔ |

Rotas que passam de `["escritorio"]` para `["admin"]`: `POST /api/tablets/codigo`,
`GET /api/tablets`, `POST /api/tablets/:id/revogar`, todas as `/api/usuarios…`,
`POST /api/tecnicos`, `PATCH /api/tecnicos/:id`, `GET /api/tipos/:id` (só o
editor de checklist usa), `POST /api/tipos`, `PATCH /api/tipos/:id`,
`POST /api/tipos/:id/itens`, `PATCH /api/itens/:id`, `PUT /api/tipos/:id/ordem`.
As demais não mudam.

- `GET /api/sessao` e o login do escritório passam a devolver `admin: true | false`.
  O campo `papel` continua `"escritorio"` ou `"tablet"`, porque o front escolhe o
  app por ele.
- Front: o menu mostra só as seções permitidas; abrir à mão o endereço de uma
  seção proibida mostra "Sem permissão" com um link para Relatórios.
- Tela Usuários (só admin): coluna Papel com a troca Admin/Equipe.

## 6. Conteúdo do site (Fase 1; textos na Fase 3)

### 6.1 Modelo

Um documento JSON por versão:

```json
{
  "contato": {
    "whatsappRotulo": "+55 (31) 3033-0708",
    "whatsappNumero": "553130330708",
    "email": "vendas@atraseven.com.br",
    "linkedin": "linkedin.com/company/atra-seven"
  },
  "apresentacao": [{ "url": "/fotos/1795834363844-a1b2-galpao.jpg", "legenda": "", "posicao": "50% 50%" }],
  "servicos": { "1": [], "2": [], "3": [], "4": [], "5": [], "6": [] },
  "textos": { "sobre.titulo": "QUEM\nSOMOS" }
}
```

Normalização no servidor (as regras do `js/store.js` atual, mais estas):

- `apresentacao`: até 10 fotos; cada serviço: até 2; `legenda` até 140
  caracteres; `posicao` só no formato `N% N%` (0 a 100).
- `url`: só `/fotos/<arquivo>` (fotos do bucket do site). Qualquer outra é
  descartada.
- `contato`: `whatsappRotulo` até 40; `whatsappNumero` só dígitos, até 15;
  `email` até 120 e em formato de e-mail; `linkedin` até 200, sem `http(s)://`.
  Campo vazio volta ao padrão.
- `textos`: só chaves do catálogo (9.1), texto puro, limite por chave; quebra
  de linha só nas chaves multilinha. Até a Fase 3, sempre `{}`.

### 6.2 Versões

```sql
CREATE TABLE site_versoes (
  id        INTEGER PRIMARY KEY,
  conteudo  TEXT NOT NULL,                      -- JSON normalizado (6.1)
  origem    TEXT NOT NULL CHECK (origem IN ('importacao', 'edicao', 'restauracao')),
  salvo_por INTEGER REFERENCES usuarios_escritorio(id),  -- NULL na importação
  salvo_em  TEXT NOT NULL
);
```

- A versão atual é a de maior `id`. Cada salvamento insere uma linha nova; ficam
  as **30 mais recentes** (as mais antigas saem no mesmo salvamento).
- **Importação:** na primeira leitura com a tabela vazia, o servidor lê
  `content.json` do bucket, converte para o modelo 6.1 (troca
  `https://pub-…r2.dev/photos/X` por `/fotos/X`), normaliza e grava como
  `importacao`, com `INSERT … WHERE NOT EXISTS` para duas leituras simultâneas
  não gravarem duas vezes. Sem o arquivo, nasce com o contato padrão e sem fotos.
- **Edição simultânea:** salvar envia `base` (o `id` da versão que a tela
  carregou). Se a atual for outra → 409 "O site foi alterado por outra pessoa
  enquanto você editava. Recarregue para ver a versão atual." Nada é
  sobrescrito.
- **Restaurar** grava uma cópia da versão escolhida como versão nova
  (`restauracao`); o histórico nunca é reescrito.
- Resumo de cada versão (o que mudou em relação à anterior), calculado ao
  listar: "Contato", "Apresentação", "Serviço N", "Textos (n)".

### 6.3 Fotos do site

- Bucket `atrasevenfotos` (o de hoje), binding `SITE`, chaves em `photos/` (as
  atuais ficam onde estão).
- **Envio** — `POST /api/site/fotos` (admin), multipart, campo `foto`, até 5 MB.
  Aceita JPEG, PNG, WebP, GIF e AVIF **conferindo os primeiros bytes do
  arquivo**, não só o tipo declarado; o `Content-Type` gravado vem dessa
  conferência. Chave `photos/<data-hora>-<aleatório>-<nome-saneado>.<ext>`,
  gravada com `Cache-Control: public, max-age=31536000, immutable`. Resposta
  `{ url: "/fotos/<arquivo>" }`. Erros 413 e 415 com as mensagens claras de hoje.
- O front comprime antes de enviar, como o ADM de hoje: até 2000 px no lado
  maior, JPEG 0,85, fundo branco; GIF vai como está.
- **Entrega** — `GET /fotos/<arquivo>` (público, Function própria, fora do
  roteador da API para não levar `noindex`) lê `photos/<arquivo>` e responde com
  o tipo gravado, cache de 1 ano imutável, `ETag` e
  `X-Content-Type-Options: nosniff`. Arquivo inexistente ou nome com `/` ou `..`
  → 404.
- **Limpeza** — depois de cada salvamento ou restauração, o servidor apaga do
  bucket as fotos de `photos/` que (a) não aparecem em nenhuma das versões
  guardadas **e** (b) foram enviadas há mais de 24 h. A regra (a) garante que
  desfazer nunca aponta para foto apagada; a (b) protege envios ainda não
  salvos.

### 6.4 API

| Método e rota | Papel | Função |
|---|---|---|
| `GET /api/site/conteudo` | público | Conteúdo atual para o site: `contato`, `apresentacao`, `servicos` (sem `textos`). `ETag` = id da versão; `Cache-Control: no-cache` (o navegador revalida e recebe 304 se nada mudou) |
| `GET /api/site/admin` | admin | Versão atual completa, com `id` |
| `PUT /api/site/admin` | admin | `{ base, conteudo }` → grava versão nova → `{ versao }` |
| `POST /api/site/fotos` | admin | Envia foto → `{ url }` |
| `GET /api/site/versoes` | admin | Versões guardadas: id, data, quem, origem, resumo |
| `POST /api/site/versoes/:id/restaurar` | admin | `{ base }` → restaura como versão nova |

### 6.5 Tela Site (escritório, só admin)

Rota `#/site`, com as abas **Contato · Fotos · Textos** (Fase 3) **· Histórico**.

- **Contato:** os quatro campos.
- **Fotos:** apresentação (até 10) e um bloco por serviço (até 2): adicionar
  (com compressão), legenda, enquadramento (o mesmo seletor de ponto do ADM),
  mover para os lados, remover.
- Barra fixa **Publicar no site**, com aviso de alterações não publicadas (também
  ao trocar de tela).
- **Histórico:** versões (data, quem, resumo) com **Restaurar** e confirmação
  ("O site volta a ficar como estava em <data>. Continuar?").
- Link **Ver o site** (nova aba).
- A CSP de `/sistema` já permite `img-src 'self'`: as fotos em `/fotos` aparecem
  sem mudança.

### 6.6 Site público

- `js/content.js` passa a buscar `/api/site/conteudo` (mesmo endereço) e lê o
  modelo novo. Se falhar, mantém os padrões do HTML, como hoje.
- `js/config.js` perde `ATRA_API` na Fase 2 (o formulário ainda usa na Fase 1).
- CSP do site: `img-src` deixa de listar o `r2.dev` (as fotos saem de `'self'`).
- `adm.html` sai do repositório; `_redirects` ganha `/adm.html` e `/adm` →
  `/sistema/#/site` (301). Também saem `js/adm.js`, `adm-teste.html` e
  `js/adm-teste.js`.

### 6.7 Logo e prévia ao compartilhar (Fase 1)

- O símbolo da logo (A verde + engrenagem cinza) já está em
  `sistema/icones/logo-marca.svg`; o site ganha uma cópia em `img/logo-marca.svg`
  (o `build.mjs` passa a copiar `img/`).
- **Site:** o topo usa o símbolo no lugar da engrenagem girando (sem animação);
  o texto "ATRA SEVEN" continua.
- **Ícone da aba** (`favicon.svg`): silhueta do símbolo em branco sobre o
  quadrado verde, no estilo de hoje.
- **Sistema:** tela de entrada, menu e cabeçalho do relatório impresso usam o
  símbolo; ícones do app (192/512 px) regerados por `scripts/gerar-icones.mjs`.
- **Prévia:** imagem `img/compartilhar.png` (1200×630: símbolo, "ATRA SEVEN",
  "Assistência técnica em redutores e acoplamentos"), gerada uma vez (HTML +
  captura no Edge headless) e comitada. Metas `og:image` (endereço completo),
  `og:image:width`, `og:image:height`, `og:description`, `og:url`, `og:type`,
  `og:locale`, `og:site_name` e `twitter:card=summary_large_image`.
- **Dados estruturados:** `logo` passa a apontar para `img/logo.png` (512×512) em
  vez do `favicon.svg`.

## 7. Formulário de contato e Pedidos (Fase 2)

### 7.1 Envio

`POST /api/contato` (público), com o mesmo corpo de hoje: `nome`, `empresa`,
`telefone`, `email`, `setor`, `mensagem`, `consent`, `website` (honeypot) e
`cf-turnstile-response`. Passos, em ordem:

1. Honeypot preenchido → 200 `{ ok: true }` sem fazer nada.
2. Limite de 5 envios por hora por IP (`servidor/limites.js`, chave
   `contato:<ip>`) → 429 "Muitas solicitações de contato. Tente novamente em 1
   hora."
3. Turnstile obrigatório. Sem `TURNSTILE_SECRET` → 503 "Formulário indisponível
   no momento. Fale conosco pelo WhatsApp." e log de erro sem dados pessoais.
   Token inválido → 403 com a mensagem de hoje. Em desenvolvimento, as chaves de
   teste da Cloudflare ficam no `.dev.vars` (fora do git).
4. Validação e saneamento com as regras de hoje: nome e mensagem obrigatórios,
   consentimento, e-mail válido se vier, limites por campo, `<` `>` e
   caracteres de controle removidos, quebra de linha só na mensagem.
5. Grava em `pedidos` com status `novo`.
6. Envia o e-mail pelo Resend: mesmo remetente, destino `vendas@atraseven.com.br`
   (variável `CONTATO_DESTINO`), `reply_to` do visitante. Se falhar, grava
   `email_enviado = 0`, loga o motivo sem dados pessoais e responde OK ao
   visitante, porque o pedido está guardado.
7. Apaga os pedidos com mais de 12 meses.

`js/main.js` passa a enviar para `/api/contato` (mesmo endereço).

### 7.2 Tabela

```sql
CREATE TABLE pedidos (
  id             INTEGER PRIMARY KEY,
  nome           TEXT NOT NULL,
  empresa        TEXT NOT NULL DEFAULT '',
  telefone       TEXT NOT NULL DEFAULT '',
  email          TEXT NOT NULL DEFAULT '',
  setor          TEXT NOT NULL DEFAULT '',
  mensagem       TEXT NOT NULL,
  status         TEXT NOT NULL DEFAULT 'novo' CHECK (status IN ('novo', 'respondido')),
  email_enviado  INTEGER NOT NULL DEFAULT 0,
  criado_em      TEXT NOT NULL,
  respondido_em  TEXT,
  respondido_por INTEGER REFERENCES usuarios_escritorio(id)
);
CREATE INDEX pedidos_criado_em ON pedidos(criado_em);
```

O IP do visitante **não** é guardado.

### 7.3 API (só admin)

| Método e rota | Função |
|---|---|
| `GET /api/pedidos?status=&pagina=` | Lista, mais novos primeiro, 30 por página |
| `GET /api/pedidos/contagem` | `{ novos }` para o destaque no menu |
| `GET /api/pedidos/:id` | Detalhe |
| `PATCH /api/pedidos/:id` | `{ status: "novo" \| "respondido" }` |
| `DELETE /api/pedidos/:id` | Exclui (pedido de eliminação do titular, LGPD) |

### 7.4 Tela Pedidos (`#/pedidos`, só admin)

- **Lista:** data, nome, empresa, setor e status; novos em negrito com o ponto
  verde (como os relatórios não vistos); filtro por status; o menu mostra o
  número de novos.
- **Detalhe:** todos os campos e a mensagem; botões **Responder por e-mail**
  (`mailto:` com assunto "Seu pedido de orçamento — ATRA SEVEN"), **WhatsApp**
  (`wa.me` com o telefone, quando houver), **Marcar como respondido** / **Voltar
  para novo** e **Excluir** (com confirmação). Aviso quando o e-mail daquele
  pedido não foi enviado.

### 7.5 Política de privacidade

Atualizar `privacidade.html`:

- Seção 4: além do e-mail, os dados ficam guardados no sistema interno da ATRA
  SEVEN, hospedado na Cloudflare, acessível só aos administradores.
- Seção 5: no sistema, por até 12 meses, e depois apagados automaticamente; na
  caixa de e-mail, como hoje.
- Operadores: Cloudflare (hospedagem e verificação anti-robô) e Resend (envio
  do e-mail).
- Data da atualização.

## 8. Senha por e-mail (Fase 2)

### 8.1 Convite

- Na tela Usuários, o admin informa nome e e-mail, **sem senha**. A pessoa
  nasce Equipe (com Relatórios e Clientes); o admin muda o papel e os módulos
  depois, na tela Usuários. O servidor cria o usuário com `senha_hash` vazio (o login sempre falha, gastando
  o mesmo tempo de uma senha errada) e envia o convite com o link
  `https://www.atraseven.com.br/sistema/#/senha/<token>`, válido por **72 h**.
- A pessoa abre o link, define a senha (mínimo de 10 caracteres, com
  confirmação) e já entra.
- **Reenviar convite** gera um token novo e invalida o anterior, enquanto a
  pessoa não definiu a senha.
- `POST /api/usuarios` deixa de receber senha.

### 8.2 Esqueci minha senha

- Link na tela de entrada → a pessoa informa o e-mail → a resposta é sempre a
  mesma ("Se o e-mail estiver cadastrado e ativo, enviamos um link.") para não
  revelar quem tem conta.
- Link válido por **1 h**, uso único. Ao definir a senha nova, todas as sessões
  daquele usuário são encerradas.
- Limites: 5 pedidos por hora por IP e 3 por hora por e-mail.
- O admin também pode **Enviar link de nova senha** a alguém pela tela Usuários.

### 8.3 Tokens

```sql
CREATE TABLE tokens_senha (
  id         INTEGER PRIMARY KEY,
  usuario_id INTEGER NOT NULL REFERENCES usuarios_escritorio(id),
  finalidade TEXT NOT NULL CHECK (finalidade IN ('convite', 'redefinicao')),
  token_hash TEXT NOT NULL UNIQUE,
  expira_em  TEXT NOT NULL,
  usado_em   TEXT,
  criado_em  TEXT NOT NULL
);
```

- Token aleatório de 32 bytes; no banco só o SHA-256 (como as sessões). Um token
  novo para o mesmo usuário e finalidade invalida os anteriores. Usuário
  desativado: o link não vale.
- Rotas: `POST /api/escritorio/esqueci` (público), `POST /api/escritorio/senha/consultar`
  (público: `{ token }` → diz se vale e devolve nome e finalidade; o token vai no
  corpo, nunca no endereço, para não aparecer em log), `POST /api/escritorio/senha`
  (público: `{ token, senha }` → define a senha e cria a sessão),
  `POST /api/usuarios/:id/convite` e `POST /api/usuarios/:id/link-senha` (admin).
- E-mails: remetente "Sistema ATRA SEVEN <sistema@envio.atraseven.com.br>", texto
  simples, só com o nome e o link.
- `scripts/criar-usuario.mjs` continua para o primeiro admin e para recuperar o
  acesso se o e-mail falhar.

## 9. Textos do site (Fase 3)

### 9.1 Marcação e catálogo

- Os elementos editáveis do `index.html` ganham `data-texto="<chave>"` (ex.:
  `data-texto="sobre.titulo"`). O texto que está hoje no HTML é o padrão.
- O catálogo `servidor/site-textos.js` lista cada chave: seção, rótulo na tela,
  limite de caracteres e se aceita quebra de linha. Só chaves do catálogo são
  aceitas ao salvar.
- **Entram:** títulos e textos corridos de cada seção (topo, Quem somos, A
  empresa, Serviços, Setores, Missão, Diferenciais e Contato), nome e descrição
  dos 6 serviços e os itens de Setores e Diferenciais. Muda só o texto: a
  quantidade de serviços e de itens das listas continua a do HTML.
- **Ficam de fora:** menu, botões, rodapé, política de privacidade, título da
  aba e dados para o Google.

### 9.2 Aplicação no servidor

- `functions/index.js` atende `/`: busca o `index.html` estático (`env.ASSETS`),
  lê a versão atual e, com `HTMLRewriter`, troca o conteúdo de cada
  `[data-texto]` que tiver texto salvo. O texto é escapado (texto puro); `\n`
  vira `<br>` só nas chaves multilinha.
- `Cache-Control: no-cache` com `ETag` (versão do site + `ETag` do HTML).
- Se a leitura do banco falhar, serve o `index.html` sem trocas (os textos de
  hoje) e loga.
- `GET /api/site/admin` passa a devolver também o catálogo com os padrões, que o
  servidor lê dos `[data-texto]` do próprio `index.html` — nenhum texto
  duplicado no código.
- A tela Site ganha a aba **Textos**, agrupada por seção: cada campo mostra o
  texto atual (salvo ou padrão), o contador de caracteres e **Voltar ao texto
  original**.

## 10. Desligar o Render (fim da Fase 2)

1. O usuário cadastra os secrets no Pages, em produção e preview:
   `RESEND_API_KEY` e `TURNSTILE_SECRET` (eu passo os comandos; ele digita os
   valores).
2. Publicar a Fase 2 e conferir em produção: um pedido de teste e um convite.
3. Tirar do repositório: `js/api-example.js`, `js/store.js`, as dependências
   usadas só por eles (`express`, `multer`, `cors`, `express-rate-limit`,
   `bcryptjs`, `jsonwebtoken`, `nodemailer`, `dotenv`, `@aws-sdk/client-s3`),
   os scripts `start` e `main` do `package.json`, `ATRA_API` do `js/config.js`
   e o Render do `connect-src` da CSP; atualizar o README.
4. Apagar `admin.json` e `content.json` do bucket `atrasevenfotos` — com OK do
   usuário na hora (o conteúdo já está no D1).
5. O usuário suspende o serviço no Render e revoga, no painel da Cloudflare
   (R2 → tokens de API), a chave que o Render usava.
6. Opcional, com OK: desligar o acesso público `r2.dev` do bucket (as fotos já
   saem por `/fotos`).

## 11. Segurança

- Toda rota nova declara papel; as de admin são barradas no servidor (403), não
  só escondidas no menu.
- Fotos: tamanho, lista de formatos e conferência dos bytes iniciais;
  `Content-Type` definido pelo servidor; nomes saneados; a entrega só lê
  `photos/`.
- Textos e legendas são texto puro e são escapados ao entrar no HTML; o site não
  usa `innerHTML` com conteúdo salvo.
- Formulário: honeypot, Turnstile obrigatório, limite por IP, IP não gravado,
  limpeza em 12 meses e exclusão manual.
- Senhas: tokens de uso único guardados só como hash; resposta igual para e-mail
  cadastrado ou não; sessões encerradas ao redefinir.
- Segredos só como secrets do Pages; `.dev.vars` no `.gitignore`.
- Escritas continuam exigindo `Origin` do próprio site (regra atual do
  `servidor/app.js`), inclusive `POST /api/contato`.

## 12. Testes

Vitest (pool da Cloudflare, D1 e R2 locais):

- **Fase 1:** matriz de papéis (equipe → 403 nas rotas de admin; admin passa);
  último admin e auto-rebaixamento (409); papel vale na hora; importação do
  `content.json` com troca de URL e sem duplicar; salvar com `base` certa e
  errada (409); normalização (limites, URL fora de `/fotos` descartada);
  restaurar; poda em 30 versões; limpeza de fotos (não apaga referenciada nem
  recente); envio de foto (413, 415 pelos bytes, tipo gravado); `GET /fotos`
  (404, cabeçalhos); `GET /api/site/conteudo` (`ETag`, 304).
- **Fase 2:** contato (honeypot, limite, Turnstile válido/inválido/sem secret,
  validação, pedido gravado, e-mail falhando ainda responde OK, limpeza de 12
  meses) com Turnstile e Resend simulados; pedidos (lista, contagem, status,
  excluir, permissões); senha (convite, "esqueci" com resposta igual, token
  expirado, usado e substituído, sessões encerradas, limites).
- **Fase 3:** reescrita do HTML (troca, escape, `<br>` só em multilinha, chave
  fora do catálogo ignorada, banco fora do ar → HTML original) e padrões lidos
  do HTML.
- **E2E (Playwright):** admin troca o WhatsApp e uma foto na tela Site → o site
  mostra; restaurar pelo histórico volta ao anterior; equipe não vê os itens de
  admin; (Fase 3) admin troca um título → o site mostra.

## 13. Implantação

- Em cada fase: migração do D1 primeiro no preview e depois em produção (com OK
  na hora), deploy pelo push no `main` e verificação em produção.
- `wrangler.toml`: binding `SITE` → `atrasevenfotos` (produção) e um bucket novo
  `atraseven-site-preview` (preview, criado com OK); variáveis
  `SITE_R2DEV_ANTIGO` (prefixo `r2.dev` usado só na importação) e
  `CONTATO_DESTINO`.
- Fase 1 em produção: a primeira leitura do site faz a importação; conferir as
  19 fotos e o contato antes de anunciar.
- Depois da Fase 1, o ADM antigo para de valer (redireciona); o Render segue no
  ar só para o formulário até a Fase 2.

## 14. Fora do escopo

- Enviar o relatório ao cliente por e-mail; assinatura do cliente no tablet.
- Editar título da aba, descrição para o Google e dados estruturados.
- Mover o DNS do domínio para a Cloudflare.
- Aviso de pedido novo além do e-mail (WhatsApp, notificação no celular).
