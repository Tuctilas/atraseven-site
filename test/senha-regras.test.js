/**
 * Regras de senha do escritório (sem banco): tamanho e senhas fáceis de
 * adivinhar.
 */
import { describe, it, expect } from "vitest";
import { senhaFraca, problemaDaSenha, SENHA_FACIL } from "../servidor/senha-regras.js";

describe("senhaFraca", () => {
  it("recusa senha só de espaços (comuns ou não separáveis)", () => {
    expect(senhaFraca(" ".repeat(10), "x@y.com")).toBe(true);
    expect(senhaFraca(" ".repeat(12), "x@y.com")).toBe(true);
  });

  it("recusa o nome da empresa, com maiúsculas e espaços", () => {
    expect(senhaFraca("Atra Seven 2026!", "pessoa@exemplo.com")).toBe(true);
    expect(senhaFraca("minha-ATRASEVEN-forte", "pessoa@exemplo.com")).toBe(true);
  });

  it("recusa a parte do e-mail antes do @, quando ela tem 4 letras ou mais", () => {
    expect(senhaFraca("Joao.Silva-2026!", "joao.silva@atraseven.com.br")).toBe(true);
    expect(senhaFraca("rocha-forte-77-ana", "ana@atraseven.com.br")).toBe(false);
    expect(senhaFraca("bem-vindo-bruno-77", "bruno@atraseven.com.br")).toBe(true);
  });

  it("recusa sequências óbvias", () => {
    for (const s of ["x-123456-y", "minhasenhaforte", "Password-forte", "qwerty-forte-1", "abcdef-forte-1"]) {
      expect(senhaFraca(s, "pessoa@exemplo.com"), s).toBe(true);
    }
  });

  it("recusa um caractere só, repetido", () => {
    expect(senhaFraca("aaaaaaaaaaaa", "pessoa@exemplo.com")).toBe(true);
    expect(senhaFraca("0000 0000 00", "pessoa@exemplo.com")).toBe(true);
  });

  it("aceita senhas boas", () => {
    for (const s of ["Rolamento-Azul-77", "cavalo bateria grampo", "galpao de redutores 9"]) {
      expect(senhaFraca(s, "bruno@atraseven.com.br"), s).toBe(false);
    }
  });
});

describe("problemaDaSenha (a regra inteira: tamanho e senha fácil)", () => {
  it("de 10 a 200 caracteres", () => {
    expect(problemaDaSenha("curta", "x@y.com")).toBe("mínimo de 10 caracteres");
    expect(problemaDaSenha("r".repeat(9) + "z", "x@y.com")).toBeNull();
    expect(problemaDaSenha("Rolamento-".repeat(20), "x@y.com")).toBeNull();
    expect(problemaDaSenha("Rolamento-".repeat(20) + "x", "x@y.com")).toBe("máximo de 200 caracteres");
    expect(problemaDaSenha("r".repeat(201), "x@y.com")).toBe("máximo de 200 caracteres");
    expect(problemaDaSenha(undefined, "x@y.com")).toBe("mínimo de 10 caracteres");
    expect(problemaDaSenha(1234567890, "x@y.com")).toBe("mínimo de 10 caracteres");
  });

  it("senha fácil de adivinhar", () => {
    expect(SENHA_FACIL).toBe("fácil de adivinhar: evite o nome da empresa, o seu e-mail, palavras como senha e sequências como 123456");
    expect(problemaDaSenha("atraseven-2026", "x@y.com")).toBe(SENHA_FACIL);
    expect(problemaDaSenha("Rolamento-Azul-77", "x@y.com")).toBeNull();
  });
});
