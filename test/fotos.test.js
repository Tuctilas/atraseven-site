import { env } from "cloudflare:test";
import { describe, it, expect, beforeEach } from "vitest";
import { chamar } from "./ajuda.js";
import { cenario, novoRelatorio } from "./cenario.js";

let c;
let rel;
beforeEach(async () => {
  c = await cenario();
  rel = await novoRelatorio(c);
});

const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 16, 74, 70, 73, 70, 0, 1]);
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
const SVG = new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>');

// etapa: null = não manda o campo (undefined cairia no valor padrão).
function enviar(bytes, tipo, { etapa = "chegada", legenda } = {}) {
  const form = new FormData();
  form.append("arquivo", new File([bytes], "foto", { type: tipo }));
  if (etapa !== null) form.append("etapa", etapa);
  if (legenda !== undefined) form.append("legenda", legenda);
  return chamar("POST", `/api/relatorios/${rel.id}/fotos`, { form, cookie: c.tablet, tecnico: c.tecnico });
}

describe("upload", () => {
  it("guarda JPEG no R2 privado e registra no relatório", async () => {
    const r = await enviar(JPEG, "image/jpeg", { etapa: "dano", legenda: "Coroa trincada" });
    expect(r.status).toBe(201);
    expect(r.dados).toMatchObject({ etapa: "dano", legenda: "Coroa trincada", bytes: JPEG.length, mime: "image/jpeg", enviado_por_nome: "João Técnico" });
    expect(r.dados.url).toBe(`/api/fotos/${r.dados.id}`);
    const { r2_chave } = await env.DB.prepare("SELECT r2_chave FROM fotos WHERE id = ?").bind(r.dados.id).first();
    expect(r2_chave).toMatch(new RegExp(`^relatorios/${rel.id}/[0-9a-f-]{36}\\.jpg$`));
    const objeto = await env.FOTOS.get(r2_chave);
    expect(objeto.httpMetadata.contentType).toBe("image/jpeg");
    const completo = await chamar("GET", `/api/relatorios/${rel.id}`, { cookie: c.tablet });
    expect(completo.dados.fotos).toHaveLength(1);
    expect(completo.dados.fotos[0]).not.toHaveProperty("r2_chave");
  });

  it("aceita PNG", async () => {
    expect((await enviar(PNG, "image/png")).status).toBe(201);
  });

  it("recusa SVG e arquivo cujo conteúdo não bate com o tipo", async () => {
    const svg = await enviar(SVG, "image/svg+xml");
    expect(svg.status).toBe(415);
    expect(svg.dados.erro).toBe("Formato não aceito. Envie JPEG, PNG ou WebP.");
    expect((await enviar(PNG, "image/jpeg")).status).toBe(415);
    expect((await enviar(SVG, "image/jpeg")).status).toBe(415);
    // GIF é imagem de verdade, mas os relatórios aceitam só JPEG, PNG e WebP.
    const gif = new TextEncoder().encode("GIF89a\u0001\u0000\u0001\u0000");
    expect((await enviar(gif, "image/gif")).status).toBe(415);
  });

  it("recusa foto acima de 5 MB", async () => {
    const grande = new Uint8Array(5 * 1024 * 1024 + 1);
    grande.set(JPEG);
    const r = await enviar(grande, "image/jpeg");
    expect(r.status).toBe(413);
    expect(r.dados.erro).toBe("A foto passa de 5 MB.");
  });

  it("exige arquivo e etapa válida", async () => {
    expect((await enviar(JPEG, "image/jpeg", { etapa: "festa" })).status).toBe(400);
    expect((await enviar(JPEG, "image/jpeg", { etapa: null })).dados.campos).toEqual({ etapa: "obrigatório" });
    const form = new FormData();
    form.append("etapa", "chegada");
    const semArquivo = await chamar("POST", `/api/relatorios/${rel.id}/fotos`, { form, cookie: c.tablet, tecnico: c.tecnico });
    expect(semArquivo.dados.campos).toEqual({ arquivo: "obrigatório" });
  });

  it("limita a 60 fotos por relatório", async () => {
    const agora = new Date().toISOString();
    await env.DB.batch(
      Array.from({ length: 60 }, (_, i) =>
        env.DB.prepare("INSERT INTO fotos (relatorio_id, r2_chave, mime, etapa, bytes, enviado_por, criado_em) VALUES (?, ?, 'image/jpeg', 'outro', 1, ?, ?)")
          .bind(rel.id, `x/${i}`, c.tecnico, agora)
      )
    );
    const r = await enviar(JPEG, "image/jpeg");
    expect(r.status).toBe(409);
    expect(r.dados).toEqual({ erro: "Limite de 60 fotos por relatório.", codigo: "limite_fotos" });
  });
});

describe("download, legenda e exclusão", () => {
  it("serve a foto só para quem tem sessão", async () => {
    const { dados } = await enviar(JPEG, "image/jpeg");
    const { res, status } = await chamar("GET", dados.url, { cookie: c.escritorio.cookie });
    expect(status).toBe(200);
    expect(res.headers.get("Content-Type")).toBe("image/jpeg");
    expect(res.headers.get("Cache-Control")).toBe("private, no-cache");
    expect(new Uint8Array(await res.arrayBuffer())).toEqual(JPEG);
    expect((await chamar("GET", dados.url)).status).toBe(401);
    expect((await chamar("GET", "/api/fotos/999", { cookie: c.tablet })).status).toBe(404);
  });

  it("escritório: a foto sai com ETag e o navegador confere a cada uso (304 sem corpo)", async () => {
    const { dados } = await enviar(JPEG, "image/jpeg");
    const cookie = c.escritorio.cookie;
    const primeira = await chamar("GET", dados.url, { cookie });
    const etag = primeira.res.headers.get("ETag");
    const { r2_chave } = await env.DB.prepare("SELECT r2_chave FROM fotos WHERE id = ?").bind(dados.id).first();
    expect(etag).toBe((await env.FOTOS.head(r2_chave)).httpEtag);

    const deNovo = await chamar("GET", dados.url, { cookie, cabecalhos: { "If-None-Match": etag } });
    expect(deNovo.status).toBe(304);
    expect((await deNovo.res.arrayBuffer()).byteLength).toBe(0);
    expect(deNovo.res.headers.get("ETag")).toBe(etag);
    expect(deNovo.res.headers.get("Cache-Control")).toBe("private, no-cache");
    // A Cloudflare pode enfraquecer o ETag (W/) ao comprimir: também confere.
    expect((await chamar("GET", dados.url, { cookie, cabecalhos: { "If-None-Match": `W/${etag}` } })).status).toBe(304);

    // Depois de Sair, a mesma pergunta recebe 401: a foto guardada não aparece.
    await chamar("POST", "/api/escritorio/logout", { cookie });
    expect((await chamar("GET", dados.url, { cookie, cabecalhos: { "If-None-Match": etag } })).status).toBe(401);
  });

  it("tablet: a foto continua guardada por um dia (aparelho da empresa, às vezes sem rede)", async () => {
    const { dados } = await enviar(JPEG, "image/jpeg");
    const { res } = await chamar("GET", dados.url, { cookie: c.tablet });
    expect(res.headers.get("Cache-Control")).toBe("private, max-age=86400");
    expect(res.headers.get("ETag")).toMatch(/^".+"$/);
  });

  it("edita legenda e etapa; remove do banco e do R2", async () => {
    const { dados } = await enviar(JPEG, "image/jpeg");
    const { r2_chave } = await env.DB.prepare("SELECT r2_chave FROM fotos WHERE id = ?").bind(dados.id).first();
    const editada = await chamar("PATCH", `/api/fotos/${dados.id}`, { corpo: { legenda: "Montagem final", etapa: "montagem" }, cookie: c.tablet, tecnico: c.tecnico });
    expect(editada.dados).toMatchObject({ legenda: "Montagem final", etapa: "montagem" });
    const removida = await chamar("DELETE", `/api/fotos/${dados.id}`, { cookie: c.tablet, tecnico: c.tecnico });
    expect(removida.dados).toEqual({ ok: true });
    expect(await env.FOTOS.get(r2_chave)).toBeNull();
    expect((await chamar("GET", `/api/relatorios/${rel.id}`, { cookie: c.tablet })).dados.fotos).toHaveLength(0);
  });

  it("relatório enviado não aceita nova foto nem exclusão", async () => {
    const { dados } = await enviar(JPEG, "image/jpeg");
    await env.DB.prepare("UPDATE relatorios SET status = 'enviado', enviado_por = ? WHERE id = ?").bind(c.tecnico, rel.id).run();
    expect((await enviar(JPEG, "image/jpeg")).status).toBe(409);
    expect((await chamar("DELETE", `/api/fotos/${dados.id}`, { cookie: c.tablet, tecnico: c.tecnico })).status).toBe(409);
  });
});
