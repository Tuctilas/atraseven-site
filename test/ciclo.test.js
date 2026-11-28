import { describe, it, expect, beforeEach } from "vitest";
import { chamar } from "./ajuda.js";
import { cenario, novoRelatorio } from "./cenario.js";

let c;
let rel;
beforeEach(async () => {
  c = await cenario();
  rel = await novoRelatorio(c);
});

const tablet = (metodo, caminho, corpo) => chamar(metodo, caminho, { corpo, cookie: c.tablet, tecnico: c.tecnico });
const escritorio = (metodo, caminho, corpo) => chamar(metodo, caminho, { corpo, cookie: c.escritorio.cookie });
const enviar = () => tablet("POST", `/api/relatorios/${rel.id}/enviar`);

async function preencherTudo() {
  await tablet("PATCH", `/api/relatorios/${rel.id}/itens/${rel.itens[0].id}`, { valor_estado: "ok" });
  // Medida sem número, mas com observação, conta como respondida.
  await tablet("PATCH", `/api/relatorios/${rel.id}/itens/${rel.itens[1].id}`, { observacao: "Sem acesso para medir" });
  await tablet("PATCH", `/api/relatorios/${rel.id}/itens/${rel.itens[2].id}`, { valor_texto: "Revisão completa" });
}

describe("enviar", () => {
  it("aponta o que falta preencher", async () => {
    await tablet("PATCH", `/api/relatorios/${rel.id}/itens/${rel.itens[0].id}`, { valor_estado: "ok" });
    const r = await enviar();
    expect(r.status).toBe(422);
    expect(r.dados).toEqual({
      erro: "Ainda falta preencher alguns itens.",
      codigo: "incompleto",
      faltando: [
        { tipo: "item", id: rel.itens[1].id, secao: "Engrenagens", rotulo: "Folga coroa/sem-fim" },
        { tipo: "item", id: rel.itens[2].id, secao: "Geral", rotulo: "Parecer técnico" },
      ],
    });
  });

  it("envia quando tudo está respondido e trava a edição no tablet", async () => {
    await preencherTudo();
    expect((await enviar()).dados).toEqual({ ok: true, status: "enviado" });
    const d = (await escritorio("GET", `/api/relatorios/${rel.id}`)).dados;
    expect(d).toMatchObject({ status: "enviado", enviado_por_nome: "João Técnico" });
    expect(d.enviado_em).not.toBeNull();
    expect(d.eventos.map((e) => e.acao)).toEqual(["criado", "enviado"]);
    const edicao = await tablet("PATCH", `/api/relatorios/${rel.id}`, { observacoes: "x" });
    expect(edicao.status).toBe(409);
    expect((await enviar()).status).toBe(409);
  });

  it("o escritório abrir o relatório enviado marca como visto", async () => {
    await preencherTudo();
    await enviar();
    expect((await escritorio("GET", "/api/relatorios/contagem")).dados).toEqual({ nao_vistos: 1 });
    await tablet("GET", `/api/relatorios/${rel.id}`);
    expect((await escritorio("GET", "/api/relatorios/contagem")).dados).toEqual({ nao_vistos: 1 });
    const aberto = await escritorio("GET", `/api/relatorios/${rel.id}`);
    expect(aberto.dados.visto_escritorio_em).not.toBeNull();
    expect((await escritorio("GET", "/api/relatorios/contagem")).dados).toEqual({ nao_vistos: 0 });
  });
});

describe("status e reabrir", () => {
  beforeEach(async () => {
    await preencherTudo();
    await enviar();
  });

  it("segue enviado → recebido → orcado, só para frente", async () => {
    const pulo = await escritorio("POST", `/api/relatorios/${rel.id}/status`, { status: "orcado" });
    expect(pulo.status).toBe(409);
    expect(pulo.dados).toEqual({ erro: "Mudança de status não permitida.", codigo: "transicao_invalida", status_atual: "enviado" });
    expect((await escritorio("POST", `/api/relatorios/${rel.id}/status`, { status: "recebido" })).dados).toEqual({ ok: true, status: "recebido" });
    expect((await escritorio("POST", `/api/relatorios/${rel.id}/status`, { status: "orcado" })).dados).toEqual({ ok: true, status: "orcado" });
    expect((await escritorio("POST", `/api/relatorios/${rel.id}/status`, { status: "recebido" })).status).toBe(409);
    expect((await escritorio("POST", `/api/relatorios/${rel.id}/status`, { status: "em_andamento" })).status).toBe(400);
    const eventos = (await escritorio("GET", `/api/relatorios/${rel.id}`)).dados.eventos;
    expect(eventos.slice(-2)).toMatchObject([
      { acao: "status", detalhe: "recebido", ator_tipo: "escritorio", ator_nome: "Ana Escritório" },
      { acao: "status", detalhe: "orcado" },
    ]);
  });

  it("reabrir volta para em andamento, libera o tablet e permite reenviar", async () => {
    await escritorio("POST", `/api/relatorios/${rel.id}/status`, { status: "recebido" });
    expect((await escritorio("POST", `/api/relatorios/${rel.id}/reabrir`)).dados).toEqual({ ok: true, status: "em_andamento" });
    const d = (await tablet("GET", `/api/relatorios/${rel.id}`)).dados;
    expect(d).toMatchObject({ status: "em_andamento", enviado_em: null, enviado_por: null, visto_escritorio_em: null });
    expect(d.eventos.at(-1)).toMatchObject({ acao: "reaberto", ator_nome: "Ana Escritório" });
    expect((await tablet("PATCH", `/api/relatorios/${rel.id}`, { observacoes: "Faltou foto" })).status).toBe(200);
    expect((await escritorio("POST", `/api/relatorios/${rel.id}/reabrir`)).dados.codigo).toBe("transicao_invalida");
    expect((await enviar()).status).toBe(200);
    expect((await escritorio("GET", "/api/relatorios/contagem")).dados).toEqual({ nao_vistos: 1 });
  });

  it("relatório inexistente é 404", async () => {
    expect((await escritorio("POST", "/api/relatorios/999/status", { status: "recebido" })).status).toBe(404);
    expect((await escritorio("POST", "/api/relatorios/999/reabrir")).status).toBe(404);
  });
});
