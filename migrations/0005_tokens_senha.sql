-- 0005_tokens_senha.sql | Links de "criar senha" (convite) e "senha nova"
-- (esqueci minha senha). O banco guarda só o SHA-256 do token, como nas
-- sessões. Um token novo do mesmo usuário e da mesma finalidade marca os
-- anteriores como usados. Spec: docs/superpowers/specs/2026-11-28-site-dentro-do-sistema-design.md (8.3).
CREATE TABLE tokens_senha (
  id         INTEGER PRIMARY KEY,
  usuario_id INTEGER NOT NULL REFERENCES usuarios_escritorio(id),
  finalidade TEXT NOT NULL CHECK (finalidade IN ('convite', 'redefinicao')),
  token_hash TEXT NOT NULL UNIQUE,
  expira_em  TEXT NOT NULL,
  usado_em   TEXT,
  criado_em  TEXT NOT NULL
);
CREATE INDEX idx_tokens_senha_usuario ON tokens_senha(usuario_id, finalidade);
