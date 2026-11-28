import { env } from "cloudflare:test";
import { describe, it, expect, beforeEach } from "vitest";
import { chamar, criarTecnico } from "./ajuda.js";
import { cenario, novoRelatorio } from "./cenario.js";

let c;
beforeEach(async () => {
  c = await cenario();
});

describe("criar relatório", () => {
  it("copia só os itens ativos do tipo e registra o evento", async () => {
    const r = await chamar("POST", "/api/relatorios", {
      corpo: { equipamento_id: c.equipamentoId, numero_os: " OS-1001 ", defeito_relatado: "Ruído alto" },
      cookie: c.tablet,
      tecnico: c.tecnico,
    });
    expect(r.status).toBe(201);
    expect(r.dados).toMatchObject({
      numero_os: "OS-1001",
      status: "em_andamento",
      cliente_nome: "Mineradora Alfa",
      tipo_nome: "Coroa e sem-fim",
      tag: "TR-01",
      criado_por_nome: "João Técnico",
      atualizado_por_nome: "João Técnico",
      defeito_relatado: "Ruído alto",
    });
    expect(r.dados.itens.map((i) => [i.secao, i.rotulo, i.formato, i.unidade])).toEqual([
      ["Engrenagens", "Coroa", "estado", null],
      ["Engrenagens", "Folga coroa/sem-fim", "medida", "mm"],
      ["Geral", "Parecer técnico", "texto", null],
    ]);
    expect(r.dados.eventos).toMatchObject([{ acao: "criado", ator_tipo: "tecnico", ator_nome: "João Técnico" }]);
    expect(r.dados).toMatchObject({ fotos: [], pecas: [], horas: [] });
  });

  it("exige técnico escolhido e ativo", async () => {
    const corpo = { equipamento_id: c.equipamentoId, numero_os: "OS-1" };
    const sem = await chamar("POST", "/api/relatorios", { corpo, cookie: c.tablet });
    expect(sem.status).toBe(400);
    expect(sem.dados).toEqual({ erro: "Escolha quem você é antes de continuar.", codigo: "tecnico_invalido" });
    const inativo = await criarTecnico("Fulano", false);
    expect((await chamar("POST", "/api/relatorios", { corpo, cookie: c.tablet, tecnico: inativo })).dados.codigo).toBe("tecnico_invalido");
  });

  it("valida equipamento e OS; o escritório não cria", async () => {
    const r = await chamar("POST", "/api/relatorios", { corpo: { equipamento_id: 999, numero_os: "OS-1" }, cookie: c.tablet, tecnico: c.tecnico });
    expect(r.dados.campos).toEqual({ equipamento_id: "equipamento não encontrado" });
    const semOs = await chamar("POST", "/api/relatorios", { corpo: { equipamento_id: c.equipamentoId }, cookie: c.tablet, tecnico: c.tecnico });
    expect(semOs.dados.campos).toEqual({ numero_os: "obrigatório" });
    const doEscritorio = await chamar("POST", "/api/relatorios", { corpo: { equipamento_id: c.equipamentoId, numero_os: "X" }, cookie: c.escritorio.cookie });
    expect(doEscritorio.status).toBe(403);
  });

  it("mudar o modelo depois não altera o relatório já criado", async () => {
    const rel = await novoRelatorio(c);
    await env.DB.prepare("UPDATE itens_checklist SET rotulo = 'Mudou' WHERE id = ?").bind(c.itens[0]).run();
    const depois = await chamar("GET", `/api/relatorios/${rel.id}`, { cookie: c.tablet });
    expect(depois.dados.itens[0].rotulo).toBe("Coroa");
  });
});

describe("listar relatórios", () => {
  it("filtra por status, cliente, OS exata e busca por texto", async () => {
    await novoRelatorio(c, "OS-1");
    await novoRelatorio(c, "OS-2");
    await env.DB.prepare("UPDATE relatorios SET status = 'enviado' WHERE numero_os = 'OS-2'").run();
    const lista = (q) => chamar("GET", `/api/relatorios${q}`, { cookie: c.escritorio.cookie });

    expect((await lista("")).dados).toMatchObject({ total: 2, pagina: 1, por_pagina: 50 });
    expect((await lista("?status=enviado")).dados.relatorios.map((r) => r.numero_os)).toEqual(["OS-2"]);
    expect((await lista(`?cliente_id=${c.clienteId}`)).dados.total).toBe(2);
    expect((await lista("?os=OS-1")).dados.relatorios.map((r) => r.numero_os)).toEqual(["OS-1"]);
    expect((await lista("?q=mineradora")).dados.total).toBe(2);
    expect((await lista("?q=SN-123")).dados.total).toBe(2);
    expect((await lista("?q=inexistente")).dados.total).toBe(0);
    expect((await lista("?status=xyz")).status).toBe(400);
  });

  it("cada item da lista traz cliente, equipamento e técnicos", async () => {
    await novoRelatorio(c);
    const { dados } = await chamar("GET", "/api/relatorios", { cookie: c.tablet });
    expect(dados.relatorios[0]).toMatchObject({
      numero_os: "OS-1001",
      cliente_nome: "Mineradora Alfa",
      fabricante: "SEW",
      modelo: "S67",
      tag: "TR-01",
      criado_por_nome: "João Técnico",
      atualizado_por_nome: "João Técnico",
      enviado_por_nome: null,
    });
  });

  it("filtro de data usa o dia de Brasília", async () => {
    const rel = await novoRelatorio(c);
    // 01:30 UTC do dia 11 = 22:30 do dia 10 em Brasília.
    await env.DB.prepare("UPDATE relatorios SET criado_em = '2026-11-11T01:30:00.000Z' WHERE id = ?").bind(rel.id).run();
    const lista = (q) => chamar("GET", `/api/relatorios${q}`, { cookie: c.escritorio.cookie });
    expect((await lista("?de=2026-11-10&ate=2026-11-10")).dados.total).toBe(1);
    expect((await lista("?de=2026-11-11")).dados.total).toBe(0);
    expect((await lista("?de=10/11/2026")).status).toBe(400);
  });

  it("filtro por técnico considera quem criou, enviou ou preencheu", async () => {
    const outro = await criarTecnico("Maria");
    const rel = await novoRelatorio(c);
    const lista = (id) => chamar("GET", `/api/relatorios?tecnico_id=${id}`, { cookie: c.escritorio.cookie });
    expect((await lista(outro)).dados.total).toBe(0);
    await env.DB.prepare("UPDATE relatorio_itens SET atualizado_por = ? WHERE relatorio_id = ?").bind(outro, rel.id).run();
    expect((await lista(outro)).dados.total).toBe(1);
    expect((await lista(c.tecnico)).dados.total).toBe(1);
  });

  it("pagina de 50 em 50", async () => {
    for (let i = 0; i < 51; i++) await novoRelatorio(c, `OS-${i}`);
    const p2 = await chamar("GET", "/api/relatorios?pagina=2", { cookie: c.escritorio.cookie });
    expect(p2.dados).toMatchObject({ total: 51, pagina: 2 });
    expect(p2.dados.relatorios).toHaveLength(1);
  });
});

describe("obter e editar", () => {
  it("relatório inexistente é 404", async () => {
    expect((await chamar("GET", "/api/relatorios/999", { cookie: c.tablet })).status).toBe(404);
  });

  it("o escritório abrir relatório em andamento NÃO marca como visto", async () => {
    const rel = await novoRelatorio(c);
    const r = await chamar("GET", `/api/relatorios/${rel.id}`, { cookie: c.escritorio.cookie });
    expect(r.dados.visto_escritorio_em).toBeNull();
    expect((await chamar("GET", "/api/relatorios/contagem", { cookie: c.escritorio.cookie })).dados).toEqual({ nao_vistos: 0 });
  });

  it("PATCH altera a identificação e registra quem alterou", async () => {
    const rel = await novoRelatorio(c);
    const maria = await criarTecnico("Maria");
    const r = await chamar("PATCH", `/api/relatorios/${rel.id}`, {
      corpo: { numero_os: "OS-2000", observacoes: "Cliente pediu urgência" },
      cookie: c.tablet,
      tecnico: maria,
    });
    expect(r.dados).toEqual({ ok: true });
    const depois = (await chamar("GET", `/api/relatorios/${rel.id}`, { cookie: c.tablet })).dados;
    expect(depois).toMatchObject({ numero_os: "OS-2000", observacoes: "Cliente pediu urgência", defeito_relatado: "Ruído alto", atualizado_por_nome: "Maria" });
    const vazio = await chamar("PATCH", `/api/relatorios/${rel.id}`, { corpo: { numero_os: "" }, cookie: c.tablet, tecnico: maria });
    expect(vazio.dados.campos).toEqual({ numero_os: "obrigatório" });
  });

  it("relatório enviado não pode ser editado pelo tablet", async () => {
    const rel = await novoRelatorio(c);
    await env.DB.prepare("UPDATE relatorios SET status = 'enviado', enviado_por = ? WHERE id = ?").bind(c.tecnico, rel.id).run();
    const r = await chamar("PATCH", `/api/relatorios/${rel.id}`, { corpo: { observacoes: "x" }, cookie: c.tablet, tecnico: c.tecnico });
    expect(r.status).toBe(409);
    expect(r.dados).toEqual({ erro: "Este relatório já foi enviado por João Técnico.", codigo: "nao_editavel", status_atual: "enviado" });
  });
});
