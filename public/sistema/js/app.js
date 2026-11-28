/**
 * app.js | Raiz do sistema (/sistema): confere a sessão e abre o app do
 * tablet ou o do escritório. Sem sessão: "Ativar tablet", ou o login do
 * escritório em #/entrar. No tablet, pede o técnico, escolhe a tela pela
 * rota e liga as filas às telas de entrada (sessão perdida → Ativar;
 * técnico inválido → Quem é você?).
 */
import { html, render, useState, useEffect, useRef } from "./preact.js";
import { api, eventos, fila, filaFotos, tecnico, avisar, ativarFilas } from "./servicos.js";
import { useRota, irPara, Carregando, ErroCarga, Avisos } from "./componentes.js";
import { TelaAtivar } from "./telas/ativar.js";
import { TelaQuem } from "./telas/quem.js";
import { TelaInicio } from "./telas/inicio.js";
import { TelaNovo } from "./telas/novo.js";
import { TelaRelatorio } from "./telas/relatorio.js";
import { TelaHistorico } from "./telas/historico.js";
import { definirPermissoes } from "./permissoes.js";
import { TelaEntrar } from "./escritorio/entrar.js";
import { TelaEsqueci, TelaCriarSenha } from "./escritorio/senha.js";
import { lerRotaEscritorio } from "./escritorio/rotas.js";
import { enderecoInicial } from "./escritorio/regras.js";
import { AppEscritorio } from "./escritorio/app.js";

const AVISO_PERDA = {
  tablet: "Este tablet não está mais autorizado. Peça um novo código ao escritório. O que não foi salvo continua guardado e sobe depois da ativação.",
  escritorio: "Sua sessão expirou. Entre novamente.",
};

/**
 * Endereços do escritório (as seções no plural; as do tablet são no
 * singular). Sem sessão, eles abrem o login, e depois do login o app volta
 * para o mesmo endereço (um favorito com filtros, por exemplo). As exceções
 * são #/esqueci e #/senha/<token>, que abrem as telas da senha.
 */
const ROTA_ESCRITORIO = /^#\/(entrar|esqueci|senha|relatorios|clientes|equipamentos|tecnicos|tipos|tablets|usuarios|site)(\/|\?|$)/;

function App() {
  const rota = useRota();
  // undefined: carregando · null: sem sessão · { papel, nome }
  const [sessao, setSessao] = useState(undefined);
  const [erroSessao, setErroSessao] = useState(null);
  // Papel da sessão que caiu ("tablet" | "escritorio"), para o aviso certo.
  const [perdeuSessao, setPerdeuSessao] = useState(null);
  // Aviso da tela de entrada depois de sair (ex.: "Sair de todos os computadores").
  const [avisoEntrada, setAvisoEntrada] = useState(null);
  // O aviso só faz sentido se já havia sessão (o 401 da primeira consulta
  // de um aparelho novo também dispara o evento).
  const papelAtual = useRef(null);
  const [tec, setTec] = useState(() => tecnico.obter());

  async function carregarSessao() {
    setErroSessao(null);
    try {
      const s = await api.get("/api/sessao");
      papelAtual.current = s.papel;
      if (s.papel === "tablet") {
        definirPermissoes(s.permissoes);
        ativarFilas();
      }
      setSessao(s);
    } catch (erro) {
      if (erro.codigo === "sem_sessao") setSessao(null);
      else setErroSessao(erro);
    }
  }

  useEffect(() => {
    carregarSessao();
    const perdeu = () => {
      // Várias requisições podem receber o 401 juntas: só a primeira conta
      // (as outras apagariam o aviso).
      if (papelAtual.current) {
        setPerdeuSessao(papelAtual.current);
        if (papelAtual.current === "escritorio" && !ROTA_ESCRITORIO.test(location.hash)) irPara("#/entrar");
        papelAtual.current = null;
      }
      setSessao(null);
    };
    eventos.addEventListener("sessao-perdida", perdeu);
    const sairTecnico = tecnico.assinar(setTec);
    // Técnico desativado no meio do trabalho (em qualquer das duas filas):
    // volta para "Quem é você?"; quem for escolhido assume o que ficou.
    const tecnicoRecusado = (e) => {
      if (e.tipo === "pausa" && e.motivo === "tecnico_invalido" && tecnico.obter()) {
        avisar("Este técnico não está mais ativo. Escolha quem você é para continuar salvando.", "erro");
        tecnico.limpar();
      }
    };
    const sairFila = fila.assinar(tecnicoRecusado);
    const sairFotos = filaFotos.assinar(tecnicoRecusado);
    return () => {
      eventos.removeEventListener("sessao-perdida", perdeu);
      sairTecnico();
      sairFila();
      sairFotos();
    };
  }, []);

  if (erroSessao) return html`<${ErroCarga} erro=${erroSessao} tentarDeNovo=${carregarSessao} />`;
  if (sessao === undefined) return html`<${Carregando} />`;

  /** Entrou (tablet ativado, login do escritório ou senha criada pelo link). */
  const entrou = (s) => {
    setPerdeuSessao(null);
    setAvisoEntrada(null);
    papelAtual.current = s.papel;
    // As filas do tablet só trabalham com sessão de tablet.
    if (s.papel === "tablet") {
      definirPermissoes(s.permissoes);
      ativarFilas();
    }
    setSessao(s);
  };

  const rotaEscritorio = ROTA_ESCRITORIO.test(location.hash) ? lerRotaEscritorio(location.hash) : null;

  // Link de criar senha (convite ou "Esqueci minha senha"): abre sem sessão
  // e também por cima da sessão do escritório, porque o link pode ser de
  // outra pessoa no mesmo computador (a tela avisa que a sessão vai trocar).
  // Num tablet ativado, não: a credencial do tablet seria trocada pela
  // sessão da pessoa.
  if (rotaEscritorio?.nome === "senha" && sessao?.papel !== "tablet") {
    return html`<${TelaCriarSenha}
      key=${rotaEscritorio.token}
      token=${rotaEscritorio.token}
      conectado=${sessao?.nome ?? null}
      aoEntrar=${(s) => {
        entrou(s);
        // replace, e não irPara: o endereço com o token sai do histórico, e o
        // Voltar não abre de novo o link que acabou de ser usado. Vai para a
        // tela inicial da pessoa (Relatórios, se estiver liberado).
        location.replace(enderecoInicial(s));
      }}
    />`;
  }

  if (sessao === null && rotaEscritorio?.nome === "esqueci") return html`<${TelaEsqueci} />`;

  if (sessao === null && rotaEscritorio) {
    return html`<${TelaEntrar}
      aviso=${perdeuSessao === "escritorio" ? AVISO_PERDA.escritorio : avisoEntrada}
      aoEntrar=${(s) => {
        entrou(s);
        if (location.hash.startsWith("#/entrar")) irPara(enderecoInicial(s));
      }}
    />`;
  }

  if (sessao === null) {
    return html`<${TelaAtivar}
      aviso=${perdeuSessao === "tablet" ? AVISO_PERDA.tablet : null}
      aoAtivar=${(s) => {
        entrou(s);
        fila.retomar();
        irPara("#/quem");
      }}
    />`;
  }

  if (sessao.papel === "escritorio") {
    return html`<${AppEscritorio}
      sessao=${sessao}
      aoSair=${(aviso = null) => {
        papelAtual.current = null;
        setAvisoEntrada(aviso);
        setSessao(null);
        irPara("#/entrar");
      }}
    />`;
  }

  if (!tec || rota.nome === "quem") {
    return html`<${TelaQuem}
      nomeTablet=${sessao.nome}
      aoEscolher=${(t) => {
        tecnico.definir(t);
        fila.retomar({ tecnicoId: t.id });
        filaFotos.retomar({ tecnicoId: t.id });
        if (rota.nome === "quem") irPara("#/");
      }}
    />`;
  }

  switch (rota.nome) {
    case "novo":
      return html`<${TelaNovo} tecnico=${tec} />`;
    case "relatorio":
      return html`<${TelaRelatorio} key=${rota.id} id=${rota.id} aba=${rota.aba} tecnico=${tec} />`;
    case "historico":
      return html`<${TelaHistorico} key=${rota.id} id=${rota.id} />`;
    default:
      return html`<${TelaInicio} tecnico=${tec} />`;
  }
}

const raiz = document.getElementById("app");
raiz.textContent = ""; // tira o "Carregando…" do HTML: o Preact não apaga o que não criou
render(html`<${App} /><${Avisos} />`, raiz);

if ("serviceWorker" in navigator) {
  navigator.serviceWorker.register("./sw.js").catch(() => {
    // Sem service worker o app funciona; só não fica "instalável".
  });
}
