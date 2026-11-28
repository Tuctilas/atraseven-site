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
    expect(chamadas[0]).toMatchObject({ caminho: "/api/relatorios/1/fotos", tecnico: 3, etapa: "dano", legenda: "Trinca", idLocal: "foto-1" });
    expect(chamadas[0].arquivo.type).toBe("image/jpeg");
    expect(eventos).toEqual([{ tipo: "enviada", relatorioId: 1, idLocal: "foto-1", foto: { id: 40, url: "/api/fotos/40" } }]);
    expect(await fila.listar(1)).toEqual([]);
  });

  it("sem rede fica como 'falhou' e o reenvio usa o mesmo id_local", async () => {
    const { fila, chamadas } = montar([new ErroApi(0), { id: 41 }]);
    await fila.adicionar({ relatorioId: 1, blob, etapa: "chegada", tecnicoId: 3 });
    const [pendente] = await fila.listar(1);
    expect(pendente).toMatchObject({ estado: "falhou", mensagem: "Sem conexão com o servidor." });
    await fila.acordar();
    expect(chamadas.map((c) => c.idLocal)).toEqual(["foto-1", "foto-1"]);
    expect(await fila.listar(1)).toEqual([]);
  });

  it("formato recusado vira 'erro' (não adianta reenviar) e pode ser descartado", async () => {
    const { fila } = montar([new ErroApi(415, { erro: "Formato não aceito. Envie JPEG, PNG ou WebP." })]);
    await fila.adicionar({ relatorioId: 1, blob, etapa: "chegada", tecnicoId: 3 });
    const [r] = await fila.listar(1);
    expect(r).toMatchObject({ estado: "erro", mensagem: "Formato não aceito. Envie JPEG, PNG ou WebP." });
    await fila.acordar();
    await fila.descartar(r.idLocal);
    expect(await fila.listar(1)).toEqual([]);
  });

  it("relatório já enviado: descarta e avisa", async () => {
    const { fila, eventos } = montar([new ErroApi(409, { codigo: "nao_editavel", erro: "Já foi enviado." })]);
    await fila.adicionar({ relatorioId: 1, blob, etapa: "chegada", tecnicoId: 3 });
    expect(eventos[0]).toMatchObject({ tipo: "nao_editavel", relatorioId: 1 });
    expect(await fila.listar(1)).toEqual([]);
  });

  it("etapa e legenda podem mudar antes de subir", async () => {
    const { fila, chamadas } = montar([new ErroApi(0), { id: 9 }]);
    const idLocal = await fila.adicionar({ relatorioId: 1, blob, etapa: "chegada", tecnicoId: 3 });
    await fila.alterar(idLocal, { etapa: "montagem", legenda: "Final" });
    await fila.tentarDeNovo(idLocal);
    expect(chamadas[1]).toMatchObject({ etapa: "montagem", legenda: "Final" });
  });
});
