/**
 * escritorio/app.js | O app do escritório (PC): menu lateral com a contagem
 * de relatórios enviados ainda não vistos, e a tela de cada rota. O menu mostra só as seções do papel da sessão (a equipe vê Relatórios e Clientes); seção de admin aberta pelo endereço mostra "Sem permissão".
 * No rodapé do menu, "Sair" e "Sair de todos os computadores" (aoSair recebe o aviso da tela de entrada).
 */
import { html, useState, useEffect, useRef } from "../preact.js";
import { api, eventos, avisar } from "../servicos.js";
import { useRota } from "../componentes.js";
import { lerRotaEscritorio } from "./rotas.js";
import { podeAbrir } from "./regras.js";
import { SemPermissao } from "./ui.js";
import { TelaRelatorios } from "./relatorios.js";
import { TelaRelatorioEscritorio } from "./relatorio.js";
import { TelaClientes, TelaCliente, TelaEquipamento } from "./clientes.js";
import { TelaTecnicos, TelaTablets, TelaUsuarios } from "./cadastros.js";
import { TelaTipos, TelaTipo } from "./tipos.js";
import { TelaSite } from "./site.js";
import { BotaoTema } from "../tema.js";

const MENU = [
  ["relatorios", "Relatórios"],
  ["clientes", "Clientes"],
  ["tecnicos", "Técnicos"],
  ["tipos", "Tipos e checklists"],
  ["tablets", "Tablets"],
  ["usuarios", "Usuários"],
  ["site", "Site"],
];

/** Item do menu aceso para cada rota. */
const SECAO = { relatorio: "relatorios", cliente: "clientes", equipamento: "clientes", tipo: "tipos" };

function tela(rota, admin) {
  if (!podeAbrir(rota.nome, admin)) return html`<${SemPermissao} />`;
  switch (rota.nome) {
    case "relatorio":
      return html`<${TelaRelatorioEscritorio} key=${rota.id} id=${rota.id} />`;
    case "clientes":
      return html`<${TelaClientes} q=${rota.q} pagina=${rota.pagina} />`;
    case "cliente":
      return html`<${TelaCliente} key=${rota.id} id=${rota.id} />`;
    case "equipamento":
      return html`<${TelaEquipamento} key=${rota.id} id=${rota.id} />`;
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
    default:
      return html`<${TelaRelatorios} filtros=${rota.filtros ?? {}} />`;
  }
}

export function AppEscritorio({ sessao, aoSair }) {
  const rota = useRota(lerRotaEscritorio);
  const [naoVistos, setNaoVistos] = useState(0);
  const ultimaContagem = useRef(0);

  // Conta a cada troca de tela e quando um relatório é aberto (evento
  // "contagem"). De minuto em minuto, só com a aba visível e alguém mexendo
  // nos últimos 15 min: cada consulta renova a sessão, e um PC esquecido
  // aberto precisa deixar ela expirar (8 h sem uso, ou 30 dias com "manter conectado").
  useEffect(() => {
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
  }, [location.hash]);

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
  return html`<div class="e-app">
    <nav class="e-menu nao-imprimir" aria-label="Menu do escritório">
      <div class="marca e-marca"><img class="logo-claro" src="./icones/logo-marca.svg" alt="" width="39" height="36" /><img class="logo-escuro" src="./icones/logo-marca-escuro.svg" alt="" width="39" height="36" /><span>ATRA <b>SEVEN</b></span></div>
      ${MENU.filter(([chave]) => podeAbrir(chave, sessao.admin)).map(
        ([chave, rotulo]) => html`<a key=${chave} class=${`e-menu-item ${secao === chave ? "e-menu-atual" : ""}`} aria-current=${secao === chave ? "page" : undefined} href=${`#/${chave}`}>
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
    <main class="e-conteudo">${tela(rota, sessao.admin)}</main>
  </div>`;
}
