/**
 * semear-local.mjs | Dados de exemplo para testar o app no D1 LOCAL:
 * usuário do escritório, técnicos, um tipo de redutor com checklist, um
 * cliente com equipamento e um código de ativação de tablet fixo.
 *
 *   npm run sistema:semear-local
 *
 * O SQL vai para .wrangler/ (ignorado pelo git) e é aplicado com
 * --local. NUNCA use em produção: o código de ativação e a senha são
 * conhecidos (estão abaixo).
 *
 *   Escritório (admin): teste@atraseven.local / senha-local-123
 *   Escritório (equipe): equipe@atraseven.local / senha-local-123
 *   Código de ativação do tablet: 123456 (vale até 2099)
 */
import { writeFile, mkdir } from "fs/promises";
import path from "path";
import { fileURLToPath } from "url";
import { hashSenha, sha256Hex } from "../servidor/cripto.js";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const ARQUIVO = path.join(ROOT, ".wrangler", "semente-local.sql");
const agora = new Date().toISOString();
const q = (s) => (s === null ? "NULL" : `'${String(s).replace(/'/g, "''")}'`);

const { hash, salt } = await hashSenha("senha-local-123");
const ITENS = [
  ["Carcaça", "Estado geral da carcaça", "estado", null, null],
  ["Carcaça", "Respiro", "estado", null, null],
  ["Engrenagens", "Coroa", "estado", null, null],
  ["Engrenagens", "Sem-fim", "estado", null, null],
  ["Engrenagens", "Folga coroa/sem-fim", "medida", "mm", "0,10–0,25"],
  ["Rolamentos", "Rolamentos do eixo de entrada", "estado", null, null],
  ["Rolamentos", "Temperatura em teste", "medida", "°C", "até 80"],
  ["Geral", "Parecer técnico", "texto", null, null],
];

const sql = [
  // Só apaga o que este script cria, para poder rodar de novo.
  "DELETE FROM codigos_ativacao WHERE nome = 'Tablet de teste';",
  `INSERT OR IGNORE INTO usuarios_escritorio (nome, email, senha_hash, senha_salt, ativo, papel, criado_em) VALUES ('Escritório Teste', 'teste@atraseven.local', ${q(hash)}, ${q(salt)}, 1, 'admin', ${q(agora)});`,
  `INSERT OR IGNORE INTO usuarios_escritorio (nome, email, senha_hash, senha_salt, ativo, papel, criado_em) VALUES ('Equipe Teste', 'equipe@atraseven.local', ${q(hash)}, ${q(salt)}, 1, 'equipe', ${q(agora)});`,
  "UPDATE usuarios_escritorio SET papel = 'admin', ativo = 1 WHERE email = 'teste@atraseven.local';",
  `INSERT INTO codigos_ativacao (nome, codigo_hash, expira_em, criado_em) VALUES ('Tablet de teste', ${q(await sha256Hex("123456"))}, '2099-12-31T00:00:00.000Z', ${q(agora)});`,
  "INSERT INTO tecnicos (nome, ativo, criado_em) SELECT 'João Técnico', 1, " + q(agora) + " WHERE NOT EXISTS (SELECT 1 FROM tecnicos);",
  "INSERT INTO tecnicos (nome, ativo, criado_em) SELECT 'Maria Souza', 1, " + q(agora) + " WHERE (SELECT COUNT(*) FROM tecnicos) = 1;",
  "INSERT INTO tecnicos (nome, ativo, criado_em) SELECT 'Pedro Lima', 1, " + q(agora) + " WHERE (SELECT COUNT(*) FROM tecnicos) = 2;",
  `INSERT OR IGNORE INTO tipos_redutor (nome, ativo, criado_em) VALUES ('Coroa e sem-fim', 1, ${q(agora)});`,
  ...ITENS.map(
    ([secao, rotulo, formato, unidade, referencia], i) =>
      `INSERT INTO itens_checklist (tipo_id, secao, ordem, rotulo, formato, unidade, referencia, ativo, criado_em)
       SELECT id, ${q(secao)}, ${i + 1}, ${q(rotulo)}, ${q(formato)}, ${q(unidade)}, ${q(referencia)}, 1, ${q(agora)}
       FROM tipos_redutor WHERE nome = 'Coroa e sem-fim'
         AND NOT EXISTS (SELECT 1 FROM itens_checklist x JOIN tipos_redutor t ON t.id = x.tipo_id WHERE t.nome = 'Coroa e sem-fim' AND x.rotulo = ${q(rotulo)});`
  ),
  `INSERT INTO clientes (nome, cidade, criado_em, atualizado_em) SELECT 'Mineradora Alfa', 'Itabira', ${q(agora)}, ${q(agora)} WHERE NOT EXISTS (SELECT 1 FROM clientes WHERE nome = 'Mineradora Alfa');`,
  `INSERT INTO equipamentos (cliente_id, tipo_id, fabricante, modelo, numero_serie, tag, criado_em, atualizado_em)
   SELECT c.id, t.id, 'SEW', 'S67', 'SN-123', 'TR-01', ${q(agora)}, ${q(agora)} FROM clientes c, tipos_redutor t
   WHERE c.nome = 'Mineradora Alfa' AND t.nome = 'Coroa e sem-fim' AND NOT EXISTS (SELECT 1 FROM equipamentos WHERE tag = 'TR-01');`,
];

await mkdir(path.dirname(ARQUIVO), { recursive: true });
await writeFile(ARQUIVO, sql.join("\n") + "\n");
console.log(`✔ ${path.relative(ROOT, ARQUIVO)} gerado`);
