-- O admin decide o que cada tablet pode fazer (tela Tablets). Padrão: tudo
-- liberado, como antes desta migração.
ALTER TABLE tablets ADD COLUMN pode_cadastrar_clientes INTEGER NOT NULL DEFAULT 1 CHECK (pode_cadastrar_clientes IN (0, 1));
ALTER TABLE tablets ADD COLUMN pode_cadastrar_equipamentos INTEGER NOT NULL DEFAULT 1 CHECK (pode_cadastrar_equipamentos IN (0, 1));
ALTER TABLE tablets ADD COLUMN pode_ver_historico INTEGER NOT NULL DEFAULT 1 CHECK (pode_ver_historico IN (0, 1));
