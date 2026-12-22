// Reenvio de pedido gravado: manda de novo o corpo exato de um pedido, várias vezes, e conta a forma da saída.
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { iniciarGravador, trocarSegredo } from '../gravador/gravador.mjs';
import { pedirUmaVez, chaveParaBase, ErroDePedido } from '../agente-minimo/respostas.mjs';
import { formaDaSaida, FORMAS } from '../agente-minimo/reamostrar.mjs';
import { custo } from '../analise/custo.mjs';
import { wilson } from '../analise/estatistica.mjs';
import { ehRotaDaResponses } from './semear.mjs';

export const BASE_PADRAO = 'https://chat.maritaca.ai/api';
const TAMANHO_DO_TEXTO = 500;
const TAMANHO_DOS_ARGUMENTOS = 300;
const TAMANHO_DO_ERRO = 400;
const TAMANHO_DO_ROTULO = 90;
const MAIS_COMUNS = 6;

const AJUDA = `Reenvio de pedido gravado: manda de novo o corpo exato de um pedido e conta a forma da saída.

Uso:
  node reenvio/reenviar.mjs --config <arquivo.json> [--base-url <url>]

Opções:
  --config <arquivo>  JSON com { id, saida, n, pontos: [ { nome, trafego, mudar } ] }
  --base-url <url>    base da API (vale por cima da configuração)
  --ajuda             mostra este texto

Configuração:
  id         nome da rodada
  saida      pasta que recebe config.json, linhas.jsonl e resumo.json
  n          reenvios por ponto
  pontos     [ { "nome", "trafego", "mudar" } ]
             trafego: arquivo JSON com "corpoPedido" e "caminho" (gravado pelo gravador, pelo
             semear.mjs ou pelo neutralizar.mjs). Caminho relativo vale a partir da pasta da configuração.
             mudar: { campo: valor } aplicado no topo do corpo; valor null apaga o campo.
  opcionais  pausaMs (padrão 1500), orcamento (reais; padrão 1), baseUrl (padrão ${BASE_PADRAO}),
             gravar (padrão true: grava o tráfego em <saida>/<ponto>/trafego), prazoMs (padrão 600000)

Os pontos vão em rodízio: um de cada, depois de novo, n vezes. Nenhuma ferramenta é executada.
Formas: ${FORMAS.join(', ')}.
A rodada para antes do pedido que começaria com o gasto acima do orçamento. Um 429 encerra a rodada.
A chave da API é lida da variável de ambiente MARITACA_API_KEY.
Código de saída: 0 rodada completa, 4 rodada parada (orçamento ou 429), 2 erro de uso, 1 outro erro.
`;

const esperar = (ms) => new Promise((resolver) => setTimeout(resolver, ms));

function ehObjeto(valor) {
  return valor !== null && typeof valor === 'object' && !Array.isArray(valor);
}

// Confere a configuração e devolve os campos com os padrões aplicados.
function conferirConfig(config) {
  if (!ehObjeto(config)) throw new TypeError('reenviar pede a configuração: um objeto.');
  const { id, saida, n, pausaMs = 1500, orcamento = 1, baseUrl = BASE_PADRAO, gravar = true, prazoMs = 600000, pontos } = config;
  if (typeof id !== 'string' || id === '') throw new RangeError('reenviar: a configuração não tem "id".');
  if (typeof saida !== 'string' || saida === '') throw new RangeError('reenviar: a configuração não tem "saida".');
  if (!Number.isInteger(n) || n < 1) throw new RangeError('reenviar: "n" tem de ser um inteiro maior que zero.');
  if (!Number.isFinite(pausaMs) || pausaMs < 0) throw new RangeError('reenviar: "pausaMs" tem de ser um número maior ou igual a zero.');
  if (!Number.isFinite(orcamento) || orcamento < 0) throw new RangeError('reenviar: "orcamento" tem de ser um número maior ou igual a zero.');
  if (!Number.isFinite(prazoMs) || prazoMs <= 0) throw new RangeError('reenviar: "prazoMs" tem de ser um número maior que zero.');
  if (typeof gravar !== 'boolean') throw new RangeError('reenviar: "gravar" tem de ser true ou false.');
  if (typeof baseUrl !== 'string' || baseUrl === '') throw new RangeError('reenviar: "baseUrl" tem de ser um texto.');
  if (!Array.isArray(pontos) || pontos.length === 0) throw new RangeError('reenviar: a configuração não tem pontos.');
  const nomes = new Set();
  pontos.forEach((p, i) => {
    if (!ehObjeto(p)) throw new RangeError(`reenviar: o ponto ${i + 1} não é um objeto.`);
    if (typeof p.nome !== 'string' || p.nome === '') throw new RangeError(`reenviar: o ponto ${i + 1} não tem nome.`);
    // O nome vira nome de pasta quando o tráfego é gravado.
    if (/[\\/:*?"<>|\u0000-\u001f]/.test(p.nome) || /^\.+$/.test(p.nome)) throw new RangeError(`reenviar: o nome de ponto "${p.nome}" não serve de nome de pasta.`);
    if (nomes.has(p.nome)) throw new RangeError(`reenviar: nome de ponto repetido: "${p.nome}".`);
    nomes.add(p.nome);
    if (typeof p.trafego !== 'string' || p.trafego === '') throw new RangeError(`reenviar: o ponto "${p.nome}" não tem "trafego".`);
    if (p.mudar !== undefined && p.mudar !== null && !ehObjeto(p.mudar)) throw new RangeError(`reenviar: "mudar" do ponto "${p.nome}" tem de ser um objeto { campo: valor }.`);
  });
  return { id, saida, n, pausaMs, orcamento, baseUrl, gravar, prazoMs, pontos };
}

// A base tem de ser https, ou http em endereço local, para a chave nunca sair sem cifra.
function conferirBase(baseUrl) {
  let url;
  try {
    url = new URL(baseUrl);
  } catch {
    throw new RangeError('reenviar: "baseUrl" não é uma URL válida.');
  }
  const local = ['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname);
  if (url.protocol !== 'https:' && !(url.protocol === 'http:' && local)) throw new RangeError('reenviar: "baseUrl" tem de ser https, ou http em endereço local.');
}

// Lê o arquivo de um ponto e monta o corpo que vai ao fio, com as mudanças do ponto aplicadas.
function prepararPonto(ponto, pastaDaConfig) {
  const arquivo = path.resolve(pastaDaConfig, ponto.trafego);
  let gravado;
  try {
    gravado = JSON.parse(fs.readFileSync(arquivo, 'utf8'));
  } catch (erro) {
    throw new RangeError(`reenviar: não consegui ler o arquivo do ponto "${ponto.nome}" (${ponto.trafego}): ${erro.code ?? erro.message}.`);
  }
  if (!ehObjeto(gravado) || !ehObjeto(gravado.corpoPedido)) throw new RangeError(`reenviar: o arquivo do ponto "${ponto.nome}" não tem "corpoPedido".`);
  if (typeof gravado.caminho !== 'string' || gravado.caminho === '') throw new RangeError(`reenviar: o arquivo do ponto "${ponto.nome}" não tem "caminho".`);
  const corpo = structuredClone(gravado.corpoPedido);
  for (const [campo, valor] of Object.entries(ponto.mudar ?? {})) {
    if (valor === null) delete corpo[campo];
    else corpo[campo] = valor;
  }
  const api = ehRotaDaResponses(gravado.caminho) ? 'responses' : 'chat';
  return { nome: ponto.nome, trafego: ponto.trafego, mudar: ponto.mudar ?? null, corpo, api, modelo: corpo.model };
}

// Resumo de um ponto a partir das linhas dele.
function resumirPonto(ponto, linhas) {
  const dele = linhas.filter((l) => l.ponto === ponto.nome);
  const formas = Object.fromEntries(FORMAS.map((f) => [f, dele.filter((l) => l.forma === f).length]));
  const validas = dele.filter((l) => l.forma !== 'erro');
  const w = wilson(formas['so-mensagem'] + formas.vazia, validas.length);
  const numeroDeChamadas = {};
  // Duas respostas são a mesma quando têm a mesma forma, as mesmas chamadas e o mesmo texto guardado.
  const distintas = new Map();
  for (const l of validas) {
    numeroDeChamadas[l.chamadas.length] = (numeroDeChamadas[l.chamadas.length] ?? 0) + 1;
    const marca = JSON.stringify([l.forma, l.chamadas, l.texto]);
    const achada = distintas.get(marca);
    if (achada) achada.vezes += 1;
    else distintas.set(marca, { rotulo: `${l.forma} | ${l.chamadas.join(',')} | ${l.texto.replace(/\s+/g, ' ').slice(0, TAMANHO_DO_ROTULO)}`, vezes: 1 });
  }
  const raciocinios = dele.filter((l) => l.uso).map((l) => l.uso.raciocinio).sort((a, b) => a - b);
  return {
    ponto: ponto.nome, trafego: ponto.trafego, mudar: ponto.mudar, n: dele.length, formas,
    semChamada: { k: w.k, n: w.n, fracao: w.p, inferior: w.inferior, superior: w.superior },
    numeroDeChamadas,
    raciocinioMediano: raciocinios.length > 0 ? raciocinios[Math.floor(raciocinios.length / 2)] : null,
    respostasDistintas: distintas.size,
    maisComuns: [...distintas.values()].sort((a, b) => b.vezes - a.vezes).slice(0, MAIS_COMUNS).map((d) => [d.rotulo, d.vezes]),
  };
}

/**
 * Reenvia o corpo de pedidos gravados e conta a forma de cada saída.
 * config: { id, saida, n, pontos: [ { nome, trafego, mudar } ] } e, opcionais, pausaMs (1500),
 * orcamento (reais; 1), baseUrl, gravar (true) e prazoMs (600000).
 * trafego é um arquivo JSON com corpoPedido e caminho; mudar é { campo: valor } aplicado no topo
 * do corpo, e valor null apaga o campo.
 * Opções: chave (senão vem de MARITACA_API_KEY; contra endereço local pode faltar), aoGravarLinha
 * (função chamada com cada linha depois de gravada) e pastaDaConfig (pasta de onde valem os
 * caminhos relativos de trafego; padrão: a pasta corrente).
 * Os pontos vão em rodízio, n vezes. Nenhuma ferramenta é executada. A rodada para antes do pedido
 * que começaria com o gasto acima do orçamento, e um 429 encerra a rodada.
 * Grava em saida: config.json, linhas.jsonl (uma linha por reenvio, na hora) e resumo.json; com
 * gravar, também o tráfego de cada ponto em <saida>/<nome do ponto>/trafego.
 * Devolve { id, quando, n, parou, gastoEstimado, resumo, linhas }.
 */
export async function reenviar(config, { chave, aoGravarLinha, pastaDaConfig = process.cwd() } = {}) {
  const { id, saida, n, pausaMs, orcamento, baseUrl, gravar, prazoMs, pontos } = conferirConfig(config);
  conferirBase(baseUrl);
  const segredo = chave ?? chaveParaBase(baseUrl);
  if (typeof segredo !== 'string' || segredo === '') throw new TypeError('reenviar: a chave tem de ser um texto.');
  const arquivoResumo = path.join(saida, 'resumo.json');
  if (fs.existsSync(arquivoResumo)) throw new RangeError(`reenviar: a rodada "${id}" já tem resumo.json na pasta de saída; use outra pasta.`);
  const preparados = pontos.map((p) => prepararPonto(p, pastaDaConfig));
  const semSegredo = (valor) => trocarSegredo(valor, segredo);

  fs.mkdirSync(saida, { recursive: true });
  fs.writeFileSync(path.join(saida, 'config.json'), JSON.stringify(semSegredo({ ...config, baseUrl }), null, 2) + '\n');
  const arquivoLinhas = path.join(saida, 'linhas.jsonl');
  fs.writeFileSync(arquivoLinhas, '');

  const linhas = [];
  let gasto = 0;
  let parou = null;
  const registrar = (linha) => {
    const limpa = semSegredo(linha);
    linhas.push(limpa);
    fs.appendFileSync(arquivoLinhas, JSON.stringify(limpa) + '\n');
    if (typeof aoGravarLinha === 'function') aoGravarLinha(limpa);
  };

  try {
    for (const p of preparados) {
      p.gravador = gravar ? await iniciarGravador({ destino: baseUrl, pasta: path.join(saida, p.nome, 'trafego') }) : null;
    }
    rodizio: for (let i = 1; i <= n; i++) {
      for (const p of preparados) {
        if (gasto > orcamento) {
          parou = `orçamento: gasto de R$ ${gasto.toFixed(4)} passou do teto de R$ ${orcamento.toFixed(2)}`;
          break rodizio;
        }
        if (linhas.length > 0 && pausaMs > 0) await esperar(pausaMs);
        const quando = new Date().toISOString();
        const t0 = Date.now();
        try {
          const r = await pedirUmaVez({ api: p.api, baseUrl: p.gravador ? p.gravador.url : baseUrl, chave: segredo, corpo: p.corpo, prazoMs });
          const { uso, chamadas } = r.resposta;
          if (uso) {
            try {
              gasto += custo({ modelo: p.modelo, uso, quando });
            } catch {
              // Modelo sem preço na tabela: o reenvio conta zero no gasto.
            }
          }
          registrar({
            ponto: p.nome, i, forma: formaDaSaida(r.resposta), finishReason: r.resposta.finishReason,
            chamadas: chamadas.map((c) => c.nome),
            argumentos: chamadas.length > 0 ? String(chamadas[0].argumentos ?? '').slice(0, TAMANHO_DOS_ARGUMENTOS) : null,
            uso, visiveis: uso ? uso.saida - uso.raciocinio : null, idResposta: r.resposta.idResposta,
            texto: r.resposta.texto.slice(0, TAMANHO_DO_TEXTO), erro: null, quando, duracaoMs: Date.now() - t0,
          });
        } catch (erro) {
          const mensagem = erro instanceof ErroDePedido ? `${erro.tipo}${erro.status ? ` ${erro.status}` : ''}: ${erro.message}` : `erro: ${erro?.message ?? 'falha'}`;
          registrar({
            ponto: p.nome, i, forma: 'erro', finishReason: null, chamadas: [], argumentos: null, uso: null, visiveis: null,
            idResposta: null, texto: '', erro: String(semSegredo(mensagem)).slice(0, TAMANHO_DO_ERRO), quando, duracaoMs: Date.now() - t0,
          });
          if (erro?.status === 429) {
            parou = 'limite de taxa: um 429 encerra a rodada';
            break rodizio;
          }
        }
      }
    }
  } finally {
    for (const p of preparados) {
      if (p.gravador) await p.gravador.fechar();
    }
  }

  const final = semSegredo({ id, quando: new Date().toISOString(), n, parou, gastoEstimado: gasto, resumo: preparados.map((p) => resumirPonto(p, linhas)) });
  fs.writeFileSync(arquivoResumo, JSON.stringify(final, null, 2) + '\n');
  return { ...final, linhas };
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
    if (['--config', '--base-url'].includes(nome) && i + 1 < argumentos.length) lidas[nome.slice(2)] = argumentos[++i];
    else {
      erro.write(`Opção desconhecida ou sem valor: ${nome}\nUse --ajuda para ver as opções.\n`);
      return 2;
    }
  }
  if (!lidas.config) {
    erro.write('Falta a opção --config.\nUse --ajuda para ver as opções.\n');
    return 2;
  }
  let config;
  try {
    config = JSON.parse(fs.readFileSync(lidas.config, 'utf8'));
  } catch (e) {
    erro.write(`Erro: não consegui ler a configuração: ${e.code ?? e.message}\n`);
    return 2;
  }
  try {
    if (lidas['base-url'] && ehObjeto(config)) config.baseUrl = lidas['base-url'];
    const r = await reenviar(config, { pastaDaConfig: path.dirname(path.resolve(lidas.config)) });
    for (const p of r.resumo) {
      saida.write(JSON.stringify({
        ponto: p.ponto, n: p.n, formas: p.formas, semChamada: `${p.semChamada.k} de ${p.semChamada.n}`,
        numeroDeChamadas: p.numeroDeChamadas, distintas: p.respostasDistintas,
      }) + '\n');
    }
    saida.write(JSON.stringify({ id: r.id, parou: r.parou, gastoEstimado: Number(r.gastoEstimado.toFixed(4)) }) + '\n');
    return r.parou ? 4 : 0;
  } catch (e) {
    erro.write(`Erro: ${e.message}\n`);
    return e instanceof RangeError || e instanceof TypeError ? 2 : 1;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  process.exitCode = await executarLinhaDeComando(process.argv.slice(2));
}
