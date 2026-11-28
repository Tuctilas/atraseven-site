-- 0001_inicial.sql | Esquema inicial do sistema de relatórios de manutenção.
-- Datas em ISO-8601 UTC (TEXT). Booleanos como INTEGER 0/1.
-- id_local (relatorios, fotos, pecas, horas): identificador que o tablet
-- gera ao criar o registro. Se a fila do tablet reenviar a mesma criação
-- (a resposta se perdeu), o servidor devolve o registro que já existe em vez
-- de duplicar. UNIQUE aceita vários NULL (registros criados sem id_local).

CREATE TABLE clientes (
  id            INTEGER PRIMARY KEY,
  nome          TEXT NOT NULL,
  cnpj          TEXT,
  cidade        TEXT,
  contato       TEXT,
  criado_em     TEXT NOT NULL,
  atualizado_em TEXT NOT NULL
);

CREATE TABLE tipos_redutor (
  id        INTEGER PRIMARY KEY,
  nome      TEXT NOT NULL UNIQUE COLLATE NOCASE,
  ativo     INTEGER NOT NULL DEFAULT 1,
  criado_em TEXT NOT NULL
);

CREATE TABLE itens_checklist (
  id         INTEGER PRIMARY KEY,
  tipo_id    INTEGER NOT NULL REFERENCES tipos_redutor(id),
  secao      TEXT NOT NULL,
  ordem      INTEGER NOT NULL,
  rotulo     TEXT NOT NULL,
  formato    TEXT NOT NULL CHECK (formato IN ('estado', 'medida', 'texto')),
  unidade    TEXT,
  referencia TEXT,
  ativo      INTEGER NOT NULL DEFAULT 1,
  criado_em  TEXT NOT NULL
);
CREATE INDEX idx_itens_checklist_tipo ON itens_checklist(tipo_id, ordem);

CREATE TABLE equipamentos (
  id            INTEGER PRIMARY KEY,
  cliente_id    INTEGER NOT NULL REFERENCES clientes(id),
  tipo_id       INTEGER NOT NULL REFERENCES tipos_redutor(id),
  fabricante    TEXT,
  modelo        TEXT,
  numero_serie  TEXT,
  tag           TEXT,
  observacoes   TEXT,
  criado_em     TEXT NOT NULL,
  atualizado_em TEXT NOT NULL
);
CREATE INDEX idx_equipamentos_cliente ON equipamentos(cliente_id);

CREATE TABLE tecnicos (
  id        INTEGER PRIMARY KEY,
  nome      TEXT NOT NULL,
  ativo     INTEGER NOT NULL DEFAULT 1,
  criado_em TEXT NOT NULL
);

CREATE TABLE usuarios_escritorio (
  id         INTEGER PRIMARY KEY,
  nome       TEXT NOT NULL,
  email      TEXT NOT NULL UNIQUE COLLATE NOCASE,
  senha_hash TEXT NOT NULL,
  senha_salt TEXT NOT NULL,
  ativo      INTEGER NOT NULL DEFAULT 1,
  criado_em  TEXT NOT NULL
);

CREATE TABLE tablets (
  id            INTEGER PRIMARY KEY,
  nome          TEXT NOT NULL,
  criado_em     TEXT NOT NULL,
  ultimo_uso_em TEXT,
  revogado_em   TEXT
);

-- nome: nome que o tablet vai receber ao ser ativado (ex.: "Tablet 1").
CREATE TABLE codigos_ativacao (
  id                 INTEGER PRIMARY KEY,
  nome               TEXT NOT NULL,
  codigo_hash        TEXT NOT NULL,
  expira_em          TEXT NOT NULL,
  usado_em           TEXT,
  tentativas_erradas INTEGER NOT NULL DEFAULT 0,
  criado_em          TEXT NOT NULL
);

CREATE TABLE sessoes (
  id         INTEGER PRIMARY KEY,
  tipo       TEXT NOT NULL CHECK (tipo IN ('escritorio', 'tablet')),
  ref_id     INTEGER NOT NULL,
  token_hash TEXT NOT NULL UNIQUE,
  expira_em  TEXT NOT NULL,
  criado_em  TEXT NOT NULL
);
CREATE INDEX idx_sessoes_ref ON sessoes(tipo, ref_id);

CREATE TABLE tentativas (
  chave         TEXT PRIMARY KEY,
  janela_inicio TEXT NOT NULL,
  contagem      INTEGER NOT NULL
);

CREATE TABLE relatorios (
  id                  INTEGER PRIMARY KEY,
  id_local            TEXT UNIQUE,
  numero_os           TEXT NOT NULL,
  equipamento_id      INTEGER NOT NULL REFERENCES equipamentos(id),
  tipo_id             INTEGER NOT NULL REFERENCES tipos_redutor(id),
  defeito_relatado    TEXT,
  observacoes         TEXT,
  status              TEXT NOT NULL DEFAULT 'em_andamento'
                      CHECK (status IN ('em_andamento', 'enviado', 'recebido', 'orcado')),
  criado_por          INTEGER NOT NULL REFERENCES tecnicos(id),
  criado_em           TEXT NOT NULL,
  atualizado_por      INTEGER REFERENCES tecnicos(id),
  atualizado_em       TEXT NOT NULL,
  enviado_por         INTEGER REFERENCES tecnicos(id),
  enviado_em          TEXT,
  visto_escritorio_em TEXT
);
CREATE INDEX idx_relatorios_status ON relatorios(status, atualizado_em);
CREATE INDEX idx_relatorios_equipamento ON relatorios(equipamento_id);
CREATE INDEX idx_relatorios_os ON relatorios(numero_os);

CREATE TABLE relatorio_itens (
  id             INTEGER PRIMARY KEY,
  relatorio_id   INTEGER NOT NULL REFERENCES relatorios(id),
  secao          TEXT NOT NULL,
  ordem          INTEGER NOT NULL,
  rotulo         TEXT NOT NULL,
  formato        TEXT NOT NULL CHECK (formato IN ('estado', 'medida', 'texto')),
  unidade        TEXT,
  referencia     TEXT,
  valor_estado   TEXT CHECK (valor_estado IS NULL OR valor_estado IN ('ok', 'atencao', 'substituir', 'na')),
  valor_numero   REAL,
  valor_texto    TEXT,
  observacao     TEXT,
  atualizado_por INTEGER REFERENCES tecnicos(id),
  atualizado_em  TEXT
);
CREATE INDEX idx_relatorio_itens_relatorio ON relatorio_itens(relatorio_id, ordem);

CREATE TABLE fotos (
  id           INTEGER PRIMARY KEY,
  relatorio_id INTEGER NOT NULL REFERENCES relatorios(id),
  id_local     TEXT UNIQUE,
  r2_chave     TEXT NOT NULL UNIQUE,
  mime         TEXT NOT NULL,
  etapa        TEXT NOT NULL CHECK (etapa IN ('chegada', 'desmontagem', 'dano', 'montagem', 'outro')),
  legenda      TEXT,
  bytes        INTEGER NOT NULL,
  enviado_por  INTEGER NOT NULL REFERENCES tecnicos(id),
  criado_em    TEXT NOT NULL
);
CREATE INDEX idx_fotos_relatorio ON fotos(relatorio_id);

CREATE TABLE pecas (
  id             INTEGER PRIMARY KEY,
  relatorio_id   INTEGER NOT NULL REFERENCES relatorios(id),
  id_local       TEXT UNIQUE,
  descricao      TEXT NOT NULL,
  quantidade     REAL NOT NULL,
  situacao       TEXT NOT NULL CHECK (situacao IN ('trocada', 'necessaria')),
  atualizado_por INTEGER REFERENCES tecnicos(id),
  atualizado_em  TEXT,
  criado_em      TEXT NOT NULL
);
CREATE INDEX idx_pecas_relatorio ON pecas(relatorio_id);

CREATE TABLE horas (
  id           INTEGER PRIMARY KEY,
  relatorio_id INTEGER NOT NULL REFERENCES relatorios(id),
  id_local     TEXT UNIQUE,
  tecnico_id   INTEGER NOT NULL REFERENCES tecnicos(id),
  data         TEXT NOT NULL,
  horas        REAL NOT NULL,
  atividade    TEXT,
  criado_em    TEXT NOT NULL
);
CREATE INDEX idx_horas_relatorio ON horas(relatorio_id);

CREATE TABLE eventos (
  id           INTEGER PRIMARY KEY,
  relatorio_id INTEGER NOT NULL REFERENCES relatorios(id),
  ator_tipo    TEXT NOT NULL CHECK (ator_tipo IN ('tecnico', 'escritorio')),
  ator_id      INTEGER NOT NULL,
  acao         TEXT NOT NULL CHECK (acao IN ('criado', 'enviado', 'status', 'reaberto')),
  detalhe      TEXT,
  criado_em    TEXT NOT NULL
);
CREATE INDEX idx_eventos_relatorio ON eventos(relatorio_id);
