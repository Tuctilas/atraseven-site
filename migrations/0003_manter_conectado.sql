-- 0003_manter_conectado.sql | "Manter conectado neste computador" no login
-- do escritório: a sessão marcada vale 30 dias sem uso (as outras, 8 h).
ALTER TABLE sessoes ADD COLUMN lembrar INTEGER NOT NULL DEFAULT 0;
