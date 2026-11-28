-- O admin escolhe o que cada pessoa da equipe vê (tela Usuários). Padrão:
-- Relatórios e Clientes, como antes desta migração. O admin vê tudo.
ALTER TABLE usuarios_escritorio ADD COLUMN modulos TEXT NOT NULL DEFAULT 'relatorios,clientes';
