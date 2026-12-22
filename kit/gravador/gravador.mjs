// Gravador de trafego: proxy local entre um agente e uma API no padrao da OpenAI.
// Repassa cada pedido ao destino, devolve a resposta em fluxo e grava um arquivo
// JSON por pedido com o corpo enviado e os pedacos da resposta, cada um com o
// instante de chegada.

import http from 'node:http';
import https from 'node:https';
import { mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { performance } from 'node:perf_hooks';
import { pathToFileURL } from 'node:url';

const ENDERECO = '127.0.0.1';
// Nomes que valem como esta maquina na url de um destino.
const ENDERECOS_LOCAIS = new Set(['127.0.0.1', 'localhost', '[::1]']);
const MASCARA = '<mascarado>';
// Cabecalho com que o primeiro destino avisa que o pedido tem de ir ao destino seguinte.
const CABECALHO_DA_TROCA = 'x-kit-fim-do-prefixo';
const MARCA_DA_CHAVE = '<chave>';

// Cabecalhos cujo valor nunca e gravado.
const CABECALHOS_SECRETOS = new Set([
  'authorization',
  'proxy-authorization',
  'x-api-key',
  'api-key',
  'cookie',
  'set-cookie',
]);

// Cabecalhos que valem so para uma conexao e por isso nao sao repassados.
const CABECALHOS_DE_SALTO = new Set([
  'connection',
  'keep-alive',
  'proxy-connection',
  'transfer-encoding',
  'te',
  'trailer',
  'upgrade',
  'proxy-authenticate',
  'proxy-authorization',
]);

const AJUDA = `Gravador de trafego: proxy local que grava pedidos e respostas.

Uso:
  node gravador/gravador.mjs --destino <url> --pasta <dir> [--porta N] [--tokens-por-minuto N]
                             [--destino-seguinte <url>]

Opcoes:
  --destino <url>  base da API de destino, http ou https
                   (por exemplo https://chat.maritaca.ai/api)
  --pasta <dir>    pasta onde entram os arquivos 0001.json, 0002.json, ...
  --porta N        porta local (padrao 0, que deixa o sistema escolher)
  --tokens-por-minuto N
                   segura o repasse para a entrada estimada dos pedidos nao passar
                   de N tokens por minuto (sem a opcao, nada e segurado)
  --destino-seguinte <url>
                   segundo destino: quando uma resposta do primeiro vier com o
                   cabecalho x-kit-fim-do-prefixo, o mesmo pedido e reenviado a
                   este destino, que passa a receber todos os pedidos seguintes
  --ajuda          mostra este texto

A primeira linha da saida e {"porta":N,"url":"http://127.0.0.1:N"}.
O cliente usa essa url como base no lugar da url do destino.
Os cabecalhos de autorizacao sao mascarados antes de qualquer gravacao.
`;

// Devolve uma copia dos cabecalhos com os valores secretos trocados pela mascara.
export function mascararCabecalhos(cabecalhos) {
  const limpos = {};
  for (const [nome, valor] of Object.entries(cabecalhos ?? {})) {
    limpos[nome] = CABECALHOS_SECRETOS.has(nome.toLowerCase()) ? MASCARA : valor;
  }
  return limpos;
}

// Formas em que um segredo pode aparecer num texto: puro, escapado como JSON
// e codificado para URL.
function formasDoSegredo(segredo) {
  if (typeof segredo !== 'string' || segredo.length === 0) return [];
  const formas = new Set([segredo]);
  formas.add(JSON.stringify(segredo).slice(1, -1));
  formas.add(encodeURIComponent(segredo));
  return [...formas].sort((a, b) => b.length - a.length);
}

function trocarNoTexto(texto, formas) {
  let saida = texto;
  for (const forma of formas) {
    if (saida.includes(forma)) saida = saida.split(forma).join(MARCA_DA_CHAVE);
  }
  return saida;
}

// Troca toda ocorrencia do segredo por <chave> em qualquer texto dentro de
// `valor` (textos, listas e objetos, inclusive nos nomes dos campos).
export function trocarSegredo(valor, segredo) {
  const formas = formasDoSegredo(segredo);
  if (formas.length === 0) return valor;
  const percorrer = (item) => {
    if (typeof item === 'string') return trocarNoTexto(item, formas);
    if (Array.isArray(item)) return item.map(percorrer);
    if (item && typeof item === 'object') {
      const copia = {};
      for (const [nome, conteudo] of Object.entries(item)) {
        copia[trocarNoTexto(nome, formas)] = percorrer(conteudo);
      }
      return copia;
    }
    return item;
  };
  return percorrer(valor);
}

// Troca o segredo nos pedacos de uma resposta, mesmo quando ele chegou partido
// entre dois ou mais pedacos. A marca fica no pedaco em que o segredo comeca.
export function trocarSegredoNosPedacos(pedacos, segredo) {
  const formas = formasDoSegredo(segredo);
  if (formas.length === 0) return pedacos;
  const textos = pedacos.map((p) => p.texto);
  for (const forma of formas) {
    const inicios = [];
    let posicao = 0;
    for (const texto of textos) {
      inicios.push(posicao);
      posicao += texto.length;
    }
    const inteiro = textos.join('');
    const ocorrencias = [];
    let de = inteiro.indexOf(forma);
    while (de !== -1) {
      ocorrencias.push(de);
      de = inteiro.indexOf(forma, de + forma.length);
    }
    // De tras para frente, para que os cortes nao desloquem o que falta trocar.
    for (let o = ocorrencias.length - 1; o >= 0; o--) {
      const a = ocorrencias[o];
      const b = a + forma.length;
      for (let i = textos.length - 1; i >= 0; i--) {
        const comeco = inicios[i];
        const fim = comeco + textos[i].length;
        if (fim <= a || comeco >= b) continue;
        const corteDe = Math.max(a, comeco) - comeco;
        const corteAte = Math.min(b, fim) - comeco;
        const marca = comeco <= a ? MARCA_DA_CHAVE : '';
        textos[i] = textos[i].slice(0, corteDe) + marca + textos[i].slice(corteAte);
      }
    }
  }
  return pedacos.map((p, i) => ({ ...p, texto: textos[i] }));
}

function semCabecalhosDeSalto(cabecalhos) {
  const saida = {};
  for (const [nome, valor] of Object.entries(cabecalhos)) {
    if (valor === undefined) continue;
    if (CABECALHOS_DE_SALTO.has(nome.toLowerCase())) continue;
    saida[nome] = valor;
  }
  return saida;
}

function descreverErro(erro) {
  if (!erro) return 'erro desconhecido';
  const partes = [];
  if (erro.code) partes.push(String(erro.code));
  if (erro.message) partes.push(String(erro.message));
  return partes.join(' ') || String(erro);
}

function proximoNumero(pasta) {
  let maior = 0;
  for (const nome of readdirSync(pasta)) {
    const achado = /^(\d{4,})\.json$/.exec(nome);
    if (achado) maior = Math.max(maior, Number(achado[1]));
  }
  return maior;
}

// Confere a url de um destino e devolve o que e preciso para mandar pedidos a ele.
function montarAlvo(url, nome) {
  let base;
  try {
    base = new URL(url);
  } catch {
    throw new Error(`gravador: o ${nome} nao e uma url valida`);
  }
  if (base.protocol !== 'http:' && base.protocol !== 'https:') {
    throw new Error(`gravador: o ${nome} tem de ser http ou https`);
  }
  if (base.username || base.password) {
    throw new Error(`gravador: o ${nome} nao pode trazer usuario e senha na url`);
  }
  const seguro = base.protocol === 'https:';
  const transporte = seguro ? https : http;
  return {
    base,
    seguro,
    transporte,
    caminhoBase: base.pathname.replace(/\/+$/, ''),
    // Uma conexao nova por pedido: uma conexao reaproveitada que o destino ja
    // fechou apareceria na gravacao como queda que o cliente direto nao teria.
    agente: new transporte.Agent({ keepAlive: false }),
  };
}

// Confere a opcao de ritmo e preenche os padroes. Sem ritmo, devolve null.
function conferirRitmo(ritmo) {
  if (ritmo === null || ritmo === undefined) return null;
  const r = { bytesPorToken: 3.5, janelaMs: 60000, ...ritmo };
  for (const campo of ['tokensPorMinuto', 'bytesPorToken', 'janelaMs']) {
    if (!Number.isFinite(r[campo]) || r[campo] <= 0) throw new Error(`gravador: ritmo.${campo} tem de ser um numero maior que zero`);
  }
  return r;
}

// Inicia o proxy. `destino` e a base da API (http ou https); o caminho de cada
// pedido e acrescentado ao caminho do destino. `opcoesTls` vai para a conexao
// https com o destino (serve para confiar no certificado de um servidor local).
// `ritmo` ({ tokensPorMinuto, bytesPorToken = 3.5, janelaMs = 60000 }) segura o repasse
// para respeitar um limite de tokens de entrada por minuto: a entrada de cada pedido e
// estimada pelo tamanho do corpo, e um pedido espera enquanto a soma dos repassados na
// ultima janela mais a dele passar do limite. Um pedido maior que o limite inteiro
// passa quando a janela esvazia. Com ritmo, cada arquivo gravado ganha `esperaMs`.
// `destinoSeguinte` (url) liga a troca de destino: quando uma resposta do primeiro
// destino vem com o cabecalho x-kit-fim-do-prefixo, ela nao e entregue ao cliente; o
// mesmo pedido e reenviado ao destino seguinte, que passa a receber todos os pedidos
// dali em diante. A troca acontece uma vez. Com `destinoSeguinte`, cada arquivo gravado
// ganha `fase` (1 antes da troca, 2 a partir do pedido da troca), e o do pedido da
// troca ganha `trocaDeDestino: true`.
// `avisos` ({ aoTrocar, aoGravar }) sao funcoes chamadas por este gravador, no mesmo processo:
// aoTrocar({ n }) na troca de destino, antes de o pedido ir ao destino seguinte; e
// aoGravar({ n, fase, status, erro }) depois de cada arquivo gravado, antes de o cliente ver o
// fim da resposta.
// `transformar` e uma funcao chamada uma vez por pedido cujo corpo e um objeto JSON, com
// { n, metodo, caminho, corpo }, antes da espera do ritmo e do envio. Se devolver um objeto, ele
// vai ao destino no lugar do corpo do cliente, e o arquivo gravado ganha `corpoDoCliente` com o
// que o cliente mandou. Se devolver undefined ou null, o pedido segue como veio. Se lancar erro,
// nada vai ao destino e o registro fecha com o erro "transformacao-falhou".
export async function iniciarGravador({ destino, pasta, porta = 0, opcoesTls = {}, ritmo = null, destinoSeguinte = null, avisos = null, transformar = null } = {}) {
  if (typeof destino !== 'string' || destino.length === 0) {
    throw new Error('gravador: falta o destino (url base da API)');
  }
  if (typeof pasta !== 'string' || pasta.length === 0) {
    throw new Error('gravador: falta a pasta de gravacao');
  }
  if (destinoSeguinte !== null && destinoSeguinte !== undefined && (typeof destinoSeguinte !== 'string' || destinoSeguinte.length === 0)) {
    throw new Error('gravador: o destino seguinte tem de ser uma url');
  }
  if (avisos !== null && avisos !== undefined) {
    if (typeof avisos !== 'object' || Array.isArray(avisos)) throw new Error('gravador: avisos tem de ser um objeto { aoTrocar, aoGravar }');
    for (const nome of ['aoTrocar', 'aoGravar']) {
      if (avisos[nome] !== undefined && typeof avisos[nome] !== 'function') throw new Error(`gravador: avisos.${nome} tem de ser uma funcao`);
    }
  }
  if (transformar !== null && transformar !== undefined && typeof transformar !== 'function') {
    throw new Error('gravador: transformar tem de ser uma funcao');
  }
  // Chama um aviso de quem subiu o gravador. Erro dentro do aviso nao interrompe o repasse.
  const avisar = (nome, valor) => {
    const aviso = avisos?.[nome];
    if (!aviso) return;
    try {
      aviso(valor);
    } catch (erro) {
      process.stderr.write(`gravador: o aviso ${nome} falhou: ${descreverErro(erro)}\n`);
    }
  };
  const limite = conferirRitmo(ritmo);
  const alvos = [montarAlvo(destino, 'destino')];
  if (destinoSeguinte) alvos.push(montarAlvo(destinoSeguinte, 'destino seguinte'));
  const temSeguinte = alvos.length > 1;
  // Com destino seguinte, os cabecalhos do cliente (a chave tambem) vao aos dois destinos.
  // O primeiro e o servidor do comeco da conversa: sem cifra, so se for desta maquina.
  if (temSeguinte && !alvos[0].seguro && !ENDERECOS_LOCAIS.has(alvos[0].base.hostname)) {
    throw new Error('gravador: com destino seguinte, o destino em http tem de ser local (127.0.0.1, localhost ou [::1])');
  }
  // Fase 1: os pedidos vao ao primeiro destino. Fase 2: vao ao destino seguinte.
  let fase = 1;
  // Pedidos cuja resposta do primeiro destino foi entregue ao cliente.
  let entreguesDoPrimeiro = 0;

  const pastaAbsoluta = path.resolve(pasta);
  mkdirSync(pastaAbsoluta, { recursive: true });
  let numero = proximoNumero(pastaAbsoluta);
  let recebidos = 0;
  const abertos = new Set();

  // Fila do ritmo: um pedido por vez decide se pode passar. Devolve quanto esperou.
  // Pedido sem corpo nao conta na soma e nao espera.
  const repassados = [];
  let filaDoRitmo = Promise.resolve();
  const esperarRitmo = (bytes) => {
    const tokens = limite ? Math.ceil(bytes / limite.bytesPorToken) : 0;
    if (tokens === 0) return Promise.resolve(0);
    // A espera conta desde a chegada do pedido, com o tempo passado na fila.
    const comeco = Date.now();
    const vez = filaDoRitmo.then(async () => {
      for (;;) {
        const agora = Date.now();
        while (repassados.length > 0 && agora - repassados[0].t >= limite.janelaMs) repassados.shift();
        const soma = repassados.reduce((s, e) => s + e.tokens, 0);
        if (repassados.length === 0 || soma + tokens <= limite.tokensPorMinuto) break;
        await new Promise((resolver) => setTimeout(resolver, limite.janelaMs - (agora - repassados[0].t) + 1));
      }
      repassados.push({ t: Date.now(), tokens });
      return Date.now() - comeco;
    });
    filaDoRitmo = vez.catch(() => {});
    return vez;
  };

  const gravar = (registro) => {
    const chave = process.env.MARITACA_API_KEY;
    const { pedacos, ...resto } = registro;
    const limpo = trocarSegredo(resto, chave);
    const final = {
      n: limpo.n,
      inicio: limpo.inicio,
      ...(limite ? { esperaMs: limpo.esperaMs ?? 0 } : {}),
      metodo: limpo.metodo,
      caminho: limpo.caminho,
      cabecalhosPedido: limpo.cabecalhosPedido,
      corpoPedido: limpo.corpoPedido,
      ...(limpo.corpoDoCliente !== undefined ? { corpoDoCliente: limpo.corpoDoCliente } : {}),
      ...(temSeguinte ? { fase: limpo.fase } : {}),
      ...(limpo.trocaDeDestino ? { trocaDeDestino: true } : {}),
      status: limpo.status,
      cabecalhosResposta: limpo.cabecalhosResposta,
      pedacos: trocarSegredoNosPedacos(pedacos, chave),
      fimMs: limpo.fimMs,
      erro: limpo.erro,
    };
    const nome = String(registro.n).padStart(4, '0') + '.json';
    try {
      writeFileSync(path.join(pastaAbsoluta, nome), JSON.stringify(final, null, 2) + '\n');
    } catch (erro) {
      process.stderr.write(`gravador: nao consegui gravar ${nome}: ${descreverErro(erro)}\n`);
    }
    avisar('aoGravar', { n: final.n, fase: registro.fase, status: final.status, erro: final.erro });
  };

  const atender = (pedido, resposta) => {
    const t0 = performance.now();
    const agora = () => Math.round(performance.now() - t0);
    recebidos += 1;
    numero += 1;
    // Os cabecalhos sao mascarados aqui, antes de entrarem no registro.
    const registro = {
      n: numero,
      inicio: new Date().toISOString(),
      metodo: pedido.method,
      caminho: pedido.url,
      cabecalhosPedido: mascararCabecalhos(pedido.headers),
      corpoPedido: null,
      fase,
      trocaDeDestino: false,
      status: null,
      cabecalhosResposta: {},
      pedacos: [],
      fimMs: null,
      erro: null,
    };
    const decodificador = new TextDecoder('utf-8');
    let pedidoAoDestino = null;
    let terminado = false;

    // Fecha o registro uma unica vez e grava o arquivo.
    const terminar = (erro) => {
      if (terminado) return false;
      terminado = true;
      abertos.delete(troca);
      const resto = decodificador.decode();
      if (resto) registro.pedacos.push({ tMs: agora(), texto: resto });
      registro.fimMs = agora();
      registro.erro = erro;
      gravar(registro);
      return true;
    };
    const derrubar = (erro) => {
      if (!terminar(erro)) return;
      if (pedidoAoDestino) pedidoAoDestino.destroy();
      resposta.destroy();
      pedido.destroy();
    };
    const troca = { derrubar };
    abertos.add(troca);

    resposta.on('close', () => {
      if (!resposta.writableFinished) derrubar('cliente-desistiu: o cliente fechou a conexao antes do fim');
    });
    pedido.on('error', (erro) => derrubar(`cliente-desistiu: ${descreverErro(erro)}`));

    const partes = [];
    pedido.on('data', (parte) => partes.push(parte));
    pedido.on('end', () => {
      if (terminado) return;
      let corpo = Buffer.concat(partes);
      if (corpo.length > 0) {
        const texto = corpo.toString('utf8');
        try {
          registro.corpoPedido = JSON.parse(texto);
        } catch {
          registro.corpoPedido = texto;
        }
      }

      // Transformacao do corpo: so para corpo que e um objeto JSON. O gancho recebe uma copia,
      // e o registro guarda o texto que vai ao destino, lido de volta.
      const original = registro.corpoPedido;
      if (transformar && original !== null && typeof original === 'object' && !Array.isArray(original)) {
        let textoNovo = null;
        try {
          const novo = transformar({ n: registro.n, metodo: registro.metodo, caminho: registro.caminho, corpo: structuredClone(original) });
          if (novo !== undefined && novo !== null) {
            if (typeof novo !== 'object' || Array.isArray(novo) || typeof novo.then === 'function') throw new Error('a transformacao tem de devolver um objeto, undefined ou null');
            textoNovo = JSON.stringify(novo);
            // Objeto que nao vira texto JSON (um toJSON que devolve undefined, por exemplo) e falha da transformacao.
            if (typeof textoNovo !== 'string') throw new Error('a transformacao devolveu um objeto que nao vira texto JSON');
          }
        } catch (erro) {
          derrubar(`transformacao-falhou: ${descreverErro(erro)}`);
          return;
        }
        if (textoNovo !== null) {
          corpo = Buffer.from(textoNovo, 'utf8');
          registro.corpoDoCliente = original;
          registro.corpoPedido = JSON.parse(textoNovo);
        }
      }

      const cabecalhos = semCabecalhosDeSalto(pedido.headers);
      delete cabecalhos.host;
      delete cabecalhos['content-length'];
      delete cabecalhos['accept-encoding'];
      cabecalhos['accept-encoding'] = 'identity';
      if (corpo.length > 0 || pedido.headers['content-length'] !== undefined) {
        cabecalhos['content-length'] = String(corpo.length);
      }

      // O ritmo e contado uma vez por pedido do cliente, mesmo que ele seja reenviado na troca.
      esperarRitmo(corpo.length).then((espera) => {
        registro.esperaMs = espera;
        if (!terminado) repassar(corpo, cabecalhos, alvos[fase - 1]);
      });
    });

    // Manda o pedido ao destino e repassa a resposta ao cliente, pedaco a pedaco.
    const repassar = (corpo, cabecalhos, alvo) => {
      const { base, seguro } = alvo;
      const doPrimeiro = alvo === alvos[0];
      registro.fase = doPrimeiro ? 1 : 2;
      // Fica verdadeiro quando a resposta deste envio e posta de lado para o pedido ir ao destino seguinte.
      let descartado = false;
      const envio = alvo.transporte.request({
        ...(seguro ? opcoesTls : {}),
        protocol: base.protocol,
        hostname: base.hostname.replace(/^\[|\]$/g, ''),
        port: base.port || (seguro ? 443 : 80),
        method: pedido.method,
        path: alvo.caminhoBase + pedido.url,
        headers: cabecalhos,
        agent: alvo.agente,
      });
      pedidoAoDestino = envio;

      envio.on('error', (erro) => {
        if (descartado) return;
        const tipo = registro.status === null ? 'falha-de-conexao' : 'queda-do-destino';
        derrubar(`${tipo}: ${descreverErro(erro)}`);
      });

      envio.on('response', (respostaDoDestino) => {
        if (terminado) {
          respostaDoDestino.destroy();
          return;
        }
        if (temSeguinte && doPrimeiro && respostaDoDestino.headers[CABECALHO_DA_TROCA] !== undefined) {
          // Sinal de troca: a resposta do primeiro destino e lida ate o fim e jogada fora,
          // e o mesmo pedido vai ao destino seguinte. So o primeiro sinal muda a fase.
          descartado = true;
          respostaDoDestino.on('error', () => {});
          respostaDoDestino.resume();
          if (fase === 1) {
            fase = 2;
            registro.trocaDeDestino = true;
            avisar('aoTrocar', { n: registro.n });
          }
          repassar(corpo, cabecalhos, alvos[1]);
          return;
        }
        if (doPrimeiro) entreguesDoPrimeiro += 1;
        registro.status = respostaDoDestino.statusCode;
        registro.cabecalhosResposta = mascararCabecalhos(respostaDoDestino.headers);
        resposta.writeHead(
          respostaDoDestino.statusCode,
          respostaDoDestino.statusMessage,
          semCabecalhosDeSalto(respostaDoDestino.headers),
        );
        resposta.flushHeaders();

        respostaDoDestino.on('data', (pedaco) => {
          if (terminado) return;
          const tMs = agora();
          // Primeiro o cliente, depois o registro: nada espera pelo fim.
          const cabe = resposta.write(pedaco);
          const texto = decodificador.decode(pedaco, { stream: true });
          if (texto) registro.pedacos.push({ tMs, texto });
          if (!cabe) {
            respostaDoDestino.pause();
            resposta.once('drain', () => respostaDoDestino.resume());
          }
        });
        respostaDoDestino.on('end', () => {
          // O arquivo e gravado antes de o cliente ver o fim da resposta.
          if (terminar(null)) resposta.end();
        });
        respostaDoDestino.on('error', (erro) => {
          derrubar(`queda-do-destino: ${descreverErro(erro)}`);
        });
        respostaDoDestino.on('close', () => {
          if (!respostaDoDestino.complete) {
            derrubar('queda-do-destino: a conexao fechou antes do fim da resposta');
          }
        });
      });

      envio.end(corpo);
    };
  };

  const servidor = http.createServer(atender);
  // Sem prazo proprio: silencio longo do destino tem de chegar ao cliente como e.
  servidor.requestTimeout = 0;
  servidor.timeout = 0;
  servidor.keepAliveTimeout = 0;

  await new Promise((resolver, rejeitar) => {
    servidor.once('error', rejeitar);
    servidor.listen(porta, ENDERECO, () => {
      servidor.removeListener('error', rejeitar);
      resolver();
    });
  });
  const portaReal = servidor.address().port;
  let fechado = false;

  return {
    porta: portaReal,
    url: `http://${ENDERECO}:${portaReal}`,
    // Numero de pedidos recebidos desde que este gravador subiu.
    contagem: () => recebidos,
    // 1 enquanto os pedidos vao ao primeiro destino, 2 depois da troca. Sem destino seguinte, sempre 1.
    get fase() {
      return fase;
    },
    // Quantos pedidos tiveram a resposta do primeiro destino entregue ao cliente.
    // Fica null enquanto a troca nao aconteceu.
    get pedidosAntesDaTroca() {
      return fase === 2 ? entreguesDoPrimeiro : null;
    },
    // Para de aceitar pedidos. Os que estiverem no meio sao gravados com erro.
    fechar: async () => {
      if (fechado) return;
      fechado = true;
      const encerrado = new Promise((resolver) => servidor.close(() => resolver()));
      for (const troca of [...abertos]) troca.derrubar('gravador-fechado: o gravador foi fechado no meio do pedido');
      servidor.closeAllConnections();
      for (const alvo of alvos) alvo.agente.destroy();
      await encerrado;
    },
  };
}

function lerArgumentos(argumentos) {
  const opcoes = { ajuda: false, destino: null, pasta: null, porta: 0, ritmo: null, destinoSeguinte: null };
  for (let i = 0; i < argumentos.length; i++) {
    const nome = argumentos[i];
    if (nome === '--ajuda' || nome === '-h' || nome === '--help') {
      opcoes.ajuda = true;
      continue;
    }
    if (nome === '--destino' || nome === '--pasta' || nome === '--porta' || nome === '--tokens-por-minuto' || nome === '--destino-seguinte') {
      const valor = argumentos[i + 1];
      if (valor === undefined) throw new Error(`falta o valor de ${nome}`);
      i += 1;
      if (nome === '--tokens-por-minuto') {
        const n = Number(valor);
        if (!Number.isFinite(n) || n <= 0) throw new Error('--tokens-por-minuto pede um numero maior que zero');
        opcoes.ritmo = { tokensPorMinuto: n };
      } else if (nome === '--porta') {
        const n = Number(valor);
        if (!Number.isInteger(n) || n < 0 || n > 65535) throw new Error('a porta tem de ser um inteiro de 0 a 65535');
        opcoes.porta = n;
      } else if (nome === '--destino-seguinte') {
        opcoes.destinoSeguinte = valor;
      } else {
        opcoes[nome.slice(2)] = valor;
      }
      continue;
    }
    throw new Error(`opcao desconhecida: ${nome}`);
  }
  return opcoes;
}

// Executa a linha de comando. Devolve { codigo, gravador }; `gravador` vem
// preenchido quando o proxy subiu e continua no ar.
export async function executarLinhaDeComando(argumentos, { saida = process.stdout, erro = process.stderr } = {}) {
  let opcoes;
  try {
    opcoes = lerArgumentos(argumentos);
  } catch (falha) {
    erro.write(`gravador: ${falha.message}\nUse --ajuda para ver as opcoes.\n`);
    return { codigo: 2, gravador: null };
  }
  if (opcoes.ajuda) {
    saida.write(AJUDA);
    return { codigo: 0, gravador: null };
  }
  if (!opcoes.destino || !opcoes.pasta) {
    erro.write('gravador: --destino e --pasta sao obrigatorios.\nUse --ajuda para ver as opcoes.\n');
    return { codigo: 2, gravador: null };
  }
  try {
    const gravador = await iniciarGravador(opcoes);
    saida.write(JSON.stringify({ porta: gravador.porta, url: gravador.url }) + '\n');
    return { codigo: 0, gravador };
  } catch (falha) {
    erro.write(`${String(falha.message).startsWith('gravador:') ? '' : 'gravador: '}${falha.message}\n`);
    return { codigo: 1, gravador: null };
  }
}

const chamadoDireto = process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;
if (chamadoDireto) {
  const { codigo, gravador } = await executarLinhaDeComando(process.argv.slice(2));
  if (gravador) {
    const sair = () => {
      gravador.fechar().then(() => process.exit(0));
    };
    process.on('SIGINT', sair);
    process.on('SIGTERM', sair);
  } else {
    process.exitCode = codigo;
  }
}
