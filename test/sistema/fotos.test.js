import { describe, it, expect, vi } from "vitest";
import { dimensoesAlvo, criarFilaFotos, armazemMemoria } from "../../sistema/js/fotos.js";
import { ErroApi } from "../../sistema/js/api.js";

describe("dimensões da foto", () => {
  it("reduz o lado maior para 1600 mantendo a proporção; não amplia", () => {
    expect(dimensoesAlvo(4000, 3000)).toEqual({ largura: 1600, altura: 1200 });
    expect(dimensoesAlvo(3000, 4000)).toEqual({ largura: 1200, altura: 1600 });
    expect(dimensoesAlvo(800, 600)).toEqual({ largura: 800, altura: 600 });
    expect(dimensoesAlvo(1601, 1)).toEqual({ largura: 1600, altura: 1 });
  });
});

describe("fila de fotos", () => {
  const blob = new Blob([new Uint8Array([0xff, 0xd8, 0xff])], { type: "image/jpeg" });

  function montar(respostas) {
    const chamadas = [];
    const api = {
      chamar: vi.fn(async (metodo, caminho, { form, tecnico }) => {
        chamadas.push({ caminho, tecnico, etapa: form.get("etapa"), legenda: form.get("legenda"), idLocal: form.get("id_local"), arquivo: form.get("arquivo") });
        const r = respostas.shift();
        if (r instanceof ErroApi) throw r;
        return { status: 201, dados: r };
      }),
    };
    let n = 0;
    const fila = criarFilaFotos({ api, armazem: armazemMemoria(), gerarId: () => `foto-${++n}` });
    const eventos = [];
    fila.assinar((e) => e.tipo !== "mudou" && eventos.push(e));
    return { fila, chamadas, eventos };
  }

  it("envia com etapa, legenda e id_local, e some da lista quando o servidor confirma", async () => {
    const { fila, chamadas, eventos } = montar([{ id: 40, url: "/api/fotos/40" }]);
    await fila.adicionar({ relatorioId: 1, blob, etapa: "dano", legenda: "Trinca", tecnicoId: 3 });
    await fila.processar();
    expect(chamadas[0]).toMatchObject({ caminho: "/api/relatorios/1/fotos", tecnico: 3, etapa: "dano", legenda: "Trinca", idLocal: "foto-1" });
    expect(chamadas[0].arquivo.type).toBe("image/jpeg");
    expect(eventos).toEqual([{ tipo: "enviada", relatorioId: 1, idLocal: "foto-1", foto: { id: 40, url: "/api/fotos/40" } }]);
    expect(await fila.listar(1)).toEqual([]);
  });

  it("sem rede fica como 'falhou' e o reenvio usa o mesmo id_local", async () => {
    const { fila, chamadas } = montar([new ErroApi(0), { id: 41 }]);
    await fila.adicionar({ relatorioId: 1, blob, etapa: "chegada", tecnicoId: 3 });
    await fila.processar();
    const [pendente] = await fila.listar(1);
    expect(pendente).toMatchObject({ estado: "falhou", mensagem: "Sem conexão com o servidor." });
    await fila.acordar();
    expect(chamadas.map((c) => c.idLocal)).toEqual(["foto-1", "foto-1"]);
    expect(await fila.listar(1)).toEqual([]);
  });

  it("formato recusado vira 'erro' (não adianta reenviar) e pode ser descartado", async () => {
    const { fila } = montar([new ErroApi(415, { erro: "Formato não aceito. Envie JPEG, PNG ou WebP." })]);
    await fila.adicionar({ relatorioId: 1, blob, etapa: "chegada", tecnicoId: 3 });
    await fila.processar();
    const [r] = await fila.listar(1);
    expect(r).toMatchObject({ estado: "erro", mensagem: "Formato não aceito. Envie JPEG, PNG ou WebP." });
    await fila.acordar();
    await fila.descartar(r.idLocal);
    expect(await fila.listar(1)).toEqual([]);
  });

  it("403 deixa a foto como 'falhou' (volta a tentar), não como 'erro'", async () => {
    const { fila } = montar([new ErroApi(403, { erro: "Sem permissão para esta ação." })]);
    await fila.adicionar({ relatorioId: 1, blob, etapa: "chegada", tecnicoId: 3 });
    await fila.processar();
    const [r] = await fila.listar(1);
    expect(r.estado).toBe("falhou");
  });

  it("relatório já enviado: descarta e avisa", async () => {
    const { fila, eventos } = montar([new ErroApi(409, { codigo: "nao_editavel", erro: "Já foi enviado." })]);
    await fila.adicionar({ relatorioId: 1, blob, etapa: "chegada", tecnicoId: 3 });
    await fila.processar();
    expect(eventos[0]).toMatchObject({ tipo: "nao_editavel", relatorioId: 1 });
    expect(await fila.listar(1)).toEqual([]);
  });

  it("dois pedidos de envio ao mesmo tempo viram um POST só, e a foto não volta", async () => {
    let liberar;
    const chamadas = [];
    const api = {
      chamar: vi.fn(async () => {
        chamadas.push(1);
        if (chamadas.length === 1) throw new ErroApi(0);
        await new Promise((r) => (liberar = r));
        return { status: 201, dados: { id: 50 } };
      }),
    };
    const fila = criarFilaFotos({ api, armazem: armazemMemoria(), gerarId: () => "foto-x" });
    const enviadas = [];
    fila.assinar((e) => e.tipo === "enviada" && enviadas.push(e));
    await fila.adicionar({ relatorioId: 1, blob, etapa: "chegada", tecnicoId: 3 });
    await fila.processar();
    const a = fila.tentarDeNovo("foto-x");
    const b = fila.acordar();
    await new Promise((r) => setTimeout(r, 10));
    liberar();
    await Promise.all([a, b]);
    expect(chamadas).toHaveLength(2);
    expect(enviadas).toHaveLength(1);
    expect(await fila.listar(1)).toEqual([]);
  });

  it("técnico inválido avisa (pausa) e retomar reenvia as fotos dele em nome do novo técnico", async () => {
    const { fila, chamadas, eventos } = montar([new ErroApi(400, { codigo: "tecnico_invalido" }), new ErroApi(0), { id: 1 }, { id: 2 }]);
    await fila.adicionar({ relatorioId: 1, blob, etapa: "chegada", tecnicoId: 3 });
    await fila.processar();
    await fila.adicionar({ relatorioId: 1, blob, etapa: "dano", tecnicoId: 5 });
    await fila.processar();
    expect(eventos).toContainEqual(expect.objectContaining({ tipo: "pausa", motivo: "tecnico_invalido" }));
    await fila.retomar({ tecnicoId: 8 });
    expect(chamadas.slice(2).map((c) => [c.idLocal, c.tecnico]).sort()).toEqual([["foto-1", 8], ["foto-2", 5]]);
    expect(await fila.listar(1)).toEqual([]);
  });

  it("foto descartada durante o envio não é gravada de novo se o envio falhar", async () => {
    let falhar;
    const api = { chamar: vi.fn(() => new Promise((_, rej) => (falhar = () => rej(new ErroApi(0))))) };
    const fila = criarFilaFotos({ api, armazem: armazemMemoria(), gerarId: () => "foto-y" });
    await fila.adicionar({ relatorioId: 1, blob, etapa: "chegada", tecnicoId: 3 });
    await new Promise((r) => setTimeout(r, 10));
    await fila.descartar("foto-y");
    falhar();
    await fila.processar();
    expect(await fila.listar(1)).toEqual([]);
  });
});
