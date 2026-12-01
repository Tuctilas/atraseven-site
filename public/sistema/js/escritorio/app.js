/**
 * escritorio/app.js | O app do escritório (PC): menu lateral com a contagem
 * de relatórios enviados ainda não vistos, e a tela de cada rota. O menu
 * mostra só o que a sessão pode abrir (o admin vê tudo; a equipe, os módulos
 * que o admin marcou em Usuários); seção não liberada, aberta pelo endereço,
 * mostra "Sem permissão". No endereço vazio abre a tela inicial (Relatórios,
 * se estiver liberado, senão o primeiro módulo liberado).
 * Caixa e Dashboard aparecem só para o admin (ficam fora de MODULO_DA_TELA).
 * No celular (até 800 px), o menu fica atrás do ☰ numa barra no topo, que mostra a seção atual; a gaveta fecha ao escolher, ao tocar fora e com Esc.
 * No rodapé do menu, "Sair" e "Sair de todos os computadores" (aoSair recebe o aviso da tela de entrada).
 */
import { html, useState, useEffect, useRef } from "../preact.js";
import { api, eventos, avisar } from "../servicos.js";
import { useRota } from "../componentes.js";
import { lerRotaEscritorio } from "./rotas.js";
import { podeAbrir, telaInicial, MODULOS } from "./regras.js";
import { SemPermissao, NadaLiberado } from "./ui.js";
import { TelaRelatorios } from "./relatorios.js";
import { TelaRelatorioEscritorio } from "./relatorio.js";
import { TelaClientes, TelaCliente, TelaEquipamento } from "./clientes.js";
import { TelaTecnicos, TelaTablets, TelaUsuarios } from "./cadastros.js";
import { TelaTipos, TelaTipo } from "./tipos.js";
import { TelaSite } from "./site.js";
import { TelaCaixa } from "./caixa.js";
import { TelaDashboard } from "./dashboard.js";
import { BotaoTema } from "../tema.js";

const MENU = [
  ["relatorios", "Relatórios"],
  ["dashboard", "Dashboard"],
  ["caixa", "Caixa"],
  ["clientes", "Clientes"],
  ["tecnicos", "Técnicos"],
  ["tipos", "Tipos e checklists"],
  ["tablets", "Tablets"],
  ["usuarios", "Usuários"],
  ["site", "Site"],
];

/** Item do menu aceso para cada rota. */
const SECAO = { relatorio: "relatorios", cliente: "clientes", equipamento: "clientes", tipo: "tipos" };

/**
 * Endereço sem tela: vazio, ou a entrada e o "Esqueci minha senha" abertos
 * com a sessão já aberta. Nele, abre a tela inicial.
 */
const semTela = (rota) => /^#?\/?$/.test(location.hash) || rota.nome === "entrar" || rota.nome === "esqueci";

function tela(rota, sessao) {
  if (!podeAbrir(rota.nome, sessao)) {
    const inicial = telaInicial(sessao);
    return html`<${SemPermissao} inicial=${MODULOS.find((m) => m.chave === inicial) ?? null} />`;
  }
  // Sem o módulo de relatórios, as telas de Clientes não mostram o histórico
  // nem o atalho para os relatórios (o servidor responderia 403).
  const verRelatorios = podeAbrir("relatorios", sessao);
  switch (rota.nome) {
    case "relatorio":
      return html`<${TelaRelatorioEscritorio} key=${rota.id} id=${rota.id} verClientes=${podeAbrir("clientes", sessao)} />`;
    case "clientes":
      return html`<${TelaClientes} q=${rota.q} pagina=${rota.pagina} />`;
    case "cliente":
      return html`<${TelaCliente} key=${rota.id} id=${rota.id} verRelatorios=${verRelatorios} />`;
    case "equipamento":
      return html`<${TelaEquipamento} key=${rota.id} id=${rota.id} verRelatorios=${verRelatorios} />`;
    case "tecnicos":
      return html`<${TelaTecnicos} />`;
    case "tipos":
      return html`<${TelaTipos} />`;
    case "tipo":
      return html`<${TelaTipo} key=${rota.id} id=${rota.id} />`;
    case "tablets":
      return html`<${TelaTablets} />`;
    case "usuarios":
      return html`<${TelaUsuarios} />`;
    case "site":
      return html`<${TelaSite} />`;
    case "caixa":
      return html`<${TelaCaixa} />`;
    case "dashboard":
      return html`<${TelaDashboard} />`;
    default:
      return html`<${TelaRelatorios} filtros=${rota.filtros ?? {}} />`;
  }
}

export function AppEscritorio({ sessao, aoSair }) {
  const rotaDoEndereco = useRota(lerRotaEscritorio);
  // null: nenhuma parte do sistema foi liberada para esta pessoa.
  const inicial = telaInicial(sessao);
  const rota = inicial && semTela(rotaDoEndereco) ? lerRotaEscritorio(`#/${inicial}`) : rotaDoEndereco;
  const verRelatorios = podeAbrir("relatorios", sessao);
  const [naoVistos, setNaoVistos] = useState(0);
  const ultimaContagem = useRef(0);
  // Gaveta do menu no celular (no PC o menu lateral está sempre à vista).
  const [menuAberto, setMenuAberto] = useState(false);
  const botaoMenu = useRef(null);
  // Escolher um item troca o endereço: a gaveta fecha.
  useEffect(() => setMenuAberto(false), [location.hash]);
  useEffect(() => {
    if (!menuAberto) return undefined;
    const tecla = (e) => {
      if (e.key === "Escape") {
        setMenuAberto(false);
        botaoMenu.current?.focus();
      }
    };
    document.addEventListener("keydown", tecla);
    return () => document.removeEventListener("keydown", tecla);
  }, [menuAberto]);

  // Conta a cada troca de tela e quando um relatório é aberto (evento
  // "contagem"). De minuto em minuto, só com a aba visível e alguém mexendo
  // nos últimos 15 min: cada consulta renova a sessão, e um PC esquecido
  // aberto precisa deixar ela expirar (8 h sem uso, ou 30 dias com "manter conectado").
  // Sem o módulo de relatórios, a contagem nem é pedida.
  useEffect(() => {
    if (!verRelatorios) return undefined;
    const contar = () => {
      const n = ++ultimaContagem.current;
      api.get("/api/relatorios/contagem").then(
        (d) => n === ultimaContagem.current && setNaoVistos(d.nao_vistos), // resposta atrasada não sobrescreve
        () => {}
      );
    };
    let ultimoUso = Date.now();
    const usou = () => {
      ultimoUso = Date.now();
    };
    const tique = () => {
      if (document.visibilityState === "visible" && Date.now() - ultimoUso < 15 * 60 * 1000) contar();
    };
    contar();
    const intervalo = setInterval(tique, 60 * 1000);
    eventos.addEventListener("contagem", contar);
    for (const tipo of ["pointerdown", "keydown"]) document.addEventListener(tipo, usou, { passive: true });
    return () => {
      clearInterval(intervalo);
      eventos.removeEventListener("contagem", contar);
      for (const tipo of ["pointerdown", "keydown"]) document.removeEventListener(tipo, usou);
    };
  }, [location.hash, verRelatorios]);

  async function sair() {
    try {
      await api.post("/api/escritorio/logout");
    } catch (e) {
      // Sem resposta, a sessão continua valendo no servidor: não finge que saiu.
      if (e.codigo !== "sem_sessao") return avisar(`Não foi possível sair agora: ${e.message}`, "erro");
    }
    aoSair();
  }

  async function sairDeTodos() {
    if (!confirm("Isso desconecta você em todos os computadores, inclusive neste. Continuar?")) return;
    try {
      await api.post("/api/escritorio/sair-de-todos");
    } catch (e) {
      // Sessão que já tinha caído: o app já voltou para a entrada, e as dos
      // outros computadores continuam valendo (não diz que saiu de todos).
      if (e.codigo === "sem_sessao") return;
      return avisar(`Não foi possível sair agora: ${e.message}`, "erro");
    }
    aoSair("Você saiu de todos os computadores.");
  }

  const secao = SECAO[rota.nome] ?? rota.nome;
  const rotuloSecao = MENU.find(([chave]) => chave === secao)?.[1] ?? "Escritório";
  const rotuloBotao = `${menuAberto ? "Fechar" : "Abrir"} menu${naoVistos > 0 ? ` (${naoVistos} não vistos)` : ""}`;
  return html`<div class=${`e-app ${menuAberto ? "e-menu-aberto" : ""}`}>
    <header class="e-barra-celular nao-imprimir">
      <span class="e-marca-celular" aria-hidden="true"><img class="logo-claro" src="./icones/logo-marca.svg" alt="" width="30" height="28" /><img class="logo-escuro" src="./icones/logo-marca-escuro.svg" alt="" width="30" height="28" /></span>
      <span class="e-barra-titulo">${rotuloSecao}</span>
      <button type="button" ref=${botaoMenu} class="botao e-botao-menu" aria-expanded=${menuAberto ? "true" : "false"} aria-controls="menu-escritorio" aria-label=${rotuloBotao} onClick=${() => setMenuAberto(!menuAberto)}>
        <span aria-hidden="true">${menuAberto ? "✕" : "☰"}</span>${naoVistos > 0 && html`<span class="selo" aria-hidden="true">${naoVistos}</span>`}
      </button>
    </header>
    ${menuAberto && html`<div class="e-menu-fundo" aria-hidden="true" onClick=${() => setMenuAberto(false)}></div>`}
    <nav id="menu-escritorio" class="e-menu nao-imprimir" aria-label="Menu do escritório">
      <div class="marca e-marca"><img class="logo-claro" src="./icones/logo-marca.svg" alt="" width="39" height="36" /><img class="logo-escuro" src="./icones/logo-marca-escuro.svg" alt="" width="39" height="36" /><span>ATRA <b>SEVEN</b></span></div>
      ${MENU.filter(([chave]) => podeAbrir(chave, sessao)).map(
        ([chave, rotulo]) => html`<a key=${chave} class=${`e-menu-item ${secao === chave ? "e-menu-atual" : ""}`} aria-current=${secao === chave ? "page" : undefined} href=${`#/${chave}`} onClick=${() => setMenuAberto(false)}>
          ${rotulo}${chave === "relatorios" && naoVistos > 0 && html` <span class="selo" title="Enviados ainda não vistos">${naoVistos}</span>`}
        </a>`
      )}
      <div class="e-menu-rodape">
        <span>${sessao.nome}</span>
        <${BotaoTema} />
        <button type="button" class="botao-link" onClick=${sair}>Sair</button>
        <button type="button" class="botao-link e-sair-todos" onClick=${sairDeTodos}>Sair de todos os computadores</button>
      </div>
    </nav>
    <main class="e-conteudo">${inicial ? tela(rota, sessao) : html`<${NadaLiberado} />`}</main>
  </div>`;
}
