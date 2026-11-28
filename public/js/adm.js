/**
 * adm.js | Área administrativa da ATRA SEVEN.
 * Login: e-mail + senha -> token JWT. Edição de contato e fotos.
 */
(function () {
  const API = window.ATRA_API || "https://atra-seven-api.onrender.com";
  const TOKEN_KEY = "atra_adm_token";
  const SERVICE_NAMES = [
    "Manutenção de Redutores", "Reparo de Acoplamentos", "Serviço In Loco",
    "Oficina Especializada", "Diagnóstico Técnico", "Atendimento Emergencial",
  ];

  const $ = (id) => document.getElementById(id);
  const getToken = () => sessionStorage.getItem(TOKEN_KEY);
  const setToken = (t) => sessionStorage.setItem(TOKEN_KEY, t);
  const clearToken = () => sessionStorage.removeItem(TOKEN_KEY);
  const setMsg = (el, text, cls) => { el.textContent = text; el.className = "msg " + (cls || ""); };

  let presentation = [];
  let services = { 1: [], 2: [], 3: [], 4: [], 5: [], 6: [] };
  let uploadCtx = null;   // { type:'pres' } | { type:'svc', id }
  // Fotos que estão no conteúdo publicado e fotos enviadas nesta sessão:
  // ao salvar, as que saíram do site são apagadas do bucket (senão ficam
  // públicas para sempre, para quem tiver o link).
  let fotosPublicadas = new Set();
  const fotosEnviadas = new Set();

  const login = $("login"), dash = $("dash"), savebar = $("savebar");
  const loginMsg = $("login-msg"), saveMsg = $("save-msg");
  const fileInput = $("file-input");

  document.addEventListener("DOMContentLoaded", () => {
    wireLogin();
    wireDash();
    if (getToken()) enterDash();
  });

  /* ════════ LOGIN ════════ */
  function wireLogin() {
    $("btn-login").onclick = doLogin;
    $("i-pass").addEventListener("keydown", (e) => { if (e.key === "Enter") doLogin(); });
  }

  async function doLogin() {
    const email = $("i-email").value.trim();
    const password = $("i-pass").value;
    if (!email || !password) return setMsg(loginMsg, "Preencha e-mail e senha.", "err");
    const btn = $("btn-login"); btn.disabled = true; setMsg(loginMsg, "Entrando...", "");
    try {
      const r = await fetch(API + "/api/admin/login", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.error || "Falha no login.");
      setToken(d.token);
      setMsg(loginMsg, "", "");
      await enterDash();
    } catch (e) {
      setMsg(loginMsg, e.message, "err");
    } finally { btn.disabled = false; }
  }

  function onAuthFail() {
    clearToken();
    dash.classList.add("hidden");
    savebar.classList.add("hidden");
    login.classList.remove("hidden");
    setMsg(loginMsg, "Sessão expirada. Entre novamente.", "err");
  }

  /* ════════ DASHBOARD ════════ */
  function wireDash() {
    $("btn-logout").onclick = () => { clearToken(); location.reload(); };
    $("btn-save").onclick = doSave;
    $("btn-change-pw").onclick = doChangePassword;
    $("add-pres").onclick = () => { uploadCtx = { type: "pres" }; fileInput.click(); };
    fileInput.onchange = async () => {
      const files = [...fileInput.files]; fileInput.value = "";
      for (const f of files) await uploadOne(f);
    };
  }

  async function enterDash() {
    login.classList.add("hidden");
    dash.classList.remove("hidden");
    savebar.classList.remove("hidden");
    await loadContent();
  }

  async function loadContent() {
    try {
      const r = await fetch(API + "/api/content", { cache: "no-store" });
      const c = await r.json();
      $("d-wa-label").value = c.contact?.whatsappLabel || "";
      $("d-wa-num").value = c.contact?.whatsappNumber || "";
      $("d-email").value = c.contact?.email || "";
      $("d-linkedin").value = c.contact?.linkedin || "";
      presentation = (c.presentation || []).map((p) => ({ url: p.url, caption: p.caption || "", position: p.position || "50% 50%" }));
      const s = c.services || {};
      for (let i = 1; i <= 6; i++) {
        services[i] = (Array.isArray(s[i]) ? s[i] : []).map((p) => ({ url: p.url, caption: p.caption || "", position: p.position || "50% 50%" }));
      }
      fotosPublicadas = urlsDoConteudo(c);
      renderPhotos();
    } catch (e) {
      setMsg(saveMsg, "Erro ao carregar o conteúdo atual.", "err");
    }
  }

  function renderPhotos() {
    renderList(presentation, $("pres-list"));
    $("pres-count").textContent = presentation.length + " / 10 fotos";
    $("add-pres").disabled = presentation.length >= 10;
    renderServices();
  }

  function renderServices() {
    const wrap = $("svc-services");
    wrap.innerHTML = "";
    SERVICE_NAMES.forEach((name, idx) => {
      const id = idx + 1;
      const block = document.createElement("div");
      block.className = "svc-block";

      const head = document.createElement("div");
      head.className = "svc-block-head";
      head.innerHTML = name + ' <span class="count">' + services[id].length + " / 2</span>";

      const list = document.createElement("div");
      list.className = "photos";

      const add = document.createElement("button");
      add.className = "btn btn-sm"; add.type = "button"; add.textContent = "+ Adicionar foto";
      add.style.marginTop = "0.8rem";
      add.disabled = services[id].length >= 2;
      add.onclick = () => { uploadCtx = { type: "svc", id }; fileInput.click(); };

      block.append(head, list, add);
      wrap.appendChild(block);
      renderList(services[id], list);
    });
  }

  function renderList(arr, container) {
    container.innerHTML = "";
    arr.forEach((p, i) => {
      const el = document.createElement("div");
      el.className = "photo";

      const wrap = document.createElement("div"); wrap.className = "thumb-wrap";
      const img = document.createElement("img");
      img.className = "thumb"; img.src = p.url; img.alt = "";
      img.style.objectPosition = p.position || "50% 50%";
      wrap.append(img, mkGrid(p, img));

      const pc = document.createElement("div"); pc.className = "pc";
      const cap = document.createElement("input");
      cap.type = "text"; cap.placeholder = "Legenda (opcional)"; cap.value = p.caption || "";
      cap.addEventListener("input", () => { p.caption = cap.value; });

      const prow = document.createElement("div"); prow.className = "prow";
      const left = mkBtn("◀", "Mover para a esquerda");
      const right = mkBtn("▶", "Mover para a direita");
      const del = mkBtn("🗑", "Excluir"); del.classList.add("del");
      left.onclick = () => { if (i > 0) { swap(arr, i, i - 1); renderPhotos(); } };
      right.onclick = () => { if (i < arr.length - 1) { swap(arr, i, i + 1); renderPhotos(); } };
      del.onclick = () => { arr.splice(i, 1); renderPhotos(); };

      prow.append(left, right, del);
      pc.append(cap, prow);
      el.append(wrap, pc);
      container.appendChild(el);
    });
  }

  function mkGrid(p, img) {
    const POS = ["0% 0%", "50% 0%", "100% 0%", "0% 50%", "50% 50%", "100% 50%", "0% 100%", "50% 100%", "100% 100%"];
    const grid = document.createElement("div"); grid.className = "grid";
    POS.forEach((pos) => {
      const cell = document.createElement("button");
      cell.type = "button"; cell.title = "Enquadrar aqui";
      if (pos === (p.position || "50% 50%")) cell.classList.add("active");
      cell.onclick = () => {
        p.position = pos;
        img.style.objectPosition = pos;
        grid.querySelectorAll("button").forEach((b) => b.classList.remove("active"));
        cell.classList.add("active");
      };
      grid.appendChild(cell);
    });
    return grid;
  }
  function mkBtn(label, title) {
    const b = document.createElement("button");
    b.className = "icon-btn"; b.textContent = label; b.title = title; b.type = "button";
    return b;
  }
  function swap(a, i, j) { const t = a[i]; a[i] = a[j]; a[j] = t; }

  /** Todas as URLs de foto de um conteúdo (apresentação + serviços). */
  function urlsDoConteudo(c) {
    const urls = new Set((c.presentation || []).map((p) => p.url));
    for (const lista of Object.values(c.services || {})) for (const p of lista || []) urls.add(p.url);
    return urls;
  }

  /** Apaga do bucket uma foto que não está mais no site. Falhar aqui não atrapalha o salvamento. */
  function apagarFoto(url) {
    return fetch(API + "/api/admin/photo", {
      method: "DELETE",
      headers: { "Content-Type": "application/json", Authorization: "Bearer " + getToken() },
      body: JSON.stringify({ url }),
    }).catch(() => {});
  }

  /**
   * Foto de celular passa fácil de 5 MB (o limite da API) e pesa no site.
   * Reduz para no máximo 2000 px no lado maior e converte para JPEG quando
   * a foto é grande ou é PNG pesado. GIF fica como está (pode ser animado).
   * Se o navegador não conseguir ler a imagem, envia o original e a API
   * explica o motivo.
   */
  const LADO_MAXIMO = 2000;
  async function prepararImagem(file) {
    if (file.type === "image/gif") return file;
    let imagem;
    try {
      imagem = await createImageBitmap(file);
    } catch (_) {
      return file;
    }
    const maior = Math.max(imagem.width, imagem.height);
    const precisa = maior > LADO_MAXIMO || file.size > 1024 * 1024 || (file.type === "image/png" && file.size > 300 * 1024);
    if (!precisa) { imagem.close(); return file; }
    const fator = Math.min(1, LADO_MAXIMO / maior);
    const tela = document.createElement("canvas");
    tela.width = Math.round(imagem.width * fator);
    tela.height = Math.round(imagem.height * fator);
    const ctx = tela.getContext("2d");
    ctx.fillStyle = "#ffffff"; // fundo branco no lugar da transparência (JPEG não tem)
    ctx.fillRect(0, 0, tela.width, tela.height);
    ctx.drawImage(imagem, 0, 0, tela.width, tela.height);
    imagem.close();
    const blob = await new Promise((ok) => tela.toBlob(ok, "image/jpeg", 0.85));
    if (!blob) return file;
    const nome = (file.name || "foto").replace(/\.[^.]+$/, "") + ".jpg";
    return new File([blob], nome, { type: "image/jpeg" });
  }

  async function uploadOne(file) {
    const ctx = uploadCtx || { type: "pres" };
    const arr = ctx.type === "pres" ? presentation : services[ctx.id];
    const max = ctx.type === "pres" ? 10 : 2;
    if (arr.length >= max) {
      return setMsg(saveMsg, ctx.type === "pres" ? "Máximo de 10 fotos de apresentação." : "Máximo de 2 fotos neste serviço.", "err");
    }
    setMsg(saveMsg, "Preparando imagem...", "");
    const pronta = await prepararImagem(file);
    setMsg(saveMsg, "Enviando imagem...", "");
    const fd = new FormData(); fd.append("photo", pronta);
    try {
      const r = await fetch(API + "/api/admin/upload", {
        method: "POST", headers: { Authorization: "Bearer " + getToken() }, body: fd,
      });
      if (r.status === 401) return onAuthFail();
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.error || "Falha no upload.");
      arr.push({ url: d.url, caption: "", position: "50% 50%" });
      fotosEnviadas.add(d.url);
      renderPhotos();
      setMsg(saveMsg, "Imagem adicionada — clique em Salvar para publicar.", "ok");
    } catch (e) {
      setMsg(saveMsg, e.message, "err");
    }
  }

  async function doSave() {
    const content = {
      contact: {
        whatsappLabel: $("d-wa-label").value.trim(),
        whatsappNumber: $("d-wa-num").value.trim(),
        email: $("d-email").value.trim(),
        linkedin: $("d-linkedin").value.trim(),
      },
      presentation, services,
    };
    const btn = $("btn-save"); btn.disabled = true; setMsg(saveMsg, "Salvando...", "");
    try {
      const r = await fetch(API + "/api/admin/content", {
        method: "PUT",
        headers: { "Content-Type": "application/json", Authorization: "Bearer " + getToken() },
        body: JSON.stringify(content),
      });
      if (r.status === 401) return onAuthFail();
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.error || "Falha ao salvar.");
      presentation = d.content.presentation || [];
      const s = d.content.services || {};
      for (let i = 1; i <= 6; i++) services[i] = Array.isArray(s[i]) ? s[i] : [];
      renderPhotos();
      // Fotos que saíram do site (removidas ou enviadas e não usadas): apaga do bucket.
      const atuais = urlsDoConteudo(d.content);
      const sobrando = [...fotosPublicadas, ...fotosEnviadas].filter((u) => !atuais.has(u));
      await Promise.all([...new Set(sobrando)].map(apagarFoto));
      fotosPublicadas = atuais;
      fotosEnviadas.clear();
      setMsg(saveMsg, "Salvo! As mudanças já estão no site.", "ok");
    } catch (e) {
      setMsg(saveMsg, e.message, "err");
    } finally { btn.disabled = false; }
  }

  /* ════════ TROCAR SENHA ════════ */
  async function doChangePassword() {
    const cur = $("pw-current").value;
    const next = $("pw-new").value;
    const conf = $("pw-confirm").value;
    const msg = $("pw-msg");
    if (!cur || !next) return setMsg(msg, "Preencha a senha atual e a nova.", "err");
    if (next.length < 10) return setMsg(msg, "A nova senha precisa ter ao menos 10 caracteres.", "err");
    if (next !== conf) return setMsg(msg, "A confirmação não confere com a nova senha.", "err");

    const btn = $("btn-change-pw"); btn.disabled = true; setMsg(msg, "Alterando...", "");
    try {
      const r = await fetch(API + "/api/admin/password", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: "Bearer " + getToken() },
        body: JSON.stringify({ currentPassword: cur, newPassword: next }),
      });
      const d = await r.json().catch(() => ({}));
      if (r.status === 401) {
        // 401 pode ser senha atual errada OU sessão expirada. A API marca a
        // senha errada com "atual" na mensagem; o resto é sessão expirada.
        if (/atual/i.test(d.error || "")) return setMsg(msg, d.error, "err");
        return onAuthFail();
      }
      if (!r.ok) throw new Error(d.error || "Falha ao alterar a senha.");
      // A troca de senha derruba todas as sessões; a API devolve uma nova para esta.
      if (d.token) setToken(d.token);
      $("pw-current").value = ""; $("pw-new").value = ""; $("pw-confirm").value = "";
      setMsg(msg, "Senha alterada. As outras sessões abertas foram encerradas.", "ok");
    } catch (e) {
      setMsg(msg, e.message, "err");
    } finally { btn.disabled = false; }
  }
})();
