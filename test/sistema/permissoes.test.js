import { describe, it, expect, beforeEach } from "vitest";
import { definirPermissoes, pode } from "../../sistema/js/permissoes.js";

beforeEach(() => definirPermissoes(null));

describe("permissões do tablet no app", () => {
  it("sem definição, tudo vale (sessão antiga)", () => {
    expect(pode("ver_historico")).toBe(true);
  });

  it("chave ausente vale; chave falsa não vale", () => {
    definirPermissoes({ ver_historico: false });
    expect(pode("ver_historico")).toBe(false);
    expect(pode("cadastrar_clientes")).toBe(true);
  });
});
