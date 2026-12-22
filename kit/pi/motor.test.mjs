// Testes do motor que não precisam do Pi instalado: as funções puras e o controle do processo,
// com um programa de mentira no lugar do Pi.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  criarMotor,
  criarLeitorJSONL,
  respostaDeMensagem,
  montarArgumentos,
  montarAmbiente,
  mensagemVaiPelaEntrada,
  resolverBinarioPi,
  escolherBinario,
  lerVersaoDoPi,
  VARIAVEL_DO_BINARIO,
  FERRAMENTAS_PADRAO,
  FERRAMENTAS_COM_EXTENSOES,
  EXTENSAO_RETOMADA,
  EXTENSAO_CERCA,
} from './motor.mjs';

process.env.MARITACA_API_KEY = 'chave-de-teste-motor-123';

const temporarias = [];
function pastaNova(prefixo = 'motor-pi-') {
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), prefixo));
  temporarias.push(pasta);
  return pasta;
}
test.after(() => {
  for (const pasta of temporarias) fs.rmSync(pasta, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
});

function vivo(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch (erro) {
    return erro.code === 'EPERM';
  }
}

async function esperarMorrer(pid, prazoMs = 5000) {
  const fim = Date.now() + prazoMs;
  while (Date.now() < fim) {
    if (!vivo(pid)) return true;
    await new Promise((r) => setTimeout(r, 50));
  }
  return !vivo(pid);
}

// Programa que imita a saída do Pi. O comportamento sai do começo da mensagem recebida.
const PI_DE_MENTIRA = `
import fs from 'node:fs';
import { spawn } from 'node:child_process';
const args = process.argv.slice(2);
const corte = args.indexOf('--');
let mensagem = corte === -1 ? null : args[corte + 1];
if (mensagem === null) {
  const pedacos = [];
  for await (const pedaco of process.stdin) pedacos.push(pedaco);
  mensagem = Buffer.concat(pedacos).toString('utf8');
}
const emitir = (o) => process.stdout.write(JSON.stringify(o) + '\\n');
const assistente = (texto, stopReason = 'stop', extra = {}) => ({ role: 'assistant', content: [{ type: 'text', text: texto }], stopReason, usage: { input: 10, output: 5, cacheRead: 3, cacheWrite: 0, reasoning: 2 }, responseId: 'resp-de-mentira', ...extra });
emitir({ type: 'session', version: 3, id: 'sessao-de-mentira', cwd: process.cwd() });
emitir({ type: 'agent_start' });
emitir({ type: 'message_end', message: { role: 'user', content: mensagem } });
if (mensagem.startsWith('dormir')) {
  const neto = spawn(process.execPath, ['-e', 'setInterval(() => {}, 1000)'], { stdio: 'ignore' });
  fs.writeFileSync('pids.json', JSON.stringify({ filho: process.pid, neto: neto.pid }));
  emitir({ type: 'message_start', message: { role: 'assistant', content: [] } });
  setInterval(() => {}, 1000);
} else if (mensagem.startsWith('sem-fim')) {
  fs.writeFileSync('pids.json', JSON.stringify({ filho: process.pid }));
  let n = 0;
  setInterval(() => {
    n += 1;
    emitir({ type: 'message_start', message: { role: 'assistant', content: [] } });
    emitir({ type: 'message_end', message: { role: 'assistant', content: [{ type: 'toolCall', id: 'c' + n, name: 'read', arguments: { path: 'a.txt' } }], stopReason: 'toolUse', usage: {} } });
  }, 15);
} else if (mensagem.startsWith('quebrar')) {
  process.stderr.write('falha de mentira com a chave ' + process.env.MARITACA_API_KEY + '\\n');
  process.exit(3);
} else if (mensagem.startsWith('erro-do-modelo')) {
  emitir({ type: 'message_start', message: { role: 'assistant', content: [] } });
  emitir({ type: 'message_end', message: { role: 'assistant', content: [], stopReason: 'error', errorMessage: '500 erro interno de mentira', usage: {} } });
  emitir({ type: 'agent_settled', aborted: false });
} else {
  emitir({ type: 'message_start', message: { role: 'assistant', content: [] } });
  const relato = {
    mensagem,
    args: corte === -1 ? args : args.slice(0, corte),
    cwd: process.cwd(),
    variaveisPi: Object.keys(process.env).filter((k) => k.toUpperCase().startsWith('PI_')),
    variaveis: Object.keys(process.env).sort(),
    retomada: Object.fromEntries(Object.entries(process.env).filter(([k]) => k.startsWith('KIT_RETOMADA_'))),
    casa: process.env.HOME,
    perfilDoUsuario: process.env.USERPROFILE,
    temChave: process.env.MARITACA_API_KEY === 'chave-de-teste-motor-123',
  };
  // Separadores de linha do Unicode dentro do texto não podem quebrar o registro.
  emitir({ type: 'message_end', message: assistente('linha\\u2028outra\\u2029fim ' + JSON.stringify(relato)) });
  emitir({ type: 'agent_end', messages: [], willRetry: false });
  emitir({ type: 'agent_settled', aborted: false });
}
`;

function prepararMentira() {
  const raiz = pastaNova();
  const binario = path.join(raiz, 'pi-de-mentira.mjs');
  fs.writeFileSync(binario, PI_DE_MENTIRA);
  const pastaTarefa = path.join(raiz, 'tarefa');
  fs.mkdirSync(pastaTarefa);
  return { raiz, binario, pastaTarefa, pastaRegistro: path.join(raiz, 'registro') };
}

function relatoDe(resposta) {
  return JSON.parse(resposta.texto.slice(resposta.texto.indexOf('{')));
}

test('criarLeitorJSONL separa so por \\n, aceita \\r\\n, pedacos cortados e separadores do Unicode', () => {
  const registros = [{ a: 1, texto: 'linha\u2028outra\u2029fim é ção' }, { b: [1, 2] }, { c: 'último' }];
  const bytes = Buffer.from(`${JSON.stringify(registros[0])}\r\n${JSON.stringify(registros[1])}\n\nlixo que não é json\n${JSON.stringify(registros[2])}`, 'utf8');
  for (const tamanho of [1, 2, 3, 7, 64, bytes.length]) {
    const leitor = criarLeitorJSONL();
    const saida = [];
    for (let i = 0; i < bytes.length; i += tamanho) saida.push(...leitor.alimentar(bytes.subarray(i, i + tamanho)));
    saida.push(...leitor.finalizar());
    assert.deepEqual(saida, registros, `pedaços de ${tamanho} bytes`);
  }
});

test('respostaDeMensagem: texto, chamadas com argumentos em texto JSON, fim normalizado e uso', () => {
  const r = respostaDeMensagem({
    role: 'assistant',
    content: [
      { type: 'thinking', thinking: 'pensando' },
      { type: 'text', text: 'Vou ler. ' },
      { type: 'toolCall', id: 'call_1', name: 'read', arguments: { path: 'INICIO.txt' } },
      { type: 'text', text: 'Pronto.' },
    ],
    stopReason: 'toolUse',
    usage: { input: 100, output: 20, cacheRead: 900, cacheWrite: 0, reasoning: 7 },
    responseId: 'resp_1',
  }, 42);
  assert.deepEqual(r, {
    texto: 'Vou ler. Pronto.',
    chamadas: [{ id: 'call_1', nome: 'read', argumentos: '{"path":"INICIO.txt"}' }],
    finishReason: 'tool_calls',
    finishReasonBruto: 'toolUse',
    uso: { entrada: 100, cache: 900, saida: 20, raciocinio: 7 },
    duracaoMs: 42,
    idResposta: 'resp_1',
    erro: null,
  });
  assert.equal(respostaDeMensagem({ content: [], stopReason: 'stop' }).finishReason, 'stop');
  assert.equal(respostaDeMensagem({ content: [], stopReason: 'length' }).finishReason, 'length');
  const falha = respostaDeMensagem({ content: [], stopReason: 'error', errorMessage: '429 limite' });
  assert.equal(falha.finishReason, 'error');
  assert.equal(falha.erro, '429 limite');
  assert.deepEqual(respostaDeMensagem({}).uso, { entrada: 0, cache: 0, saida: 0, raciocinio: 0 });
});

test('montarArgumentos: isolamento, modelo, nivel, ferramentas, instrucoes, extensoes e --continue', () => {
  const base = { pastaPerfil: '/p', pastaSessoes: '/s', modelo: 'S5', nivel: 'high', ferramentas: FERRAMENTAS_PADRAO };
  const primeira = montarArgumentos({ ...base, continuar: false, mensagem: 'Olá' });
  const texto = primeira.join(' ');
  for (const trecho of [
    '--mode json', '--agent-dir /p', '--session-dir /s', '--no-extensions', '--no-skills', '--no-context-files', '--no-mcp',
    '--no-prompt-templates', '--no-themes', '--offline', '--no-approve', '--model maritaca/S5', '--thinking high',
    '--tools read,write,edit,ls,grep,find',
  ]) assert.ok(texto.includes(trecho), trecho);
  assert.equal(texto.includes('bash'), false);
  assert.equal(primeira.includes('--continue'), false);
  assert.deepEqual(primeira.slice(-2), ['--', 'Olá']);

  const seguinte = montarArgumentos({ ...base, continuar: true, mensagem: '--help', instrucoes: '/i.md', extensoes: ['/a.ts', '/b.ts'] });
  assert.ok(seguinte.includes('--continue'));
  assert.deepEqual(seguinte.slice(-2), ['--', '--help']);
  assert.equal(seguinte[seguinte.indexOf('--append-system-prompt') + 1], '/i.md');
  assert.deepEqual(seguinte.filter((a, i) => seguinte[i - 1] === '-e'), ['/a.ts', '/b.ts']);

  const pelaEntrada = montarArgumentos({ ...base, continuar: false, mensagem: null });
  assert.equal(pelaEntrada.includes('--'), false);
});

test('mensagemVaiPelaEntrada: arroba no comeco e mensagem longa', () => {
  assert.equal(mensagemVaiPelaEntrada('Continue de onde parou.'), false);
  assert.equal(mensagemVaiPelaEntrada('-começa com traço'), false);
  assert.equal(mensagemVaiPelaEntrada('@arquivo.txt leia'), true);
  assert.equal(mensagemVaiPelaEntrada('a'.repeat(8001)), true);
});

test('montarAmbiente: so PATH, sistema e chave; nenhuma variavel PI_; pasta de usuario trocada', () => {
  const casa = path.join(pastaNova(), 'casa');
  const ambiente = montarAmbiente({
    pastaCasa: casa,
    chave: 'chave-de-teste-1',
    ambiente: {
      Path: '/bin', SystemRoot: 'X:\\Sistema', PI_CODING_AGENT: 'true', PI_SESSION_ID: 'x', PI_PACKAGE_DIR: '/pi',
      pi_minuscula: '1', OPENAI_API_KEY: 'chave-de-teste-outra', HOME: '/casa/alguem', USERPROFILE: 'X:\\alguem', OUTRA: '1', LANG: 'pt_BR.UTF-8',
    },
  });
  assert.equal(ambiente.Path, '/bin');
  assert.equal(ambiente.SystemRoot, 'X:\\Sistema');
  assert.equal(ambiente.LANG, 'pt_BR.UTF-8');
  assert.equal(ambiente.MARITACA_API_KEY, 'chave-de-teste-1');
  assert.equal(ambiente.HOME, casa);
  assert.equal(ambiente.USERPROFILE, casa);
  assert.deepEqual(Object.keys(ambiente).filter((k) => k.toUpperCase().startsWith('PI_')), []);
  assert.equal('OPENAI_API_KEY' in ambiente, false);
  assert.equal('OUTRA' in ambiente, false);
  assert.ok(fs.statSync(ambiente.TEMP).isDirectory());
  assert.ok(ambiente.TEMP.startsWith(casa));
  assert.equal(ambiente.NODE_DISABLE_COMPILE_CACHE, '1');
});

test('resolverBinarioPi: arquivo JavaScript, atalho .cmd, script de shell, lancador do instalador e erro claro', () => {
  const raiz = pastaNova();
  const js = path.join(raiz, 'entrada.js');
  fs.writeFileSync(js, '// entrada\n');
  assert.deepEqual(resolverBinarioPi(js), { comando: process.execPath, argumentos: [fs.realpathSync(js)], entrada: fs.realpathSync(js) });

  // Atalho do npm no Windows: o caminho do JavaScript vem depois de %dp0%.
  const pacote = path.join(raiz, 'node_modules', 'pacote', 'dist');
  fs.mkdirSync(pacote, { recursive: true });
  fs.writeFileSync(path.join(pacote, 'cli.js'), '// cli\n');
  const cmd = path.join(raiz, 'pi.cmd');
  fs.writeFileSync(cmd, '@ECHO off\r\n"%_prog%"  "%dp0%\\node_modules\\pacote\\dist\\cli.js" %*\r\n');
  assert.equal(resolverBinarioPi(cmd).entrada, fs.realpathSync(path.join(pacote, 'cli.js')));
  assert.equal(resolverBinarioPi(cmd).comando, process.execPath);

  // Script de shell que chama o node com um arquivo ao lado.
  const sh = path.join(raiz, 'pi-sh');
  fs.writeFileSync(sh, '#!/bin/sh\nbasedir=$(dirname "$0")\nexec node "$basedir/entrada.js" "$@"\n');
  assert.equal(resolverBinarioPi(sh).entrada, fs.realpathSync(js));

  // Lançador do instalador: bin/pi-launcher.js aponta para install/releases/<versão>.
  const agente = path.join(raiz, 'agente');
  const bin = path.join(agente, 'bin');
  const dist = path.join(agente, 'install', 'releases', '9.9.9', 'node_modules', '@earendil-works', 'pi-coding-agent');
  fs.mkdirSync(bin, { recursive: true });
  fs.mkdirSync(path.join(dist, 'dist'), { recursive: true });
  fs.writeFileSync(path.join(agente, 'install', 'current-version'), '9.9.9\n');
  fs.writeFileSync(path.join(dist, 'package.json'), JSON.stringify({ bin: { pi: 'dist/cli.js' } }));
  fs.writeFileSync(path.join(dist, 'dist', 'cli.js'), '// cli\n');
  fs.writeFileSync(path.join(bin, 'pi-launcher.js'), '// lançador\n');
  fs.writeFileSync(path.join(bin, 'pi.cmd'), '@ECHO off\r\n"%node%" "%~dp0pi-launcher.js" %*\r\n');
  assert.equal(resolverBinarioPi(path.join(bin, 'pi.cmd')).entrada, fs.realpathSync(path.join(dist, 'dist', 'cli.js')));
  // Sem a instalação ao lado, fica o próprio lançador.
  fs.rmSync(path.join(agente, 'install'), { recursive: true, force: true });
  assert.equal(resolverBinarioPi(path.join(bin, 'pi.cmd')).entrada, fs.realpathSync(path.join(bin, 'pi-launcher.js')));

  // Procura no PATH dado.
  const separador = path.delimiter;
  if (process.platform === 'win32') {
    const achado = resolverBinarioPi('entrada', { PATH: `${path.join(raiz, 'nada')}${separador}${raiz}` });
    assert.equal(achado.entrada, fs.realpathSync(js));
  }

  assert.throws(() => resolverBinarioPi('comando-que-nao-existe-xyz', { PATH: raiz }), /não encontrado no PATH/);
  assert.throws(() => resolverBinarioPi(path.join(raiz, 'nao-existe.js')), /não encontrado/);
});

test('criarMotor recusa opcoes invalidas e exige a chave no ambiente', async () => {
  const { binario, pastaTarefa, pastaRegistro } = prepararMentira();
  await assert.rejects(criarMotor({ baseUrl: 'http://127.0.0.1:9', binario }), /pastaTarefa/);
  await assert.rejects(criarMotor({ pastaTarefa, binario }), /baseUrl/);
  await assert.rejects(criarMotor({ pastaTarefa: path.join(pastaTarefa, 'nao-existe'), baseUrl: 'http://127.0.0.1:9', binario }), /não existe/);
  await assert.rejects(criarMotor({ pastaTarefa, baseUrl: 'http://127.0.0.1:9', binario, nivel: 'altissimo' }), /Nível/);
  await assert.rejects(criarMotor({ pastaTarefa, baseUrl: 'http://127.0.0.1:9', binario, ferramentas: [] }), /ferramentas/);
  await assert.rejects(criarMotor({ pastaTarefa, baseUrl: 'http://127.0.0.1:9', binario, instrucoes: path.join(pastaTarefa, 'x.md') }), /instruções/);
  await assert.rejects(criarMotor({ pastaTarefa, baseUrl: 'http://127.0.0.1:9', binario, extensoes: [path.join(pastaTarefa, 'x.ts')] }), /Extensão/);
  const chave = process.env.MARITACA_API_KEY;
  delete process.env.MARITACA_API_KEY;
  try {
    await assert.rejects(criarMotor({ pastaTarefa, baseUrl: 'http://127.0.0.1:9', binario, pastaRegistro }), /MARITACA_API_KEY/);
  } finally {
    process.env.MARITACA_API_KEY = chave;
  }
});

test('processo: argumentos, pasta de trabalho, ambiente sem PI_ e mensagem inteira com acento, aspas e quebra de linha', async () => {
  const { binario, pastaTarefa, pastaRegistro } = prepararMentira();
  process.env.PI_VARIAVEL_DE_TESTE = 'nao-pode-passar';
  process.env.PI_CODING_AGENT_DIR = path.join(pastaTarefa, 'perfil-que-nao-pode-ser-usado');
  let motor;
  try {
    motor = await criarMotor({ pastaTarefa, baseUrl: 'http://127.0.0.1:9', api: 'chat', modelo: 'S5-nano', esforco: 'low', pastaRegistro, binario, prazoMs: 30000 });
    const mensagens = [
      'Olá: "aspas duplas", \'simples\', ação, ü\nsegunda linha\r\nterceira\tcom tab %PATH% $HOME ^ & | < > \\ "\\" fim\\',
      '--traço no começo',
      '@arroba no começo\ne "aspas"',
      `longa: ${'é"\n'.repeat(4000)}`,
    ];
    for (const [i, mensagem] of mensagens.entries()) {
      const r = await motor.enviar(mensagem);
      assert.equal(r.encerramento, 'assentou', r.erro ?? '');
      assert.equal(r.erro, null);
      assert.equal(r.respostas.length, 1);
      assert.equal(r.ultimoTexto, r.respostas[0].texto);
      assert.ok(r.ultimoTexto.startsWith('linha\u2028outra\u2029fim '));
      const relato = relatoDe(r.respostas[0]);
      assert.equal(relato.mensagem, mensagem, `mensagem ${i + 1}`);
      assert.equal(fs.realpathSync(relato.cwd), fs.realpathSync(pastaTarefa));
      assert.deepEqual(relato.variaveisPi, []);
      assert.equal(relato.temChave, true);
      assert.equal(fs.realpathSync(relato.casa), fs.realpathSync(path.join(pastaRegistro, 'pi-casa')));
      assert.equal(relato.perfilDoUsuario, relato.casa);
      const args = relato.args.join('\u0000');
      assert.ok(args.includes(['--agent-dir', path.join(pastaRegistro, 'pi-perfil')].join('\u0000')));
      assert.ok(args.includes(['--session-dir', path.join(pastaRegistro, 'pi-sessoes')].join('\u0000')));
      assert.ok(args.includes(['--model', 'maritaca/S5-nano'].join('\u0000')));
      assert.ok(args.includes(['--thinking', 'low'].join('\u0000')));
      assert.equal(relato.args.includes('--continue'), i > 0);
      assert.deepEqual(r.respostas[0].uso, { entrada: 10, cache: 3, saida: 5, raciocinio: 2 });
      assert.equal(r.respostas[0].idResposta, 'resp-de-mentira');
      assert.equal(typeof r.respostas[0].duracaoMs, 'number');
      const bruto = fs.readFileSync(path.join(pastaRegistro, `pi-eventos-${i + 1}.jsonl`), 'utf8');
      assert.ok(bruto.includes('"type":"agent_settled"'));
      assert.equal(bruto.includes('chave-de-teste-motor-123'), false);
    }
    assert.equal(motor.pedidos, 4);
    assert.ok(fs.existsSync(path.join(pastaRegistro, 'pi-perfil', 'models.json')));
  } finally {
    delete process.env.PI_VARIAVEL_DE_TESTE;
    delete process.env.PI_CODING_AGENT_DIR;
    if (motor) await motor.fechar();
  }
});

test('prazo: o motor devolve "prazo" e nao sobra processo, nem o filho do filho', async () => {
  const { binario, pastaTarefa, pastaRegistro } = prepararMentira();
  const motor = await criarMotor({ pastaTarefa, baseUrl: 'http://127.0.0.1:9', pastaRegistro, binario, prazoMs: 1500 });
  const inicio = Date.now();
  const r = await motor.enviar('dormir');
  assert.equal(r.encerramento, 'prazo');
  assert.match(r.erro, /Prazo de 1500 ms/);
  assert.ok(Date.now() - inicio < 10000);
  const pids = JSON.parse(fs.readFileSync(path.join(pastaTarefa, 'pids.json'), 'utf8'));
  assert.equal(await esperarMorrer(pids.filho), true, 'o processo do Pi ficou vivo');
  assert.equal(await esperarMorrer(pids.neto), true, 'o processo aberto pelo Pi ficou vivo');
  await motor.fechar();
});

test('teto de pedidos: o motor devolve "teto" e encerra o processo', async () => {
  const { binario, pastaTarefa, pastaRegistro } = prepararMentira();
  const motor = await criarMotor({ pastaTarefa, baseUrl: 'http://127.0.0.1:9', pastaRegistro, binario, prazoMs: 30000, tetoPedidos: 5 });
  const r = await motor.enviar('sem-fim');
  assert.equal(r.encerramento, 'teto');
  assert.equal(r.respostas.length, 5);
  assert.equal(r.respostas[0].finishReason, 'tool_calls');
  assert.deepEqual(r.respostas[0].chamadas, [{ id: 'c1', nome: 'read', argumentos: '{"path":"a.txt"}' }]);
  const pids = JSON.parse(fs.readFileSync(path.join(pastaTarefa, 'pids.json'), 'utf8'));
  assert.equal(await esperarMorrer(pids.filho), true);
  await motor.fechar();
});

test('processo que sai sem assentar vira "erro", com a saida de erro sem o valor da chave', async () => {
  const { binario, pastaTarefa, pastaRegistro } = prepararMentira();
  const motor = await criarMotor({ pastaTarefa, baseUrl: 'http://127.0.0.1:9', pastaRegistro, binario, prazoMs: 30000 });
  const r = await motor.enviar('quebrar');
  assert.equal(r.encerramento, 'erro');
  assert.match(r.erro, /código 3/);
  assert.match(r.erro, /falha de mentira com a chave <chave>/);
  assert.equal(r.erro.includes('chave-de-teste-motor-123'), false);
  const gravado = fs.readFileSync(path.join(pastaRegistro, 'pi-stderr-1.txt'), 'utf8');
  assert.equal(gravado.includes('chave-de-teste-motor-123'), false);
  assert.deepEqual(r.respostas, []);
  await motor.fechar();
});

test('resposta com erro do provedor vira "erro" com a mensagem dele', async () => {
  const { binario, pastaTarefa, pastaRegistro } = prepararMentira();
  const motor = await criarMotor({ pastaTarefa, baseUrl: 'http://127.0.0.1:9', pastaRegistro, binario, prazoMs: 30000 });
  const r = await motor.enviar('erro-do-modelo');
  assert.equal(r.encerramento, 'erro');
  assert.equal(r.erro, '500 erro interno de mentira');
  assert.equal(r.respostas[0].finishReason, 'error');
  assert.equal(r.respostas[0].erro, '500 erro interno de mentira');
  await motor.fechar();
});

test('fechar encerra a mensagem em curso e o motor fechado recusa novas mensagens', async () => {
  const { binario, pastaTarefa, pastaRegistro } = prepararMentira();
  const motor = await criarMotor({ pastaTarefa, baseUrl: 'http://127.0.0.1:9', pastaRegistro, binario, prazoMs: 60000 });
  const emCurso = motor.enviar('dormir');
  const arquivoPids = path.join(pastaTarefa, 'pids.json');
  const fim = Date.now() + 10000;
  while (!fs.existsSync(arquivoPids) && Date.now() < fim) await new Promise((r) => setTimeout(r, 50));
  await assert.rejects(motor.enviar('outra'), /em curso/);
  await motor.fechar();
  const r = await emCurso;
  assert.equal(r.encerramento, 'erro');
  const pids = JSON.parse(fs.readFileSync(arquivoPids, 'utf8'));
  assert.equal(await esperarMorrer(pids.filho), true);
  assert.equal(await esperarMorrer(pids.neto), true);
  await assert.rejects(motor.enviar('depois'), /fechado/);
});

test('com extensoes e sem lista de ferramentas, o motor usa a selecao que mantem as ferramentas delas e tira o shell', async () => {
  const { raiz, binario, pastaTarefa, pastaRegistro } = prepararMentira();
  const extensao = path.join(raiz, 'extensao.ts');
  const instrucoes = path.join(raiz, 'instrucoes.md');
  fs.writeFileSync(extensao, 'export default function () {}\n');
  fs.writeFileSync(instrucoes, 'Instruções de teste.\n');
  const motor = await criarMotor({ pastaTarefa, baseUrl: 'http://127.0.0.1:9', pastaRegistro, binario, extensoes: [extensao], instrucoes });
  const relato = relatoDe((await motor.enviar('ver argumentos')).respostas[0]);
  assert.equal(relato.args[relato.args.indexOf('--tools') + 1], FERRAMENTAS_COM_EXTENSOES.join(','));
  assert.equal(relato.args[relato.args.indexOf('-e') + 1], extensao);
  assert.equal(relato.args[relato.args.indexOf('--append-system-prompt') + 1], instrucoes);
  assert.ok(relato.args.includes('--no-extensions'));
  await motor.fechar();

  const outro = await criarMotor({ pastaTarefa, baseUrl: 'http://127.0.0.1:9', pastaRegistro: path.join(raiz, 'registro-2'), binario, extensoes: [extensao], ferramentas: ['read', 'ls'] });
  const relato2 = relatoDe((await outro.enviar('ver argumentos')).respostas[0]);
  assert.equal(relato2.args[relato2.args.indexOf('--tools') + 1], 'read,ls');
  await outro.fechar();
});

test('retomada: o motor carrega a extensão, passa a configuração por variáveis KIT_RETOMADA_ e não muda a lista de ferramentas', async () => {
  const { raiz, binario, pastaTarefa, pastaRegistro } = prepararMentira();
  assert.ok(fs.statSync(EXTENSAO_RETOMADA).isFile());
  // Variáveis KIT_RETOMADA_ do processo que chamou não passam: só a opção do motor vale.
  process.env.KIT_RETOMADA_MODO = 'obrigar';
  process.env.KIT_RETOMADA_SINAL = path.join(raiz, 'sinal-de-fora');
  try {
    const sem = await criarMotor({ pastaTarefa, baseUrl: 'http://127.0.0.1:9', pastaRegistro, binario });
    const relatoSem = relatoDe((await sem.enviar('ver')).respostas[0]);
    assert.deepEqual(relatoSem.retomada, {});
    // Sem a retomada, a única extensão é a da cerca, que o motor liga por padrão.
    assert.deepEqual(relatoSem.args.filter((a, i) => relatoSem.args[i - 1] === '-e'), [EXTENSAO_CERCA]);
    assert.equal(relatoSem.args[relatoSem.args.indexOf('--tools') + 1], FERRAMENTAS_PADRAO.join(','));
    assert.equal(sem.arquivoRetomada, null);
    await sem.fechar();

    const registro2 = path.join(raiz, 'registro-2');
    const padrao = await criarMotor({ pastaTarefa, baseUrl: 'http://127.0.0.1:9', pastaRegistro: registro2, binario, retomada: {} });
    const relato = relatoDe((await padrao.enviar('ver')).respostas[0]);
    assert.deepEqual(relato.retomada, {
      KIT_RETOMADA_MODO: 'refazer', KIT_RETOMADA_TENTATIVAS: '3', KIT_RETOMADA_GATILHO: 'anuncio',
      KIT_RETOMADA_REGISTRO: path.join(registro2, 'retomada.jsonl'),
    });
    assert.equal(padrao.arquivoRetomada, path.join(registro2, 'retomada.jsonl'));
    assert.deepEqual(relato.args.filter((a, i) => relato.args[i - 1] === '-e'), [EXTENSAO_RETOMADA, EXTENSAO_CERCA]);
    // Só a extensão de retomada e a da cerca: a lista de ferramentas é a do Pi limpo.
    assert.equal(relato.args[relato.args.indexOf('--tools') + 1], FERRAMENTAS_PADRAO.join(','));
    await padrao.fechar();

    // Com outra extensão junto, vale a seleção das extensões, como sem a retomada, e a retomada vai depois dela, antes da cerca.
    const extensao = path.join(raiz, 'extensao.ts');
    fs.writeFileSync(extensao, 'export default function () {}\n');
    const sinal = path.join(raiz, 'sinal');
    const registro = path.join(raiz, 'intervencoes.jsonl');
    const cheio = await criarMotor({
      pastaTarefa, baseUrl: 'http://127.0.0.1:9', pastaRegistro: path.join(raiz, 'registro-3'), binario, extensoes: [extensao],
      retomada: { modo: 'obrigar', tentativas: 2, gatilho: 'qualquer', sinal, registro },
    });
    const relato3 = relatoDe((await cheio.enviar('ver')).respostas[0]);
    assert.deepEqual(relato3.retomada, {
      KIT_RETOMADA_MODO: 'obrigar', KIT_RETOMADA_TENTATIVAS: '2', KIT_RETOMADA_GATILHO: 'qualquer',
      KIT_RETOMADA_SINAL: sinal, KIT_RETOMADA_REGISTRO: registro,
    });
    assert.equal(relato3.args[relato3.args.indexOf('--tools') + 1], FERRAMENTAS_COM_EXTENSOES.join(','));
    assert.deepEqual(relato3.args.filter((a, i) => relato3.args[i - 1] === '-e'), [extensao, EXTENSAO_RETOMADA, EXTENSAO_CERCA]);
    await cheio.fechar();

    const base = { pastaTarefa, baseUrl: 'http://127.0.0.1:9', pastaRegistro: path.join(raiz, 'registro-4'), binario };
    await assert.rejects(criarMotor({ ...base, retomada: { modo: 'forcar' } }), /modo desconhecido/);
    await assert.rejects(criarMotor({ ...base, retomada: { tentativas: 0 } }), /tentativas/);
    await assert.rejects(criarMotor({ ...base, retomada: 'refazer' }), /retomada/);
    await assert.rejects(criarMotor({ ...base, retomada: { sinal: 3 } }), /retomada\.sinal/);
  } finally {
    delete process.env.KIT_RETOMADA_MODO;
    delete process.env.KIT_RETOMADA_SINAL;
  }
});

test('montarAmbiente: as variáveis extras entram, e nada mais', () => {
  const casa = path.join(pastaNova(), 'casa');
  const ambiente = montarAmbiente({ pastaCasa: casa, chave: 'chave-de-teste-2', ambiente: { PATH: '/bin', KIT_RETOMADA_MODO: 'obrigar' }, extras: { KIT_RETOMADA_TENTATIVAS: 2 } });
  assert.equal(ambiente.KIT_RETOMADA_TENTATIVAS, '2');
  assert.equal('KIT_RETOMADA_MODO' in ambiente, false);
});

test('escolherBinario: a opção ganha da variável KIT_BINARIO_DO_PI, e sem as duas vale "pi"', () => {
  assert.equal(VARIAVEL_DO_BINARIO, 'KIT_BINARIO_DO_PI');
  assert.equal(escolherBinario(undefined, {}), 'pi');
  assert.equal(escolherBinario(null, {}), 'pi');
  assert.equal(escolherBinario('', { KIT_BINARIO_DO_PI: '  ' }), 'pi');
  assert.equal(escolherBinario(undefined, { KIT_BINARIO_DO_PI: ' outro/pi.js ' }), 'outro/pi.js');
  assert.equal(escolherBinario('da-opcao', { KIT_BINARIO_DO_PI: 'outro/pi.js' }), 'da-opcao');
});

test('lerVersaoDoPi: lê a versão no package.json do pacote do Pi e devolve null fora dele', () => {
  const raiz = pastaNova();
  const pacote = path.join(raiz, 'node_modules', '@earendil-works', 'pi-coding-agent');
  fs.mkdirSync(path.join(pacote, 'dist', 'bundle'), { recursive: true });
  fs.writeFileSync(path.join(pacote, 'package.json'), JSON.stringify({ name: '@earendil-works/pi-coding-agent', version: '9.8.7' }));
  // Um package.json de outro pacote no meio do caminho não conta.
  fs.writeFileSync(path.join(pacote, 'dist', 'package.json'), JSON.stringify({ name: 'outro', version: '1.0.0' }));
  const entrada = path.join(pacote, 'dist', 'bundle', 'cli.js');
  fs.writeFileSync(entrada, '// cli\n');
  assert.equal(lerVersaoDoPi(entrada), '9.8.7');
  const solto = path.join(raiz, 'pi-de-mentira.mjs');
  fs.writeFileSync(solto, '// nada\n');
  assert.equal(lerVersaoDoPi(solto), null);
});

test('sem a opção `binario`, o motor roda o Pi da variável KIT_BINARIO_DO_PI; com a opção, ela ganha', async () => {
  const { raiz, binario, pastaTarefa, pastaRegistro } = prepararMentira();
  const outro = path.join(raiz, 'outro-pi-de-mentira.mjs');
  fs.writeFileSync(outro, PI_DE_MENTIRA);
  const antes = process.env[VARIAVEL_DO_BINARIO];
  process.env[VARIAVEL_DO_BINARIO] = outro;
  try {
    const peloAmbiente = await criarMotor({ pastaTarefa, baseUrl: 'http://127.0.0.1:9', pastaRegistro, prazoMs: 30000 });
    assert.equal(peloAmbiente.comando.entrada, fs.realpathSync(outro));
    assert.equal(peloAmbiente.comando.versao, null);
    const r = await peloAmbiente.enviar('oi');
    assert.equal(r.encerramento, 'assentou', r.erro ?? '');
    // A variável escolhe o programa e não passa para o processo dele.
    assert.equal(relatoDe(r.respostas.at(-1)).variaveis.includes(VARIAVEL_DO_BINARIO), false);
    await peloAmbiente.fechar();
    const pelaOpcao = await criarMotor({ pastaTarefa, baseUrl: 'http://127.0.0.1:9', pastaRegistro: path.join(raiz, 'registro-2'), binario, prazoMs: 30000 });
    assert.equal(pelaOpcao.comando.entrada, fs.realpathSync(binario));
    await pelaOpcao.fechar();
    process.env[VARIAVEL_DO_BINARIO] = path.join(raiz, 'nao-existe.js');
    await assert.rejects(criarMotor({ pastaTarefa, baseUrl: 'http://127.0.0.1:9', pastaRegistro: path.join(raiz, 'registro-3') }), /não encontrado/);
  } finally {
    if (antes === undefined) delete process.env[VARIAVEL_DO_BINARIO];
    else process.env[VARIAVEL_DO_BINARIO] = antes;
  }
});
