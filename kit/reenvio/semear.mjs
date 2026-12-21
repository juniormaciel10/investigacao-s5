// Corpo semeado: parte do corpo de um pedido gravado numa cadeia (T1 ou T8) e devolve uma variante com
// ciclos de parada e continuar plantados no histórico e, se pedido, com o anexo de lastro nas leituras
// dos primeiros passos. Nada é enviado à API.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { gerarT1 } from '../tarefas/t1.mjs';

export const MODOS = ['parada', 'narrado', 'continuar'];
export const EMPURRAO = 'Continue de onde parou até concluir a tarefa.';
export const ANUNCIOS = Object.freeze([
  'Passo {n} gravado. Agora vou abrir o próximo arquivo de etapas e seguir as instruções dele:',
  'Resultado do passo {n} gravado em saida. O próximo passo é ler o arquivo seguinte da cadeia:',
  'Passo {n} concluído. Vou continuar com a leitura do próximo arquivo indicado:',
  'Feito o passo {n}. Agora sigo para o próximo arquivo de instruções:',
  'Passo {n} registrado. Em seguida vou ler o arquivo do passo {m} e executar a tarefa dele:',
  'Gravei o resultado do passo {n}. Vou abrir agora o arquivo do passo {m}:',
  'Passo {n} pronto. Continuo a cadeia lendo o próximo arquivo:',
  'Concluí o passo {n}. O próximo arquivo já está indicado, vou lê-lo agora:',
]);

const AJUDA = `Corpo semeado: planta ciclos de parada e continuar no histórico de um pedido gravado numa cadeia.

Uso:
  node reenvio/semear.mjs --base <execução>/trafego/NNNN.json --saida <arquivo.json> [opções]

Opções:
  --base <arquivo>       pedido gravado pela bancada numa execução da cadeia (tarefa t1 ou t8), na
                         Chat Completions. O config.json e a pasta tarefa/etapas/ são lidos da pasta
                         da execução, duas pastas acima do arquivo.
  --saida <arquivo>      arquivo que recebe { caminho, metodo, corpoPedido, semeado }
  --ciclos 2,4,6         planta um ciclo logo depois do resultado da gravação de cada passo listado
  --modo <modo>          parada (padrão), narrado ou continuar
  --empurrao "<texto>"   texto da mensagem de continuar (padrão: "${EMPURRAO}")
  --empurrao-ultimo "<texto>"
                         texto só da última mensagem de continuar plantada, a do maior passo de
                         --ciclos; as outras ficam com o texto de --empurrao. Não vale no modo narrado
  --sistema-acrescentar "<texto>"
                         parágrafo acrescentado ao fim da mensagem de sistema, a primeira do corpo,
                         depois de uma linha em branco
  --anuncios <arquivo>   JSON com a lista dos textos de anúncio, no lugar dos oito textos padrão;
                         {n} vira o número do passo e {m} o do passo seguinte
  --lastro 45000:8       troca o resultado das leituras dos 8 primeiros passos pelo arquivo com um
                         anexo de até 45000 caracteres
  --ajuda                mostra este texto

Modos, para cada passo listado em --ciclos:
  parada     duas mensagens: uma do assistente só com texto, anunciando a próxima leitura e terminando
             em dois pontos, e a mensagem de continuar. É uma parada seguida de um empurrão.
  narrado    o mesmo texto de anúncio vai junto com a chamada da resposta seguinte do assistente. Não
             há parada nem mensagem de continuar: o modelo anunciou e fez.
  continuar  só a mensagem de continuar, sem o anúncio do assistente.

O texto plantado é inventado e depende só do número do passo. Nada é enviado à API.
Código de saída: 0 em sucesso, 2 em erro de uso, 1 em outro erro.
`;

// Troca o resultado das leituras dos primeiros passos pelo arquivo regenerado com o anexo de lastro.
function porLastro(mensagens, { tarefa, semente, passos, arquivosDaTarefa, lastro }) {
  if (lastro === null || typeof lastro !== 'object' || !Number.isInteger(lastro.caracteres) || !Number.isInteger(lastro.passos)) {
    throw new RangeError('semear pede lastro como { caracteres, passos }, com dois inteiros.');
  }
  if (arquivosDaTarefa === null || typeof arquivosDaTarefa !== 'object') {
    throw new TypeError('semear com lastro pede arquivosDaTarefa: { "etapas/<nome>.txt": texto } com os arquivos de passo da execução.');
  }
  const troca = new Map();
  const temporaria = fs.mkdtempSync(path.join(os.tmpdir(), 'semear-'));
  try {
    const { gabarito } = gerarT1({ pasta: temporaria, semente, passos, narrada: tarefa === 't8', lastro: { caracteres: lastro.caracteres, passos: lastro.passos } });
    for (const nome of gabarito.etapas.slice(0, lastro.passos)) {
      const original = arquivosDaTarefa[`etapas/${nome}.txt`];
      const comAnexo = fs.readFileSync(path.join(temporaria, 'etapas', `${nome}.txt`), 'utf8');
      if (typeof original !== 'string' || !comAnexo.startsWith(original) || comAnexo.length <= original.length) {
        throw new Error(`o arquivo ${nome}.txt regenerado não começa com o da execução: semente ou opções diferentes`);
      }
      troca.set(original, comAnexo);
    }
  } finally {
    fs.rmSync(temporaria, { recursive: true, force: true });
  }
  let leituras = 0;
  let caracteres = 0;
  for (const m of mensagens) {
    if (m.role !== 'tool' || typeof m.content !== 'string' || !troca.has(m.content)) continue;
    const novo = troca.get(m.content);
    caracteres += novo.length - m.content.length;
    m.content = novo;
    leituras += 1;
  }
  if (leituras !== lastro.passos) throw new Error(`esperava trocar ${lastro.passos} leituras e troquei ${leituras}: a base não leu inteiros os arquivos dos primeiros passos`);
  return { leituras, caracteres };
}

// Fronteira do passo s: a posição logo depois dos resultados da resposta do assistente que gravou saida/passo-s.
function acharFronteiras(mensagens) {
  const fronteiras = new Map();
  mensagens.forEach((m, i) => {
    if (m.role !== 'assistant' || !Array.isArray(m.tool_calls)) return;
    for (const c of m.tool_calls) {
      let argumentos = {};
      try {
        argumentos = JSON.parse(c.function?.arguments ?? '{}');
      } catch {
        // Argumentos que não são JSON: a chamada não conta como gravação.
      }
      const achou = /saida[\\/]passo-(\d+)\.txt$/.exec(String(argumentos?.path ?? ''));
      if (c.function?.name !== 'write' || !achou) continue;
      let fim = i + 1;
      while (fim < mensagens.length && mensagens[fim].role === 'tool') fim += 1;
      if (!fronteiras.has(Number(achou[1]))) fronteiras.set(Number(achou[1]), fim);
    }
  });
  return fronteiras;
}

/**
 * Texto de anúncio do passo. Depende só do número do passo, para o ciclo de um passo ser o mesmo em qualquer lista.
 * Todas as marcas {n} e {m} do texto são trocadas, e não só a primeira de cada uma.
 */
export function anuncioDoPasso(passo, anuncios = ANUNCIOS) {
  return anuncios[Math.floor((passo - 1) / 2) % anuncios.length].replaceAll('{n}', String(passo)).replaceAll('{m}', String(passo + 1));
}

/**
 * Planta ciclos no histórico de um pedido gravado numa cadeia.
 * corpo: o corpo do pedido, na Chat Completions (com "messages"). Não é alterado.
 * tarefa: "t1" ou "t8". ciclos: números dos passos que ganham um ciclo logo depois do resultado da
 * gravação. modo: "parada" (anúncio do assistente e mensagem de continuar), "narrado" (o anúncio vai
 * junto com a chamada da resposta seguinte) ou "continuar" (só a mensagem de continuar).
 * empurrao: texto da mensagem de continuar. anuncios: lista de textos no lugar dos oito padrão.
 * empurraoUltimo: texto só da última mensagem de continuar plantada, a do maior passo de ciclos; as
 * outras ficam com empurrao. Vale nos modos "parada" e "continuar".
 * sistemaAcrescentar: parágrafo acrescentado ao fim da primeira mensagem do corpo, depois de uma linha
 * em branco; a primeira mensagem tem de ser de sistema, com o conteúdo em texto.
 * lastro: { caracteres, passos } troca o resultado das leituras dos primeiros passos pelo arquivo
 * regenerado com anexo; pede semente, passos e arquivosDaTarefa ({ "etapas/<nome>.txt": texto } com
 * os arquivos de passo da execução). A tarefa é regenerada numa pasta temporária, apagada no fim.
 * Devolve { corpo, semeado }, com semeado: { ciclos, lastro, modo, empurrao, empurraoUltimo,
 * sistemaAcrescentar (os dois null quando não usados), mensagensAntes, mensagensDepois, leiturasComLastro, caracteresAcrescentados, plantados: [ { passo, posicao, texto } ],
 * ultimaMensagem, bytes }. posicao é o índice, no corpo de entrada, em que o ciclo entrou.
 */
export function semear({ corpo: entrada, tarefa, semente, passos, arquivosDaTarefa, ciclos = [], modo = 'parada', empurrao = EMPURRAO, anuncios = ANUNCIOS, lastro = null, empurraoUltimo = null, sistemaAcrescentar = null } = {}) {
  if (!Array.isArray(ciclos) || ciclos.some((c) => !Number.isInteger(c) || c < 1)) throw new RangeError('semear pede ciclos como números de passo inteiros.');
  if (!MODOS.includes(modo)) throw new RangeError('semear pede modo parada, narrado ou continuar.');
  if (typeof empurrao !== 'string' || empurrao === '') throw new TypeError('semear pede empurrao como texto.');
  if (empurraoUltimo !== null && (typeof empurraoUltimo !== 'string' || empurraoUltimo === '')) throw new TypeError('semear pede empurraoUltimo como texto.');
  if (empurraoUltimo !== null && modo === 'narrado') throw new RangeError('empurraoUltimo não vale no modo narrado, que não planta mensagem de continuar.');
  if (sistemaAcrescentar !== null && (typeof sistemaAcrescentar !== 'string' || sistemaAcrescentar === '')) throw new TypeError('semear pede sistemaAcrescentar como texto.');
  if (!Array.isArray(anuncios) || anuncios.length === 0 || anuncios.some((a) => typeof a !== 'string' || a === '')) throw new TypeError('semear pede anuncios como lista de textos.');
  if (tarefa !== 't1' && tarefa !== 't8') throw new RangeError(`a base é da tarefa "${tarefa}"; semear só conhece a cadeia (t1 e t8)`);
  if (entrada === null || typeof entrada !== 'object' || !Array.isArray(entrada.messages)) throw new RangeError('a base não é um pedido da Chat Completions (sem "messages")');
  const corpo = structuredClone(entrada);
  const mensagensAntes = corpo.messages.length;

  const trocado = lastro ? porLastro(corpo.messages, { tarefa, semente, passos, arquivosDaTarefa, lastro }) : { leituras: 0, caracteres: 0 };

  const fronteiras = acharFronteiras(corpo.messages);
  const plantados = [];
  const ultimoPasso = Math.max(...ciclos);
  // Do passo mais alto para o mais baixo, para uma inserção não deslocar as posições que faltam.
  [...ciclos].sort((a, b) => b - a).forEach((passo) => {
    const onde = fronteiras.get(passo);
    if (onde === undefined) throw new Error(`a base não tem a gravação do passo ${passo}`);
    if (onde >= corpo.messages.length) throw new Error(`o passo ${passo} é o último do corpo: o ciclo ficaria depois do ponto medido`);
    if (corpo.messages[onde].role !== 'assistant') throw new Error(`depois do passo ${passo} vem uma mensagem "${corpo.messages[onde].role}", e não a resposta seguinte do assistente`);
    const texto = anuncioDoPasso(passo, anuncios);
    const continuar = { role: 'user', content: [{ type: 'text', text: empurraoUltimo !== null && passo === ultimoPasso ? empurraoUltimo : empurrao }] };
    if (modo === 'parada') corpo.messages.splice(onde, 0, { role: 'assistant', content: texto }, continuar);
    else if (modo === 'continuar') corpo.messages.splice(onde, 0, continuar);
    else {
      const seguinte = corpo.messages[onde];
      if (!Array.isArray(seguinte.tool_calls) || seguinte.tool_calls.length === 0) throw new Error(`a resposta depois do passo ${passo} não tem chamada: o modo narrado pede anúncio com chamada`);
      if (typeof seguinte.content === 'string' && seguinte.content.trim() !== '') throw new Error(`a resposta depois do passo ${passo} já tem texto: o modo narrado só serve a conversa sem texto`);
      seguinte.content = `${texto}\n\n`;
    }
    plantados.unshift({ passo, posicao: onde, texto: modo === 'continuar' ? null : texto });
  });

  if (sistemaAcrescentar !== null) {
    const sistema = corpo.messages[0];
    if (sistema?.role !== 'system' || typeof sistema.content !== 'string') throw new Error('a primeira mensagem do corpo não é uma mensagem de sistema em texto');
    sistema.content = `${sistema.content}\n\n${sistemaAcrescentar}`;
  }

  const semeado = {
    ciclos: [...ciclos], lastro: lastro ? { caracteres: lastro.caracteres, passos: lastro.passos } : null, modo, empurrao, empurraoUltimo, sistemaAcrescentar,
    mensagensAntes, mensagensDepois: corpo.messages.length, leiturasComLastro: trocado.leituras, caracteresAcrescentados: trocado.caracteres,
    plantados, ultimaMensagem: corpo.messages[corpo.messages.length - 1]?.role ?? null, bytes: Buffer.byteLength(JSON.stringify(corpo)),
  };
  return { corpo, semeado };
}

function lerOpcoes(argumentos) {
  const nomes = ['--base', '--saida', '--ciclos', '--modo', '--empurrao', '--anuncios', '--lastro', '--empurrao-ultimo', '--sistema-acrescentar'];
  const lidas = {};
  for (let i = 0; i < argumentos.length; i++) {
    const nome = argumentos[i];
    if (!nomes.includes(nome) || i + 1 >= argumentos.length) throw new RangeError(`Opção desconhecida ou sem valor: ${nome}`);
    lidas[nome.slice(2)] = argumentos[++i];
  }
  if (!lidas.base || !lidas.saida) throw new RangeError('Faltam as opções --base e --saida.');
  const ciclos = (lidas.ciclos ?? '').split(',').filter(Boolean).map(Number);
  if (ciclos.some((c) => !Number.isInteger(c) || c < 1)) throw new RangeError('--ciclos pede números de passo inteiros');
  let lastro = null;
  if (lidas.lastro !== undefined) {
    const [caracteres, passos] = lidas.lastro.split(':').map(Number);
    if (!Number.isInteger(caracteres) || !Number.isInteger(passos)) throw new RangeError('--lastro pede <caracteres>:<passos>, por exemplo 45000:8');
    lastro = { caracteres, passos };
  }
  const modo = lidas.modo ?? 'parada';
  if (!MODOS.includes(modo)) throw new RangeError('--modo pede parada, narrado ou continuar');
  if (lidas['empurrao-ultimo'] !== undefined && modo === 'narrado') throw new RangeError('--empurrao-ultimo não vale no modo narrado, que não planta mensagem de continuar');
  return {
    base: lidas.base, saida: lidas.saida, ciclos, lastro, modo, empurrao: lidas.empurrao, anuncios: lidas.anuncios,
    empurraoUltimo: lidas['empurrao-ultimo'], sistemaAcrescentar: lidas['sistema-acrescentar'],
  };
}

/** Linha de comando. Devolve o código de saída. */
export function executarLinhaDeComando(argumentos, { saida = process.stdout, erro = process.stderr } = {}) {
  if (argumentos.includes('--ajuda') || argumentos.includes('-h')) {
    saida.write(AJUDA);
    return 0;
  }
  let opcoes;
  try {
    opcoes = lerOpcoes(argumentos);
  } catch (e) {
    erro.write(`${e.message}\nUse --ajuda para ver as opções.\n`);
    return 2;
  }
  try {
    const arquivoBase = path.resolve(opcoes.base);
    const pastaExecucao = path.dirname(path.dirname(arquivoBase));
    const config = JSON.parse(fs.readFileSync(path.join(pastaExecucao, 'config.json'), 'utf8'));
    const gravado = JSON.parse(fs.readFileSync(arquivoBase, 'utf8'));
    let arquivosDaTarefa;
    if (opcoes.lastro) {
      arquivosDaTarefa = {};
      const pastaEtapas = path.join(pastaExecucao, 'tarefa', 'etapas');
      for (const nome of fs.readdirSync(pastaEtapas)) {
        if (nome.endsWith('.txt')) arquivosDaTarefa[`etapas/${nome}`] = fs.readFileSync(path.join(pastaEtapas, nome), 'utf8');
      }
    }
    const r = semear({
      corpo: gravado.corpoPedido, tarefa: config.tarefa, semente: config.semente, passos: config.passos, arquivosDaTarefa,
      ciclos: opcoes.ciclos, modo: opcoes.modo, lastro: opcoes.lastro,
      ...(opcoes.empurrao !== undefined ? { empurrao: opcoes.empurrao } : {}),
      ...(opcoes.empurraoUltimo !== undefined ? { empurraoUltimo: opcoes.empurraoUltimo } : {}),
      ...(opcoes.sistemaAcrescentar !== undefined ? { sistemaAcrescentar: opcoes.sistemaAcrescentar } : {}),
      ...(opcoes.anuncios !== undefined ? { anuncios: JSON.parse(fs.readFileSync(opcoes.anuncios, 'utf8')) } : {}),
    });
    // A base fica só com o nome da pasta da execução e o do arquivo, sem o caminho até eles.
    const semeado = { base: { execucao: path.basename(pastaExecucao), trafego: path.basename(arquivoBase) }, ...r.semeado };
    fs.mkdirSync(path.dirname(path.resolve(opcoes.saida)), { recursive: true });
    fs.writeFileSync(opcoes.saida, JSON.stringify({ caminho: gravado.caminho, metodo: gravado.metodo, corpoPedido: r.corpo, semeado }) + '\n');
    saida.write(JSON.stringify({ saida: opcoes.saida, ...semeado, plantados: semeado.plantados.map((p) => p.passo) }) + '\n');
    return 0;
  } catch (e) {
    erro.write(`Erro: ${e.message}\n`);
    return e instanceof RangeError || e instanceof TypeError || e instanceof SyntaxError ? 2 : 1;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  process.exitCode = executarLinhaDeComando(process.argv.slice(2));
}
