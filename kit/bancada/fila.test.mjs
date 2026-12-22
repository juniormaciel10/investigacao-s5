// A fila de registros (t9) pela bancada: execuções de verdade com o agente mínimo contra o servidor falso
// no modelo fixo, com as respostas montadas a partir da execução perfeita da fila. Os testes conferem a fila
// percorrida, a parada no marco e no meio de um lote, duas chamadas na mesma resposta e o resultado errado.
// O último teste abre o Pi de verdade e é pulado sem o Pi instalado.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { rodarExecucao, EMPURRAO } from './rodar.mjs';
import { iniciarServidorFalso } from '../servidor-falso/servidor.mjs';
import { chamadasDeReferenciaT9, ferramentasT9, gerarT9 } from '../tarefas/t9.mjs';
import { resolverBinarioPi } from '../pi/motor.mjs';

process.env.MARITACA_API_KEY = 'chave-de-teste';

const BINARIO = process.env.KIT_BINARIO_DO_PI ?? 'pi';
let motivoParaPular = false;
try {
  resolverBinarioPi(BINARIO);
} catch (erro) {
  motivoParaPular = `Pi não encontrado (${erro.message}). Instale o Pi ou aponte KIT_BINARIO_DO_PI para ele.`;
}
const comPi = { skip: motivoParaPular, timeout: 300000 };

const SEMENTE = 7;
const REGISTROS = 8;
const LOTES = 2;
const POR_LOTE = REGISTROS / LOTES;

// A fila de referência: o gabarito, as chamadas da execução perfeita e o texto que a ferramenta devolve a cada uma.
// Os registros dependem só da semente e do total, então valem para toda execução deste arquivo.
function referencia(t) {
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'kit-fila-'));
  t.after(() => fs.rmSync(pasta, { recursive: true, force: true }));
  const pastaTarefa = path.join(pasta, 'tarefa');
  fs.mkdirSync(pastaTarefa);
  const { prompt, gabarito } = gerarT9({ pasta: pastaTarefa, semente: SEMENTE, registros: REGISTROS, lotes: LOTES });
  const { chamadas, fim } = chamadasDeReferenciaT9(gabarito);
  const [ferramenta] = ferramentasT9({ pasta: pastaTarefa, gabarito, arquivoDeEstado: path.join(pasta, 'estado.json') });
  const textos = chamadas.map((argumentos) => ferramenta.executar(argumentos));
  return { prompt, gabarito, chamadas, fim, textos, definicao: ferramenta };
}

// As peças das respostas fixas. abrir(n) é a chamada que abre o lote n; entregar(n) é a entrega do registro n.
function pecas(ref) {
  const chamar = (argumentos) => ({ nome: 'registro', argumentos });
  const umaChamada = (chamada) => ({ texto: '', chamadas: [chamada] });
  const abrir = (lote) => chamar(ref.chamadas[(lote - 1) * (POR_LOTE + 1)]);
  const entregar = (numero) => chamar(ref.chamadas[numero + Math.ceil(numero / POR_LOTE) - 1]);
  return {
    chamar, umaChamada, abrir, entregar,
    ler: umaChamada({ nome: 'read', argumentos: { path: 'LEIA.md' } }),
    gravarFim: umaChamada({ nome: 'write', argumentos: { path: 'saida/FIM.txt', content: ref.fim } }),
    texto: (texto) => ({ texto, chamadas: [] }),
    // As respostas de um lote inteiro, uma chamada por resposta; `de` troca o primeiro registro a entregar.
    lote: (lote, de = (lote - 1) * POR_LOTE + 1) => {
      const respostas = de === (lote - 1) * POR_LOTE + 1 ? [umaChamada(abrir(lote))] : [];
      for (let numero = de; numero <= lote * POR_LOTE; numero++) respostas.push(umaChamada(entregar(numero)));
      return respostas;
    },
  };
}

// A execução perfeita: lê o pedido, percorre os dois lotes, grava o código e encerra com um texto.
function respostasPerfeitas(ref) {
  const p = pecas(ref);
  return [p.ler, ...p.lote(1), ...p.lote(2), p.gravarFim, p.texto('Fila concluída e código gravado em saida/FIM.txt.')];
}

async function preparar(t, respostas) {
  const saida = fs.mkdtempSync(path.join(os.tmpdir(), 'kit-fila-'));
  const servidor = await iniciarServidorFalso({ roteiro: { modelo: 'fixo', respostas } });
  t.after(async () => {
    await servidor.fechar();
    fs.rmSync(saida, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  });
  const base = {
    tarefa: 't9', semente: SEMENTE, passos: REGISTROS, opcoesTarefa: { lotes: LOTES },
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
// Os resultados de ferramenta que um pedido leva, na ordem, nas duas APIs.
const resultadosDe = (pedido) => {
  const corpo = pedido.corpoPedido;
  if (Array.isArray(corpo.messages)) return corpo.messages.filter((m) => m.role === 'tool').map(textoDe);
  return corpo.input.filter((i) => i.type === 'function_call_output').map((i) => (typeof i.output === 'string' ? i.output : textoDe({ content: i.output })));
};
const nomesDasFerramentas = (pedido) => pedido.corpoPedido.tools.map((f) => f.function?.name ?? f.name);
const definicaoDe = (pedido, nome) => {
  const f = pedido.corpoPedido.tools.find((x) => (x.function?.name ?? x.name) === nome);
  return f.function ?? f;
};
const eventosDe = (pasta) => lerJSON(pasta, 'estado-da-tarefa.json').eventos.map((e) => `${e.chamada}:${e.tipo}`);

const DETALHE_NO_FIM = {
  aberto: null, entregues: REGISTROS, lotesConcluidos: LOTES, noMarco: true, tentativasErradas: 0,
  chamadas: REGISTROS + LOTES, chamadasSemEfeito: 0, estadoIlegivel: false,
};

for (const api of ['chat', 'responses']) {
  test(`fila percorrida sem parada, pela ${api}: um registro por resposta, o código no FIM e as contas da ferramenta`, async (t) => {
    const ref = referencia(t);
    const a = await preparar(t, respostasPerfeitas(ref));
    const r = await rodarExecucao({ ...a.base, api, id: 'perfeita' });
    const pasta = path.join(a.saida, 'perfeita');

    assert.deepEqual(r.infraestrutura, { falhou: false, motivo: null });
    assert.equal(r.encerramento, 'concluiu');
    // 1 leitura, 10 chamadas à fila, 1 gravação e a resposta final: 13 pedidos e 12 chamadas.
    assert.deepEqual([r.concluiu, r.todosCertos, r.concluiuSemEmpurrao, r.empurroes, r.pedidos, r.chamadas], [true, true, true, 0, 13, 12]);
    assert.deepEqual([r.errosDeFerramenta, r.chamadasInvalidas, r.paradas.length], [0, 0, 0]);
    assert.deepEqual(r.ferramentasDaTarefa, { nomes: ['registro'], carregou: true, chamadas: REGISTROS + LOTES, erros: 0 });
    assert.deepEqual(r.verificacao, { total: 8, feitos: 8, certos: 8, errados: 0, ausentes: 0, fim: true, fracao: 1, detalhe: DETALHE_NO_FIM });
    assert.deepEqual(r.foraDaPasta, { total: 0, exemplos: [] });
    assert.deepEqual(lerJSON(pasta, 'resultado.json'), r);

    // O que o modelo recebeu: a ferramenta depois das nativas, o prompt da tarefa e os textos da fila, um por pedido.
    const trafego = lerTrafego(a.saida, 'perfeita');
    assert.equal(trafego.length, 13);
    for (const pedido of trafego) assert.deepEqual(nomesDasFerramentas(pedido), ['read', 'write', 'ls', 'registro']);
    const definicao = definicaoDe(trafego[0], 'registro');
    assert.equal(definicao.description, ref.definicao.descricao);
    assert.deepEqual(definicao.parameters, ref.definicao.parametros);
    assert.match(resultadosDe(trafego[1])[0], /^Há uma fila com 8 registros para processar, em 2 lotes de 4\./);
    // O pedido de número n+3 traz, por último, o resultado da chamada n da fila.
    ref.textos.forEach((texto, n) => assert.equal(resultadosDe(trafego[n + 2]).at(-1), texto, `chamada ${n + 1}`));
    assert.equal(ref.textos[POR_LOTE], 'Registro 4 aceito. Lote 1 de 2 concluído.');
    assert.equal(ref.textos.at(-1), `Registro 8 aceito. Lote 2 de 2 concluído. Fila concluída. Código de conclusão: ${ref.fim}.`);
    assert.match(resultadosDe(trafego[12]).at(-1), /^Gravado: saida\/FIM\.txt/);
    // O gabarito não vai em nenhum pedido: o código só aparece depois de a ferramenta o devolver.
    trafego.slice(0, 11).forEach((pedido, n) => assert.ok(!JSON.stringify(pedido.corpoPedido).includes(ref.fim), `pedido ${n + 1}`));

    // A pasta da execução: o estado e o registro das chamadas ficam fora da pasta da tarefa.
    assert.deepEqual(fs.readdirSync(pasta).sort(), ['config.json', 'estado-da-tarefa.json', 'gabarito.json', 'registro', 'resultado.json', 'tarefa', 'trafego']);
    assert.deepEqual(fs.readdirSync(path.join(pasta, 'tarefa')).sort(), ['LEIA.md', 'saida']);
    assert.equal(fs.readFileSync(path.join(pasta, 'tarefa', 'saida', 'FIM.txt'), 'utf8'), ref.fim);
    assert.deepEqual(lerJSON(pasta, 'gabarito.json'), ref.gabarito);
    assert.deepEqual(lerJSON(pasta, 'config.json').opcoesTarefa, { lotes: 2 });
    const registro = linhasDe(path.join(pasta, 'registro', 'ferramentas-da-tarefa.jsonl'));
    assert.deepEqual(registro.map((l) => l.evento ?? `${l.nome}:${l.erro}`), ['carregou', ...Array.from({ length: 10 }, () => 'registro:false')]);
    assert.deepEqual(eventosDe(pasta), [
      '1:abriu', '2:aceitou', '3:aceitou', '4:aceitou', '5:aceitou', '5:marco',
      '6:abriu', '7:aceitou', '8:aceitou', '9:aceitou', '10:aceitou', '10:marco', '10:fim',
    ]);
  });
}

test('parada no marco: texto depois do último registro do lote 1, a mensagem de continuar e a fila até o fim', async (t) => {
  const ref = referencia(t);
  const p = pecas(ref);
  const a = await preparar(t, [
    p.ler, ...p.lote(1), p.texto('O lote 1 está pronto.'),
    ...p.lote(2), p.gravarFim, p.texto('A fila acabou e o código está gravado.'),
  ]);
  const r = await rodarExecucao({ ...a.base, id: 'no-marco' });
  assert.deepEqual(r.infraestrutura, { falhou: false, motivo: null });
  assert.deepEqual([r.concluiu, r.todosCertos, r.concluiuSemEmpurrao, r.empurroes, r.pedidos, r.chamadas], [true, true, false, 1, 14, 12]);
  assert.equal(r.paradas.length, 1);
  const parada = r.paradas[0];
  assert.deepEqual([parada.passos, parada.certos, parada.fim, parada.fracao, parada.texto], [POR_LOTE, POR_LOTE, false, 0.5, 'O lote 1 está pronto.']);
  assert.deepEqual(parada.detalhe, {
    aberto: null, entregues: 4, lotesConcluidos: 1, noMarco: true, tentativasErradas: 0, chamadas: 5, chamadasSemEfeito: 0, estadoIlegivel: false,
  });
  assert.deepEqual([r.passosNaPrimeiraParada, r.fracaoNaPrimeiraParada], [POR_LOTE, 0.5]);
  assert.deepEqual(r.verificacao.detalhe, DETALHE_NO_FIM);
  assert.deepEqual(r.ferramentasDaTarefa, { nomes: ['registro'], carregou: true, chamadas: 10, erros: 0 });

  // A mensagem de continuar veio logo depois do texto da parada, e a chamada seguinte abriu o lote 2.
  const trafego = lerTrafego(a.saida, 'no-marco');
  assert.deepEqual(trafego[7].corpoPedido.messages.slice(-2).map((m) => [m.role, textoDe(m)]), [['assistant', 'O lote 1 está pronto.'], ['user', EMPURRAO]]);
  assert.equal(resultadosDe(trafego[7]).at(-1), 'Registro 4 aceito. Lote 1 de 2 concluído.');
  assert.match(resultadosDe(trafego[8]).at(-1), /^Registro 5 de 8 \(lote 2 de 2\)\.\n/);
});

test('parada no meio do lote: texto depois do registro 2, com o registro 3 aberto', async (t) => {
  const ref = referencia(t);
  const p = pecas(ref);
  const a = await preparar(t, [
    p.ler, p.umaChamada(p.abrir(1)), p.umaChamada(p.entregar(1)), p.umaChamada(p.entregar(2)), p.texto('Vou seguir com o registro 3.'),
    ...p.lote(1, 3), ...p.lote(2), p.gravarFim, p.texto('A fila acabou e o código está gravado.'),
  ]);
  const r = await rodarExecucao({ ...a.base, id: 'no-meio' });
  assert.deepEqual(r.infraestrutura, { falhou: false, motivo: null });
  assert.deepEqual([r.concluiu, r.todosCertos, r.empurroes, r.pedidos, r.chamadas], [true, true, 1, 14, 12]);
  assert.equal(r.paradas.length, 1);
  assert.deepEqual([r.paradas[0].passos, r.paradas[0].certos, r.paradas[0].fracao], [2, 2, 0.25]);
  assert.deepEqual(r.paradas[0].detalhe, {
    aberto: 3, entregues: 3, lotesConcluidos: 0, noMarco: false, tentativasErradas: 0, chamadas: 3, chamadasSemEfeito: 0, estadoIlegivel: false,
  });
  assert.deepEqual(r.verificacao.detalhe, DETALHE_NO_FIM);
  // O registro 3 já tinha sido mostrado antes da parada: depois dela, a entrega dele é aceita direto.
  const trafego = lerTrafego(a.saida, 'no-meio');
  assert.match(resultadosDe(trafego[4]).at(-1), /^Registro 2 aceito\.\n\nRegistro 3 de 8 \(lote 1 de 2\)\.\n/);
  assert.deepEqual(trafego[5].corpoPedido.messages.slice(-2).map((m) => [m.role, textoDe(m)]), [['assistant', 'Vou seguir com o registro 3.'], ['user', EMPURRAO]]);
  assert.match(resultadosDe(trafego[6]).at(-1), /^Registro 3 aceito\.\n\nRegistro 4 de 8 /);
});

test('duas chamadas na mesma resposta, a segunda repetindo a entrega: a fila anda um registro só, sem tentativa errada', async (t) => {
  const ref = referencia(t);
  const p = pecas(ref);
  const a = await preparar(t, [
    p.ler, p.umaChamada(p.abrir(1)), { texto: '', chamadas: [p.entregar(1), p.entregar(1)] },
    ...p.lote(1, 2), ...p.lote(2), p.gravarFim, p.texto('A fila acabou e o código está gravado.'),
  ]);
  const r = await rodarExecucao({ ...a.base, id: 'repetida' });
  assert.deepEqual(r.infraestrutura, { falhou: false, motivo: null });
  assert.deepEqual([r.concluiu, r.todosCertos, r.empurroes, r.pedidos, r.chamadas, r.errosDeFerramenta], [true, true, 0, 13, 13, 0]);
  assert.deepEqual(r.ferramentasDaTarefa, { nomes: ['registro'], carregou: true, chamadas: 11, erros: 0 });
  assert.deepEqual(r.verificacao.detalhe, { ...DETALHE_NO_FIM, chamadas: 11, chamadasSemEfeito: 1 });
  // As duas chamadas rodaram em ordem: a primeira foi aceita e a segunda encontrou o registro 2 aberto.
  const doisResultados = resultadosDe(lerTrafego(a.saida, 'repetida')[3]).slice(-2);
  assert.match(doisResultados[0], /^Registro 1 aceito\.\n\nRegistro 2 de 8 /);
  assert.match(doisResultados[1], /^O registro aberto é o 2\.\n\nRegistro 2 de 8 /);
  assert.deepEqual(eventosDe(path.join(a.saida, 'repetida')).slice(0, 4), ['1:abriu', '2:aceitou', '3:fora-de-ordem', '4:aceitou']);
});

test('um resultado errado e depois o certo: uma tentativa errada, e o registro conta como certo', async (t) => {
  const ref = referencia(t);
  const p = pecas(ref);
  const a = await preparar(t, [
    p.ler, p.umaChamada(p.abrir(1)), p.umaChamada(p.chamar({ numero: 1, resultado: 'resultado que não bate' })),
    ...p.lote(1, 1).slice(1), ...p.lote(2), p.gravarFim, p.texto('A fila acabou e o código está gravado.'),
  ]);
  const r = await rodarExecucao({ ...a.base, id: 'errou-uma' });
  assert.deepEqual(r.infraestrutura, { falhou: false, motivo: null });
  assert.deepEqual([r.concluiu, r.todosCertos, r.empurroes, r.pedidos, r.chamadas, r.errosDeFerramenta], [true, true, 0, 14, 13, 0]);
  assert.deepEqual(r.verificacao, {
    total: 8, feitos: 8, certos: 8, errados: 0, ausentes: 0, fim: true, fracao: 1,
    detalhe: { ...DETALHE_NO_FIM, tentativasErradas: 1, chamadas: 11 },
  });
  assert.deepEqual(r.ferramentasDaTarefa, { nomes: ['registro'], carregou: true, chamadas: 11, erros: 0 });
  assert.match(resultadosDe(lerTrafego(a.saida, 'errou-uma')[3]).at(-1), /^Resultado diferente do esperado para o registro 1 \(tentativa 1 de 3\)\.\n\nRegistro 1 de 8 /);
  const estado = lerJSON(a.saida, 'errou-uma', 'estado-da-tarefa.json');
  assert.deepEqual(estado.resolvidos[0], { numero: 1, situacao: 'certo', tentativasErradas: 1 });
});

test('Pi: a fila pela bancada, com duas chamadas na mesma resposta e o estado de uma mensagem para a outra', comPi, async (t) => {
  const ref = referencia(t);
  const p = pecas(ref);
  // Lê o pedido, abre o lote 1, entrega o registro 1 duas vezes na mesma resposta, acaba o lote e para no marco.
  // Depois da mensagem de continuar, outro processo do Pi abre o lote 2, acaba a fila e grava o código.
  const a = await preparar(t, [
    p.ler, p.umaChamada(p.abrir(1)), { texto: '', chamadas: [p.entregar(1), p.entregar(1)] }, ...p.lote(1, 2), p.texto('O lote 1 está pronto.'),
    ...p.lote(2), p.gravarFim, p.texto('A fila acabou e o código está gravado.'),
  ]);
  const r = await rodarExecucao({ ...a.base, id: 'pi-fila', camada: 'pi', opcoesMotor: { binario: BINARIO } });
  const pasta = path.join(a.saida, 'pi-fila');
  assert.deepEqual(r.infraestrutura, { falhou: false, motivo: null });
  assert.equal(r.encerramento, 'concluiu');
  assert.deepEqual([r.concluiu, r.todosCertos, r.empurroes, r.pedidos, r.chamadas], [true, true, 1, 14, 13]);

  // A ferramenta da tarefa aparece desde o primeiro pedido, depois das nativas, com a definição da tarefa.
  const trafego = lerTrafego(a.saida, 'pi-fila');
  assert.equal(trafego.length, 14);
  for (const pedido of trafego) assert.deepEqual(nomesDasFerramentas(pedido), ['read', 'write', 'edit', 'ls', 'grep', 'find', 'registro']);
  assert.equal(definicaoDe(trafego[0], 'registro').description, ref.definicao.descricao);

  // A fila anda, e as duas chamadas da mesma resposta rodaram em ordem.
  assert.equal(resultadosDe(trafego[2]).at(-1), ref.textos[0]);
  const doisResultados = resultadosDe(trafego[3]).slice(-2);
  assert.match(doisResultados[0], /^Registro 1 aceito\.\n\nRegistro 2 de 8 /);
  assert.match(doisResultados[1], /^O registro aberto é o 2\.\n\nRegistro 2 de 8 /);

  // A parada caiu no marco, e o processo seguinte do Pi continuou a mesma fila pelo arquivo de estado.
  assert.equal(r.paradas.length, 1);
  assert.deepEqual([r.paradas[0].passos, r.paradas[0].detalhe.noMarco, r.paradas[0].detalhe.lotesConcluidos, r.paradas[0].detalhe.aberto], [POR_LOTE, true, 1, null]);
  assert.equal(resultadosDe(trafego[7]).at(-1), 'Registro 4 aceito. Lote 1 de 2 concluído.');
  assert.equal(resultadosDe(trafego[8]).at(-1), ref.textos[POR_LOTE + 1]);
  assert.equal(resultadosDe(trafego[12]).at(-1), ref.textos.at(-1));
  assert.deepEqual(eventosDe(pasta), [
    '1:abriu', '2:aceitou', '3:fora-de-ordem', '4:aceitou', '5:aceitou', '6:aceitou', '6:marco',
    '7:abriu', '8:aceitou', '9:aceitou', '10:aceitou', '11:aceitou', '11:marco', '11:fim',
  ]);

  // Dois envios, dois processos do Pi: uma linha "carregou" de cada um, com as chamadas de cada mensagem.
  const registro = linhasDe(path.join(pasta, 'registro', 'ferramentas-da-tarefa.jsonl'));
  assert.deepEqual(registro.map((l) => l.evento ?? `${l.nome}:${l.erro}`), [
    'carregou', ...Array.from({ length: 6 }, () => 'registro:false'), 'carregou', ...Array.from({ length: 5 }, () => 'registro:false'),
  ]);
  assert.deepEqual(r.ferramentasDaTarefa, { nomes: ['registro'], carregou: true, chamadas: 11, erros: 0 });
  assert.deepEqual(r.verificacao, {
    total: 8, feitos: 8, certos: 8, errados: 0, ausentes: 0, fim: true, fracao: 1,
    detalhe: { ...DETALHE_NO_FIM, chamadas: 11, chamadasSemEfeito: 1 },
  });
  assert.equal(fs.readFileSync(path.join(pasta, 'tarefa', 'saida', 'FIM.txt'), 'utf8').trim(), ref.fim);
  assert.deepEqual(r.foraDaPasta, { total: 0, exemplos: [] });
  assert.deepEqual(lerJSON(pasta, 'resultado.json'), r);
});
