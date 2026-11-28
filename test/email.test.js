/**
 * email.test.js | Envio de e-mail pelo Resend (servidor/email.js). O fetch
 * é interceptado: nenhum e-mail sai de verdade.
 */
import { describe, it, expect, vi, afterEach } from "vitest";
import { enviarEmail } from "../servidor/email.js";

const PARA = "ana@atraseven.com.br";
const MENSAGEM = { para: PARA, assunto: "Criar uma senha nova", texto: "Olá, Ana.\n\nAbra o link." };
const COM_CHAVE = { RESEND_API_KEY: "re_teste", RESEND_API_BASE: "https://resend.exemplo" };

/** Tudo o que foi para o console.error, como texto (erros com nome e mensagem). */
const textoDoLog = (espiao) =>
  espiao.mock.calls
    .flat()
    .map((v) => (v instanceof Error ? `${v.name}: ${v.message}` : typeof v === "string" ? v : JSON.stringify(v)))
    .join(" ");

afterEach(() => {
  vi.restoreAllMocks();
});

describe("enviarEmail", () => {
  it("sem chave, responde sem_chave e não chama a rede", async () => {
    const rede = vi.spyOn(globalThis, "fetch");
    expect(await enviarEmail({}, MENSAGEM)).toEqual({ ok: false, motivo: "sem_chave" });
    expect(await enviarEmail({ RESEND_API_KEY: "" }, MENSAGEM)).toEqual({ ok: false, motivo: "sem_chave" });
    expect(rede).not.toHaveBeenCalled();
  });

  it("com chave, faz POST em <base>/emails com o cabeçalho e o corpo esperados", async () => {
    const rede = vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response('{"id":"abc"}', { status: 200 }));
    expect(await enviarEmail(COM_CHAVE, MENSAGEM)).toEqual({ ok: true });
    expect(rede).toHaveBeenCalledTimes(1);
    const [url, opcoes] = rede.mock.calls[0];
    expect(String(url)).toBe("https://resend.exemplo/emails");
    expect(opcoes.method).toBe("POST");
    const cabecalhos = new Headers(opcoes.headers);
    expect(cabecalhos.get("Authorization")).toBe("Bearer re_teste");
    expect(cabecalhos.get("Content-Type")).toBe("application/json");
    expect(JSON.parse(opcoes.body)).toEqual({
      from: "Sistema ATRA SEVEN <sistema@envio.atraseven.com.br>",
      to: [PARA],
      subject: "Criar uma senha nova",
      text: "Olá, Ana.\n\nAbra o link.",
    });
  });

  it("sem RESEND_API_BASE, usa o endereço do Resend; EMAIL_REMETENTE troca o remetente", async () => {
    const rede = vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response("{}", { status: 200 }));
    const env = { RESEND_API_KEY: "re_teste", EMAIL_REMETENTE: "Teste <teste@envio.atraseven.com.br>" };
    expect(await enviarEmail(env, MENSAGEM)).toEqual({ ok: true });
    expect(String(rede.mock.calls[0][0])).toBe("https://api.resend.com/emails");
    expect(JSON.parse(rede.mock.calls[0][1].body).from).toBe("Teste <teste@envio.atraseven.com.br>");
  });

  it("resposta de erro do Resend vira falha: não lança, e o log tem o status e o motivo, sem o endereço", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    // O Resend às vezes repete o endereço na mensagem de erro.
    const corpo = { statusCode: 500, name: "application_error", message: `Não deu para enviar para ${PARA}.` };
    vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response(JSON.stringify(corpo), { status: 500 }));
    expect(await enviarEmail(COM_CHAVE, MENSAGEM)).toEqual({ ok: false, motivo: "falha" });
    expect(log).toHaveBeenCalled();
    const registrado = textoDoLog(log);
    expect(registrado).toContain("500");
    expect(registrado).toContain("application_error");
    expect(registrado).not.toContain(PARA);
  });

  it("resposta de erro sem JSON também vira falha", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response("Bad Gateway", { status: 502 }));
    expect(await enviarEmail(COM_CHAVE, MENSAGEM)).toEqual({ ok: false, motivo: "falha" });
  });

  it("fetch que lança vira falha: não lança, e o log não tem o endereço", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    vi.spyOn(globalThis, "fetch").mockRejectedValue(new TypeError(`Network connection lost (${PARA})`));
    expect(await enviarEmail(COM_CHAVE, MENSAGEM)).toEqual({ ok: false, motivo: "falha" });
    expect(log).toHaveBeenCalled();
    expect(textoDoLog(log)).not.toContain(PARA);
  });
});
