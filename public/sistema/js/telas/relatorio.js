/**
 * telas/relatorio.js | O relatório aberto no tablet: cabeçalho com o
 * indicador de salvamento, abas e a ligação com as filas. Cada alteração
 * aparece na hora (otimista) e vai para a fila; a fila avisa quando o
 * servidor confirma, descarta ou recusa (relatório já enviado).
 */
import { html, useState, useEffect, useRef } from "../preact.js";
import { api, fila, filaFotos, avisar } from "../servicos.js";
import { dataHora, ROTULO_STATUS } from "../formato.js";
import { caminhoRelatorio } from "../rotas.js";
import { faltandoLocal } from "../relatorio-local.js";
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

/** Troca o registro criado com id_local pelo que o servidor devolveu. */
const confirmarNaLista = (lista, idLocal, dados) => lista.map((x) => (x.idLocal === idLocal ? { ...dados, idLocal } : x));

export function TelaRelatorio({ id, aba, tecnico }) {
  const [relatorio, setRelatorio] = useState(null);
  const [erro, setErro] = useState(null);
  const recarregarDepois = useRef(false);

  async function carregar() {
    try {
      setRelatorio(await api.get(`/api/relatorios/${id}`));
      setErro(null);
    } catch (e) {
      setErro(e);
    }
  }

  useEffect(() => {
    // Alterações de antes (app fechado sem rede) ainda subindo: o que vem do
    // servidor agora está atrasado; recarrega quando a fila esvaziar.
    if (fila.pendentes(id) > 0) recarregarDepois.current = true;
    carregar();

    const sairFila = fila.assinar((e) => {
      if (e.relatorioId !== id) return;
      if (e.tipo === "confirmado" && e.op.idLocal && e.dados) {
        setRelatorio((r) => r && { ...r, pecas: confirmarNaLista(r.pecas, e.op.idLocal, e.dados), horas: confirmarNaLista(r.horas, e.op.idLocal, e.dados) });
      } else if (e.tipo === "nao_editavel") {
        avisar(`${e.erro.message} ${e.descartadas.length} alteração(ões) não foram salvas.`, "erro");
        carregar();
      } else if (e.tipo === "descartado") {
        avisar(`Não foi possível salvar: ${e.erro.message}`, "erro");
        recarregarDepois.current = true;
      }
      // Depois de um descarte, volta ao que está no servidor quando a fila esvaziar.
      if (recarregarDepois.current && fila.pendentes(id) === 0) {
        recarregarDepois.current = false;
        carregar();
      }
    });

    const sairFotos = filaFotos.assinar((e) => {
      if (e.relatorioId !== id) return;
      if (e.tipo === "enviada") setRelatorio((r) => r && { ...r, fotos: [...r.fotos, e.foto] });
      if (e.tipo === "nao_editavel") {
        avisar(e.erro.message, "erro");
        carregar();
      }
    });

    // Outro tablet pode ter mexido: ao voltar para o app, busca de novo
    // (só sem alterações pendentes, para não apagar o que ainda não subiu).
    const aoVoltar = () => document.visibilityState === "visible" && fila.pendentes(id) === 0 && carregar();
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
  /** Enfileira uma alteração deste relatório em nome do técnico atual. */
  const salvar = (alteracao) => fila.adicionar(id, { ...alteracao, tecnicoId: tecnico.id });
  const props = { relatorio, editavel, salvar, alterar: setRelatorio, tecnico, recarregar: carregar };
  const faltam = faltandoLocal(relatorio).length;

  return html`<div class="tela tela-relatorio">
    <${Cabecalho} titulo=${`OS ${relatorio.numero_os}`} voltar="#/">
      ${editavel && html`<${IndicadorSalvamento} relatorioId=${id} />`}
    <//>
    <p class="relatorio-sub">
      ${`${relatorio.cliente_nome} · `}<a href=${`#/equipamento/${relatorio.equipamento_id}/historico`}>Histórico deste equipamento</a>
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
