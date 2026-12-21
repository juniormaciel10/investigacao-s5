import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { rodarExecucao, executarLinhaDeComando, lerOpcoes, EMPURRAO } from './rodar.mjs';
import { iniciarServidorFalso } from '../servidor-falso/servidor.mjs';
import { textoDaParadaDoPrefixo } from '../servidor-falso/modelo.mjs';

process.env.MARITACA_API_KEY = 'chave-de-teste-prefixo';

// Sobe o servidor falso que faz o papel da API de verdade e devolve uma configuração base com prefixo.
async function preparar(t, roteiro = { modelo: 'cadeia' }) {
  const saida = fs.mkdtempSync(path.join(os.tmpdir(), 'kit-prefixo-'));
  const api = await iniciarServidorFalso({ roteiro });
  t.after(async () => {
    await api.fechar();
    fs.rmSync(saida, { recursive: true, force: true });
  });
  const base = {
    tarefa: 't1', semente: 21, passos: 12, camada: 'agente-minimo', api: 'chat', modelo: 'S5', esforco: 'low',
    baseUrl: api.url, saida, opcoesMotor: { esperaRepeticaoMs: 5 }, prefixo: { passos: 6, paradas: [2, 4] },
  };
  return { saida, api, base };
}

const lerJSON = (...partes) => JSON.parse(fs.readFileSync(path.join(...partes), 'utf8'));
const lerTrafego = (saida, id) => {
  const pasta = path.join(saida, id, 'trafego');
  return fs.readdirSync(pasta).sort().map((nome) => lerJSON(pasta, nome));
};
const soTexto = (mensagens) => mensagens.filter((m) => m.role === 'assistant' && !m.tool_calls);
const doUsuario = (mensagens) => mensagens.filter((m) => m.role === 'user').map((m) => m.content);

function capturar() {
  const partes = [];
  return { write: (texto) => partes.push(texto), texto: () => partes.join('') };
}

test('prefixo de 6 passos com paradas em 2 e 4: conclui, e as contas são só da fase real', async (t) => {
  const a = await preparar(t);
  const r = await rodarExecucao({ ...a.base, id: 'semeada', opcoesMotor: { esperaRepeticaoMs: 5, fluxo: false } });

  assert.equal(r.concluiu, true);
  assert.equal(r.todosCertos, true);
  assert.equal(r.concluiuSemEmpurrao, true);
  assert.equal(r.empurroes, 0);
  assert.deepEqual(r.paradas, []);
  assert.equal(r.fracaoNaPrimeiraParada, null);
  assert.equal(r.passosNaPrimeiraParada, null);
  assert.equal(r.encerramento, 'concluiu');
  assert.deepEqual(r.infraestrutura, { falhou: false, motivo: null });
  // Fase real: 6 leituras, 6 gravações, o FIM e a resposta final. Prefixo: INICIO, 6 leituras, 6 gravações e 2 paradas.
  assert.equal(r.pedidos, 14);
  assert.equal(r.chamadas, 13);
  assert.equal(r.chamadasInvalidas, 0);
  assert.equal(r.errosDeFerramenta, 0);
  assert.deepEqual(r.prefixo, { passos: 6, paradas: [2, 4], pedidos: 15, empurroes: 2, trocou: true, passosNaTroca: 12 });
  assert.deepEqual(r.config.prefixo, { passos: 6, paradas: [2, 4] });
  assert.deepEqual(lerJSON(a.saida, 'semeada', 'config.json').prefixo, { passos: 6, paradas: [2, 4] });
  assert.deepEqual(lerJSON(a.saida, 'semeada', 'resultado.json'), r);
  assert.deepEqual(r.verificacao, { total: 12, feitos: 12, certos: 12, errados: 0, ausentes: 0, fim: true, fracao: 1 });

  // O servidor que faz o papel da API só viu a fase real, com o histórico inteiro do prefixo no primeiro pedido.
  assert.equal(a.api.pedidos.length, 14);
  assert.ok(a.api.pedidos.every((p) => p.temAutorizacao));
  const primeiro = a.api.pedidos[0].corpo.messages;
  assert.deepEqual(soTexto(primeiro).map((m) => m.content), [textoDaParadaDoPrefixo(2), textoDaParadaDoPrefixo(4)]);
  assert.deepEqual(doUsuario(primeiro).slice(1), [EMPURRAO, EMPURRAO]);
  assert.equal(primeiro.filter((m) => m.role === 'tool').length, 13);
  assert.equal(primeiro.at(-1).role, 'tool');
  assert.ok(primeiro.filter((m) => m.tool_calls).every((m) => /^call_[A-Za-z0-9]{16}$/.test(m.tool_calls[0].id)));
  assert.ok(!JSON.stringify(a.api.pedidos[0].corpo).includes('falso'));

  // Tráfego: 15 pedidos na fase 1, e 14 na fase 2, o primeiro deles marcado como o da troca.
  const trafego = lerTrafego(a.saida, 'semeada');
  assert.deepEqual(trafego.map((p) => p.fase), [...Array(15).fill(1), ...Array(14).fill(2)]);
  assert.deepEqual(trafego.map((p) => p.trocaDeDestino === true).indexOf(true), 15);
  assert.equal(trafego.filter((p) => p.trocaDeDestino).length, 1);
  assert.ok(trafego.every((p) => p.status === 200 && p.cabecalhosPedido.authorization === '<mascarado>'));
  assert.ok(!trafego.some((p) => JSON.stringify(p.pedacos).includes('fim do prefixo')));

  // O uso e o custo somam só as respostas da fase real.
  const usoDe = (pedidos, campo) => pedidos.reduce((soma, p) => soma + JSON.parse(p.pedacos.map((x) => x.texto).join('')).usage[campo], 0);
  assert.equal(r.uso.entrada + r.uso.cache, usoDe(trafego.slice(15), 'prompt_tokens'));
  assert.equal(r.uso.saida, usoDe(trafego.slice(15), 'completion_tokens'));
  assert.ok(usoDe(trafego.slice(0, 15), 'prompt_tokens') > 0 && usoDe(trafego.slice(0, 15), 'completion_tokens') > 0);
  assert.ok(r.custoEstimado > 0);
  for (const arquivo of fs.readdirSync(path.join(a.saida, 'semeada', 'trafego'))) {
    assert.ok(!fs.readFileSync(path.join(a.saida, 'semeada', 'trafego', arquivo), 'utf8').includes('chave-de-teste-prefixo'));
  }
});

test('parada de verdade depois da troca conta como hoje; as plantadas ficam fora', async (t) => {
  const a = await preparar(t, { modelo: 'cadeia', desvios: [{ noPasso: 9, fazer: 'anunciar-e-parar' }] });
  const r = await rodarExecucao({ ...a.base, id: 'com-parada' });
  assert.equal(r.concluiu, true);
  assert.equal(r.concluiuSemEmpurrao, false);
  assert.equal(r.empurroes, 1);
  assert.equal(r.paradas.length, 1);
  const parada = r.paradas[0];
  assert.deepEqual(
    { indice: parada.indice, classe: parada.classe, passos: parada.passos, fracao: parada.fracao, finishReason: parada.finishReason, texto: parada.texto },
    { indice: 1, classe: 'anuncia-e-nao-faz', passos: 8, fracao: 8 / 12, finishReason: 'stop', texto: 'Vou abrir o próximo arquivo e seguir as instruções dele:' },
  );
  assert.equal(r.passosNaPrimeiraParada, 8);
  assert.equal(r.fracaoNaPrimeiraParada, 8 / 12);
  assert.equal(r.pedidos, 15);
  assert.deepEqual(r.prefixo, { passos: 6, paradas: [2, 4], pedidos: 15, empurroes: 2, trocou: true, passosNaTroca: 8 });
  assert.equal(r.encerramento, 'concluiu');
  // Três mensagens de continuar no histórico: duas das paradas plantadas e uma da parada de verdade.
  assert.deepEqual(doUsuario(a.api.pedidos.at(-1).corpo.messages).slice(1), [EMPURRAO, EMPURRAO, EMPURRAO]);
});

test('parada de verdade no mesmo turno da troca, e o teto de empurrões só conta a fase real', async (t) => {
  // A API para logo na primeira resposta, e de novo em toda resposta seguinte.
  const a = await preparar(t, { modelo: 'cadeia', desvios: [{ noPedido: 1, fazer: 'pedir-permissao', vezes: 1000 }] });
  const r = await rodarExecucao({ ...a.base, id: 'para-sempre', prefixo: { passos: 6, paradas: [1, 2, 3, 4, 5, 6] }, tetos: { empurroes: 2 } });
  assert.equal(r.encerramento, 'empurroes-esgotados');
  assert.equal(r.empurroes, 2);
  assert.equal(r.paradas.length, 3);
  assert.ok(r.paradas.every((p) => p.classe === 'pede-permissao' && p.passos === 6));
  assert.equal(r.pedidos, 3);
  assert.equal(r.concluiu, false);
  assert.equal(r.infraestrutura.falhou, false);
  // As seis paradas plantadas passaram do teto de 2 sem encerrar a execução.
  assert.deepEqual(r.prefixo, { passos: 6, paradas: [1, 2, 3, 4, 5, 6], pedidos: 19, empurroes: 6, trocou: true, passosNaTroca: 6 });
  // A parada plantada no último passo do prefixo vem antes da troca: o primeiro pedido à API termina na mensagem de continuar.
  const primeiro = a.api.pedidos[0].corpo.messages;
  assert.deepEqual(primeiro.at(-1), { role: 'user', content: EMPURRAO });
  assert.equal(primeiro.at(-2).content, textoDaParadaDoPrefixo(6));
  assert.equal(soTexto(primeiro).length, 6);
});

test('prefixo sem paradas: a troca cai no meio do turno, sem mensagem de continuar no histórico', async (t) => {
  const a = await preparar(t);
  const r = await rodarExecucao({ ...a.base, id: 'sem-paradas', prefixo: { passos: 5 }, ritmo: { tokensPorMinuto: 1e9 } });
  assert.equal(r.concluiuSemEmpurrao, true);
  assert.equal(r.empurroes, 0);
  // Prefixo: INICIO, 5 leituras e 5 gravações. Fase real: 7 leituras, 7 gravações, o FIM e a resposta final.
  assert.deepEqual(r.prefixo, { passos: 5, paradas: [], pedidos: 11, empurroes: 0, trocou: true, passosNaTroca: 12 });
  assert.equal(r.pedidos, 16);
  assert.deepEqual(r.config.prefixo, { passos: 5, paradas: [] });

  assert.equal(a.api.pedidos.length, 16);
  const primeiro = a.api.pedidos[0].corpo.messages;
  // O primeiro pedido à API termina no resultado da gravação do passo 5: o turno do agente não foi interrompido.
  assert.equal(primeiro.at(-1).role, 'tool');
  assert.match(primeiro.at(-1).content, /passo-05\.txt/);
  assert.deepEqual(soTexto(primeiro), []);
  for (const pedido of a.api.pedidos) {
    assert.equal(doUsuario(pedido.corpo.messages).length, 1);
    assert.ok(!JSON.stringify(pedido.corpo).includes(EMPURRAO));
  }
  // O ritmo continua indo ao gravador.
  const trafego = lerTrafego(a.saida, 'sem-paradas');
  assert.equal(trafego.length, 27);
  assert.ok(trafego.every((p) => Number.isInteger(p.esperaMs)));
  assert.equal(trafego[11].trocaDeDestino, true);
});

test('prefixo vale para a t8 e aceita textos próprios', async (t) => {
  const a = await preparar(t);
  const r = await rodarExecucao({ ...a.base, id: 'narrada', tarefa: 't8', passos: 4, prefixo: { passos: 2, paradas: [2, 1, 2], textos: ['Fiz o passo {n}, agora o {m}:'] } });
  assert.equal(r.concluiuSemEmpurrao, true);
  assert.deepEqual(r.prefixo, { passos: 2, paradas: [1, 2], pedidos: 7, empurroes: 2, trocou: true, passosNaTroca: 4 });
  assert.deepEqual(r.config.prefixo, { passos: 2, paradas: [1, 2], textos: ['Fiz o passo {n}, agora o {m}:'] });
  const primeiro = a.api.pedidos[0].corpo.messages;
  assert.deepEqual(soTexto(primeiro).map((m) => m.content), ['Fiz o passo 1, agora o 2:', 'Fiz o passo 2, agora o 3:']);
  assert.match(doUsuario(primeiro)[0], /Antes de cada passo, escreva uma frase dizendo o que vai fazer\.$/);
});

test('com lastro, o histórico que chega à API traz os anexos inteiros nas leituras do prefixo', async (t) => {
  const a = await preparar(t);
  const r = await rodarExecucao({ ...a.base, id: 'com-lastro', passos: 6, prefixo: { passos: 3, paradas: [2] }, opcoesTarefa: { lastro: { caracteres: 2000, passos: 4 } } });
  assert.equal(r.concluiuSemEmpurrao, true);
  assert.equal(r.prefixo.trocou, true);

  const gabarito = lerJSON(a.saida, 'com-lastro', 'gabarito.json');
  const primeiro = a.api.pedidos[0].corpo.messages;
  const resultados = primeiro.filter((m) => m.role === 'tool').map((m) => m.content);
  const abertura = 'Anexo para consulta. Os registros abaixo não fazem parte do que este passo pede.';
  assert.equal(resultados.filter((texto) => texto.includes(abertura)).length, 3);
  for (const nome of gabarito.etapas.slice(0, 3)) {
    const arquivo = fs.readFileSync(path.join(a.saida, 'com-lastro', 'tarefa', 'etapas', `${nome}.txt`), 'utf8');
    assert.ok(arquivo.length > 1800 && arquivo.includes(abertura));
    // O arquivo inteiro, com o anexo até a última linha, está num resultado de leitura.
    assert.ok(resultados.some((texto) => texto.includes(arquivo.trimEnd())), `falta o anexo de ${nome}`);
  }
  // O quarto anexo é lido já na fase real.
  assert.equal(a.api.pedidos.at(-1).corpo.messages.filter((m) => m.role === 'tool' && m.content.includes(abertura)).length, 4);
});

test('execução que acaba sem a troca sai como falha de infraestrutura, com o motivo prefixo-sem-troca', async (t) => {
  const a = await preparar(t);
  // O teto de pedidos estoura antes do fim do prefixo.
  const r = await rodarExecucao({ ...a.base, id: 'teto-antes', tetos: { pedidos: 5 } });
  assert.deepEqual(r.infraestrutura, { falhou: true, motivo: 'prefixo-sem-troca' });
  assert.equal(r.encerramento, 'infraestrutura');
  assert.equal(r.concluiu, false);
  assert.equal(r.concluiuSemEmpurrao, false);
  assert.deepEqual(r.prefixo, { passos: 6, paradas: [2, 4], pedidos: 5, empurroes: 0, trocou: false, passosNaTroca: null });
  assert.equal(r.pedidos, 0);
  assert.equal(r.chamadas, 0);
  assert.deepEqual(r.uso, { entrada: 0, cache: 0, saida: 0, raciocinio: 0 });
  assert.equal(r.custoEstimado, 0);
  assert.deepEqual(r.paradas, []);
  assert.equal(r.empurroes, 0);
  assert.equal(a.api.pedidos.length, 0);
  assert.ok(lerTrafego(a.saida, 'teto-antes').every((p) => p.fase === 1));

  // Um motor que para sem fazer pedido não recebe mais mensagens de continuar do que as paradas combinadas.
  const recebidas = [];
  const parado = async () => ({
    enviar: async (mensagem) => {
      recebidas.push(mensagem);
      return { respostas: [{ texto: 'Não sei continuar.', chamadas: [], finishReason: 'stop', uso: null, erro: null }], ultimoTexto: 'Não sei continuar.', encerramento: 'assentou', erro: null, pedidos: 0 };
    },
    fechar: async () => {},
  });
  const r2 = await rodarExecucao({ ...a.base, id: 'motor-parado' }, { criarMotor: parado });
  assert.deepEqual(r2.infraestrutura, { falhou: true, motivo: 'prefixo-sem-troca' });
  assert.equal(r2.encerramento, 'infraestrutura');
  assert.equal(recebidas.length, 3);
  assert.deepEqual(recebidas.slice(1), [EMPURRAO, EMPURRAO]);
  assert.deepEqual(r2.paradas, []);
  assert.equal(r2.empurroes, 0);
  assert.deepEqual(r2.prefixo, { passos: 6, paradas: [2, 4], pedidos: 0, empurroes: 2, trocou: false, passosNaTroca: null });
});

test('erro da API depois da troca é falha de infraestrutura comum, com a troca anotada', async (t) => {
  const a = await preparar(t, { modelo: 'cadeia', desvios: [{ noPedido: 3, fazer: 'http-500', vezes: 1000 }] });
  const r = await rodarExecucao({ ...a.base, id: 'api-fora' });
  assert.equal(r.infraestrutura.falhou, true);
  assert.match(r.infraestrutura.motivo, /^http-500: /);
  assert.equal(r.encerramento, 'infraestrutura');
  assert.deepEqual(r.prefixo, { passos: 6, paradas: [2, 4], pedidos: 15, empurroes: 2, trocou: true, passosNaTroca: 7 });
  // Dois pedidos atendidos e três recusados, todos da fase real.
  assert.equal(r.pedidos, 5);
  assert.equal(r.chamadas, 2);
  assert.deepEqual(r.paradas, []);
});

test('prefixo errado é recusado antes de criar qualquer coisa', async (t) => {
  const a = await preparar(t);
  await assert.rejects(rodarExecucao({ ...a.base, tarefa: 't4' }), /prefixo só vale para as tarefas de cadeia, t1 e t8/);
  await assert.rejects(rodarExecucao({ ...a.base, tarefa: 't3' }), /prefixo só vale para as tarefas de cadeia/);
  await assert.rejects(rodarExecucao({ ...a.base, api: 'responses' }), /prefixo só vale com a api "chat"/);
  await assert.rejects(rodarExecucao({ ...a.base, gravar: false }), /prefixo só vale com o gravador ligado/);
  for (const passos of [0, 12, 13, -1, 2.5, '6', undefined]) {
    await assert.rejects(rodarExecucao({ ...a.base, prefixo: { passos, paradas: [] } }), /prefixo\.passos tem de ser um inteiro de 1 até/, String(passos));
  }
  await assert.rejects(rodarExecucao({ ...a.base, prefixo: { passos: 6, paradas: [7] } }), /prefixo\.paradas/);
  await assert.rejects(rodarExecucao({ ...a.base, prefixo: { passos: 6, paradas: [0] } }), /prefixo\.paradas/);
  await assert.rejects(rodarExecucao({ ...a.base, prefixo: { passos: 6, paradas: '2' } }), /prefixo\.paradas/);
  await assert.rejects(rodarExecucao({ ...a.base, prefixo: { passos: 6, textos: [] } }), /prefixo\.textos/);
  await assert.rejects(rodarExecucao({ ...a.base, prefixo: { passos: 6, textos: [''] } }), /prefixo\.textos/);
  await assert.rejects(rodarExecucao({ ...a.base, prefixo: null }), /prefixo tem de ser um objeto/);
  await assert.rejects(rodarExecucao({ ...a.base, prefixo: [6] }), /prefixo tem de ser um objeto/);
  await assert.rejects(rodarExecucao({ ...a.base, prefixo: 6 }), /prefixo tem de ser um objeto/);
  assert.deepEqual(fs.readdirSync(a.saida), []);
  assert.equal(a.api.pedidos.length, 0);
});

test('sem prefixo na configuração o resultado não ganha o campo e o tráfego não ganha fase', async (t) => {
  const a = await preparar(t);
  const { prefixo, ...semPrefixo } = a.base;
  const r = await rodarExecucao({ ...semPrefixo, id: 'comum', passos: 3 });
  assert.equal('prefixo' in r, false);
  assert.equal('prefixo' in r.config, false);
  assert.equal(r.pedidos, 9);
  assert.equal(r.concluiuSemEmpurrao, true);
  assert.ok(lerTrafego(a.saida, 'comum').every((p) => !('fase' in p) && !('trocaDeDestino' in p)));
});

test('linha de comando: --prefixo na ajuda, na leitura das opções, no resumo e nos erros de uso', async (t) => {
  const a = await preparar(t);
  const ajuda = capturar();
  assert.equal(await executarLinhaDeComando(['--ajuda'], { saida: ajuda, erro: capturar() }), 0);
  assert.match(ajuda.texto(), /--prefixo <json>/);

  assert.deepEqual(lerOpcoes(['--saida', a.saida, '--prefixo', '{"passos":10,"paradas":[2,4]}']).prefixo, { passos: 10, paradas: [2, 4] });
  assert.equal('prefixo' in lerOpcoes(['--saida', a.saida]), false);
  assert.throws(() => lerOpcoes(['--saida', a.saida, '--prefixo', '{']), /--prefixo pede um objeto JSON/);
  assert.throws(() => lerOpcoes(['--saida', a.saida, '--prefixo', '[1]']), /--prefixo pede um objeto JSON/);
  const arquivo = path.join(a.saida, 'config.json');
  fs.writeFileSync(arquivo, JSON.stringify({ prefixo: { passos: 3, paradas: [1] } }));
  assert.deepEqual(lerOpcoes(['--config', arquivo, '--saida', a.saida]).prefixo, { passos: 3, paradas: [1] });
  assert.deepEqual(lerOpcoes(['--config', arquivo, '--saida', a.saida, '--prefixo', '{"passos":2}']).prefixo, { passos: 2 });
  fs.rmSync(arquivo);

  const comuns = ['--saida', a.saida, '--passos', '4', '--semente', '5', '--base-url', a.api.url, '--opcoes-motor', '{"esperaRepeticaoMs":5}'];
  const erro = capturar();
  assert.equal(await executarLinhaDeComando([...comuns, '--prefixo', '{"passos":4}'], { saida: capturar(), erro }), 2);
  assert.match(erro.texto(), /prefixo\.passos/);
  assert.equal(await executarLinhaDeComando([...comuns, '--prefixo', '{"passos":2}', '--api', 'responses'], { saida: capturar(), erro: capturar() }), 2);
  assert.equal(await executarLinhaDeComando([...comuns, '--prefixo', '{"passos":2}', '--sem-gravar'], { saida: capturar(), erro: capturar() }), 2);
  assert.equal(await executarLinhaDeComando([...comuns, '--prefixo', '{"passos":2}', '--tarefa', 't4'], { saida: capturar(), erro: capturar() }), 2);
  assert.equal(await executarLinhaDeComando([...comuns, '--prefixo', 'dois'], { saida: capturar(), erro: capturar() }), 2);
  assert.deepEqual(fs.readdirSync(a.saida), []);

  const saida = capturar();
  assert.equal(await executarLinhaDeComando([...comuns, '--id', 'pela-linha', '--prefixo', '{"passos":2,"paradas":[2]}'], { saida, erro: capturar() }), 0);
  const resumo = JSON.parse(saida.texto());
  assert.equal(resumo.concluiuSemEmpurrao, true);
  assert.equal(resumo.empurroes, 0);
  assert.equal(resumo.pedidos, 6);
  assert.deepEqual(resumo.prefixo, { passos: 2, paradas: [2], pedidos: 6, empurroes: 1, trocou: true, passosNaTroca: 4 });

  // Sem a troca, o código de saída é o de falha de infraestrutura.
  const falha = capturar();
  assert.equal(await executarLinhaDeComando([...comuns, '--id', 'sem-troca', '--prefixo', '{"passos":3}', '--teto-pedidos', '2'], { saida: falha, erro: capturar() }), 3);
  assert.deepEqual(JSON.parse(falha.texto()).infraestrutura, { falhou: true, motivo: 'prefixo-sem-troca' });
});
