-- Caixa e dashboard da empresa (só o admin). Valores em centavos inteiros.
-- Spec: docs/superpowers/specs/2026-11-29-caixa-dashboard-design.md
CREATE TABLE caixa_categorias (
  id        INTEGER PRIMARY KEY,
  nome      TEXT NOT NULL,
  tipo      TEXT NOT NULL CHECK (tipo IN ('entrada', 'saida')),
  ativo     INTEGER NOT NULL DEFAULT 1,
  criado_em TEXT NOT NULL,
  UNIQUE (tipo, nome COLLATE NOCASE)
);

-- Um dia de caixa por data (horário de Brasília). Aberto = fechado_em nulo.
CREATE TABLE caixa_dias (
  id                  INTEGER PRIMARY KEY,
  data                TEXT NOT NULL UNIQUE,
  abertura_esperado   INTEGER NOT NULL,
  abertura_contado    INTEGER NOT NULL,
  aberto_por          INTEGER NOT NULL REFERENCES usuarios_escritorio(id),
  aberto_em           TEXT NOT NULL,
  fechamento_esperado INTEGER,
  fechamento_contado  INTEGER,
  fechado_por         INTEGER REFERENCES usuarios_escritorio(id),
  fechado_em          TEXT,
  reaberturas         INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE caixa_lancamentos (
  id            INTEGER PRIMARY KEY,
  tipo          TEXT NOT NULL CHECK (tipo IN ('entrada', 'saida')),
  descricao     TEXT NOT NULL,
  valor         INTEGER NOT NULL CHECK (valor > 0),
  categoria_id  INTEGER NOT NULL REFERENCES caixa_categorias(id),
  cliente_id    INTEGER REFERENCES clientes(id),
  forma         TEXT CHECK (forma IS NULL OR forma IN ('dinheiro', 'pix', 'cartao', 'boleto', 'transferencia', 'outro')),
  vencimento    TEXT NOT NULL,
  situacao      TEXT NOT NULL CHECK (situacao IN ('a_vencer', 'pago')),
  pago_em       TEXT,
  dia_id        INTEGER REFERENCES caixa_dias(id),
  observacao    TEXT,
  criado_por    INTEGER NOT NULL REFERENCES usuarios_escritorio(id),
  criado_em     TEXT NOT NULL,
  atualizado_em TEXT NOT NULL,
  CHECK ((situacao = 'pago') = (pago_em IS NOT NULL AND dia_id IS NOT NULL))
);

CREATE INDEX idx_caixa_lanc_vencimento ON caixa_lancamentos (vencimento);
CREATE INDEX idx_caixa_lanc_pago_em ON caixa_lancamentos (pago_em);
CREATE INDEX idx_caixa_lanc_cliente ON caixa_lancamentos (cliente_id);

CREATE TABLE caixa_eventos (
  id         INTEGER PRIMARY KEY,
  alvo       TEXT NOT NULL CHECK (alvo IN ('lancamento', 'dia')),
  alvo_id    INTEGER NOT NULL,
  acao       TEXT NOT NULL,
  detalhe    TEXT,
  usuario_id INTEGER NOT NULL REFERENCES usuarios_escritorio(id),
  criado_em  TEXT NOT NULL
);

INSERT INTO caixa_categorias (nome, tipo, ativo, criado_em) VALUES
  ('Ajuste de caixa', 'entrada', 1, strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  ('Serviço/Manutenção', 'entrada', 1, strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  ('Venda de peças', 'entrada', 1, strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  ('Outras entradas', 'entrada', 1, strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  ('Ajuste de caixa', 'saida', 1, strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  ('Peças e material', 'saida', 1, strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  ('Salários', 'saida', 1, strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  ('Aluguel', 'saida', 1, strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  ('Impostos', 'saida', 1, strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  ('Contas (luz, água, internet)', 'saida', 1, strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  ('Outras saídas', 'saida', 1, strftime('%Y-%m-%dT%H:%M:%fZ', 'now'));
