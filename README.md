# ATRA SEVEN — Site Institucional

Site institucional da **ATRA SEVEN Assistência Técnica em Redutores e Acoplamentos**.

## Estrutura do Projeto

```
atraseven/
├── index.html          ← Página principal
├── css/
│   └── style.css       ← Todos os estilos
├── js/
│   ├── gear-bg.js      ← Canvas de engrenagens animadas no fundo
│   ├── main.js         ← Scroll reveal, menu mobile, envio do form
│   └── api-example.js  ← Exemplo de back-end Node.js (NÃO vai pro front)
├── assets/             ← Imagens, ícones, logos (adicionar aqui)
└── README.md
```

## Como rodar localmente

Basta abrir o `index.html` no navegador. Não há dependências de build.

```bash
# Ou use um servidor local simples com Node:
npx serve .

# Ou com Python:
python3 -m http.server 8000
```

## Funcionalidades

- Design dark cinematográfico inspirado no Terminal Industries
- Engrenagem SVG animada no logo (nav + hero)
- Canvas de engrenagens girando no fundo (5% de opacidade)
- Scroll reveal em todas as seções
- Ticker animado com os setores e serviços
- Layout responsivo


O site tem modo escuro: segue o tema do aparelho, e o botão do topo troca (a escolha fica guardada no navegador). Ele vale também no sistema (`/sistema`: botão "Modo escuro" no menu do escritório e no fim da tela de início do tablet), e a escolha é a mesma para os dois. As cores ficam em variáveis no começo de `css/style.css`.

## Deploy do site (frontend)

O site estático é publicado no **Cloudflare Pages** (projeto
`atraseven-site`) pela integração Git nativa: cada push na `main` publica a
pasta `public/`, conforme o `pages_build_output_dir` do `wrangler.toml`.
Sem token, sem GitHub Actions.

> **Não é Workers.** Não existe Worker nesta conta. Se o `wrangler.toml`
> for convertido para o formato de Worker (`[assets]`), o deploy quebra.

A pasta `public/` é **comitada** — não é artefato de build. O Cloudflare
serve ela direto, sem rodar `npm run build`. Ao alterar qualquer arquivo
de origem, rode o build e comite o resultado:

```bash
npm run build && git add public && git commit -m "Atualiza public/"
```

`build.mjs` usa lista de permissão (não de exclusão) de propósito: um
arquivo novo de back-end nunca vai para o site publicado por esquecimento.
Para publicar algo novo, adicione-o explicitamente ao array `FILES`.

### Domínio

O endereço oficial é **www.atraseven.com.br**. O domínio continua
**registrado e pago na HostGator** — nada é transferido para o Cloudflare,
e o registro.br não precisa ser acessado (ele apenas delega para
`ns636`/`ns637.hostgator.com.br`).

A ligação é feita em dois lugares:

| Onde | O quê |
|---|---|
| Cloudflare Pages → projeto → *Custom domains* | Registrar `www.atraseven.com.br` |
| cPanel HostGator → Zone Editor | `CNAME www → atraseven-site.pages.dev` |

O domínio raiz **continua na HostGator** e redireciona para o www — apex
não aceita CNAME. O redirect vem do `hostgator/.htaccess`, que precisa
estar na raiz do `public_html` (ver seção abaixo).

Ordem importa: registre o domínio no Pages **antes** de mudar o DNS, senão
o Cloudflare responde erro de host desconhecido enquanto propaga.

> **O DNS fica na HostGator de propósito.** Os e-mails da empresa
> (`vendas@atraseven.com.br`) são hospedados lá — `MX`, `SPF` e o
> subdomínio `mail` não devem ser alterados, e o plano da HostGator não
> deve ser cancelado.

### O que fica na HostGator

O `public_html` da HostGator deixa de servir o site e passa a servir só o
redirect da raiz para o www. Para isso, `hostgator/.htaccess` precisa ser
enviado por FTP/Gerenciador de Arquivos para a **raiz do `public_html`**.

Ele tem proteção contra loop (só redireciona quando o host não começa com
`www`), então pode ser enviado antes ou depois da mudança de DNS.

O `_redirects` (URLs do site Weebly antigo, ainda indexadas no Google) é
formato **exclusivo do Cloudflare Pages** — o Apache da HostGator ignora
esse arquivo. Se algum dia o site voltar para lá, as regras precisam ser
reescritas como `RewriteRule` no `.htaccess`, senão as URLs antigas viram
404.

### Verificar depois da virada

```bash
curl -sI https://www.atraseven.com.br/ | grep -iE "^(HTTP|server|cf-ray)"
```

Deve responder `HTTP/2 200` e `Server: cloudflare`. Se vier
`Server: Apache`, o DNS ainda não propagou ou o CNAME não foi salvo.

## Backend (API) e armazenamento

A API (`js/api-example.js`, Express) roda no **Render** e hoje cuida só do
**formulário de contato** (sai do Render na Fase 2 do
`docs/superpowers/specs/2026-11-28-site-dentro-do-sistema-design.md`). A
edição do site (contato e fotos) é a tela **Site** do sistema
(`/sistema/#/site`); o antigo `adm.html` redireciona para lá.
As rotas do ADM antigo (`/api/admin/*`) respondem **410** desde esta
mudança: o Render só atende o formulário de contato (`POST /api/contact`)
e a leitura pública `GET /api/content`. Assim ele não consegue mais apagar
nem trocar fotos do bucket que o site novo usa.

> **O envio de e-mail NÃO usa SMTP em produção.** A saída SMTP é bloqueada
> na rede do Render: a conexão com `mail.atraseven.com.br:587` fica
> pendurada até o proxy devolver 502, embora o mesmo servidor responda em
> ~1s de fora. Por isso o contato sai pela **API HTTP do Resend**. O
> caminho SMTP continua no código só para desenvolvimento local.

> Desde a Fase 1 do site no sistema, o site lê o conteúdo de
> `/api/site/conteudo` (D1 do sistema, com histórico) e as fotos de `/fotos/`
> (bucket `atrasevenfotos`, binding `SITE`). O `content.json` do bucket só
> serviu para a importação inicial; o Render não lê mais as fotos para o site.

O `js/store.js` **só lê** o `content.json` antigo: do R2, se as variáveis
`R2_*` existirem; senão, de `data/content.json` ou o conteúdo padrão. Ele não
grava nem apaga nada no R2. Variáveis de ambiente que o Render usa:

| Variável | Descrição |
|---|---|
| `RESEND_API_KEY` | Chave da API do Resend — **é o que envia o formulário em produção** |
| `RESEND_FROM` | Remetente, do subdomínio verificado (padrão: `Site ATRA SEVEN <site@envio.atraseven.com.br>`) |
| `CONTACT_EMAIL` | Caixa que recebe as solicitações (padrão: `vendas@atraseven.com.br`) |
| `TURNSTILE_SECRET` | Secret do Turnstile, o anti-robô do formulário (ver abaixo) |
| `SMTP_HOST` / `SMTP_USER` / `SMTP_PASS` | Só desenvolvimento local — inútil no Render, que bloqueia SMTP |

**Podem ser apagadas do Render** (painel do Render → *Environment*), porque o
ADM antigo foi desligado e o Render não escreve mais no R2:
`ADMIN_PASSWORD_HASH`, `JWT_SECRET`, `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`,
`R2_SECRET_ACCESS_KEY`, `R2_BUCKET` e `R2_PUBLIC_BASE` (e `ADMIN_EMAIL`, se
existir: o código não usa mais). Sem elas, o app sobe normalmente e o
`GET /api/content` do keep-alive devolve o conteúdo padrão. Depois de apagar,
revogue no Cloudflare (*R2 → Manage R2 API Tokens*) o token que o Render usava.

### Por que um subdomínio de envio

O Resend exige um domínio verificado por DNS. A verificação é feita em
**`envio.atraseven.com.br`**, e não no domínio raiz, de propósito: assim
os registros do Resend ficam isolados embaixo do subdomínio e o `MX`, o
`SPF` e o `DKIM` do apex — que carregam o e-mail da empresa — não são
tocados. Verificar o domínio raiz exigiria editar o `SPF` existente, que é
justamente o registro que não pode quebrar.

O visitante entra como `reply_to`, então responder a mensagem no cliente
de e-mail vai direto para ele, mesmo o remetente sendo do subdomínio.

## Segurança — decisões que não devem ser desfeitas

| Onde | Regra | Por quê |
|---|---|---|
| `api-example.js` | `app.set("trust proxy", 1)` | Sem isto, atrás do Render todos os visitantes compartilham um `req.ip` e os rate limits viram um balde global: 5 contatos/hora no site inteiro, e qualquer um tranca o login do ADM |
| `_headers` | `script-src` sem `'unsafe-inline'` | Não há `<script>` inline nem `onclick=` no HTML. Se voltar um handler inline ele para de funcionar — corrija o HTML, não afrouxe a CSP |
| `store.js` | Só lê o `content.json`; não grava nem apaga no R2 | O bucket é o mesmo do site novo (`atrasevenfotos`): o Render não tem por que trocar nem apagar fotos, e as chaves do R2 podem sair do ambiente dele |
| `api-example.js` | `requireTLS: true` no SMTP | Sem isso, se o servidor não oferecer STARTTLS a senha SMTP viaja em texto puro |
| `api-example.js` | `app.disable("x-powered-by")` | Não anunciar o framework/versão para casamento com CVEs |
| `api-example.js` | Handlers 404 e de erro em JSON | Sem eles, o Express responde a página HTML "Cannot GET" e transforma a rejeição de CORS num 500 com stack |

### Privacidade das solicitações de orçamento

O formulário de contato **não guarda nada**. A solicitação existe só para
virar e-mail (via Resend) e não é gravada em banco, no R2, nem em disco.
Nada a apagar depois do envio, porque nada é retido.

Em caso de FALHA no envio, o log registra apenas o motivo do erro — nunca
nome, e-mail ou telefone do visitante. O envio também nunca responde
"sucesso" sem ter saído: se o Resend recusar, a rota devolve 500 e o
visitante vê o erro, com o botão do WhatsApp como alternativa. Procure no
log do Render por `[contato] falha no envio` para diagnosticar o Resend.

### Limitação conhecida: rate limit por instância

Os limites de tentativas (`express-rate-limit`) usam memória local. Se o
Render rodar **mais de uma instância** da API, cada uma tem seu próprio
contador, e a proteção fica multiplicada pelo número de instâncias (um
teste real mostrou o contador saltando entre requisições). Para o login
isso é só defesa em profundidade — a proteção real é o bcrypt sobre uma
senha forte, que torna a força bruta online inviável de qualquer modo.
Para eliminar de vez, as opções são: fixar 1 instância no Render, um store
compartilhado (Redis), ou **Cloudflare Turnstile** no formulário de
contato (recomendado contra flood de e-mail, resolve na borda).

### Cloudflare Turnstile (anti-bot do formulário)

O código já está integrado, mas **inerte até ser ativado**. A validação
roda na própria API (`/api/contact`), não num Worker à parte. Para ligar:

1. Cloudflare → **Turnstile** → *Add widget*: nome livre, hostnames
   `atraseven.com.br` e `www.atraseven.com.br` (e `localhost` para testar),
   modo **Managed**. Isso gera um **sitekey** (público) e uma **secret**.
2. Cole o sitekey em `window.ATRA_TURNSTILE_SITEKEY`, em `js/config.js`,
   e rode `npm run build && git commit && git push`.
3. No Render, defina `TURNSTILE_SECRET` com a secret. **Save Changes.**

Degrada aberto de propósito: sem sitekey no front, nada de
`challenges.cloudflare.com` é carregado; sem `TURNSTILE_SECRET` no Render,
a validação é pulada (mas grita no log em produção). Assim o formulário
nunca quebra durante a virada — só passa a exigir o desafio quando os dois
lados estão configurados. A CSP em `_headers` já libera o domínio do
Turnstile (`script-src` e `frame-src`).

## Tecnologias

- HTML5 / CSS3 / JavaScript (vanilla, sem frameworks)
- Google Fonts: Bebas Neue + Barlow + Barlow Condensed
- Canvas API para o fundo de engrenagens
- Back-end Node.js/Express no Render + Cloudflare R2 para armazenamento

## Sistema de relatórios de manutenção (`/sistema` e `/api`)

Sistema interno para a equipe do galpão (tablets) montar relatórios de
manutenção que o escritório recebe e acompanha. Desenho completo em
`docs/superpowers/specs/2026-11-27-sistema-relatorios-manutencao-design.md`;
contrato da API (rotas, respostas, erros) em `docs/sistema-api.md`.

| Pasta | O quê |
|---|---|
| `servidor/` | API (módulos ES, sem dependências npm de runtime) |
| `functions/api/[[rota]].js` | Pages Function que repassa `/api/*` para `servidor/app.js` |
| `migrations/` | Esquema do banco D1 |
| `scripts/criar-usuario.mjs` | Gera o SQL do primeiro usuário do escritório |
| `test/` | Testes da API (Vitest no runtime da Cloudflare) |

```bash
npm test                      # testes da API
npm run sistema:migrar-local  # aplica as migrações no D1 local
npm run sistema:dev           # site + API em http://localhost:8788
```

> No PowerShell 5.1, o `>` grava o arquivo em UTF-16 e o `wrangler d1 execute --file` pode não conseguir ler. Gere o `.sql` do primeiro usuário pelo Git Bash, ou use `| Out-File -Encoding utf8 usuario.sql`.

> **Banco e fotos na Cloudflare.** Produção (`main`): D1 `atraseven-sistema` e bucket R2 privado `atraseven-sistema`. Previews (os outros branches): D1 `atraseven-sistema-preview` e bucket `atraseven-sistema-preview`, declarados em `[env.preview]` no `wrangler.toml`, para testar sem gravar na produção. Migração nova: `npx wrangler d1 migrations apply atraseven-sistema --remote` e `npx wrangler d1 migrations apply atraseven-sistema-preview --remote --env preview`. A do caixa é a `0007_caixa.sql` (rode nos dois bancos, produção e preview); a `0008_tipo_laudo_completo.sql` cadastra o tipo Laudo completo de redutor, com os ensaios opcionais desligados. Para voltar o banco a um ponto no tempo, use o Time Travel do D1 (`npx wrangler d1 time-travel info atraseven-sistema`). O site usa o bucket público `atrasevenfotos` (binding `SITE`; nos previews, `atraseven-site-preview`).

Decisões que não devem ser desfeitas:

| Onde | Regra | Por quê |
|---|---|---|
| `servidor/app.js` | Escrita só com `Origin` igual à do próprio site | Proteção contra CSRF, somada ao `SameSite=Strict` |
| `servidor/app.js` | Cabeçalhos de segurança postos no código | O `_headers` do Pages não se aplica a respostas de Functions |
| `servidor/rotas/fotos.js` | Tipo conferido pelos bytes, sem SVG | SVG executa script; o tipo declarado pelo navegador não é confiável |
| `servidor/rotas/fotos.js` | Bucket `atraseven-sistema` privado, download só pela API | Fotos de equipamentos de clientes não podem ficar públicas |
| `servidor/cripto.js` | PBKDF2 com 100 000 iterações | É o máximo que o Workers aceita |
| `servidor/rotas/sessao.js` | PBKDF2 roda mesmo com e-mail inexistente | Tempo de resposta igual não revela quais e-mails existem |
| `servidor/rotas/relatorios.js` | Checklist copiado na criação do relatório | Editar o modelo não pode mudar relatórios antigos |
| `servidor/limites.js` | A tentativa é contada antes de verificar; login certo devolve a vaga do IP | Requisições simultâneas não furam o limite, e o escritório que sai por um IP só não se tranca |
| `servidor/limites.js` | Chave já bloqueada não grava; o login conta o IP antes do e-mail; o login e a ativação apagam tentativas de mais de 1 dia, sessões e códigos vencidos | Uma inundação de pedidos não enche o banco nem gasta a cota diária de gravações, e o IP não fica guardado para sempre |
| `servidor/app.js` | Em produção, a API só atende nos endereços de `HOSTS_DA_API` | Cada deploy do Pages fica no ar para sempre no próprio endereço; sem a trava, um deploy antigo, com regras já corrigidas, usaria o banco real |
| `servidor/sessao.js` | Cookie `__Host-atra_sessao` | Só o www grava o cookie: outro subdomínio de `atraseven.com.br` (como a hospedagem da HostGator) não consegue pôr uma sessão dele no navegador de alguém |
| `servidor/app.js` | `X-Tecnico` conferido uma vez, antes da rota, em toda escrita do tablet | Nenhuma rota nova esquece de identificar o técnico |
| `migrations/` | `id_local` único em relatórios, peças, horas e fotos | A fila do tablet reenvia quando a rede falha; sem isso, cada reenvio vira uma duplicata |
| `servidor/rotas/tablets.js` | Cada erro de ativação conta contra todos os códigos válidos (5 erros invalidam) | Torna o chute do código inviável. Efeito colateral aceito: qualquer pessoa pode invalidar os códigos pendentes errando 5 vezes; basta o escritório gerar outro código |
| `sistema/js/fila.js` | Toda alteração do tablet passa pela fila no `localStorage` e só sai quando a API confirma | A rede do galpão falha; fechar o app ou perder o sinal não pode perder o que o técnico preencheu |
| `sistema/js/` | Criações mandam `id_local`; a fila manda o `X-Tecnico` de quem fez a alteração | Reenviar não duplica, e a autoria fica certa mesmo se outro técnico pegar o tablet antes de a alteração subir |
| `scripts/copiar-vendor.mjs` | Preact e htm em `sistema/vendor/`, com o import de `preact` reescrito | Sem CDN e sem import map: a CSP de `/sistema` não aceita script inline |
| `_headers` | `/sistema/*` desliga (`!`) a CSP e a Permissions-Policy do site e põe as próprias | O site bloqueia a câmera; sem o `!` o navegador aplicaria as duas CSPs juntas |
| `sistema/sw.js` | Service worker só para `/sistema/`, rede primeiro | Versão nova chega sempre que há internet; a `/api` nunca vem do cache |
| `sistema/js/relatorio-local.js` | Toda alteração do relatório passa por `aplicarAlteracao` (a mesma que vai para a fila), e ao abrir o relatório a fila é reaplicada sobre o que vem do servidor | Uma regra só para mostrar a alteração na hora e depois de recarregar; sem isso, o que ainda não subiu some da tela e o técnico lança de novo (duplica) |
| `sistema/js/api.js` | Toda requisição tem tempo limite (30 s; foto, 2 min) | Uma requisição pendurada no Wi-Fi do galpão travaria a fila do relatório para sempre |
| `sistema/js/escritorio/relatorio.js` | "Imprimir" carrega todas as fotos antes de chamar `print()` | As fotos carregam só quando aparecem na tela; sem isso, saem em branco no PDF |
| `sistema/js/escritorio/app.js` | O menu reconta os não vistos a cada troca de tela e ao abrir um relatório | Abrir o relatório é o que o marca como visto; contar só de minuto em minuto deixava o número errado |
| `playwright.config.mjs` | E2E no Edge do PC (`channel: "msedge"`), com banco próprio em `.wrangler/e2e` | Nada de navegador baixado, e os testes nunca mexem no banco de desenvolvimento |
| `servidor/rotas/usuarios.js` | A regra do último admin ativo fica dentro dos comandos (`UPDATE` e `DELETE` das sessões, no mesmo lote) | Dois admins que se rebaixam ao mesmo tempo não deixam o sistema sem admin, e trocar a senha sempre derruba as sessões antigas (os dois comandos valem juntos) |
| `servidor/site-versoes.js` | A importação só grava o padrão se o `content.json` não existir **ou não for JSON válido**; erro ao ler o bucket, ou fotos no arquivo que não batem com `SITE_R2DEV_ANTIGO`, não grava nada | Gravar o padrão num erro passageiro faria o site perder as fotos (a tabela deixaria de estar vazia, e a primeira publicação apagaria as fotos sem uso) |
| `servidor/site-fotos.js` | A limpeza só apaga foto que nenhuma versão guardada usa e que foi enviada há mais de 24 h; sem versões, não apaga nada | Restaurar nunca aponta para foto apagada, e foto enviada e ainda não publicada não some |
| `functions/fotos/[arquivo].js` | Fotos do site servidas fora da `/api` | A API responde com `noindex` e `no-store`; foto pública precisa de cache longo |
| `servidor/rotas/senha.js` | "Esqueci minha senha" responde igual para qualquer e-mail, e procurar a pessoa, criar o link e enviar ficam para depois da resposta (`waitUntil`) | Nem a resposta nem o tempo dela revelam quem tem acesso ao sistema |
| `servidor/rotas/senha.js` | Criar a senha pelo link é um lote só: cada comando leva a condição "o link ainda vale", e o link é marcado como usado no último | Link usado ou vencido nunca troca a senha, nem com dois pedidos ao mesmo tempo (duas abas, clique duplo) |
| `servidor/tokens-senha.js` | O link leva o token só depois do `#`, e a tela manda o token no corpo de um `POST` | O token não aparece em log nem no endereço da API |
| `servidor/tokens-senha.js` | O endereço do link é a origem do próprio pedido (sem variável `SITE_URL`), sempre com `https` fora do computador local | Na produção a API só atende no www (`HOSTS_DA_API`), então o link sai com o www; no preview e no computador, o link aponta para o banco onde o token foi gravado, sem configurar nada |
| `servidor/rotas/usuarios.js` | Trocar a senha pelo admin, desativar ou reativar marca os links pendentes da pessoa como usados, no mesmo lote e com a mesma condição do último admin | Reativar alguém não faz um link antigo voltar a valer, e um link de antes não troca a senha que o admin acabou de definir |
| `servidor/sessao.js` e `servidor/modulos.js` | Os módulos da equipe viram papéis `mod:<chave>`, lidos do banco a cada requisição; cada rota do escritório exige o módulo dela, e `["escritorio"]` fica só para as listas comuns, a sessão e o logout. As rotas de Usuários continuam `["admin"]` | O servidor barra (403) o que não foi liberado, mesmo que a tela mostre; a mudança vale na hora; e ninguém da equipe consegue se dar mais acesso |

### App do tablet (`/sistema`)

Para testar localmente:

```bash
npm run sistema:migrar-local   # esquema do D1 local
npm run sistema:semear-local   # dados de exemplo (também renova o código do tablet)
npm run sistema:dev            # monta public/ e sobe site + API + app
```

Abra `http://localhost:8788/sistema/` e ative com o código **123456**. Os dados de exemplo trazem os técnicos João, Maria e Pedro, o tipo "Coroa e sem-fim" com 8 itens, o cliente "Mineradora Alfa" com um equipamento, e o usuário do escritório `teste@atraseven.local` / `senha-local-123` (só no banco local).

- Se o D1 local foi criado antes da coluna `id_local` (commit `8a47307`), apague `.wrangler/state/v3/d1` e `.wrangler/state/v3/r2` e rode `npm run sistema:migrar-local` de novo.
- O app roda sem build: os arquivos de `sistema/` vão como estão. Depois de mudar algo em `sistema/`, `node build.mjs` (ou `npm run sistema:dev`) atualiza `public/sistema/`, que é comitada.
- Para atualizar o Preact ou o htm: mude a versão no `package.json`, rode `npm install` e `npm run sistema:vendor`.
- A logo do site, o favicon, os ícones do app e a prévia ao compartilhar saem de `npm run sistema:icones` (usa o Edge do PC pelo Playwright).
- O painel de navegador embutido do Claude não registra service worker. Para conferir o PWA, use o Chrome ou o Edge.

### App do escritório e testes E2E

- No PC, abra `/sistema/#/entrar` (ou o link "É do escritório?" da tela de ativação). Localmente, entre com `teste@atraseven.local` / `senha-local-123`.
- O menu mostra quantos relatórios enviados ainda não foram abertos. Os filtros da lista ficam no endereço: dá para recarregar e guardar nos favoritos.
- "Imprimir / Salvar PDF", no relatório, usa a impressão do navegador com uma folha própria (marca no topo, sem menu, fotos em grade).
- `npm run e2e` roda o caminho completo no Edge do PC (Playwright, sem baixar navegador): o escritório autoriza um tablet, dois tablets preenchem e enviam o mesmo relatório, e o escritório recebe e reabre. Também cobre o convite: o admin cadastra uma pessoa, e ela cria a senha pelo link e entra. Ele sobe um servidor próprio na porta 8799, com banco em `.wrangler/e2e`, recriado a cada execução.
- No login, "Manter conectado neste computador" deixa a sessão valer 30 dias sem uso naquele computador (sem marcar, 8 h). Mesmo em uso, ela vale no máximo 90 dias desde o login (sem marcar, 24 h). "Sair" encerra na hora; "Sair de todos os computadores", no menu, encerra todas as sessões da pessoa, inclusive a atual.

### Papéis e tela Site

- **Papéis:** `admin` vê e muda tudo (técnicos, tipos, tablets, usuários, o site, o caixa e o dashboard); `equipe` vê os módulos que o admin marca na tela Usuários. O primeiro usuário (`scripts/criar-usuario.mjs`) nasce admin; os criados pela tela nascem equipe, e o admin muda o papel em Usuários. Sempre sobra pelo menos um admin ativo.
- **O que cada pessoa da equipe vê:** em Usuários, a coluna **O que pode ver** tem uma caixa para cada módulo (Relatórios, Clientes, Técnicos, Tipos e checklists, Tablets e Site), que salva na hora. O padrão, para quem já existia e para quem é cadastrado, é Relatórios e Clientes. Usuários fica só com o admin, para ninguém conseguir se dar mais acesso. Vale na hora (basta a pessoa recarregar a página), e o servidor barra (403) o que não foi liberado, não só esconde no menu. Os nomes de clientes, equipamentos, técnicos e tipos continuam abertos para todo o escritório, porque várias telas usam. Liberar Tablets dá também o poder de autorizar tablets, que entram nos relatórios e nos clientes pelo galpão.
- **Usuário novo recebe convite e cria a própria senha:** em Usuários, o admin informa só o nome e o e-mail. A pessoa recebe por e-mail um link que vale 72 horas, cria a senha e já entra. Na tela aparece um cartão com o mesmo link e o botão **Copiar link**, para mandar pelo WhatsApp (sem a chave do Resend, ou se o e-mail não chegar). Enquanto a pessoa não cria a senha, a situação dela é "Convite pendente", com o botão **Reenviar convite** (o link anterior deixa de valer).
- **Link de nova senha:** para quem já tem senha, o botão **Link de nova senha** manda um link que vale 1 hora (por e-mail e no mesmo cartão). A senha de hoje continua valendo até o link ser usado. A tela não troca mais a senha de ninguém. Trocar a senha pela API, desativar ou reativar alguém derruba os links pendentes dessa pessoa.
- **Tela Site** (`/sistema/#/site`, para o admin e para quem tem o módulo Site): contato e fotos do site, publicados pela barra "Publicar no site". O Histórico guarda as 30 últimas versões e restaura qualquer uma. As fotos ficam no bucket `atrasevenfotos` e saem pelo próprio site em `/fotos/<arquivo>`; as que nenhuma versão usa são apagadas 24 h depois do envio.
- **Caixa e Dashboard** (`/sistema/#/caixa` e `#/dashboard`, **só o admin**, não é módulo): entradas e saídas (pagas ou a vencer), abertura e fechamento do caixa por dia com o dinheiro contado e a diferença, e o dashboard com saldo, resultado do mês, o que vence, gráficos de 12 meses e por categoria e os clientes que mais trouxeram receita ou têm valor em aberto. O lançamento pode ser ligado a um cliente do cadastro, mas nada do caixa aparece em Clientes, Relatórios ou no tablet. Valores em centavos; detalhes em `docs/sistema-api.md`.
- Localmente, a equipe entra com `equipe@atraseven.local` / `senha-local-123`. O E2E (`npm run e2e`) também cobre a tela Site e a liberação por módulo (o admin marca o Site para a equipe, e ela vê no menu).

### Senha por e-mail

- Na entrada do escritório, **Esqueci minha senha** pede o e-mail e manda um link para criar uma senha nova, que vale por 1 hora. A tela responde sempre do mesmo jeito, tenha ou não cadastro. Ao salvar a senha nova, a pessoa já entra, e as outras sessões dela são encerradas.
- Os e-mails saem pelo Resend, pela mesma conta e pelo mesmo domínio de envio do formulário do site, com o remetente `sistema@envio.atraseven.com.br`.
- **Chave do Resend em produção (uma vez só):** no terminal, na pasta do projeto, rode o comando abaixo e, quando ele pedir, cole a mesma chave que está no Render (Environment → `RESEND_API_KEY`). A chave não aparece na tela, não vai para o repositório e passa a valer na próxima publicação.

  ```bash
  npx wrangler pages secret put RESEND_API_KEY --project-name atraseven-site
  ```

- **Sem a chave**, o "Esqueci minha senha" não envia nada (a tela mostra a mesma mensagem, que manda falar com o administrador), e o admin manda o link de senha nova pela tela Usuários (botão **Link de nova senha**, que mostra o link para copiar).
- O endereço dos links é o do próprio pedido, sem nada para configurar: na produção, sempre `https://www.atraseven.com.br` (a API só atende ali); no preview, o endereço do preview; no computador, o servidor local (`http://localhost:8788`, ou `http://localhost:8799` no E2E). Uma `SITE_URL` que tenha sobrado num `.dev.vars` antigo não é mais lida.

### Segurança e cópias de segurança

- **`HOSTS_DA_API`.** Cada deploy do Pages continua no ar no próprio endereço (`<hash>.atraseven-site.pages.dev`). Em produção, a API só atende nos endereços desta variável (`[vars]` do `wrangler.toml`, hoje `www.atraseven.com.br`; lista separada por vírgula). Em qualquer outro, responde 404 sem tocar no banco. O preview não tem a variável e atende em qualquer endereço; `localhost` sempre passa. Se o sistema ganhar outro endereço oficial, acrescente-o à lista.
- **Cópias, toda semana.** As cópias têm dados pessoais e hashes de senha: guarde fora do repositório (pasta pessoal com cópia na nuvem, ou disco externo), **nunca no git**. A pasta `backups/` está no `.gitignore` só por segurança: tire o arquivo de lá depois de gerar.

  ```bash
  # Banco (D1): um arquivo .sql por semana
  npx wrangler d1 export atraseven-sistema --remote --output=backups/AAAA-MM-DD.sql

  # Voltar o banco a um ponto no tempo (Time Travel do D1, automático): ver onde está
  npx wrangler d1 time-travel info atraseven-sistema

  # Fotos (R2 não guarda versões): "copy", nunca "sync", para a cópia não apagar o que sumiu.
  # "r2-leitura" é um remoto do rclone com um token do R2 SÓ DE LEITURA, limitado a estes dois buckets.
  rclone copy r2-leitura:atraseven-sistema "<pasta das cópias>/atraseven-sistema"
  rclone copy r2-leitura:atrasevenfotos "<pasta das cópias>/atrasevenfotos"
  ```

- **Tablet perdido ou levado:** revogue na tela **Tablets** do sistema (`/sistema/#/tablets`). Ele perde o acesso na hora. Um tablet parado há 90 dias também perde o acesso sozinho.
