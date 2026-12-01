/**
 * caixa-lancamentos.test.js | Entradas e saídas: criar (a vencer ou já
 * pago), validar, dar baixa, estornar, editar, excluir, a trava do dia
 * fechado e a lista com filtros e totais.
 */
import { env } from "cloudflare:test";
import { describe, it, expect, beforeEach } from "vitest";
import { chamar, entrarEscritorio } from "./ajuda.js";
import { hojeBrasilia, somarDias } from "../servidor/caixa-regras.js";

let admin;
let cat;
beforeEach(async () => {
  admin = (await entrarEscritorio()).cookie;
  const { results } = await env.DB.prepare("SELECT id, nome, tipo FROM caixa_categorias").all();
  const id = (nome, tipo) => results.find((c) => c.nome === nome && c.tipo === tipo).id;
  cat = { servico: id("Serviço/Manutenção", "entrada"), pecas: id("Peças e material", "saida"), aluguel: id("Aluguel", "saida") };
});

const hoje = () => hojeBrasilia();
const criar = (corpo) => chamar("POST", "/api/caixa/lancamentos", { corpo, cookie: admin });
const entrada = (extra = {}) => criar({ tipo: "entrada", descricao: "Revisão do redutor", valor: 150000, categoria_id: cat.servico, ...extra });
const saida = (extra = {}) => criar({ tipo: "saida", descricao: "Rolamentos", valor: 30000, categoria_id: cat.pecas, ...extra });
const editar = (id, corpo) => chamar("PATCH", `/api/caixa/lancamentos/${id}`, { corpo, cookie: admin });
const excluir = (id) => chamar("DELETE", `/api/caixa/lancamentos/${id}`, { cookie: admin });
const acao = (id, qual) => chamar("POST", `/api/caixa/lancamentos/${id}/${qual}`, { corpo: {}, cookie: admin });
const abrir = () => chamar("POST", "/api/caixa/dia/abrir", { corpo: { contado: 0 }, cookie: admin });
const fechar = (contado) => chamar("POST", "/api/caixa/dia/fechar", { corpo: { contado }, cookie: admin });
const listar = async (busca = "") => (await chamar("GET", `/api/caixa/lancamentos${busca}`, { cookie: admin })).dados;
const novoCliente = async () =>
  (await chamar("POST", "/api/clientes", { corpo: { nome: "Mineradora Alfa", cnpj: "00.000.000/0001-00" }, cookie: admin })).dados.id;

/** As ações registradas em caixa_eventos para um lançamento, na ordem. */
async function acoesDo(id) {
  const { results } = await env.DB.prepare("SELECT acao FROM caixa_eventos WHERE alvo = 'lancamento' AND alvo_id = ? ORDER BY id").bind(id).all();
  return results.map((e) => e.acao);
}
/** Todos os eventos do caixa, na ordem em que foram gravados, como "alvo:acao". */
async function linhaDoTempo() {
  const { results } = await env.DB.prepare("SELECT alvo, acao FROM caixa_eventos ORDER BY id").all();
  return results.map((e) => `${e.alvo}:${e.acao}`);
}
/** a aconteceu, e antes de b (ou b não aconteceu). */
const antes = (lista, a, b) => lista.includes(a) && (!lista.includes(b) || lista.indexOf(a) < lista.indexOf(b));
const status = (respostas) => respostas.map((r) => r.status).sort();
const codigoDo409 = (respostas) => respostas.find((r) => r.status === 409)?.dados.codigo;

describe("caixa: lançamentos", () => {
  it("cria a vencer (vencimento padrão: hoje) com categoria e cliente", async () => {
    const clienteId = await novoCliente();
    const r = await entrada({ cliente_id: clienteId, forma: "pix", observacao: "Metade na entrega" });
    expect(r.status).toBe(201);
    expect(r.dados).toMatchObject({
      tipo: "entrada", descricao: "Revisão do redutor", valor: 150000, categoria_nome: "Serviço/Manutenção",
      cliente_id: clienteId, cliente_nome: "Mineradora Alfa", cliente_cnpj: "00.000.000/0001-00", forma: "pix",
      vencimento: hoje(), situacao: "a_vencer", situacao_visivel: "a_vencer", pago_em: null, dia_id: null,
      travado: false, observacao: "Metade na entrega",
    });
    expect(r.dados).not.toHaveProperty("dia_fechado_em");
  });

  it("validação: valor, categoria, cliente, forma, data e pago", async () => {
    const casos = [
      [{ valor: 0 }, "valor"],
      [{ valor: 10.5 }, "valor"],
      [{ categoria_id: cat.pecas }, "categoria_id"],
      [{ categoria_id: 99999 }, "categoria_id"],
      [{ cliente_id: 99999 }, "cliente_id"],
      [{ forma: "cheque" }, "forma"],
      [{ vencimento: "2026-02-30" }, "vencimento"],
      [{ pago: "sim" }, "pago"],
      [{ descricao: "" }, "descricao"],
      [{ tipo: "troca" }, "tipo"],
    ];
    for (const [extra, campo] of casos) {
      const r = await entrada(extra);
      expect(r.status, JSON.stringify(extra)).toBe(400);
      expect(r.dados.campos, JSON.stringify(extra)).toHaveProperty(campo);
    }
    await env.DB.prepare("UPDATE caixa_categorias SET ativo = 0 WHERE id = ?").bind(cat.servico).run();
    expect((await entrada()).dados.campos).toEqual({ categoria_id: "categoria desativada" });
  });

  it("pago na criação exige o caixa de hoje aberto", async () => {
    const semDia = await entrada({ pago: true });
    expect(semDia.status).toBe(409);
    expect(semDia.dados.codigo).toBe("sem_dia_aberto");
    const dia = (await abrir()).dados;
    const r = await entrada({ pago: true });
    expect(r.status).toBe(201);
    expect(r.dados).toMatchObject({ situacao: "pago", situacao_visivel: "pago", pago_em: hoje(), dia_id: dia.id, travado: false });
  });

  it("baixa e estorno", async () => {
    const l = (await entrada()).dados;
    expect((await acao(l.id, "baixa")).dados.codigo).toBe("sem_dia_aberto");
    await abrir();
    const paga = await acao(l.id, "baixa");
    expect(paga.status).toBe(200);
    expect(paga.dados).toMatchObject({ situacao: "pago", pago_em: hoje() });
    expect((await acao(l.id, "baixa")).dados.codigo).toBe("ja_pago");
    const estornada = await acao(l.id, "estorno");
    expect(estornada.dados).toMatchObject({ situacao: "a_vencer", pago_em: null, dia_id: null });
    expect((await acao(l.id, "estorno")).dados.codigo).toBe("nao_pago");
    expect((await acao(9999, "baixa")).status).toBe(404);
  });

  it("pago: muda descrição, mas não valor nem tipo, e só exclui depois de estornar", async () => {
    await abrir();
    const l = (await entrada({ pago: true })).dados;
    expect((await editar(l.id, { descricao: "Revisão completa" })).dados.descricao).toBe("Revisão completa");
    expect((await editar(l.id, { valor: 1 })).dados.codigo).toBe("ja_pago");
    expect((await editar(l.id, { tipo: "saida", categoria_id: cat.pecas })).dados.codigo).toBe("ja_pago");
    expect((await excluir(l.id)).dados.codigo).toBe("ja_pago");
    await acao(l.id, "estorno");
    expect((await editar(l.id, { valor: 2000 })).dados.valor).toBe(2000);
    expect((await excluir(l.id)).dados).toEqual({ ok: true });
    expect(await env.DB.prepare("SELECT id FROM caixa_lancamentos WHERE id = ?").bind(l.id).first()).toBe(null);
  });

  it("dia fechado trava o que foi pago nele; reabrir o dia destrava", async () => {
    const dia = (await abrir()).dados;
    const l = (await entrada({ pago: true })).dados;
    await fechar(150000);
    const travado = (await listar()).lancamentos.find((x) => x.id === l.id);
    expect(travado.travado).toBe(true);
    expect((await editar(l.id, { descricao: "x" })).dados.codigo).toBe("dia_fechado");
    expect((await acao(l.id, "estorno")).dados.codigo).toBe("dia_fechado");
    expect((await excluir(l.id)).dados.codigo).toBe("dia_fechado");
    await chamar("POST", `/api/caixa/dias/${dia.id}/reabrir`, { corpo: {}, cookie: admin });
    expect((await editar(l.id, { descricao: "x" })).status).toBe(200);
  });

  it("a vencer: edita, troca de tipo com categoria do novo tipo, tira o cliente e exclui; tudo fica registrado", async () => {
    const clienteId = await novoCliente();
    const l = (await entrada({ cliente_id: clienteId })).dados;
    expect((await editar(l.id, { tipo: "saida" })).dados.campos).toEqual({ categoria_id: "categoria de entrada" });
    const trocada = await editar(l.id, { tipo: "saida", categoria_id: cat.pecas, valor: 9900 });
    expect(trocada.dados).toMatchObject({ tipo: "saida", categoria_nome: "Peças e material", valor: 9900 });
    expect((await editar(l.id, { cliente_id: null })).dados.cliente_nome).toBe(null);
    expect((await editar(l.id, {})).status).toBe(400);
    await excluir(l.id);
    const { results } = await env.DB.prepare("SELECT acao, detalhe FROM caixa_eventos WHERE alvo = 'lancamento' AND alvo_id = ? ORDER BY id").bind(l.id).all();
    expect(results.map((e) => e.acao)).toEqual(["criado", "editado", "editado", "excluido"]);
    expect(results[1].detalhe).toBe("R$ 1.500,00 → R$ 99,00");
  });

  it("pago na criação com o caixa de hoje já fechado é 409 e não grava lançamento nem evento", async () => {
    await abrir();
    await fechar(0);
    const r = await entrada({ pago: true });
    expect(r.status).toBe(409);
    expect(r.dados.codigo).toBe("sem_dia_aberto");
    expect((await env.DB.prepare("SELECT COUNT(*) AS n FROM caixa_lancamentos").first()).n).toBe(0);
    expect((await env.DB.prepare("SELECT COUNT(*) AS n FROM caixa_eventos WHERE alvo = 'lancamento'").first()).n).toBe(0);
  });

  it("criar grava o evento com o id do lançamento novo (a vencer e pago)", async () => {
    await abrir();
    const aVencer = (await entrada()).dados;
    const pago = (await entrada({ pago: true })).dados;
    expect(await acoesDo(aVencer.id)).toEqual(["criado"]);
    expect(await acoesDo(pago.id)).toEqual(["criado"]);
  });

  it("baixa duas vezes, seguidas ou ao mesmo tempo: a segunda é 409 ja_pago e só um evento", async () => {
    await abrir();
    const a = (await entrada()).dados;
    expect((await acao(a.id, "baixa")).status).toBe(200);
    expect((await acao(a.id, "baixa")).dados.codigo).toBe("ja_pago");
    expect(await acoesDo(a.id)).toEqual(["criado", "baixa"]);

    const b = (await entrada()).dados;
    const juntos = await Promise.all([acao(b.id, "baixa"), acao(b.id, "baixa")]);
    expect(status(juntos)).toEqual([200, 409]);
    expect(codigoDo409(juntos)).toBe("ja_pago");
    expect(await acoesDo(b.id)).toEqual(["criado", "baixa"]);
  });

  it("estorno duas vezes, seguidas ou ao mesmo tempo: a segunda é 409 nao_pago e só um evento", async () => {
    await abrir();
    const a = (await entrada({ pago: true })).dados;
    expect((await acao(a.id, "estorno")).status).toBe(200);
    expect((await acao(a.id, "estorno")).dados.codigo).toBe("nao_pago");
    expect(await acoesDo(a.id)).toEqual(["criado", "estorno"]);

    const b = (await entrada({ pago: true })).dados;
    const juntos = await Promise.all([acao(b.id, "estorno"), acao(b.id, "estorno")]);
    expect(status(juntos)).toEqual([200, 409]);
    expect(codigoDo409(juntos)).toBe("nao_pago");
    expect(await acoesDo(b.id)).toEqual(["criado", "estorno"]);
  });

  it("excluir duas vezes, seguidas ou ao mesmo tempo: a segunda não acha o lançamento e só um evento", async () => {
    // Os dois criados antes: sem AUTOINCREMENT, o id de um excluído volta a ser usado.
    const a = (await entrada()).dados;
    const b = (await entrada()).dados;
    expect((await excluir(a.id)).status).toBe(200);
    expect((await excluir(a.id)).status).toBe(404);
    expect(await acoesDo(a.id)).toEqual(["criado", "excluido"]);

    const juntos = await Promise.all([excluir(b.id), excluir(b.id)]);
    expect(status(juntos)).toEqual([200, 404]);
    expect(await acoesDo(b.id)).toEqual(["criado", "excluido"]);
  });

  it("lista: período (padrão: o mês atual), filtros, totais e ordem", async () => {
    const clienteId = await novoCliente();
    const h = hoje();
    await entrada({ valor: 1000, vencimento: h, cliente_id: clienteId });
    await saida({ valor: 300, vencimento: h });
    await entrada({ valor: 500, vencimento: somarDias(h, -1), descricao: "Atrasada" });
    await entrada({ valor: 700, vencimento: somarDias(h, 10), descricao: "Futura" });
    const periodo = `de=${somarDias(h, -40)}&ate=${somarDias(h, 40)}`;

    const tudo = await listar(`?${periodo}`);
    expect(tudo.total).toBe(4);
    expect(tudo.totais).toEqual({ entradas: 2200, saidas: 300 });
    expect(tudo.lancamentos[0].descricao).toBe("Futura");

    expect((await listar(`?${periodo}&situacao=vencido`)).lancamentos.map((l) => l.valor)).toEqual([500]);
    expect((await listar(`?${periodo}&situacao=a_vencer`)).total).toBe(3);
    expect((await listar(`?${periodo}&situacao=pago`)).total).toBe(0);
    expect((await listar(`?${periodo}&tipo=saida`)).total).toBe(1);
    expect((await listar(`?${periodo}&categoria=${cat.pecas}`)).total).toBe(1);
    expect((await listar(`?${periodo}&cliente=${clienteId}`)).lancamentos.map((l) => l.valor)).toEqual([1000]);

    const padrao = await listar();
    expect(padrao.de).toBe(`${h.slice(0, 7)}-01`);
    expect(padrao.por_pagina).toBe(50);

    for (const busca of ["?situacao=xyz", "?cliente=abc", "?de=2026-13-01", "?tipo=troca"]) {
      expect((await chamar("GET", `/api/caixa/lancamentos${busca}`, { cookie: admin })).status, busca).toBe(400);
    }
  });
});

/**
 * Corridas: dois pedidos ao mesmo tempo, com o segundo começando depois de n
 * consultas ao banco. Cada n dá uma ordem diferente entre a leitura e a
 * escrita de um e de outro; com o código antigo algumas dessas ordens pagavam
 * num dia fechado ou mudavam o valor de um pago. Em qualquer ordem, o que vale
 * é: ou o segundo entrou antes (e o evento dele vem antes), ou é 409 e nada muda.
 */
describe("caixa: lançamentos ao mesmo tempo que outra gravação", () => {
  const depoisDe = async (n, fazer) => {
    for (let i = 0; i < n; i++) await env.DB.prepare("SELECT 1").first();
    return fazer();
  };
  /** O fechamento ou passou com o esperado certo (o saldo final), ou foi 409 porque o saldo mudou no meio. */
  const conferirFechamento = async (fechou) => {
    const saldo = (await chamar("GET", "/api/caixa/dia", { cookie: admin })).dados.saldo;
    if (fechou.status === 200) expect(fechou.dados.fechamento_esperado).toBe(saldo);
    else expect([fechou.status, fechou.dados.codigo]).toEqual([409, "saldo_mudou"]);
  };
  const situacaoDe = async (id) => (await env.DB.prepare("SELECT situacao, valor, descricao FROM caixa_lancamentos WHERE id = ?").bind(id).first());

  for (const n of [0, 1, 2, 3]) {
    it(`baixa ${n} consultas depois do fechamento: não paga num dia fechado`, async () => {
      await abrir();
      const l = (await entrada()).dados;
      const [fechou, baixa] = await Promise.all([fechar(0), depoisDe(n, () => acao(l.id, "baixa"))]);
      await conferirFechamento(fechou);
      if (baixa.status === 200) {
        expect((await situacaoDe(l.id)).situacao).toBe("pago");
        expect(antes(await linhaDoTempo(), "lancamento:baixa", "dia:fechado")).toBe(true);
      } else {
        expect(baixa.status).toBe(409);
        expect(baixa.dados.codigo).toBe("sem_dia_aberto");
        expect((await situacaoDe(l.id)).situacao).toBe("a_vencer");
        expect(await acoesDo(l.id)).toEqual(["criado"]);
      }
    });

    it(`fechar ${n} consultas depois de uma baixa: o esperado do fechamento conta o que foi pago antes dele`, async () => {
      await abrir();
      const l = (await entrada({ valor: 2500 })).dados;
      const [baixa, fechou] = await Promise.all([acao(l.id, "baixa"), depoisDe(n, () => fechar(0))]);
      await conferirFechamento(fechou);
      if (fechou.status === 409) {
        expect(baixa.status).toBe(200);
        expect(await linhaDoTempo()).toEqual(["dia:aberto", "lancamento:criado", "lancamento:baixa"]);
      }
    });

    it(`criar já pago ${n} consultas depois do fechamento: não cria pago num dia fechado`, async () => {
      await abrir();
      const [fechou, criado] = await Promise.all([fechar(0), depoisDe(n, () => entrada({ pago: true }))]);
      await conferirFechamento(fechou);
      if (criado.status === 201) {
        expect(antes(await linhaDoTempo(), "lancamento:criado", "dia:fechado")).toBe(true);
      } else {
        expect(criado.status).toBe(409);
        expect(criado.dados.codigo).toBe("sem_dia_aberto");
        expect((await env.DB.prepare("SELECT COUNT(*) AS n FROM caixa_lancamentos").first()).n).toBe(0);
        expect(await linhaDoTempo()).toEqual(["dia:aberto", "dia:fechado"]);
      }
    });

    it(`estorno ${n} consultas depois do fechamento: não estorna num dia fechado`, async () => {
      await abrir();
      const l = (await entrada({ pago: true })).dados;
      const [fechou, estorno] = await Promise.all([fechar(0), depoisDe(n, () => acao(l.id, "estorno"))]);
      await conferirFechamento(fechou);
      if (estorno.status === 200) {
        expect((await situacaoDe(l.id)).situacao).toBe("a_vencer");
        expect(antes(await linhaDoTempo(), "lancamento:estorno", "dia:fechado")).toBe(true);
      } else {
        expect(estorno.status).toBe(409);
        expect(estorno.dados.codigo).toBe("dia_fechado");
        expect((await situacaoDe(l.id)).situacao).toBe("pago");
        expect(await acoesDo(l.id)).toEqual(["criado"]);
      }
    });

    it(`editar um pago ${n} consultas depois do fechamento: não muda nada no dia fechado`, async () => {
      await abrir();
      const l = (await entrada({ pago: true, descricao: "Antes" })).dados;
      const [fechou, editou] = await Promise.all([fechar(150000), depoisDe(n, () => editar(l.id, { descricao: "Depois" }))]);
      await conferirFechamento(fechou);
      if (editou.status === 200) {
        expect((await situacaoDe(l.id)).descricao).toBe("Depois");
        expect(antes(await linhaDoTempo(), "lancamento:editado", "dia:fechado")).toBe(true);
      } else {
        expect(editou.status).toBe(409);
        expect(editou.dados.codigo).toBe("dia_fechado");
        expect((await situacaoDe(l.id)).descricao).toBe("Antes");
        expect(await acoesDo(l.id)).toEqual(["criado"]);
      }
    });

    it(`editar o valor ${n} consultas depois da baixa: o valor de um pago não muda`, async () => {
      await abrir();
      const l = (await entrada({ valor: 1000 })).dados;
      const [baixa, editou] = await Promise.all([acao(l.id, "baixa"), depoisDe(n, () => editar(l.id, { valor: 2000 }))]);
      expect(baixa.status).toBe(200);
      if (editou.status === 200) {
        expect(await acoesDo(l.id)).toEqual(["criado", "editado", "baixa"]);
        expect((await situacaoDe(l.id)).valor).toBe(2000);
      } else {
        expect(editou.status).toBe(409);
        expect(editou.dados.codigo).toBe("ja_pago");
        expect(await acoesDo(l.id)).toEqual(["criado", "baixa"]);
        expect((await situacaoDe(l.id)).valor).toBe(1000);
      }
    });
  }
});
