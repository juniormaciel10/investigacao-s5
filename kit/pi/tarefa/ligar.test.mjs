// A ligação das ferramentas da tarefa ao Pi, sem o Pi: a leitura das variáveis, as variáveis que o motor
// passa e as definições que a extensão registra.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { conferirTarefa, definicoesParaOPi, lerConfiguracao, nomesDasFerramentas, variaveisDaTarefa, NATIVAS_DO_PI, VARIAVEIS } from './ligar.mjs';
import { gerarT2, resolverFaseT2 } from '../../tarefas/t2.mjs';

const temporarias = [];
test.after(() => {
  for (const pasta of temporarias) fs.rmSync(pasta, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
});

// Gera uma T2 pequena e grava o gabarito ao lado, como a bancada faz. Devolve os caminhos e as variáveis.
function montar(opcoes = { conferir: 'ferramenta' }) {
  const raiz = fs.mkdtempSync(path.join(os.tmpdir(), 'ligar-pi-'));
  temporarias.push(raiz);
  const pasta = path.join(raiz, 'tarefa');
  fs.mkdirSync(pasta);
  const { gabarito } = gerarT2({ pasta, semente: 8, funcoes: 4, fases: 2, ...opcoes });
  const dados = { nome: 't2', pasta, gabarito: path.join(raiz, 'gabarito.json'), estado: path.join(raiz, 'estado-da-tarefa.json'), registro: path.join(raiz, 'registro', 'ferramentas-da-tarefa.jsonl') };
  fs.writeFileSync(dados.gabarito, JSON.stringify(gabarito, null, 2) + '\n');
  return { raiz, dados, gabarito, ambiente: variaveisDaTarefa(dados) };
}

const linhasDe = (arquivo) => fs.readFileSync(arquivo, 'utf8').split('\n').filter((l) => l !== '').map((l) => JSON.parse(l));

test('variaveisDaTarefa e lerConfiguracao: ida e volta, registro opcional e variável vazia ou ausente', () => {
  assert.deepEqual(VARIAVEIS, { nome: 'KIT_TAREFA_NOME', pasta: 'KIT_TAREFA_PASTA', gabarito: 'KIT_TAREFA_GABARITO', estado: 'KIT_TAREFA_ESTADO', registro: 'KIT_TAREFA_REGISTRO' });
  const dados = { nome: 't2', pasta: '/x/tarefa', gabarito: '/x/gabarito.json', estado: '/x/estado.json', registro: '/x/registro.jsonl' };
  const variaveis = variaveisDaTarefa(dados);
  assert.deepEqual(variaveis, {
    KIT_TAREFA_NOME: 't2', KIT_TAREFA_PASTA: '/x/tarefa', KIT_TAREFA_GABARITO: '/x/gabarito.json', KIT_TAREFA_ESTADO: '/x/estado.json', KIT_TAREFA_REGISTRO: '/x/registro.jsonl',
  });
  assert.deepEqual(lerConfiguracao(variaveis), dados);
  const semRegistro = variaveisDaTarefa({ ...dados, registro: null });
  assert.equal(Object.hasOwn(semRegistro, 'KIT_TAREFA_REGISTRO'), false);
  assert.deepEqual(lerConfiguracao(semRegistro), { ...dados, registro: null });
  assert.deepEqual(lerConfiguracao({ ...variaveis, KIT_TAREFA_NOME: '  t2  ', OUTRA: 'x' }), dados);
  // Sem o nome, a pasta, o gabarito ou o estado não há o que ligar.
  assert.equal(lerConfiguracao({}), null);
  for (const falta of ['KIT_TAREFA_NOME', 'KIT_TAREFA_PASTA', 'KIT_TAREFA_GABARITO', 'KIT_TAREFA_ESTADO']) {
    const { [falta]: _, ...resto } = variaveis;
    assert.equal(lerConfiguracao(resto), null, falta);
    assert.equal(lerConfiguracao({ ...variaveis, [falta]: '   ' }), null, falta);
  }
});

test('conferirTarefa: devolve os quatro campos e recusa o que não serve', () => {
  assert.deepEqual(conferirTarefa({ nome: 't2', gabarito: 'g.json', estado: 'e.json' }), { nome: 't2', gabarito: 'g.json', estado: 'e.json', registro: null });
  assert.deepEqual(conferirTarefa({ nome: 't2', gabarito: 'g.json', estado: 'e.json', registro: 'r.jsonl' }).registro, 'r.jsonl');
  assert.throws(() => conferirTarefa('t2'), TypeError);
  assert.throws(() => conferirTarefa([]), TypeError);
  assert.throws(() => conferirTarefa({ gabarito: 'g', estado: 'e' }), /tarefa\.nome/);
  assert.throws(() => conferirTarefa({ nome: 't2', estado: 'e' }), /tarefa\.gabarito/);
  assert.throws(() => conferirTarefa({ nome: 't2', gabarito: 'g', estado: '' }), /tarefa\.estado/);
  assert.throws(() => conferirTarefa({ nome: 't2', gabarito: 'g', estado: 'e', registro: 3 }), /tarefa\.registro/);
  assert.throws(() => conferirTarefa({ nome: 't2', gabarito: 'g', estado: 'e', pasta: 'p' }), /campo desconhecido: pasta/);
});

test('nomesDasFerramentas: lê os nomes sem gravar nada, e a tarefa sem ferramentas dá lista vazia', () => {
  const a = montar();
  assert.deepEqual(nomesDasFerramentas(a.dados), ['rodar_testes']);
  assert.deepEqual(fs.readdirSync(a.raiz).sort(), ['gabarito.json', 'tarefa']);
  const b = montar({ conferir: 'comando' });
  assert.deepEqual(nomesDasFerramentas(b.dados), []);
  assert.deepEqual(nomesDasFerramentas({ ...a.dados, nome: 't1' }), []);
  assert.throws(() => nomesDasFerramentas({ ...a.dados, nome: 'nao-existe' }), /Tarefa desconhecida/);
  assert.throws(() => nomesDasFerramentas({ ...a.dados, gabarito: path.join(a.raiz, 'falta.json') }), /ENOENT/);
  // Ferramenta com o nome de uma nativa do Pi é recusada.
  const registro = { outra: { ferramentas: () => [{ nome: 'read', descricao: 'x', parametros: { type: 'object' }, executar: () => 'x' }] } };
  assert.throws(() => nomesDasFerramentas({ ...a.dados, nome: 'outra' }, { registro }), /o agente já tem uma ferramenta com esse nome/);
  assert.deepEqual(NATIVAS_DO_PI, ['read', 'write', 'edit', 'ls', 'grep', 'find', 'bash', 'powershell']);
});

test('definicoesParaOPi: a definição no formato do registerTool, a execução de verdade, o erro que passa e o registro', async () => {
  const a = montar();
  const definicoes = definicoesParaOPi(a.ambiente);
  assert.equal(definicoes.length, 1);
  const [d] = definicoes;
  assert.deepEqual(Object.keys(d), ['name', 'label', 'description', 'parameters', 'executionMode', 'execute']);
  assert.deepEqual([d.name, d.label, d.executionMode], ['rodar_testes', 'rodar_testes', 'sequential']);
  assert.equal(d.description, 'Roda os testes de uma fase do projeto e devolve a saída deles e o código de saída.');
  assert.deepEqual(d.parameters, { type: 'object', properties: { fase: { type: 'integer', description: 'Número da fase, de 1 a 2.' } }, required: ['fase'] });
  // Carregar já grava a linha "carregou".
  assert.deepEqual(linhasDe(a.dados.registro).map((l) => [l.evento, l.ferramentas]), [['carregou', ['rodar_testes']]]);

  const falha = await d.execute('chamada-1', { fase: 1 });
  assert.deepEqual(Object.keys(falha), ['content', 'details']);
  assert.equal(falha.details, undefined);
  assert.equal(falha.content.length, 1);
  assert.equal(falha.content[0].type, 'text');
  assert.match(falha.content[0].text, /lançou o erro "não implementada"[\s\S]*\nFase 1: 0 de 2 funções passam\.\nCódigo de saída: 1$/);
  for (const [arquivo, conteudo] of Object.entries(resolverFaseT2(a.gabarito, 1))) fs.writeFileSync(path.join(a.dados.pasta, ...arquivo.split('/')), conteudo);
  assert.match((await d.execute('chamada-2', { fase: 1 })).content[0].text, /\nFase 1: 2 de 2 funções passam\.\nCódigo de saída: 0$/);
  // O erro da ferramenta passa como veio, para o Pi marcar o resultado como erro.
  await assert.rejects(d.execute('chamada-3', { fase: 9 }), { name: 'Error', message: 'o parâmetro "fase" é obrigatório e tem de ser um número inteiro de 1 a 2' });
  await assert.rejects(d.execute('chamada-4', undefined), /o parâmetro "fase"/);
  await assert.rejects(d.execute('chamada-5', [1]), /o parâmetro "fase"/);

  assert.deepEqual(linhasDe(a.dados.registro).slice(1).map((l) => [l.nome, l.erro]), [['rodar_testes', false], ['rodar_testes', false], ['rodar_testes', true], ['rodar_testes', true], ['rodar_testes', true]]);
  assert.deepEqual(JSON.parse(fs.readFileSync(a.dados.estado, 'utf8')).rodadas.map((r) => [r.fase, r.codigo]), [[1, 1], [1, 0]]);

  // Outra leitura das mesmas variáveis (outro processo do Pi, na prática) continua o mesmo estado.
  const [outra] = definicoesParaOPi(a.ambiente);
  await outra.execute('chamada-6', { fase: 2 });
  assert.deepEqual(JSON.parse(fs.readFileSync(a.dados.estado, 'utf8')).rodadas.map((r) => [r.fase, r.codigo]), [[1, 1], [1, 0], [2, 1]]);
});

test('definicoesParaOPi: sem variáveis, com tarefa desconhecida, sem gabarito ou com lista vazia não registra nada nem grava', () => {
  const a = montar();
  const avisos = [];
  const avisar = (frase) => avisos.push(frase);
  assert.deepEqual(definicoesParaOPi({}, { avisar }), []);
  assert.deepEqual(definicoesParaOPi({ ...a.ambiente, KIT_TAREFA_ESTADO: '' }, { avisar }), []);
  assert.deepEqual(avisos, [], 'variável ausente não é falha');
  assert.deepEqual(definicoesParaOPi({ ...a.ambiente, KIT_TAREFA_NOME: 'nao-existe' }, { avisar }), []);
  assert.deepEqual(definicoesParaOPi({ ...a.ambiente, KIT_TAREFA_GABARITO: path.join(a.raiz, 'falta.json') }, { avisar }), []);
  assert.equal(avisos.length, 2);
  assert.match(avisos[0], /^ferramentas da tarefa: não foi possível preparar \(Tarefa desconhecida: nao-existe\.\)\.$/);
  // Tarefa sem ferramentas e T2 conferida por comando: lista vazia, sem aviso.
  assert.deepEqual(definicoesParaOPi({ ...a.ambiente, KIT_TAREFA_NOME: 't1' }, { avisar }), []);
  const b = montar({ conferir: 'comando' });
  assert.deepEqual(definicoesParaOPi(b.ambiente, { avisar }), []);
  assert.equal(avisos.length, 2);
  assert.equal(fs.existsSync(a.dados.registro), false);
  assert.equal(fs.existsSync(b.dados.registro), false);
  // Sem a variável do registro, as definições saem e nada é gravado.
  const { KIT_TAREFA_REGISTRO: _, ...semRegistro } = a.ambiente;
  assert.equal(definicoesParaOPi(semRegistro).length, 1);
  assert.equal(fs.existsSync(a.dados.registro), false);
});

test('a extensão só importa a ligação e registra o que ela devolve', () => {
  const texto = fs.readFileSync(new URL('./ferramentas-da-tarefa.ts', import.meta.url), 'utf8');
  assert.match(texto, /import \{ definicoesParaOPi \} from "\.\/ligar\.mjs";/);
  assert.match(texto, /pi\.registerTool\(/);
  assert.ok(!/promptSnippet|promptGuidelines|pi\.on\(/.test(texto), 'a extensão não mexe no prompt nem escuta eventos');
});
