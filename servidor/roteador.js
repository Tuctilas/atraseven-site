/**
 * roteador.js | Roteador mínimo: padrões com :parametro, testados na ordem
 * de registro. Cada rota declara os papéis que podem usá-la.
 */

export function criarRoteador() {
  const rotas = [];

  /**
   * @param {string} metodo  "GET" | "POST" | "PUT" | "PATCH" | "DELETE"
   * @param {string} padrao  ex.: "/api/relatorios/:id/itens/:item_id"
   * @param {"publico" | string[]} papeis  "publico" ou a lista de papéis aceitos:
   *   "escritorio" (todo o escritório, admin e equipe), "mod:<chave>" (quem tem
   *   o módulo: o admin e a equipe com ele marcado, ver modulos.js), "admin"
   *   (só admin) e "tablet". A rota passa se algum deles estiver na sessão.
   * @param {(ctx) => Promise<Response>} handler
   */
  function add(metodo, padrao, papeis, handler) {
    const nomes = [];
    const fonte = padrao.replace(/:(\w+)/g, (_, nome) => {
      nomes.push(nome);
      return "([^/]+)";
    });
    rotas.push({ metodo, re: new RegExp(`^${fonte}$`), nomes, papeis, handler });
  }

  function achar(metodo, caminho) {
    let caminhoExiste = false;
    for (const rota of rotas) {
      const m = caminho.match(rota.re);
      if (!m) continue;
      let params;
      try {
        params = Object.fromEntries(rota.nomes.map((nome, i) => [nome, decodeURIComponent(m[i + 1])]));
      } catch {
        continue; // parâmetro com %-encoding inválido: esta rota não casa
      }
      caminhoExiste = true;
      if (rota.metodo !== metodo) continue;
      return { rota, params };
    }
    return { rota: null, metodoErrado: caminhoExiste };
  }

  return { add, achar };
}
