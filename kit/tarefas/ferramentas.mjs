// Ferramentas próprias de uma tarefa: a conferência da lista e o preparo dela para quem liga as ferramentas ao agente.
import fs from 'node:fs';
import path from 'node:path';

/** Forma do nome de uma ferramenta de tarefa: letras minúsculas, números e sublinhado, até 40 caracteres. */
export const NOME_DE_FERRAMENTA = /^[a-z][a-z0-9_]{0,39}$/;

/**
 * Confere uma lista de ferramentas de tarefa e devolve a própria lista.
 * Cada entrada: { nome, descricao, parametros, executar }.
 *   nome: na forma de NOME_DE_FERRAMENTA. descricao: texto. parametros: JSON Schema de objeto (type "object").
 *   executar(argumentos): recebe os argumentos como objeto e devolve o texto do resultado, ou uma promessa dele.
 * reservados: nomes que não podem ser usados (as ferramentas que o agente já tem).
 * Lança TypeError quando a forma não serve e RangeError quando o nome não serve, se repete ou está reservado.
 */
export function conferirFerramentas(lista, { reservados = [] } = {}) {
  if (!Array.isArray(lista)) throw new TypeError('As ferramentas da tarefa têm de vir numa lista.');
  const proibidos = new Set(reservados);
  const vistos = new Set();
  lista.forEach((f, i) => {
    const onde = `Ferramenta ${i + 1} da tarefa`;
    if (f === null || typeof f !== 'object' || Array.isArray(f)) throw new TypeError(`${onde}: tem de ser um objeto { nome, descricao, parametros, executar }.`);
    if (typeof f.nome !== 'string') throw new TypeError(`${onde}: falta o nome em texto.`);
    if (!NOME_DE_FERRAMENTA.test(f.nome)) {
      throw new RangeError(`${onde}: o nome "${f.nome}" não serve; use letras minúsculas, números e sublinhado, começando por letra, com até 40 caracteres.`);
    }
    if (typeof f.descricao !== 'string') throw new TypeError(`Ferramenta "${f.nome}" da tarefa: a descricao tem de ser um texto.`);
    if (f.parametros === null || typeof f.parametros !== 'object' || Array.isArray(f.parametros) || f.parametros.type !== 'object') {
      throw new TypeError(`Ferramenta "${f.nome}" da tarefa: parametros tem de ser um JSON Schema de objeto, com type "object".`);
    }
    if (typeof f.executar !== 'function') throw new TypeError(`Ferramenta "${f.nome}" da tarefa: executar tem de ser uma função.`);
    if (vistos.has(f.nome)) throw new RangeError(`Ferramenta "${f.nome}" da tarefa: o nome aparece mais de uma vez.`);
    if (proibidos.has(f.nome)) throw new RangeError(`Ferramenta "${f.nome}" da tarefa: o agente já tem uma ferramenta com esse nome.`);
    vistos.add(f.nome);
  });
  return lista;
}

// Arquivos de registro que já receberam a linha "carregou" neste processo.
const jaCarregados = new Set();

// Acrescenta uma linha JSON ao arquivo de registro. Falha ao gravar não chega a quem chamou.
function anotar(arquivo, linha) {
  try {
    fs.mkdirSync(path.dirname(arquivo), { recursive: true });
    fs.appendFileSync(arquivo, JSON.stringify(linha) + '\n', 'utf8');
  } catch {
    // O registro é só anotação: sem ele, a ferramenta roda do mesmo jeito.
  }
}

/**
 * Monta as ferramentas de uma tarefa a partir de um registro de tarefas já carregado.
 * registro: o objeto TAREFAS de registro.mjs (ou outro com a mesma forma). tarefa: o nome da entrada.
 * pasta: a pasta da tarefa. gabarito: o objeto que `gerar` devolveu; sem ele, é lido de arquivoDoGabarito (JSON).
 * arquivoDeEstado: arquivo JSON, fora da pasta da tarefa, em que a ferramenta guarda o que aconteceu entre as chamadas.
 * arquivoDeRegistro: arquivo JSONL que recebe uma linha por chamada; sem ele, nada é gravado.
 * reservados: nomes que o agente já usa.
 * Devolve a lista conferida, com o `executar` de cada ferramenta embrulhado para anotar cada chamada em
 * arquivoDeRegistro: { quando, nome, erro, duracaoMs }. Os argumentos e o texto do resultado não são anotados.
 * Ao montar, uma vez por processo e por arquivo, entra antes a linha
 * { quando, evento: "carregou", ferramentas: [nomes] }.
 * Tarefa sem `ferramentas`, ou com a lista vazia, devolve [] e não grava nada.
 * Lança RangeError se a tarefa não está no registro.
 */
export function montarFerramentasDaTarefa({ registro, tarefa, pasta, gabarito, arquivoDoGabarito, arquivoDeEstado, arquivoDeRegistro, reservados = [] } = {}) {
  if (registro === null || typeof registro !== 'object') throw new TypeError('montarFerramentasDaTarefa pede o registro das tarefas.');
  if (typeof tarefa !== 'string' || !Object.hasOwn(registro, tarefa)) throw new RangeError(`Tarefa desconhecida: ${String(tarefa)}.`);
  if (typeof pasta !== 'string' || pasta === '') throw new TypeError('montarFerramentasDaTarefa pede a pasta da tarefa.');
  const entrada = registro[tarefa];
  if (typeof entrada.ferramentas !== 'function') return [];
  let lido = gabarito;
  if (lido === undefined || lido === null) {
    if (typeof arquivoDoGabarito !== 'string' || arquivoDoGabarito === '') throw new TypeError('montarFerramentasDaTarefa pede o gabarito ou o arquivo dele.');
    lido = JSON.parse(fs.readFileSync(arquivoDoGabarito, 'utf8'));
  }
  const lista = conferirFerramentas(entrada.ferramentas({ pasta, gabarito: lido, arquivoDeEstado }), { reservados });
  if (lista.length === 0) return [];

  const arquivo = typeof arquivoDeRegistro === 'string' && arquivoDeRegistro !== '' ? path.resolve(arquivoDeRegistro) : null;
  if (arquivo !== null && !jaCarregados.has(arquivo)) {
    jaCarregados.add(arquivo);
    anotar(arquivo, { quando: new Date().toISOString(), evento: 'carregou', ferramentas: lista.map((f) => f.nome) });
  }
  return lista.map((f) => ({
    nome: f.nome,
    descricao: f.descricao,
    parametros: f.parametros,
    async executar(argumentos) {
      const inicio = Date.now();
      let erro = false;
      try {
        const texto = await f.executar(argumentos);
        return typeof texto === 'string' ? texto : String(texto);
      } catch (falha) {
        erro = true;
        throw falha;
      } finally {
        if (arquivo !== null) anotar(arquivo, { quando: new Date().toISOString(), nome: f.nome, erro, duracaoMs: Date.now() - inicio });
      }
    },
  }));
}

/**
 * O mesmo que montarFerramentasDaTarefa, com o registro das tarefas do kit quando `registro` não vem.
 * O registro é carregado só na hora da chamada, porque ele importa as tarefas.
 * Devolve uma promessa da lista.
 */
export async function prepararFerramentasDaTarefa({ registro, ...resto } = {}) {
  const tarefas = registro ?? (await import('./registro.mjs')).TAREFAS;
  return montarFerramentasDaTarefa({ registro: tarefas, ...resto });
}

/**
 * Lê o arquivo de registro das chamadas e devolve { nomes, carregou, chamadas, erros }.
 * nomes: os nomes da última linha "carregou" (lista vazia sem ela). carregou: se há alguma linha "carregou".
 * chamadas: quantas chamadas foram anotadas. erros: quantas delas acabaram em erro.
 * Arquivo ausente vale como vazio; linha que não é JSON é ignorada.
 */
export function lerRegistroDasFerramentas(arquivo) {
  const resumo = { nomes: [], carregou: false, chamadas: 0, erros: 0 };
  let texto;
  try {
    texto = fs.readFileSync(arquivo, 'utf8');
  } catch {
    return resumo;
  }
  for (const bruta of texto.split('\n')) {
    if (bruta.trim() === '') continue;
    let linha;
    try {
      linha = JSON.parse(bruta);
    } catch {
      continue;
    }
    if (linha === null || typeof linha !== 'object') continue;
    if (linha.evento === 'carregou') {
      resumo.carregou = true;
      if (Array.isArray(linha.ferramentas)) resumo.nomes = linha.ferramentas.filter((nome) => typeof nome === 'string');
    } else if (typeof linha.nome === 'string') {
      resumo.chamadas += 1;
      if (linha.erro === true) resumo.erros += 1;
    }
  }
  return resumo;
}
