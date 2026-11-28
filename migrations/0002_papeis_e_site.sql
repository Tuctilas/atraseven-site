-- 0002_papeis_e_site.sql | Papéis do escritório e conteúdo do site.
-- Spec: docs/superpowers/specs/2026-11-28-site-dentro-do-sistema-design.md (5 e 6.2).

-- Papel de cada usuário do escritório: admin (vê e muda tudo, inclusive o
-- site) ou equipe (Relatórios e Clientes). Quem já existe vira admin; os
-- novos nascem equipe e o admin muda na tela Usuários.
ALTER TABLE usuarios_escritorio ADD COLUMN papel TEXT NOT NULL DEFAULT 'equipe' CHECK (papel IN ('admin', 'equipe'));
UPDATE usuarios_escritorio SET papel = 'admin';

-- Conteúdo do site (contato e fotos; textos na Fase 3), uma linha por
-- versão publicada. A atual é a de maior id; ficam as 30 mais recentes.
-- salvo_por é NULL na importação do content.json antigo. AUTOINCREMENT:
-- o id nunca se repete, nem depois de apagar todas as versões (o site usa
-- o id no ETag).
CREATE TABLE site_versoes (
  id        INTEGER PRIMARY KEY AUTOINCREMENT,
  conteudo  TEXT NOT NULL,
  origem    TEXT NOT NULL CHECK (origem IN ('importacao', 'edicao', 'restauracao')),
  salvo_por INTEGER REFERENCES usuarios_escritorio(id),
  salvo_em  TEXT NOT NULL
);
