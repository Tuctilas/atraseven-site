/**
 * Conteúdo do site (spec 6.2 e 6.4): importação do content.json, leitura
 * pública com ETag, edição pelo admin com base (409), histórico e
 * restauração, poda em 30 versões.
 */
import { env } from "cloudflare:test";
import { describe, it, expect, beforeEach } from "vitest";
import { chamar, entrarEscritorio } from "./ajuda.js";
import { versaoAtual } from "../servidor/site-versoes.js";

const R2DEV = "https://pub-291853dd93d44e30af1ee553fb6378dd.r2.dev";
const ANTIGO = {
  contact: { whatsappLabel: "+55 (31) 9999-0000", whatsappNumber: "553199990000", email: "contato@atraseven.com.br", linkedin: "https://linkedin.com/company/atra-seven" },
  presentation: [
    { url: `${R2DEV}/photos/1785623299795-galpao.jpeg`, caption: "Galpão", position: "100% 50%" },
    { url: "https://outro.exemplo/foto.jpg", caption: "", position: "50% 50%" },
  ],
  services: { 1: [{ url: `${R2DEV}/photos/1785596918889-redutor.jpeg`, caption: "", position: "50% 100%" }] },
};

let cookie;
beforeEach(async () => {
  cookie = (await entrarEscritorio()).cookie;
});

const guardarAntigo = (conteudo) => env.SITE.put("content.json", typeof conteudo === "string" ? conteudo : JSON.stringify(conteudo));
const contarVersoes = async () => (await env.DB.prepare("SELECT COUNT(*) AS n FROM site_versoes").first()).n;
const atual = async () => (await chamar("GET", "/api/site/admin", { cookie })).dados;
const publicar = (base, conteudo) => chamar("PUT", "/api/site/admin", { corpo: { base, conteudo }, cookie });

describe("importação do content.json antigo", () => {
  it("na primeira leitura importa contato e fotos, trocando o r2.dev por /fotos/", async () => {
    await guardarAntigo(ANTIGO);
    const r = await chamar("GET", "/api/site/conteudo");
    expect(r.status).toBe(200);
    expect(r.dados).toEqual({
      contato: { whatsappRotulo: "+55 (31) 9999-0000", whatsappNumero: "553199990000", email: "contato@atraseven.com.br", linkedin: "linkedin.com/company/atra-seven" },
      apresentacao: [{ url: "/fotos/1785623299795-galpao.jpeg", legenda: "Galpão", posicao: "100% 50%" }],
      servicos: { 1: [{ url: "/fotos/1785596918889-redutor.jpeg", legenda: "", posicao: "50% 100%" }], 2: [], 3: [], 4: [], 5: [], 6: [] },
    });
    expect(await atual()).toMatchObject({ id: 1, origem: "importacao", salvo_por_nome: null });
  });

  it("sem content.json, ou com um arquivo que não é JSON, nasce com o contato padrão e sem fotos", async () => {
    const padrao = { whatsappRotulo: "+55 (31) 3033-0708", whatsappNumero: "553130330708", email: "vendas@atraseven.com.br", linkedin: "linkedin.com/company/atra-seven" };
    expect((await chamar("GET", "/api/site/conteudo")).dados).toMatchObject({ contato: padrao, apresentacao: [] });
    await env.DB.prepare("DELETE FROM site_versoes").run();
    await guardarAntigo("{quebrado");
    expect((await chamar("GET", "/api/site/conteudo")).dados).toMatchObject({ contato: padrao, apresentacao: [] });
  });

  it("leituras simultâneas importam uma vez só", async () => {
    await guardarAntigo(ANTIGO);
    await Promise.all(Array.from({ length: 5 }, () => chamar("GET", "/api/site/conteudo")));
    expect(await contarVersoes()).toBe(1);
  });

  it("com fotos no content.json e sem o endereço antigo configurado, não grava nada", async () => {
    await guardarAntigo(ANTIGO);
    // O mesmo ambiente dos testes, só que sem SITE_R2DEV_ANTIGO.
    const semEndereco = Object.create(env, { SITE_R2DEV_ANTIGO: { value: "" } });
    await expect(versaoAtual(semEndereco)).rejects.toThrow(/SITE_R2DEV_ANTIGO/);
    expect(await contarVersoes()).toBe(0);
  });

  it("com o endereço antigo errado, ou com erro ao ler o arquivo, também não grava nada", async () => {
    await guardarAntigo(ANTIGO);
    const enderecoErrado = Object.create(env, { SITE_R2DEV_ANTIGO: { value: "https://pub-outro.r2.dev" } });
    await expect(versaoAtual(enderecoErrado)).rejects.toThrow(/SITE_R2DEV_ANTIGO/);
    const falhaAoLer = Object.create(env, {
      SITE: { value: { get: async () => ({ text: async () => { throw new Error("falha passageira do bucket"); } }) } },
    });
    await expect(versaoAtual(falhaAoLer)).rejects.toThrow("falha passageira do bucket");
    expect(await contarVersoes()).toBe(0);
  });

  it("depois de apagar todas as versões, a reimportação ganha id novo (o ETag não se repete)", async () => {
    const antes = (await chamar("GET", "/api/site/conteudo")).res.headers.get("ETag");
    await env.DB.prepare("DELETE FROM site_versoes").run();
    const depois = (await chamar("GET", "/api/site/conteudo")).res.headers.get("ETag");
    expect(depois).not.toBe(antes);
  });
});

describe("leitura pública", () => {
  it("não pede sessão, manda ETag da versão e responde 304 quando nada mudou", async () => {
    const primeira = await chamar("GET", "/api/site/conteudo");
    const etag = primeira.res.headers.get("ETag");
    expect(etag).toBe('"site-1"');
    expect(primeira.res.headers.get("Cache-Control")).toBe("no-cache");
    expect(primeira.dados).not.toHaveProperty("textos");
    expect((await chamar("GET", "/api/site/conteudo", { cabecalhos: { "If-None-Match": etag } })).status).toBe(304);
    // A Cloudflare pode enfraquecer o ETag (W/) ao comprimir a resposta.
    expect((await chamar("GET", "/api/site/conteudo", { cabecalhos: { "If-None-Match": `W/${etag}` } })).status).toBe(304);
    const v = await atual();
    await publicar(v.id, v.conteudo);
    const depois = await chamar("GET", "/api/site/conteudo", { cabecalhos: { "If-None-Match": etag } });
    expect(depois.status).toBe(200);
    expect(depois.res.headers.get("ETag")).toBe('"site-2"');
  });
});

describe("edição pelo admin", () => {
  it("publica uma versão nova com a base certa e devolve o conteúdo normalizado", async () => {
    const v = await atual();
    const conteudo = { ...v.conteudo, contato: { ...v.conteudo.contato, whatsappRotulo: "+55 (31) 3333-4444", whatsappNumero: "55 (31) 3333-4444" } };
    const r = await publicar(v.id, conteudo);
    expect(r.status).toBe(200);
    expect(r.dados).toMatchObject({ id: v.id + 1, origem: "edicao", salvo_por_nome: "Ana Escritório" });
    expect(r.dados.conteudo.contato.whatsappNumero).toBe("553133334444");
    expect((await chamar("GET", "/api/site/conteudo")).dados.contato.whatsappRotulo).toBe("+55 (31) 3333-4444");
  });

  it("base velha é 409 e nada é sobrescrito", async () => {
    const v = await atual();
    await publicar(v.id, v.conteudo);
    const r = await publicar(v.id, { ...v.conteudo, apresentacao: [] });
    expect(r.status).toBe(409);
    expect(r.dados).toEqual({
      erro: "O site foi alterado por outra pessoa enquanto você editava. Recarregue para ver a versão atual.",
      codigo: "site_alterado",
    });
    expect(await contarVersoes()).toBe(2);
  });

  it("dois admins publicando ao mesmo tempo: um passa, o outro recebe 409", async () => {
    const v = await atual();
    const respostas = await Promise.all([publicar(v.id, v.conteudo), publicar(v.id, v.conteudo)]);
    expect(respostas.map((r) => r.status).sort()).toEqual([200, 409]);
  });

  it("e-mail em formato errado é 400; sem base ou sem conteúdo também; URL fora de /fotos é descartada", async () => {
    const v = await atual();
    const comEmailRuim = await publicar(v.id, { ...v.conteudo, contato: { ...v.conteudo.contato, email: "sem-arroba" } });
    expect(comEmailRuim).toMatchObject({ status: 400, dados: { campos: { email: "e-mail inválido" } } });
    expect((await chamar("PUT", "/api/site/admin", { corpo: { conteudo: v.conteudo }, cookie })).dados.campos).toEqual({ base: "obrigatório" });
    expect((await chamar("PUT", "/api/site/admin", { corpo: { base: v.id }, cookie })).dados.campos).toEqual({ conteudo: "obrigatório" });
    const r = await publicar(v.id, { ...v.conteudo, apresentacao: [{ url: "https://malicioso.example/x.jpg" }, { url: "/fotos/ok.jpg" }] });
    expect(r.dados.conteudo.apresentacao.map((f) => f.url)).toEqual(["/fotos/ok.jpg"]);
  });

  it("guarda só as 30 versões mais recentes", async () => {
    let v = await atual();
    for (let i = 0; i < 31; i++) v = (await publicar(v.id, v.conteudo)).dados;
    expect(await contarVersoes()).toBe(30);
    const { menor } = await env.DB.prepare("SELECT MIN(id) AS menor FROM site_versoes").first();
    expect(menor).toBe(v.id - 29);
  });
});

describe("histórico", () => {
  it("lista quem salvou e o que mudou; restaurar grava uma cópia como versão nova", async () => {
    await guardarAntigo(ANTIGO);
    const v1 = await atual();
    const novoContato = { ...v1.conteudo.contato, email: "vendas2@atraseven.com.br" };
    const v2 = (await publicar(v1.id, { ...v1.conteudo, contato: novoContato, apresentacao: [] })).dados;
    expect((await chamar("GET", "/api/site/versoes", { cookie })).dados).toEqual([
      { id: v2.id, origem: "edicao", salvo_em: v2.salvo_em, salvo_por_nome: "Ana Escritório", mudancas: ["Contato", "Apresentação"] },
      { id: v1.id, origem: "importacao", salvo_em: v1.salvo_em, salvo_por_nome: null, mudancas: [] },
    ]);
    const r = await chamar("POST", `/api/site/versoes/${v1.id}/restaurar`, { corpo: { base: v2.id }, cookie });
    expect(r.status).toBe(200);
    expect(r.dados).toMatchObject({ id: v2.id + 1, origem: "restauracao", conteudo: v1.conteudo });
    expect((await chamar("GET", "/api/site/versoes", { cookie })).dados).toHaveLength(3);
    expect((await chamar("GET", "/api/site/conteudo")).dados.contato.email).toBe("contato@atraseven.com.br");
  });

  it("restaurar com base velha é 409; versão inexistente é 404", async () => {
    const v1 = await atual();
    const v2 = (await publicar(v1.id, v1.conteudo)).dados;
    expect((await chamar("POST", `/api/site/versoes/${v1.id}/restaurar`, { corpo: { base: v1.id }, cookie })).status).toBe(409);
    const inexistente = await chamar("POST", "/api/site/versoes/999/restaurar", { corpo: { base: v2.id }, cookie });
    expect(inexistente).toMatchObject({ status: 404, dados: { erro: "Versão não encontrada." } });
  });
});
