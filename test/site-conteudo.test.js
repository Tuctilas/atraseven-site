/**
 * Modelo do conteúdo do site (spec 6.1 e 6.2): normalização, conversão do
 * content.json do Render, fotos usadas e o resumo do que mudou.
 */
import { describe, it, expect } from "vitest";
import {
  CONTATO_PADRAO, normalizarConteudo, errosDoContato, deConteudoAntigo, arquivosDoConteudo,
  arquivoDaUrl, nomeDeFotoValido, paraSite, resumirMudancas,
} from "../servidor/site-conteudo.js";

const R2DEV = "https://pub-291853dd93d44e30af1ee553fb6378dd.r2.dev";
const VAZIO = { 1: [], 2: [], 3: [], 4: [], 5: [], 6: [] };
const foto = (nome, extra = {}) => ({ url: `/fotos/${nome}`, legenda: "", posicao: "50% 50%", ...extra });

describe("normalização do conteúdo", () => {
  it("vazio vira o contato padrão, sem fotos e sem textos", () => {
    expect(normalizarConteudo({})).toEqual({ contato: CONTATO_PADRAO, apresentacao: [], servicos: VAZIO, textos: {} });
    expect(normalizarConteudo(null)).toEqual(normalizarConteudo({}));
  });

  it("contato: aparado, WhatsApp só com dígitos, LinkedIn sem https e campo vazio volta ao padrão", () => {
    const { contato } = normalizarConteudo({
      contato: { whatsappRotulo: "  +55 (31) 4000-1234 ", whatsappNumero: "+55 (31) 4000-1234", email: "", linkedin: "https://linkedin.com/company/x" },
    });
    expect(contato).toEqual({ whatsappRotulo: "+55 (31) 4000-1234", whatsappNumero: "553140001234", email: CONTATO_PADRAO.email, linkedin: "linkedin.com/company/x" });
  });

  it("contato: limites de tamanho, e e-mail inválido volta ao padrão", () => {
    const { contato } = normalizarConteudo({
      contato: { whatsappRotulo: "x".repeat(50), whatsappNumero: "1".repeat(20), email: "sem-arroba", linkedin: "l".repeat(250) },
    });
    expect(contato.whatsappRotulo).toHaveLength(40);
    expect(contato.whatsappNumero).toHaveLength(15);
    expect(contato.email).toBe(CONTATO_PADRAO.email);
    expect(contato.linkedin).toHaveLength(200);
  });

  it("fotos: até 10 na apresentação e 2 por serviço; legenda até 140 e numa linha; posição só N% N%", () => {
    const c = normalizarConteudo({
      apresentacao: Array.from({ length: 12 }, (_, i) => foto(`${i}.jpg`)),
      servicos: { 3: [foto("a.jpg", { legenda: "x".repeat(200) }), foto("b.jpg", { posicao: "150% 20%" }), foto("c.jpg")] },
    });
    expect(c.apresentacao).toHaveLength(10);
    expect(c.servicos["3"]).toHaveLength(2);
    expect(c.servicos["3"][0].legenda).toHaveLength(140);
    expect(c.servicos["3"][1].posicao).toBe("50% 50%");
    const [unica] = normalizarConteudo({ apresentacao: [foto("d.jpg", { legenda: "linha 1\nlinha 2", posicao: "100% 0%" })] }).apresentacao;
    expect(unica).toEqual({ url: "/fotos/d.jpg", legenda: "linha 1 linha 2", posicao: "100% 0%" });
  });

  it("fotos: endereço fora de /fotos/<arquivo> é descartado", () => {
    const ruins = [`${R2DEV}/photos/a.jpg`, "/fotos/../content.json", "/fotos/a/b.jpg", "/fotos/", "/uploads/a.jpg", "javascript:alert(1)", 42];
    const c = normalizarConteudo({ apresentacao: [...ruins.map((url) => ({ url })), foto("ok.jpg")] });
    expect(c.apresentacao.map((f) => f.url)).toEqual(["/fotos/ok.jpg"]);
  });

  it("só os serviços 1 a 6 e nenhum campo desconhecido; textos ficam vazios até a Fase 3", () => {
    const c = normalizarConteudo({ servicos: { 7: [foto("x.jpg")], 1: [foto("y.jpg")] }, textos: { "sobre.titulo": "Oi" }, outro: 1 });
    expect(Object.keys(c)).toEqual(["contato", "apresentacao", "servicos", "textos"]);
    expect(Object.keys(c.servicos)).toEqual(["1", "2", "3", "4", "5", "6"]);
    expect(c.servicos["1"]).toHaveLength(1);
    expect(c.textos).toEqual({});
  });

  it("acusa e-mail digitado em formato errado (vazio pode: volta ao padrão)", () => {
    expect(errosDoContato({ email: "sem-arroba" })).toEqual({ email: "e-mail inválido" });
    expect(errosDoContato({ email: "" })).toBeNull();
    expect(errosDoContato({ email: "ok@atraseven.com.br" })).toBeNull();
    expect(errosDoContato(undefined)).toBeNull();
  });
});

describe("nomes de foto", () => {
  it("letras, números, ponto, sublinhado e hífen; sem barra nem ..", () => {
    expect(nomeDeFotoValido("1785623342365-ChatGPT_Image_1_de_ago._de_2026__11_37_42.png")).toBe(true);
    for (const ruim of ["", "../a.jpg", "a..b.jpg", "a/b.jpg", ".oculto", "a b.jpg", "x".repeat(201), undefined]) {
      expect(nomeDeFotoValido(ruim)).toBe(false);
    }
    expect(arquivoDaUrl("/fotos/a.jpg")).toBe("a.jpg");
    expect(arquivoDaUrl("/fotos/a/b.jpg")).toBeNull();
    expect(arquivoDaUrl(`${R2DEV}/photos/a.jpg`)).toBeNull();
  });
});

describe("content.json antigo (Render)", () => {
  it("troca as chaves em inglês e o r2.dev por /fotos/", () => {
    const antigo = {
      contact: { whatsappLabel: "+55 (31) 9999-0000", whatsappNumber: "553199990000", email: "contato@atraseven.com.br", linkedin: "linkedin.com/company/atra-seven" },
      presentation: [{ url: `${R2DEV}/photos/1785623299795-galpao.jpeg`, caption: "Galpão", position: "100% 50%" }],
      services: { 1: [{ url: `${R2DEV}/photos/1785596918889-redutor.jpeg`, caption: "", position: "50% 100%" }] },
    };
    expect(deConteudoAntigo(antigo, R2DEV)).toEqual({
      contato: { whatsappRotulo: "+55 (31) 9999-0000", whatsappNumero: "553199990000", email: "contato@atraseven.com.br", linkedin: "linkedin.com/company/atra-seven" },
      apresentacao: [{ url: "/fotos/1785623299795-galpao.jpeg", legenda: "Galpão", posicao: "100% 50%" }],
      servicos: { ...VAZIO, 1: [{ url: "/fotos/1785596918889-redutor.jpeg", legenda: "", posicao: "50% 100%" }] },
      textos: {},
    });
  });

  it("foto de outro endereço fica de fora; arquivo vazio ou estranho vira o padrão", () => {
    const antigo = { presentation: [{ url: "https://outro.exemplo/photos/a.jpg" }, { url: `${R2DEV}/photos/b.jpg` }, null] };
    expect(deConteudoAntigo(antigo, R2DEV).apresentacao.map((f) => f.url)).toEqual(["/fotos/b.jpg"]);
    expect(deConteudoAntigo(antigo, `${R2DEV}/`).apresentacao).toHaveLength(1);
    expect(deConteudoAntigo(antigo, undefined).apresentacao).toEqual([]);
    expect(deConteudoAntigo(null, R2DEV)).toEqual(normalizarConteudo({}));
    expect(deConteudoAntigo({ contact: "x", presentation: "y", services: [] }, R2DEV)).toEqual(normalizarConteudo({}));
  });
});

describe("fotos usadas, o que vai para o site e o resumo", () => {
  it("lista os arquivos de todas as fotos do conteúdo", () => {
    const c = normalizarConteudo({ apresentacao: [foto("a.jpg")], servicos: { 2: [foto("b.jpg"), foto("a.jpg")] } });
    expect([...arquivosDoConteudo(c)].sort()).toEqual(["a.jpg", "b.jpg"]);
    expect(arquivosDoConteudo({}).size).toBe(0);
  });

  it("o site recebe tudo menos os textos", () => {
    const c = normalizarConteudo({});
    expect(paraSite(c)).toEqual({ contato: c.contato, apresentacao: [], servicos: VAZIO });
  });

  it("diz o que mudou de uma versão para a seguinte", () => {
    const v1 = normalizarConteudo({ apresentacao: [foto("a.jpg")] });
    const v2 = normalizarConteudo({ contato: { email: "novo@atraseven.com.br" }, servicos: { 3: [foto("b.jpg")] } });
    expect(resumirMudancas(v1, v2)).toEqual(["Contato", "Apresentação", "Serviço 3"]);
    expect(resumirMudancas(v1, v1)).toEqual([]);
    expect(resumirMudancas(null, v1)).toEqual([]);
  });
});
