/**
 * fotos.js | Fotos do tablet: compressão (lado maior 1600 px, JPEG 0,8) e
 * fila de envio própria, porque foto é binária e não cabe no localStorage.
 * A foto fica no IndexedDB até o servidor confirmar; falhou, a miniatura
 * mostra "Tentar de novo". Cada foto leva id_local: reenviar não duplica.
 */
import { ErroApi } from "./api.js";

export const LADO_MAXIMO = 1600;
export const QUALIDADE_JPEG = 0.8;

/** Tamanho final mantendo a proporção; foto pequena não é ampliada. */
export function dimensoesAlvo(largura, altura, ladoMax = LADO_MAXIMO) {
  const maior = Math.max(largura, altura);
  if (maior <= ladoMax) return { largura, altura };
  const fator = ladoMax / maior;
  return { largura: Math.round(largura * fator), altura: Math.round(altura * fator) };
}

/** Só no navegador: reduz e converte para JPEG. Devolve um Blob. */
export async function comprimir(arquivo) {
  const imagem = await createImageBitmap(arquivo, { imageOrientation: "from-image" });
  const { largura, altura } = dimensoesAlvo(imagem.width, imagem.height);
  const tela = document.createElement("canvas");
  tela.width = largura;
  tela.height = altura;
  tela.getContext("2d").drawImage(imagem, 0, 0, largura, altura);
  imagem.close();
  return new Promise((ok, falha) =>
    tela.toBlob((blob) => (blob ? ok(blob) : falha(new Error("Não foi possível comprimir a foto."))), "image/jpeg", QUALIDADE_JPEG)
  );
}

/** Armazém no IndexedDB (navegador). Registros: { idLocal, relatorioId, blob, etapa, legenda, tecnicoId, estado, mensagem, criadaEm }. */
export function armazemIndexedDb(nome = "atra_fotos") {
  const aberto = new Promise((ok, falha) => {
    const pedido = indexedDB.open(nome, 1);
    pedido.onupgradeneeded = () => pedido.result.createObjectStore("fotos", { keyPath: "idLocal" });
    pedido.onsuccess = () => ok(pedido.result);
    pedido.onerror = () => falha(pedido.error);
  });
  const operar = (modo, fn) =>
    aberto.then(
      (db) =>
        new Promise((ok, falha) => {
          const tx = db.transaction("fotos", modo);
          const pedido = fn(tx.objectStore("fotos"));
          tx.oncomplete = () => ok(pedido.result);
          tx.onerror = () => falha(tx.error);
        })
    );
  return {
    listar: () => operar("readonly", (s) => s.getAll()),
    salvar: (registro) => operar("readwrite", (s) => s.put(registro)),
    remover: (idLocal) => operar("readwrite", (s) => s.delete(idLocal)),
  };
}

/** Armazém em memória (testes). */
export function armazemMemoria() {
  const dados = new Map();
  return {
    listar: async () => [...dados.values()].map((r) => ({ ...r })),
    salvar: async (r) => void dados.set(r.idLocal, { ...r }),
    remover: async (idLocal) => void dados.delete(idLocal),
  };
}

/**
 * @param {object} deps
 * @param {{ chamar: Function }} deps.api
 * @param {{ listar, salvar, remover }} deps.armazem
 * @param {() => string} [deps.gerarId]
 */
export function criarFilaFotos({ api, armazem, gerarId = () => crypto.randomUUID() }) {
  const ouvintes = new Set();
  const enviando = new Set();

  const emitir = (evento) => {
    for (const fn of ouvintes) fn(evento);
  };

  async function registro(idLocal) {
    return (await armazem.listar()).find((r) => r.idLocal === idLocal) ?? null;
  }

  async function atualizar(r, mudancas) {
    Object.assign(r, mudancas);
    await armazem.salvar(r);
    emitir({ tipo: "mudou", relatorioId: r.relatorioId });
  }

  async function enviar(idLocal) {
    if (enviando.has(idLocal)) return;
    const r = await registro(idLocal);
    if (!r) return;
    enviando.add(idLocal);
    try {
      await atualizar(r, { estado: "enviando", mensagem: null });
      const form = new FormData();
      form.append("arquivo", new File([r.blob], `${r.idLocal}.jpg`, { type: "image/jpeg" }));
      form.append("etapa", r.etapa);
      if (r.legenda) form.append("legenda", r.legenda);
      form.append("id_local", r.idLocal);
      const { dados } = await api.chamar("POST", `/api/relatorios/${r.relatorioId}/fotos`, { form, tecnico: r.tecnicoId });
      await armazem.remover(idLocal);
      emitir({ tipo: "enviada", relatorioId: r.relatorioId, idLocal, foto: dados });
    } catch (e) {
      const erro = e instanceof ErroApi ? e : new ErroApi(0);
      if (erro.codigo === "nao_editavel") {
        await armazem.remover(idLocal);
        emitir({ tipo: "nao_editavel", relatorioId: r.relatorioId, erro });
      } else {
        // Rede, sessão ou técnico: dá para tentar de novo. Formato, tamanho
        // ou limite de 60: não adianta, o técnico descarta.
        const definitivo = !erro.temporario && !["sem_sessao", "tecnico_invalido"].includes(erro.codigo);
        await atualizar(r, { estado: definitivo ? "erro" : "falhou", mensagem: erro.message });
      }
    } finally {
      enviando.delete(idLocal);
      emitir({ tipo: "mudou", relatorioId: r.relatorioId });
    }
  }

  return {
    /** Guarda a foto (já comprimida) e tenta enviar. Devolve o id_local. */
    async adicionar({ relatorioId, blob, etapa, legenda = null, tecnicoId }) {
      const idLocal = gerarId();
      await armazem.salvar({ idLocal, relatorioId, blob, etapa, legenda, tecnicoId, estado: "pendente", mensagem: null, criadaEm: new Date().toISOString() });
      emitir({ tipo: "mudou", relatorioId });
      await enviar(idLocal);
      return idLocal;
    },

    /** Fotos ainda não confirmadas do relatório (mais antigas primeiro). */
    async listar(relatorioId) {
      return (await armazem.listar()).filter((r) => r.relatorioId === relatorioId).sort((a, b) => a.criadaEm.localeCompare(b.criadaEm));
    },

    tentarDeNovo: (idLocal) => enviar(idLocal),

    /** Reenvia tudo o que falhou por rede/sessão (voltou a conexão, app reaberto). */
    async acordar() {
      const falhas = (await armazem.listar()).filter((r) => r.estado !== "erro");
      await Promise.all(falhas.map((r) => enviar(r.idLocal)));
    },

    async descartar(idLocal) {
      const r = await registro(idLocal);
      await armazem.remover(idLocal);
      if (r) emitir({ tipo: "mudou", relatorioId: r.relatorioId });
    },

    /** Muda etapa/legenda de uma foto que ainda não subiu. */
    async alterar(idLocal, { etapa, legenda }) {
      const r = await registro(idLocal);
      if (!r || enviando.has(idLocal)) return;
      await atualizar(r, { ...(etapa !== undefined && { etapa }), ...(legenda !== undefined && { legenda }) });
    },

    assinar(fn) {
      ouvintes.add(fn);
      return () => ouvintes.delete(fn);
    },
  };
}
