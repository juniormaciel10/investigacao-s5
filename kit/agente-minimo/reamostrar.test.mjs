import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { reamostrar, formaDaSaida, listarPontos, executarLinhaDeComando, FORMAS } from './reamostrar.mjs';
import { criarMotor } from './motor.mjs';
import { iniciarServidorFalso } from '../servidor-falso/servidor.mjs';
import { gerarT1 } from '../tarefas/t1.mjs';

process.env.MARITACA_API_KEY = 'chave-de-teste-reamostrar';

const ROTEIRO_DAS_FORMAS = JSON.parse(fs.readFileSync(new URL('../servidor-falso/roteiros/fixo-formas-alternadas.json', import.meta.url), 'utf8'));

// Grava uma trajetória de verdade com o agente mínimo, numa tarefa de 3 passos com uma parada no passo 2.
async function gravarTrajetoria(t, api) {
  const raiz = fs.mkdtempSync(path.join(os.tmpdir(), 'kit-reamostrar-'));
  const pastaTarefa = path.join(raiz, 'tarefa');
  const { prompt } = gerarT1({ pasta: pastaTarefa, semente: 3, passos: 3 });
  const servidor = await iniciarServidorFalso({
    roteiro: { modelo: 'cadeia', preambulo: true, raciocinio: api === 'chat' ? 'texto' : 'cifrado', desvios: [{ noPasso: 2, fazer: 'anunciar-e-parar' }] },
  });
  const motor = await criarMotor({ pastaTarefa, pastaRegistro: path.join(raiz, 'registro'), baseUrl: servidor.url, api, modelo: 'S5' });
  await motor.enviar(prompt);
  await motor.enviar('Continue de onde parou até concluir a tarefa.');
  await motor.fechar();
  await servidor.fechar();
  t.after(() => fs.rmSync(raiz, { recursive: true, force: true }));
  const arquivo = path.join(raiz, 'registro', 'trajetoria.jsonl');
  return { raiz, pastaTarefa, arquivo, itens: motor.trajetoria() };
}

async function servidorDasFormas(t, desvios = []) {
  const servidor = await iniciarServidorFalso({ roteiro: { ...ROTEIRO_DAS_FORMAS, desvios } });
  t.after(() => servidor.fechar());
  return servidor;
}

test('formaDaSaida: as quatro formas de uma resposta', () => {
  assert.equal(formaDaSaida({ texto: '', chamadas: [{ nome: 'read' }] }), 'so-chamada');
  assert.equal(formaDaSaida({ texto: 'Vou ler.', chamadas: [{ nome: 'read' }] }), 'mensagem-e-chamada');
  assert.equal(formaDaSaida({ texto: 'Vou ler:', chamadas: [] }), 'so-mensagem');
  assert.equal(formaDaSaida({ texto: '  \n', chamadas: [] }), 'vazia');
  assert.equal(formaDaSaida({}), 'vazia');
  assert.deepEqual(FORMAS, ['so-chamada', 'mensagem-e-chamada', 'so-mensagem', 'vazia', 'erro']);
});

test('listarPontos: só resultados e mensagens do usuário, com as chamadas do prefixo já respondidas', async (t) => {
  const g = await gravarTrajetoria(t, 'chat');
  const pontos = listarPontos(g.itens);
  assert.ok(pontos.length >= 6);
  assert.deepEqual(pontos[0], { ponto: 2, tipo: 'usuario', resumo: g.itens[2].texto.slice(0, 80) });
  for (const p of pontos) assert.ok(['resultado', 'usuario'].includes(g.itens[p.ponto].tipo));
  assert.equal(pontos.filter((p) => p.tipo === 'usuario').length, 2);
  assert.equal(pontos.filter((p) => p.tipo === 'resultado').length, g.itens.filter((i) => i.tipo === 'resultado').length);
});

test('três braços, quatro reenvios cada, contra o roteiro que alterna as formas', async (t) => {
  const g = await gravarTrajetoria(t, 'chat');
  const servidor = await servidorDasFormas(t);
  // Ponto logo depois do primeiro resultado de ferramenta.
  const ponto = g.itens.findIndex((i) => i.tipo === 'resultado');
  const saida = path.join(g.raiz, 'reenvios', 'saida.jsonl');
  const antes = fs.readdirSync(path.join(g.pastaTarefa, 'saida')).sort();
  const r = await reamostrar({
    trajetoria: g.arquivo, ponto, n: 4, modelo: 'S5', esforco: 'high', baseUrl: servidor.url, saida,
    bracos: [
      { nome: 'chat', api: 'chat', raciocinio: 'devolver' },
      { nome: 'responses-com', api: 'responses', raciocinio: 'devolver', contextoRaciocinio: 'all_turns' },
      { nome: 'responses-sem', api: 'responses', raciocinio: 'omitir' },
    ],
  });

  assert.equal(r.ponto, ponto);
  assert.equal(r.itensNoPrefixo, ponto + 1);
  assert.equal(r.parou, null);
  assert.equal(r.linhas.length, 12);
  assert.equal(servidor.pedidos.length, 12);
  // Os braços vão em rodízio; com quatro formas e três braços, cada braço recebe uma de cada.
  assert.deepEqual(r.linhas.slice(0, 6).map((l) => [l.braco, l.i]), [['chat', 1], ['responses-com', 1], ['responses-sem', 1], ['chat', 2], ['responses-com', 2], ['responses-sem', 2]]);
  assert.deepEqual(r.linhas.slice(0, 4).map((l) => l.forma), ['so-chamada', 'mensagem-e-chamada', 'so-mensagem', 'vazia']);
  for (const resumo of r.resumo) {
    assert.equal(resumo.n, 4);
    assert.deepEqual(resumo.formas, { 'so-chamada': 1, 'mensagem-e-chamada': 1, 'so-mensagem': 1, vazia: 1, erro: 0 });
    assert.equal(resumo.soMensagem.k, 1);
    assert.equal(resumo.soMensagem.n, 4);
    assert.equal(resumo.soMensagem.fracao, 0.25);
    assert.ok(resumo.soMensagem.inferior > 0 && resumo.soMensagem.superior < 1);
    assert.ok(resumo.uso.entrada > 0 && resumo.uso.saida > 0);
    assert.ok(resumo.custoEstimado > 0);
  }
  assert.deepEqual(r.resumo.map((x) => [x.braco, x.api, x.raciocinio, x.contextoRaciocinio]), [
    ['chat', 'chat', 'devolver', null], ['responses-com', 'responses', 'devolver', 'all_turns'], ['responses-sem', 'responses', 'omitir', null],
  ]);

  const anuncio = r.linhas.find((l) => l.forma === 'so-mensagem');
  assert.equal(anuncio.texto, 'Vou abrir o próximo arquivo e seguir as instruções dele:');
  assert.equal(anuncio.finishReason, 'stop');
  assert.deepEqual(anuncio.chamadas, []);
  assert.equal(anuncio.erro, null);
  assert.ok(anuncio.idResposta && anuncio.idPedido);
  const chamada = r.linhas.find((l) => l.forma === 'mensagem-e-chamada');
  assert.deepEqual(chamada.chamadas, ['read']);
  assert.equal(chamada.finishReason, 'tool_calls');

  // Cada braço manda sempre o mesmo corpo, montado do mesmo prefixo.
  const corposPorBraco = [0, 1, 2].map((b) => [0, 1, 2, 3].map((i) => JSON.stringify(servidor.pedidos[i * 3 + b].corpo)));
  for (const corpos of corposPorBraco) assert.equal(new Set(corpos).size, 1);
  assert.deepEqual(servidor.pedidos.slice(0, 3).map((p) => p.caminho), ['/chat/completions', '/v1/responses', '/v1/responses']);
  const [chat, comRaciocinio, semRaciocinio] = servidor.pedidos.slice(0, 3).map((p) => p.corpo);
  assert.deepEqual(chat.messages.map((m) => m.role), ['system', 'user', 'assistant', 'tool']);
  assert.equal(chat.messages[2].reasoning_content, 'Preciso abrir INICIO.txt para saber o que fazer em seguida.');
  assert.equal(chat.reasoning_effort, 'high');
  assert.deepEqual(comRaciocinio.input.map((i) => i.type ?? i.role), ['user', 'reasoning', 'assistant', 'function_call', 'function_call_output']);
  assert.deepEqual(comRaciocinio.reasoning, { effort: 'high', context: 'all_turns' });
  assert.equal(comRaciocinio.store, false);
  assert.deepEqual(semRaciocinio.input.map((i) => i.type ?? i.role), ['user', 'assistant', 'function_call', 'function_call_output']);
  assert.deepEqual(semRaciocinio.reasoning, { effort: 'high' });
  for (const corpo of [chat, comRaciocinio, semRaciocinio]) assert.equal(corpo.tools.length, 3);

  // Nenhuma ferramenta foi executada: a pasta da tarefa ficou como estava.
  assert.deepEqual(fs.readdirSync(path.join(g.pastaTarefa, 'saida')).sort(), antes);

  const gravadas = fs.readFileSync(saida, 'utf8').trim().split('\n').map((l) => JSON.parse(l));
  assert.equal(gravadas.length, 13);
  assert.deepEqual(gravadas.slice(0, 12), r.linhas);
  assert.deepEqual(gravadas[12], { resumo: r.resumo, ponto, itensNoPrefixo: ponto + 1, parou: null });
  assert.ok(!fs.readFileSync(saida, 'utf8').includes('chave-de-teste'));
});

test('trajetória da Responses com raciocínio cifrado: o braço da Responses devolve o item e o da Chat fica sem ele', async (t) => {
  const g = await gravarTrajetoria(t, 'responses');
  const servidor = await servidorDasFormas(t);
  // Ponto logo depois da mensagem do usuário que empurra.
  const ponto = g.itens.map((i) => i.tipo).lastIndexOf('usuario');
  const r = await reamostrar({
    trajetoria: g.itens, ponto, n: 1, modelo: 'S5', baseUrl: servidor.url, fluxo: false,
    bracos: [
      { nome: 'responses', api: 'responses' },
      { nome: 'turno-atual', api: 'responses', contextoRaciocinio: 'current_turn' },
      { nome: 'chat', api: 'chat' },
    ],
  });
  assert.deepEqual(r.linhas.map((l) => l.forma), ['so-chamada', 'mensagem-e-chamada', 'so-mensagem']);
  const [responses, turnoAtual, chat] = servidor.pedidos.map((p) => p.corpo);
  const cifrados = responses.input.filter((i) => i.type === 'reasoning');
  assert.ok(cifrados.length >= 3);
  assert.ok(cifrados.every((i) => typeof i.encrypted_content === 'string' && i.content.length === 0));
  assert.equal(responses.input.at(-1).content, 'Continue de onde parou até concluir a tarefa.');
  assert.equal(responses.stream, false);
  assert.equal(responses.reasoning, undefined);
  assert.deepEqual(turnoAtual.reasoning, { context: 'current_turn' });
  assert.deepEqual(turnoAtual.input, responses.input);
  assert.ok(chat.messages.every((m) => !('reasoning_content' in m) && !('encrypted_content' in m)));
  assert.equal(chat.messages.at(-1).content, 'Continue de onde parou até concluir a tarefa.');
  assert.equal(chat.messages.at(-2).content, 'Vou abrir o próximo arquivo e seguir as instruções dele:');
});

test('erro no reenvio vira a forma "erro" e fica fora da conta de so-mensagem', async (t) => {
  const g = await gravarTrajetoria(t, 'chat');
  const servidor = await servidorDasFormas(t, [{ noPedido: 2, fazer: 'http-500', vezes: 2 }, { noPedido: 5, fazer: 'http-429' }]);
  const ponto = g.itens.findIndex((i) => i.tipo === 'resultado');
  const r = await reamostrar({
    trajetoria: g.itens, ponto, n: 4, modelo: 'modelo-sem-preco', baseUrl: servidor.url, repeticoes: 1, esperaRepeticaoMs: 5,
    bracos: [{ nome: 'chat', api: 'chat', raciocinio: 'omitir' }],
  });
  // Pedido 2 falha duas vezes (uma repetição): erro. Pedido 5 recebe 429 e a repetição passa.
  assert.deepEqual(r.linhas.map((l) => l.forma), ['so-chamada', 'erro', 'mensagem-e-chamada', 'so-mensagem']);
  assert.match(r.linhas[1].erro, /^http-500: Erro interno do servidor\.$/);
  assert.equal(r.linhas[1].uso, null);
  assert.equal(servidor.pedidos.length, 6);
  assert.deepEqual(r.resumo[0].formas, { 'so-chamada': 1, 'mensagem-e-chamada': 1, 'so-mensagem': 1, vazia: 0, erro: 1 });
  assert.equal(r.resumo[0].soMensagem.n, 3);
  assert.equal(r.resumo[0].custoEstimado, null);
});

test('orçamento: para antes do reenvio que passaria do teto', async (t) => {
  const g = await gravarTrajetoria(t, 'chat');
  const servidor = await servidorDasFormas(t);
  const ponto = g.itens.findIndex((i) => i.tipo === 'resultado');
  const umReenvio = await reamostrar({ trajetoria: g.itens, ponto, n: 1, modelo: 'S5', baseUrl: servidor.url, bracos: [{ nome: 'a', api: 'chat' }] });
  const custoDeUm = umReenvio.resumo[0].custoEstimado;
  const r = await reamostrar({ trajetoria: g.itens, ponto, n: 50, modelo: 'S5', baseUrl: servidor.url, orcamento: custoDeUm * 3.5, bracos: [{ nome: 'a', api: 'chat' }] });
  assert.match(r.parou, /^orçamento: /);
  assert.ok(r.linhas.length >= 2 && r.linhas.length <= 4);
  assert.ok(r.resumo[0].custoEstimado <= custoDeUm * 3.5);
});

test('entrada errada é recusada antes de qualquer pedido', async (t) => {
  const g = await gravarTrajetoria(t, 'chat');
  const servidor = await servidorDasFormas(t);
  const ponto = g.itens.findIndex((i) => i.tipo === 'resultado');
  const base = { trajetoria: g.itens, ponto, n: 1, modelo: 'S5', baseUrl: servidor.url, bracos: [{ nome: 'a', api: 'chat' }] };
  const fim = g.itens.findIndex((i) => i.tipo === 'fim_de_resposta');
  await assert.rejects(reamostrar({ ...base, ponto: fim }), /ponto inválido: o último item do prefixo é "fim_de_resposta"/);
  await assert.rejects(reamostrar({ ...base, ponto: 999 }), /fora da trajetória/);
  await assert.rejects(reamostrar({ ...base, n: 0 }), /n tem de ser/);
  await assert.rejects(reamostrar({ ...base, modelo: undefined }), /modelo/);
  await assert.rejects(reamostrar({ ...base, trajetoria: 5 }), /trajetória/);
  await assert.rejects(reamostrar({ ...base, bracos: [] }), /pelo menos um braço/);
  await assert.rejects(reamostrar({ ...base, bracos: [{ api: 'chat' }] }), /não tem nome/);
  await assert.rejects(reamostrar({ ...base, bracos: [{ nome: 'a', api: 'chat' }, { nome: 'a', api: 'responses' }] }), /repetido/);
  await assert.rejects(reamostrar({ ...base, bracos: [{ nome: 'a', api: 'outra' }] }), /api/);
  await assert.rejects(reamostrar({ ...base, bracos: [{ nome: 'a', api: 'chat', raciocinio: 'x' }] }), /raciocinio/);
  await assert.rejects(reamostrar({ ...base, bracos: [{ nome: 'a', api: 'chat', contextoRaciocinio: 'current_turn' }] }), /só vale na Responses/);
  await assert.rejects(reamostrar({ ...base, baseUrl: 'http://exemplo.invalid' }), /https/);
  assert.equal(servidor.pedidos.length, 0);
});

test('linha de comando: ajuda, lista de pontos, erros de uso e reenvio por arquivo de configuração', async (t) => {
  const g = await gravarTrajetoria(t, 'chat');
  const servidor = await servidorDasFormas(t);
  const capturar = () => {
    const partes = [];
    return { write: (x) => partes.push(x), texto: () => partes.join('') };
  };
  const ajuda = capturar();
  assert.equal(await executarLinhaDeComando(['--ajuda'], { saida: ajuda, erro: capturar() }), 0);
  assert.match(ajuda.texto(), /--config <arquivo>/);

  const pontos = capturar();
  assert.equal(await executarLinhaDeComando(['--pontos', g.arquivo], { saida: pontos, erro: capturar() }), 0);
  const listados = pontos.texto().trim().split('\n').map((l) => JSON.parse(l));
  assert.deepEqual(listados, listarPontos(g.itens));

  assert.equal(await executarLinhaDeComando([], { saida: capturar(), erro: capturar() }), 2);
  assert.equal(await executarLinhaDeComando(['--nada'], { saida: capturar(), erro: capturar() }), 2);
  assert.equal(await executarLinhaDeComando(['--config'], { saida: capturar(), erro: capturar() }), 2);

  const config = path.join(g.raiz, 'registro', 'reamostrar.json');
  fs.writeFileSync(config, JSON.stringify({ trajetoria: 'trajetoria.jsonl', ponto: listados[1].ponto, n: 2, modelo: 'S5', bracos: [{ nome: 'chat', api: 'chat' }] }));
  const saida = capturar();
  const arquivo = path.join(g.raiz, 'saida.jsonl');
  assert.equal(await executarLinhaDeComando(['--config', config, '--base-url', servidor.url, '--saida', arquivo], { saida, erro: capturar() }), 0);
  const linhas = saida.texto().trim().split('\n').map((l) => JSON.parse(l));
  assert.equal(linhas.length, 3);
  assert.deepEqual(linhas.slice(0, 2).map((l) => l.forma), ['so-chamada', 'mensagem-e-chamada']);
  assert.equal(linhas[2].resumo[0].n, 2);
  assert.equal(fs.readFileSync(arquivo, 'utf8').trim().split('\n').length, 3);

  fs.writeFileSync(config, JSON.stringify({ trajetoria: 'trajetoria.jsonl', ponto: 0, n: 2, modelo: 'S5', bracos: [{ nome: 'chat', api: 'chat' }] }));
  assert.equal(await executarLinhaDeComando(['--config', config, '--base-url', servidor.url], { saida: capturar(), erro: capturar() }), 2);

  const programa = spawnSync(process.execPath, [fileURLToPath(new URL('./reamostrar.mjs', import.meta.url)), '--ajuda'], { encoding: 'utf8' });
  assert.equal(programa.status, 0);
  assert.match(programa.stdout, /Uso:/);
});
