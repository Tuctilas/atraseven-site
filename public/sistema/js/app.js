/**
 * app.js | Raiz do app do tablet: confere a sessão, pede o técnico e
 * escolhe a tela pela rota. Também liga a fila às telas de entrada
 * (sessão perdida → Ativar; técnico inválido → Quem é você?).
 */
import { html, render, useState, useEffect, useRef } from "./preact.js";
import { api, eventos, fila, filaFotos, tecnico, avisar } from "./servicos.js";
import { useRota, irPara, Carregando, ErroCarga, Avisos } from "./componentes.js";
import { TelaAtivar } from "./telas/ativar.js";
import { TelaQuem } from "./telas/quem.js";
import { TelaInicio } from "./telas/inicio.js";
import { TelaNovo } from "./telas/novo.js";
import { TelaRelatorio } from "./telas/relatorio.js";
import { TelaHistorico } from "./telas/historico.js";

function App() {
  const rota = useRota();
  // undefined: carregando · null: sem sessão · { papel, nome }
  const [sessao, setSessao] = useState(undefined);
  const [erroSessao, setErroSessao] = useState(null);
  const [perdeuSessao, setPerdeuSessao] = useState(false);
  // O aviso de "não está mais autorizado" só faz sentido se já havia sessão
  // (o 401 da primeira consulta de um tablet novo também dispara o evento).
  const teveSessao = useRef(false);
  const [tec, setTec] = useState(() => tecnico.obter());

  async function carregarSessao() {
    setErroSessao(null);
    try {
      const s = await api.get("/api/sessao");
      teveSessao.current = true;
      setSessao(s);
    } catch (erro) {
      if (erro.codigo === "sem_sessao") setSessao(null);
      else setErroSessao(erro);
    }
  }

  useEffect(() => {
    carregarSessao();
    const perdeu = () => {
      if (teveSessao.current) setPerdeuSessao(true);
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

  if (sessao === null) {
    return html`<${TelaAtivar}
      aviso=${perdeuSessao ? "Este tablet não está mais autorizado. Peça um novo código ao escritório. O que não foi salvo continua guardado e sobe depois da ativação." : null}
      aoAtivar=${(s) => {
        setPerdeuSessao(false);
        teveSessao.current = true;
        setSessao(s);
        fila.retomar();
        filaFotos.acordar();
        irPara("#/quem");
      }}
    />`;
  }

  if (sessao.papel === "escritorio") {
    return html`<main class="tela tela-estreita">
      <h1 class="titulo-tela">Área do escritório</h1>
      <p>As telas do escritório ainda estão sendo feitas. Por enquanto, este endereço é usado pelos tablets do galpão.</p>
    </main>`;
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
