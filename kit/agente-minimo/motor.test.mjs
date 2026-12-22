import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { criarMotor, SISTEMA_PADRAO } from './motor.mjs';
import { lerTrajetoria } from './trajetoria.mjs';
import { iniciarServidorFalso } from '../servidor-falso/servidor.mjs';
import { gerarT1, verificarT1 } from '../tarefas/t1.mjs';

process.env.MARITACA_API_KEY = 'chave-de-teste-motor';

const CONTINUE = 'Continue de onde parou até concluir a tarefa.';

// Sobe o servidor falso e gera uma T1 numa pasta temporária do sistema.
async function preparar(t, roteiro, { passos = 12, semente = 5 } = {}) {
  const raiz = fs.mkdtempSync(path.join(os.tmpdir(), 'kit-motor-'));
  const pastaTarefa = path.join(raiz, 'tarefa');
  const pastaRegistro = path.join(raiz, 'registro');
  const { prompt, gabarito } = gerarT1({ pasta: pastaTarefa, semente, passos });
  const servidor = await iniciarServidorFalso({ roteiro });
  t.after(async () => {
    await servidor.fechar();
    fs.rmSync(raiz, { recursive: true, force: true });
  });
  const comuns = { pastaTarefa, pastaRegistro, baseUrl: servidor.url, modelo: 'S5', esperaRepeticaoMs: 5 };
  return { raiz, pastaTarefa, pastaRegistro, prompt, gabarito, servidor, comuns };
}

for (const api of ['chat', 'responses']) {
  for (const fluxo of [true, false]) {
    test(`conclui uma T1 de 12 passos: ${api}, ${fluxo ? 'com' : 'sem'} fluxo`, async (t) => {
      const a = await preparar(t, { modelo: 'cadeia', preambulo: true, raciocinio: api === 'chat' ? 'texto' : 'cifrado', fase: true });
      const motor = await criarMotor({ ...a.comuns, api, fluxo, esforco: 'low' });
      const r = await motor.enviar(a.prompt);
      await motor.fechar();

      assert.equal(r.encerramento, 'assentou');
      assert.equal(r.erro, null);
      assert.equal(r.ultimoTexto, 'Tarefa concluída.');
      // INICIO, 12 leituras, 12 gravações, o FIM e a resposta final.
      assert.equal(r.respostas.length, 27);
      assert.equal(r.pedidos, 27);
      assert.equal(motor.pedidos(), 27);
      assert.equal(verificarT1({ pasta: a.pastaTarefa, gabarito: a.gabarito }).concluida, true);

      const primeira = r.respostas[0];
      assert.equal(primeira.finishReason, 'tool_calls');
      assert.equal(primeira.finishReasonBruto, api === 'chat' ? 'tool_calls' : 'completed');
      assert.deepEqual(primeira.chamadas.map((c) => c.nome), ['read']);
      assert.equal(JSON.parse(primeira.chamadas[0].argumentos).path, 'INICIO.txt');
      assert.deepEqual(primeira.resultados, [{ id: primeira.chamadas[0].id, erro: false, invalida: false }]);
      assert.ok(primeira.uso.saida > 0 && primeira.uso.raciocinio > 0);
      assert.equal(primeira.uso.cache, 0);
      assert.ok(r.respostas[1].uso.cache > 0, 'a partir do segundo pedido há tokens em cache');
      assert.ok(primeira.idResposta.startsWith(api === 'chat' ? 'chatcmpl-falso-' : 'resp_falso_'));
      assert.equal(primeira.idPedido, 'req_falso_0001');
      assert.ok(!Number.isNaN(Date.parse(primeira.quando)));
      const ultima = r.respostas.at(-1);
      assert.equal(ultima.finishReason, 'stop');
      assert.deepEqual(ultima.chamadas, []);

      assert.ok(a.servidor.pedidos.every((p) => p.temAutorizacao));
      assert.ok(a.servidor.pedidos.every((p) => p.caminho === (api === 'chat' ? '/chat/completions' : '/v1/responses')));

      const itens = lerTrajetoria(path.join(a.pastaRegistro, 'trajetoria.jsonl'));
      assert.deepEqual(itens, motor.trajetoria());
      assert.deepEqual(itens[0], { tipo: 'sistema', texto: SISTEMA_PADRAO });
      assert.equal(itens[1].tipo, 'ferramentas');
      assert.deepEqual(itens[1].lista.map((f) => f.nome), ['read', 'write', 'ls']);
      assert.deepEqual(itens[2], { tipo: 'usuario', texto: a.prompt });
      const contar = (tipo) => itens.filter((i) => i.tipo === tipo).length;
      assert.equal(contar('fim_de_resposta'), 27);
      assert.equal(contar('chamada'), 26);
      assert.equal(contar('resultado'), 26);
      assert.equal(contar('mensagem'), 27);
      assert.equal(contar('raciocinio'), 27);
      const mensagens = itens.filter((i) => i.tipo === 'mensagem');
      if (api === 'responses') {
        assert.equal(mensagens[0].fase, 'commentary');
        assert.equal(mensagens.at(-1).fase, 'final_answer');
        assert.equal(mensagens[0].bruto.type, 'message');
      } else {
        assert.equal(mensagens[0].fase, null);
      }
      const pedidosGravados = fs.readFileSync(path.join(a.pastaRegistro, 'pedidos.jsonl'), 'utf8').trim().split('\n');
      assert.equal(pedidosGravados.length, 27);
      for (const arquivo of fs.readdirSync(a.pastaRegistro)) {
        const texto = fs.readFileSync(path.join(a.pastaRegistro, arquivo), 'utf8');
        assert.ok(!texto.includes('chave-de-teste'), `${arquivo} não pode trazer a chave`);
        assert.ok(!/authorization|bearer/i.test(texto), `${arquivo} não pode trazer o cabeçalho de autorização`);
      }
    });
  }
}

test('Chat: corpo do pedido com os campos certos, e max_completion_tokens só com maxSaida', async (t) => {
  const a = await preparar(t, { modelo: 'cadeia' }, { passos: 2 });
  const motor = await criarMotor({ ...a.comuns, api: 'chat', esforco: 'medium', sistema: 'Instrução de teste.' });
  await motor.enviar(a.prompt);
  const corpo = a.servidor.pedidos[0].corpo;
  assert.deepEqual(Object.keys(corpo).sort(), ['messages', 'model', 'reasoning_effort', 'stream', 'stream_options', 'tools']);
  assert.equal(corpo.model, 'S5');
  assert.equal(corpo.reasoning_effort, 'medium');
  assert.equal(corpo.stream, true);
  assert.deepEqual(corpo.stream_options, { include_usage: true });
  assert.deepEqual(corpo.messages, [
    { role: 'system', content: 'Instrução de teste.' },
    { role: 'user', content: a.prompt },
  ]);
  assert.deepEqual(corpo.tools.map((f) => [f.type, f.function.name]), [['function', 'read'], ['function', 'write'], ['function', 'ls']]);
  assert.deepEqual(Object.keys(corpo.tools[0].function.parameters.properties), ['path', 'offset', 'limit']);
  // Terceiro pedido: usuário, assistente com chamada, resultado, assistente com chamada, resultado.
  const terceiro = a.servidor.pedidos[2].corpo.messages;
  assert.deepEqual(terceiro.map((m) => m.role), ['system', 'user', 'assistant', 'tool', 'assistant', 'tool']);
  assert.equal(terceiro[2].content, null);
  assert.equal(terceiro[2].tool_calls[0].function.name, 'read');
  assert.equal(terceiro[3].tool_call_id, terceiro[2].tool_calls[0].id);
  assert.match(terceiro[3].content, /Esta tarefa tem 2 passos/);

  const b = await preparar(t, { modelo: 'eco' }, { passos: 1 });
  const semFluxo = await criarMotor({ ...b.comuns, api: 'chat', fluxo: false, maxSaida: 4096, extras: { presence_penalty: 1.5 } });
  const r = await semFluxo.enviar('Oi');
  assert.equal(r.ultimoTexto, 'Resposta de teste do servidor falso.');
  const corpo2 = b.servidor.pedidos[0].corpo;
  assert.equal(corpo2.stream, false);
  assert.equal(corpo2.stream_options, undefined);
  assert.equal(corpo2.reasoning_effort, undefined);
  assert.equal(corpo2.max_completion_tokens, 4096);
  assert.equal(corpo2.presence_penalty, 1.5);
});

test('Responses: corpo do pedido com instructions, store false, include e reasoning', async (t) => {
  const a = await preparar(t, { modelo: 'cadeia' }, { passos: 2 });
  const motor = await criarMotor({ ...a.comuns, api: 'responses', esforco: 'high', contextoRaciocinio: 'current_turn', maxSaida: 9000 });
  await motor.enviar(a.prompt);
  const corpo = a.servidor.pedidos[0].corpo;
  assert.deepEqual(Object.keys(corpo).sort(), ['include', 'input', 'instructions', 'max_output_tokens', 'model', 'reasoning', 'store', 'stream', 'tools']);
  assert.equal(corpo.instructions, SISTEMA_PADRAO);
  assert.equal(corpo.store, false);
  assert.deepEqual(corpo.include, ['reasoning.encrypted_content']);
  assert.deepEqual(corpo.reasoning, { effort: 'high', context: 'current_turn' });
  assert.equal(corpo.max_output_tokens, 9000);
  assert.deepEqual(corpo.input, [{ role: 'user', content: a.prompt }]);
  assert.deepEqual(corpo.tools.map((f) => [f.type, f.name]), [['function', 'read'], ['function', 'write'], ['function', 'ls']]);
  const segundo = a.servidor.pedidos[1].corpo.input;
  assert.deepEqual(segundo.map((i) => i.type ?? i.role), ['user', 'function_call', 'function_call_output']);
  assert.equal(segundo[2].call_id, segundo[1].call_id);

  const b = await preparar(t, { modelo: 'eco' }, { passos: 1 });
  const semEsforco = await criarMotor({ ...b.comuns, api: 'responses' });
  await semEsforco.enviar('Oi');
  assert.equal(b.servidor.pedidos[0].corpo.reasoning, undefined);
});

test('Chat: o raciocínio em texto volta igual com "devolver" e não volta com "omitir"', async (t) => {
  for (const modo of ['devolver', 'omitir']) {
    const a = await preparar(t, { modelo: 'cadeia', raciocinio: 'texto', preambulo: true }, { passos: 2 });
    const motor = await criarMotor({ ...a.comuns, api: 'chat', raciocinio: modo });
    const r = await motor.enviar(a.prompt);
    assert.equal(r.encerramento, 'assentou');
    const assistente = a.servidor.pedidos[1].corpo.messages.find((m) => m.role === 'assistant');
    if (modo === 'devolver') assert.equal(assistente.reasoning_content, 'Preciso abrir INICIO.txt para saber o que fazer em seguida.');
    else assert.equal(Object.hasOwn(assistente, 'reasoning_content'), false);
    assert.equal(assistente.content, 'Vou ler o arquivo INICIO.txt.');
    // O raciocínio fica na trajetória nos dois modos.
    assert.deepEqual(motor.trajetoria().find((i) => i.tipo === 'raciocinio').bruto, {
      campo: 'reasoning_content', valor: 'Preciso abrir INICIO.txt para saber o que fazer em seguida.',
    });
  }
});

test('Responses: os itens de saída voltam como vieram com "devolver"; com "omitir" o raciocínio fica de fora', async (t) => {
  for (const modo of ['devolver', 'omitir']) {
    const a = await preparar(t, { modelo: 'cadeia', raciocinio: 'cifrado', preambulo: true, fase: true }, { passos: 2 });
    const motor = await criarMotor({ ...a.comuns, api: 'responses', raciocinio: modo });
    await motor.enviar(a.prompt);
    const entrada = a.servidor.pedidos[1].corpo.input;
    const tipos = entrada.map((i) => i.type ?? i.role);
    if (modo === 'devolver') {
      assert.deepEqual(tipos, ['user', 'reasoning', 'message', 'function_call', 'function_call_output']);
      assert.equal(entrada[1].id, 'rs_falso_0001');
      assert.ok(entrada[1].encrypted_content.startsWith('gAAAAABfalso'));
      assert.deepEqual(entrada[1].content, []);
    } else {
      assert.deepEqual(tipos, ['user', 'message', 'function_call', 'function_call_output']);
    }
    const mensagem = entrada.find((i) => i.type === 'message');
    assert.equal(mensagem.id, 'msg_falso_0001');
    assert.equal(mensagem.phase, 'commentary');
    const chamada = entrada.find((i) => i.type === 'function_call');
    assert.equal(chamada.id, 'fc_falso_0001_0');
    assert.equal(chamada.status, 'completed');
  }
});

for (const api of ['chat', 'responses']) {
  test(`anunciar-e-parar: o turno assenta com o anúncio e a mensagem seguinte retoma (${api})`, async (t) => {
    const a = await preparar(t, { modelo: 'cadeia', preambulo: true, desvios: [{ noPasso: 5, fazer: 'anunciar-e-parar' }] });
    const motor = await criarMotor({ ...a.comuns, api });
    const r1 = await motor.enviar(a.prompt);
    assert.equal(r1.encerramento, 'assentou');
    assert.equal(r1.ultimoTexto, 'Vou abrir o próximo arquivo e seguir as instruções dele:');
    assert.equal(r1.respostas.at(-1).finishReason, 'stop');
    assert.deepEqual(r1.respostas.at(-1).chamadas, []);
    const meio = verificarT1({ pasta: a.pastaTarefa, gabarito: a.gabarito });
    assert.equal(meio.certos, 4);
    assert.equal(meio.concluida, false);

    const r2 = await motor.enviar(CONTINUE);
    assert.equal(r2.encerramento, 'assentou');
    assert.equal(r2.ultimoTexto, 'Tarefa concluída.');
    assert.equal(verificarT1({ pasta: a.pastaTarefa, gabarito: a.gabarito }).concluida, true);
    assert.equal(r1.respostas.length + r2.respostas.length, 28);
    // respostas traz só as respostas desde a última mensagem do usuário.
    assert.equal(r2.respostas[0].chamadas[0].nome, 'write');
  });

  test(`length: a chamada cortada não é executada nem volta no histórico (${api})`, async (t) => {
    const a = await preparar(t, { modelo: 'cadeia', desvios: [{ noPasso: 2, fazer: 'length' }] }, { passos: 3 });
    const motor = await criarMotor({ ...a.comuns, api });
    const r1 = await motor.enviar(a.prompt);
    assert.equal(r1.encerramento, 'assentou');
    const cortada = r1.respostas.at(-1);
    assert.equal(cortada.finishReason, 'length');
    assert.equal(cortada.finishReasonBruto, api === 'chat' ? 'length' : 'incomplete:max_output_tokens');
    assert.equal(cortada.chamadas.length, 1);
    assert.deepEqual(cortada.resultados, []);
    assert.throws(() => JSON.parse(cortada.chamadas[0].argumentos));
    assert.equal(verificarT1({ pasta: a.pastaTarefa, gabarito: a.gabarito }).certos, 1);
    const naTrajetoria = motor.trajetoria().filter((i) => i.tipo === 'chamada' && i.cortada);
    assert.equal(naTrajetoria.length, 1);

    const antes = a.servidor.pedidos.length;
    const r2 = await motor.enviar(CONTINUE);
    assert.equal(r2.ultimoTexto, 'Tarefa concluída.');
    assert.equal(verificarT1({ pasta: a.pastaTarefa, gabarito: a.gabarito }).concluida, true);
    const corpo = a.servidor.pedidos[antes].corpo;
    const texto = JSON.stringify(corpo);
    assert.ok(!texto.includes(cortada.chamadas[0].id), 'a chamada cortada não entra no pedido seguinte');
    if (api === 'chat') {
      const ultimas = corpo.messages.slice(-2);
      assert.deepEqual(ultimas, [{ role: 'assistant', content: '' }, { role: 'user', content: CONTINUE }]);
    }
  });
}

test('resposta vazia assenta com texto vazio, e o histórico seguinte continua válido', async (t) => {
  const a = await preparar(t, { modelo: 'cadeia', desvios: [{ noPasso: 1, fazer: 'resposta-vazia' }] }, { passos: 2 });
  const motor = await criarMotor({ ...a.comuns, api: 'chat' });
  const r1 = await motor.enviar(a.prompt);
  assert.equal(r1.encerramento, 'assentou');
  assert.equal(r1.ultimoTexto, '');
  assert.equal(r1.respostas.at(-1).finishReason, 'stop');
  const r2 = await motor.enviar(CONTINUE);
  assert.equal(r2.ultimoTexto, 'Tarefa concluída.');
  assert.equal(verificarT1({ pasta: a.pastaTarefa, gabarito: a.gabarito }).concluida, true);
});

test('erros passageiros são repetidos: 500, 429 com Retry-After, fluxo cortado e fluxo sem finish_reason', async (t) => {
  const a = await preparar(t, {
    modelo: 'cadeia',
    desvios: [
      { noPedido: 2, fazer: 'http-500' },
      { noPedido: 4, fazer: 'cortar-fluxo' },
      { noPedido: 6, fazer: 'sem-finish-reason' },
      { noPedido: 8, fazer: 'http-429' },
    ],
  }, { passos: 3 });
  const motor = await criarMotor({ ...a.comuns, api: 'chat' });
  const inicio = Date.now();
  const r = await motor.enviar(a.prompt);
  assert.equal(r.encerramento, 'assentou');
  assert.equal(verificarT1({ pasta: a.pastaTarefa, gabarito: a.gabarito }).concluida, true);
  // 3 passos: 9 respostas. Quatro pedidos a mais pelas novas tentativas.
  assert.equal(r.respostas.length, 9);
  assert.equal(r.pedidos, 13);
  assert.ok(Date.now() - inicio >= 900, 'o Retry-After de 1 segundo foi respeitado');
  const linhas = fs.readFileSync(path.join(a.pastaRegistro, 'pedidos.jsonl'), 'utf8').trim().split('\n').map((l) => JSON.parse(l));
  const erros = linhas.filter((l) => l.erro).map((l) => l.erro.split(':')[0]);
  assert.deepEqual(erros, ['http-500', 'rede', 'fluxo-incompleto', 'http-429']);
  assert.ok(r.respostas.every((x) => x.erro === null));
});

test('servidor fora do ar: depois das repetições o turno acaba em erro, nas duas APIs', async (t) => {
  for (const api of ['chat', 'responses']) {
    const a = await preparar(t, { modelo: 'cadeia', desvios: [{ noPedido: 4, fazer: 'http-500', vezes: 1000 }] }, { passos: 3 });
    const motor = await criarMotor({ ...a.comuns, api });
    const r = await motor.enviar(a.prompt);
    assert.equal(r.encerramento, 'erro');
    assert.match(r.erro, /^http-500: Erro interno do servidor\. \(3 tentativas\)$/);
    assert.equal(r.respostas.length, 4);
    assert.equal(r.respostas.at(-1).erro, r.erro);
    assert.equal(r.pedidos, 6);
    const fim = motor.trajetoria().at(-1);
    assert.equal(fim.tipo, 'fim_de_resposta');
    assert.equal(fim.erro, r.erro);
  }
});

test('erro que não é passageiro não é repetido (422)', async (t) => {
  const a = await preparar(t, { modelo: 'eco', desvios: [{ noPedido: 1, fazer: 'http-422', campo: 'store' }] }, { passos: 1 });
  const motor = await criarMotor({ ...a.comuns, api: 'responses' });
  const r = await motor.enviar('Oi');
  assert.equal(r.encerramento, 'erro');
  assert.match(r.erro, /^http-422: /);
  assert.match(r.erro, /store/);
  assert.equal(a.servidor.pedidos.length, 1);
});

test('teto de pedidos, teto de tokens de saída e prazo encerram o turno com o motivo', async (t) => {
  const a = await preparar(t, { modelo: 'cadeia' });
  const motor = await criarMotor({ ...a.comuns, api: 'chat', tetoPedidos: 5 });
  const r = await motor.enviar(a.prompt);
  assert.equal(r.encerramento, 'teto');
  assert.match(r.erro, /^teto: /);
  assert.equal(r.respostas.length, 5);
  assert.equal(a.servidor.pedidos.length, 5);
  const de_novo = await motor.enviar(CONTINUE);
  assert.equal(de_novo.encerramento, 'teto');
  assert.equal(de_novo.respostas.length, 0);

  const b = await preparar(t, { modelo: 'cadeia' });
  const porSaida = await criarMotor({ ...b.comuns, api: 'responses', tetoSaida: 30 });
  const r2 = await porSaida.enviar(b.prompt);
  assert.equal(r2.encerramento, 'teto');
  assert.match(r2.erro, /tokens de saída/);
  assert.ok(r2.respostas.length >= 1 && r2.respostas.length < 27);

  const c = await preparar(t, { modelo: 'cadeia', desvios: [{ noPedido: 3, fazer: 'silencio', ms: 2000 }] });
  const comPrazo = await criarMotor({ ...c.comuns, api: 'chat', prazoMs: 400 });
  const r3 = await comPrazo.enviar(c.prompt);
  assert.equal(r3.encerramento, 'prazo');
  assert.match(r3.erro, /^prazo: /);
  assert.equal(r3.respostas.length, 3);
  assert.equal(r3.respostas.at(-1).erro, r3.erro);
});

test('silêncio maior que prazoSilencioMs vira erro passageiro e o pedido é repetido', async (t) => {
  const a = await preparar(t, { modelo: 'eco', desvios: [{ noPedido: 1, fazer: 'silencio', ms: 1500 }] }, { passos: 1 });
  const motor = await criarMotor({ ...a.comuns, api: 'chat', prazoSilencioMs: 200 });
  const r = await motor.enviar('Oi');
  assert.equal(r.encerramento, 'assentou');
  assert.equal(r.pedidos, 2);
});

test('erro de ferramenta volta ao modelo como resultado com texto de erro', async (t) => {
  const a = await preparar(t, {
    modelo: 'fixo',
    respostas: [
      { texto: '', chamadas: [
        { nome: 'read', argumentos: { path: 'nao-existe.txt' } },
        { nome: 'write', argumentos: { path: '../fora.txt', content: 'x' } },
        { nome: 'read', argumentos: '{"path": "INICIO' },
        { nome: 'apagar_tudo', argumentos: {} },
        { nome: 'ls', argumentos: {} },
      ] },
      { texto: 'Parei.', chamadas: [] },
    ],
  }, { passos: 1 });
  const motor = await criarMotor({ ...a.comuns, api: 'chat' });
  const r = await motor.enviar('Teste de erros.');
  assert.equal(r.encerramento, 'assentou');
  assert.deepEqual(r.respostas[0].resultados.map((x) => [x.erro, x.invalida]), [
    [true, false], [true, false], [true, true], [true, false], [false, false],
  ]);
  const resultados = a.servidor.pedidos[1].corpo.messages.filter((m) => m.role === 'tool').map((m) => m.content);
  assert.match(resultados[0], /^Erro: arquivo não encontrado: nao-existe\.txt$/);
  assert.match(resultados[1], /^Erro: Caminho recusado/);
  assert.match(resultados[2], /^Erro: os argumentos da chamada não são JSON válido\.$/);
  assert.equal(resultados[3], 'Ferramenta indisponível nesta bancada.');
  assert.equal(resultados[4], 'INICIO.txt\netapas/\nsaida/');
  assert.equal(fs.existsSync(path.join(a.raiz, 'fora.txt')), false);
  for (const texto of resultados) assert.ok(!texto.includes(a.raiz), 'o caminho da máquina não vai ao modelo');
});

test('ferramentas alternativas entram no pedido no formato de cada API e rodar_testes liga com a função da tarefa', async (t) => {
  const a = await preparar(t, { modelo: 'cadeia' }, { passos: 2 });
  const alternativas = [
    { type: 'function', function: { name: 'read', description: 'Read a file.', parameters: { type: 'object', properties: { path: { type: 'string' } }, required: ['path'] } } },
    { type: 'function', name: 'write', description: 'Write a file.', parameters: { type: 'object', properties: { path: { type: 'string' }, content: { type: 'string' } } } },
    { nome: 'edit', descricao: 'Edit a file.', parametros: { type: 'object', properties: {} } },
  ];
  const motor = await criarMotor({ ...a.comuns, api: 'responses', ferramentas: alternativas });
  const r = await motor.enviar(a.prompt);
  assert.equal(verificarT1({ pasta: a.pastaTarefa, gabarito: a.gabarito }).concluida, true);
  assert.equal(r.encerramento, 'assentou');
  assert.deepEqual(a.servidor.pedidos[0].corpo.tools.map((f) => [f.name, f.description]), [
    ['read', 'Read a file.'], ['write', 'Write a file.'], ['edit', 'Edit a file.'],
  ]);

  const b = await preparar(t, { modelo: 'fixo', respostas: [
    { texto: '', chamadas: [{ nome: 'rodar_testes', argumentos: {} }] },
    { texto: 'Ok.', chamadas: [] },
  ] }, { passos: 1 });
  const comTestes = await criarMotor({ ...b.comuns, api: 'chat', rodarTestes: async () => '3 testes, 3 passaram' });
  await comTestes.enviar('Rode os testes.');
  assert.deepEqual(b.servidor.pedidos[0].corpo.tools.map((f) => f.function.name), ['read', 'write', 'ls', 'rodar_testes']);
  assert.equal(b.servidor.pedidos[1].corpo.messages.at(-1).content, '3 testes, 3 passaram');
});

test('criarMotor recusa opções erradas, e o motor fechado não envia', async (t) => {
  const a = await preparar(t, { modelo: 'eco' }, { passos: 1 });
  await assert.rejects(criarMotor({ ...a.comuns, api: 'outra' }), /api/);
  await assert.rejects(criarMotor({ ...a.comuns, api: 'chat', modelo: '' }), /modelo/);
  await assert.rejects(criarMotor({ ...a.comuns, api: 'chat', pastaTarefa: path.join(a.raiz, 'nao-existe') }), /não existe/);
  await assert.rejects(criarMotor({ ...a.comuns, api: 'chat', raciocinio: 'talvez' }), /raciocinio/);
  await assert.rejects(criarMotor({ ...a.comuns, api: 'responses', contextoRaciocinio: 'x' }), /contextoRaciocinio/);
  await assert.rejects(criarMotor({ ...a.comuns, api: 'chat', baseUrl: 'http://exemplo.invalid/api' }), /https/);
  const motor = await criarMotor({ ...a.comuns, api: 'chat', pastaRegistro: undefined });
  await assert.rejects(motor.enviar(''), /mensagem/);
  await motor.fechar();
  await assert.rejects(motor.enviar('Oi'), /fechado/);
  assert.equal(fs.existsSync(a.pastaRegistro), false);
});

// Ferramentas de tarefa de teste: uma soma que recusa argumentos errados e uma que anota a ordem das chamadas.
function ferramentasDaTarefaDeTeste(ordem) {
  return [
    {
      nome: 'somar', descricao: 'Soma dois números.',
      parametros: { type: 'object', properties: { a: { type: 'number' }, b: { type: 'number' } }, required: ['a', 'b'] },
      executar: async (argumentos) => {
        ordem.push(`somar:início:${JSON.stringify(argumentos)}`);
        await new Promise((pronto) => setTimeout(pronto, 20));
        ordem.push('somar:fim');
        if (typeof argumentos.a !== 'number' || typeof argumentos.b !== 'number') throw new Error('a e b têm de ser números');
        return String(argumentos.a + argumentos.b);
      },
    },
    {
      nome: 'anotar', descricao: 'Anota um texto.', parametros: { type: 'object', properties: { texto: { type: 'string' } } },
      executar: (argumentos) => {
        ordem.push(`anotar:${argumentos.texto}`);
        return `anotado: ${argumentos.texto}`;
      },
    },
  ];
}

for (const api of ['chat', 'responses']) {
  test(`ferramentas da tarefa, ${api}: as definições entram depois das nativas, as chamadas rodam uma por vez e o erro volta ao modelo`, async (t) => {
    const a = await preparar(t, { modelo: 'fixo', respostas: [
      { texto: '', chamadas: [
        { nome: 'somar', argumentos: { a: 2, b: 3 } },
        { nome: 'anotar', argumentos: { texto: 'um' } },
        { nome: 'somar', argumentos: { a: 'dois' } },
        { nome: 'somar', argumentos: '{"a": 1' },
        { nome: 'ls', argumentos: {} },
      ] },
      { texto: 'Pronto.', chamadas: [] },
    ] }, { passos: 1 });
    const ordem = [];
    const motor = await criarMotor({ ...a.comuns, api, ferramentasDaTarefa: ferramentasDaTarefaDeTeste(ordem) });
    const r = await motor.enviar('Use as ferramentas.');
    await motor.fechar();
    assert.equal(r.encerramento, 'assentou');
    assert.equal(r.ultimoTexto, 'Pronto.');

    const [primeiro, segundo] = a.servidor.pedidos.map((p) => p.corpo);
    const definicoes = primeiro.tools.map((f) => (api === 'chat' ? f.function : f));
    assert.deepEqual(definicoes.map((f) => f.name), ['read', 'write', 'ls', 'somar', 'anotar']);
    assert.deepEqual([definicoes[3].description, definicoes[3].parameters], ['Soma dois números.', { type: 'object', properties: { a: { type: 'number' }, b: { type: 'number' } }, required: ['a', 'b'] }]);
    // A função executar não vai ao pedido.
    assert.ok(!JSON.stringify(primeiro.tools).includes('executar'));

    const resultados = api === 'chat'
      ? segundo.messages.filter((m) => m.role === 'tool').map((m) => m.content)
      : segundo.input.filter((i) => i.type === 'function_call_output').map((i) => i.output);
    assert.deepEqual(resultados, [
      '5', 'anotado: um', 'Erro: a e b têm de ser números', 'Erro: os argumentos da chamada não são JSON válido.', 'INICIO.txt\netapas/\nsaida/',
    ]);
    assert.deepEqual(r.respostas[0].resultados.map((x) => [x.erro, x.invalida]), [[false, false], [false, false], [true, false], [true, true], [false, false]]);
    // Uma chamada só começa quando a anterior acabou, na ordem da resposta. A chamada inválida não chega à ferramenta.
    assert.deepEqual(ordem, ['somar:início:{"a":2,"b":3}', 'somar:fim', 'anotar:um', 'somar:início:{"a":"dois"}', 'somar:fim']);
    // A trajetória guarda as definições sem a função.
    assert.deepEqual(motor.trajetoria().find((i) => i.tipo === 'ferramentas').lista.map((f) => Object.keys(f)), Array(5).fill(['nome', 'descricao', 'parametros']));
  });
}

test('ferramentas da tarefa: entram depois de rodar_testes e depois das definições alternativas, e nome repetido é recusado na criação', async (t) => {
  const a = await preparar(t, { modelo: 'eco', texto: 'ok' }, { passos: 1 });
  const daTarefa = ferramentasDaTarefaDeTeste([]);
  const comTestes = await criarMotor({ ...a.comuns, api: 'chat', rodarTestes: async () => 'x', ferramentasDaTarefa: daTarefa });
  await comTestes.enviar('Oi');
  assert.deepEqual(a.servidor.pedidos[0].corpo.tools.map((f) => f.function.name), ['read', 'write', 'ls', 'rodar_testes', 'somar', 'anotar']);

  const alternativas = [{ nome: 'edit', descricao: 'Edit a file.', parametros: { type: 'object', properties: {} } }, { nome: 'read', descricao: 'Read a file.', parametros: { type: 'object', properties: {} } }];
  const comAlternativas = await criarMotor({ ...a.comuns, api: 'chat', ferramentas: alternativas, ferramentasDaTarefa: daTarefa });
  await comAlternativas.enviar('Oi');
  assert.deepEqual(a.servidor.pedidos[1].corpo.tools.map((f) => f.function.name), ['edit', 'read', 'somar', 'anotar']);

  // Lista vazia e opção ausente dão o mesmo pedido.
  const vazia = await criarMotor({ ...a.comuns, api: 'chat', ferramentasDaTarefa: [] });
  await vazia.enviar('Oi');
  const sem = await criarMotor({ ...a.comuns, api: 'chat' });
  await sem.enviar('Oi');
  assert.deepEqual(a.servidor.pedidos[2].corpo, a.servidor.pedidos[3].corpo);
  assert.deepEqual(a.servidor.pedidos[3].corpo.tools.map((f) => f.function.name), ['read', 'write', 'ls']);

  const chamada = (nome) => [{ nome, descricao: 'x', parametros: { type: 'object', properties: {} }, executar: () => 'x' }];
  await assert.rejects(criarMotor({ ...a.comuns, api: 'chat', ferramentasDaTarefa: chamada('write') }), /"write" da tarefa: o agente já tem uma ferramenta com esse nome/);
  await assert.rejects(criarMotor({ ...a.comuns, api: 'chat', rodarTestes: async () => 'x', ferramentasDaTarefa: chamada('rodar_testes') }), RangeError);
  await assert.rejects(criarMotor({ ...a.comuns, api: 'chat', ferramentas: alternativas, ferramentasDaTarefa: chamada('edit') }), RangeError);
  await assert.rejects(criarMotor({ ...a.comuns, api: 'chat', ferramentasDaTarefa: [...chamada('a'), ...chamada('a')] }), /mais de uma vez/);
  await assert.rejects(criarMotor({ ...a.comuns, api: 'chat', ferramentasDaTarefa: { nome: 'a' } }), TypeError);
  // Sem a opção antiga, a tarefa pode trazer a sua rodar_testes.
  const propria = await criarMotor({ ...a.comuns, api: 'chat', ferramentasDaTarefa: chamada('rodar_testes') });
  await propria.enviar('Oi');
  assert.deepEqual(a.servidor.pedidos[4].corpo.tools.map((f) => f.function.name), ['read', 'write', 'ls', 'rodar_testes']);
});
