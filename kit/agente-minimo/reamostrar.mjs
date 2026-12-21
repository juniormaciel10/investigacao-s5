// Reamostragem de prefixo: reenvia o mesmo começo de conversa várias vezes e conta a forma da saída.
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { lerTrajetoria, paraChat, paraResponses, motivoDePrefixoInvalido } from './trajetoria.mjs';
import { pedirUmaVez, chaveParaBase, ErroDePedido } from './respostas.mjs';
import { custo } from '../analise/custo.mjs';
import { wilson } from '../analise/estatistica.mjs';

export const FORMAS = ['so-chamada', 'mensagem-e-chamada', 'so-mensagem', 'vazia', 'erro'];
const TAMANHO_DO_TEXTO = 500;

const AJUDA = `Reamostragem de prefixo: reenvia o mesmo prefixo de uma trajetória e conta a forma da saída.

Uso:
  node agente-minimo/reamostrar.mjs --config <arquivo.json> [--saida <arquivo.jsonl>] [--base-url <url>]
  node agente-minimo/reamostrar.mjs --pontos <trajetoria.jsonl>

Opções:
  --config <arquivo>  JSON com { trajetoria, ponto, bracos, n, modelo, esforco, baseUrl }
  --saida <arquivo>   grava uma linha JSON por reenvio e, no fim, a linha do resumo
  --base-url <url>    base da API (vale por cima da configuração)
  --pontos <arquivo>  lista os pontos de uma trajetória que servem de prefixo, sem enviar nada
  --ajuda             mostra este texto

Configuração:
  trajetoria  caminho de um trajetoria.jsonl gravado pelo agente mínimo
  ponto       índice (a partir de 0) do último item do prefixo: um "resultado" ou um "usuario"
  bracos      [ { "nome", "api": "chat"|"responses", "raciocinio": "devolver"|"omitir",
                  "contextoRaciocinio": "all_turns"|"current_turn" } ]
  n           reenvios por braço
  opcionais   fluxo (padrão true), maxSaida, repeticoes (padrão 2), pausaMs, orcamento (reais)

Nenhuma ferramenta é executada. Formas: ${FORMAS.join(', ')}.
A chave da API é lida da variável de ambiente MARITACA_API_KEY.
Código de saída: 0 quando todos os reenvios foram feitos, 4 se parou pelo orçamento, 2 em erro de uso, 1 em outro erro.
`;

const esperar = (ms) => new Promise((resolver) => setTimeout(resolver, ms));

/** Forma de uma resposta: só chamada, mensagem e chamada, só mensagem ou vazia. */
export function formaDaSaida(resposta) {
  const temTexto = String(resposta?.texto ?? '').trim() !== '';
  const temChamada = Array.isArray(resposta?.chamadas) && resposta.chamadas.length > 0;
  if (temChamada) return temTexto ? 'mensagem-e-chamada' : 'so-chamada';
  return temTexto ? 'so-mensagem' : 'vazia';
}

/**
 * Lista os pontos de uma trajetória que servem de prefixo.
 * Devolve [{ ponto, tipo, resumo }], com o índice do item e o começo do texto dele.
 */
export function listarPontos(itens) {
  const pontos = [];
  itens.forEach((item, ponto) => {
    if (item?.tipo !== 'resultado' && item?.tipo !== 'usuario') return;
    if (motivoDePrefixoInvalido(itens.slice(0, ponto + 1)) !== null) return;
    pontos.push({ ponto, tipo: item.tipo, resumo: String(item.texto ?? '').replace(/\s+/g, ' ').slice(0, 80) });
  });
  return pontos;
}

function conferirBracos(bracos) {
  if (!Array.isArray(bracos) || bracos.length === 0) throw new RangeError('reamostrar pede pelo menos um braço.');
  const nomes = new Set();
  return bracos.map((b, i) => {
    const braco = { raciocinio: 'devolver', ...b };
    if (typeof braco.nome !== 'string' || braco.nome === '') throw new RangeError(`reamostrar: o braço ${i + 1} não tem nome.`);
    if (nomes.has(braco.nome)) throw new RangeError(`reamostrar: nome de braço repetido: "${braco.nome}".`);
    nomes.add(braco.nome);
    if (braco.api !== 'chat' && braco.api !== 'responses') throw new RangeError(`reamostrar: o braço "${braco.nome}" pede api "chat" ou "responses".`);
    if (braco.raciocinio !== 'devolver' && braco.raciocinio !== 'omitir') throw new RangeError(`reamostrar: o braço "${braco.nome}" pede raciocinio "devolver" ou "omitir".`);
    if (braco.contextoRaciocinio !== undefined && braco.api !== 'responses') throw new RangeError(`reamostrar: contextoRaciocinio só vale na Responses (braço "${braco.nome}").`);
    return braco;
  });
}

/**
 * Reenvia um prefixo de trajetória.
 * Entrada: { trajetoria, ponto, bracos, n, modelo, esforco, baseUrl } e, opcionais,
 * fluxo (padrão true), maxSaida, ferramentas (senão valem as da trajetória), extras,
 * repeticoes (novas tentativas em erro passageiro; padrão 2), esperaRepeticaoMs, pausaMs
 * (pausa entre reenvios), prazoMs (por pedido), orcamento (reais; para antes de passar),
 * saida (arquivo que recebe uma linha JSON por reenvio e a linha do resumo).
 * trajetoria é o caminho de um trajetoria.jsonl ou a lista de itens. ponto é o índice do
 * último item do prefixo, que tem de ser um resultado ou uma mensagem do usuário.
 * Os braços são reenviados em rodízio: uma vez cada, depois de novo, até n vezes.
 * Nenhuma ferramenta é executada.
 * Devolve { ponto, itensNoPrefixo, linhas, resumo, parou }.
 * Cada linha: { braco, i, forma, finishReason, finishReasonBruto, uso, idResposta, idPedido,
 *   texto (até 500 caracteres), chamadas: [nomes], erro, quando, duracaoMs }.
 * resumo: um por braço, { braco, api, raciocinio, contextoRaciocinio, n, formas, soMensagem,
 *   uso, custoEstimado }; soMensagem é a contagem de "so-mensagem" sobre os reenvios sem erro,
 *   com intervalo de 95%.
 */
export async function reamostrar(entrada = {}) {
  const {
    trajetoria, ponto, n, modelo, esforco, baseUrl, fluxo = true, maxSaida, ferramentas, extras,
    repeticoes = 2, esperaRepeticaoMs = 1000, pausaMs = 0, prazoMs = 600000, orcamento, saida,
  } = entrada;
  const itens = typeof trajetoria === 'string' ? lerTrajetoria(trajetoria) : trajetoria;
  if (!Array.isArray(itens)) throw new TypeError('reamostrar pede a trajetória: um caminho ou a lista de itens.');
  if (!Number.isInteger(ponto) || ponto < 0 || ponto >= itens.length) throw new RangeError('reamostrar: ponto fora da trajetória.');
  if (!Number.isInteger(n) || n < 1) throw new RangeError('reamostrar: n tem de ser um inteiro maior que zero.');
  if (typeof modelo !== 'string' || modelo === '') throw new TypeError('reamostrar pede o modelo.');
  const bracos = conferirBracos(entrada.bracos);
  const prefixo = itens.slice(0, ponto + 1);
  const motivo = motivoDePrefixoInvalido(prefixo);
  if (motivo) throw new RangeError(`reamostrar: ponto inválido: ${motivo}.`);
  const chave = chaveParaBase(baseUrl);

  const corpos = new Map();
  for (const b of bracos) {
    const comuns = { raciocinio: b.raciocinio, modelo, esforco, ferramentas, fluxo, maxSaida, extras };
    corpos.set(b.nome, b.api === 'chat' ? paraChat(prefixo, comuns) : paraResponses(prefixo, { ...comuns, contextoRaciocinio: b.contextoRaciocinio }));
  }

  if (saida) {
    fs.mkdirSync(path.dirname(path.resolve(saida)), { recursive: true });
    fs.writeFileSync(saida, '');
  }
  const gravar = (objeto) => {
    if (saida) fs.appendFileSync(saida, JSON.stringify(objeto) + '\n');
  };

  async function pedir(braco) {
    for (let tentativa = 0; ; tentativa++) {
      try {
        return await pedirUmaVez({ api: braco.api, baseUrl, chave, corpo: corpos.get(braco.nome), prazoMs });
      } catch (erro) {
        if (!(erro instanceof ErroDePedido) || !erro.repetivel || tentativa >= repeticoes) throw erro;
        await esperar(erro.esperaMs ?? esperaRepeticaoMs * 2 ** tentativa);
      }
    }
  }

  const linhas = [];
  let gasto = 0;
  let comCusto = 0;
  let parou = null;
  rodizio: for (let i = 1; i <= n; i++) {
    for (const braco of bracos) {
      if (Number.isFinite(orcamento)) {
        const previsto = comCusto > 0 ? gasto / comCusto : 0;
        if (gasto + previsto > orcamento) {
          parou = `orçamento: gasto de R$ ${gasto.toFixed(4)} mais um reenvio previsto de R$ ${previsto.toFixed(4)} passa do teto de R$ ${orcamento.toFixed(4)}`;
          break rodizio;
        }
      }
      if (pausaMs > 0 && linhas.length > 0) await esperar(pausaMs);
      const quando = new Date().toISOString();
      const t0 = Date.now();
      let linha;
      try {
        const r = await pedir(braco);
        linha = {
          braco: braco.nome, i, forma: formaDaSaida(r.resposta), finishReason: r.resposta.finishReason,
          finishReasonBruto: r.resposta.finishReasonBruto, uso: r.resposta.uso, idResposta: r.resposta.idResposta,
          idPedido: r.idPedido, texto: r.resposta.texto.slice(0, TAMANHO_DO_TEXTO), chamadas: r.resposta.chamadas.map((c) => c.nome),
          erro: null, quando, duracaoMs: Date.now() - t0,
        };
        if (r.resposta.uso) {
          try {
            gasto += custo({ modelo, uso: r.resposta.uso, quando });
            comCusto += 1;
          } catch {
            // Modelo sem preço na tabela: o reenvio fica sem custo estimado.
          }
        }
      } catch (erro) {
        const mensagem = erro instanceof ErroDePedido ? (erro.message.startsWith(`${erro.tipo}:`) || erro.message.startsWith('http-') ? erro.message : `${erro.tipo}: ${erro.message}`) : `erro: ${erro?.message ?? 'falha'}`;
        linha = {
          braco: braco.nome, i, forma: 'erro', finishReason: null, finishReasonBruto: null, uso: null, idResposta: null,
          idPedido: erro?.idPedido ?? null, texto: '', chamadas: [], erro: mensagem, quando, duracaoMs: Date.now() - t0,
        };
      }
      linhas.push(linha);
      gravar(linha);
    }
  }

  const resumo = bracos.map((b) => {
    const dele = linhas.filter((l) => l.braco === b.nome);
    const formas = Object.fromEntries(FORMAS.map((f) => [f, dele.filter((l) => l.forma === f).length]));
    const uso = { entrada: 0, cache: 0, saida: 0, raciocinio: 0 };
    let custoEstimado = 0;
    for (const l of dele) {
      if (!l.uso) continue;
      for (const campo of Object.keys(uso)) uso[campo] += l.uso[campo] ?? 0;
      if (custoEstimado !== null) {
        try {
          custoEstimado += custo({ modelo, uso: l.uso, quando: l.quando });
        } catch {
          custoEstimado = null;
        }
      }
    }
    const validos = dele.length - formas.erro;
    const w = wilson(formas['so-mensagem'], validos);
    return {
      braco: b.nome, api: b.api, raciocinio: b.raciocinio, contextoRaciocinio: b.contextoRaciocinio ?? null,
      n: dele.length, formas, soMensagem: { k: w.k, n: w.n, fracao: w.p, inferior: w.inferior, superior: w.superior },
      uso, custoEstimado,
    };
  });
  gravar({ resumo, ponto, itensNoPrefixo: prefixo.length, parou });
  return { ponto, itensNoPrefixo: prefixo.length, linhas, resumo, parou };
}

/** Linha de comando. Devolve o código de saída. */
export async function executarLinhaDeComando(argumentos, { saida = process.stdout, erro = process.stderr } = {}) {
  if (argumentos.includes('--ajuda') || argumentos.includes('-h')) {
    saida.write(AJUDA);
    return 0;
  }
  const lidas = {};
  for (let i = 0; i < argumentos.length; i++) {
    const nome = argumentos[i];
    if (['--config', '--saida', '--base-url', '--pontos'].includes(nome) && i + 1 < argumentos.length) lidas[nome.slice(2)] = argumentos[++i];
    else {
      erro.write(`Opção desconhecida ou sem valor: ${nome}\nUse --ajuda para ver as opções.\n`);
      return 2;
    }
  }
  try {
    if (lidas.pontos) {
      for (const p of listarPontos(lerTrajetoria(lidas.pontos))) saida.write(JSON.stringify(p) + '\n');
      return 0;
    }
    if (!lidas.config) {
      erro.write('Falta a opção --config.\nUse --ajuda para ver as opções.\n');
      return 2;
    }
    const config = JSON.parse(fs.readFileSync(lidas.config, 'utf8'));
    if (typeof config.trajetoria === 'string' && !path.isAbsolute(config.trajetoria)) {
      config.trajetoria = path.resolve(path.dirname(lidas.config), config.trajetoria);
    }
    if (lidas['base-url']) config.baseUrl = lidas['base-url'];
    if (lidas.saida) config.saida = lidas.saida;
    const r = await reamostrar(config);
    for (const linha of r.linhas) saida.write(JSON.stringify(linha) + '\n');
    saida.write(JSON.stringify({ resumo: r.resumo, ponto: r.ponto, itensNoPrefixo: r.itensNoPrefixo, parou: r.parou }) + '\n');
    return r.parou ? 4 : 0;
  } catch (e) {
    erro.write(`Erro: ${e.message}\n`);
    return e instanceof RangeError || e instanceof TypeError || e instanceof SyntaxError ? 2 : 1;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.exitCode = await executarLinhaDeComando(process.argv.slice(2));
}
