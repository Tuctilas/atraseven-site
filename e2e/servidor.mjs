/**
 * e2e/servidor.mjs | Servidor dos testes E2E (chamado pelo Playwright).
 * Usa um banco local SÓ dos testes (.wrangler/e2e), apagado a cada
 * execução: os testes não mexem no banco de desenvolvimento.
 *   1. monta public/;  2. aplica as migrações;  3. aplica a semente
 *   (scripts/semear-local.mjs);  4. sobe o Pages na porta 8799.
 */
import { spawn, spawnSync } from "child_process";
import { rmSync } from "fs";

const ESTADO = ".wrangler/e2e";
const rodar = (comando) => {
  const r = spawnSync(comando, { stdio: "inherit", shell: true });
  if (r.status !== 0) process.exit(r.status ?? 1);
};

rmSync(ESTADO, { recursive: true, force: true });
rodar("node build.mjs");
rodar(`npx wrangler d1 migrations apply atraseven-sistema --local --persist-to ${ESTADO}`);
rodar("node scripts/semear-local.mjs");
rodar(`npx wrangler d1 execute atraseven-sistema --local --persist-to ${ESTADO} --file=.wrangler/semente-local.sql`);

const servidor = spawn(`npx wrangler pages dev public --port 8799 --persist-to ${ESTADO}`, { stdio: "inherit", shell: true });
const parar = () => servidor.kill();
process.on("SIGINT", parar);
process.on("SIGTERM", parar);
servidor.on("exit", (codigo) => process.exit(codigo ?? 0));
