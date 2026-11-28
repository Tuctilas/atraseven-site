/**
 * telas/relatorio.js | O relatório aberto no tablet: cabeçalho com o
 * indicador de salvamento, abas e a ligação com as filas. Cada alteração
 * passa por salvar(): aparece na hora (aplicarAlteracao) e vai para a fila;
 * a fila avisa quando o servidor confirma, descarta ou recusa (relatório já
 * enviado). Ao carregar, o que ainda está na fila é reaplicado por cima.
 */
import { html, useState, useEffect, useRef } from "../preact.js";
import { api, fila, filaFotos, avisar } from "../servicos.js";
import { dataHora, ROTULO_STATUS } from "../formato.js";
import { pode } from "../permissoes.js";
import { caminhoRelatorio } from "../rotas.js";
import { faltandoLocal, aplicarAlteracao } from "../relatorio-local.js";
import { Cabecalho, Carregando, ErroCarga, IndicadorSalvamento } from "../componentes.js";
import { AbaIdentificacao } from "./aba-identificacao.js";
import { AbaChecklist } from "./aba-checklist.js";
import { AbaFotos } from "./aba-fotos.js";
import { AbaPecasHoras } from "./aba-pecas.js";
import { AbaEnviar } from "./aba-enviar.js";

const ABAS = [
  ["identificacao", "Identificação"],
  ["checklist", "Checklist"],
  ["fotos", "Fotos"],
  ["pecas", "Peças e horas"],
  ["enviar", "Enviar"],
];

/**
 * Troca o registro criado com id_local pelo que o servidor devolveu (e tira
 * uma cópia repetida, caso o servidor já o tivesse mandado num recarregamento).
 */
function confirmarNaLista(lista, idLocal, dados) {
  if (!lista.some((x) => x.idLocal === idLocal)) return lista;
  return lista.filter((x) => x.idLocal === idLocal || x.id !== dados.id).map((x) => (x.idLocal === idLocal ? { ...dados, idLocal } : x));
}

export function TelaRelatorio({ id, aba, tecnico }) {
  const [relatorio, setRelatorio] = useState(null);
  const [erro, setErro] = useState(null);
  // Quantas confirmações da fila já chegaram: se alguma chegar durante um
  // GET, a resposta pode ser de antes dela, e o GET é refeito.
  const confirmados = useRef(0);

  const idDoServidor = (idLocal) => fila.idServidor(id, idLocal);

  /**
   * Busca no servidor e reaplica por cima o que ainda está na fila: o que o
   * técnico fez e ainda não subiu continua aparecendo.
   */
  async function carregar() {
    const antes = confirmados.current;
    try {
      const servidor = await api.get(`/api/relatorios/${id}`);
      if (confirmados.current !== antes) return carregar();
      setRelatorio(fila.ops(id).reduce((r, op) => aplicarAlteracao(r, op, idDoServidor), servidor));
      setErro(null);
    } catch (e) {
      setErro(e);
    }
  }

  useEffect(() => {
    carregar();

    const sairFila = fila.assinar((e) => {
      if (e.relatorioId !== id) return;
      if (e.tipo === "confirmado") {
        confirmados.current++;
        if (e.op.idLocal && e.dados) {
          setRelatorio((r) => r && { ...r, pecas: confirmarNaLista(r.pecas, e.op.idLocal, e.dados), horas: confirmarNaLista(r.horas, e.op.idLocal, e.dados) });
        }
      } else if (e.tipo === "nao_editavel") {
        avisar(`${e.erro.message} ${e.descartadas.length} alteração(ões) não foram salvas.`, "erro");
        carregar();
      } else if (e.tipo === "descartado") {
        // Volta ao que está no servidor, mais o que ainda está na fila.
        avisar(`Não foi possível salvar: ${e.erro.message}`, "erro");
        carregar();
      }
    });

    const sairFotos = filaFotos.assinar((e) => {
      if (e.relatorioId !== id) return;
      if (e.tipo === "enviada") {
        setRelatorio((r) => r && (r.fotos.some((f) => f.id === e.foto.id) ? r : { ...r, fotos: [...r.fotos, e.foto] }));
      }
      if (e.tipo === "nao_editavel") {
        avisar(e.erro.message, "erro");
        carregar();
      }
    });

    // Outro tablet pode ter mexido: ao voltar para o app, busca de novo.
    const aoVoltar = () => document.visibilityState === "visible" && carregar();
    document.addEventListener("visibilitychange", aoVoltar);

    return () => {
      sairFila();
      sairFotos();
      document.removeEventListener("visibilitychange", aoVoltar);
    };
  }, [id]);

  if (erro && !relatorio) return html`<div class="tela"><${Cabecalho} titulo="Relatório" voltar="#/" /><${ErroCarga} erro=${erro} tentarDeNovo=${carregar} /></div>`;
  if (!relatorio) return html`<div class="tela"><${Cabecalho} titulo="Relatório" voltar="#/" /><${Carregando} /></div>`;

  const editavel = relatorio.status === "em_andamento";
  /**
   * Toda alteração das abas passa por aqui: aparece na hora e entra na fila
   * em nome do técnico atual. { metodo, caminho, corpo?, idLocal?, meta? }
   */
  const salvar = (alteracao) => {
    const comTecnico = { ...alteracao, tecnicoId: tecnico.id };
    setRelatorio((r) => aplicarAlteracao(r, comTecnico, idDoServidor));
    fila.adicionar(id, comTecnico);
  };
  const props = { relatorio, editavel, salvar, tecnico, recarregar: carregar };
  const faltam = faltandoLocal(relatorio).length;

  return html`<div class="tela tela-relatorio">
    <${Cabecalho} titulo=${`OS ${relatorio.numero_os}`} voltar="#/">
      ${editavel && html`<${IndicadorSalvamento} relatorioId=${id} />`}
    <//>
    <p class="relatorio-sub">
      ${relatorio.cliente_nome}${pode("ver_historico") && html` · <a href=${`#/equipamento/${relatorio.equipamento_id}/historico`}>Histórico deste equipamento</a>`}
    </p>
    ${!editavel &&
    html`<p class="faixa-leitura" role="status">
      ${ROTULO_STATUS[relatorio.status]}${relatorio.enviado_por_nome ? ` por ${relatorio.enviado_por_nome}` : ""}${relatorio.enviado_em ? ` em ${dataHora(relatorio.enviado_em)}` : ""}. Só leitura.
    </p>`}
    <nav class="abas" aria-label="Partes do relatório">
      ${ABAS.map(
        ([chave, rotulo]) => html`<a key=${chave} class=${`aba ${aba === chave ? "aba-atual" : ""}`} aria-current=${aba === chave ? "page" : undefined} href=${caminhoRelatorio(id, chave)}>
          ${rotulo}${chave === "enviar" && editavel && faltam > 0 && html` <span class="selo">${faltam}</span>`}
        </a>`
      )}
    </nav>
    <main class="aba-conteudo">
      ${aba === "identificacao" && html`<${AbaIdentificacao} ...${props} />`}
      ${aba === "checklist" && html`<${AbaChecklist} ...${props} />`}
      ${aba === "fotos" && html`<${AbaFotos} ...${props} />`}
      ${aba === "pecas" && html`<${AbaPecasHoras} ...${props} />`}
      ${aba === "enviar" && html`<${AbaEnviar} ...${props} />`}
    </main>
  </div>`;
}
