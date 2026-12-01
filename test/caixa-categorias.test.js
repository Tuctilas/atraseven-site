/**
 * caixa-categorias.test.js | Categorias de entrada e saída do caixa (só o
 * admin): as iniciais, criar, renomear, desativar e nome repetido.
 */
import { describe, it, expect, beforeEach } from "vitest";
import { chamar, entrarEscritorio } from "./ajuda.js";

let admin;
beforeEach(async () => {
  admin = (await entrarEscritorio()).cookie;
});

const listar = async () => (await chamar("GET", "/api/caixa/categorias", { cookie: admin })).dados;
const criar = (corpo) => chamar("POST", "/api/caixa/categorias", { corpo, cookie: admin });
const mudar = (id, corpo) => chamar("PATCH", `/api/caixa/categorias/${id}`, { corpo, cookie: admin });

describe("caixa: categorias", () => {
  it("lista as iniciais por tipo e nome, todas ativas", async () => {
    const lista = await listar();
    expect(lista.filter((c) => c.tipo === "entrada").map((c) => c.nome)).toEqual(["Ajuste de caixa", "Outras entradas", "Serviço/Manutenção", "Venda de peças"]);
    expect(lista.filter((c) => c.tipo === "saida")).toHaveLength(7);
    expect(lista.every((c) => c.ativo === true)).toBe(true);
  });

  it("cria, renomeia e desativa; o tipo não muda", async () => {
    const r = await criar({ nome: " Frete ", tipo: "saida" });
    expect(r.status).toBe(201);
    expect(r.dados).toMatchObject({ nome: "Frete", tipo: "saida", ativo: true });
    const renomeada = await mudar(r.dados.id, { nome: "Frete e entrega", tipo: "entrada" });
    expect(renomeada.status).toBe(200);
    expect(renomeada.dados).toMatchObject({ nome: "Frete e entrega", tipo: "saida" });
    const desativada = await mudar(r.dados.id, { ativo: false });
    expect(desativada.dados.ativo).toBe(false);
  });

  it("nome repetido no mesmo tipo é 409 (sem diferenciar maiúsculas); em outro tipo pode", async () => {
    const repetida = await criar({ nome: "aluguel", tipo: "saida" });
    expect(repetida.status).toBe(409);
    expect(repetida.dados.codigo).toBe("categoria_repetida");
    expect((await criar({ nome: "Aluguel", tipo: "entrada" })).status).toBe(201);
    const outra = await criar({ nome: "Frete", tipo: "saida" });
    const renomear = await mudar(outra.dados.id, { nome: "IMPOSTOS" });
    expect(renomear.status).toBe(409);
    expect(renomear.dados.codigo).toBe("categoria_repetida");
  });

  it("mesmo nome criado ou renomeado ao mesmo tempo: um passa, o outro é 409 categoria_repetida", async () => {
    const juntas = await Promise.all([criar({ nome: "Frete", tipo: "saida" }), criar({ nome: "frete", tipo: "saida" })]);
    expect(juntas.map((r) => r.status).sort()).toEqual([201, 409]);
    expect(juntas.find((r) => r.status === 409).dados.codigo).toBe("categoria_repetida");

    const a = (await criar({ nome: "Pedágio", tipo: "saida" })).dados;
    const b = (await criar({ nome: "Combustível", tipo: "saida" })).dados;
    const renomeadas = await Promise.all([mudar(a.id, { nome: "Viagem" }), mudar(b.id, { nome: "viagem" })]);
    expect(renomeadas.map((r) => r.status).sort()).toEqual([200, 409]);
    expect(renomeadas.find((r) => r.status === 409).dados.codigo).toBe("categoria_repetida");
  });

  it("validação: tipo, nome e nada para salvar", async () => {
    expect((await criar({ nome: "X", tipo: "outro" })).dados.campos).toEqual({ tipo: "deve ser um de: entrada, saida" });
    expect((await criar({ tipo: "saida" })).dados.campos).toEqual({ nome: "obrigatório" });
    const [primeira] = await listar();
    expect((await mudar(primeira.id, {})).status).toBe(400);
    expect((await mudar(9999, { nome: "X" })).status).toBe(404);
  });
});
