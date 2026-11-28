/**
 * Contrato da API com o app do tablet: reenvio da fila sem duplicar
 * (id_local), código em todo 409, X-Tecnico em toda escrita do tablet e
 * listas paginadas.
 */
import { env } from "cloudflare:test";
import { describe, it, expect, beforeEach } from "vitest";
import { chamar } from "./ajuda.js";
import { cenario, novoRelatorio } from "./cenario.js";

let c;
beforeEach(async () => {
  c = await cenario();
});

const doTablet = (metodo, caminho, corpo) => chamar(metodo, caminho, { corpo, cookie: c.tablet, tecnico: c.tecnico });
const escritorio = (metodo, caminho, corpo) => chamar(metodo, caminho, { corpo, cookie: c.escritorio.cookie });
const contar = async (tabela) => (await env.DB.prepare(`SELECT COUNT(*) AS n FROM ${tabela}`).first()).n;
const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 16, 74, 70, 73, 70, 0, 1]);

function enviarFoto(relId, idLocal) {
  const form = new FormData();
  form.append("arquivo", new File([JPEG], "foto", { type: "image/jpeg" }));
  form.append("etapa", "chegada");
  if (idLocal) form.append("id_local", idLocal);
  return chamar("POST", `/api/relatorios/${relId}/fotos`, { form, cookie: c.tablet, tecnico: c.tecnico });
}

describe("id_local: reenvio da fila não duplica", () => {
  it("relatório: o reenvio devolve o mesmo relatório com 200", async () => {
    const corpo = { equipamento_id: c.equipamentoId, numero_os: "OS-1", id_local: "1b4e28ba-2fa1-11d2-883f-0016d3cca427" };
    const primeiro = await doTablet("POST", "/api/relatorios", corpo);
    expect(primeiro.status).toBe(201);
    const reenvio = await doTablet("POST", "/api/relatorios", corpo);
    expect(reenvio.status).toBe(200);
    expect(reenvio.dados.id).toBe(primeiro.dados.id);
    expect(reenvio.dados.itens).toHaveLength(3);
    expect(await contar("relatorios")).toBe(1);
    expect(await contar("eventos")).toBe(1);
  });

  it("peça e hora: o reenvio devolve o mesmo registro, mesmo depois do envio do relatório", async () => {
    const rel = await novoRelatorio(c);
    const peca = { descricao: "Rolamento 6205", quantidade: 2, situacao: "trocada", id_local: "peca-0001" };
    const hora = { tecnico_id: c.tecnico, data: "2026-11-27", horas: 1.5, id_local: "hora-0001" };
    const p1 = await doTablet("POST", `/api/relatorios/${rel.id}/pecas`, peca);
    const h1 = await doTablet("POST", `/api/relatorios/${rel.id}/horas`, hora);
    expect([p1.status, h1.status]).toEqual([201, 201]);
    await env.DB.prepare("UPDATE relatorios SET status = 'enviado' WHERE id = ?").bind(rel.id).run();
    const p2 = await doTablet("POST", `/api/relatorios/${rel.id}/pecas`, peca);
    const h2 = await doTablet("POST", `/api/relatorios/${rel.id}/horas`, hora);
    expect([p2.status, p2.dados.id, h2.status, h2.dados.id]).toEqual([200, p1.dados.id, 200, h1.dados.id]);
    expect([await contar("pecas"), await contar("horas")]).toEqual([1, 1]);
  });

  it("foto: o reenvio devolve a mesma foto e não deixa objeto sobrando no R2", async () => {
    const rel = await novoRelatorio(c);
    const f1 = await enviarFoto(rel.id, "foto-0001");
    expect(f1.status).toBe(201);
    const f2 = await enviarFoto(rel.id, "foto-0001");
    expect(f2.status).toBe(200);
    expect(f2.dados.id).toBe(f1.dados.id);
    expect(await contar("fotos")).toBe(1);
    expect((await env.FOTOS.list({ prefix: `relatorios/${rel.id}/` })).objects).toHaveLength(1);
  });

  it("relatório sem id_local: o servidor gera um, e cada criação tem o próprio checklist e evento", async () => {
    const a = await novoRelatorio(c, "OS-A");
    const b = await novoRelatorio(c, "OS-B");
    expect(a.id_local).toMatch(/^[0-9a-f-]{36}$/);
    expect(a.id_local).not.toBe(b.id_local);
    expect([a.itens.length, b.itens.length]).toEqual([3, 3]);
    expect(new Set([...a.itens, ...b.itens].map((i) => i.id)).size).toBe(6);
    expect(await contar("relatorio_itens")).toBe(6);
    expect(await contar("eventos")).toBe(2);
  });

  it("sem id_local cada envio cria um registro novo", async () => {
    const rel = await novoRelatorio(c);
    const peca = { descricao: "Retentor", quantidade: 1, situacao: "necessaria" };
    await doTablet("POST", `/api/relatorios/${rel.id}/pecas`, peca);
    await doTablet("POST", `/api/relatorios/${rel.id}/pecas`, peca);
    expect(await contar("pecas")).toBe(2);
  });

  it("id_local de outro relatório é 409 e id_local malformado é 400", async () => {
    const a = await novoRelatorio(c, "OS-A");
    const b = await novoRelatorio(c, "OS-B");
    const peca = { descricao: "Retentor", quantidade: 1, situacao: "necessaria", id_local: "peca-0002" };
    await doTablet("POST", `/api/relatorios/${a.id}/pecas`, peca);
    const outro = await doTablet("POST", `/api/relatorios/${b.id}/pecas`, peca);
    expect(outro.status).toBe(409);
    expect(outro.dados.codigo).toBe("id_local_em_uso");
    const ruim = await doTablet("POST", `/api/relatorios/${a.id}/pecas`, { ...peca, id_local: "curto" });
    expect(ruim.status).toBe(400);
    expect(ruim.dados.campos).toHaveProperty("id_local");
  });
});

describe("X-Tecnico", () => {
  it("toda escrita do tablet exige o técnico, inclusive cadastro de cliente", async () => {
    const sem = await chamar("POST", "/api/clientes", { corpo: { nome: "Alfa" }, cookie: c.tablet });
    expect(sem.status).toBe(400);
    expect(sem.dados.codigo).toBe("tecnico_invalido");
    // Leitura do tablet não precisa; o escritório nunca manda.
    expect((await chamar("GET", "/api/clientes", { cookie: c.tablet })).status).toBe(200);
    expect((await escritorio("POST", "/api/clientes", { nome: "Beta" })).status).toBe(201);
  });
});

describe("código em todo 409", () => {
  it("e-mail e nome de tipo repetidos", async () => {
    const email = await escritorio("POST", "/api/usuarios", { nome: "Ana", email: "ana@atraseven.com.br", senha: "outra-senha-123" });
    expect(email.status).toBe(409);
    expect(email.dados.codigo).toBe("email_em_uso");
    const tipo = await escritorio("POST", "/api/tipos", { nome: "coroa e sem-fim" });
    expect(tipo.status).toBe(409);
    expect(tipo.dados.codigo).toBe("nome_em_uso");
  });
});

describe("listas paginadas", () => {
  it("clientes vêm de 50 em 50 com o total", async () => {
    const agora = new Date().toISOString();
    await env.DB.batch(
      Array.from({ length: 50 }, (_, i) =>
        env.DB.prepare("INSERT INTO clientes (nome, criado_em, atualizado_em) VALUES (?, ?, ?)").bind(`Cliente ${String(i).padStart(2, "0")}`, agora, agora)
      )
    );
    const p1 = await escritorio("GET", "/api/clientes");
    expect(p1.dados).toMatchObject({ total: 51, pagina: 1, por_pagina: 50 });
    expect(p1.dados.clientes).toHaveLength(50);
    const p2 = await escritorio("GET", "/api/clientes?pagina=2");
    expect(p2.dados.clientes.map((x) => x.nome)).toEqual(["Mineradora Alfa"]);
  });

  it("página absurda volta para a primeira em vez de dar erro", async () => {
    const r = await escritorio("GET", "/api/relatorios?pagina=99999999999999999999");
    expect(r.status).toBe(200);
    expect(r.dados.pagina).toBe(1);
  });
});

describe("ciclo", () => {
  it("mudar status e reabrir atualizam atualizado_em (o relatório sobe na lista)", async () => {
    const rel = await novoRelatorio(c);
    const antigo = "2020-01-01T00:00:00.000Z";
    const linha = () => env.DB.prepare("SELECT atualizado_em, atualizado_por FROM relatorios WHERE id = ?").bind(rel.id).first();
    const envelhecer = () => env.DB.prepare("UPDATE relatorios SET atualizado_em = ?, atualizado_por = ? WHERE id = ?").bind(antigo, c.tecnico, rel.id).run();
    await env.DB.prepare("UPDATE relatorios SET status = 'enviado' WHERE id = ?").bind(rel.id).run();
    await envelhecer();
    expect((await escritorio("POST", `/api/relatorios/${rel.id}/status`, { status: "recebido" })).status).toBe(200);
    // Mudança do escritório: sobe na lista e não fica com o nome do último técnico.
    expect(await linha()).toMatchObject({ atualizado_por: null });
    expect((await linha()).atualizado_em).not.toBe(antigo);
    await envelhecer();
    expect((await escritorio("POST", `/api/relatorios/${rel.id}/reabrir`)).status).toBe(200);
    expect(await linha()).toMatchObject({ atualizado_por: null });
    expect((await linha()).atualizado_em).not.toBe(antigo);
  });
});
