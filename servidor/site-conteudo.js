/**
 * site-conteudo.js | O conteúdo do site institucional (contato e fotos;
 * textos na Fase 3): normalização, conversão do content.json que o Render
 * gravava, fotos usadas e o resumo do que mudou entre duas versões. Só
 * regras, sem banco e sem bucket: testável sozinho.
 */

export const CONTATO_PADRAO = Object.freeze({
  whatsappRotulo: "+55 (31) 3033-0708",
  whatsappNumero: "553130330708",
  email: "vendas@atraseven.com.br",
  linkedin: "linkedin.com/company/atra-seven",
});
export const SERVICOS = ["1", "2", "3", "4", "5", "6"];
export const MAX_APRESENTACAO = 10;
export const MAX_POR_SERVICO = 2;
const MAX_LEGENDA = 140;
const EMAIL = /^[^@\s<>"]+@[^@\s<>"]+\.[^@\s<>"]+$/;

/** Nome de arquivo de foto do site: letras, números, ".", "_" e "-", sem "/" nem "..". */
export const nomeDeFotoValido = (nome) =>
  typeof nome === "string" && /^[A-Za-z0-9][A-Za-z0-9._-]{0,199}$/.test(nome) && !nome.includes("..");

/** "/fotos/<arquivo>" → "<arquivo>"; qualquer outro endereço → null. */
export function arquivoDaUrl(url) {
  if (typeof url !== "string" || !url.startsWith("/fotos/")) return null;
  const nome = url.slice("/fotos/".length);
  return nomeDeFotoValido(nome) ? nome : null;
}

/** Texto numa linha só (sem caracteres de controle), aparado e cortado. */
const linha = (valor, max) => String(valor ?? "").replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, max);

/** "N% N%" com N de 0 a 100: o object-position da foto (nada de CSS arbitrário). */
const posicaoValida = (p) =>
  typeof p === "string" && /^\d{1,3}% \d{1,3}%$/.test(p) && p.split(" ").every((v) => parseInt(v, 10) <= 100);

function fotos(lista, max) {
  return (Array.isArray(lista) ? lista : [])
    .filter((f) => f && typeof f === "object" && arquivoDaUrl(f.url))
    .slice(0, max)
    .map((f) => ({ url: f.url, legenda: linha(f.legenda, MAX_LEGENDA), posicao: posicaoValida(f.posicao) ? f.posicao : "50% 50%" }));
}

function contato(entrada) {
  const c = entrada && typeof entrada === "object" ? entrada : {};
  const email = linha(c.email, 120);
  return {
    whatsappRotulo: linha(c.whatsappRotulo, 40) || CONTATO_PADRAO.whatsappRotulo,
    whatsappNumero: String(c.whatsappNumero ?? "").replace(/\D/g, "").slice(0, 15) || CONTATO_PADRAO.whatsappNumero,
    email: EMAIL.test(email) ? email : CONTATO_PADRAO.email,
    linkedin: linha(c.linkedin, 250).replace(/^https?:\/\//i, "").slice(0, 200) || CONTATO_PADRAO.linkedin,
  };
}

/** O conteúdo como o servidor guarda: só campos conhecidos, com limites. */
export function normalizarConteudo(entrada) {
  const c = entrada && typeof entrada === "object" ? entrada : {};
  const servicos = c.servicos && typeof c.servicos === "object" && !Array.isArray(c.servicos) ? c.servicos : {};
  return {
    contato: contato(c.contato),
    apresentacao: fotos(c.apresentacao, MAX_APRESENTACAO),
    servicos: Object.fromEntries(SERVICOS.map((id) => [id, fotos(servicos[id], MAX_POR_SERVICO)])),
    textos: {}, // Fase 3
  };
}

/** Erro de digitação que a normalização esconderia: e-mail em formato errado. */
export function errosDoContato(entrada) {
  const email = linha(entrada?.email, 120);
  return email && !EMAIL.test(email) ? { email: "e-mail inválido" } : null;
}

/**
 * content.json do Render → modelo novo. As fotos antigas ficam onde estão
 * (photos/ no mesmo bucket): só o endereço muda, do r2.dev para /fotos/.
 * prefixoAntigo: a variável SITE_R2DEV_ANTIGO ("https://pub-….r2.dev").
 */
export function deConteudoAntigo(antigo, prefixoAntigo) {
  const a = antigo && typeof antigo === "object" ? antigo : {};
  const base = prefixoAntigo ? `${String(prefixoAntigo).replace(/\/+$/, "")}/photos/` : null;
  const foto = (f) => ({
    url: base && typeof f?.url === "string" && f.url.startsWith(base) ? `/fotos/${f.url.slice(base.length)}` : null,
    legenda: f?.caption,
    posicao: f?.position,
  });
  const lista = (v) => (Array.isArray(v) ? v.map(foto) : []);
  const servicos = a.services && typeof a.services === "object" ? a.services : {};
  return normalizarConteudo({
    contato: {
      whatsappRotulo: a.contact?.whatsappLabel,
      whatsappNumero: a.contact?.whatsappNumber,
      email: a.contact?.email,
      linkedin: a.contact?.linkedin,
    },
    apresentacao: lista(a.presentation),
    servicos: Object.fromEntries(SERVICOS.map((id) => [id, lista(servicos[id])])),
  });
}

/** Nomes de arquivo de todas as fotos de um conteúdo (apresentação e serviços). */
export function arquivosDoConteudo(c) {
  const todas = [...(c?.apresentacao ?? []), ...SERVICOS.flatMap((id) => c?.servicos?.[id] ?? [])];
  return new Set(todas.map((f) => arquivoDaUrl(f?.url)).filter(Boolean));
}

/** O que o site público recebe (os textos, na Fase 3, são aplicados no servidor). */
export const paraSite = (c) => ({ contato: c.contato, apresentacao: c.apresentacao, servicos: c.servicos });

const igual = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/** O que mudou de uma versão para a seguinte: ["Contato", "Apresentação", "Serviço 3"]. */
export function resumirMudancas(anterior, atual) {
  if (!anterior) return [];
  const mudou = [];
  if (!igual(anterior.contato, atual.contato)) mudou.push("Contato");
  if (!igual(anterior.apresentacao, atual.apresentacao)) mudou.push("Apresentação");
  for (const id of SERVICOS) if (!igual(anterior.servicos?.[id], atual.servicos?.[id])) mudou.push(`Serviço ${id}`);
  return mudou;
}
