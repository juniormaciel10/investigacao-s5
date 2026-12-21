// Executor de sondas de API: manda pedidos pequenos, grava o que voltou e monta uma matriz.
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { pedirJSON, pedirFluxo } from '../comum/http.mjs';
import { lerChave } from '../comum/chave.mjs';
import { escada } from './escada.mjs';
import { SONDAS } from './definicoes.mjs';
import { FERRAMENTAS_PADRAO, converterFerramentas, lerFerramentasDe } from './ferramentas.mjs';
import { custoEstimado, normalizarUso } from './custo.mjs';
import { acharUso } from './leitura.mjs';

export { escada } from './escada.mjs';
export { SONDAS } from './definicoes.mjs';

export const VEREDITOS = [
  'igual',
  'diferente da documentacao',
  'diferenca de compatibilidade',
  'sem esperado',
  'falha de infraestrutura',
  'nao rodou',
];

const HOSPEDEIROS_LOCAIS = ['127.0.0.1', 'localhost'];
const CABECALHOS_MASCARADOS = ['authorization', 'proxy-authorization', 'x-api-key', 'api-key', 'cookie', 'set-cookie'];
const CHAVE_SEM_VALOR = 'chave-de-teste-servidor-falso';

const esperar = (ms) => new Promise((resolver) => setTimeout(resolver, ms));

// Sinal de que o lote inteiro tem de parar (status 429 ou teto de custo).
class Parada extends Error {
  constructor(dados) {
    super(dados.mensagem);
    this.dados = dados;
  }
}

/**
 * Confere a base. Sem apiReal, só aceita 127.0.0.1 e localhost.
 * Devolve a base sem barra no fim. Lança erro com a explicação se recusar.
 */
export function verificarBase(base, apiReal = false) {
  let url;
  try {
    url = new URL(base);
  } catch {
    throw new Error(`Base inválida: "${base}". Use uma URL, por exemplo http://127.0.0.1:8787.`);
  }
  const local = HOSPEDEIROS_LOCAIS.includes(url.hostname);
  if (!local && !apiReal) {
    throw new Error(
      `Base recusada: ${url.hostname} não é 127.0.0.1 nem localhost. ` +
        'O padrão das sondas é o servidor falso, para ninguém gastar sem querer. ' +
        'Para mandar os pedidos a uma API de verdade, que cobra por eles, acrescente --api-real.',
    );
  }
  if (!local && url.protocol !== 'https:') {
    throw new Error('Base recusada: fora desta máquina a base tem de ser https, para a chave não trafegar aberta.');
  }
  return base.replace(/\/+$/, '');
}

function escolherSondas(pedidas) {
  if (pedidas === undefined || pedidas === null) return SONDAS;
  if (!Array.isArray(pedidas) || pedidas.length === 0) throw new Error('A lista de sondas veio vazia.');
  return pedidas.map((item) => {
    if (item && typeof item === 'object') return item;
    const achada = SONDAS.find((s) => s.id === String(item).toUpperCase());
    if (!achada) throw new Error(`Sonda desconhecida: ${item}. Veja a lista com --listar.`);
    return achada;
  });
}

function nomeDeArquivo(texto) {
  return String(texto).replace(/[^A-Za-z0-9_.-]+/g, '-').replace(/^-+|-+$/g, '') || 'passo';
}

function mascararCabecalhos(cabecalhos) {
  const saida = {};
  for (const [nome, valor] of Object.entries(cabecalhos ?? {})) {
    saida[nome] = CABECALHOS_MASCARADOS.includes(nome.toLowerCase()) ? '<mascarado>' : valor;
  }
  return saida;
}

function textoDoItem(item) {
  if (item.comentario !== undefined) return `: ${item.comentario}\n\n`;
  return `${item.evento ? `event: ${item.evento}\n` : ''}data: ${item.dados}\n\n`;
}

function lerJSON(texto) {
  try {
    return JSON.parse(texto);
  } catch {
    return null;
  }
}

function descreverErro(erro) {
  const causa = erro?.cause?.code ?? erro?.cause?.message ?? null;
  return `${erro?.codigo ? `${erro.codigo}: ` : ''}${erro?.message ?? String(erro)}${causa ? ` (${causa})` : ''}`;
}

const falhou = (resposta) =>
  !resposta.pulado &&
  (Boolean(resposta.erro) || typeof resposta.status !== 'number' || resposta.status >= 500 || [401, 403, 429].includes(resposta.status));

function veredito(sonda, respostas, observado) {
  const finais = respostas.map((r) => r.escada?.respostaQuePassou ?? r);
  if (finais.some(falhou)) return 'falha de infraestrutura';
  if (!sonda.esperado || observado.confere === null || observado.confere === undefined) return 'sem esperado';
  if (observado.confere === true) return 'igual';
  const fonte = observado.fonte ?? sonda.esperado.fonte;
  return fonte === 'openai' ? 'diferenca de compatibilidade' : 'diferente da documentacao';
}

function celula(texto) {
  return String(texto ?? '').replace(/\|/g, '\\|').replace(/\s*\n\s*/g, ' ');
}

// O esperado com a fonte entre parênteses; se o texto já cita as fontes, fica como está.
function textoDoEsperado(esperado) {
  if (!esperado) return 'não documentado';
  return /\((maritaca|openai)\)/.test(esperado.texto) ? esperado.texto : `${esperado.texto} (${esperado.fonte})`;
}

function montarMatrizMd(matriz) {
  const linhas = [
    '# Matriz das sondas',
    '',
    `- Base: ${matriz.base}${matriz.apiReal ? ' (API real)' : ' (local)'}`,
    `- Modelo: ${matriz.modelo}`,
    `- Quando: ${matriz.quando}`,
    `- Pedidos feitos: ${matriz.pedidos}`,
    `- Custo estimado: R$ ${matriz.custoEstimado.toFixed(4)} (teto de R$ ${matriz.tetoReais.toFixed(2)})`,
  ];
  if (matriz.pedidosSemUso > 0) linhas.push(`- Pedidos sem contagem de uso na resposta, fora da soma do custo: ${matriz.pedidosSemUso}`);
  if (matriz.parou) linhas.push(`- O lote parou antes do fim: ${matriz.parou.mensagem}`);
  linhas.push('', '| Id | Motivo | Esperado (fonte) | Observado | Veredito |', '|---|---|---|---|---|');
  for (const l of matriz.linhas) {
    const esperado = textoDoEsperado(l.esperado);
    linhas.push(`| ${l.id} | ${celula(l.motivo)} | ${celula(esperado)} | ${celula(l.observado)} | ${l.veredito} |`);
  }
  return linhas.join('\n') + '\n';
}

/**
 * Roda as sondas, uma por vez e um pedido por vez.
 *
 * base: base da API (por exemplo a URL do servidor falso). saida: pasta dos registros.
 * sondas: lista de ids ou de definições (padrão: todas). modelo: padrão "S5".
 * apiReal: aceita base fora desta máquina. ritmoPorMinuto: padrão 20. tetoReais: padrão 1,50.
 * ferramentas: lista de ferramentas que troca a ferramenta padrão, em qualquer dos dois formatos.
 * prazoMs e prazoSilencioMs: prazos de cada pedido. avisar(texto): recebe uma linha por pedido.
 *
 * Devolve { matriz, pedidos, custoEstimado, parou, arquivos: { json, md } }.
 * parou é null ou { motivo: "http-429" | "teto", mensagem, sonda, passo, retryAfter }.
 */
export async function rodarSondas({
  base,
  saida,
  sondas,
  modelo = 'S5',
  apiReal = false,
  ritmoPorMinuto = 20,
  tetoReais = 1.5,
  ferramentas,
  prazoMs = 600000,
  prazoSilencioMs = 300000,
  avisar = () => {},
} = {}) {
  if (typeof base !== 'string' || base === '') throw new Error('Falta a base (--base).');
  if (typeof saida !== 'string' || saida === '') throw new Error('Falta a pasta de saída (--saida).');
  if (!(ritmoPorMinuto > 0)) throw new Error('O ritmo tem de ser um número maior que zero.');
  if (!(tetoReais > 0)) throw new Error('O teto tem de ser um número maior que zero.');
  const raiz = verificarBase(base, apiReal);
  const lista = escolherSondas(sondas);
  const jogo = ferramentas ? converterFerramentas(ferramentas) : FERRAMENTAS_PADRAO;

  // A chave é obrigatória fora desta máquina. No servidor falso, vale um texto qualquer.
  let chave = null;
  try {
    chave = lerChave();
  } catch (erro) {
    if (apiReal) throw erro;
  }
  const autorizacao = ['Bearer', chave ?? CHAVE_SEM_VALOR].join(' ');
  const mascarar = (texto) => {
    if (!chave) return texto;
    const escapada = JSON.stringify(chave).slice(1, -1);
    return texto.split(chave).join('<chave>').split(escapada).join('<chave>');
  };
  const gravar = (arquivo, texto) => {
    fs.mkdirSync(path.dirname(arquivo), { recursive: true });
    fs.writeFileSync(arquivo, mascarar(texto));
  };

  const intervaloMs = 60000 / ritmoPorMinuto;
  let ultimoInicio = null;
  let custo = 0;
  let pedidosSemUso = 0;
  const pedidos = [];

  // Faz um pedido, grava o registro e devolve a resposta lida.
  async function enviar({ sonda, passo, arquivo, metodo, caminho, fluxo, corpo }) {
    if (custo > tetoReais) {
      throw new Parada({
        motivo: 'teto',
        mensagem: `o custo estimado (R$ ${custo.toFixed(4)}) passou do teto de R$ ${tetoReais.toFixed(2)}`,
        sonda,
        passo,
        retryAfter: null,
      });
    }
    if (ultimoInicio !== null) {
      const falta = ultimoInicio + intervaloMs - Date.now();
      if (falta > 0) await esperar(falta);
    }
    const inicio = Date.now();
    ultimoInicio = inicio;
    pedidos.push({ sonda, passo, arquivo: path.basename(arquivo), inicioMs: inicio });

    const url = raiz + caminho;
    const cabecalhos = { authorization: autorizacao };
    const resposta = {
      nome: passo,
      pedido: { metodo, caminho, corpo: corpo ?? null },
      status: null,
      cabecalhos: {},
      texto: null,
      json: null,
      eventos: [],
      tPrimeiroByteMs: null,
      maiorSilencioMs: null,
      duracaoMs: null,
      erro: null,
    };
    const pedacos = [];
    try {
      if (fluxo) {
        const r = await pedirFluxo({ url, metodo, cabecalhos, corpo, prazoMs, prazoSilencioMs });
        const tCabecalhos = Date.now() - inicio;
        resposta.status = r.status;
        resposta.cabecalhos = mascararCabecalhos(r.cabecalhos);
        if (r.texto !== null) {
          resposta.texto = r.texto;
          resposta.json = lerJSON(r.texto);
        } else {
          let anterior = 0;
          let maior = 0;
          for await (const item of r.itens) {
            const tMs = tCabecalhos + item.tMs;
            if (resposta.tPrimeiroByteMs === null) resposta.tPrimeiroByteMs = tMs;
            maior = Math.max(maior, tMs - anterior);
            anterior = tMs;
            pedacos.push({ tMs, texto: textoDoItem(item) });
            if (item.dados !== undefined) {
              resposta.eventos.push({ tMs, evento: item.evento ?? null, dados: item.dados, json: lerJSON(item.dados) });
            }
          }
          resposta.maiorSilencioMs = Math.max(maior, Date.now() - inicio - anterior);
        }
      } else {
        const r = await pedirJSON({ url, metodo, cabecalhos, corpo, prazoMs });
        resposta.status = r.status;
        resposta.cabecalhos = mascararCabecalhos(r.cabecalhos);
        resposta.texto = r.texto;
        resposta.json = r.json;
      }
    } catch (erro) {
      resposta.erro = descreverErro(erro);
    }
    resposta.duracaoMs = Date.now() - inicio;

    const uso = normalizarUso(acharUso(resposta));
    if (uso) custo += custoEstimado({ modelo: corpo?.model ?? modelo, uso });
    else if (resposta.status === 200 && metodo === 'POST') pedidosSemUso += 1;

    const registro = {
      pedido: resposta.pedido,
      inicio: new Date(inicio).toISOString(),
      status: resposta.status,
      cabecalhosResposta: resposta.cabecalhos,
      ...(pedacos.length > 0 || (fluxo && resposta.texto === null) ? { pedacos } : { corpoTexto: resposta.texto }),
      tPrimeiroByteMs: resposta.tPrimeiroByteMs,
      maiorSilencioMs: resposta.maiorSilencioMs,
      duracaoMs: resposta.duracaoMs,
      erro: resposta.erro,
    };
    resposta.registro = registro;
    gravar(arquivo, JSON.stringify(registro, null, 2) + '\n');
    avisar(mascarar(`${sonda} ${path.basename(arquivo, '.json')}: ${resposta.erro ? `erro (${resposta.erro})` : resposta.status}, ${resposta.duracaoMs} ms`));

    if (resposta.status === 429) {
      const retryAfter = resposta.cabecalhos['retry-after'] ?? null;
      throw new Parada({
        motivo: 'http-429',
        mensagem: `status 429 na sonda ${sonda}, passo ${passo}${retryAfter !== null ? ` (Retry-After: ${retryAfter})` : ''}; o lote não repete pedidos`,
        sonda,
        passo,
        retryAfter,
        resposta,
      });
    }
    return resposta;
  }

  const feitas = {};
  const linhas = [];
  let parou = null;

  for (const sonda of lista) {
    const pasta = path.join(saida, nomeDeArquivo(sonda.id));
    const respostas = [];
    const contexto = { modelo, ferramentas: jogo, respostas, sondas: feitas };
    if (parou) {
      linhas.push({
        id: sonda.id, titulo: sonda.titulo, motivo: sonda.motivo, esperado: sonda.esperado ?? null,
        observado: `não rodou: ${parou.mensagem}`, veredito: 'nao rodou', detalhes: null, passos: [],
      });
      continue;
    }
    let incompleta = false;
    try {
      for (const passo of sonda.passos) {
        const metodo = passo.metodo ?? 'POST';
        const arquivo = path.join(pasta, `${nomeDeArquivo(passo.nome)}.json`);
        let corpo;
        let motivoDoPulo = null;
        if (typeof passo.montar === 'function') {
          try {
            corpo = passo.montar(contexto);
            if (corpo === null) motivoDoPulo = 'a resposta anterior não dá base para este passo';
          } catch (erro) {
            corpo = null;
            motivoDoPulo = `não foi possível montar o corpo (${erro.message})`;
          }
        } else if (passo.corpo && typeof passo.corpo === 'object') {
          corpo = { model: modelo, ...structuredClone(passo.corpo) };
        }
        if (motivoDoPulo) {
          const pulada = {
            nome: passo.nome, pulado: true, pedido: { metodo, caminho: passo.caminho, corpo: null }, status: null, cabecalhos: {},
            texto: null, json: null, eventos: [], tPrimeiroByteMs: null, maiorSilencioMs: null, duracaoMs: null,
            erro: `passo pulado: ${motivoDoPulo}`,
          };
          gravar(arquivo, JSON.stringify({
            pedido: pulada.pedido, status: null, cabecalhosResposta: {}, corpoTexto: null,
            tPrimeiroByteMs: null, maiorSilencioMs: null, duracaoMs: null, erro: pulada.erro,
          }, null, 2) + '\n');
          respostas.push(pulada);
          continue;
        }
        const dados = { sonda: sonda.id, passo: passo.nome, metodo, caminho: passo.caminho, fluxo: passo.fluxo === true };
        if (!passo.escada) {
          respostas.push(await enviar({ ...dados, arquivo, corpo }));
          continue;
        }
        let primeira = null;
        try {
          const degraus = await escada({
            corpo,
            candidatos: passo.escada.candidatos,
            enviar: async (corpoDaVez, retirado) => {
              const destino = retirado === null ? arquivo : path.join(pasta, `${nomeDeArquivo(passo.nome)}-sem-${nomeDeArquivo(retirado)}.json`);
              const r = await enviar({ ...dados, arquivo: destino, corpo: corpoDaVez });
              if (retirado === null) primeira = r;
              return r;
            },
          });
          primeira.escada = degraus;
          gravar(arquivo, JSON.stringify({
            ...primeira.registro,
            escada: { candidatos: passo.escada.candidatos, pista: degraus.pista, tentativas: degraus.tentativas, retiradaQuePassou: degraus.retiradaQuePassou },
          }, null, 2) + '\n');
          respostas.push(primeira);
        } catch (erro) {
          if (primeira && !respostas.includes(primeira)) respostas.push(primeira);
          throw erro;
        }
      }
    } catch (erro) {
      if (!(erro instanceof Parada)) throw erro;
      const { resposta, ...dados } = erro.dados;
      parou = dados;
      if (resposta && !respostas.includes(resposta)) respostas.push(resposta);
      incompleta = dados.motivo === 'teto';
    }

    let observado;
    try {
      observado = sonda.observar(respostas, contexto) ?? {};
    } catch (erro) {
      observado = { resumo: `não foi possível resumir as respostas (${erro.message})`, confere: null };
    }
    feitas[sonda.id] = { respostas, observado };
    linhas.push({
      id: sonda.id,
      titulo: sonda.titulo,
      motivo: sonda.motivo,
      esperado: sonda.esperado ?? null,
      observado: incompleta ? `não rodou até o fim: ${parou.mensagem}` : (observado.resumo ?? ''),
      veredito: incompleta ? 'nao rodou' : veredito(sonda, respostas, observado),
      detalhes: observado.detalhes ?? null,
      passos: respostas.map((r) => ({ nome: r.nome, status: r.status, erro: r.erro, pulado: r.pulado === true })),
    });
  }

  const matriz = {
    quando: new Date().toISOString(),
    base: raiz,
    apiReal: apiReal === true,
    modelo,
    ritmoPorMinuto,
    tetoReais,
    pedidos: pedidos.length,
    pedidosSemUso,
    custoEstimado: Math.round(custo * 1e6) / 1e6,
    parou,
    linhas,
  };
  const arquivos = { json: path.join(saida, 'matriz.json'), md: path.join(saida, 'matriz.md') };
  const textoJson = mascarar(JSON.stringify(matriz, null, 2) + '\n');
  const limpa = JSON.parse(textoJson);
  gravar(arquivos.json, textoJson);
  gravar(arquivos.md, montarMatrizMd(limpa));
  return { matriz: limpa, pedidos, custoEstimado: limpa.custoEstimado, parou: limpa.parou, arquivos };
}

// ---------- linha de comando ----------

const AJUDA = `Sondas de API: pedidos pequenos que mostram como a API responde a cada campo que um cliente manda.

Uso:
  node sondas/sondar.mjs --base <url> --saida <pasta> [opções]
  node sondas/sondar.mjs --listar

Opções:
  --base URL             base da API. Sem --api-real, só 127.0.0.1 ou localhost (o servidor falso)
  --saida PASTA          pasta onde ficam os registros e a matriz
  --so C01,C02           roda só estas sondas
  --modelo NOME          modelo dos pedidos (padrão S5)
  --api-real             aceita base fora desta máquina. Os pedidos passam a custar dinheiro
                         e a chave vem da variável de ambiente MARITACA_API_KEY
  --ritmo N              pedidos por minuto, no máximo (padrão 20)
  --teto REAIS           para o lote quando o custo estimado passar deste valor (padrão 1.50)
  --ferramentas-de ARQ   usa as ferramentas do campo "tools" deste arquivo JSON
  --listar               mostra as sondas e sai
  --ajuda                mostra esta ajuda

Saída: <pasta>/<id>/<passo>.json para cada pedido, mais matriz.json e matriz.md.
Códigos de saída: 0 lote completo; 1 erro; 2 lote parado por status 429; 3 lote parado pelo teto de custo.
`;

function listar() {
  const linhas = SONDAS.map((s) => {
    const esperado = textoDoEsperado(s.esperado);
    return `${s.id}  ${s.titulo}\n     motivo: ${s.motivo}\n     esperado: ${esperado}\n     pedidos: ${s.passos.length}${s.passos.some((p) => p.escada) ? ', mais a escada se o primeiro for recusado' : ''}`;
  });
  return linhas.join('\n') + '\n';
}

function lerNumero(nome, texto) {
  const valor = Number(String(texto ?? '').replace(',', '.'));
  if (!Number.isFinite(valor) || valor <= 0) throw new Error(`${nome} pede um número maior que zero.`);
  return valor;
}

async function principal(argumentos) {
  const opcoes = { avisar: (texto) => process.stdout.write(texto + '\n') };
  for (let i = 0; i < argumentos.length; i++) {
    const a = argumentos[i];
    const valor = () => {
      const v = argumentos[++i];
      if (v === undefined) throw new Error(`${a} pede um valor. Veja --ajuda.`);
      return v;
    };
    if (a === '--ajuda' || a === '-h' || a === '--help') {
      process.stdout.write(AJUDA);
      return 0;
    }
    if (a === '--listar') {
      process.stdout.write(listar());
      return 0;
    }
    if (a === '--base') opcoes.base = valor();
    else if (a === '--saida') opcoes.saida = valor();
    else if (a === '--so') opcoes.sondas = valor().split(',').map((s) => s.trim()).filter((s) => s !== '');
    else if (a === '--modelo') opcoes.modelo = valor();
    else if (a === '--api-real') opcoes.apiReal = true;
    else if (a === '--ritmo') opcoes.ritmoPorMinuto = lerNumero('--ritmo', valor());
    else if (a === '--teto') opcoes.tetoReais = lerNumero('--teto', valor());
    else if (a === '--ferramentas-de') opcoes.ferramentas = lerFerramentasDe(valor()).chat;
    else throw new Error(`Opção desconhecida: ${a}. Veja --ajuda.`);
  }
  if (!opcoes.base || !opcoes.saida) throw new Error('Faltam --base e --saida. Veja --ajuda.');

  const r = await rodarSondas(opcoes);
  const contagem = {};
  for (const linha of r.matriz.linhas) contagem[linha.veredito] = (contagem[linha.veredito] ?? 0) + 1;
  process.stdout.write(
    `Pedidos: ${r.matriz.pedidos}. Custo estimado: R$ ${r.custoEstimado.toFixed(4)}.\n` +
      `Vereditos: ${Object.entries(contagem).map(([v, n]) => `${v}: ${n}`).join('; ')}.\n` +
      `Matriz: ${r.arquivos.md}\n`,
  );
  if (r.parou) {
    process.stderr.write(`O lote parou: ${r.parou.mensagem}.\n`);
    return r.parou.motivo === 'http-429' ? 2 : 3;
  }
  return 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  principal(process.argv.slice(2)).then(
    (codigo) => {
      process.exitCode = codigo;
    },
    (erro) => {
      process.stderr.write(`Erro: ${erro.message}\n`);
      process.exitCode = 1;
    },
  );
}
