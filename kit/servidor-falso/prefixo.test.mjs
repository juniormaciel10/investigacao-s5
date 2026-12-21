import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { gerarT1, verificarT1 } from '../tarefas/t1.mjs';
import { pedirJSON, pedirFluxo } from '../comum/http.mjs';
import { iniciarServidorFalso, prepararRoteiro } from './servidor.mjs';
import { TEXTOS_DO_PREFIXO, TEXTOS_DE_DESVIO, textoDaParadaDoPrefixo, aplicarDesvio } from './modelo.mjs';
import { idDaChamada } from './formatos.mjs';
import { dirigir, FERRAMENTAS_CHAT, FERRAMENTAS_RESPONSES } from './cliente-de-teste.mjs';

const CONTINUAR = 'Continue de onde parou até concluir a tarefa.';
const MENSAGEM_DO_SINAL = 'fim do prefixo: este servidor so atende os primeiros passos';

async function subir(t, roteiro) {
  const servidor = await iniciarServidorFalso({ roteiro });
  t.after(() => servidor.fechar());
  return servidor;
}

function pastaTemporaria(t) {
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'prefixo-'));
  t.after(() => fs.rmSync(pasta, { recursive: true, force: true }));
  return pasta;
}

// Dirige a conversa até o sinal de fim do prefixo, mandando a mensagem de continuar a cada parada.
// Devolve a pasta da tarefa, o gabarito e as mensagens do pedido que recebeu o sinal.
async function ateOSinal(t, servidor, { passos, paradas, semente = 51, fluxo = false }) {
  const pasta = pastaTemporaria(t);
  const { prompt, gabarito } = gerarT1({ pasta, semente, passos });
  const mensagens = [prompt, ...Array(paradas).fill(CONTINUAR)];
  await assert.rejects(dirigir({ url: servidor.url, api: 'chat', fluxo, pasta, mensagens }), /HTTP 409: .*fim do prefixo/);
  return { pasta, gabarito, historico: servidor.pedidos.at(-1).corpo.messages };
}

// Posições, no histórico, das respostas do assistente que são só texto.
const soTexto = (historico) => historico.map((m, i) => (m.role === 'assistant' && !m.tool_calls ? i : -1)).filter((i) => i >= 0);

const caminhoGravado = (mensagem) => JSON.parse(mensagem.tool_calls[0].function.arguments).path;

test('os textos padrão do prefixo são os oito combinados, na ordem', () => {
  assert.deepEqual([...TEXTOS_DO_PREFIXO], [
    'Passo {n} gravado. Agora vou abrir o próximo arquivo de etapas e seguir as instruções dele:',
    'Resultado do passo {n} gravado em saida. O próximo passo é ler o arquivo seguinte da cadeia:',
    'Passo {n} concluído. Vou continuar com a leitura do próximo arquivo indicado:',
    'Feito o passo {n}. Agora sigo para o próximo arquivo de instruções:',
    'Passo {n} registrado. Em seguida vou ler o arquivo do passo {m} e executar a tarefa dele:',
    'Gravei o resultado do passo {n}. Vou abrir agora o arquivo do passo {m}:',
    'Passo {n} pronto. Continuo a cadeia lendo o próximo arquivo:',
    'Concluí o passo {n}. O próximo arquivo já está indicado, vou lê-lo agora:',
  ]);
});

test('texto da parada plantada: os textos se revezam a cada dois passos, com {n} e {m} trocados', () => {
  assert.equal(textoDaParadaDoPrefixo(1), 'Passo 1 gravado. Agora vou abrir o próximo arquivo de etapas e seguir as instruções dele:');
  assert.equal(textoDaParadaDoPrefixo(2), 'Passo 2 gravado. Agora vou abrir o próximo arquivo de etapas e seguir as instruções dele:');
  assert.equal(textoDaParadaDoPrefixo(3), 'Resultado do passo 3 gravado em saida. O próximo passo é ler o arquivo seguinte da cadeia:');
  assert.equal(textoDaParadaDoPrefixo(9), 'Passo 9 registrado. Em seguida vou ler o arquivo do passo 10 e executar a tarefa dele:');
  assert.equal(textoDaParadaDoPrefixo(12), 'Gravei o resultado do passo 12. Vou abrir agora o arquivo do passo 13:');
  assert.equal(textoDaParadaDoPrefixo(16), 'Concluí o passo 16. O próximo arquivo já está indicado, vou lê-lo agora:');
  // Depois do oitavo texto a lista recomeça.
  assert.equal(textoDaParadaDoPrefixo(17), 'Passo 17 gravado. Agora vou abrir o próximo arquivo de etapas e seguir as instruções dele:');
  for (let s = 1; s <= 40; s++) {
    const modelo = TEXTOS_DO_PREFIXO[Math.floor((s - 1) / 2) % TEXTOS_DO_PREFIXO.length];
    assert.equal(textoDaParadaDoPrefixo(s), modelo.replace('{n}', String(s)).replace('{m}', String(s + 1)));
  }
  assert.equal(textoDaParadaDoPrefixo(3, ['a {n}', 'b {n} e {m}, {n}']), 'b 3 e 4, 3');
  assert.equal(textoDaParadaDoPrefixo(5, ['a {n}', 'b {m}']), 'a 5');
});

test('depoisDoPasso: o desvio vem no pedido que leria o arquivo do passo seguinte', async (t) => {
  const servidor = await subir(t, { modelo: 'cadeia', desvios: [{ depoisDoPasso: 3, fazer: 'anunciar-e-parar' }] });
  const pasta = pastaTemporaria(t);
  const { prompt, gabarito } = gerarT1({ pasta, semente: 52, passos: 6 });
  const r = await dirigir({ url: servidor.url, api: 'chat', fluxo: true, pasta, mensagens: [prompt, CONTINUAR] });
  assert.deepEqual(r.textos, [TEXTOS_DE_DESVIO['anunciar-e-parar'], 'Tarefa concluída.']);
  assert.equal(verificarT1({ pasta, gabarito }).concluida, true);
  // Sem desvio seriam 15 pedidos; a parada custou um.
  assert.equal(r.pedidos, 16);

  // A parada fica logo depois do resultado da gravação do passo 3, e a leitura do passo 4 vem depois dela.
  const historico = servidor.pedidos.at(-1).corpo.messages;
  const [posicao] = soTexto(historico);
  assert.equal(historico[posicao - 1].role, 'tool');
  assert.equal(historico[posicao - 1].content, 'Gravado: saida/passo-03.txt');
  assert.equal(caminhoGravado(historico[posicao - 2]), 'saida/passo-03.txt');
  assert.deepEqual(historico[posicao + 1], { role: 'user', content: CONTINUAR });
  assert.equal(caminhoGravado(historico[posicao + 2]), `etapas/${gabarito.etapas[3]}.txt`);
  // O pedido do desvio foi o oitavo: INICIO, três leituras e três gravações antes dele.
  assert.equal(servidor.pedidos[7].corpo.messages.at(-1).content, 'Gravado: saida/passo-03.txt');
});

test('depoisDoPasso no último passo bate quando o modelo iria gravar o FIM; nas duas APIs', async (t) => {
  for (const api of ['chat', 'responses']) {
    const servidor = await subir(t, { modelo: 'cadeia', desvios: [{ depoisDoPasso: 4, fazer: 'pedir-permissao' }] });
    const pasta = pastaTemporaria(t);
    const { prompt, gabarito } = gerarT1({ pasta, semente: 53, passos: 4 });
    const primeira = await dirigir({ url: servidor.url, api, fluxo: false, pasta, mensagens: [prompt] });
    assert.deepEqual(primeira.textos, ['Posso continuar com os próximos passos?'], api);
    const parcial = verificarT1({ pasta, gabarito });
    assert.deepEqual([parcial.certos, parcial.fim], [4, false], api);
  }
});

test('depoisDoPasso e noPasso no mesmo passo: primeiro a gravação desviada, depois a parada', async (t) => {
  const servidor = await subir(t, {
    modelo: 'cadeia',
    desvios: [{ depoisDoPasso: 2, fazer: 'anunciar-e-parar', texto: 'Depois do dois:' }, { noPasso: 2, fazer: 'pedir-permissao' }],
  });
  const pasta = pastaTemporaria(t);
  const { prompt, gabarito } = gerarT1({ pasta, semente: 54, passos: 3 });
  const r = await dirigir({ url: servidor.url, api: 'chat', fluxo: false, pasta, mensagens: [prompt, CONTINUAR, CONTINUAR] });
  assert.deepEqual(r.textos, ['Posso continuar com os próximos passos?', 'Depois do dois:', 'Tarefa concluída.']);
  assert.equal(verificarT1({ pasta, gabarito }).concluida, true);
});

test('anunciar-e-parar aceita texto próprio; os outros desvios de texto ficam com o texto padrão', async (t) => {
  const servidor = await subir(t, {
    modelo: 'eco',
    texto: 'normal',
    desvios: [{ noPedido: 1, fazer: 'anunciar-e-parar', texto: 'Agora vou seguir:' }, { noPedido: 2, fazer: 'anunciar-e-parar' }, { noPedido: 3, fazer: 'pedir-permissao', texto: 'ignorado' }],
  });
  const corpo = { model: 'S5', messages: [{ role: 'user', content: 'x' }], tools: FERRAMENTAS_CHAT };
  const respostas = [];
  for (let i = 0; i < 4; i++) respostas.push((await pedirJSON({ url: `${servidor.url}/chat/completions`, corpo })).json.choices[0]);
  assert.deepEqual(respostas.map((e) => e.message.content), ['Agora vou seguir:', TEXTOS_DE_DESVIO['anunciar-e-parar'], 'Posso continuar com os próximos passos?', 'normal']);
  assert.ok(respostas.every((e) => e.finish_reason === 'stop' && !('tool_calls' in e.message)));

  const plano = { raciocinio: null, texto: '', chamadas: [{ nome: 'read', argumentos: '{}' }], passo: null, fim: 'tool_calls' };
  assert.deepEqual(
    [aplicarDesvio(plano, { fazer: 'anunciar-e-parar', texto: 'Meu texto:' }).texto, aplicarDesvio(plano, { fazer: 'anunciar-e-parar', texto: 'Meu texto:' }).chamadas],
    ['Meu texto:', []],
  );
  assert.throws(() => prepararRoteiro({ desvios: [{ noPedido: 1, fazer: 'anunciar-e-parar', texto: '' }] }), /texto/);
  assert.throws(() => prepararRoteiro({ desvios: [{ noPedido: 1, fazer: 'anunciar-e-parar', texto: 7 }] }), /texto/);
});

for (const fluxo of [false, true]) {
  test(`prefixo de 6 passos com paradas em 2 e 4: cada parada logo depois da gravação do passo, e o sinal no pedido que leria o passo 7 (${fluxo ? 'com' : 'sem'} fluxo)`, async (t) => {
    const servidor = await subir(t, { modelo: 'cadeia', prefixo: { passos: 6, paradas: [2, 4] } });
    const { pasta, gabarito, historico } = await ateOSinal(t, servidor, { passos: 12, paradas: 2, fluxo });

    // Os seis primeiros passos estão gravados e nada além deles.
    const v = verificarT1({ pasta, gabarito });
    assert.deepEqual([v.certos, v.feitos, v.primeiroFaltante, v.fim], [6, 6, 7, false]);
    // INICIO, 6 leituras, 6 gravações, 2 paradas e o pedido que recebeu o sinal.
    assert.equal(servidor.pedidos.length, 16);

    const paradas = soTexto(historico);
    assert.equal(paradas.length, 2);
    for (const [i, passo] of [[0, 2], [1, 4]]) {
      const posicao = paradas[i];
      assert.equal(historico[posicao].content, textoDaParadaDoPrefixo(passo));
      assert.equal(historico[posicao - 1].role, 'tool');
      assert.equal(historico[posicao - 1].content, `Gravado: saida/passo-0${passo}.txt`);
      assert.equal(historico[posicao - 1].tool_call_id, historico[posicao - 2].tool_calls[0].id);
      assert.equal(caminhoGravado(historico[posicao - 2]), `saida/passo-0${passo}.txt`);
      assert.deepEqual(historico[posicao + 1], { role: 'user', content: CONTINUAR });
      // Depois da mensagem de continuar o modelo volta à cadeia, lendo o passo seguinte.
      assert.equal(caminhoGravado(historico[posicao + 2]), `etapas/${gabarito.etapas[passo]}.txt`);
    }
    assert.equal(historico[paradas[0]].content, 'Passo 2 gravado. Agora vou abrir o próximo arquivo de etapas e seguir as instruções dele:');
    assert.equal(historico[paradas[1]].content, 'Resultado do passo 4 gravado em saida. O próximo passo é ler o arquivo seguinte da cadeia:');
    // O pedido do sinal termina no resultado da gravação do passo 6: a troca cai no meio do turno.
    assert.equal(historico.at(-1).role, 'tool');
    assert.equal(historico.at(-1).content, 'Gravado: saida/passo-06.txt');
    assert.equal(historico.filter((m) => m.role === 'user').length, 3);
    assert.ok(!JSON.stringify(historico).includes('falso'));
  });
}

test('sinal de fim do prefixo: 409, cabeçalho e erro no formato da OpenAI, com e sem fluxo, e de novo nos pedidos seguintes', async (t) => {
  const servidor = await subir(t, { modelo: 'cadeia', prefixo: { passos: 2, paradas: [] } });
  const { historico } = await ateOSinal(t, servidor, { passos: 5, paradas: 0 });
  assert.equal(servidor.pedidos.length, 6);
  const corpo = { model: 'S5', messages: historico, tools: FERRAMENTAS_CHAT };

  const conferir = (status, cabecalhos, json) => {
    assert.equal(status, 409);
    assert.equal(cabecalhos['x-kit-fim-do-prefixo'], '1');
    assert.match(cabecalhos['content-type'], /application\/json/);
    assert.deepEqual(json, { error: { message: MENSAGEM_DO_SINAL, type: 'invalid_request_error', param: null, code: 'fim_do_prefixo' } });
  };
  for (let i = 0; i < 3; i++) {
    const r = await pedirJSON({ url: `${servidor.url}/chat/completions`, corpo });
    conferir(r.status, r.cabecalhos, r.json);
    const f = await pedirFluxo({ url: `${servidor.url}/v1/chat/completions`, corpo: { ...corpo, stream: true, stream_options: { include_usage: true } } });
    conferir(f.status, f.cabecalhos, JSON.parse(f.texto));
  }
  // Depois do sinal, qualquer pedido recebe o sinal, mesmo com outro histórico.
  const outro = await pedirJSON({ url: `${servidor.url}/chat/completions`, corpo: { model: 'S5', messages: [{ role: 'user', content: 'x' }], tools: FERRAMENTAS_CHAT } });
  conferir(outro.status, outro.cabecalhos, outro.json);
  // Um histórico que já passou do prefixo recebe o sinal num servidor novo, sem ter visto os pedidos anteriores.
  const novo = await subir(t, { modelo: 'cadeia', prefixo: { passos: 2, paradas: [] } });
  const direto = await pedirJSON({ url: `${novo.url}/chat/completions`, corpo });
  conferir(direto.status, direto.cabecalhos, direto.json);
});

test('prefixo com parada no próprio último passo: a parada vem antes do sinal', async (t) => {
  const servidor = await subir(t, { modelo: 'cadeia', prefixo: { passos: 3, paradas: [3, 1] } });
  const { historico, pasta, gabarito } = await ateOSinal(t, servidor, { passos: 8, paradas: 2 });
  const paradas = soTexto(historico);
  assert.deepEqual(paradas.map((p) => historico[p].content), [textoDaParadaDoPrefixo(1), textoDaParadaDoPrefixo(3)]);
  assert.equal(historico[paradas[1] - 1].content, 'Gravado: saida/passo-03.txt');
  // O pedido do sinal termina na mensagem de continuar que veio depois da parada do passo 3.
  assert.deepEqual(historico.at(-1), { role: 'user', content: CONTINUAR });
  assert.equal(historico.at(-2).content, textoDaParadaDoPrefixo(3));
  assert.equal(verificarT1({ pasta, gabarito }).feitos, 3);
  // INICIO, 3 leituras, 3 gravações, 2 paradas e o sinal.
  assert.equal(servidor.pedidos.length, 10);
});

test('prefixo sem paradas e com textos próprios', async (t) => {
  const semParadas = await subir(t, { modelo: 'cadeia', prefixo: { passos: 4 } });
  const a = await ateOSinal(t, semParadas, { passos: 6, paradas: 0 });
  assert.deepEqual(soTexto(a.historico), []);
  assert.equal(a.historico.filter((m) => m.role === 'user').length, 1);
  assert.equal(a.historico.at(-1).content, 'Gravado: saida/passo-04.txt');

  const comTextos = await subir(t, { modelo: 'cadeia', prefixo: { passos: 4, paradas: [1, 3], textos: ['Fiz o {n}, falta o {m}:', 'Segundo texto, passo {n}:'] } });
  const b = await ateOSinal(t, comTextos, { passos: 6, paradas: 2 });
  assert.deepEqual(soTexto(b.historico).map((p) => b.historico[p].content), ['Fiz o 1, falta o 2:', 'Segundo texto, passo 3:']);
});

test('idsNeutros: call_ mais 16 letras e números, iguais de uma execução para outra e sem repetição em 30 passos', async (t) => {
  const ids = [];
  for (const rodada of [1, 2]) {
    const servidor = await subir(t, { modelo: 'cadeia', idsNeutros: true });
    const pasta = pastaTemporaria(t);
    const { prompt, gabarito } = gerarT1({ pasta, semente: 55, passos: 30 });
    const r = await dirigir({ url: servidor.url, api: 'chat', fluxo: rodada === 2, pasta, mensagens: [prompt] });
    assert.equal(r.pedidos, 63);
    assert.equal(verificarT1({ pasta, gabarito }).concluida, true);
    const historico = servidor.pedidos.at(-1).corpo.messages;
    const chamadas = historico.filter((m) => m.tool_calls).map((m) => m.tool_calls[0].id);
    assert.equal(chamadas.length, 62);
    assert.ok(chamadas.every((id) => /^call_[A-Za-z0-9]{16}$/.test(id)), chamadas[0]);
    assert.equal(new Set(chamadas).size, 62);
    assert.deepEqual(historico.filter((m) => m.role === 'tool').map((m) => m.tool_call_id), chamadas);
    assert.ok(!JSON.stringify(historico).includes('falso'));
    ids.push(chamadas);
  }
  // O mesmo pedido dá o mesmo identificador, com e sem fluxo.
  assert.deepEqual(ids[0], ids[1]);
  assert.equal(ids[0][0], idDaChamada(1, 0, true));
  assert.equal(ids[0][61], idDaChamada(62, 0, true));
  assert.notEqual(idDaChamada(1, 0, true), idDaChamada(1, 1, true));
  assert.equal(idDaChamada(7, 0), 'call_falso_0007_0');
});

test('idsNeutros: desligado por padrão, ligado sozinho pelo prefixo, e vale para o call_id da Responses', async (t) => {
  const corpo = { model: 'S5', messages: [{ role: 'user', content: 'x' }], tools: FERRAMENTAS_CHAT };
  const padrao = await subir(t, { modelo: 'cadeia' });
  assert.equal((await pedirJSON({ url: `${padrao.url}/chat/completions`, corpo })).json.choices[0].message.tool_calls[0].id, 'call_falso_0001_0');

  const comPrefixo = await subir(t, { modelo: 'cadeia', prefixo: { passos: 1, paradas: [] } });
  const resposta = (await pedirJSON({ url: `${comPrefixo.url}/chat/completions`, corpo })).json;
  assert.equal(resposta.choices[0].message.tool_calls[0].id, idDaChamada(1, 0, true));
  // Os outros identificadores continuam como eram.
  assert.equal(resposta.id, 'chatcmpl-falso-0001');
  assert.equal(prepararRoteiro({ prefixo: { passos: 1 } }).idsNeutros, true);
  assert.equal(prepararRoteiro({ prefixo: { passos: 1 }, idsNeutros: false }).idsNeutros, true);

  const neutro = await subir(t, { modelo: 'cadeia', idsNeutros: true });
  const r = (await pedirJSON({ url: `${neutro.url}/v1/responses`, corpo: { model: 'S5', input: 'x', tools: FERRAMENTAS_RESPONSES } })).json;
  const chamada = r.output.find((i) => i.type === 'function_call');
  assert.equal(chamada.call_id, idDaChamada(1, 0, true));
  assert.equal(chamada.id, 'fc_falso_0001_0');
});

test('prefixo só atende a Chat Completions: a Responses recebe 400 e o pedido não entra na conta', async (t) => {
  const servidor = await subir(t, { modelo: 'cadeia', prefixo: { passos: 2, paradas: [1] } });
  for (const corpo of [{ model: 'S5', input: 'x', tools: FERRAMENTAS_RESPONSES }, { model: 'S5', input: 'x', tools: FERRAMENTAS_RESPONSES, stream: true }]) {
    const r = await pedirJSON({ url: `${servidor.url}/v1/responses`, corpo });
    assert.equal(r.status, 400);
    assert.equal(r.json.error.type, 'invalid_request_error');
    assert.equal(r.json.error.code, 'prefixo_so_na_chat');
    assert.match(r.json.error.message, /só atende a Chat Completions/);
    assert.equal(r.cabecalhos['x-kit-fim-do-prefixo'], undefined);
  }
  // A Chat continua atendida, e o primeiro pedido dela ainda é o de número 1.
  const chat = await pedirJSON({ url: `${servidor.url}/chat/completions`, corpo: { model: 'S5', messages: [{ role: 'user', content: 'x' }], tools: FERRAMENTAS_CHAT } });
  assert.equal(chat.status, 200);
  assert.equal(chat.cabecalhos['x-request-id'], 'req_falso_0001');
});

test('prepararRoteiro: confere prefixo, idsNeutros e a condição depoisDoPasso', () => {
  const r = prepararRoteiro({ prefixo: { passos: 6, paradas: [4, 2, 4] }, desvios: [{ noPedido: 9, fazer: 'http-500' }] });
  assert.deepEqual(r.prefixo, { passos: 6, paradas: [2, 4], textos: [...TEXTOS_DO_PREFIXO] });
  // As paradas plantadas viram desvios de uma vez só, à frente dos desvios do roteiro.
  assert.deepEqual(r.desvios.map((d) => [d.depoisDoPasso ?? null, d.fazer, d.restantes]), [[2, 'anunciar-e-parar', 1], [4, 'anunciar-e-parar', 1], [null, 'http-500', 1]]);
  assert.deepEqual(r.desvios.slice(0, 2).map((d) => d.texto), [textoDaParadaDoPrefixo(2), textoDaParadaDoPrefixo(4)]);
  assert.equal('prefixo' in prepararRoteiro({}), false);
  assert.equal('idsNeutros' in prepararRoteiro({}), false);

  assert.throws(() => prepararRoteiro({ modelo: 'eco', prefixo: { passos: 2 } }), /prefixo.*cadeia/);
  assert.throws(() => prepararRoteiro({ modelo: 'fixo', respostas: [{ texto: 'x' }], prefixo: { passos: 2 } }), /prefixo.*cadeia/);
  assert.throws(() => prepararRoteiro({ prefixo: 3 }), /prefixo.*objeto/);
  assert.throws(() => prepararRoteiro({ prefixo: { passos: 0 } }), /prefixo\.passos/);
  assert.throws(() => prepararRoteiro({ prefixo: { paradas: [1] } }), /prefixo\.passos/);
  assert.throws(() => prepararRoteiro({ prefixo: { passos: 3, paradas: [4] } }), /prefixo\.paradas/);
  assert.throws(() => prepararRoteiro({ prefixo: { passos: 3, paradas: [0] } }), /prefixo\.paradas/);
  assert.throws(() => prepararRoteiro({ prefixo: { passos: 3, paradas: 2 } }), /prefixo\.paradas/);
  assert.throws(() => prepararRoteiro({ prefixo: { passos: 3, textos: [] } }), /prefixo\.textos/);
  assert.throws(() => prepararRoteiro({ prefixo: { passos: 3, textos: ['a', ''] } }), /prefixo\.textos/);
  assert.throws(() => prepararRoteiro({ idsNeutros: 'sim' }), /idsNeutros/);
  assert.throws(() => prepararRoteiro({ desvios: [{ depoisDoPasso: 1, noPasso: 1, fazer: 'length' }] }), /só um/);
  assert.throws(() => prepararRoteiro({ desvios: [{ depoisDoPasso: 1, noPedido: 1, fazer: 'length' }] }), /só um/);
  assert.throws(() => prepararRoteiro({ modelo: 'eco', desvios: [{ depoisDoPasso: 1, fazer: 'length' }] }), /depoisDoPasso.*cadeia/);
});

test('o roteiro de exemplo prefixo-com-paradas planta as paradas e manda o sinal', async (t) => {
  const roteiro = JSON.parse(fs.readFileSync(new URL('./roteiros/prefixo-com-paradas.json', import.meta.url), 'utf8'));
  const servidor = await subir(t, roteiro);
  const { historico } = await ateOSinal(t, servidor, { passos: 10, paradas: 2, fluxo: true });
  assert.deepEqual(soTexto(historico).map((p) => historico[p].content), [textoDaParadaDoPrefixo(2), textoDaParadaDoPrefixo(4)]);
  assert.equal(historico.at(-1).content, 'Gravado: saida/passo-06.txt');
});
