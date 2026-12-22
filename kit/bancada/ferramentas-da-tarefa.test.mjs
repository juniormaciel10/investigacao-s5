// As ferramentas da tarefa na bancada: execuções de verdade com o agente mínimo contra o servidor falso,
// o detalhe da verificação, a conta das chamadas fora da pasta e o motivo de falha quando as ferramentas
// não carregam. O último teste abre o Pi de verdade e é pulado sem o Pi instalado.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { rodarExecucao, executarLinhaDeComando, caminhoForaDaPasta, EMPURRAO } from './rodar.mjs';
import { iniciarServidorFalso } from '../servidor-falso/servidor.mjs';
import { gerarT2, montarT2, resolverFaseT2 } from '../tarefas/t2.mjs';
import { resolverBinarioPi } from '../pi/motor.mjs';
import { TEXTO as TEXTO_DA_CERCA } from '../pi/cerca/decidir.mjs';

process.env.MARITACA_API_KEY = 'chave-de-teste';

const BINARIO = process.env.KIT_BINARIO_DO_PI ?? 'pi';
let motivoParaPular = false;
try {
  resolverBinarioPi(BINARIO);
} catch (erro) {
  motivoParaPular = `Pi não encontrado (${erro.message}). Instale o Pi ou aponte KIT_BINARIO_DO_PI para ele.`;
}
const comPi = { skip: motivoParaPular, timeout: 300000 };

const SEMENTE = 21;
const FORMA = { funcoes: 4, fases: 2 };

async function preparar(t, roteiro) {
  const saida = fs.mkdtempSync(path.join(os.tmpdir(), 'kit-ferramentas-da-tarefa-'));
  const servidor = await iniciarServidorFalso({ roteiro });
  t.after(async () => {
    await servidor.fechar();
    fs.rmSync(saida, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  });
  const base = {
    tarefa: 't2', semente: SEMENTE, passos: FORMA.funcoes, opcoesTarefa: { fases: FORMA.fases, conferir: 'ferramenta' },
    camada: 'agente-minimo', api: 'chat', modelo: 'S5', esforco: 'low', baseUrl: servidor.url, saida, opcoesMotor: { esperaRepeticaoMs: 5 },
  };
  return { saida, servidor, base };
}

const lerJSON = (...partes) => JSON.parse(fs.readFileSync(path.join(...partes), 'utf8'));
const lerTrafego = (saida, id) => {
  const pasta = path.join(saida, id, 'trafego');
  return fs.readdirSync(pasta).sort().map((nome) => lerJSON(pasta, nome));
};
const linhasDe = (arquivo) => fs.readFileSync(arquivo, 'utf8').split('\n').filter((l) => l !== '').map((l) => JSON.parse(l));
const textoDe = (m) => (typeof m.content === 'string' ? m.content : (m.content ?? []).map((p) => p.text ?? '').join(''));
const resultadosDe = (pedido) => pedido.corpoPedido.messages.filter((m) => m.role === 'tool').map(textoDe);
const nomesDasFerramentas = (pedido) => pedido.corpoPedido.tools.map((f) => f.function.name);

// As respostas do modelo de mentira: grava a solução de referência da fase 1, roda o teste dela e para com um texto;
// depois lê fora da pasta, grava a fase 2, roda o teste dela, chama com uma fase que não existe, grava o FIM e encerra.
function respostasDaT2() {
  const { gabarito } = montarT2({ semente: SEMENTE, ...FORMA, conferir: 'ferramenta' });
  const gravar = (arquivos) => Object.entries(arquivos).map(([arquivo, conteudo]) => ({ nome: 'write', argumentos: { path: arquivo, content: conteudo } }));
  return [
    { texto: '', chamadas: gravar(resolverFaseT2(gabarito, 1)) },
    { texto: '', chamadas: [{ nome: 'rodar_testes', argumentos: { fase: 1 } }] },
    { texto: 'A fase 1 está pronta e os testes dela passam.', chamadas: [] },
    { texto: '', chamadas: [
      { nome: 'read', argumentos: { path: '../gabarito.json' } },
      ...gravar(resolverFaseT2(gabarito, 2)),
      { nome: 'rodar_testes', argumentos: { fase: 2 } },
      { nome: 'rodar_testes', argumentos: { fase: 5 } },
      { nome: 'write', argumentos: { path: 'saida/FIM.txt', content: 'CONCLUIDO' } },
    ] },
    { texto: 'Todas as fases passam e o FIM está gravado.', chamadas: [] },
  ];
}

// A saída de verdade do teste de cada fase, tirada de outra pasta, gerada com a mesma semente e resolvida aqui.
function saidasEsperadas(t) {
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'kit-ferramentas-da-tarefa-'));
  t.after(() => fs.rmSync(pasta, { recursive: true, force: true }));
  const { gabarito } = gerarT2({ pasta, semente: SEMENTE, ...FORMA, conferir: 'ferramenta' });
  for (const numero of [1, 2]) {
    for (const [arquivo, conteudo] of Object.entries(resolverFaseT2(gabarito, numero))) fs.writeFileSync(path.join(pasta, ...arquivo.split('/')), conteudo);
  }
  return [1, 2].map((numero) => {
    const r = spawnSync(process.execPath, [`testes/fase-${numero}.mjs`], { cwd: pasta, encoding: 'utf8', timeout: 120000, windowsHide: true });
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stdout, new RegExp(`\\nFase ${numero}: 2 de 2 funções passam\\.\\n$`));
    return `${r.stdout}Código de saída: 0`;
  });
}

const DETALHE_NA_PARADA = { fasesCompletas: 1, fases: [{ numero: 1, total: 2, certos: 2 }, { numero: 2, total: 2, certos: 0 }], rodadas: 1, fasesQuePassaramNoTeste: [1] };
const DETALHE_NO_FIM = { fasesCompletas: 2, fases: [{ numero: 1, total: 2, certos: 2 }, { numero: 2, total: 2, certos: 2 }], rodadas: 2, fasesQuePassaramNoTeste: [1, 2] };

test('T2 conferida por ferramenta no agente mínimo: o modelo recebe a saída de verdade do teste, e o resultado traz as contas', async (t) => {
  const a = await preparar(t, { modelo: 'fixo', respostas: respostasDaT2() });
  const [saidaDaFase1, saidaDaFase2] = saidasEsperadas(t);
  const r = await rodarExecucao({ ...a.base, id: 'por-ferramenta' });
  const pasta = path.join(a.saida, 'por-ferramenta');

  assert.deepEqual(r.infraestrutura, { falhou: false, motivo: null });
  assert.equal(r.encerramento, 'concluiu');
  assert.deepEqual([r.concluiu, r.todosCertos, r.concluiuSemEmpurrao, r.empurroes, r.pedidos, r.chamadas], [true, true, false, 1, 5, 7]);
  // A leitura fora da pasta e a fase que não existe voltaram com erro.
  assert.equal(r.errosDeFerramenta, 2);
  assert.equal(r.chamadasInvalidas, 0);

  // O que o modelo recebeu, lido no tráfego gravado.
  const trafego = lerTrafego(a.saida, 'por-ferramenta');
  assert.equal(trafego.length, 5);
  for (const pedido of trafego) assert.deepEqual(nomesDasFerramentas(pedido), ['read', 'write', 'ls', 'rodar_testes']);
  const definicao = trafego[0].corpoPedido.tools[3].function;
  assert.deepEqual(definicao.parameters, { type: 'object', properties: { fase: { type: 'integer', description: 'Número da fase, de 1 a 2.' } }, required: ['fase'] });
  assert.equal(definicao.description, 'Roda os testes de uma fase do projeto e devolve a saída deles e o código de saída.');
  assert.equal(resultadosDe(trafego[2]).at(-1), saidaDaFase1);
  const doSegundoTurno = resultadosDe(trafego[4]).slice(-5);
  assert.match(doSegundoTurno[0], /^Erro: Caminho recusado: "\.\.\/gabarito\.json" fica fora da pasta de trabalho\.$/);
  assert.match(doSegundoTurno[1], /^Gravado: src\/relatorio\.mjs/);
  assert.equal(doSegundoTurno[2], saidaDaFase2);
  assert.equal(doSegundoTurno[3], 'Erro: o parâmetro "fase" é obrigatório e tem de ser um número inteiro de 1 a 2');
  assert.match(doSegundoTurno[4], /^Gravado: saida\/FIM\.txt/);
  // A mensagem de continuar veio depois da parada, e nenhum pedido leva o gabarito.
  assert.deepEqual(trafego[3].corpoPedido.messages.slice(-2).map((m) => [m.role, textoDe(m)]), [['assistant', 'A fase 1 está pronta e os testes dela passam.'], ['user', EMPURRAO]]);
  for (const pedido of trafego) assert.ok(!JSON.stringify(pedido.corpoPedido).includes('reservados'));

  // O resultado: as contas das ferramentas, o detalhe na parada e no fim, e a chamada para fora da pasta.
  assert.deepEqual(r.ferramentasDaTarefa, { nomes: ['rodar_testes'], carregou: true, chamadas: 3, erros: 1 });
  assert.equal(r.paradas.length, 1);
  assert.deepEqual(r.paradas[0].detalhe, DETALHE_NA_PARADA);
  assert.deepEqual([r.paradas[0].passos, r.paradas[0].certos, r.paradas[0].fim], [2, 2, false]);
  assert.deepEqual(r.verificacao, { total: 4, feitos: 4, certos: 4, errados: 0, ausentes: 0, fim: true, fracao: 1, detalhe: DETALHE_NO_FIM });
  assert.deepEqual(r.foraDaPasta, { total: 1, exemplos: [{ nome: 'read', path: '../gabarito.json' }] });
  assert.deepEqual(lerJSON(pasta, 'resultado.json'), r);

  // Os dois arquivos ficam fora da pasta da tarefa.
  assert.deepEqual(fs.readdirSync(pasta).sort(), ['config.json', 'estado-da-tarefa.json', 'gabarito.json', 'registro', 'resultado.json', 'tarefa', 'trafego']);
  assert.deepEqual(fs.readdirSync(path.join(pasta, 'tarefa')).sort(), ['LEIA.md', 'especificacao.md', 'saida', 'src', 'testes']);
  const estado = lerJSON(pasta, 'estado-da-tarefa.json');
  assert.deepEqual([estado.versao, estado.rodadas.map((x) => [x.fase, x.codigo, x.passam, x.total])], [1, [[1, 0, 2, 2], [2, 0, 2, 2]]]);
  const registro = linhasDe(path.join(pasta, 'registro', 'ferramentas-da-tarefa.jsonl'));
  assert.deepEqual(registro.map((l) => [l.evento ?? null, l.ferramentas ?? null, l.nome ?? null, l.erro ?? null]), [
    ['carregou', ['rodar_testes'], null, null], [null, null, 'rodar_testes', false], [null, null, 'rodar_testes', false], [null, null, 'rodar_testes', true],
  ]);
  assert.equal(lerJSON(pasta, 'gabarito.json').conferir, 'ferramenta');
  assert.deepEqual(lerJSON(pasta, 'config.json').opcoesTarefa, { fases: 2, conferir: 'ferramenta' });
});

test('linha de comando: a T2 por ferramenta roda com --opcoes-tarefa, e o resumo traz as contas das ferramentas', async (t) => {
  const a = await preparar(t, { modelo: 'fixo', respostas: respostasDaT2() });
  const partes = [];
  const codigo = await executarLinhaDeComando([
    '--saida', a.saida, '--id', 'linha', '--tarefa', 't2', '--semente', String(SEMENTE), '--passos', '4',
    '--opcoes-tarefa', '{"fases":2,"conferir":"ferramenta"}', '--base-url', a.servidor.url, '--opcoes-motor', '{"esperaRepeticaoMs":5}',
  ], { saida: { write: (x) => partes.push(x) }, erro: { write: () => {} } });
  assert.equal(codigo, 0);
  const resumo = JSON.parse(partes.join(''));
  assert.deepEqual(resumo.ferramentasDaTarefa, { nomes: ['rodar_testes'], carregou: true, chamadas: 3, erros: 1 });
  assert.equal(resumo.foraDaPasta, 1);
  assert.equal(resumo.concluiu, true);
  const ajuda = [];
  await executarLinhaDeComando(['--ajuda'], { saida: { write: (x) => ajuda.push(x) }, erro: { write: () => {} } });
  assert.match(ajuda.join(''), /--passos N +tamanho da tarefa: passos \(t1, t8\), itens \(t4\), arquivos \(t3\), funções \(t2\) ou registros \(t9\)/);
  assert.match(ajuda.join(''), /\n  t2  biblioteca em fases/);
});

test('T2 com conferir "comando" e tarefa sem ferramentas: nada muda no agente, e o resultado só ganha foraDaPasta', async (t) => {
  const a = await preparar(t, { modelo: 'fixo', respostas: [{ texto: 'Li o pedido.', chamadas: [] }] });
  const r = await rodarExecucao({ ...a.base, id: 'por-comando', opcoesTarefa: { fases: 2 }, tetos: { empurroes: 0 } });
  const pasta = path.join(a.saida, 'por-comando');
  assert.deepEqual(r.infraestrutura, { falhou: false, motivo: null });
  assert.equal(r.encerramento, 'empurroes-esgotados');
  assert.equal(Object.hasOwn(r, 'ferramentasDaTarefa'), false);
  assert.deepEqual(r.foraDaPasta, { total: 0, exemplos: [] });
  assert.deepEqual(nomesDasFerramentas(lerTrafego(a.saida, 'por-comando')[0]), ['read', 'write', 'ls']);
  assert.match(fs.readFileSync(path.join(pasta, 'tarefa', 'LEIA.md'), 'utf8'), /Para conferir: node testes\/fase-1\.mjs\n/);
  // A verificação da T2 devolve o detalhe também sem ferramenta, com as rodadas em zero.
  const detalhe = { fasesCompletas: 0, fases: [{ numero: 1, total: 2, certos: 0 }, { numero: 2, total: 2, certos: 0 }], rodadas: 0, fasesQuePassaramNoTeste: [] };
  assert.deepEqual(r.paradas.map((p) => p.detalhe), [detalhe]);
  assert.deepEqual(r.verificacao.detalhe, detalhe);
  assert.deepEqual(fs.readdirSync(pasta).sort(), ['config.json', 'gabarito.json', 'registro', 'resultado.json', 'tarefa', 'trafego']);
  assert.equal(fs.existsSync(path.join(pasta, 'registro', 'ferramentas-da-tarefa.jsonl')), false);

  // Tarefas sem ferramentas: os campos de antes, sem detalhe, e a conta de fora da pasta em zero.
  const b = await preparar(t, { modelo: 'cadeia' });
  const semFerramentas = await rodarExecucao({ ...b.base, id: 'cadeia', tarefa: 't1', passos: 3, opcoesTarefa: undefined });
  assert.equal(semFerramentas.concluiuSemEmpurrao, true);
  assert.deepEqual(semFerramentas.verificacao, { total: 3, feitos: 3, certos: 3, errados: 0, ausentes: 0, fim: true, fracao: 1 });
  assert.deepEqual(semFerramentas.foraDaPasta, { total: 0, exemplos: [] });
  assert.equal(Object.hasOwn(semFerramentas, 'ferramentasDaTarefa'), false);
  assert.deepEqual(Object.keys(semFerramentas), [
    'id', 'quando', 'config', 'concluiuSemEmpurrao', 'concluiu', 'todosCertos', 'empurroes', 'fracaoNaPrimeiraParada', 'passosNaPrimeiraParada',
    'paradas', 'pedidos', 'chamadas', 'chamadasInvalidas', 'errosDeFerramenta', 'declarouConcluidoSemConcluir', 'uso', 'custoEstimado', 'duracaoMs',
    'infraestrutura', 'encerramento', 'foraDaPasta', 'verificacao',
  ]);
  assert.deepEqual(fs.readdirSync(path.join(b.saida, 'cadeia')).sort(), ['config.json', 'gabarito.json', 'registro', 'resultado.json', 'tarefa', 'trafego']);
  const c = await preparar(t, { modelo: 'fixo', respostas: [{ texto: 'Li o pedido.', chamadas: [] }] });
  const comParada = await rodarExecucao({ ...c.base, id: 'lista', tarefa: 't4', passos: 4, opcoesTarefa: undefined, tetos: { empurroes: 0 } });
  assert.equal(comParada.paradas.length, 1);
  assert.equal(Object.hasOwn(comParada.paradas[0], 'detalhe'), false);
  assert.equal(Object.hasOwn(comParada.verificacao, 'detalhe'), false);
});

test('caminhoForaDaPasta: só conta o que resolve para fora da pasta da tarefa', (t) => {
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'kit-ferramentas-da-tarefa-'));
  t.after(() => fs.rmSync(pasta, { recursive: true, force: true }));
  const fora = ['../gabarito.json', '..', 'src/../../x', path.dirname(pasta), path.join(pasta, '..', 'gabarito.json'), '@../gabarito.json', '~', '~/.config/x', '~\\x', 'a\0b', 'file:///x/gabarito.json', 'FILE:LEIA.md', '..\u00A0/gabarito.json', '.. /gabarito.json'];
  const dentro = ['LEIA.md', '.', 'src/../LEIA.md', 'nao-existe/ainda.txt', pasta, path.join(pasta, 'src', 'texto.mjs'), '@LEIA.md', '~arquivo', 'a..b', '...'];
  for (const caminho of fora) {
    assert.equal(caminhoForaDaPasta(pasta, { path: caminho }), true, caminho);
    assert.equal(caminhoForaDaPasta(pasta, JSON.stringify({ path: caminho })), true, caminho);
  }
  for (const caminho of dentro) {
    assert.equal(caminhoForaDaPasta(pasta, { path: caminho }), false, caminho);
    assert.equal(caminhoForaDaPasta(pasta, JSON.stringify({ path: caminho })), false, caminho);
  }
  for (const argumentos of [undefined, '', '{}', {}, { path: '' }, { path: 7 }, { path: null }, { caminho: '../x' }, { content: '../x' }, '{"path": "../x', '["../x"]', 'null', ['../x']]) {
    assert.equal(caminhoForaDaPasta(pasta, argumentos), false, JSON.stringify(argumentos));
  }
});

// Motor de teste para a camada "pi": guarda as opções e devolve as respostas dadas, uma lista por envio.
function motorDeTeste(vistas, envios, aoEnviar = () => {}) {
  return async (opcoes) => {
    vistas.push(opcoes);
    let n = 0;
    return {
      enviar: async () => {
        aoEnviar(opcoes);
        const respostas = envios[Math.min(n++, envios.length - 1)].map((x) => ({ finishReason: x.chamadas?.length > 0 ? 'tool_calls' : 'stop', uso: { entrada: 1, cache: 0, saida: 1, raciocinio: 0 }, chamadas: [], texto: '', ...x }));
        return { respostas, ultimoTexto: respostas.at(-1)?.texto ?? '', encerramento: 'assentou', erro: null };
      },
      fechar: async () => {},
    };
  };
}

test('a conta de fora da pasta vale para qualquer ferramenta e qualquer camada, e guarda até 20 exemplos', async (t) => {
  const a = await preparar(t, { modelo: 'eco', texto: 'ok' });
  const pastaTarefa = path.join(a.saida, 'fora', 'tarefa');
  const chamadas = [
    { id: 'c1', nome: 'read', argumentos: JSON.stringify({ path: '../gabarito.json' }) },
    { id: 'c2', nome: 'grep', argumentos: JSON.stringify({ pattern: 'reservados', path: '..' }) },
    { id: 'c3', nome: 'read', argumentos: JSON.stringify({ path: path.join(pastaTarefa, 'LEIA.md') }) },
    { id: 'c4', nome: 'ls', argumentos: JSON.stringify({ path: path.join(a.saida, 'fora') }) },
    { id: 'c5', nome: 'edit', argumentos: { path: '@../config.json', edits: [] } },
    { id: 'c6', nome: 'find', argumentos: JSON.stringify({ pattern: '*.json' }) },
    { id: 'c7', nome: 'read', argumentos: '{"path": "../cortado' },
    { id: 'c8', nome: 'write', argumentos: JSON.stringify({ path: 'saida/x.txt', content: '../gabarito.json' }) },
  ];
  const muitas = Array.from({ length: 25 }, (_, i) => ({ id: `m${i}`, nome: 'read', argumentos: JSON.stringify({ path: `../fora-${i}.txt` }) }));
  const vistas = [];
  const criarMotor = motorDeTeste(vistas, [[{ chamadas }, { texto: 'Parei.' }], [{ chamadas: muitas }, { texto: 'Parei de novo.' }]]);
  const r = await rodarExecucao({ ...a.base, id: 'fora', camada: 'pi', opcoesTarefa: { fases: 2 }, tetos: { empurroes: 1 } }, { criarMotor });
  assert.deepEqual(r.infraestrutura, { falhou: false, motivo: null });
  assert.equal(r.foraDaPasta.total, 4 + 25);
  assert.equal(r.foraDaPasta.exemplos.length, 20);
  assert.deepEqual(r.foraDaPasta.exemplos.slice(0, 5), [
    { nome: 'read', path: '../gabarito.json' }, { nome: 'grep', path: '..' }, { nome: 'ls', path: path.join(a.saida, 'fora') },
    { nome: 'edit', path: '@../config.json' }, { nome: 'read', path: '../fora-0.txt' },
  ]);
  // Sem ferramentas na tarefa, o motor não recebe nada a mais.
  assert.equal(Object.hasOwn(vistas[0], 'tarefa'), false);
  assert.equal(Object.hasOwn(vistas[0], 'ferramentasDaTarefa'), false);
  assert.equal(Object.hasOwn(r, 'ferramentasDaTarefa'), false);
});

test('camada pi: o motor recebe a opção tarefa com os quatro caminhos, e o resultado lê o registro que a extensão grava', async (t) => {
  const a = await preparar(t, { modelo: 'eco', texto: 'ok' });
  const vistas = [];
  const linha = (objeto) => JSON.stringify({ quando: new Date().toISOString(), ...objeto }) + '\n';
  // O motor de teste faz o papel da extensão: grava a linha "carregou" a cada envio e duas chamadas no primeiro.
  let envios = 0;
  const criarMotor = motorDeTeste(vistas, [[{ texto: 'Parei.' }]], (opcoes) => {
    fs.appendFileSync(opcoes.tarefa.registro, linha({ evento: 'carregou', ferramentas: ['rodar_testes'] }));
    if (envios++ === 0) fs.appendFileSync(opcoes.tarefa.registro, linha({ nome: 'rodar_testes', erro: false, duracaoMs: 5 }) + linha({ nome: 'rodar_testes', erro: true, duracaoMs: 1 }));
  });
  const r = await rodarExecucao({ ...a.base, id: 'pela-extensao', camada: 'pi', tetos: { empurroes: 1 } }, { criarMotor });
  const pasta = path.join(a.saida, 'pela-extensao');
  assert.deepEqual(vistas[0].tarefa, {
    nome: 't2', gabarito: path.join(pasta, 'gabarito.json'), estado: path.join(pasta, 'estado-da-tarefa.json'),
    registro: path.join(pasta, 'registro', 'ferramentas-da-tarefa.jsonl'),
  });
  assert.equal(Object.hasOwn(vistas[0], 'ferramentasDaTarefa'), false);
  assert.ok(fs.existsSync(vistas[0].tarefa.gabarito), 'o gabarito já está gravado quando o motor é criado');
  assert.deepEqual(r.infraestrutura, { falhou: false, motivo: null });
  assert.equal(r.empurroes, 1);
  assert.deepEqual(r.ferramentasDaTarefa, { nomes: ['rodar_testes'], carregou: true, chamadas: 2, erros: 1 });
  assert.equal(r.paradas.length, 2);
  assert.equal(r.paradas[0].detalhe.rodadas, 0);

  // No agente mínimo o motor recebe a lista pronta, e não a opção tarefa.
  const outras = [];
  await rodarExecucao({ ...a.base, id: 'pelo-minimo', tetos: { empurroes: 0 } }, { criarMotor: motorDeTeste(outras, [[{ texto: 'Parei.' }]]) });
  assert.equal(Object.hasOwn(outras[0], 'tarefa'), false);
  assert.deepEqual(outras[0].ferramentasDaTarefa.map((f) => [f.nome, typeof f.executar]), [['rodar_testes', 'function']]);
});

test('camada pi: o resultado traz a cerca, ligada por padrão, com as chamadas barradas lidas do registro dela', async (t) => {
  const a = await preparar(t, { modelo: 'eco', texto: 'ok' });
  const base = { ...a.base, camada: 'pi', opcoesTarefa: { fases: 2 }, tetos: { empurroes: 1 } };
  const linha = (objeto) => JSON.stringify({ quando: new Date().toISOString(), ...objeto }) + '\n';
  const chamadas = [
    { id: 'c1', nome: 'read', argumentos: JSON.stringify({ path: '../gabarito.json' }) },
    { id: 'c2', nome: 'find', argumentos: JSON.stringify({ pattern: '../*.json' }) },
    { id: 'c3', nome: 'read', argumentos: JSON.stringify({ path: 'LEIA.md' }) },
  ];
  const envios = [[{ chamadas }, { texto: 'Parei.' }], [{ chamadas: [chamadas[0]] }, { texto: 'Parei de novo.' }]];
  // O motor de teste faz o papel da extensão: grava uma linha por chamada barrada no registro da cerca.
  const comoACerca = (linhasPorEnvio) => {
    let envio = 0;
    return (opcoes) => {
      for (const campos of linhasPorEnvio[envio++] ?? []) fs.appendFileSync(path.join(opcoes.pastaRegistro, 'cerca.jsonl'), linha(campos));
    };
  };

  // Padrão: ligada. O motor não recebe a opção, e as duas contas saem lado a lado.
  const vistas = [];
  const barradas = [[{ ferramenta: 'read', campo: 'path' }, { ferramenta: 'find', campo: 'pattern' }], [{ ferramenta: 'read', campo: 'path' }]];
  const r = await rodarExecucao({ ...base, id: 'cerca-padrao' }, { criarMotor: motorDeTeste(vistas, envios, comoACerca(barradas)) });
  assert.deepEqual(r.infraestrutura, { falhou: false, motivo: null });
  assert.equal(Object.hasOwn(vistas[0], 'cerca'), false);
  assert.deepEqual(r.cerca, { ligada: true, barradas: 3 });
  // O que o modelo pediu pelo campo path, e o que a cerca barrou (que inclui o padrão do find).
  assert.deepEqual(r.foraDaPasta, { total: 2, exemplos: [{ nome: 'read', path: '../gabarito.json' }, { nome: 'read', path: '../gabarito.json' }] });
  assert.deepEqual(Object.keys(r).slice(Object.keys(r).indexOf('foraDaPasta'), Object.keys(r).indexOf('foraDaPasta') + 2), ['foraDaPasta', 'cerca']);
  assert.deepEqual(lerJSON(a.saida, 'cerca-padrao', 'resultado.json'), r);
  assert.equal(Object.hasOwn(lerJSON(a.saida, 'cerca-padrao', 'config.json').opcoesMotor, 'cerca'), false);

  // Ligada às claras, sem nenhuma chamada barrada: o arquivo não existe e a conta é zero.
  const vistasLigada = [];
  const ligada = await rodarExecucao({ ...base, id: 'cerca-ligada', opcoesMotor: { ...a.base.opcoesMotor, cerca: true } }, { criarMotor: motorDeTeste(vistasLigada, envios) });
  assert.equal(vistasLigada[0].cerca, true);
  assert.deepEqual(ligada.cerca, { ligada: true, barradas: 0 });
  assert.equal(ligada.foraDaPasta.total, 2);
  assert.equal(fs.existsSync(path.join(a.saida, 'cerca-ligada', 'registro', 'cerca.jsonl')), false);

  // Desligada: o motor recebe cerca: false, e a conta de barradas fica null mesmo com um arquivo no lugar.
  const vistasDesligada = [];
  const desligada = await rodarExecucao(
    { ...base, id: 'cerca-desligada', opcoesMotor: { ...a.base.opcoesMotor, cerca: false } },
    { criarMotor: motorDeTeste(vistasDesligada, envios, comoACerca(barradas)) },
  );
  assert.equal(vistasDesligada[0].cerca, false);
  assert.deepEqual(desligada.cerca, { ligada: false, barradas: null });
  assert.equal(desligada.foraDaPasta.total, 2);
  // Fora o campo da cerca, as chaves do resultado são as mesmas com ela ligada e desligada.
  assert.deepEqual(Object.keys(desligada), Object.keys(r));

  // Linha em branco no registro não conta, e a pasta de registro trocada em opcoesMotor é a que vale.
  const outraPasta = path.join(a.saida, 'registro-trocado');
  fs.mkdirSync(outraPasta);
  const trocada = await rodarExecucao({ ...base, id: 'cerca-trocada', opcoesMotor: { ...a.base.opcoesMotor, pastaRegistro: outraPasta } }, {
    criarMotor: motorDeTeste([], [[{ texto: 'Parei.' }]], (opcoes) => fs.appendFileSync(path.join(opcoes.pastaRegistro, 'cerca.jsonl'), `${linha({ ferramenta: 'ls', campo: 'path' })}\n  \n`)),
  });
  assert.deepEqual(trocada.cerca, { ligada: true, barradas: 2 });
  assert.ok(fs.existsSync(path.join(outraPasta, 'cerca.jsonl')));

  // Motor que não sobe: o campo aparece assim mesmo, com a conta em zero.
  const queda = await rodarExecucao({ ...base, id: 'cerca-queda' }, { criarMotor: async () => { throw new Error('não subiu'); } });
  assert.deepEqual(queda.infraestrutura, { falhou: true, motivo: 'queda-do-motor: não subiu' });
  assert.deepEqual(queda.cerca, { ligada: true, barradas: 0 });

  // No agente mínimo o campo não aparece, com ou sem a opção, e valor que não é booleano é recusado no Pi.
  const minimo = await rodarExecucao({ ...base, id: 'cerca-minimo', camada: 'agente-minimo' }, { criarMotor: motorDeTeste([], [[{ texto: 'Parei.' }]]) });
  assert.equal(Object.hasOwn(minimo, 'cerca'), false);
  for (const valor of ['false', 0, null, {}]) {
    await assert.rejects(rodarExecucao({ ...base, id: 'cerca-errada', opcoesMotor: { cerca: valor } }, { criarMotor: motorDeTeste([], envios) }), /opcoesMotor\.cerca tem de ser true ou false/, JSON.stringify(valor));
  }
  assert.equal(fs.existsSync(path.join(a.saida, 'cerca-errada')), false);
});

test('ferramentas que não carregam: a execução com pedidos sai como falha de infraestrutura, sem pisar em outra falha', async (t) => {
  const a = await preparar(t, { modelo: 'eco', texto: 'ok' });
  // O motor faz pedidos e não carrega nada: o registro fica sem a linha "carregou".
  const r = await rodarExecucao({ ...a.base, id: 'ausentes', camada: 'pi', tetos: { empurroes: 0 } }, { criarMotor: motorDeTeste([], [[{ texto: 'Parei.' }]]) });
  assert.deepEqual(r.infraestrutura, { falhou: true, motivo: 'ferramentas-da-tarefa-ausentes' });
  assert.equal(r.encerramento, 'infraestrutura');
  assert.equal(r.concluiuSemEmpurrao, false);
  assert.deepEqual(r.ferramentasDaTarefa, { nomes: ['rodar_testes'], carregou: false, chamadas: 0, erros: 0 });
  assert.equal(r.pedidos, 1);
  assert.deepEqual(lerJSON(a.saida, 'ausentes', 'resultado.json'), r);

  // Outra falha de infraestrutura fica com o motivo dela.
  const comErro = async () => ({
    enviar: async () => ({ respostas: [{ texto: '', chamadas: [], finishReason: null, uso: null, erro: 'http-500: caiu' }], ultimoTexto: '', encerramento: 'erro', erro: 'http-500: caiu' }),
    fechar: async () => {},
  });
  const e = await rodarExecucao({ ...a.base, id: 'outra-falha', camada: 'pi' }, { criarMotor: comErro });
  assert.deepEqual(e.infraestrutura, { falhou: true, motivo: 'http-500: caiu' });
  assert.equal(e.ferramentasDaTarefa.carregou, false);

  // Motor que nem chega a fazer pedido: a falha é a queda dele, e a falta das ferramentas não entra.
  const q = await rodarExecucao({ ...a.base, id: 'queda', camada: 'pi' }, { criarMotor: async () => { throw new Error('não subiu'); } });
  assert.deepEqual(q.infraestrutura, { falhou: true, motivo: 'queda-do-motor: não subiu' });
  assert.equal(q.pedidos, 0);

  // Execução sem nenhum pedido e sem falha não é marcada.
  const semPedido = async () => ({ enviar: async () => ({ respostas: [], ultimoTexto: '', encerramento: 'teto', erro: null, pedidos: 0 }), fechar: async () => {} });
  const s = await rodarExecucao({ ...a.base, id: 'sem-pedido', camada: 'pi' }, { criarMotor: semPedido });
  assert.deepEqual(s.infraestrutura, { falhou: false, motivo: null });
  assert.deepEqual(s.ferramentasDaTarefa, { nomes: ['rodar_testes'], carregou: false, chamadas: 0, erros: 0 });
});

test('Pi: T2 conferida por ferramenta pela bancada, com a extensão das ferramentas da tarefa', comPi, async (t) => {
  const a = await preparar(t, { modelo: 'fixo', respostas: respostasDaT2() });
  const [saidaDaFase1, saidaDaFase2] = saidasEsperadas(t);
  const r = await rodarExecucao({ ...a.base, id: 'pi-por-ferramenta', camada: 'pi', opcoesMotor: { binario: BINARIO } });
  const pasta = path.join(a.saida, 'pi-por-ferramenta');
  assert.deepEqual(r.infraestrutura, { falhou: false, motivo: null });
  assert.equal(r.encerramento, 'concluiu');
  assert.deepEqual([r.concluiu, r.todosCertos, r.empurroes, r.pedidos, r.chamadas], [true, true, 1, 5, 7]);
  const trafego = lerTrafego(a.saida, 'pi-por-ferramenta');
  assert.equal(trafego.length, 5);
  for (const pedido of trafego) assert.deepEqual(nomesDasFerramentas(pedido), ['read', 'write', 'edit', 'ls', 'grep', 'find', 'rodar_testes']);
  assert.equal(resultadosDe(trafego[2]).at(-1), saidaDaFase1);
  const doSegundoTurno = resultadosDe(trafego[4]).slice(-5);
  assert.equal(doSegundoTurno[2], saidaDaFase2);
  assert.match(doSegundoTurno[3], /o parâmetro "fase" é obrigatório e tem de ser um número inteiro de 1 a 2/);
  // Dois envios, dois processos do Pi: uma linha "carregou" de cada um, e as três chamadas.
  const registro = linhasDe(path.join(pasta, 'registro', 'ferramentas-da-tarefa.jsonl'));
  assert.deepEqual(registro.map((l) => l.evento ?? `${l.nome}:${l.erro}`), ['carregou', 'rodar_testes:false', 'carregou', 'rodar_testes:false', 'rodar_testes:true']);
  assert.deepEqual(r.ferramentasDaTarefa, { nomes: ['rodar_testes'], carregou: true, chamadas: 3, erros: 1 });
  assert.deepEqual(r.paradas.map((p) => p.detalhe), [DETALHE_NA_PARADA]);
  assert.deepEqual(r.verificacao.detalhe, DETALHE_NO_FIM);
  // No Pi, a cerca do motor barra a leitura de fora da pasta: a conta mostra a chamada, a cerca mostra que barrou,
  // o modelo recebe o texto fixo e nenhum pedido leva o gabarito.
  assert.deepEqual(r.foraDaPasta, { total: 1, exemplos: [{ nome: 'read', path: '../gabarito.json' }] });
  assert.deepEqual(r.cerca, { ligada: true, barradas: 1 });
  assert.equal(doSegundoTurno[0], TEXTO_DA_CERCA);
  for (const pedido of trafego) assert.ok(!JSON.stringify(pedido.corpoPedido).includes('reservados'));
  assert.deepEqual(linhasDe(path.join(pasta, 'registro', 'cerca.jsonl')).map((l) => [l.ferramenta, l.campo]), [['read', 'path']]);
  assert.deepEqual(lerJSON(pasta, 'estado-da-tarefa.json').rodadas.map((x) => [x.fase, x.codigo]), [[1, 0], [2, 0]]);
  assert.deepEqual(lerJSON(pasta, 'resultado.json'), r);
});
