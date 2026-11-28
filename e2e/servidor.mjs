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

try {
  rmSync(ESTADO, { recursive: true, force: true });
} catch (erro) {
  console.error(`✘ Não deu para apagar ${ESTADO} (${erro.code}). Sobrou um servidor de testes rodando? Encerre o processo na porta 8799 e rode de novo.`);
  process.exit(1);
}
rodar("node build.mjs");
rodar(`npx wrangler d1 migrations apply atraseven-sistema --local --persist-to ${ESTADO}`);
rodar("node scripts/semear-local.mjs");
rodar(`npx wrangler d1 execute atraseven-sistema --local --persist-to ${ESTADO} --file=.wrangler/semente-local.sql`);

const servidor = spawn(`npx wrangler pages dev public --port 8799 --persist-to ${ESTADO}`, { stdio: "inherit", shell: true });
// Com shell, o processo filho é o cmd.exe: no Windows é preciso encerrar a
// árvore inteira, senão o workerd fica preso na porta 8799.
const parar = () => {
  if (process.platform === "win32") spawnSync(`taskkill /pid ${servidor.pid} /T /F`, { shell: true, stdio: "ignore" });
  else servidor.kill();
};
process.on("SIGINT", parar);
process.on("SIGTERM", parar);
process.on("exit", parar);
servidor.on("exit", (codigo) => process.exit(codigo ?? 0));
