/**
 * criar-usuario.mjs | Gera o SQL que cria um usuário do escritório.
 * Usado só para o PRIMEIRO usuário, que nasce admin; os demais são criados pela tela (como equipe).
 *
 *   node scripts/criar-usuario.mjs "Nome" email@atraseven.com.br "senha com 10+ caracteres" > usuario.sql
 *   npx wrangler d1 execute atraseven-sistema --local --file usuario.sql    (ou --remote)
 *
 * O .sql contém o hash da senha: apague depois de usar (o .gitignore já o
 * ignora — o repositório é público).
 */
import { hashSenha } from "../servidor/cripto.js";

const [nome, email, senha] = process.argv.slice(2);
if (!nome || !email || !senha || senha.length < 10) {
  console.error('Uso: node scripts/criar-usuario.mjs "Nome" email "senha (mínimo 10 caracteres)" > usuario.sql');
  process.exit(1);
}

const sql = (s) => `'${s.replace(/'/g, "''")}'`;
const { hash, salt } = await hashSenha(senha);
console.log(
  "INSERT INTO usuarios_escritorio (nome, email, senha_hash, senha_salt, ativo, papel, criado_em) VALUES " +
    `(${sql(nome)}, ${sql(email.trim().toLowerCase())}, ${sql(hash)}, ${sql(salt)}, 1, 'admin', ${sql(new Date().toISOString())});`
);
