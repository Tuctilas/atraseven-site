import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import rateLimit from "express-rate-limit";
import nodemailer from "nodemailer";
import * as store from "./store.js";

dotenv.config();

const app = express();

// Não anunciar "X-Powered-By: Express" — dá de graça a um atacante a pilha
// e a versão para casar com CVEs conhecidas.
app.disable("x-powered-by");

// Atrás do proxy do Render: sem isto, req.ip é o IP interno do proxy — o
// MESMO para todos os visitantes — e os rate limits viram um balde único
// global (5 contatos/hora para o site inteiro; qualquer um tranca o login
// do ADM). O valor 1 confia em exatamente um salto de proxy, o do Render.
app.set("trust proxy", 1);

const ALLOWED_ORIGINS = [
  process.env.ALLOWED_ORIGIN || "https://atraseven.com.br",
  "https://www.atraseven.com.br",
  "http://localhost:8000",
  "http://localhost:3000",
  "http://127.0.0.1:5500",
  "http://localhost:5500",
];

const LOCALHOST_RE = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/;
// Qualquer subdomínio do projeto no Cloudflare Pages (atraseven-site.pages.dev e previews).
// (O antigo deploy em workers.dev saiu daqui: não responde mais e não deve
// continuar liberado para chamar a API.)
const PAGES_RE = /^https:\/\/([a-z0-9-]+\.)?atraseven-site\.pages\.dev$/;
app.use(cors({
  origin: (origin, callback) => {
    if (!origin || ALLOWED_ORIGINS.includes(origin) || LOCALHOST_RE.test(origin) || PAGES_RE.test(origin)) return callback(null, true);
    callback(new Error("Origem não permitida pelo CORS"));
  },
  methods: ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
  allowedHeaders: ["Content-Type", "Authorization"],
}));

app.use(express.json({ limit: "100kb" }));

// Em modo local (sem R2), serve as fotos enviadas a partir da pasta uploads/
if (!store.useR2) {
  app.use("/uploads", express.static(store.UPLOAD_DIR));
}

const contactLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: 5,
  message: { error: "Muitas solicitações de contato. Tente novamente em 1 hora." },
  standardHeaders: true,
  legacyHeaders: false,
});

const CONTACT_LIMITS = {
  nome: 100, empresa: 100, telefone: 20,
  email: 100, setor: 50, mensagem: 2000,
};

// Remove < > e caracteres de controle (CR incluso). Aspas e apóstrofos
// ficam ("Sant'Ana", eixo de 2"): o e-mail vai em texto puro, e tirá-los só
// estragava a mensagem. Só a mensagem é multilinha; nos campos de uma linha
// (o nome vai para o assunto) a quebra de linha também sai, para não haver
// injeção de cabeçalho.
function sanitize(value, { multilinha = false } = {}) {
  const proibidos = multilinha ? /[<>\u0000-\u0009\u000B-\u001F\u007F]/g : /[<>\u0000-\u001F\u007F]/g;
  return String(value).replace(proibidos, "").trim();
}

function validateFields(body, limits) {
  for (const [key, max] of Object.entries(limits)) {
    const val = body[key];
    if (val && String(val).length > max) {
      return `Campo '${key}' excede o limite de ${max} caracteres.`;
    }
  }
  return null;
}

const DESTINO_CONTATO = process.env.CONTACT_EMAIL || "vendas@atraseven.com.br";

// ── Cloudflare Turnstile (anti-bot no formulário) ──
// A validação roda AQUI, na API que já controlamos, e não num Worker à
// parte. A secret fica só no ambiente (TURNSTILE_SECRET no Render); o
// sitekey é público e vai no front. Sem a secret, a checagem é pulada
// (fail-open) para não travar o form em desenvolvimento nem durante a
// virada — mas grita no startup em produção, para a proteção nunca ficar
// desligada em silêncio, como aconteceu antes com o SMTP.
const TURNSTILE_SECRET = process.env.TURNSTILE_SECRET || "";
if (!TURNSTILE_SECRET && process.env.NODE_ENV === "production") {
  console.error("[turnstile] TURNSTILE_SECRET não definido — o formulário " +
    "de contato está SEM proteção anti-bot. Defina no Render.");
}

async function turnstileOk(token, ip) {
  if (!TURNSTILE_SECRET) return true;   // não configurado → não bloqueia
  if (!token) return false;
  try {
    const r = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ secret: TURNSTILE_SECRET, response: token, remoteip: ip }),
      signal: AbortSignal.timeout(8000),
    });
    const data = await r.json().catch(() => ({}));
    return data.success === true;
  } catch {
    return false;   // erro de rede na validação → rejeita (fail-closed)
  }
}

/**
 * Envia a solicitação do formulário por HTTP (Resend) ou, na falta dele,
 * por SMTP.
 *
 * A ordem não é preferência estética: a saída SMTP é BLOQUEADA na rede do
 * Render — a conexão com mail.atraseven.com.br fica pendurada até o proxy
 * devolver 502. Por isso produção usa Resend, e o SMTP fica só como
 * caminho de desenvolvimento local.
 *
 * Lança em caso de falha: quem chama devolve 500 e o visitante vê o erro,
 * em vez de receber "enviado com sucesso" com a mensagem no lixo.
 */
async function enviarSolicitacao(s) {
  const assunto = `Nova solicitação de orçamento — ${s.nome}`;
  const corpo =
    `Nome: ${s.nome}\nEmpresa: ${s.empresa}\nTelefone: ${s.telefone}\n` +
    `E-mail: ${s.email}\nSetor: ${s.setor}\n\nMensagem:\n${s.mensagem}`;

  if (process.env.RESEND_API_KEY) {
    // O remetente precisa ser do domínio verificado no Resend (um
    // subdomínio de envio), não o e-mail do visitante — senão SPF/DKIM
    // falham e a mensagem cai no spam. O visitante entra no reply_to,
    // então responder no cliente de e-mail já vai para ele.
    const remetente = process.env.RESEND_FROM || "Site ATRA SEVEN <site@envio.atraseven.com.br>";
    const respostaPara = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s.email) ? s.email : undefined;

    // RESEND_API_BASE existe para os testes apontarem a um servidor local
    // e conferirem o payload sem enviar e-mail de verdade. Em produção
    // fica indefinido e vale o endereço oficial.
    const base = process.env.RESEND_API_BASE || "https://api.resend.com";
    const r = await fetch(base + "/emails", {
      method: "POST",
      headers: {
        Authorization: "Bearer " + process.env.RESEND_API_KEY,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: remetente,
        to: [DESTINO_CONTATO],
        subject: assunto,
        text: corpo,
        ...(respostaPara ? { reply_to: respostaPara } : {}),
      }),
      signal: AbortSignal.timeout(15000),
    });

    if (!r.ok) {
      const detalhe = await r.text().catch(() => "");
      throw new Error(`Resend respondeu ${r.status}: ${detalhe.slice(0, 300)}`);
    }
    return;
  }

  if (process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS) {
    const porta = parseInt(process.env.SMTP_PORT || "587");
    const transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: porta,
      secure: porta === 465,
      // Aborta se o servidor não oferecer STARTTLS, em vez de seguir em
      // claro — senão a senha SMTP viaja legível na rede.
      requireTLS: true,
      // Sem estes limites o sendMail fica pendurado indefinidamente quando
      // a saída SMTP está bloqueada, e o visitante espera na tela até o
      // navegador desistir. Melhor falhar rápido e alto.
      connectionTimeout: 10000,
      greetingTimeout: 10000,
      socketTimeout: 20000,
      auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
    });

    await transporter.sendMail({
      from: `"Site ATRA SEVEN" <${process.env.SMTP_USER}>`,
      to: DESTINO_CONTATO,
      subject: assunto,
      text: corpo,
      ...(s.email !== "Não informado" ? { replyTo: s.email } : {}),
    });
    return;
  }

  throw new Error("Nenhum meio de envio configurado (defina RESEND_API_KEY).");
}

app.post("/api/contact", contactLimiter, async (req, res) => {
  try {
    const { nome, empresa, telefone, email, setor, mensagem, website, consent } = req.body;

    // Honeypot: campo invisível que só bots preenchem. Respondemos 200 sem enviar nada.
    if (website) {
      return res.json({ ok: true });
    }

    // Turnstile: barra robôs antes de qualquer trabalho. Ao contrário do
    // rate limit (por instância), atua na borda da Cloudflare e independe
    // de quantas instâncias o Render roda.
    if (!(await turnstileOk(req.body["cf-turnstile-response"], req.ip))) {
      return res.status(403).json({ error: "Verificação anti-robô falhou. Recarregue a página e tente novamente." });
    }

    if (!nome || !mensagem) {
      return res.status(400).json({ error: "Nome e mensagem são obrigatórios." });
    }

    if (!consent) {
      return res.status(400).json({ error: "É necessário consentir com o tratamento dos dados." });
    }

    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email))) {
      return res.status(400).json({ error: "E-mail inválido." });
    }

    const validationError = validateFields(req.body, CONTACT_LIMITS);
    if (validationError) return res.status(400).json({ error: validationError });

    const s = {
      nome:      sanitize(nome),
      empresa:   empresa   ? sanitize(empresa)   : "Não informado",
      telefone:  telefone  ? sanitize(telefone)  : "Não informado",
      email:     email     ? sanitize(email)     : "Não informado",
      setor:     setor     ? sanitize(setor)     : "Não informado",
      mensagem:  sanitize(mensagem, { multilinha: true }),
    };

    await enviarSolicitacao(s);

    res.json({ ok: true });
  } catch (error) {
    // NÃO registra os dados do visitante (nome, e-mail, telefone). A
    // solicitação de orçamento existe só para virar e-mail e não deve
    // ficar guardada em lugar nenhum — nem nos logs do Render. Registra
    // apenas QUE falhou e por quê, para diagnosticar o SMTP/Resend. O
    // visitante já recebe erro na tela e tem o botão do WhatsApp como
    // alternativa, então nenhum contato fica preso aqui.
    console.error("[contato] falha no envio (sem dados pessoais):", error.message);
    res.status(500).json({ error: "Erro ao enviar solicitação." });
  }
});

/* ════════════════════════════════════════════════════════════
   ADM ANTIGO — desligado
   A edição do site agora é feita no sistema (tela Site). Estas rotas
   não fazem mais nada: nem login, nem senha, nem acesso ao bucket,
   que hoje é usado pelo site novo.
   ════════════════════════════════════════════════════════════ */

app.use("/api/admin", (req, res) => {
  res.status(410).json({ error: "A edição do site agora é feita no sistema: www.atraseven.com.br/sistema/#/site" });
});

// conteúdo público (leitura)
app.get("/api/content", async (req, res) => {
  try {
    res.json(await store.getContent());
  } catch (e) {
    console.error("Erro ao carregar conteúdo:", e.message);
    res.status(500).json({ error: "Erro ao carregar conteúdo." });
  }
});

// 404 em JSON — sem isto o Express responde com a página HTML "Cannot GET",
// que anuncia o framework e destoa de uma API JSON.
app.use((req, res) => {
  res.status(404).json({ error: "Recurso não encontrado." });
});

// Handler de erro final. Uniformiza qualquer exceção (inclusive a rejeição
// do CORS, que antes virava um 500 com HTML de stack) numa resposta JSON
// enxuta, sem vazar mensagem interna nem stack trace ao cliente.
// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  const corsBloqueado = err && /CORS/i.test(err.message || "");
  if (!corsBloqueado) console.error("Erro não tratado:", err.message);
  res.status(corsBloqueado ? 403 : 500)
    .json({ error: corsBloqueado ? "Origem não permitida." : "Erro interno." });
});

app.listen(process.env.PORT || 3000, () => {
  console.log("ATRA SEVEN API online" + (store.useR2 ? " (R2)" : " (armazenamento local)"));
});
