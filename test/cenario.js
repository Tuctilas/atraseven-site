/**
 * cenario.js | Monta um cenário completo para os testes de relatório:
 * escritório logado, tablet ativo, técnico, cliente, tipo com 3 itens
 * (estado, medida, texto) e um equipamento.
 */
import { env } from "cloudflare:test";
import { chamar, entrarEscritorio, ativarTablet, criarTecnico } from "./ajuda.js";

export async function cenario() {
  const escritorio = await entrarEscritorio();
  const tablet = await ativarTablet(escritorio.cookie);
  const tecnico = await criarTecnico("João Técnico");
  const agora = new Date().toISOString();
  const db = env.DB;

  const cliente = await db.prepare("INSERT INTO clientes (nome, cidade, criado_em, atualizado_em) VALUES ('Mineradora Alfa', 'Itabira', ?, ?) RETURNING id")
    .bind(agora, agora).first();
  const tipo = await db.prepare("INSERT INTO tipos_redutor (nome, ativo, criado_em) VALUES ('Coroa e sem-fim', 1, ?) RETURNING id")
    .bind(agora).first();

  const itens = [];
  const modelos = [
    [1, "Engrenagens", "Coroa", "estado", null],
    [2, "Engrenagens", "Folga coroa/sem-fim", "medida", "mm"],
    [3, "Geral", "Parecer técnico", "texto", null],
  ];
  for (const [ordem, secao, rotulo, formato, unidade] of modelos) {
    const item = await db.prepare(
      "INSERT INTO itens_checklist (tipo_id, secao, ordem, rotulo, formato, unidade, ativo, criado_em) VALUES (?, ?, ?, ?, ?, ?, 1, ?) RETURNING id"
    ).bind(tipo.id, secao, ordem, rotulo, formato, unidade, agora).first();
    itens.push(item.id);
  }
  // Item inativo: NÃO deve ser copiado para relatórios novos.
  await db.prepare("INSERT INTO itens_checklist (tipo_id, secao, ordem, rotulo, formato, ativo, criado_em) VALUES (?, 'Geral', 4, 'Item antigo', 'texto', 0, ?)")
    .bind(tipo.id, agora).run();

  const equipamento = await db.prepare(
    "INSERT INTO equipamentos (cliente_id, tipo_id, fabricante, modelo, numero_serie, tag, criado_em, atualizado_em) VALUES (?, ?, 'SEW', 'S67', 'SN-123', 'TR-01', ?, ?) RETURNING id"
  ).bind(cliente.id, tipo.id, agora, agora).first();

  return { escritorio, tablet, tecnico, clienteId: cliente.id, tipoId: tipo.id, itens, equipamentoId: equipamento.id };
}

export async function novoRelatorio(c, numero_os = "OS-1001") {
  const { dados } = await chamar("POST", "/api/relatorios", {
    corpo: { equipamento_id: c.equipamentoId, numero_os, defeito_relatado: "Ruído alto" },
    cookie: c.tablet,
    tecnico: c.tecnico,
  });
  return dados;
}
