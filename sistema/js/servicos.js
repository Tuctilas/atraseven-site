/**
 * servicos.js | As instâncias únicas do app no navegador: API, técnico
 * atual, fila de salvamento, fila de fotos e avisos (toasts). As telas
 * importam daqui; a lógica fica nos módulos testáveis.
 */
import { criarApi } from "./api.js";
import { criarTecnicoAtual } from "./tecnico.js";
import { criarFila } from "./fila.js";
import { criarFilaFotos, armazemIndexedDb } from "./fotos.js";

/** Eventos do app: "sessao-perdida", "aviso", "contagem" (escritório: reconta os não vistos). */
export const eventos = new EventTarget();

export function avisar(texto, tipo = "info") {
  eventos.dispatchEvent(new CustomEvent("aviso", { detail: { texto, tipo } }));
}

export const tecnico = criarTecnicoAtual({ armazenamento: localStorage });

export const api = criarApi({
  fetch: (...args) => fetch(...args),
  tecnicoId: () => tecnico.obter()?.id ?? null,
  aoPerderSessao: () => eventos.dispatchEvent(new Event("sessao-perdida")),
});

export const fila = criarFila({ api, armazenamento: localStorage });
export const filaFotos = criarFilaFotos({ api, armazem: armazemIndexedDb() });

/** Novo id_local para uma criação (relatório, peça, hora, foto). */
export const novoIdLocal = () => crypto.randomUUID();

// Voltou a conexão ou o app voltou para a frente: tenta o que ficou pendente.
const acordarTudo = () => {
  fila.acordar();
  filaFotos.acordar();
};
addEventListener("online", acordarTudo);
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible") acordarTudo();
});
acordarTudo();

// Toque ou tecla adia o fim dos 10 minutos do técnico; a cada 30 s confere.
for (const tipo of ["pointerdown", "keydown"]) document.addEventListener(tipo, () => tecnico.tocar(), { passive: true });
setInterval(() => tecnico.conferir(), 30 * 1000);
