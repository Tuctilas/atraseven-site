import { it, expect } from "vitest";
import { gerarToken, sha256Hex, hashSenha, conferirSenha, gerarCodigo6, derivar } from "../servidor/cripto.js";

it("sha256Hex bate com o vetor conhecido", async () => {
  expect(await sha256Hex("abc")).toBe("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
});

// Trava os parâmetros do PBKDF2 (SHA-256, 100 000 iterações, 32 bytes):
// mudar qualquer um deixa todas as senhas gravadas inválidas. Vetor
// conferido com o hashlib.pbkdf2_hmac do Python.
it("derivar bate com o vetor conhecido do PBKDF2", async () => {
  expect(await derivar("senha-forte-123", "000102030405060708090a0b0c0d0e0f")).toBe(
    "21f0b555521327b6f0cc719859b6864cefd94b67f928112516a77f96daa3f41b"
  );
});

it("gerarToken produz 64 hex diferentes a cada chamada", () => {
  const a = gerarToken();
  expect(a).toMatch(/^[0-9a-f]{64}$/);
  expect(gerarToken()).not.toBe(a);
});

it("hashSenha + conferirSenha", async () => {
  const { hash, salt } = await hashSenha("senha-forte-123");
  expect(hash).toMatch(/^[0-9a-f]{64}$/);
  expect(salt).toMatch(/^[0-9a-f]{32}$/);
  expect(await conferirSenha("senha-forte-123", hash, salt)).toBe(true);
  expect(await conferirSenha("senha-errada", hash, salt)).toBe(false);
  const outro = await hashSenha("senha-forte-123");
  expect(outro.salt).not.toBe(salt);
});

it("gerarCodigo6 gera 6 dígitos", () => {
  for (let i = 0; i < 50; i++) expect(gerarCodigo6()).toMatch(/^\d{6}$/);
});
