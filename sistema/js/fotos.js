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
          // Ex.: armazenamento do tablet cheio. Sem isto a promessa nunca termina.
          tx.onabort = () => falha(tx.error ?? new Error("Não foi possível guardar a foto no tablet."));
        })
    );
  return {
    listar: () => operar("readonly", (s) => s.getAll()),
    obter: (idLocal) => operar("readonly", (s) => s.get(idLocal)),
    salvar: (registro) => operar("readwrite", (s) => s.put(registro)),
    remover: (idLocal) => operar("readwrite", (s) => s.delete(idLocal)),
  };
}

/** Armazém em memória (testes). */
export function armazemMemoria() {
  const dados = new Map();
  const copia = (r) => (r ? { ...r } : undefined);
  return {
    listar: async () => [...dados.values()].map(copia),
    obter: async (idLocal) => copia(dados.get(idLocal)),
    salvar: async (r) => void dados.set(r.idLocal, { ...r }),
    remover: async (idLocal) => void dados.delete(idLocal),
  };
}

/**
 * @param {object} deps
 * @param {{ chamar: Function }} deps.api
 * @param {{ listar, obter, salvar, remover }} deps.armazem
 * @param {() => string} [deps.gerarId]
 */
export function criarFilaFotos({ api, armazem, gerarId = () => crypto.randomUUID() }) {
  const ouvintes = new Set();
  /** idLocal → promessa do envio em andamento (no máximo um por foto). */
  const enviando = new Map();
  let tecnicoInvalido = null;

  const emitir = (evento) => {
    for (const fn of ouvintes) fn(evento);
  };

  /** Envia uma foto guardada. Se já está indo, devolve o mesmo envio. */
  function enviar(idLocal) {
    // A marca é posta antes de qualquer await: dois pedidos ao mesmo tempo
    // (toque em "Tentar de novo" + volta da conexão) viram um envio só.
    if (!enviando.has(idLocal)) {
      // Erro do próprio armazém (ex.: tablet sem espaço): a foto fica como
      // estava e o próximo acordar() tenta de novo.
      const envio = enviarAgora(idLocal).catch(() => {}).finally(() => enviando.delete(idLocal));
      enviando.set(idLocal, envio);
    }
    return enviando.get(idLocal);
  }

  async function enviarAgora(idLocal) {
    const r = await armazem.obter(idLocal);
    if (!r) return;
    r.estado = "enviando";
    r.mensagem = null;
    await armazem.salvar(r);
    emitir({ tipo: "mudou", relatorioId: r.relatorioId });
    try {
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
      } else if (await armazem.obter(idLocal)) {
        // (Se a foto foi descartada durante o envio, não volta a gravá-la.)
        // Rede, sessão, técnico ou 403 (sessão que não é de tablet): dá para
        // tentar de novo. Formato, tamanho ou limite de 60: não adianta, o
        // técnico descarta.
        const definitivo = !erro.temporario && erro.status !== 403 && !["sem_sessao", "tecnico_invalido"].includes(erro.codigo);
        await armazem.salvar({ ...r, estado: definitivo ? "erro" : "falhou", mensagem: erro.message });
        if (erro.codigo === "tecnico_invalido") {
          tecnicoInvalido = r.tecnicoId;
          emitir({ tipo: "pausa", motivo: "tecnico_invalido", erro });
        }
      }
    } finally {
      emitir({ tipo: "mudou", relatorioId: r.relatorioId });
    }
  }

  /** Reenvia tudo o que falhou por rede/sessão (voltou a conexão, app reaberto). */
  async function acordar() {
    const falhas = (await armazem.listar()).filter((r) => r.estado !== "erro");
    await Promise.all(falhas.map((r) => enviar(r.idLocal)));
  }

  return {
    /**
     * Guarda a foto (já comprimida) e começa a enviar, sem esperar o envio:
     * a próxima foto já pode ser guardada. Devolve o id_local.
     */
    async adicionar({ relatorioId, blob, etapa, legenda = null, tecnicoId }) {
      const idLocal = gerarId();
      await armazem.salvar({ idLocal, relatorioId, blob, etapa, legenda, tecnicoId, estado: "pendente", mensagem: null, criadaEm: new Date().toISOString() });
      emitir({ tipo: "mudou", relatorioId });
      enviar(idLocal);
      return idLocal;
    },

    /** Fotos ainda não confirmadas do relatório (mais antigas primeiro). */
    async listar(relatorioId) {
      return (await armazem.listar()).filter((r) => r.relatorioId === relatorioId).sort((a, b) => a.criadaEm.localeCompare(b.criadaEm));
    },

    tentarDeNovo: (idLocal) => enviar(idLocal),

    acordar,

    /**
     * Depois de "Quem é você?" por técnico inválido: as fotos do técnico
     * recusado passam a ir em nome do novo, e tudo é reenviado.
     */
    async retomar({ tecnicoId } = {}) {
      if (tecnicoInvalido !== null && tecnicoId) {
        for (const r of await armazem.listar()) {
          if (r.tecnicoId === tecnicoInvalido) await armazem.salvar({ ...r, tecnicoId });
        }
      }
      tecnicoInvalido = null;
      return acordar();
    },

    /** Espera os envios em andamento terminarem (testes). */
    processar() {
      return Promise.all([...enviando.values()]);
    },

    async descartar(idLocal) {
      const r = await armazem.obter(idLocal);
      await armazem.remover(idLocal);
      if (r) emitir({ tipo: "mudou", relatorioId: r.relatorioId });
    },

    assinar(fn) {
      ouvintes.add(fn);
      return () => ouvintes.delete(fn);
    },
  };
}
