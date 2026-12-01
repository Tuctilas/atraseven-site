/**
 * escritorio/cadastros.js | Técnicos, tablets e usuários do escritório.
 * Nada é apagado: técnicos e usuários são desativados; tablets, revogados.
 * Usuário novo recebe um convite e cria a própria senha; o admin vê o link,
 * para mandar pelo WhatsApp se o e-mail não chegar. Na tela Usuários, o
 * admin marca o que cada pessoa da equipe pode ver e usar (módulos).
 */
import { html, useState } from "../preact.js";
import { api, avisar } from "../servicos.js";
import { dataHora, haQuanto } from "../formato.js";
import { useCarga, Carregando, ErroCarga } from "../componentes.js";
import { Pagina, Formulario, FolhaDeBaixo } from "./ui.js";
import { situacaoDoUsuario, botaoDeLink, textosDoLink, MODULOS, alternarModulo, resumoDeLiberacoes } from "./regras.js";

/** Executa uma ação da lista, avisa o resultado e recarrega. */
async function executar(fazer, aviso, recarregar) {
  try {
    await fazer();
    avisar(aviso, "ok");
  } catch (e) {
    avisar(e.message, "erro");
  }
  await recarregar();
}

export function TelaTecnicos() {
  const { dados, erro, carregando, recarregar } = useCarga(() => api.get("/api/tecnicos"), []);
  const [editando, setEditando] = useState(null); // null | "novo" | técnico

  async function salvar({ nome }) {
    if (editando === "novo") await api.post("/api/tecnicos", { nome });
    else await api.patch(`/api/tecnicos/${editando.id}`, { nome });
    avisar("Técnico salvo.", "ok");
    setEditando(null);
    recarregar();
  }

  return html`<${Pagina} titulo="Técnicos" acoes=${editando === null && html`<button class="botao botao-principal" onClick=${() => setEditando("novo")}>+ Novo técnico</button>`}>
    <p class="dica">Os técnicos ativos aparecem em "Quem é você?" nos tablets. Desativar não apaga o histórico.</p>
    ${editando !== null &&
    html`<div class="e-cartao"><${Formulario} key=${editando === "novo" ? "novo" : editando.id} campos=${[{ nome: "nome", rotulo: "Nome", obrigatorio: true, max: 80 }]} inicial=${editando === "novo" ? {} : editando} aoSalvar=${salvar} aoCancelar=${() => setEditando(null)} /></div>`}
    ${erro && html`<${ErroCarga} erro=${erro} tentarDeNovo=${recarregar} />`}
    ${carregando && !dados && html`<${Carregando} />`}
    ${dados &&
    html`<table class="e-tabela"><thead><tr><th>Nome</th><th>Situação</th><th></th></tr></thead>
      <tbody>${dados.map(
        (t) => html`<tr key=${t.id} class=${t.ativo ? "" : "e-inativo"}><td data-rotulo="Nome">${t.nome}</td><td data-rotulo="Situação">${t.ativo ? "Ativo" : "Inativo"}</td>
          <td class="e-acoes-linha">
            <button class="botao botao-pequeno" onClick=${() => setEditando(t)}>Renomear</button>
            <button class="botao botao-pequeno" onClick=${() => executar(() => api.patch(`/api/tecnicos/${t.id}`, { ativo: !t.ativo }), t.ativo ? "Técnico desativado." : "Técnico ativado.", recarregar)}>${t.ativo ? "Desativar" : "Ativar"}</button>
          </td></tr>`
      )}</tbody></table>`}
  <//>`;
}

/**
 * Botão com o resumo das liberações ("2 de 3 liberados ▾") que abre a folha
 * de baixo com uma caixa por opção. Quem usa guarda o estado e salva:
 * marcados é a lista de chaves ligadas; aoMudar(chave, marcado).
 */
function BotaoDeLiberacoes({ titulo, opcoes, marcados, salvando, aoMudar }) {
  const [aberta, setAberta] = useState(false);
  const resumo = resumoDeLiberacoes(marcados, opcoes);
  return html`<button type="button" class="botao botao-pequeno e-liberacoes" aria-haspopup="dialog" aria-label=${`${resumo}: ${titulo}`} onClick=${() => setAberta(true)}>
      ${resumo} <span aria-hidden="true">▾</span>
    </button>
    <${FolhaDeBaixo} aberta=${aberta} titulo=${titulo} aoFechar=${() => setAberta(false)}>
      <div class="e-permissoes">${opcoes.map(
        ({ chave, rotulo }) => html`<label key=${chave} class="e-permissao">
          <input type="checkbox" checked=${marcados.includes(chave)} disabled=${salvando} onChange=${(e) => aoMudar(chave, e.currentTarget.checked)} /> ${rotulo}
        </label>`
      )}</div>
    <//>`;
}

/** O que o tablet pode fazer: três opções que salvam na hora; se der erro, voltam ao valor anterior. */
const PERMISSOES = [
  { chave: "cadastrar_clientes", rotulo: "Cadastrar clientes" },
  { chave: "cadastrar_equipamentos", rotulo: "Cadastrar equipamentos" },
  { chave: "ver_historico", rotulo: "Ver histórico" },
];

function PermissoesDoTablet({ tablet }) {
  const [valores, setValores] = useState(tablet.permissoes);
  const [salvando, setSalvando] = useState(false);

  async function mudar(chave, valor) {
    const anterior = valores;
    setValores({ ...valores, [chave]: valor });
    setSalvando(true);
    try {
      const r = await api.patch(`/api/tablets/${tablet.id}`, { [chave]: valor });
      setValores(r.permissoes);
      avisar("Salvo.", "ok");
    } catch (e) {
      setValores(anterior);
      avisar(e.message, "erro");
    }
    setSalvando(false);
  }

  const marcados = PERMISSOES.filter((p) => valores[p.chave]).map((p) => p.chave);
  return html`<${BotaoDeLiberacoes} titulo=${`O que o ${tablet.nome} pode fazer`} opcoes=${PERMISSOES} marcados=${marcados} salvando=${salvando} aoMudar=${mudar} />`;
}

export function TelaTablets() {
  const { dados, erro, carregando, recarregar } = useCarga(() => api.get("/api/tablets"), []);
  const [autorizando, setAutorizando] = useState(false);
  const [codigo, setCodigo] = useState(null); // { codigo, expira_em, nome }

  async function autorizar({ nome }) {
    const c = await api.post("/api/tablets/codigo", { nome });
    setCodigo({ ...c, nome });
    setAutorizando(false);
  }

  function revogar(t) {
    if (confirm(`Revogar "${t.nome}"? O tablet sai do sistema na hora e precisa de um código novo para voltar.`)) {
      executar(() => api.post(`/api/tablets/${t.id}/revogar`), "Tablet revogado.", recarregar);
    }
  }

  return html`<${Pagina} titulo="Tablets" acoes=${!autorizando && html`<button class="botao botao-principal" onClick=${() => (setAutorizando(true), setCodigo(null))}>Autorizar tablet</button>`}>
    ${autorizando &&
    html`<div class="e-cartao"><${Formulario} campos=${[{ nome: "nome", rotulo: "Nome do tablet (ex.: Tablet 2)", obrigatorio: true, max: 60 }]} aoSalvar=${autorizar} aoCancelar=${() => setAutorizando(false)} textoBotao="Gerar código" /></div>`}
    ${codigo &&
    html`<div class="e-cartao e-codigo" role="status">
      <p>No tablet <b>${codigo.nome}</b>, abra o sistema e digite:</p>
      <p class="e-codigo-numero">${codigo.codigo}</p>
      <p class="dica">Vale uma vez, até ${dataHora(codigo.expira_em)}. Depois de 5 erros, o código deixa de valer.</p>
      <button class="botao" onClick=${() => (setCodigo(null), recarregar())}>Pronto</button>
    </div>`}
    ${erro && html`<${ErroCarga} erro=${erro} tentarDeNovo=${recarregar} />`}
    ${carregando && !dados && html`<${Carregando} />`}
    ${dados && dados.length === 0 && html`<p class="vazio">Nenhum tablet autorizado.</p>`}
    ${dados &&
    dados.length > 0 &&
    html`<table class="e-tabela"><thead><tr><th>Tablet</th><th>Autorizado em</th><th>Último uso</th><th>Situação</th><th>O que pode fazer</th><th></th></tr></thead>
      <tbody>${dados.map(
        (t) => html`<tr key=${t.id} class=${t.revogado_em ? "e-inativo" : ""}><td data-rotulo="Tablet">${t.nome}</td><td data-rotulo="Autorizado em">${dataHora(t.criado_em)}</td>
          <td data-rotulo="Último uso" title=${t.ultimo_uso_em ? dataHora(t.ultimo_uso_em) : ""}>${t.ultimo_uso_em ? haQuanto(t.ultimo_uso_em) : "—"}</td>
          <td data-rotulo="Situação">${t.revogado_em ? `Revogado em ${dataHora(t.revogado_em)}` : "Ativo"}</td>
          <td data-rotulo="O que pode fazer">${t.revogado_em ? "—" : html`<${PermissoesDoTablet} tablet=${t} />`}</td>
          <td class="e-acoes-linha">${!t.revogado_em && html`<button class="botao botao-pequeno perigo" onClick=${() => revogar(t)}>Revogar</button>`}</td></tr>`
      )}</tbody></table>`}
    ${dados && dados.length > 0 && html`<p class="dica">Use o resumo para escolher o que cada tablet pode fazer. Vale na hora, sem precisar ativar o tablet de novo.</p>`}
  <//>`;
}

const ROTULO_PAPEL = { admin: "Admin", equipe: "Equipe" };

/**
 * O que a pessoa da equipe pode ver e usar: um botão com o resumo que abre a
 * folha de baixo, com uma caixa por módulo, que salva na hora; se der erro, as
 * caixas voltam ao que eram (como as permissões do tablet, na tela Tablets).
 */
function ModulosDoUsuario({ usuario }) {
  const [marcados, setMarcados] = useState(usuario.modulos);
  const [salvando, setSalvando] = useState(false);

  async function mudar(chave, marcado) {
    const anterior = marcados;
    const novos = alternarModulo(anterior, chave, marcado);
    setMarcados(novos);
    setSalvando(true);
    try {
      const r = await api.patch(`/api/usuarios/${usuario.id}`, { modulos: novos });
      setMarcados(r.modulos);
      avisar("Salvo.", "ok");
    } catch (e) {
      setMarcados(anterior);
      avisar(e.message, "erro");
    }
    setSalvando(false);
  }

  return html`<${BotaoDeLiberacoes} titulo=${`O que ${usuario.nome} pode ver`} opcoes=${MODULOS} marcados=${marcados} salvando=${salvando} aoMudar=${mudar} />`;
}

/** Usuário novo: só nome e e-mail. A pessoa cria a própria senha pelo convite. */
const CAMPOS_USUARIO = [
  { nome: "nome", rotulo: "Nome", obrigatorio: true, max: 120 },
  { nome: "email", rotulo: "E-mail", tipo: "email", obrigatorio: true, max: 200 },
];

/**
 * O link que acabou de ser criado (convite ou senha nova): diz se o e-mail
 * saiu e mostra o link, para o admin mandar pelo WhatsApp.
 * resultado: { finalidade, nome, email, link, email_enviado }
 */
function CartaoDoLink({ resultado, aoFechar }) {
  const { titulo, envio, whatsapp } = textosDoLink(resultado);

  async function copiar() {
    try {
      await navigator.clipboard.writeText(resultado.link);
      avisar("Link copiado.", "ok");
    } catch {
      // Sem permissão para copiar: o link continua na tela, para copiar à mão.
      avisar("Não deu para copiar. Selecione o link e copie.", "erro");
    }
  }

  return html`<div class="e-cartao" role="status">
    <h2 class="e-subtitulo">${titulo}</h2>
    <p>${envio}</p>
    <p>${whatsapp}</p>
    <p class="e-link-senha">${resultado.link}</p>
    <div class="acoes">
      <button class="botao botao-principal" onClick=${copiar}>Copiar link</button>
      <button class="botao" onClick=${aoFechar}>Pronto</button>
    </div>
  </div>`;
}

export function TelaUsuarios() {
  const { dados, erro, carregando, recarregar } = useCarga(() => api.get("/api/usuarios"), []);
  // null | { modo: "novo" } | { modo: "nome", usuario }
  const [editando, setEditando] = useState(null);
  // O link que acabou de ser criado: { usuarioId, finalidade, nome, email, link, email_enviado }
  const [link, setLink] = useState(null);
  const [gerando, setGerando] = useState(false);

  /** Abre o formulário (o cartão do link sai da tela). */
  function abrir(edicao) {
    setLink(null);
    setEditando(edicao);
  }

  async function salvar(valores) {
    if (editando.modo === "novo") {
      let novo;
      try {
        novo = await api.post("/api/usuarios", valores);
      } finally {
        // Mesmo com erro: se a pessoa foi cadastrada e só o convite falhou,
        // ela aparece na lista com "Reenviar convite".
        recarregar();
      }
      setLink({ usuarioId: novo.id, finalidade: "convite", nome: novo.nome, email: novo.email, ...novo.convite });
    } else {
      await api.patch(`/api/usuarios/${editando.usuario.id}`, { nome: valores.nome });
      avisar("Usuário salvo.", "ok");
      recarregar();
    }
    setEditando(null);
  }

  /** "Reenviar convite" ou "Link de nova senha": o link novo aparece no cartão. */
  async function mandarLink(u, botao) {
    setGerando(true);
    try {
      const r = await api.post(`/api/usuarios/${u.id}/${botao.rota}`);
      setEditando(null);
      setLink({ usuarioId: u.id, finalidade: botao.finalidade, nome: u.nome, email: u.email, ...r });
    } catch (e) {
      avisar(e.message, "erro");
      // A situação pode ter mudado (ex.: a pessoa acabou de criar a senha).
      recarregar();
    }
    setGerando(false);
  }

  function mudarAtivo(u) {
    // Desativar derruba os links da pessoa: o cartão com o link dela sai da tela.
    if (link?.usuarioId === u.id) setLink(null);
    executar(() => api.patch(`/api/usuarios/${u.id}`, { ativo: !u.ativo }), u.ativo ? "Usuário desativado." : "Usuário ativado.", recarregar);
  }

  return html`<${Pagina} titulo="Usuários do escritório" acoes=${editando === null && html`<button class="botao botao-principal" onClick=${() => abrir({ modo: "novo" })}>+ Novo usuário</button>`}>
    <p class="dica">Admin vê e muda tudo, inclusive o site. Usuário novo entra como equipe, vendo só Relatórios e Clientes, e recebe um convite para criar a própria senha.</p>
    ${editando &&
    html`<div class="e-cartao">
      <h2 class="e-subtitulo">${editando.modo === "novo" ? "Novo usuário" : `Renomear ${editando.usuario.nome}`}</h2>
      <${Formulario} key=${`${editando.modo}-${editando.usuario?.id ?? "novo"}`} campos=${editando.modo === "novo" ? CAMPOS_USUARIO : CAMPOS_USUARIO.filter((c) => c.nome === "nome")} inicial=${editando.modo === "nome" ? editando.usuario : {}} aoSalvar=${salvar} aoCancelar=${() => setEditando(null)} />
    </div>`}
    ${link && html`<${CartaoDoLink} resultado=${link} aoFechar=${() => setLink(null)} />`}
    ${erro && html`<${ErroCarga} erro=${erro} tentarDeNovo=${recarregar} />`}
    ${carregando && !dados && html`<${Carregando} />`}
    ${dados &&
    html`<table class="e-tabela"><thead><tr><th>Nome</th><th>E-mail</th><th>Papel</th><th>Situação</th><th>O que pode ver</th><th></th></tr></thead>
      <tbody>${dados.map((u) => {
        const botao = botaoDeLink(u);
        return html`<tr key=${u.id} class=${u.ativo ? "" : "e-inativo"}><td data-rotulo="Nome">${u.nome}</td><td data-rotulo="E-mail">${u.email}</td><td data-rotulo="Papel">${ROTULO_PAPEL[u.papel] ?? u.papel}</td><td data-rotulo="Situação">${situacaoDoUsuario(u)}</td>
          <td data-rotulo="O que pode ver">${u.papel === "admin" ? "Tudo (admin)" : html`<${ModulosDoUsuario} usuario=${u} />`}</td>
          <td class="e-acoes-linha">
            <button class="botao botao-pequeno" onClick=${() => abrir({ modo: "nome", usuario: u })}>Renomear</button>
            ${botao && html`<button class="botao botao-pequeno" disabled=${gerando} onClick=${() => mandarLink(u, botao)}>${botao.rotulo}</button>`}
            <button class="botao botao-pequeno" onClick=${() => (u.papel === "admin" || confirm(`${u.nome} vai poder mudar tudo, inclusive o site, os usuários e os tablets. Continuar?`)) && executar(() => api.patch(`/api/usuarios/${u.id}`, { papel: u.papel === "admin" ? "equipe" : "admin" }), u.papel === "admin" ? `${u.nome} agora é da equipe.` : `${u.nome} agora é admin.`, recarregar)}>${u.papel === "admin" ? "Tornar equipe" : "Tornar admin"}</button>
            <button class="botao botao-pequeno" onClick=${() => mudarAtivo(u)}>${u.ativo ? "Desativar" : "Ativar"}</button>
          </td></tr>`;
      })}</tbody></table>`}
    ${dados && html`<p class="dica">Use o resumo para marcar o que cada pessoa da equipe pode ver e usar. O admin vê tudo. Vale na hora. Quem pode mexer em Tablets consegue autorizar tablets, e um tablet vê relatórios e cadastra clientes.</p>`}
  <//>`;
}
