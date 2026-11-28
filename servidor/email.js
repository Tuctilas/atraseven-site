/**
 * email.js | Envio de e-mail pelo Resend, pela mesma conta e pelo mesmo
 * domínio de envio do formulário do site. Nunca lança: quem chama decide o
 * que fazer com { ok: false } (o "Esqueci minha senha" responde igual, e o
 * admin sempre recebe o link para copiar).
 *
 *   env.RESEND_API_KEY   chave (secret do Pages). Sem ela, nada sai.
 *   env.RESEND_API_BASE  só nos testes; em produção vale o endereço do Resend.
 *   env.EMAIL_REMETENTE  opcional; o padrão é o remetente do sistema.
 */

const REMETENTE = "Sistema ATRA SEVEN <sistema@envio.atraseven.com.br>";
const TEMPO_LIMITE_MS = 10000;

/** O log nunca leva endereço: o Resend às vezes repete o destinatário na mensagem de erro. */
const semEndereco = (texto) => String(texto ?? "").replace(/\S+@\S+/g, "[e-mail]").slice(0, 200);

/**
 * @param {{ RESEND_API_KEY?: string, RESEND_API_BASE?: string, EMAIL_REMETENTE?: string }} env
 * @param {{ para: string, assunto: string, texto: string }} mensagem  texto simples, sem HTML
 * @returns {Promise<{ ok: true } | { ok: false, motivo: "sem_chave" | "falha" }>}
 */
export async function enviarEmail(env, { para, assunto, texto }) {
  if (!env.RESEND_API_KEY) return { ok: false, motivo: "sem_chave" };
  const base = env.RESEND_API_BASE || "https://api.resend.com";
  try {
    const resposta = await fetch(`${base}/emails`, {
      method: "POST",
      headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from: env.EMAIL_REMETENTE || REMETENTE, to: [para], subject: assunto, text: texto }),
      signal: AbortSignal.timeout(TEMPO_LIMITE_MS),
    });
    if (resposta.ok) return { ok: true };
    const erro = await resposta.json().catch(() => null);
    console.error("[email] o Resend recusou o envio:", resposta.status, semEndereco(erro?.name), semEndereco(erro?.message));
    return { ok: false, motivo: "falha" };
  } catch (erro) {
    console.error("[email] sem resposta do Resend:", erro?.name, semEndereco(erro?.message));
    return { ok: false, motivo: "falha" };
  }
}
