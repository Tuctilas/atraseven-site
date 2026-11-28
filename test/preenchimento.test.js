import { env } from "cloudflare:test";
import { describe, it, expect, beforeEach } from "vitest";
import { chamar, criarTecnico } from "./ajuda.js";
import { cenario, novoRelatorio } from "./cenario.js";

let c;
let rel;
beforeEach(async () => {
  c = await cenario();
  rel = await novoRelatorio(c);
});

const doTablet = (metodo, caminho, corpo, tecnico = c.tecnico) => chamar(metodo, caminho, { corpo, cookie: c.tablet, tecnico });
const obter = async () => (await chamar("GET", `/api/relatorios/${rel.id}`, { cookie: c.tablet })).dados;
const item = (i) => `/api/relatorios/${rel.id}/itens/${rel.itens[i].id}`;

describe("respostas do checklist", () => {
  it("salva estado, medida e texto, registrando quem preencheu", async () => {
    const maria = await criarTecnico("Maria");
    const r = await doTablet("PATCH", item(0), { valor_estado: "substituir", observacao: "Dentes gastos" }, maria);
    expect(r.dados).toMatchObject({ ok: true, atualizado_por_nome: "Maria" });
    await doTablet("PATCH", item(1), { valor_numero: 0.18 });
    await doTablet("PATCH", item(2), { valor_texto: "Trocar coroa e rolamentos" });
    const d = await obter();
    expect(d.itens.map((i) => [i.valor_estado, i.valor_numero, i.valor_texto])).toEqual([
      ["substituir", null, null],
      [null, 0.18, null],
      [null, null, "Trocar coroa e rolamentos"],
    ]);
    expect(d.itens[0]).toMatchObject({ observacao: "Dentes gastos", atualizado_por_nome: "Maria" });
    expect(d.atualizado_por_nome).toBe("João Técnico");
  });

  it("null limpa o valor", async () => {
    await doTablet("PATCH", item(0), { valor_estado: "ok" });
    await doTablet("PATCH", item(0), { valor_estado: null });
    expect((await obter()).itens[0].valor_estado).toBeNull();
  });

  it("recusa campo de outro formato, estado inválido e corpo vazio", async () => {
    expect((await doTablet("PATCH", item(0), { valor_numero: 1 })).dados.campos).toEqual({ valor_numero: "não se aplica a itens do formato estado" });
    expect((await doTablet("PATCH", item(0), { valor_estado: "quebrado" })).status).toBe(400);
    expect((await doTablet("PATCH", item(1), { valor_numero: "0,18" })).dados.campos).toEqual({ valor_numero: "deve ser número" });
    expect((await doTablet("PATCH", item(0), {})).dados.erro).toBe("Nada para salvar.");
  });

  it("item de outro relatório é 404", async () => {
    const outro = await novoRelatorio(c, "OS-2");
    expect((await doTablet("PATCH", `/api/relatorios/${rel.id}/itens/${outro.itens[0].id}`, { valor_estado: "ok" })).status).toBe(404);
  });

  it("relatório enviado não aceita respostas", async () => {
    await env.DB.prepare("UPDATE relatorios SET status = 'enviado', enviado_por = ? WHERE id = ?").bind(c.tecnico, rel.id).run();
    const r = await doTablet("PATCH", item(0), { valor_estado: "ok" });
    expect(r.status).toBe(409);
    expect(r.dados.codigo).toBe("nao_editavel");
  });

  it("o escritório não preenche", async () => {
    const r = await chamar("PATCH", item(0), { corpo: { valor_estado: "ok" }, cookie: c.escritorio.cookie });
    expect(r.status).toBe(403);
  });
});

describe("peças", () => {
  it("adiciona, edita e remove", async () => {
    const nova = await doTablet("POST", `/api/relatorios/${rel.id}/pecas`, { descricao: "Rolamento 6310", quantidade: 2, situacao: "necessaria" });
    expect(nova.status).toBe(201);
    expect(nova.dados).toMatchObject({ descricao: "Rolamento 6310", quantidade: 2, situacao: "necessaria", atualizado_por_nome: "João Técnico" });
    const editada = await doTablet("PATCH", `/api/relatorios/${rel.id}/pecas/${nova.dados.id}`, { situacao: "trocada" });
    expect(editada.dados).toMatchObject({ descricao: "Rolamento 6310", situacao: "trocada" });
    expect((await obter()).pecas).toHaveLength(1);
    const removida = await doTablet("DELETE", `/api/relatorios/${rel.id}/pecas/${nova.dados.id}`);
    expect(removida.dados).toEqual({ ok: true });
    expect((await obter()).pecas).toHaveLength(0);
  });

  it("valida quantidade e situação; peça de outro relatório é 404", async () => {
    const base = `/api/relatorios/${rel.id}/pecas`;
    expect((await doTablet("POST", base, { descricao: "X", quantidade: 0, situacao: "trocada" })).status).toBe(400);
    expect((await doTablet("POST", base, { descricao: "X", quantidade: 1, situacao: "talvez" })).status).toBe(400);
    expect((await doTablet("PATCH", `${base}/999`, { quantidade: 1 })).status).toBe(404);
    const { dados } = await doTablet("POST", base, { descricao: "X", quantidade: 1, situacao: "trocada" });
    expect((await doTablet("PATCH", `${base}/${dados.id}`, {})).dados.erro).toBe("Nada para salvar.");
  });
});

describe("horas", () => {
  it("lança horas de qualquer técnico ativo, em passos de 15 minutos", async () => {
    const maria = await criarTecnico("Maria");
    const base = `/api/relatorios/${rel.id}/horas`;
    const nova = await doTablet("POST", base, { tecnico_id: maria, data: "2026-11-27", horas: 3.75, atividade: "Desmontagem" });
    expect(nova.status).toBe(201);
    expect(nova.dados).toMatchObject({ tecnico_id: maria, tecnico_nome: "Maria", data: "2026-11-27", horas: 3.75, atividade: "Desmontagem" });
    expect((await doTablet("PATCH", `${base}/${nova.dados.id}`, { horas: 4 })).dados.horas).toBe(4);
    expect((await obter()).horas).toHaveLength(1);
    expect((await doTablet("DELETE", `${base}/${nova.dados.id}`)).dados).toEqual({ ok: true });
  });

  it("recusa técnico inativo, horas fora do passo e data inválida", async () => {
    const inativo = await criarTecnico("Saiu", false);
    const base = `/api/relatorios/${rel.id}/horas`;
    expect((await doTablet("POST", base, { tecnico_id: inativo, data: "2026-11-27", horas: 1 })).dados.campos).toEqual({ tecnico_id: "técnico não encontrado ou inativo" });
    expect((await doTablet("POST", base, { tecnico_id: c.tecnico, data: "2026-11-27", horas: 1.3 })).dados.campos).toEqual({ horas: "deve ser múltiplo de 0.25" });
    expect((await doTablet("POST", base, { tecnico_id: c.tecnico, data: "27/11", horas: 1 })).status).toBe(400);
    expect((await doTablet("POST", base, { tecnico_id: c.tecnico, data: "2026-11-27", horas: 25 })).status).toBe(400);
  });
});
