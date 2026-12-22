// Ligação das ferramentas de uma tarefa ao Pi: a configuração lida do ambiente e as definições no formato
// que a extensão registra. Tudo aqui roda sem o Pi; a extensão só chama definicoesParaOPi e registra o que vier.
import { TAREFAS } from '../../tarefas/registro.mjs';
import { montarFerramentasDaTarefa } from '../../tarefas/ferramentas.mjs';

export const VARIAVEIS = Object.freeze({
  nome: 'KIT_TAREFA_NOME',
  pasta: 'KIT_TAREFA_PASTA',
  gabarito: 'KIT_TAREFA_GABARITO',
  estado: 'KIT_TAREFA_ESTADO',
  registro: 'KIT_TAREFA_REGISTRO',
});

/** Nomes das ferramentas nativas do Pi, que uma ferramenta de tarefa não pode repetir. */
export const NATIVAS_DO_PI = Object.freeze(['read', 'write', 'edit', 'ls', 'grep', 'find', 'bash', 'powershell']);

/**
 * Confere a opção `tarefa` do motor e devolve { nome, gabarito, estado, registro }.
 * nome: a entrada do registro de tarefas. gabarito e estado: caminhos de arquivo. registro: caminho ou null.
 */
export function conferirTarefa(tarefa) {
  if (tarefa === null || typeof tarefa !== 'object' || Array.isArray(tarefa)) {
    throw new TypeError('`tarefa` precisa ser um objeto { nome, gabarito, estado, registro }.');
  }
  const desconhecidos = Object.keys(tarefa).filter((campo) => !['nome', 'gabarito', 'estado', 'registro'].includes(campo));
  if (desconhecidos.length > 0) throw new RangeError(`\`tarefa\`: campo desconhecido: ${desconhecidos.join(', ')}.`);
  for (const campo of ['nome', 'gabarito', 'estado']) {
    if (typeof tarefa[campo] !== 'string' || tarefa[campo] === '') throw new TypeError(`\`tarefa.${campo}\` precisa ser um texto.`);
  }
  const registro = tarefa.registro ?? null;
  if (registro !== null && (typeof registro !== 'string' || registro === '')) throw new TypeError('`tarefa.registro` precisa ser um caminho.');
  return { nome: tarefa.nome, gabarito: tarefa.gabarito, estado: tarefa.estado, registro };
}

/**
 * Variáveis de ambiente que levam a tarefa à extensão.
 * Entrada: { nome, pasta, gabarito, estado, registro }; registro é opcional.
 */
export function variaveisDaTarefa({ nome, pasta, gabarito, estado, registro }) {
  const variaveis = {
    [VARIAVEIS.nome]: String(nome),
    [VARIAVEIS.pasta]: String(pasta),
    [VARIAVEIS.gabarito]: String(gabarito),
    [VARIAVEIS.estado]: String(estado),
  };
  if (registro) variaveis[VARIAVEIS.registro] = String(registro);
  return variaveis;
}

/**
 * Lê a tarefa das variáveis de ambiente KIT_TAREFA_*.
 * Devolve { nome, pasta, gabarito, estado, registro }, com registro em null quando não vem.
 * Devolve null se falta o nome, a pasta, o gabarito ou o estado: sem eles não há ferramenta a ligar.
 */
export function lerConfiguracao(ambiente = process.env) {
  const valor = (nome) => {
    const v = ambiente[nome];
    return typeof v === 'string' && v.trim() !== '' ? v.trim() : null;
  };
  const config = {
    nome: valor(VARIAVEIS.nome), pasta: valor(VARIAVEIS.pasta), gabarito: valor(VARIAVEIS.gabarito),
    estado: valor(VARIAVEIS.estado), registro: valor(VARIAVEIS.registro),
  };
  if (config.nome === null || config.pasta === null || config.gabarito === null || config.estado === null) return null;
  return config;
}

/**
 * Nomes das ferramentas que a tarefa entrega, sem gravar nada: serve para montar a lista de --tools
 * antes de o Pi subir. Entrada: { nome, pasta, gabarito, estado }; gabarito é o caminho do arquivo.
 * Lança erro se a tarefa não existe, se o gabarito não pode ser lido ou se a lista não serve.
 */
export function nomesDasFerramentas({ nome, pasta, gabarito, estado }, { registro = TAREFAS } = {}) {
  return montarFerramentasDaTarefa({
    registro, tarefa: nome, pasta, arquivoDoGabarito: gabarito, arquivoDeEstado: estado, reservados: NATIVAS_DO_PI,
  }).map((f) => f.nome);
}

/**
 * Monta as definições que a extensão passa a pi.registerTool, a partir das variáveis KIT_TAREFA_*.
 * Cada definição: { name, label, description, parameters, executionMode: "sequential", execute }.
 * parameters é o JSON Schema da ferramenta, como veio. executionMode "sequential" faz as chamadas de uma
 * mesma resposta rodarem uma por vez. execute devolve { content: [{ type: "text", text }], details: undefined }
 * e deixa passar o erro que a ferramenta lança, que o Pi entrega ao modelo como resultado com erro.
 * Com as variáveis ausentes, a tarefa desconhecida, a lista vazia ou qualquer falha no preparo, devolve []
 * e não grava nada no registro das chamadas. `avisar` recebe uma frase quando o preparo falha.
 */
export function definicoesParaOPi(ambiente = process.env, { registro = TAREFAS, avisar = () => {} } = {}) {
  const config = lerConfiguracao(ambiente);
  if (config === null) return [];
  let lista;
  try {
    lista = montarFerramentasDaTarefa({
      registro, tarefa: config.nome, pasta: config.pasta, arquivoDoGabarito: config.gabarito, arquivoDeEstado: config.estado,
      arquivoDeRegistro: config.registro ?? undefined, reservados: NATIVAS_DO_PI,
    });
  } catch (erro) {
    avisar(`ferramentas da tarefa: não foi possível preparar (${erro?.message ?? 'falha'}).`);
    return [];
  }
  return lista.map((f) => ({
    name: f.nome,
    label: f.nome,
    description: f.descricao,
    parameters: f.parametros,
    executionMode: 'sequential',
    async execute(_idDaChamada, argumentos) {
      const objeto = argumentos !== null && typeof argumentos === 'object' && !Array.isArray(argumentos) ? argumentos : {};
      const texto = await f.executar(objeto);
      return { content: [{ type: 'text', text: texto }], details: undefined };
    },
  }));
}
