// Servidor falso: responde como a API, sem custo, com um "modelo" roteirizado.
import http from 'node:http';
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
import { lerHistorico, contarEntrada } from './historico.mjs';
import { planejar, aplicarDesvio, planoFimDoPrefixo, textoDaParadaDoPrefixo, teimar, DESVIOS, TEXTOS_DO_PREFIXO } from './modelo.mjs';
import { contarSaida, respostaChat, pedacosChat, respostaResponses, pedacosResponses } from './formatos.mjs';

const ROTAS_CHAT = ['/chat/completions', '/v1/chat/completions'];
const ROTAS_RESPONSES = ['/responses', '/v1/responses'];
const ROTAS_MODELOS = ['/models', '/v1/models'];
const MODELOS_LISTADOS = ['S5', 'S5-br-sp', 'S5-nano'];

const ROTEIRO_PADRAO = {
  modelo: 'cadeia',
  raciocinio: 'nenhum',
  preambulo: false,
  fase: false,
  atrasoMs: 0,
  atrasoEntrePedacosMs: 0,
  desvios: [],
};

const CONDICOES = ['noPedido', 'noPasso', 'depoisDoPasso'];

// Confere o campo `prefixo` e devolve { passos, paradas, textos } com as paradas em ordem e sem repetição.
function prepararPrefixo(prefixo, modelo) {
  if (prefixo === null || typeof prefixo !== 'object' || Array.isArray(prefixo)) {
    throw new Error('Roteiro: "prefixo" tem de ser um objeto { passos, paradas, textos }.');
  }
  if (modelo !== 'cadeia') throw new Error('Roteiro: "prefixo" só vale para o modelo cadeia.');
  if (!Number.isInteger(prefixo.passos) || prefixo.passos < 1) {
    throw new Error('Roteiro: "prefixo.passos" tem de ser um inteiro maior que zero.');
  }
  const paradas = prefixo.paradas ?? [];
  if (!Array.isArray(paradas) || paradas.some((p) => !Number.isInteger(p) || p < 1 || p > prefixo.passos)) {
    throw new Error('Roteiro: "prefixo.paradas" tem de ser uma lista de passos, cada um entre 1 e "prefixo.passos".');
  }
  const textos = prefixo.textos ?? [...TEXTOS_DO_PREFIXO];
  if (!Array.isArray(textos) || textos.length === 0 || textos.some((t) => typeof t !== 'string' || t === '')) {
    throw new Error('Roteiro: "prefixo.textos" tem de ser uma lista de textos, com pelo menos um.');
  }
  return { passos: prefixo.passos, paradas: [...new Set(paradas)].sort((a, b) => a - b), textos: [...textos] };
}

// Confere o campo `teimosia` e devolve { ultimas?, vezesPorPasso?, texto? }.
function prepararTeimosia(teimosia, roteiro) {
  if (teimosia === null || typeof teimosia !== 'object' || Array.isArray(teimosia)) {
    throw new Error('Roteiro: "teimosia" tem de ser um objeto { ultimas, vezesPorPasso, texto }.');
  }
  if (roteiro.modelo !== 'cadeia') throw new Error('Roteiro: "teimosia" só vale para o modelo cadeia.');
  if (roteiro.prefixo !== undefined) throw new Error('Roteiro: "teimosia" não vale junto com "prefixo"; ponha a teimosia no servidor que atende depois da troca.');
  const limpo = {};
  for (const campo of ['ultimas', 'vezesPorPasso']) {
    if (teimosia[campo] === undefined) continue;
    if (!Number.isInteger(teimosia[campo]) || teimosia[campo] < 1) throw new Error(`Roteiro: "teimosia.${campo}" tem de ser um inteiro maior que zero.`);
    limpo[campo] = teimosia[campo];
  }
  if (Object.keys(limpo).length === 0) throw new Error('Roteiro: "teimosia" pede "ultimas" ou "vezesPorPasso".');
  if (teimosia.texto !== undefined) {
    if (typeof teimosia.texto !== 'string' || teimosia.texto === '') throw new Error('Roteiro: "teimosia.texto" tem de ser um texto.');
    limpo.texto = teimosia.texto;
  }
  return limpo;
}

const esperar = (ms) => new Promise((resolver) => setTimeout(resolver, ms));

/** Confere o roteiro e devolve uma cópia com os padrões preenchidos. Lança erro claro se algo estiver errado. */
export function prepararRoteiro(roteiro = {}) {
  const r = { ...ROTEIRO_PADRAO, ...roteiro };
  if (!['cadeia', 'fixo', 'eco'].includes(r.modelo)) {
    throw new Error(`Roteiro: modelo desconhecido "${r.modelo}". Use cadeia, fixo ou eco.`);
  }
  if (!['nenhum', 'texto', 'cifrado'].includes(r.raciocinio)) {
    throw new Error(`Roteiro: raciocinio desconhecido "${r.raciocinio}". Use nenhum, texto ou cifrado.`);
  }
  if (r.modelo === 'fixo' && (!Array.isArray(r.respostas) || r.respostas.length === 0)) {
    throw new Error('Roteiro: o modelo fixo pede a lista "respostas" com pelo menos uma resposta.');
  }
  if (!Array.isArray(r.desvios)) throw new Error('Roteiro: "desvios" tem de ser uma lista.');
  r.desvios = r.desvios.map((d, i) => {
    if (!d || !DESVIOS.includes(d.fazer)) {
      throw new Error(`Roteiro: desvio ${i + 1} com "fazer" desconhecido "${d?.fazer}". Valores: ${DESVIOS.join(', ')}.`);
    }
    const usadas = CONDICOES.filter((nome) => d[nome] !== undefined);
    if (usadas.length > 1) {
      throw new Error(`Roteiro: desvio ${i + 1} traz ${usadas.join(' e ')}; use só um.`);
    }
    for (const nome of ['noPasso', 'depoisDoPasso']) {
      if (d[nome] !== undefined && r.modelo !== 'cadeia') {
        throw new Error(`Roteiro: desvio ${i + 1} usa ${nome}, que só vale para o modelo cadeia.`);
      }
    }
    if (d.texto !== undefined && (typeof d.texto !== 'string' || d.texto === '')) {
      throw new Error(`Roteiro: desvio ${i + 1} traz "texto" vazio ou que não é texto.`);
    }
    return { ...d, restantes: Number.isInteger(d.vezes) && d.vezes > 0 ? d.vezes : 1 };
  });
  if (r.idsNeutros !== undefined && typeof r.idsNeutros !== 'boolean') {
    throw new Error('Roteiro: "idsNeutros" tem de ser true ou false.');
  }
  if (r.teimosia !== undefined) r.teimosia = prepararTeimosia(r.teimosia, r);
  if (r.prefixo !== undefined) {
    r.prefixo = prepararPrefixo(r.prefixo, r.modelo);
    r.idsNeutros = true;
    // Cada parada plantada é um desvio de uma vez só, à frente dos desvios do roteiro.
    const plantadas = r.prefixo.paradas.map((passo) => ({
      depoisDoPasso: passo,
      fazer: 'anunciar-e-parar',
      texto: textoDaParadaDoPrefixo(passo, r.prefixo.textos),
      restantes: 1,
    }));
    r.desvios = [...plantadas, ...r.desvios];
  }
  return r;
}

function erroOpenAI(mensagem, codigo) {
  return { error: { message: mensagem, type: 'invalid_request_error', param: null, code: codigo } };
}

function lerCorpo(pedido) {
  return new Promise((resolver, rejeitar) => {
    const partes = [];
    pedido.on('data', (parte) => partes.push(parte));
    pedido.on('end', () => resolver(Buffer.concat(partes).toString('utf8')));
    pedido.on('error', rejeitar);
  });
}

function mandarJSON(resposta, status, corpo, cabecalhos = {}) {
  const texto = JSON.stringify(corpo);
  resposta.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'content-length': Buffer.byteLength(texto),
    ...cabecalhos,
  });
  resposta.end(texto);
}

// Escolhe o primeiro desvio ainda não gasto cuja condição bate neste pedido.
function escolherDesvio(roteiro, numero, plano) {
  for (const desvio of roteiro.desvios) {
    if (desvio.restantes <= 0) continue;
    let bate;
    if (desvio.depoisDoPasso !== undefined) bate = plano.depois === desvio.depoisDoPasso;
    else if (desvio.noPasso !== undefined) bate = plano.passo === desvio.noPasso;
    else bate = numero >= (desvio.noPedido ?? 1);
    if (bate) {
      desvio.restantes -= 1;
      return desvio;
    }
  }
  return null;
}

/**
 * Sobe o servidor em 127.0.0.1. porta 0 pede uma porta livre ao sistema.
 * Devolve { porta, url, pedidos, fechar() }.
 * pedidos guarda cada pedido recebido: { metodo, caminho, corpo, temAutorizacao }.
 */
export async function iniciarServidorFalso({ porta = 0, roteiro } = {}) {
  const r = prepararRoteiro(roteiro);
  const pedidos = [];
  let numero = 0;
  let respostasFixas = 0;
  let prefixoAcabou = false;
  // Quantas vezes o modelo teimoso já parou depois de cada passo.
  const paradasDaTeimosia = new Map();

  // O prefixo acaba quando a cadeia iria passar do último passo dele. Dali em diante, todo pedido recebe o sinal.
  const passouDoPrefixo = (plano) =>
    prefixoAcabou ||
    (Number.isInteger(plano.depois) && plano.depois >= r.prefixo.passos) ||
    (Number.isInteger(plano.lido) && plano.lido > r.prefixo.passos);

  async function responderModelo(api, corpo, resposta) {
    numero += 1;
    const historico = lerHistorico(api, corpo);
    let plano = planejar(r, historico, respostasFixas);
    const desvio = escolherDesvio(r, numero, plano);
    if (desvio) plano = aplicarDesvio(plano, desvio);
    else if (r.teimosia && teimar(r.teimosia, plano, historico, corpo, paradasDaTeimosia)) {
      plano = aplicarDesvio(plano, { fazer: 'anunciar-e-parar', texto: r.teimosia.texto });
    } else if (r.prefixo && passouDoPrefixo(plano)) {
      prefixoAcabou = true;
      plano = planoFimDoPrefixo(plano);
    }
    resposta.setHeader('x-request-id', `req_falso_${String(numero).padStart(4, '0')}`);

    if (r.atrasoMs > 0) await esperar(r.atrasoMs);
    if (plano.silencioMs) await esperar(plano.silencioMs);
    if (resposta.destroyed) return;

    if (plano.http) {
      mandarJSON(resposta, plano.http.status, plano.http.corpo, plano.http.cabecalhos);
      return;
    }
    if (r.modelo === 'fixo') respostasFixas += 1;

    const entrada = contarEntrada(api, corpo);
    const saida = contarSaida(plano);
    const ctx = {
      numero,
      modelo: typeof corpo.model === 'string' ? corpo.model : 'S5',
      criado: Math.floor(Date.now() / 1000),
      uso: { entrada: entrada.entrada, cache: entrada.cache, saida: saida.saida, raciocinio: saida.raciocinio },
      raciocinio: r.raciocinio,
      raciocinioVisivel: r.raciocinio === 'texto',
      fase: r.fase === true,
      idsNeutros: r.idsNeutros === true,
      incluirUso: corpo.stream_options?.include_usage === true,
      corpo,
    };

    if (corpo.stream !== true) {
      if (plano.pings) await esperar(plano.pings.ms);
      const texto = JSON.stringify(api === 'chat' ? respostaChat(plano, ctx) : respostaResponses(plano, ctx));
      if (plano.cortarFluxo) {
        // Promete o corpo inteiro, manda a metade e derruba a conexão.
        resposta.writeHead(200, { 'content-type': 'application/json; charset=utf-8', 'content-length': Buffer.byteLength(texto) });
        resposta.write(texto.slice(0, Math.floor(texto.length / 2)), () => resposta.destroy());
        return;
      }
      resposta.writeHead(200, { 'content-type': 'application/json; charset=utf-8', 'content-length': Buffer.byteLength(texto) });
      resposta.end(texto);
      return;
    }

    resposta.writeHead(200, {
      'content-type': 'text/event-stream; charset=utf-8',
      'cache-control': 'no-cache',
      connection: 'keep-alive',
    });
    resposta.flushHeaders();

    if (plano.pings) {
      const fim = Date.now() + plano.pings.ms;
      while (Date.now() < fim && !resposta.destroyed) {
        resposta.write(': ping\n\n');
        await esperar(Math.min(plano.pings.intervaloMs, Math.max(0, fim - Date.now())));
      }
    }

    let pedacos = api === 'chat' ? pedacosChat(plano, ctx) : pedacosResponses(plano, ctx);
    let rabo = null;
    if (plano.cortarFluxo) {
      // Manda a metade dos pedaços, mais o começo do seguinte, e derruba a conexão.
      const meio = Math.max(1, Math.floor(pedacos.length / 2));
      const seguinte = pedacos[meio] ?? '';
      rabo = seguinte.slice(0, Math.floor(seguinte.length / 2));
      pedacos = pedacos.slice(0, meio);
    }
    for (let i = 0; i < pedacos.length; i++) {
      if (resposta.destroyed) return;
      if (i > 0 && r.atrasoEntrePedacosMs > 0) await esperar(r.atrasoEntrePedacosMs);
      resposta.write(pedacos[i]);
    }
    if (plano.cortarFluxo) {
      resposta.write(rabo, () => resposta.destroy());
      return;
    }
    resposta.end();
  }

  async function tratar(pedido, resposta) {
    const caminho = new URL(pedido.url, 'http://127.0.0.1').pathname.replace(/\/+$/, '') || '/';
    const texto = await lerCorpo(pedido);
    let corpo = null;
    let corpoValido = false;
    if (texto !== '') {
      try {
        corpo = JSON.parse(texto);
        corpoValido = corpo !== null && typeof corpo === 'object' && !Array.isArray(corpo);
      } catch {
        corpo = texto;
      }
    }
    pedidos.push({ metodo: pedido.method, caminho, corpo, temAutorizacao: typeof pedido.headers.authorization === 'string' });

    if (pedido.method === 'GET' && ROTAS_MODELOS.includes(caminho)) {
      mandarJSON(resposta, 200, {
        object: 'list',
        data: MODELOS_LISTADOS.map((id) => ({ id, object: 'model', created: 0, owned_by: 'servidor-falso' })),
      });
      return;
    }
    const api = ROTAS_CHAT.includes(caminho) ? 'chat' : ROTAS_RESPONSES.includes(caminho) ? 'responses' : null;
    if (pedido.method !== 'POST' || api === null) {
      mandarJSON(resposta, 404, erroOpenAI(`Rota desconhecida: ${pedido.method} ${caminho}`, 'not_found'));
      return;
    }
    if (!corpoValido) {
      mandarJSON(resposta, 400, erroOpenAI('O corpo do pedido tem de ser um objeto JSON.', 'invalid_json'));
      return;
    }
    const campo = api === 'chat' ? 'messages' : 'input';
    const valor = corpo[campo];
    if (!(Array.isArray(valor) || (api === 'responses' && typeof valor === 'string'))) {
      mandarJSON(resposta, 400, erroOpenAI(`Falta o campo "${campo}" no pedido.`, 'missing_required_parameter'));
      return;
    }
    if (r.prefixo && api === 'responses') {
      mandarJSON(resposta, 400, erroOpenAI('O roteiro com "prefixo" só atende a Chat Completions; este pedido veio pela Responses.', 'prefixo_so_na_chat'));
      return;
    }
    await responderModelo(api, corpo, resposta);
  }

  const servidor = http.createServer((pedido, resposta) => {
    tratar(pedido, resposta).catch((erro) => {
      if (resposta.headersSent) resposta.destroy();
      else mandarJSON(resposta, 500, { error: { message: `Falha do servidor falso: ${erro.message}`, type: 'server_error', param: null, code: 'internal_error' } });
    });
  });
  await new Promise((resolver, rejeitar) => {
    servidor.once('error', rejeitar);
    servidor.listen(porta, '127.0.0.1', resolver);
  });
  const portaReal = servidor.address().port;

  return {
    porta: portaReal,
    url: `http://127.0.0.1:${portaReal}`,
    pedidos,
    fechar() {
      return new Promise((resolver) => {
        servidor.close(() => resolver());
        servidor.closeAllConnections();
      });
    },
  };
}

const AJUDA = `Servidor falso: responde como a API, sem custo.

Uso:
  node servidor-falso/servidor.mjs [--porta N] [--roteiro arquivo.json]

Opções:
  --porta N         porta em 127.0.0.1 (padrão 0: uma porta livre)
  --roteiro ARQ     arquivo JSON com o roteiro (padrão: modelo cadeia, sem desvios)
  --ajuda           mostra esta ajuda

A primeira linha da saída é {"porta":N,"url":"http://127.0.0.1:N"}.
Rotas: POST /chat/completions, /v1/chat/completions, /responses, /v1/responses; GET /models, /v1/models.
`;

async function principal(argumentos) {
  let porta = 0;
  let arquivo = null;
  for (let i = 0; i < argumentos.length; i++) {
    const a = argumentos[i];
    if (a === '--ajuda' || a === '-h' || a === '--help') {
      process.stdout.write(AJUDA);
      return;
    }
    if (a === '--porta') {
      porta = Number(argumentos[++i]);
      if (!Number.isInteger(porta) || porta < 0 || porta > 65535) throw new Error('--porta pede um número entre 0 e 65535.');
    } else if (a === '--roteiro') {
      arquivo = argumentos[++i];
      if (!arquivo) throw new Error('--roteiro pede o caminho de um arquivo JSON.');
    } else {
      throw new Error(`Opção desconhecida: ${a}. Veja --ajuda.`);
    }
  }
  let roteiro = {};
  if (arquivo) {
    try {
      roteiro = JSON.parse(fs.readFileSync(arquivo, 'utf8'));
    } catch (erro) {
      throw new Error(`Não consegui ler o roteiro ${arquivo}: ${erro.message}`);
    }
  }
  const servidor = await iniciarServidorFalso({ porta, roteiro });
  process.stdout.write(JSON.stringify({ porta: servidor.porta, url: servidor.url }) + '\n');
  const encerrar = () => servidor.fechar().then(() => process.exit(0));
  process.on('SIGINT', encerrar);
  process.on('SIGTERM', encerrar);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  principal(process.argv.slice(2)).catch((erro) => {
    process.stderr.write(`Erro: ${erro.message}\n`);
    process.exit(1);
  });
}
