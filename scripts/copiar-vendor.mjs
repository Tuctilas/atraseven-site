/**
 * copiar-vendor.mjs | Copia Preact, hooks e htm de node_modules para
 * sistema/vendor/ (comitado: o site não tem build nem CDN).
 *
 *   npm run sistema:vendor     depois de mudar a versão no package.json
 *
 * O hooks importa "preact" pelo nome do pacote, o que o navegador só
 * resolve com import map — e import map é <script> inline, que a CSP
 * bloqueia. Por isso o import é reescrito para o arquivo vizinho.
 */
import { readFile, writeFile, mkdir } from "fs/promises";
import path from "path";
import { fileURLToPath } from "url";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const DESTINO = path.join(ROOT, "sistema", "vendor");

const ARQUIVOS = [
  ["node_modules/preact/dist/preact.module.js", "preact.module.js"],
  ["node_modules/preact/hooks/dist/hooks.module.js", "hooks.module.js"],
  ["node_modules/htm/dist/htm.module.js", "htm.module.js"],
];

await mkdir(DESTINO, { recursive: true });
for (const [origem, nome] of ARQUIVOS) {
  let codigo = await readFile(path.join(ROOT, origem), "utf8");
  // O .map não é copiado; sem esta linha o navegador procuraria por ele.
  codigo = codigo.replace(/\n?\/\/# sourceMappingURL=.*$/m, "");
  if (nome === "hooks.module.js") {
    const antes = codigo;
    codigo = codigo.replace(/from\s*["']preact["']/g, 'from"./preact.module.js"');
    if (codigo === antes) {
      console.error('✘ hooks.module.js não importa mais "preact" do jeito esperado; revise este script.');
      process.exit(1);
    }
  }
  if (/from\s*["'](?!\.\/)/.test(codigo)) {
    console.error(`✘ ${nome} ainda importa um pacote pelo nome; o navegador não resolve isso.`);
    process.exit(1);
  }
  await writeFile(path.join(DESTINO, nome), codigo);
  console.log(`+ sistema/vendor/${nome}`);
}
