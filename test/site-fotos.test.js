/**
 * Fotos do site (spec 6.3): envio pelo admin com o tipo conferido pelos
 * bytes, entrega pública em /fotos/<arquivo> e limpeza das fotos que
 * nenhuma versão guardada usa.
 */
import { env } from "cloudflare:test";
import { describe, it, expect, beforeEach } from "vitest";
import { BASE, chamar, entrarEscritorio } from "./ajuda.js";
import { onRequest } from "../functions/fotos/[arquivo].js";
import { limparFotosOrfas, nomeSaneado } from "../servidor/site-fotos.js";
import { tipoPelosBytes } from "../servidor/imagem.js";

const ascii = (texto) => [...texto].map((c) => c.charCodeAt(0));
const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 16, 74, 70, 73, 70, 0, 1]);
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
const WEBP = new Uint8Array([...ascii("RIFF"), 0, 0, 0, 0, ...ascii("WEBPVP8 ")]);
const GIF = new Uint8Array([...ascii("GIF89a"), 1, 0, 1, 0]);
const AVIF = new Uint8Array([0, 0, 0, 0x1c, ...ascii("ftypavif"), 0, 0, 0, 0]);
const SVG = new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>');
const UM_DIA_E_POUCO = 25 * 60 * 60 * 1000;

let cookie;
beforeEach(async () => {
  cookie = (await entrarEscritorio()).cookie;
});

function enviar(bytes, { nome = "Galpão Novo.JPG", tipo = "image/jpeg" } = {}) {
  const form = new FormData();
  form.append("foto", new File([bytes], nome, { type: tipo }));
  return chamar("POST", "/api/site/fotos", { form, cookie });
}

const buscarFoto = (arquivo, cabecalhos = {}, metodo = "GET") =>
  onRequest({ request: new Request(`${BASE}/fotos/${arquivo}`, { method: metodo, headers: cabecalhos }), env, params: { arquivo } });

const guardar = (nome, bytes = JPEG, tipo = "image/jpeg") => env.SITE.put(`photos/${nome}`, bytes, { httpMetadata: { contentType: tipo } });
const nomesNoBucket = async () => (await env.SITE.list({ prefix: "photos/" })).objects.map((o) => o.key.slice("photos/".length)).sort();
const versaoAtual = async () => (await chamar("GET", "/api/site/admin", { cookie })).dados;
const publicar = (base, conteudo) => chamar("PUT", "/api/site/admin", { corpo: { base, conteudo }, cookie });

describe("envio", () => {
  it("grava com o tipo conferido pelos bytes (não o declarado) e devolve o endereço /fotos/", async () => {
    const r = await enviar(PNG, { tipo: "image/jpeg" });
    expect(r.status).toBe(201);
    expect(r.dados.url).toMatch(/^\/fotos\/\d{13}-[0-9a-f]{8}-galpao-novo\.png$/);
    const objeto = await env.SITE.get(`photos/${r.dados.url.slice("/fotos/".length)}`);
    expect(objeto.httpMetadata).toMatchObject({ contentType: "image/png", cacheControl: "public, max-age=31536000, immutable" });
  });

  it("aceita JPEG, WebP, GIF e AVIF; recusa SVG e texto", async () => {
    for (const [bytes, extensao] of [[JPEG, "jpg"], [WEBP, "webp"], [GIF, "gif"], [AVIF, "avif"]]) {
      const r = await enviar(bytes);
      expect(r.status).toBe(201);
      expect(r.dados.url.endsWith(`.${extensao}`)).toBe(true);
    }
    for (const bytes of [SVG, new TextEncoder().encode("oi")]) {
      const r = await enviar(bytes);
      expect(r.status).toBe(415);
      expect(r.dados.erro).toBe("Formato não aceito. Envie JPG, PNG, WebP, GIF ou AVIF (fotos HEIC do iPhone precisam ser convertidas).");
    }
  });

  it("recusa foto acima de 5 MB e envio sem arquivo, sem gravar nada", async () => {
    const grande = new Uint8Array(5 * 1024 * 1024 + 1);
    grande.set(JPEG);
    expect(await enviar(grande)).toMatchObject({ status: 413, dados: { erro: "A foto passa de 5 MB. Reduza o tamanho e envie de novo." } });
    const form = new FormData();
    form.append("outro", "x");
    expect((await chamar("POST", "/api/site/fotos", { form, cookie })).dados.campos).toEqual({ foto: "obrigatório" });
    expect(await nomesNoBucket()).toEqual([]);
  });

  it("nome legível, sem acento; tipo só pelos bytes", () => {
    expect(nomeSaneado("Galpão Novo (2).JPG")).toBe("galpao-novo-2");
    expect(nomeSaneado("....png")).toBe("foto");
    expect(nomeSaneado(undefined)).toBe("foto");
    expect(nomeSaneado(`${"x".repeat(80)}.jpg`)).toHaveLength(40);
    expect(tipoPelosBytes(SVG)).toBeNull();
    expect(tipoPelosBytes(new Uint8Array([0xff]))).toBeNull();
  });
});

describe("entrega em /fotos/", () => {
  it("serve a foto com o tipo gravado, cache de 1 ano, ETag e nosniff, sem noindex; 304 com o mesmo ETag", async () => {
    await guardar("1785623299795-galpao.jpeg");
    const res = await buscarFoto("1785623299795-galpao.jpeg");
    expect(res.status).toBe(200);
    expect(res.headers.get("Content-Type")).toBe("image/jpeg");
    expect(res.headers.get("Cache-Control")).toBe("public, max-age=31536000, immutable");
    expect(res.headers.get("X-Content-Type-Options")).toBe("nosniff");
    expect(res.headers.get("X-Robots-Tag")).toBeNull();
    expect(new Uint8Array(await res.arrayBuffer())).toEqual(JPEG);
    const etag = res.headers.get("ETag");
    expect(etag).toMatch(/^".+"$/);
    expect((await buscarFoto("1785623299795-galpao.jpeg", { "If-None-Match": etag })).status).toBe(304);
  });

  it("404 para foto inexistente, nome com .. ou barra, e objeto que não é imagem", async () => {
    await guardar("pagina.html", new TextEncoder().encode("<h1>oi</h1>"), "text/html");
    for (const arquivo of ["nao-existe.jpg", "../content.json", "..%2Fcontent.json", "a/b.jpg", "pagina.html"]) {
      expect((await buscarFoto(arquivo)).status, arquivo).toBe(404);
    }
  });

  it("HEAD responde sem corpo; outros métodos, 405", async () => {
    await guardar("a.jpg");
    const head = await buscarFoto("a.jpg", {}, "HEAD");
    expect(head.status).toBe(200);
    expect(await head.text()).toBe("");
    expect((await buscarFoto("a.jpg", {}, "POST")).status).toBe(405);
  });
});

describe("limpeza das fotos sem uso", () => {
  it("publicar apaga as fotos que nenhuma versão usa e que foram enviadas há mais de 24 h, e só elas", async () => {
    const antigaSemUso = "1000000000000-sem-uso.jpg"; // enviada em 2001
    const recenteSemUso = `${Date.now()}-0000aaaa-nova.jpg`; // enviada agora, ainda não publicada
    const antigaUsada = "1000000000001-usada.jpg";
    for (const nome of [antigaSemUso, recenteSemUso, antigaUsada]) await guardar(nome);
    // Arquivos da raiz do bucket (conteúdo e senha do ADM antigo) nunca entram na limpeza.
    await env.SITE.put("content.json", "{}");
    await env.SITE.put("admin.json", "segredo-antigo");
    const v = await versaoAtual();
    const conteudo = { ...v.conteudo, apresentacao: [{ url: `/fotos/${antigaUsada}`, legenda: "", posicao: "50% 50%" }] };
    expect((await publicar(v.id, conteudo)).status).toBe(200);
    expect(await nomesNoBucket()).toEqual([antigaUsada, recenteSemUso].sort());
    expect(await env.SITE.get("content.json")).not.toBeNull();
    expect(await env.SITE.get("admin.json")).not.toBeNull();
  });

  it("foto que só uma versão antiga usa continua no bucket, e restaurar a traz de volta", async () => {
    const foto = "1000000000002-galpao.jpg";
    await guardar(foto);
    const v1 = await versaoAtual();
    const comFoto = (await publicar(v1.id, { ...v1.conteudo, apresentacao: [{ url: `/fotos/${foto}` }] })).dados;
    const semFoto = (await publicar(comFoto.id, { ...comFoto.conteudo, apresentacao: [] })).dados;
    expect(await nomesNoBucket()).toEqual([foto]);
    const r = await chamar("POST", `/api/site/versoes/${comFoto.id}/restaurar`, { corpo: { base: semFoto.id }, cookie });
    expect(r.dados.conteudo.apresentacao.map((f) => f.url)).toEqual([`/fotos/${foto}`]);
    expect((await buscarFoto(foto)).status).toBe(200);
  });

  it("sem nenhuma versão guardada, não apaga nada", async () => {
    await guardar("1000000000003-x.jpg");
    expect(await limparFotosOrfas(env)).toEqual([]);
    expect(await nomesNoBucket()).toEqual(["1000000000003-x.jpg"]);
  });

  it("nome sem a hora do envio vale pela data do bucket", async () => {
    await guardar("sem-hora.jpg");
    await versaoAtual(); // cria a versão (importação)
    expect(await limparFotosOrfas(env)).toEqual([]);
    expect(await limparFotosOrfas(env, Date.now() + UM_DIA_E_POUCO)).toEqual(["photos/sem-hora.jpg"]);
  });
});
