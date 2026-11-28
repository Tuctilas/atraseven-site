/**
 * telas/novo.js | Novo relatório em 3 passos: cliente → equipamento →
 * OS e defeito. Esta tela fala direto com a API (precisa do id para abrir
 * o relatório); a fila é só para o preenchimento.
 */
import { html, useState, useEffect, useMemo } from "../preact.js";
import { api, novoIdLocal } from "../servicos.js";
import { query } from "../api.js";
import { nomeEquipamento, ROTULO_STATUS } from "../formato.js";
import { caminhoRelatorio } from "../rotas.js";
import { pode } from "../permissoes.js";
import { useCarga, Cabecalho, Carregando, ErroCarga, irPara, textoErro } from "../componentes.js";

export function TelaNovo() {
  const [cliente, setCliente] = useState(null);
  const [equipamento, setEquipamento] = useState(null);

  // Um id_local por equipamento escolhido, gerado uma vez: tocar em "Criar"
  // de novo, ou voltar e avançar com o mesmo equipamento, não duplica o
  // relatório se a primeira tentativa chegou ao servidor sem resposta.
  const idLocal = useMemo(() => novoIdLocal(), [equipamento?.id]);

  const passo = !cliente ? 1 : !equipamento ? 2 : 3;
  const voltar = () => (passo === 3 ? setEquipamento(null) : passo === 2 ? setCliente(null) : irPara("#/"));

  return html`<div class="tela">
    <${Cabecalho} titulo="Novo relatório">
      <button class="botao botao-pequeno" onClick=${voltar}>Voltar</button>
    <//>
    <ol class="passos">
      <li class=${passo === 1 ? "atual" : ""}>Cliente</li>
      <li class=${passo === 2 ? "atual" : ""}>Equipamento</li>
      <li class=${passo === 3 ? "atual" : ""}>OS e defeito</li>
    </ol>
    ${passo > 1 && html`<p class="escolhido">Cliente: <b>${cliente.nome}</b></p>`}
    ${passo > 2 && html`<p class="escolhido">Equipamento: <b>${nomeEquipamento(equipamento)}</b></p>`}
    ${passo === 1 && html`<${PassoCliente} aoEscolher=${setCliente} />`}
    ${passo === 2 && html`<${PassoEquipamento} cliente=${cliente} aoEscolher=${setEquipamento} />`}
    ${passo === 3 && html`<${PassoOs} equipamento=${equipamento} idLocal=${idLocal} />`}
  </div>`;
}

function PassoCliente({ aoEscolher }) {
  const [busca, setBusca] = useState("");
  const [termo, setTermo] = useState("");
  const [novo, setNovo] = useState(false);

  // Espera o técnico parar de digitar antes de buscar.
  useEffect(() => {
    const t = setTimeout(() => setTermo(busca.trim()), 300);
    return () => clearTimeout(t);
  }, [busca]);

  const { dados, erro, carregando, recarregar } = useCarga(() => api.get(`/api/clientes${query({ q: termo })}`), [termo]);

  if (novo) return html`<${FormCliente} nomeInicial=${busca} aoCriar=${aoEscolher} aoCancelar=${() => setNovo(false)} />`;

  return html`<section>
    <input class="entrada" type="search" placeholder="Buscar cliente por nome, cidade ou CNPJ" value=${busca} onInput=${(e) => setBusca(e.currentTarget.value)} />
    ${pode("cadastrar_clientes")
      ? html`<button class="botao botao-largo" onClick=${() => setNovo(true)}>+ Novo cliente</button>`
      : html`<p class="dica">Cliente novo? Peça ao escritório para cadastrar.</p>`}
    ${erro && html`<${ErroCarga} erro=${erro} tentarDeNovo=${recarregar} />`}
    ${carregando && !dados && html`<${Carregando} />`}
    <ul class="lista-escolha">
      ${dados?.clientes.map(
        (c) => html`<li key=${c.id}><button class="item-escolha" onClick=${() => aoEscolher(c)}>
          <b>${c.nome}</b>${c.cidade && html`<span>${c.cidade}</span>`}
        </button></li>`
      )}
    </ul>
    ${dados && dados.total > dados.clientes.length && html`<p class="dica">Mostrando ${dados.clientes.length} de ${dados.total}. Digite mais para filtrar.</p>`}
    ${dados && dados.total === 0 && html`<p class="vazio">Nenhum cliente encontrado.</p>`}
  </section>`;
}

function FormCliente({ nomeInicial, aoCriar, aoCancelar }) {
  const [v, setV] = useState({ nome: nomeInicial, cidade: "", cnpj: "", contato: "" });
  const [erro, setErro] = useState(null);
  const [enviando, setEnviando] = useState(false);
  const campo = (nome) => (e) => setV({ ...v, [nome]: e.currentTarget.value });

  async function criar(e) {
    e.preventDefault();
    setEnviando(true);
    setErro(null);
    try {
      aoCriar(await api.post("/api/clientes", v));
    } catch (er) {
      setErro(textoErro(er));
      setEnviando(false);
    }
  }

  return html`<form class="formulario" onSubmit=${criar}>
    <h2 class="subtitulo">Novo cliente</h2>
    <label class="campo"><span class="campo-rotulo">Nome *</span><input class="entrada" required maxlength="120" value=${v.nome} onInput=${campo("nome")} /></label>
    <label class="campo"><span class="campo-rotulo">Cidade</span><input class="entrada" maxlength="80" value=${v.cidade} onInput=${campo("cidade")} /></label>
    <label class="campo"><span class="campo-rotulo">CNPJ</span><input class="entrada" inputmode="numeric" maxlength="20" value=${v.cnpj} onInput=${campo("cnpj")} /></label>
    <label class="campo"><span class="campo-rotulo">Contato</span><input class="entrada" maxlength="200" value=${v.contato} onInput=${campo("contato")} /></label>
    ${erro && html`<p class="erro" role="alert">${erro}</p>`}
    <div class="acoes">
      <button type="button" class="botao" onClick=${aoCancelar}>Cancelar</button>
      <button class="botao botao-principal" disabled=${enviando}>${enviando ? "Salvando…" : "Cadastrar cliente"}</button>
    </div>
  </form>`;
}

function PassoEquipamento({ cliente, aoEscolher }) {
  const [novo, setNovo] = useState(false);
  const { dados, erro, carregando, recarregar } = useCarga(() => api.get(`/api/equipamentos${query({ cliente_id: cliente.id })}`), [cliente.id]);

  if (novo) return html`<${FormEquipamento} cliente=${cliente} aoCriar=${aoEscolher} aoCancelar=${() => setNovo(false)} />`;

  return html`<section>
    ${pode("cadastrar_equipamentos")
      ? html`<button class="botao botao-largo" onClick=${() => setNovo(true)}>+ Novo equipamento</button>`
      : html`<p class="dica">Equipamento novo? Peça ao escritório para cadastrar.</p>`}
    ${erro && html`<${ErroCarga} erro=${erro} tentarDeNovo=${recarregar} />`}
    ${carregando && !dados && html`<${Carregando} />`}
    ${dados && dados.length === 0 && html`<p class="vazio">Este cliente ainda não tem equipamentos.</p>`}
    <ul class="lista-escolha">
      ${dados?.map(
        (e) => html`<li key=${e.id}><button class="item-escolha" onClick=${() => aoEscolher(e)}>
          <b>${nomeEquipamento(e)}</b><span>${e.tipo_nome}</span>
        </button></li>`
      )}
    </ul>
  </section>`;
}

function FormEquipamento({ cliente, aoCriar, aoCancelar }) {
  const tipos = useCarga(() => api.get("/api/tipos"), []);
  const [v, setV] = useState({ tipo_id: null, fabricante: "", modelo: "", numero_serie: "", tag: "" });
  const [erro, setErro] = useState(null);
  const [enviando, setEnviando] = useState(false);
  const campo = (nome) => (e) => setV({ ...v, [nome]: e.currentTarget.value });

  async function criar(e) {
    e.preventDefault();
    if (!v.tipo_id) return setErro("Escolha o tipo de redutor.");
    setEnviando(true);
    setErro(null);
    try {
      aoCriar(await api.post("/api/equipamentos", { ...v, cliente_id: cliente.id }));
    } catch (er) {
      setErro(textoErro(er));
      setEnviando(false);
    }
  }

  return html`<form class="formulario" onSubmit=${criar}>
    <h2 class="subtitulo">Novo equipamento</h2>
    <p class="campo-rotulo">Tipo de redutor *</p>
    ${tipos.erro && html`<${ErroCarga} erro=${tipos.erro} tentarDeNovo=${tipos.recarregar} />`}
    <div class="grade-nomes">
      ${tipos.dados?.map(
        (t) => html`<button key=${t.id} type="button" class=${`escolha ${v.tipo_id === t.id ? "escolhida" : ""}`} aria-pressed=${v.tipo_id === t.id} onClick=${() => setV({ ...v, tipo_id: t.id })}>${t.nome}</button>`
      )}
    </div>
    <label class="campo"><span class="campo-rotulo">Fabricante</span><input class="entrada" maxlength="80" value=${v.fabricante} onInput=${campo("fabricante")} /></label>
    <label class="campo"><span class="campo-rotulo">Modelo</span><input class="entrada" maxlength="80" value=${v.modelo} onInput=${campo("modelo")} /></label>
    <label class="campo"><span class="campo-rotulo">Nº de série</span><input class="entrada" maxlength="80" value=${v.numero_serie} onInput=${campo("numero_serie")} /></label>
    <label class="campo"><span class="campo-rotulo">TAG</span><input class="entrada" maxlength="80" value=${v.tag} onInput=${campo("tag")} /></label>
    ${erro && html`<p class="erro" role="alert">${erro}</p>`}
    <div class="acoes">
      <button type="button" class="botao" onClick=${aoCancelar}>Cancelar</button>
      <button class="botao botao-principal" disabled=${enviando}>${enviando ? "Salvando…" : "Cadastrar equipamento"}</button>
    </div>
  </form>`;
}

function PassoOs({ equipamento, idLocal }) {
  const [os, setOs] = useState("");
  const [defeito, setDefeito] = useState("");
  const [repetidos, setRepetidos] = useState([]);
  const [erro, setErro] = useState(null);
  const [enviando, setEnviando] = useState(false);

  // Nº da OS não é único: só avisa se já existe relatório com ela.
  async function conferirOs() {
    const numero = os.trim();
    if (!numero) return setRepetidos([]);
    try {
      setRepetidos((await api.get(`/api/relatorios${query({ os: numero })}`)).relatorios);
    } catch {
      setRepetidos([]);
    }
  }

  async function criar(e) {
    e.preventDefault();
    setEnviando(true);
    setErro(null);
    try {
      const r = await api.post("/api/relatorios", { equipamento_id: equipamento.id, numero_os: os, defeito_relatado: defeito, id_local: idLocal });
      irPara(caminhoRelatorio(r.id));
    } catch (er) {
      setErro(textoErro(er));
      setEnviando(false);
    }
  }

  return html`<form class="formulario" onSubmit=${criar}>
    <label class="campo"><span class="campo-rotulo">Nº da OS *</span>
      <input class="entrada" required maxlength="30" value=${os} onInput=${(e) => setOs(e.currentTarget.value)} onBlur=${conferirOs} />
    </label>
    ${repetidos.length > 0 &&
    html`<div class="alerta">
      <p>Já existe relatório com esta OS. Você pode continuar mesmo assim.</p>
      <ul>${repetidos.map((r) => html`<li key=${r.id}><a href=${caminhoRelatorio(r.id)}>OS ${r.numero_os} · ${r.cliente_nome} · ${ROTULO_STATUS[r.status]}</a></li>`)}</ul>
    </div>`}
    <label class="campo"><span class="campo-rotulo">Defeito relatado</span>
      <textarea class="entrada" rows="4" maxlength="2000" value=${defeito} onInput=${(e) => setDefeito(e.currentTarget.value)}></textarea>
    </label>
    ${erro && html`<p class="erro" role="alert">${erro}</p>`}
    <button class="botao botao-principal botao-largo" disabled=${enviando}>${enviando ? "Criando…" : "Criar relatório"}</button>
  </form>`;
}
