// A opção `tarefa` e a opção `extensoesSemFerramenta` do motor, sem o Pi: os argumentos e o ambiente que o
// motor monta, vistos por um programa de mentira no lugar do Pi. A cerca fica ligada, como é o padrão do motor:
// a extensão dela vem sempre por último e as duas variáveis KIT_CERCA_ vêm sempre junto.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { criarMotor, escolherFerramentas, montarArgumentos, montarAmbiente, EXTENSAO_TAREFA, EXTENSAO_RETOMADA, EXTENSAO_CERCA, FERRAMENTAS_PADRAO, FERRAMENTAS_COM_EXTENSOES } from '../motor.mjs';
import { variaveisDaTarefa } from './ligar.mjs';
import { gerarT2 } from '../../tarefas/t2.mjs';

process.env.MARITACA_API_KEY = 'chave-de-teste-motor-456';

const temporarias = [];
test.after(() => {
  for (const pasta of temporarias) fs.rmSync(pasta, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
});

// Programa que imita a saída do Pi e relata os argumentos e as variáveis KIT_ que recebeu.
const PI_DE_MENTIRA = `
const args = process.argv.slice(2);
const corte = args.indexOf('--');
const emitir = (o) => process.stdout.write(JSON.stringify(o) + '\\n');
const relato = {
  args: corte === -1 ? args : args.slice(0, corte),
  kit: Object.fromEntries(Object.entries(process.env).filter(([k]) => k.startsWith('KIT_'))),
};
emitir({ type: 'message_start', message: { role: 'assistant', content: [] } });
emitir({ type: 'message_end', message: { role: 'assistant', content: [{ type: 'text', text: JSON.stringify(relato) }], stopReason: 'stop', usage: {} } });
emitir({ type: 'agent_settled', aborted: false });
`;

// Monta uma T2 com o gabarito ao lado, o programa de mentira e duas extensões vazias.
function preparar(opcoes = { conferir: 'ferramenta' }) {
  const raiz = fs.mkdtempSync(path.join(os.tmpdir(), 'motor-tarefa-'));
  temporarias.push(raiz);
  const binario = path.join(raiz, 'pi-de-mentira.mjs');
  fs.writeFileSync(binario, PI_DE_MENTIRA);
  const pastaTarefa = path.join(raiz, 'tarefa');
  fs.mkdirSync(pastaTarefa);
  const { gabarito } = gerarT2({ pasta: pastaTarefa, semente: 8, funcoes: 4, fases: 2, ...opcoes });
  const arquivoDoGabarito = path.join(raiz, 'gabarito.json');
  fs.writeFileSync(arquivoDoGabarito, JSON.stringify(gabarito));
  const extensao = path.join(raiz, 'com-ferramenta.ts');
  const muda = path.join(raiz, 'sem-ferramenta.ts');
  const outraMuda = path.join(raiz, 'outra-sem-ferramenta.ts');
  for (const arquivo of [extensao, muda, outraMuda]) fs.writeFileSync(arquivo, 'export default function () {}\n');
  let n = 0;
  const base = () => ({ pastaTarefa, baseUrl: 'http://127.0.0.1:9', binario, pastaRegistro: path.join(raiz, `registro-${++n}`) });
  const tarefa = { nome: 't2', gabarito: arquivoDoGabarito, estado: path.join(raiz, 'estado-da-tarefa.json'), registro: path.join(raiz, 'chamadas.jsonl') };
  return { raiz, pastaTarefa, base, tarefa, extensao, muda, outraMuda };
}

async function relatar(opcoes) {
  const motor = await criarMotor(opcoes);
  try {
    const r = await motor.enviar('ver');
    assert.equal(r.encerramento, 'assentou', r.erro ?? '');
    const relato = JSON.parse(r.respostas[0].texto);
    return { motor, ferramentas: relato.args[relato.args.indexOf('--tools') + 1], extensoes: relato.args.filter((a, i) => relato.args[i - 1] === '-e'), kit: relato.kit, args: relato.args };
  } finally {
    await motor.fechar();
  }
}

// As variáveis da cerca que o motor passa: a pasta da tarefa e o registro dentro da pasta de registro dele.
const daCerca = (motor, pastaTarefa) => ({ KIT_CERCA_PASTA: path.resolve(pastaTarefa), KIT_CERCA_REGISTRO: path.join(motor.pastaRegistro, 'cerca.jsonl') });

const LIMPA = FERRAMENTAS_PADRAO.join(',');
const COM_EXTENSOES = FERRAMENTAS_COM_EXTENSOES.join(',');

test('escolherFerramentas: a lista do Pi limpo com os nomes da tarefa no fim, e a forma das extensões quando há outra que registra ferramenta', () => {
  assert.equal(escolherFerramentas(), FERRAMENTAS_PADRAO);
  assert.equal(escolherFerramentas({ comFerramenta: 0, nomesDaTarefa: [] }), FERRAMENTAS_PADRAO);
  assert.deepEqual(escolherFerramentas({ nomesDaTarefa: ['rodar_testes'] }), ['read', 'write', 'edit', 'ls', 'grep', 'find', 'rodar_testes']);
  assert.deepEqual(FERRAMENTAS_PADRAO, ['read', 'write', 'edit', 'ls', 'grep', 'find'], 'a lista de partida não muda');
  assert.equal(escolherFerramentas({ comFerramenta: 1 }), FERRAMENTAS_COM_EXTENSOES);
  assert.equal(escolherFerramentas({ comFerramenta: 2, nomesDaTarefa: ['rodar_testes'] }), FERRAMENTAS_COM_EXTENSOES);
  // A opção `ferramentas`: lista de nomes ganha os da tarefa que faltam; lista de +nome e -nome fica como veio.
  assert.deepEqual(escolherFerramentas({ pedidas: ['read', 'ls'], comFerramenta: 1 }), ['read', 'ls']);
  assert.deepEqual(escolherFerramentas({ pedidas: ['read', 'ls'], nomesDaTarefa: ['rodar_testes'] }), ['read', 'ls', 'rodar_testes']);
  assert.deepEqual(escolherFerramentas({ pedidas: ['read', 'rodar_testes', 'ls'], nomesDaTarefa: ['rodar_testes'] }), ['read', 'rodar_testes', 'ls']);
  assert.deepEqual(escolherFerramentas({ pedidas: ['-bash', '+ls'], nomesDaTarefa: ['rodar_testes'] }), ['-bash', '+ls']);
  assert.deepEqual(escolherFerramentas({ pedidas: [] }), []);
});

test('montarArgumentos e montarAmbiente com a tarefa: a extensão entra com -e, os nomes vão no fim de --tools e as variáveis entram por extras', () => {
  const base = { pastaPerfil: '/p', pastaSessoes: '/s', modelo: 'S5', nivel: 'high', continuar: false, mensagem: 'Oi' };
  const sem = montarArgumentos({ ...base, ferramentas: escolherFerramentas() });
  const com = montarArgumentos({ ...base, ferramentas: escolherFerramentas({ nomesDaTarefa: ['rodar_testes'] }), extensoes: [EXTENSAO_TAREFA] });
  assert.equal(com[com.indexOf('--tools') + 1], 'read,write,edit,ls,grep,find,rodar_testes');
  assert.equal(com[com.indexOf('-e') + 1], EXTENSAO_TAREFA);
  // Fora a lista de ferramentas e a extensão, os argumentos são os mesmos.
  const semAsDuas = com.filter((a, i) => a !== '-e' && com[i - 1] !== '-e');
  semAsDuas[semAsDuas.indexOf('--tools') + 1] = LIMPA;
  assert.deepEqual(semAsDuas, sem);
  assert.ok(fs.statSync(EXTENSAO_TAREFA).isFile());

  const casa = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'motor-tarefa-')), 'casa');
  temporarias.push(path.dirname(casa));
  const extras = variaveisDaTarefa({ nome: 't2', pasta: '/x/tarefa', gabarito: '/x/g.json', estado: '/x/e.json', registro: '/x/r.jsonl' });
  const deFora = { PATH: '/bin', KIT_TAREFA_NOME: 'de-fora', KIT_TAREFA_REGISTRO: '/fora.jsonl', KIT_TAREFA_OUTRA: 'x' };
  const ambiente = montarAmbiente({ pastaCasa: casa, chave: 'chave-de-teste-3', ambiente: deFora, extras });
  assert.deepEqual(Object.fromEntries(Object.entries(ambiente).filter(([k]) => k.startsWith('KIT_'))), extras);
  const semExtras = montarAmbiente({ pastaCasa: casa, chave: 'chave-de-teste-3', ambiente: deFora });
  assert.deepEqual(Object.keys(semExtras).filter((k) => k.startsWith('KIT_')), []);
});

test('tarefa: o motor carrega a extensão, passa as variáveis KIT_TAREFA_ e põe rodar_testes no fim da lista do Pi limpo', async () => {
  const a = preparar();
  // Variáveis KIT_TAREFA_ do processo que chamou não passam: só a opção do motor vale.
  process.env.KIT_TAREFA_NOME = 'de-fora';
  process.env.KIT_TAREFA_REGISTRO = path.join(a.raiz, 'de-fora.jsonl');
  try {
    const sem = await relatar(a.base());
    assert.deepEqual([sem.ferramentas, sem.extensoes, sem.kit], [LIMPA, [EXTENSAO_CERCA], daCerca(sem.motor, a.pastaTarefa)]);
    assert.deepEqual([sem.motor.ferramentasDaTarefa, sem.motor.arquivoDasFerramentasDaTarefa], [[], null]);

    const com = await relatar({ ...a.base(), tarefa: a.tarefa });
    assert.equal(com.ferramentas, 'read,write,edit,ls,grep,find,rodar_testes');
    assert.deepEqual(com.extensoes, [EXTENSAO_TAREFA, EXTENSAO_CERCA]);
    assert.deepEqual(com.kit, {
      KIT_TAREFA_NOME: 't2', KIT_TAREFA_PASTA: path.resolve(a.pastaTarefa), KIT_TAREFA_GABARITO: a.tarefa.gabarito,
      KIT_TAREFA_ESTADO: a.tarefa.estado, KIT_TAREFA_REGISTRO: a.tarefa.registro,
      ...daCerca(com.motor, a.pastaTarefa),
    });
    assert.deepEqual([com.motor.ferramentasDaTarefa, com.motor.arquivoDasFerramentasDaTarefa], [['rodar_testes'], a.tarefa.registro]);
    // Fora --tools e -e, os argumentos são os do Pi limpo (as pastas do perfil mudam de um motor para outro).
    const neutro = (args, registro) => args.filter((x, i) => x !== '-e' && args[i - 1] !== '-e').map((x) => x.split(registro).join('<registro>'));
    const esperado = neutro(sem.args, sem.motor.pastaRegistro);
    esperado[esperado.indexOf('--tools') + 1] = com.ferramentas;
    assert.deepEqual(neutro(com.args, com.motor.pastaRegistro), esperado);
    // Ler os nomes para montar --tools não grava o registro nem o estado.
    assert.equal(fs.existsSync(a.tarefa.registro), false);
    assert.equal(fs.existsSync(a.tarefa.estado), false);

    // Sem `registro`, as chamadas vão para ferramentas-da-tarefa.jsonl em pastaRegistro.
    const { registro: _, ...semRegistro } = a.tarefa;
    const padrao = await relatar({ ...a.base(), tarefa: semRegistro });
    assert.equal(padrao.kit.KIT_TAREFA_REGISTRO, path.join(padrao.motor.pastaRegistro, 'ferramentas-da-tarefa.jsonl'));
  } finally {
    delete process.env.KIT_TAREFA_NOME;
    delete process.env.KIT_TAREFA_REGISTRO;
  }
});

test('tarefa junto de outras extensões e da retomada: a forma das extensões vale quando outra registra ferramenta', async () => {
  const a = preparar();
  const carregado = await relatar({ ...a.base(), tarefa: a.tarefa, extensoes: [a.extensao] });
  assert.equal(carregado.ferramentas, COM_EXTENSOES);
  assert.deepEqual(carregado.extensoes, [a.extensao, EXTENSAO_TAREFA, EXTENSAO_CERCA]);
  assert.equal(carregado.kit.KIT_TAREFA_NOME, 't2');

  const comRetomada = await relatar({ ...a.base(), tarefa: a.tarefa, retomada: { modo: 'obrigar' } });
  assert.equal(comRetomada.ferramentas, 'read,write,edit,ls,grep,find,rodar_testes');
  assert.deepEqual(comRetomada.extensoes, [EXTENSAO_TAREFA, EXTENSAO_RETOMADA, EXTENSAO_CERCA]);
  assert.deepEqual(Object.keys(comRetomada.kit).sort(), [
    'KIT_CERCA_PASTA', 'KIT_CERCA_REGISTRO',
    'KIT_RETOMADA_GATILHO', 'KIT_RETOMADA_MODO', 'KIT_RETOMADA_REGISTRO', 'KIT_RETOMADA_TENTATIVAS',
    'KIT_TAREFA_ESTADO', 'KIT_TAREFA_GABARITO', 'KIT_TAREFA_NOME', 'KIT_TAREFA_PASTA', 'KIT_TAREFA_REGISTRO',
  ]);

  const comLista = await relatar({ ...a.base(), tarefa: a.tarefa, ferramentas: ['read', 'ls'] });
  assert.equal(comLista.ferramentas, 'read,ls,rodar_testes');
});

test('tarefa sem ferramentas: nada muda nos argumentos nem no ambiente; tarefa que não serve é recusada', async () => {
  const a = preparar({ conferir: 'comando' });
  const limpo = await relatar(a.base());
  for (const tarefa of [a.tarefa, { ...a.tarefa, nome: 't1' }]) {
    const r = await relatar({ ...a.base(), tarefa });
    assert.deepEqual([r.ferramentas, r.extensoes, r.kit], [LIMPA, [EXTENSAO_CERCA], daCerca(r.motor, a.pastaTarefa)]);
    assert.deepEqual(r.motor.ferramentasDaTarefa, []);
    assert.equal(r.args.length, limpo.args.length);
  }
  await assert.rejects(criarMotor({ ...a.base(), tarefa: { ...a.tarefa, nome: 'nao-existe' } }), /Tarefa desconhecida/);
  await assert.rejects(criarMotor({ ...a.base(), tarefa: { ...a.tarefa, gabarito: path.join(a.raiz, 'falta.json') } }), /ENOENT/);
  await assert.rejects(criarMotor({ ...a.base(), tarefa: 't2' }), /`tarefa` precisa ser um objeto/);
  await assert.rejects(criarMotor({ ...a.base(), tarefa: { nome: 't2', gabarito: a.tarefa.gabarito } }), /tarefa\.estado/);
});

test('extensoesSemFerramenta: entram com -e e não mudam a lista de --tools, sozinhas, com a tarefa e com a retomada', async () => {
  const a = preparar();
  const limpo = await relatar(a.base());
  const so = await relatar({ ...a.base(), extensoesSemFerramenta: [a.muda, a.outraMuda] });
  assert.equal(so.ferramentas, LIMPA);
  assert.deepEqual(so.extensoes, [a.muda, a.outraMuda, EXTENSAO_CERCA]);
  assert.deepEqual(so.kit, daCerca(so.motor, a.pastaTarefa));
  // Fora os -e, os argumentos são os do Pi limpo.
  const neutro = (args, registro) => args.filter((x, i) => x !== '-e' && args[i - 1] !== '-e').map((x) => x.split(registro).join('<registro>'));
  assert.deepEqual(neutro(so.args, so.motor.pastaRegistro), neutro(limpo.args, limpo.motor.pastaRegistro));

  // Lista vazia e opção ausente dão os mesmos argumentos.
  const vazia = await relatar({ ...a.base(), extensoesSemFerramenta: [] });
  assert.deepEqual(neutro(vazia.args, vazia.motor.pastaRegistro), neutro(limpo.args, limpo.motor.pastaRegistro));
  assert.deepEqual(vazia.extensoes, [EXTENSAO_CERCA]);

  // Com a tarefa: a lista do Pi limpo mais o nome da tarefa. Com a retomada: ela vai depois da tarefa, e a cerca por último.
  const comTarefa = await relatar({ ...a.base(), extensoesSemFerramenta: [a.muda], tarefa: a.tarefa });
  assert.equal(comTarefa.ferramentas, 'read,write,edit,ls,grep,find,rodar_testes');
  assert.deepEqual(comTarefa.extensoes, [a.muda, EXTENSAO_TAREFA, EXTENSAO_CERCA]);
  const comTudo = await relatar({ ...a.base(), extensoesSemFerramenta: [a.muda], tarefa: a.tarefa, retomada: {} });
  assert.equal(comTudo.ferramentas, 'read,write,edit,ls,grep,find,rodar_testes');
  assert.deepEqual(comTudo.extensoes, [a.muda, EXTENSAO_TAREFA, EXTENSAO_RETOMADA, EXTENSAO_CERCA]);

  // Com uma extensão que registra ferramenta em `extensoes`, quem decide é ela, e as sem ferramenta vão depois.
  const misto = await relatar({ ...a.base(), extensoes: [a.extensao], extensoesSemFerramenta: [a.muda] });
  assert.equal(misto.ferramentas, COM_EXTENSOES);
  assert.deepEqual(misto.extensoes, [a.extensao, a.muda, EXTENSAO_CERCA]);
  // A opção `ferramentas` continua valendo por cima.
  const comLista = await relatar({ ...a.base(), extensoesSemFerramenta: [a.muda], ferramentas: ['read'] });
  assert.equal(comLista.ferramentas, 'read');

  // Caminho que não existe é recusado como em `extensoes`, e a opção tem de ser uma lista.
  const falta = path.join(a.raiz, 'nao-existe.ts');
  await assert.rejects(criarMotor({ ...a.base(), extensoesSemFerramenta: [falta] }), new RegExp('Extensão não encontrada: .*nao-existe\\.ts'));
  await assert.rejects(criarMotor({ ...a.base(), extensoes: [falta] }), /Extensão não encontrada/);
  await assert.rejects(criarMotor({ ...a.base(), extensoesSemFerramenta: a.muda }), /`extensoesSemFerramenta` precisa ser uma lista/);
});
