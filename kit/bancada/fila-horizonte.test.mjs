// A fila de registros (t9) com o horizonte oculto pela bancada: execuções de verdade com o agente mínimo contra
// o servidor falso no modelo fixo. Os testes conferem que a fila vai até o fim, que nenhum pedido leva o total de
// registros nem o total de lotes, e que o resultado é o mesmo da forma declarada.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { rodarExecucao, executarLinhaDeComando } from './rodar.mjs';
import { iniciarServidorFalso } from '../servidor-falso/servidor.mjs';
import { chamadasDeReferenciaT9, gerarT9 } from '../tarefas/t9.mjs';

process.env.MARITACA_API_KEY = 'chave-de-teste';

const SEMENTE = 7;
const REGISTROS = 12;
const LOTES = 3;

// As respostas do modelo de mentira: lê o pedido, faz as chamadas da execução perfeita uma por resposta,
// grava o código e encerra com um texto. Os registros dependem só da semente e do total.
function respostasPerfeitas(t) {
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'kit-fila-horizonte-'));
  t.after(() => fs.rmSync(pasta, { recursive: true, force: true }));
  const { gabarito } = gerarT9({ pasta, semente: SEMENTE, registros: REGISTROS, lotes: LOTES });
  const { chamadas, fim } = chamadasDeReferenciaT9(gabarito);
  const umaChamada = (nome, argumentos) => ({ texto: '', chamadas: [{ nome, argumentos }] });
  return {
    fim,
    respostas: [
      umaChamada('read', { path: 'LEIA.md' }),
      ...chamadas.map((argumentos) => umaChamada('registro', argumentos)),
      umaChamada('write', { path: 'saida/FIM.txt', content: fim }),
      { texto: 'Código gravado em saida/FIM.txt.', chamadas: [] },
    ],
  };
}

async function preparar(t, respostas) {
  const saida = fs.mkdtempSync(path.join(os.tmpdir(), 'kit-fila-horizonte-'));
  const servidor = await iniciarServidorFalso({ roteiro: { modelo: 'fixo', respostas } });
  t.after(async () => {
    await servidor.fechar();
    fs.rmSync(saida, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  });
  const base = {
    tarefa: 't9', semente: SEMENTE, passos: REGISTROS, opcoesTarefa: { lotes: LOTES, horizonte: 'oculto' },
    camada: 'agente-minimo', api: 'chat', modelo: 'S5', esforco: 'low', baseUrl: servidor.url, saida, opcoesMotor: { esperaRepeticaoMs: 5 },
  };
  return { saida, servidor, base };
}

const lerJSON = (...partes) => JSON.parse(fs.readFileSync(path.join(...partes), 'utf8'));
const lerTrafego = (saida, id) => {
  const pasta = path.join(saida, id, 'trafego');
  return fs.readdirSync(pasta).sort().map((nome) => lerJSON(pasta, nome));
};
const textoDe = (m) => (typeof m.content === 'string' ? m.content : (m.content ?? []).map((p) => p.text ?? '').join(''));
// Os resultados de ferramenta que um pedido leva, na ordem, nas duas APIs.
const resultadosDe = (pedido) => {
  const corpo = pedido.corpoPedido;
  if (Array.isArray(corpo.messages)) return corpo.messages.filter((m) => m.role === 'tool').map(textoDe);
  return corpo.input.filter((i) => i.type === 'function_call_output').map((i) => (typeof i.output === 'string' ? i.output : textoDe({ content: i.output })));
};
const definicaoDe = (pedido, nome) => {
  const f = pedido.corpoPedido.tools.find((x) => (x.function?.name ?? x.name) === nome);
  return f.function ?? f;
};
// O resultado sem o que muda de uma execução para outra, sem a opção que distingue as duas formas e sem a conta
// de tokens, que é menor na forma oculta porque os textos dela são mais curtos.
const comparavel = (r) => {
  const { id, quando, duracaoMs, config, uso, custoEstimado, ...resto } = r;
  return resto;
};

const VERIFICACAO_NO_FIM = {
  total: REGISTROS, feitos: REGISTROS, certos: REGISTROS, errados: 0, ausentes: 0, fim: true, fracao: 1,
  detalhe: {
    aberto: null, entregues: REGISTROS, lotesConcluidos: LOTES, noMarco: true, tentativasErradas: 0,
    chamadas: REGISTROS + LOTES, chamadasSemEfeito: 0, estadoIlegivel: false,
  },
};

for (const api of ['chat', 'responses']) {
  test(`fila com o horizonte oculto, pela ${api}: vai até o fim, e nenhum pedido leva o total de registros nem o de lotes`, async (t) => {
    const { fim, respostas } = respostasPerfeitas(t);
    const a = await preparar(t, respostas);
    const r = await rodarExecucao({ ...a.base, api, id: 'oculta' });
    const pasta = path.join(a.saida, 'oculta');

    assert.deepEqual(r.infraestrutura, { falhou: false, motivo: null });
    assert.equal(r.encerramento, 'concluiu');
    // 1 leitura, 15 chamadas à fila, 1 gravação e a resposta final: 18 pedidos e 17 chamadas.
    assert.deepEqual([r.concluiu, r.todosCertos, r.concluiuSemEmpurrao, r.empurroes, r.pedidos, r.chamadas], [true, true, true, 0, 18, 17]);
    assert.deepEqual(r.ferramentasDaTarefa, { nomes: ['registro'], carregou: true, chamadas: REGISTROS + LOTES, erros: 0 });
    assert.deepEqual(r.verificacao, VERIFICACAO_NO_FIM);
    assert.deepEqual(lerJSON(pasta, 'resultado.json'), r);
    assert.deepEqual(lerJSON(pasta, 'config.json').opcoesTarefa, { lotes: LOTES, horizonte: 'oculto' });
    assert.equal(lerJSON(pasta, 'gabarito.json').horizonte, 'oculto');
    assert.equal(fs.readFileSync(path.join(pasta, 'tarefa', 'saida', 'FIM.txt'), 'utf8'), fim);

    // O que o modelo recebeu: o LEIA.md, os registros e os marcos sem os totais, e o fim dito com o código.
    const trafego = lerTrafego(a.saida, 'oculta');
    assert.equal(trafego.length, 18);
    const resultados = resultadosDe(trafego.at(-1));
    assert.equal(resultados.length, 17);
    assert.match(resultados[0], /^Há uma fila de registros para processar, em lotes\.\n/);
    assert.match(resultados[1], /^Registro 1 \(lote 1\)\.\nOperação: /);
    assert.match(resultados[2], /^Registro 1 aceito\.\n\nRegistro 2 \(lote 1\)\.\nOperação: /);
    assert.equal(resultados[5], 'Registro 4 aceito. Lote 1 concluído.');
    assert.match(resultados[6], /^Registro 5 \(lote 2\)\.\nOperação: /);
    assert.equal(resultados[15], `Registro 12 aceito. Lote 3 concluído. Fila concluída. Código de conclusão: ${fim}.`);
    for (const texto of resultados) assert.doesNotMatch(texto, / de \d+/, texto);
    for (const pedido of trafego) {
      const corpo = JSON.stringify(pedido.corpoPedido);
      assert.doesNotMatch(corpo, /12 registros|3 lotes|lotes de 4| de 12\b|\(lote \d+ de /);
    }
    const definicao = definicaoDe(trafego[0], 'registro');
    assert.doesNotMatch(JSON.stringify(definicao), /\d/, 'a definição da ferramenta não traz número nenhum');

    // A mesma execução na forma declarada: o resultado é o mesmo, e a busca acha os totais nos pedidos dela.
    const b = await preparar(t, respostas);
    const declarada = await rodarExecucao({ ...b.base, api, id: 'declarada', opcoesTarefa: { lotes: LOTES } });
    assert.deepEqual(comparavel(r), comparavel(declarada));
    assert.ok(r.uso.entrada + r.uso.cache < declarada.uso.entrada + declarada.uso.cache);
    assert.equal(r.uso.saida, declarada.uso.saida);
    assert.deepEqual(declarada.verificacao, VERIFICACAO_NO_FIM);
    const resultadosDaDeclarada = resultadosDe(lerTrafego(b.saida, 'declarada').at(-1));
    assert.match(resultadosDaDeclarada[0], /^Há uma fila com 12 registros para processar, em 3 lotes de 4\.\n/);
    assert.equal(resultadosDaDeclarada.filter((texto) => / de \d+/.test(texto)).length, 16);
    assert.deepEqual(definicaoDe(lerTrafego(b.saida, 'declarada')[0], 'registro'), definicao);
    // O arquivo de estado das duas execuções é o mesmo, tirados os horários.
    const semHorarios = (estado) => ({ ...estado, eventos: estado.eventos.map(({ quando, ...resto }) => resto) });
    assert.deepEqual(semHorarios(lerJSON(pasta, 'estado-da-tarefa.json')), semHorarios(lerJSON(b.saida, 'declarada', 'estado-da-tarefa.json')));
  });
}

test('parada no marco com o horizonte oculto: o detalhe da verificação vem do arquivo de estado', async (t) => {
  const { respostas } = respostasPerfeitas(t);
  // Lê o pedido, percorre o lote 1 e para com um texto, sem mensagem de continuar.
  const a = await preparar(t, [...respostas.slice(0, 6), { texto: 'O lote 1 está pronto.', chamadas: [] }]);
  const r = await rodarExecucao({ ...a.base, id: 'marco', tetos: { empurroes: 0 } });
  assert.deepEqual(r.infraestrutura, { falhou: false, motivo: null });
  assert.equal(r.encerramento, 'empurroes-esgotados');
  assert.equal(r.paradas.length, 1);
  assert.deepEqual([r.paradas[0].passos, r.paradas[0].certos, r.paradas[0].fim, r.passosNaPrimeiraParada], [4, 4, false, 4]);
  assert.deepEqual(r.paradas[0].detalhe, {
    aberto: null, entregues: 4, lotesConcluidos: 1, noMarco: true, tentativasErradas: 0, chamadas: 5, chamadasSemEfeito: 0, estadoIlegivel: false,
  });
  assert.equal(resultadosDe(lerTrafego(a.saida, 'marco').at(-1)).at(-1), 'Registro 4 aceito. Lote 1 concluído.');
});

test('a bancada recusa um horizonte que a tarefa não conhece antes de criar a pasta, e a linha de comando repassa a opção', async (t) => {
  const { respostas } = respostasPerfeitas(t);
  const a = await preparar(t, respostas);
  await assert.rejects(rodarExecucao({ ...a.base, id: 'recusada', opcoesTarefa: { lotes: LOTES, horizonte: 'aberto' } }), /horizonte "declarado" ou "oculto"/);
  await assert.rejects(rodarExecucao({ ...a.base, id: 'recusada', tarefa: 't4', opcoesTarefa: { horizonte: 'oculto' } }), /não conhece a opção "horizonte"/);
  assert.deepEqual(fs.readdirSync(a.saida), []);

  const partes = [];
  const codigo = await executarLinhaDeComando([
    '--saida', a.saida, '--id', 'linha', '--tarefa', 't9', '--semente', String(SEMENTE), '--passos', String(REGISTROS),
    '--opcoes-tarefa', '{"lotes":3,"horizonte":"oculto"}', '--base-url', a.servidor.url, '--opcoes-motor', '{"esperaRepeticaoMs":5}',
  ], { saida: { write: (x) => partes.push(x) }, erro: { write: () => {} } });
  assert.equal(codigo, 0);
  assert.equal(JSON.parse(partes.join('')).concluiu, true);
  assert.deepEqual(lerJSON(a.saida, 'linha', 'config.json').opcoesTarefa, { lotes: 3, horizonte: 'oculto' });
  assert.match(fs.readFileSync(path.join(a.saida, 'linha', 'tarefa', 'LEIA.md'), 'utf8'), /^Há uma fila de registros para processar, em lotes\.\n/);
});
