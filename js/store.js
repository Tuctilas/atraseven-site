/**
 * store.js | Leitura do conteúdo antigo do site (content.json) para a API do
 * Render. SÓ LÊ: o Render não grava nem apaga nada no R2 desde que a edição
 * do site passou para o sistema (tela Site). O bucket é o mesmo que o site
 * novo usa (atrasevenfotos).
 *
 * Com R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET e
 * R2_PUBLIC_BASE definidas, lê o content.json do bucket. Sem elas (o
 * recomendado agora: essas variáveis podem ser apagadas do Render), lê
 * data/content.json ou devolve o conteúdo padrão.
 */
import fs from "fs/promises";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const DATA_FILE = path.join(ROOT, "data", "content.json");
const UPLOAD_DIR = path.join(ROOT, "uploads");

export const DEFAULT_CONTENT = {
  contact: {
    whatsappLabel: "+55 (31) 3033-0708",
    whatsappNumber: "553130330708",
    email: "vendas@atraseven.com.br",
    linkedin: "linkedin.com/company/atra-seven",
  },
  presentation: [],
  services: {},
};

/* ── seleção do backend ── */
const R2_ACCOUNT_ID = process.env.R2_ACCOUNT_ID || "";
const R2_ACCESS_KEY_ID = process.env.R2_ACCESS_KEY_ID || "";
const R2_SECRET_ACCESS_KEY = process.env.R2_SECRET_ACCESS_KEY || "";
const R2_BUCKET = process.env.R2_BUCKET || "";
// URL pública do bucket (r2.dev ou domínio próprio), sem barra no final
const R2_PUBLIC_BASE = (process.env.R2_PUBLIC_BASE || "").replace(/\/$/, "");

export const useR2 = !!(
  R2_ACCOUNT_ID && R2_ACCESS_KEY_ID && R2_SECRET_ACCESS_KEY && R2_BUCKET && R2_PUBLIC_BASE
);

const CONTENT_KEY = "content.json";
export { UPLOAD_DIR };

let s3 = null;
let GetObjectCommand;
if (useR2) {
  const aws = await import("@aws-sdk/client-s3");
  ({ GetObjectCommand } = aws);
  s3 = new aws.S3Client({
    region: "auto",
    endpoint: `https://${R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
    credentials: { accessKeyId: R2_ACCESS_KEY_ID, secretAccessKey: R2_SECRET_ACCESS_KEY },
  });
}

/* ── conteúdo (telefone, e-mail, fotos) ── */
export async function getContent() {
  if (useR2) {
    try {
      const r = await s3.send(new GetObjectCommand({ Bucket: R2_BUCKET, Key: CONTENT_KEY }));
      const text = await r.Body.transformToString();
      return normalize(JSON.parse(text));
    } catch (e) {
      // objeto ainda não existe (primeiro acesso) → devolve o padrão
      if (e.name === "NoSuchKey" || e.$metadata?.httpStatusCode === 404) return { ...DEFAULT_CONTENT };
      throw e;
    }
  }
  try {
    const raw = await fs.readFile(DATA_FILE, "utf8");
    return normalize(JSON.parse(raw));
  } catch {
    return { ...DEFAULT_CONTENT };
  }
}

/* ── normalização/saneamento estrutural ── */
function normalize(c) {
  c = c && typeof c === "object" ? c : {};
  const contact = c.contact && typeof c.contact === "object" ? c.contact : {};
  const photos = (arr, max) =>
    (Array.isArray(arr) ? arr : [])
      .filter((p) => p && typeof p.url === "string" && isSafeUrl(p.url))
      .slice(0, max)
      .map((p) => ({
        url: p.url,
        caption: String(p.caption || "").slice(0, 140),
        // enquadramento escolhido na área ADM (object-position)
        position: isSafePosition(p.position) ? p.position : "50% 50%",
      }));
  // serviços: objeto por id de serviço (1..6), até 2 fotos cada
  const svcSrc = (c.services && typeof c.services === "object" && !Array.isArray(c.services)) ? c.services : {};
  const services = {};
  for (let i = 1; i <= 6; i++) services[i] = photos(svcSrc[i], 2);
  return {
    contact: {
      whatsappLabel: str(contact.whatsappLabel, DEFAULT_CONTENT.contact.whatsappLabel, 40),
      whatsappNumber: String(contact.whatsappNumber || DEFAULT_CONTENT.contact.whatsappNumber)
        .replace(/[^0-9]/g, "").slice(0, 15),
      email: str(contact.email, DEFAULT_CONTENT.contact.email, 120),
      linkedin: str(contact.linkedin, DEFAULT_CONTENT.contact.linkedin, 200),
    },
    presentation: photos(c.presentation, 10),
    services,
  };
}
function str(v, fallback, max) {
  const s = String(v == null ? "" : v).trim();
  return (s || fallback).slice(0, max);
}
function isSafeUrl(u) {
  return /^https?:\/\//i.test(u) || u.startsWith("/uploads/");
}
// só "X% Y%" — evita injeção de CSS arbitrário via object-position
function isSafePosition(p) {
  return typeof p === "string" && /^\d{1,3}% \d{1,3}%$/.test(p);
}
