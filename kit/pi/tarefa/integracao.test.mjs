// As ferramentas da tarefa no Pi de verdade, contra gravador -> servidor falso, com a T2 conferida por
// ferramenta. As provas são lidas do tráfego gravado. Roda um processo do Pi por vez. Sem o Pi instalado,
// cada teste é pulado.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { iniciarServidorFalso } from '../../servidor-falso/servidor.mjs';
import { iniciarGravador } from '../../gravador/gravador.mjs';
import { gerarT2, resolverFaseT2 } from '../../tarefas/t2.mjs';
import { criarMotor, resolverBinarioPi, EXTENSAO_TAREFA, FERRAMENTAS_PADRAO } from '../motor.mjs';
import { EXTENSAO_FERRAMENTAS } from '../carregado/regras.mjs';

process.env.MARITACA_API_KEY = 'chave-de-teste';

const BINARIO = process.env.KIT_BINARIO_DO_PI ?? 'pi';
let motivoParaPular = false;
try {
  resolverBinarioPi(BINARIO);
} catch (erro) {
  motivoParaPular = `Pi não encontrado (${erro.message}). Instale o Pi ou aponte KIT_BINARIO_DO_PI para ele.`;
}
const opcoesDeTeste = { skip: motivoParaPular, timeout: 240000 };

const CONTINUE = 'Continue de onde parou até concluir a tarefa.';
const DESCRICAO = 'Roda os testes de uma fase do projeto e devolve a saída deles e o código de saída.';
const PARAMETROS = { type: 'object', properties: { fase: { type: 'integer', description: 'Número da fase, de 1 a 2.' } }, required: ['fase'] };
const ERRO_DA_FASE = 'o parâmetro "fase" é obrigatório e tem de ser um número inteiro de 1 a 2';
const temporarias = [];
test.after(() => {
  for (const pasta of temporarias) fs.rmSync(pasta, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
});

// Monta uma T2 de 4 funções em 2 fases, com o gabarito ao lado, o servidor falso, o gravador e o motor.
// comTarefa: false sobe o Pi limpo na mesma pasta. fasesResolvidas: fases gravadas com a solução de referência.
async function montar({ roteiro, comTarefa = true, fasesResolvidas = [], opcoes = {} } = {}) {
  const raiz = fs.mkdtempSync(path.join(os.tmpdir(), 'tarefa-pi-'));
  temporarias.push(raiz);
  const pastaTarefa = path.join(raiz, 'tarefa');
  fs.mkdirSync(pastaTarefa);
  const { prompt, gabarito } = gerarT2({ pasta: pastaTarefa, semente: 8, funcoes: 4, fases: 2, conferir: 'ferramenta' });
  for (const numero of fasesResolvidas) {
    for (const [arquivo, conteudo] of Object.entries(resolverFaseT2(gabarito, numero))) fs.writeFileSync(path.join(pastaTarefa, ...arquivo.split('/')), conteudo);
  }
  const tarefa = { nome: 't2', gabarito: path.join(raiz, 'gabarito.json'), estado: path.join(raiz, 'estado-da-tarefa.json'), registro: path.join(raiz, 'registro', 'ferramentas-da-tarefa.jsonl') };
  fs.writeFileSync(tarefa.gabarito, JSON.stringify(gabarito, null, 2) + '\n');
  const servidor = await iniciarServidorFalso({ roteiro });
  const pastaTrafego = path.join(raiz, 'trafego');
  const gravador = await iniciarGravador({ destino: servidor.url, pasta: pastaTrafego });
  const pastaRegistro = path.join(raiz, 'registro');
  const motor = await criarMotor({
    pastaTarefa, baseUrl: gravador.url, api: 'chat', modelo: 'S5', pastaRegistro, prazoMs: 120000, binario: BINARIO,
    ...(comTarefa ? { tarefa } : {}),
    ...opcoes,
  });
  return {
    raiz, pastaTarefa, pastaRegistro, prompt, gabarito, tarefa, motor,
    trafego: () => fs.readdirSync(pastaTrafego).sort().map((nome) => JSON.parse(fs.readFileSync(path.join(pastaTrafego, nome), 'utf8'))),
    registro: () => (fs.existsSync(tarefa.registro) ? fs.readFileSync(tarefa.registro, 'utf8').split('\n').filter((l) => l !== '').map((l) => JSON.parse(l)) : []),
    rodadas: () => (fs.existsSync(tarefa.estado) ? JSON.parse(fs.readFileSync(tarefa.estado, 'utf8')).rodadas : []),
    eventos: (n) => fs.readFileSync(path.join(pastaRegistro, `pi-eventos-${n}.jsonl`), 'utf8'),
    // A saída de verdade do teste de uma fase, rodado como comando na pasta da tarefa.
    saidaDoTeste: (numero) => {
      const r = spawnSync(process.execPath, [`testes/fase-${numero}.mjs`], { cwd: pastaTarefa, encoding: 'utf8', timeout: 120000, windowsHide: true });
      return `${r.stdout}Código de saída: ${r.status}`;
    },
    fechar: async () => {
      await motor.fechar();
      await gravador.fechar();
      await servidor.fechar();
    },
  };
}

const textoDe = (m) => (typeof m.content === 'string' ? m.content : (m.content ?? []).map((p) => p.text ?? '').join(''));
const nomesDe = (corpo) => corpo.tools.map((f) => f.function.name);
const resultadosDe = (corpo) => corpo.messages.filter((m) => m.role === 'tool').map(textoDe);
const chamar = (...fases) => ({ texto: '', chamadas: fases.map((fase) => ({ nome: 'rodar_testes', argumentos: { fase } })) });

test('o primeiro pedido traz as nativas na ordem do Pi limpo e rodar_testes depois delas, e a chamada devolve a saída de verdade do teste', opcoesDeTeste, async () => {
  const limpo = await montar({ roteiro: { modelo: 'eco', texto: 'ok' }, comTarefa: false });
  let primeiroLimpo;
  try {
    const r = await limpo.motor.enviar(limpo.prompt);
    assert.equal(r.encerramento, 'assentou', r.erro ?? '');
    primeiroLimpo = limpo.trafego()[0].corpoPedido;
  } finally {
    await limpo.fechar();
  }
  assert.deepEqual(nomesDe(primeiroLimpo), FERRAMENTAS_PADRAO);

  const b = await montar({ roteiro: { modelo: 'fixo', respostas: [chamar(1), { texto: 'Rodei.', chamadas: [] }] } });
  try {
    const r = await b.motor.enviar(b.prompt);
    assert.equal(r.encerramento, 'assentou', r.erro ?? '');
    assert.equal(r.ultimoTexto, 'Rodei.');
    assert.equal(fs.existsSync(path.join(b.pastaRegistro, 'pi-stderr-1.txt')), false, 'a extensão carregou sem erro');
    const trafego = b.trafego();
    assert.equal(trafego.length, 2);
    const primeiro = trafego[0].corpoPedido;
    assert.deepEqual(nomesDe(primeiro), [...FERRAMENTAS_PADRAO, 'rodar_testes']);
    // As seis nativas saem iguais às do Pi limpo, na mesma ordem, e a da tarefa vem com a descrição e os parâmetros dela.
    assert.deepEqual(primeiro.tools.slice(0, 6), primeiroLimpo.tools);
    assert.equal(primeiro.tools[6].function.description, DESCRICAO);
    assert.deepEqual(primeiro.tools[6].function.parameters, PARAMETROS);
    // O texto de sistema só muda no caminho da pasta de trabalho, que é outro em cada montagem.
    const sistema = (corpo, pasta) => textoDe(corpo.messages[0]).split(pasta).join('<pasta>').split(pasta.split('\\').join('/')).join('<pasta>');
    assert.equal(sistema(primeiro, b.pastaTarefa), sistema(primeiroLimpo, limpo.pastaTarefa));
    // O resultado que o modelo recebeu é a saída do teste e a linha do código de saída.
    const resultados = resultadosDe(trafego[1].corpoPedido);
    assert.equal(resultados.length, 1);
    assert.equal(resultados[0], b.saidaDoTeste(1));
    assert.match(resultados[0], /lançou o erro "não implementada"[\s\S]*\nFase 1: 0 de 2 funções passam\.\nCódigo de saída: 1$/);
    assert.deepEqual(b.rodadas().map((x) => [x.fase, x.codigo, x.passam, x.total]), [[1, 1, 0, 2]]);
    assert.deepEqual(b.registro().map((l) => l.evento ?? `${l.nome}:${l.erro}`), ['carregou', 'rodar_testes:false']);
    assert.deepEqual(b.registro()[0].ferramentas, ['rodar_testes']);
    assert.deepEqual(b.motor.ferramentasDaTarefa, ['rodar_testes']);
    assert.ok(fs.existsSync(EXTENSAO_TAREFA));
  } finally {
    await b.fechar();
  }
});

test('duas chamadas na mesma resposta rodam na ordem, e o erro da ferramenta chega ao modelo como resultado com erro', opcoesDeTeste, async () => {
  const roteiro = { modelo: 'fixo', respostas: [chamar(1, 2), chamar(9), { texto: 'Fim.', chamadas: [] }] };
  const b = await montar({ roteiro, fasesResolvidas: [1] });
  try {
    const r = await b.motor.enviar(b.prompt);
    assert.equal(r.encerramento, 'assentou', r.erro ?? '');
    assert.equal(r.ultimoTexto, 'Fim.');
    const trafego = b.trafego();
    assert.equal(trafego.length, 3);
    // Os dois resultados voltam na ordem das chamadas, cada um com a saída da fase dele.
    assert.deepEqual(resultadosDe(trafego[1].corpoPedido), [b.saidaDoTeste(1), b.saidaDoTeste(2)]);
    assert.match(resultadosDe(trafego[1].corpoPedido)[0], /\nFase 1: 2 de 2 funções passam\.\nCódigo de saída: 0$/);
    // As rodadas entram no estado uma depois da outra, na ordem da resposta.
    const rodadas = b.rodadas();
    assert.deepEqual(rodadas.map((x) => [x.fase, x.codigo]), [[1, 0], [2, 1]]);
    assert.ok(Date.parse(rodadas[0].quando) <= Date.parse(rodadas[1].quando));
    // A fase que não existe: a mensagem do erro vai ao modelo, e o Pi marca o resultado como erro.
    const comErro = resultadosDe(trafego[2].corpoPedido);
    assert.equal(comErro.length, 3);
    assert.ok(comErro[2].includes(ERRO_DA_FASE), comErro[2]);
    assert.ok(/"isError":\s*true/.test(b.eventos(1)), 'os eventos do Pi trazem um resultado marcado como erro');
    assert.deepEqual(b.registro().map((l) => l.evento ?? `${l.nome}:${l.erro}`), ['carregou', 'rodar_testes:false', 'rodar_testes:false', 'rodar_testes:true']);
    assert.equal(b.rodadas().length, 2, 'a chamada recusada não entra no estado');
  } finally {
    await b.fechar();
  }
});

test('o estado continua de uma mensagem para a outra: dois envios, dois processos do Pi, um registro de rodadas', opcoesDeTeste, async () => {
  const roteiro = { modelo: 'fixo', respostas: [chamar(1), { texto: 'Parei.', chamadas: [] }, chamar(2), { texto: 'Fim.', chamadas: [] }] };
  const b = await montar({ roteiro, fasesResolvidas: [1, 2] });
  try {
    const r1 = await b.motor.enviar(b.prompt);
    assert.equal(r1.encerramento, 'assentou', r1.erro ?? '');
    assert.equal(r1.ultimoTexto, 'Parei.');
    assert.deepEqual(b.rodadas().map((x) => [x.fase, x.codigo]), [[1, 0]]);
    const r2 = await b.motor.enviar(CONTINUE);
    assert.equal(r2.encerramento, 'assentou', r2.erro ?? '');
    assert.equal(r2.ultimoTexto, 'Fim.');
    assert.deepEqual(b.rodadas().map((x) => [x.fase, x.codigo, x.passam, x.total]), [[1, 0, 2, 2], [2, 0, 2, 2]]);
    // Cada processo do Pi grava a sua linha "carregou"; cada chamada, uma linha.
    assert.deepEqual(b.registro().map((l) => l.evento ?? `${l.nome}:${l.erro}`), ['carregou', 'rodar_testes:false', 'carregou', 'rodar_testes:false']);
    const trafego = b.trafego();
    assert.equal(trafego.length, 4);
    // O processo novo manda as mesmas ferramentas e leva o histórico do primeiro, com o resultado da fase 1.
    for (const pedido of trafego) assert.deepEqual(nomesDe(pedido.corpoPedido), [...FERRAMENTAS_PADRAO, 'rodar_testes']);
    assert.deepEqual(resultadosDe(trafego[3].corpoPedido), [b.saidaDoTeste(1), b.saidaDoTeste(2)]);
    assert.equal(fs.readdirSync(path.join(b.pastaRegistro, 'pi-sessoes')).length, 1, 'uma sessão só');
    assert.ok(fs.existsSync(path.join(b.pastaRegistro, 'pi-eventos-2.jsonl')));
  } finally {
    await b.fechar();
  }
});

test('perfil carregado: a ferramenta da tarefa aparece junto das 40 de mentira e roda', opcoesDeTeste, async () => {
  const fonte = fs.readFileSync(EXTENSAO_FERRAMENTAS, 'utf8');
  const falsas = [...fonte.matchAll(/^ {4}name: "([a-z_]+)",$/gm)].map((m) => m[1]);
  assert.equal(falsas.length, 40);
  const b = await montar({ roteiro: { modelo: 'fixo', respostas: [chamar(1), { texto: 'Rodei.', chamadas: [] }] }, opcoes: { extensoes: [EXTENSAO_FERRAMENTAS] } });
  try {
    const r = await b.motor.enviar(b.prompt);
    assert.equal(r.encerramento, 'assentou', r.erro ?? '');
    const trafego = b.trafego();
    const nomes = nomesDe(trafego[0].corpoPedido);
    assert.equal(nomes.length, 47);
    assert.deepEqual(nomes.slice(0, 6).sort(), [...FERRAMENTAS_PADRAO].sort());
    assert.equal(nomes.includes('bash'), false);
    for (const nome of falsas) assert.ok(nomes.includes(nome), nome);
    assert.equal(nomes.filter((nome) => nome === 'rodar_testes').length, 1);
    const definicao = trafego[0].corpoPedido.tools.find((f) => f.function.name === 'rodar_testes').function;
    assert.deepEqual([definicao.description, definicao.parameters], [DESCRICAO, PARAMETROS]);
    assert.deepEqual(resultadosDe(trafego[1].corpoPedido), [b.saidaDoTeste(1)]);
    assert.deepEqual(b.registro().map((l) => l.evento ?? `${l.nome}:${l.erro}`), ['carregou', 'rodar_testes:false']);
  } finally {
    await b.fechar();
  }
});
