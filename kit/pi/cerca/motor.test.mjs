// A opção `cerca` do motor, sem o Pi: os argumentos e o ambiente que o motor monta, vistos por um programa de
// mentira no lugar do Pi. Ligada por padrão, sozinha e junto das outras opções; desligada, nada dela aparece.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { criarMotor, EXTENSAO_CERCA, EXTENSAO_TAREFA, EXTENSAO_RETOMADA, FERRAMENTAS_PADRAO, FERRAMENTAS_COM_EXTENSOES } from '../motor.mjs';
import { lerConfiguracao } from './decidir.mjs';
import { gerarT2 } from '../../tarefas/t2.mjs';

process.env.MARITACA_API_KEY = 'chave-de-teste-motor-789';

const temporarias = [];
test.after(() => {
  for (const pasta of temporarias) fs.rmSync(pasta, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
});

// Programa que imita a saída do Pi e relata os argumentos, as variáveis de ambiente e a pasta em que rodou.
const PI_DE_MENTIRA = `
const args = process.argv.slice(2);
const corte = args.indexOf('--');
const emitir = (o) => process.stdout.write(JSON.stringify(o) + '\\n');
const relato = {
  args: corte === -1 ? args : args.slice(0, corte),
  kit: Object.fromEntries(Object.entries(process.env).filter(([k]) => k.startsWith('KIT_'))),
  variaveis: Object.keys(process.env).sort(),
  cwd: process.cwd(),
};
emitir({ type: 'message_start', message: { role: 'assistant', content: [] } });
emitir({ type: 'message_end', message: { role: 'assistant', content: [{ type: 'text', text: JSON.stringify(relato) }], stopReason: 'stop', usage: {} } });
emitir({ type: 'agent_settled', aborted: false });
`;

// Monta uma T2 conferida por ferramenta com o gabarito ao lado, o programa de mentira e duas extensões vazias.
function preparar() {
  const raiz = fs.mkdtempSync(path.join(os.tmpdir(), 'motor-cerca-'));
  temporarias.push(raiz);
  const binario = path.join(raiz, 'pi-de-mentira.mjs');
  fs.writeFileSync(binario, PI_DE_MENTIRA);
  const pastaTarefa = path.join(raiz, 'tarefa');
  fs.mkdirSync(pastaTarefa);
  const { gabarito } = gerarT2({ pasta: pastaTarefa, semente: 8, funcoes: 4, fases: 2, conferir: 'ferramenta' });
  const arquivoDoGabarito = path.join(raiz, 'gabarito.json');
  fs.writeFileSync(arquivoDoGabarito, JSON.stringify(gabarito));
  const extensao = path.join(raiz, 'com-ferramenta.ts');
  const muda = path.join(raiz, 'sem-ferramenta.ts');
  for (const arquivo of [extensao, muda]) fs.writeFileSync(arquivo, 'export default function () {}\n');
  let n = 0;
  const base = () => ({ pastaTarefa, baseUrl: 'http://127.0.0.1:9', binario, pastaRegistro: path.join(raiz, `registro-${++n}`) });
  const tarefa = { nome: 't2', gabarito: arquivoDoGabarito, estado: path.join(raiz, 'estado-da-tarefa.json'), registro: path.join(raiz, 'chamadas.jsonl') };
  return { raiz, pastaTarefa, base, tarefa, extensao, muda };
}

async function relatar(opcoes) {
  const motor = await criarMotor(opcoes);
  try {
    const r = await motor.enviar('ver');
    assert.equal(r.encerramento, 'assentou', r.erro ?? '');
    const relato = JSON.parse(r.respostas[0].texto);
    return {
      motor, args: relato.args, kit: relato.kit, variaveis: relato.variaveis, cwd: relato.cwd,
      ferramentas: relato.args[relato.args.indexOf('--tools') + 1],
      extensoes: relato.args.filter((a, i) => relato.args[i - 1] === '-e'),
    };
  } finally {
    await motor.fechar();
  }
}

// Os argumentos sem a pasta de registro, que muda de um motor para outro.
const neutro = (r) => r.args.map((x) => x.split(r.motor.pastaRegistro).join('<registro>'));
const semACerca = (lista) => lista.filter((x, i) => x !== EXTENSAO_CERCA && !(x === '-e' && lista[i + 1] === EXTENSAO_CERCA));
const variaveisDaCerca = (kit) => Object.fromEntries(Object.entries(kit).filter(([k]) => k.startsWith('KIT_CERCA_')));
const LIMPA = FERRAMENTAS_PADRAO.join(',');

test('cerca ligada por padrão: a extensão entra com -e, as duas variáveis vão ao Pi e a lista de --tools não muda', async () => {
  const a = preparar();
  // Variáveis KIT_CERCA_ do processo que chamou não passam: só o motor decide.
  process.env.KIT_CERCA_PASTA = path.join(a.raiz, 'de-fora');
  process.env.KIT_CERCA_REGISTRO = path.join(a.raiz, 'de-fora.jsonl');
  try {
    assert.ok(fs.statSync(EXTENSAO_CERCA).isFile());
    const padrao = await relatar(a.base());
    const ligada = await relatar({ ...a.base(), cerca: true });
    for (const r of [padrao, ligada]) {
      assert.equal(r.ferramentas, LIMPA);
      assert.deepEqual(r.extensoes, [EXTENSAO_CERCA]);
      assert.deepEqual(r.kit, { KIT_CERCA_PASTA: path.resolve(a.pastaTarefa), KIT_CERCA_REGISTRO: path.join(r.motor.pastaRegistro, 'cerca.jsonl') });
      assert.deepEqual([r.motor.cerca, r.motor.arquivoDaCerca], [true, path.join(r.motor.pastaRegistro, 'cerca.jsonl')]);
      // A extensão lê as variáveis como o motor as passou, e a pasta é a mesma em que o processo roda.
      assert.deepEqual(lerConfiguracao(r.kit), { pasta: path.resolve(a.pastaTarefa), registro: r.motor.arquivoDaCerca });
      assert.equal(fs.realpathSync(r.cwd), fs.realpathSync(r.kit.KIT_CERCA_PASTA));
      assert.ok(path.isAbsolute(r.kit.KIT_CERCA_PASTA));
      // Criar o motor não grava o registro.
      assert.equal(fs.existsSync(r.motor.arquivoDaCerca), false);
    }
    assert.deepEqual(neutro(padrao), neutro(ligada));
  } finally {
    delete process.env.KIT_CERCA_PASTA;
    delete process.env.KIT_CERCA_REGISTRO;
  }
});

test('cerca: false dá os argumentos e o ambiente de um motor sem a cerca, sozinha e junto das outras opções', async () => {
  const a = preparar();
  const sem = await relatar({ ...a.base(), cerca: false });
  assert.deepEqual([sem.ferramentas, sem.extensoes, sem.kit], [LIMPA, [], {}]);
  assert.equal(sem.args.includes('-e'), false);
  assert.deepEqual([sem.motor.cerca, sem.motor.arquivoDaCerca], [false, null]);
  // A lista inteira de argumentos de uma primeira mensagem, sem nada da cerca.
  assert.deepEqual(neutro(sem), [
    '--mode', 'json', '--agent-dir', path.join('<registro>', 'pi-perfil'), '--session-dir', path.join('<registro>', 'pi-sessoes'),
    '--no-extensions', '--no-skills', '--no-context-files', '--no-mcp', '--no-prompt-templates', '--no-themes', '--offline', '--no-approve',
    '--model', 'maritaca/S5', '--thinking', 'high', '--tools', LIMPA,
  ]);
  assert.equal(sem.variaveis.some((nome) => nome.startsWith('KIT_')), false);

  // Em cada combinação, ligar a cerca só acrescenta o último -e e as duas variáveis.
  const combinacoes = {
    limpo: {},
    tarefa: { tarefa: a.tarefa },
    retomada: { retomada: { modo: 'obrigar' } },
    extensoes: { extensoes: [a.extensao] },
    extensoesSemFerramenta: { extensoesSemFerramenta: [a.muda] },
    ferramentas: { ferramentas: ['read', 'ls'] },
    tudo: { tarefa: a.tarefa, retomada: {}, extensoes: [a.extensao], extensoesSemFerramenta: [a.muda] },
  };
  for (const [nome, opcoes] of Object.entries(combinacoes)) {
    const desligada = await relatar({ ...a.base(), ...opcoes, cerca: false });
    const ligada = await relatar({ ...a.base(), ...opcoes });
    assert.equal(desligada.extensoes.includes(EXTENSAO_CERCA), false, nome);
    assert.deepEqual(variaveisDaCerca(desligada.kit), {}, nome);
    assert.equal(ligada.extensoes.at(-1), EXTENSAO_CERCA, nome);
    assert.equal(ligada.extensoes.filter((e) => e === EXTENSAO_CERCA).length, 1, nome);
    assert.deepEqual(ligada.extensoes.slice(0, -1), desligada.extensoes, nome);
    assert.equal(ligada.ferramentas, desligada.ferramentas, nome);
    assert.deepEqual(semACerca(neutro(ligada)), neutro(desligada), nome);
    assert.deepEqual(Object.keys(variaveisDaCerca(ligada.kit)), ['KIT_CERCA_PASTA', 'KIT_CERCA_REGISTRO'], nome);
    const semAsDaCerca = (r) => Object.keys(r.kit).filter((k) => !k.startsWith('KIT_CERCA_')).sort();
    assert.deepEqual(semAsDaCerca(ligada), semAsDaCerca(desligada), nome);
    assert.deepEqual(ligada.variaveis.filter((k) => !k.startsWith('KIT_CERCA_')), desligada.variaveis, nome);
  }
});

test('cerca junto das outras opções: a extensão dela vem por último e não entra na escolha de --tools', async () => {
  const a = preparar();
  const comTarefa = await relatar({ ...a.base(), tarefa: a.tarefa });
  assert.equal(comTarefa.ferramentas, 'read,write,edit,ls,grep,find,rodar_testes');
  assert.deepEqual(comTarefa.extensoes, [EXTENSAO_TAREFA, EXTENSAO_CERCA]);

  const comRetomada = await relatar({ ...a.base(), retomada: { modo: 'refazer' } });
  assert.equal(comRetomada.ferramentas, LIMPA);
  assert.deepEqual(comRetomada.extensoes, [EXTENSAO_RETOMADA, EXTENSAO_CERCA]);

  const comExtensoes = await relatar({ ...a.base(), extensoes: [a.extensao] });
  assert.equal(comExtensoes.ferramentas, FERRAMENTAS_COM_EXTENSOES.join(','));
  assert.deepEqual(comExtensoes.extensoes, [a.extensao, EXTENSAO_CERCA]);

  const comMudas = await relatar({ ...a.base(), extensoesSemFerramenta: [a.muda] });
  assert.equal(comMudas.ferramentas, LIMPA);
  assert.deepEqual(comMudas.extensoes, [a.muda, EXTENSAO_CERCA]);

  const comTudo = await relatar({ ...a.base(), tarefa: a.tarefa, retomada: {}, extensoes: [a.extensao], extensoesSemFerramenta: [a.muda] });
  assert.equal(comTudo.ferramentas, FERRAMENTAS_COM_EXTENSOES.join(','));
  assert.deepEqual(comTudo.extensoes, [a.extensao, a.muda, EXTENSAO_TAREFA, EXTENSAO_RETOMADA, EXTENSAO_CERCA]);

  // A extensão da cerca listada também em `extensoesSemFerramenta` entra uma vez só, por último.
  const repetida = await relatar({ ...a.base(), extensoesSemFerramenta: [EXTENSAO_CERCA, a.muda], retomada: {} });
  assert.deepEqual(repetida.extensoes, [a.muda, EXTENSAO_RETOMADA, EXTENSAO_CERCA]);
  // Com a cerca desligada, a lista fica como veio.
  const naLista = await relatar({ ...a.base(), extensoesSemFerramenta: [EXTENSAO_CERCA, a.muda], cerca: false });
  assert.deepEqual(naLista.extensoes, [EXTENSAO_CERCA, a.muda]);
  assert.deepEqual(naLista.kit, {});

  // A segunda mensagem, com --continue, leva a mesma extensão e as mesmas variáveis.
  const motor = await criarMotor({ ...a.base(), retomada: {} });
  try {
    const relatos = [];
    for (const mensagem of ['primeira', 'segunda']) relatos.push(JSON.parse((await motor.enviar(mensagem)).respostas[0].texto));
    assert.equal(relatos[1].args.includes('--continue'), true);
    for (const relato of relatos) assert.deepEqual(relato.args.filter((x, i) => relato.args[i - 1] === '-e'), [EXTENSAO_RETOMADA, EXTENSAO_CERCA]);
    assert.deepEqual(variaveisDaCerca(relatos[1].kit), variaveisDaCerca(relatos[0].kit));
  } finally {
    await motor.fechar();
  }
});

test('cerca que não é true nem false é recusada', async () => {
  const a = preparar();
  for (const valor of [null, 0, 1, 'true', 'false', '', {}, []]) {
    await assert.rejects(criarMotor({ ...a.base(), cerca: valor }), (erro) => erro instanceof TypeError && /`cerca` precisa ser true ou false/.test(erro.message), JSON.stringify(valor));
  }
});

test('pastaTarefa em caminho relativo: a variável da cerca leva o caminho absoluto', async () => {
  const a = preparar();
  const relativa = path.relative(process.cwd(), a.pastaTarefa);
  if (path.isAbsolute(relativa)) return; // a pasta temporária fica em outro disco: não há caminho relativo até ela
  const r = await relatar({ ...a.base(), pastaTarefa: relativa });
  assert.equal(r.kit.KIT_CERCA_PASTA, path.resolve(a.pastaTarefa));
  assert.equal(fs.realpathSync(r.cwd), fs.realpathSync(a.pastaTarefa));
});
