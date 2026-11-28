import { describe, it, expect } from "vitest";
import {
  SERVICOS, POSICOES, MAX_APRESENTACAO, MAX_POR_SERVICO, temAlteracoes, textoNoAr, textoVersao, nomeDaMudanca, confirmacaoRestaurar,
} from "../../sistema/js/escritorio/site-regras.js";
import { precisaPreparar, LADO_MAXIMO_SITE } from "../../sistema/js/escritorio/site-foto.js";

describe("regras da tela Site", () => {
  it("seis serviços, nove pontos de enquadramento e os limites do servidor", () => {
    expect(SERVICOS.map(([id]) => id)).toEqual(["1", "2", "3", "4", "5", "6"]);
    expect(POSICOES).toHaveLength(9);
    expect(POSICOES).toContain("50% 50%");
    expect([MAX_APRESENTACAO, MAX_POR_SERVICO]).toEqual([10, 2]);
  });

  it("alterações não publicadas", () => {
    const publicado = { contato: { email: "a@b.com" }, apresentacao: [] };
    expect(temAlteracoes(publicado, structuredClone(publicado))).toBe(false);
    expect(temAlteracoes(publicado, { ...publicado, apresentacao: [{ url: "/fotos/a.jpg" }] })).toBe(true);
  });

  it("texto da versão no ar e das linhas do histórico", () => {
    const v = { origem: "edicao", salvo_em: "2026-11-28T01:30:00.000Z", salvo_por_nome: "Ana", mudancas: ["Contato", "Serviço 4"] };
    expect(textoNoAr(v)).toBe("Publicado em 27/11/2026 22:30 por Ana");
    expect(textoNoAr({ ...v, origem: "restauracao", salvo_por_nome: "Bia" })).toBe("Restaurado em 27/11/2026 22:30 por Bia");
    expect(textoNoAr({ ...v, origem: "importacao", salvo_por_nome: null })).toBe("Importado do site antigo em 27/11/2026 22:30");
    expect(textoVersao(v)).toBe('Publicado por Ana: Contato, Serviço "Oficina Especializada"');
    expect(textoVersao({ ...v, origem: "importacao", salvo_por_nome: null, mudancas: [] })).toBe("Importado do site antigo");
    expect(nomeDaMudanca("Apresentação")).toBe("Apresentação");
    expect(nomeDaMudanca("Serviço 9")).toBe("Serviço 9");
  });

  it("pergunta antes de restaurar, avisando quando há alterações não publicadas", () => {
    const v = { salvo_em: "2026-11-28T01:30:00.000Z" };
    expect(confirmacaoRestaurar(v, false)).toBe("O site volta a ficar como estava em 27/11/2026 22:30. Continuar?");
    expect(confirmacaoRestaurar(v, true)).toBe(
      "O site volta a ficar como estava em 27/11/2026 22:30. As alterações que você ainda não publicou serão perdidas. Continuar?"
    );
  });
});

describe("preparar a foto antes do envio", () => {
  it("só reduz ou converte quando precisa; GIF vai como está", () => {
    expect(LADO_MAXIMO_SITE).toBe(2000);
    expect(precisaPreparar({ tipo: "image/gif", bytes: 9e6, largura: 5000, altura: 5000 })).toBe(false);
    expect(precisaPreparar({ tipo: "image/jpeg", bytes: 500e3, largura: 1600, altura: 1200 })).toBe(false);
    expect(precisaPreparar({ tipo: "image/jpeg", bytes: 500e3, largura: 4000, altura: 3000 })).toBe(true);
    expect(precisaPreparar({ tipo: "image/jpeg", bytes: 2 * 1024 * 1024, largura: 1600, altura: 1200 })).toBe(true);
    expect(precisaPreparar({ tipo: "image/png", bytes: 400 * 1024, largura: 800, altura: 600 })).toBe(true);
  });
});
