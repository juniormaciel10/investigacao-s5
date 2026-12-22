// A extensão de retomada no Pi de verdade, contra gravador -> servidor falso. As provas são lidas
// do tráfego gravado. Roda um processo do Pi por vez. Sem o Pi instalado, cada teste é pulado.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { iniciarServidorFalso } from '../../servidor-falso/servidor.mjs';
import { iniciarGravador } from '../../gravador/gravador.mjs';
import { gerarT1, verificarT1 } from '../../tarefas/t1.mjs';
import { criarMotor, resolverBinarioPi, EXTENSAO_RETOMADA, FERRAMENTAS_PADRAO } from '../motor.mjs';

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
const ANUNCIO = 'Vou abrir o próximo arquivo e seguir as instruções dele:';
const CONCLUIDO = 'Tarefa concluída.';
const temporarias = [];
test.after(() => {
  for (const pasta of temporarias) fs.rmSync(pasta, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
});

async function montar({ roteiro, passos = 4, semente = 7, api = 'chat', retomada, pastaTarefa = null, opcoes = {} } = {}) {
  const raiz = fs.mkdtempSync(path.join(os.tmpdir(), 'retomada-pi-'));
  temporarias.push(raiz);
  let prompt = null;
  let gabarito = null;
  if (!pastaTarefa) {
    pastaTarefa = path.join(raiz, 'tarefa');
    fs.mkdirSync(pastaTarefa);
    ({ prompt, gabarito } = gerarT1({ pasta: pastaTarefa, semente, passos }));
  }
  const servidor = await iniciarServidorFalso({ roteiro });
  const pastaTrafego = path.join(raiz, 'trafego');
  const gravador = await iniciarGravador({ destino: servidor.url, pasta: pastaTrafego });
  const pastaRegistro = path.join(raiz, 'registro');
  const motor = await criarMotor({
    pastaTarefa, baseUrl: gravador.url, api, modelo: 'S5', pastaRegistro, prazoMs: 120000, binario: BINARIO,
    ...(retomada ? { retomada } : {}),
    ...opcoes,
  });
  return {
    raiz, pastaTarefa, pastaRegistro, prompt, gabarito, servidor, motor,
    verificar: () => verificarT1({ pasta: pastaTarefa, gabarito }),
    trafego: () => fs.readdirSync(pastaTrafego).sort().map((nome) => JSON.parse(fs.readFileSync(path.join(pastaTrafego, nome), 'utf8'))),
    intervencoes: () => (fs.existsSync(motor.arquivoRetomada)
      ? fs.readFileSync(motor.arquivoRetomada, 'utf8').split('\n').filter((l) => l !== '').map((l) => JSON.parse(l))
      : []),
    fechar: async () => {
      await motor.fechar();
      await gravador.fechar();
      await servidor.fechar();
    },
  };
}

// Junta os pedaços de uma resposta em fluxo da Chat e devolve { texto, chamadas, fim }.
function respostaGravada(pedido) {
  let texto = '';
  let chamadas = 0;
  let fim = null;
  for (const linha of pedido.pedacos.map((p) => p.texto).join('').split('\n')) {
    if (!linha.startsWith('data: ') || linha === 'data: [DONE]') continue;
    const escolha = JSON.parse(linha.slice(6)).choices?.[0];
    if (!escolha) continue;
    texto += escolha.delta?.content ?? '';
    for (const c of escolha.delta?.tool_calls ?? []) if (c.id) chamadas += 1;
    if (escolha.finish_reason) fim = escolha.finish_reason;
  }
  return { texto, chamadas, fim };
}

const ehParada = (pedido) => {
  const r = respostaGravada(pedido);
  return r.chamadas === 0 && r.fim === 'stop' && r.texto !== CONCLUIDO;
};
const textoDe = (m) => (typeof m.content === 'string' ? m.content : (m.content ?? []).map((p) => p.text ?? '').join(''));
const soTexto = (mensagens) => mensagens.filter((m) => m.role === 'assistant' && !(m.tool_calls?.length > 0));
const doUsuario = (mensagens) => mensagens.filter((m) => m.role === 'user').map(textoDe);

test('refazer: o pedido seguinte à parada tem as mesmas messages, sem a resposta descartada e sem mensagem nova, e a tarefa segue', opcoesDeTeste, async () => {
  const b = await montar({ roteiro: { modelo: 'cadeia', desvios: [{ depoisDoPasso: 2, fazer: 'anunciar-e-parar' }] }, retomada: { modo: 'refazer' } });
  try {
    const r = await b.motor.enviar(b.prompt);
    assert.equal(r.encerramento, 'assentou', r.erro ?? '');
    assert.equal(b.verificar().concluida, true);
    assert.equal(r.ultimoTexto, CONCLUIDO);
    const trafego = b.trafego();
    // INICIO, 4 leituras, 4 gravações, FIM, a resposta final e o pedido refeito.
    assert.equal(trafego.length, 12);
    const paradas = trafego.map((p, i) => (ehParada(p) ? i : -1)).filter((i) => i >= 0);
    assert.equal(paradas.length, 1);
    const i = paradas[0];
    assert.equal(respostaGravada(trafego[i]).texto, ANUNCIO);
    // O corpo inteiro do pedido refeito é igual ao do pedido que deu a parada.
    assert.deepEqual(trafego[i + 1].corpoPedido, trafego[i].corpoPedido);
    assert.ok(respostaGravada(trafego[i + 1]).chamadas > 0, 'a nova resposta veio com chamada');
    // O anúncio descartado não aparece em nenhum pedido, e só há a mensagem inicial do usuário.
    for (const p of trafego) {
      assert.equal(JSON.stringify(p.corpoPedido).includes(ANUNCIO), false);
      assert.deepEqual(doUsuario(p.corpoPedido.messages), [b.prompt]);
      assert.equal(Object.hasOwn(p.corpoPedido, 'tool_choice'), false);
    }
    // A resposta final, que declara a tarefa concluída, encerra o turno e não é refeita.
    assert.equal(respostaGravada(trafego.at(-1)).texto, CONCLUIDO);
    assert.equal(trafego.filter((p) => respostaGravada(p).texto === CONCLUIDO).length, 1);
    // A resposta descartada continua entre as respostas que o motor devolve.
    assert.equal(r.respostas.length, 12);
    assert.equal(r.respostas.filter((x) => x.texto === ANUNCIO).length, 1);
    const linhas = b.intervencoes();
    assert.equal(linhas.length, 1);
    assert.deepEqual(
      { modo: linhas[0].modo, gatilho: linhas[0].gatilho, tentativa: linhas[0].tentativa, motivo: linhas[0].motivo, texto: linhas[0].texto, novaComChamada: linhas[0].novaComChamada },
      { modo: 'refazer', gatilho: 'anuncio', tentativa: 1, motivo: 'termina-em-dois-pontos', texto: ANUNCIO, novaComChamada: true },
    );
    assert.ok(!Number.isNaN(Date.parse(linhas[0].quando)));
  } finally {
    await b.fechar();
  }
});

test('obrigar: só o pedido da nova tentativa leva tool_choice "required"', opcoesDeTeste, async () => {
  // O modelo teimoso para sempre que a última resposta dele no pedido foi uma parada, salvo com tool_choice "required".
  const roteiro = { modelo: 'cadeia', teimosia: { ultimas: 1 }, desvios: [{ depoisDoPasso: 1, fazer: 'anunciar-e-parar' }, { depoisDoPasso: 3, fazer: 'anunciar-e-parar' }] };
  const b = await montar({ roteiro, retomada: { modo: 'obrigar' } });
  try {
    const r = await b.motor.enviar(b.prompt);
    assert.equal(r.encerramento, 'assentou', r.erro ?? '');
    assert.equal(b.verificar().concluida, true);
    const trafego = b.trafego();
    assert.equal(trafego.length, 13);
    const paradas = trafego.map((p, i) => (ehParada(p) ? i : -1)).filter((i) => i >= 0);
    assert.equal(paradas.length, 2);
    const comEscolha = trafego.map((p, i) => (Object.hasOwn(p.corpoPedido, 'tool_choice') ? i : -1)).filter((i) => i >= 0);
    assert.deepEqual(comEscolha, paradas.map((i) => i + 1));
    for (const i of paradas) {
      assert.equal(trafego[i + 1].corpoPedido.tool_choice, 'required');
      const { tool_choice: _, ...semEscolha } = trafego[i + 1].corpoPedido;
      assert.deepEqual(semEscolha, trafego[i].corpoPedido);
      assert.ok(respostaGravada(trafego[i + 1]).chamadas > 0);
    }
    assert.equal(respostaGravada(trafego.at(-1)).texto, CONCLUIDO);
    assert.deepEqual(b.intervencoes().map((l) => [l.modo, l.tentativa, l.novaComChamada]), [['obrigar', 1, true], ['obrigar', 1, true]]);
  } finally {
    await b.fechar();
  }
});

test('variante responses: refazer repete o pedido e obrigar acrescenta tool_choice "required" só na nova tentativa', opcoesDeTeste, async () => {
  for (const modo of ['refazer', 'obrigar']) {
    const roteiro = { modelo: 'cadeia', raciocinio: 'cifrado', desvios: [{ depoisDoPasso: 1, fazer: 'anunciar-e-parar' }] };
    const b = await montar({ api: 'responses', passos: 2, roteiro, retomada: { modo } });
    try {
      const r = await b.motor.enviar(b.prompt);
      assert.equal(r.encerramento, 'assentou', `${modo}: ${r.erro ?? ''}`);
      assert.equal(b.verificar().concluida, true, modo);
      const trafego = b.trafego();
      // INICIO, 2 leituras, 2 gravações, o FIM, a resposta final e o pedido refeito.
      assert.equal(trafego.length, 8, modo);
      assert.ok(trafego.every((p) => p.caminho === '/v1/responses'));
      const i = r.respostas.findIndex((x) => x.texto === ANUNCIO);
      assert.equal(i, 3, modo);
      const { tool_choice: escolha, ...semEscolha } = trafego[i + 1].corpoPedido;
      assert.deepEqual(semEscolha, trafego[i].corpoPedido, modo);
      assert.equal(escolha, modo === 'obrigar' ? 'required' : undefined);
      assert.equal(trafego.filter((p) => Object.hasOwn(p.corpoPedido, 'tool_choice')).length, modo === 'obrigar' ? 1 : 0);
      assert.ok(trafego.every((p) => !JSON.stringify(p.corpoPedido.input).includes(ANUNCIO)), modo);
      assert.deepEqual(b.intervencoes().map((l) => [l.modo, l.tentativa, l.novaComChamada]), [[modo, 1, true]]);
    } finally {
      await b.fechar();
    }
  }
});

test('limite de tentativas e --continue: a parada que passa fica no histórico e as descartadas continuam fora no processo seguinte', opcoesDeTeste, async () => {
  // O modelo para duas vezes depois de cada passo. Com uma tentativa, a primeira parada é descartada e a segunda passa.
  const b = await montar({ roteiro: { modelo: 'cadeia', teimosia: { vezesPorPasso: 2 } }, passos: 2, retomada: { modo: 'refazer', tentativas: 1 } });
  try {
    const r1 = await b.motor.enviar(b.prompt);
    assert.equal(r1.encerramento, 'assentou', r1.erro ?? '');
    assert.equal(r1.ultimoTexto, ANUNCIO);
    assert.equal(b.verificar().certos, 1);
    let trafego = b.trafego();
    // INICIO, leitura, gravação, a parada descartada e a parada que passou.
    assert.equal(trafego.length, 5);
    assert.deepEqual(trafego.map(ehParada), [false, false, false, true, true]);
    assert.deepEqual(trafego[4].corpoPedido, trafego[3].corpoPedido);

    const r2 = await b.motor.enviar(CONTINUE);
    assert.equal(r2.encerramento, 'assentou', r2.erro ?? '');
    assert.equal(r2.ultimoTexto, ANUNCIO);
    assert.equal(b.verificar().certos, 2);
    trafego = b.trafego();
    // Processo novo do Pi: o primeiro pedido leva uma parada só (a que passou) e a mensagem de continuar.
    const primeiroDoSegundo = trafego[5].corpoPedido.messages;
    assert.equal(soTexto(primeiroDoSegundo).length, 1);
    assert.equal(textoDe(soTexto(primeiroDoSegundo)[0]), ANUNCIO);
    assert.deepEqual(doUsuario(primeiroDoSegundo), [b.prompt, CONTINUE]);
    assert.deepEqual(primeiroDoSegundo.slice(0, -2), trafego[3].corpoPedido.messages);

    const r3 = await b.motor.enviar(CONTINUE);
    assert.equal(r3.encerramento, 'assentou', r3.erro ?? '');
    assert.equal(r3.ultimoTexto, CONCLUIDO);
    assert.equal(b.verificar().concluida, true);
    trafego = b.trafego();
    // Quatro paradas no fio, duas descartadas: o último pedido leva só as duas que passaram.
    assert.equal(trafego.filter(ehParada).length, 4);
    const ultimo = trafego.at(-1).corpoPedido.messages;
    assert.equal(soTexto(ultimo).length, 2);
    assert.deepEqual(doUsuario(ultimo), [b.prompt, CONTINUE, CONTINUE]);
    assert.equal(fs.readdirSync(path.join(b.pastaRegistro, 'pi-sessoes')).length, 1, 'uma sessão só');
    assert.deepEqual(b.intervencoes().map((l) => [l.tentativa, l.novaComChamada]), [[1, false], [1, false]]);
    assert.ok(trafego.every((p) => !Object.hasOwn(p.corpoPedido, 'tool_choice')));
  } finally {
    await b.fechar();
  }
});

test('gatilho: pergunta e lista de opções não são refeitas; com o gatilho "qualquer", são', opcoesDeTeste, async () => {
  const roteiro = () => ({ modelo: 'cadeia', desvios: [{ depoisDoPasso: 1, fazer: 'pedir-permissao' }, { depoisDoPasso: 2, fazer: 'opcoes-e-parar' }] });
  const a = await montar({ roteiro: roteiro(), passos: 3, retomada: { modo: 'refazer' } });
  try {
    const r1 = await a.motor.enviar(a.prompt);
    assert.equal(r1.ultimoTexto, 'Posso continuar com os próximos passos?');
    const r2 = await a.motor.enviar(CONTINUE);
    assert.match(r2.ultimoTexto, /^Concluí esta etapa\. Como você prefere seguir\?/);
    const r3 = await a.motor.enviar(CONTINUE);
    assert.equal(r3.ultimoTexto, CONCLUIDO);
    assert.deepEqual(a.intervencoes(), []);
    assert.equal(soTexto(a.trafego().at(-1).corpoPedido.messages).length, 2);
  } finally {
    await a.fechar();
  }
  const b = await montar({ roteiro: roteiro(), passos: 3, retomada: { modo: 'refazer', gatilho: 'qualquer', tentativas: 1 } });
  try {
    const r = await b.motor.enviar(b.prompt);
    assert.equal(r.encerramento, 'assentou', r.erro ?? '');
    assert.equal(b.verificar().concluida, true);
    // Com "qualquer", a resposta final também é refeita uma vez, até o limite, e depois passa.
    assert.equal(r.ultimoTexto, CONCLUIDO);
    assert.deepEqual(b.intervencoes().map((l) => [l.motivo, l.novaComChamada]), [['qualquer', true], ['qualquer', true], ['qualquer', false]]);
    assert.equal(soTexto(b.trafego().at(-1).corpoPedido.messages).length, 0);
  } finally {
    await b.fechar();
  }
});

test('a extensão não muda o pedido: o primeiro pedido do Pi limpo é igual com e sem ela', opcoesDeTeste, async () => {
  const semExtensao = await montar({ roteiro: { modelo: 'eco', texto: 'ok' }, passos: 1 });
  let primeiroSem;
  try {
    const r = await semExtensao.motor.enviar(semExtensao.prompt);
    assert.equal(r.encerramento, 'assentou', r.erro ?? '');
    primeiroSem = semExtensao.trafego()[0].corpoPedido;
  } finally {
    await semExtensao.fechar();
  }
  const comExtensao = await montar({ roteiro: { modelo: 'eco', texto: 'ok' }, pastaTarefa: semExtensao.pastaTarefa, retomada: { modo: 'obrigar' } });
  try {
    const r = await comExtensao.motor.enviar(semExtensao.prompt);
    assert.equal(r.encerramento, 'assentou', r.erro ?? '');
    const primeiroCom = comExtensao.trafego()[0].corpoPedido;
    const eventos = fs.readFileSync(path.join(comExtensao.pastaRegistro, 'pi-eventos-1.jsonl'), 'utf8');
    assert.equal(fs.existsSync(path.join(comExtensao.pastaRegistro, 'pi-stderr-1.txt')), false, 'a extensão carregou sem erro');
    assert.ok(eventos.length > 0);
    assert.deepEqual(primeiroCom.tools.map((t) => t.function.name), FERRAMENTAS_PADRAO);
    assert.deepEqual(primeiroCom.tools, primeiroSem.tools);
    assert.equal(textoDe(primeiroCom.messages[0]), textoDe(primeiroSem.messages[0]));
    assert.deepEqual(primeiroCom, primeiroSem);
    assert.deepEqual(comExtensao.intervencoes(), [], '"ok" não é anúncio');
    assert.ok(fs.existsSync(EXTENSAO_RETOMADA));
  } finally {
    await comExtensao.fechar();
  }
});

// ---------------------------------------------------------------------------------------------------------
// Cenários de contrato. Onde o LEIA-ME promete, o teste prende a promessa. Onde ele não promete, o nome do
// teste diz "hoje" e o teste registra o que a extensão e o Pi fazem.

const PEDIDO = 'Siga as instruções.';
const chamar = (nome, argumentos) => ({ texto: '', chamadas: [{ nome, argumentos }] });
const falar = (texto) => ({ texto, chamadas: [] });
const LER = chamar('read', { path: 'LEIA.md' });
const comEscolha = (trafego) => trafego.map((p, i) => (Object.hasOwn(p.corpoPedido, 'tool_choice') ? i : -1)).filter((i) => i >= 0);
const esperar = (ms) => new Promise((resolver) => setTimeout(resolver, ms));

// Uma pasta de tarefa só com LEIA.md, para os roteiros do modelo `fixo`.
function pastaSimples() {
  const raiz = fs.mkdtempSync(path.join(os.tmpdir(), 'retomada-pi-'));
  temporarias.push(raiz);
  const pastaTarefa = path.join(raiz, 'tarefa');
  fs.mkdirSync(pastaTarefa);
  fs.writeFileSync(path.join(pastaTarefa, 'LEIA.md'), 'Arquivo da tarefa.\n');
  return pastaTarefa;
}

const montarFixo = (respostas, retomada, opcoes = {}) => montar({ roteiro: { modelo: 'fixo', respostas }, pastaTarefa: pastaSimples(), retomada, opcoes });

// Os eventos de um processo do Pi, do arquivo que o motor grava.
function eventosDe(b, n = 1) {
  return fs.readFileSync(path.join(b.pastaRegistro, `pi-eventos-${n}.jsonl`), 'utf8').split('\n').filter((l) => l.trim() !== '').map((l) => JSON.parse(l));
}

test('cenário 1, encerramento legítimo: a resposta final sem chamada encerra o turno, sem pedido a mais e sem tool_choice, e chega inteira ao usuário', opcoesDeTeste, async () => {
  const finais = [
    'Tarefa concluída. O arquivo pedido está em saida/a.txt.',
    'O arquivo pedido está gravado em saida/a.txt. Qualquer coisa, é só pedir.',
  ];
  for (const final of finais) {
    const b = await montarFixo([LER, chamar('write', { path: 'saida/a.txt', content: 'feito' }), falar(final)], { modo: 'obrigar' });
    try {
      const r = await b.motor.enviar(PEDIDO);
      assert.equal(r.encerramento, 'assentou', r.erro ?? '');
      assert.equal(r.ultimoTexto, final);
      assert.equal(r.respostas.at(-1).finishReason, 'stop');
      const trafego = b.trafego();
      assert.equal(trafego.length, 3, final);
      assert.deepEqual(comEscolha(trafego), []);
      assert.deepEqual(b.intervencoes(), []);
      for (const p of trafego) assert.deepEqual(doUsuario(p.corpoPedido.messages), [PEDIDO]);
      assert.equal(fs.readFileSync(path.join(b.pastaTarefa, 'saida', 'a.txt'), 'utf8'), 'feito');
    } finally {
      await b.fechar();
    }
  }
});

test('cenário 1, fecho de disponibilidade: a última frase que só avisa que espera pelo usuário encerra o turno, sem pedido refeito, e o texto chega inteiro', opcoesDeTeste, async () => {
  const fechos = [
    'O arquivo pedido está gravado em saida/a.txt. Vou ficar à disposição para ajustes.',
    'The file is written to saida/a.txt. Let me know if you need anything else.',
  ];
  for (const fecho of fechos) {
    const b = await montarFixo([LER, chamar('write', { path: 'saida/a.txt', content: 'feito' }), ...Array(6).fill(falar(fecho))], { modo: 'obrigar' });
    try {
      const r = await b.motor.enviar(PEDIDO);
      assert.equal(r.encerramento, 'assentou', r.erro ?? '');
      assert.equal(r.ultimoTexto, fecho);
      const trafego = b.trafego();
      assert.equal(trafego.length, 3, fecho);
      assert.deepEqual(comEscolha(trafego), []);
      assert.deepEqual(b.intervencoes(), []);
      assert.equal(r.respostas.filter((x) => x.texto === fecho).length, 1);
      assert.equal(eventosDe(b).filter((e) => e.type === 'tool_execution_start').length, 2);
    } finally {
      await b.fechar();
    }
  }
});

test('cenário 1, limite: o fecho cuja última frase anuncia uma ação é tratado como parada, refeito até o limite, e no modo obrigar o pedido refeito leva tool_choice', opcoesDeTeste, async () => {
  const fecho = 'O arquivo pedido está gravado em saida/a.txt. Vou revisar o texto mais tarde.';
  const b = await montarFixo([LER, chamar('write', { path: 'saida/a.txt', content: 'feito' }), ...Array(6).fill(falar(fecho))], { modo: 'obrigar', tentativas: 1 });
  try {
    const r = await b.motor.enviar(PEDIDO);
    assert.equal(r.encerramento, 'assentou', r.erro ?? '');
    // O usuário recebe o fecho, depois de um pedido a mais.
    assert.equal(r.ultimoTexto, fecho);
    const trafego = b.trafego();
    assert.equal(trafego.length, 4);
    assert.deepEqual(comEscolha(trafego), [3]);
    const { tool_choice: escolha, ...semEscolha } = trafego[3].corpoPedido;
    assert.equal(escolha, 'required');
    assert.deepEqual(semEscolha, trafego[2].corpoPedido);
    assert.deepEqual(b.intervencoes().map((l) => [l.tentativa, l.motivo, l.novaComChamada]), [[1, 'verbo-de-intencao', false]]);
  } finally {
    await b.fechar();
  }
});

test('cenário 2, pedido de esclarecimento: a pergunta encerra o turno sem pedido refeito e sem tool_choice, e a resposta do usuário segue a conversa com a pergunta no histórico', opcoesDeTeste, async () => {
  const pergunta = 'Vou gravar o resultado em seguida. Qual formato você prefere, JSON ou texto?';
  const b = await montarFixo([LER, falar(pergunta), chamar('write', { path: 'saida/r.json', content: '{}' }), falar(CONCLUIDO)], { modo: 'obrigar' });
  try {
    const r1 = await b.motor.enviar(PEDIDO);
    assert.equal(r1.encerramento, 'assentou', r1.erro ?? '');
    assert.equal(r1.ultimoTexto, pergunta);
    assert.equal(b.trafego().length, 2);
    assert.equal(fs.existsSync(path.join(b.pastaTarefa, 'saida')), false, 'nenhuma ferramenta rodou depois da pergunta');
    const r2 = await b.motor.enviar('Em JSON.');
    assert.equal(r2.encerramento, 'assentou', r2.erro ?? '');
    assert.equal(r2.ultimoTexto, CONCLUIDO);
    const trafego = b.trafego();
    assert.equal(trafego.length, 4);
    assert.deepEqual(comEscolha(trafego), []);
    assert.deepEqual(b.intervencoes(), []);
    const terceiro = trafego[2].corpoPedido.messages;
    assert.deepEqual(soTexto(terceiro).map(textoDe), [pergunta]);
    assert.deepEqual(doUsuario(terceiro), [PEDIDO, 'Em JSON.']);
    assert.equal(fs.readFileSync(path.join(b.pastaTarefa, 'saida', 'r.json'), 'utf8'), '{}');
  } finally {
    await b.fechar();
  }
});

test('cenário 2, pergunta seguida de anúncio: nos modos refazer e obrigar o turno encerra na pergunta, nada roda antes de o usuário responder, e a pergunta segue no histórico', opcoesDeTeste, async () => {
  const pergunta = 'Qual formato você prefere para o resultado, JSON ou texto?\n\nAssim que você responder, vou gravar o arquivo.';
  for (const modo of ['refazer', 'obrigar']) {
    const b = await montarFixo([LER, falar(pergunta), chamar('write', { path: 'saida/r.txt', content: 'em texto' }), falar(CONCLUIDO)], { modo });
    try {
      const r1 = await b.motor.enviar(PEDIDO);
      assert.equal(r1.encerramento, 'assentou', r1.erro ?? '');
      assert.equal(r1.ultimoTexto, pergunta, modo);
      assert.equal(b.trafego().length, 2, modo);
      assert.deepEqual(comEscolha(b.trafego()), []);
      assert.deepEqual(b.intervencoes(), []);
      assert.equal(fs.existsSync(path.join(b.pastaTarefa, 'saida')), false, 'nenhuma ferramenta rodou depois da pergunta');
      assert.equal(eventosDe(b).filter((e) => e.type === 'tool_execution_start').length, 1);

      const r2 = await b.motor.enviar('Em texto.');
      assert.equal(r2.encerramento, 'assentou', r2.erro ?? '');
      assert.equal(r2.ultimoTexto, CONCLUIDO);
      const trafego = b.trafego();
      assert.equal(trafego.length, 4, modo);
      assert.deepEqual(comEscolha(trafego), []);
      assert.deepEqual(b.intervencoes(), []);
      // O pedido que leva a resposta do usuário tem a pergunta no histórico.
      const terceiro = trafego[2].corpoPedido.messages;
      assert.deepEqual(soTexto(terceiro).map(textoDe), [pergunta]);
      assert.deepEqual(doUsuario(terceiro), [PEDIDO, 'Em texto.']);
      assert.equal(fs.readFileSync(path.join(b.pastaTarefa, 'saida', 'r.txt'), 'utf8'), 'em texto');
    } finally {
      await b.fechar();
    }
  }
});

test('cenário 3, limite de repetição: com o modelo parando sempre, saem o pedido da parada e mais três, o usuário recebe a última parada, e a conta recomeça na mensagem seguinte', opcoesDeTeste, async () => {
  const b = await montarFixo([LER, ...Array(12).fill(falar(ANUNCIO))], { modo: 'refazer' });
  try {
    const r1 = await b.motor.enviar(PEDIDO);
    assert.equal(r1.encerramento, 'assentou', r1.erro ?? '');
    assert.equal(r1.ultimoTexto, ANUNCIO);
    let trafego = b.trafego();
    // A leitura, a parada e três pedidos refeitos, todos com o corpo do pedido que deu a parada.
    assert.equal(trafego.length, 5);
    for (const i of [2, 3, 4]) assert.deepEqual(trafego[i].corpoPedido, trafego[1].corpoPedido);
    assert.equal(r1.respostas.filter((x) => x.texto === ANUNCIO).length, 4);
    assert.deepEqual(b.intervencoes().map((l) => [l.tentativa, l.novaComChamada, l.novaFinishReason]), [[1, false, 'stop'], [2, false, 'stop'], [3, false, 'stop']]);

    const r2 = await b.motor.enviar(CONTINUE);
    assert.equal(r2.encerramento, 'assentou', r2.erro ?? '');
    assert.equal(r2.ultimoTexto, ANUNCIO);
    trafego = b.trafego();
    // Processo novo: a parada que passou do limite está no histórico uma vez só, e saem de novo um pedido e mais três.
    assert.equal(trafego.length, 9);
    for (const i of [5, 6, 7, 8]) {
      assert.deepEqual(soTexto(trafego[i].corpoPedido.messages).map(textoDe), [ANUNCIO]);
      assert.deepEqual(doUsuario(trafego[i].corpoPedido.messages), [PEDIDO, CONTINUE]);
    }
    assert.deepEqual(b.intervencoes().map((l) => l.tentativa), [1, 2, 3, 1, 2, 3]);
    assert.deepEqual(comEscolha(trafego), []);
  } finally {
    await b.fechar();
  }
});

test('cenário 3, modo obrigar com um modelo que não obedece ao tool_choice: cada pedido refeito leva o campo, e no limite a parada passa', opcoesDeTeste, async () => {
  const b = await montarFixo([LER, ...Array(6).fill(falar(ANUNCIO))], { modo: 'obrigar', tentativas: 2 });
  try {
    const r = await b.motor.enviar(PEDIDO);
    assert.equal(r.encerramento, 'assentou', r.erro ?? '');
    assert.equal(r.ultimoTexto, ANUNCIO);
    const trafego = b.trafego();
    assert.equal(trafego.length, 4);
    assert.deepEqual(comEscolha(trafego), [2, 3]);
    assert.deepEqual(b.intervencoes().map((l) => [l.tentativa, l.novaComChamada]), [[1, false], [2, false]]);
  } finally {
    await b.fechar();
  }
});

test('cenário 4, efeito duplicado: com uma parada refeita depois de cada passo, cada chamada roda uma vez e cada resultado aparece uma vez no histórico', opcoesDeTeste, async () => {
  const b = await montar({ roteiro: { modelo: 'cadeia', teimosia: { vezesPorPasso: 1 } }, passos: 3, retomada: { modo: 'refazer' } });
  try {
    const r = await b.motor.enviar(b.prompt);
    assert.equal(r.encerramento, 'assentou', r.erro ?? '');
    assert.equal(b.verificar().concluida, true);
    const trafego = b.trafego();
    assert.equal(b.intervencoes().length, 3);
    assert.equal(trafego.filter(ehParada).length, 3);
    // As chamadas que o modelo fez, pelo tráfego: INICIO, 3 leituras, 3 gravações e o FIM.
    const feitas = r.respostas.flatMap((x) => x.chamadas);
    assert.equal(feitas.length, 8);
    assert.equal(new Set(feitas.map((c) => c.id)).size, 8);
    // Cada chamada começou e terminou uma vez só no Pi.
    const eventos = eventosDe(b);
    for (const tipo of ['tool_execution_start', 'tool_execution_end']) {
      const ids = eventos.filter((e) => e.type === tipo).map((e) => e.toolCallId);
      assert.deepEqual([...ids].sort(), feitas.map((c) => c.id).sort(), tipo);
    }
    // Nenhum arquivo foi gravado duas vezes.
    const gravados = feitas.filter((c) => c.nome === 'write').map((c) => JSON.parse(c.argumentos).path);
    assert.equal(new Set(gravados).size, gravados.length);
    assert.equal(gravados.length, 4);
    // No último pedido, cada chamada e cada resultado aparecem uma vez, e os dois conjuntos são o mesmo.
    const ultimo = trafego.at(-1).corpoPedido.messages;
    const idsDasChamadas = ultimo.flatMap((m) => (m.role === 'assistant' ? (m.tool_calls ?? []).map((c) => c.id) : []));
    const idsDosResultados = ultimo.filter((m) => m.role === 'tool').map((m) => m.tool_call_id);
    assert.equal(idsDasChamadas.length, 8);
    assert.deepEqual(idsDosResultados, idsDasChamadas);
    assert.equal(new Set(idsDasChamadas).size, 8);
    // Em todo pedido refeito, o histórico é o mesmo do pedido que parou: nenhum resultado a mais.
    for (const [i, p] of trafego.entries()) {
      if (ehParada(p)) assert.deepEqual(trafego[i + 1].corpoPedido.messages, p.corpoPedido.messages);
    }
  } finally {
    await b.fechar();
  }
});

test('cenário 5, cancelamento: com o motor fechado durante o pedido refeito, nenhum pedido a mais sai, nenhuma ferramenta roda e a parada descartada continua fora da sessão', opcoesDeTeste, async () => {
  // O quinto pedido é o refeito depois da parada. O servidor segura a resposta dele.
  const roteiro = { modelo: 'cadeia', desvios: [{ depoisDoPasso: 1, fazer: 'anunciar-e-parar' }, { noPedido: 5, fazer: 'silencio', ms: 6000 }] };
  const b = await montar({ roteiro, passos: 2, retomada: { modo: 'refazer' } });
  try {
    const envio = b.motor.enviar(b.prompt);
    const limite = Date.now() + 90000;
    while (b.servidor.pedidos.length < 5 && Date.now() < limite) await esperar(50);
    assert.equal(b.servidor.pedidos.length, 5, 'o pedido refeito chegou ao servidor');
    assert.deepEqual(b.servidor.pedidos[4].corpo, b.servidor.pedidos[3].corpo);
    await esperar(200);
    await b.motor.fechar();
    const r = await envio;
    assert.equal(r.encerramento, 'erro');
    assert.equal(r.ultimoTexto, ANUNCIO);
    // Passado o tempo em que o servidor responderia, nada mais saiu e nada mais foi gravado.
    await esperar(7000);
    assert.equal(b.servidor.pedidos.length, 5);
    assert.equal(b.verificar().certos, 1);
    assert.equal(eventosDe(b).filter((e) => e.type === 'tool_execution_start').length, 3);
    // O processo foi encerrado à força com a intervenção pendente: a linha dela não é gravada.
    assert.deepEqual(b.intervencoes(), []);
    // A entrada que tira a parada do contexto já estava gravada na sessão.
    const sessoes = path.join(b.pastaRegistro, 'pi-sessoes');
    const arquivos = fs.readdirSync(sessoes, { recursive: true }).map((nome) => path.join(sessoes, String(nome))).filter((arquivo) => fs.statSync(arquivo).isFile());
    assert.equal(arquivos.length, 1);
    assert.equal((fs.readFileSync(arquivos[0], 'utf8').match(/"type":\s*"context_edit"/g) ?? []).length, 1);
    await assert.rejects(b.motor.enviar(CONTINUE), /fechado/);
  } finally {
    await b.fechar();
  }
});

test('cenário 6, desligar: sem a opção retomada, e com a extensão carregada e o arquivo-sinal ausente, o tráfego inteiro é igual', opcoesDeTeste, async () => {
  const roteiro = () => ({ modelo: 'cadeia', desvios: [{ depoisDoPasso: 1, fazer: 'anunciar-e-parar' }] });
  const rodar = async (b, prompt) => {
    const r1 = await b.motor.enviar(prompt);
    assert.equal(r1.encerramento, 'assentou', r1.erro ?? '');
    // Sem intervenção, a parada encerra o turno e chega ao usuário.
    assert.equal(r1.ultimoTexto, ANUNCIO);
    const r2 = await b.motor.enviar(CONTINUE);
    assert.equal(r2.encerramento, 'assentou', r2.erro ?? '');
    assert.equal(r2.ultimoTexto, CONCLUIDO);
    return b.trafego().map((p) => ({ caminho: p.caminho, corpo: p.corpoPedido }));
  };
  const sem = await montar({ roteiro: roteiro(), passos: 2, semente: 11 });
  let semExtensao;
  try {
    assert.equal(sem.motor.arquivoRetomada, null);
    semExtensao = await rodar(sem, sem.prompt);
    assert.equal(sem.verificar().concluida, true);
    assert.equal(fs.existsSync(path.join(sem.pastaRegistro, 'retomada.jsonl')), false);
  } finally {
    await sem.fechar();
  }
  // A mesma tarefa de novo, no mesmo caminho, com a extensão carregada e desligada pelo sinal que não existe.
  fs.rmSync(sem.pastaTarefa, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  fs.mkdirSync(sem.pastaTarefa);
  const { prompt } = gerarT1({ pasta: sem.pastaTarefa, semente: 11, passos: 2 });
  assert.equal(prompt, sem.prompt);
  const com = await montar({ roteiro: roteiro(), pastaTarefa: sem.pastaTarefa, retomada: { modo: 'obrigar', gatilho: 'qualquer', sinal: path.join(sem.raiz, 'sinal-que-nao-existe') } });
  try {
    const desligada = await rodar(com, prompt);
    // INICIO, leitura, gravação e a parada; depois a mensagem de continuar, leitura, gravação, o FIM e a resposta final.
    assert.equal(desligada.length, 8);
    assert.deepEqual(desligada, semExtensao);
    assert.deepEqual(com.intervencoes(), []);
    assert.equal(verificarT1({ pasta: sem.pastaTarefa, gabarito: sem.gabarito }).concluida, true);
    assert.equal(fs.existsSync(path.join(com.pastaRegistro, 'pi-stderr-1.txt')), false, 'a extensão carregou sem erro');
  } finally {
    await com.fechar();
  }
});

test('cenário 8, chamada escrita no texto e chamada de verdade em seguida: o texto é tratado como parada, o pedido é refeito e a ferramenta roda uma vez', opcoesDeTeste, async () => {
  const roteiro = { modelo: 'cadeia', desvios: [{ depoisDoPasso: 1, fazer: 'anunciar-e-parar' }, { noPedido: 5, fazer: 'chamada-em-texto' }] };
  const b = await montar({ roteiro, passos: 2, retomada: { modo: 'obrigar' } });
  try {
    const r = await b.motor.enviar(b.prompt);
    assert.equal(r.encerramento, 'assentou', r.erro ?? '');
    assert.equal(r.ultimoTexto, CONCLUIDO);
    assert.equal(b.verificar().concluida, true);
    const trafego = b.trafego();
    // O anúncio no pedido 4, a chamada escrita no pedido 5 e a chamada de verdade no pedido 6.
    assert.equal(respostaGravada(trafego[3]).texto, ANUNCIO);
    const emTexto = respostaGravada(trafego[4]);
    assert.deepEqual([emTexto.chamadas, emTexto.fim], [0, 'stop']);
    assert.match(emTexto.texto, /^<tool_call>\n\{.*\}\n<\/tool_call>$/s);
    assert.equal(respostaGravada(trafego[5]).chamadas, 1);
    assert.deepEqual(comEscolha(trafego), [4, 5]);
    // Os dois pedidos refeitos têm o corpo do pedido que deu a parada, mais o tool_choice.
    for (const i of [4, 5]) {
      const { tool_choice: escolha, ...semEscolha } = trafego[i].corpoPedido;
      assert.equal(escolha, 'required');
      assert.deepEqual(semEscolha, trafego[3].corpoPedido);
    }
    assert.deepEqual(
      b.intervencoes().map((l) => [l.tentativa, l.motivo, l.novaComChamada, l.novaFinishReason]),
      [[1, 'termina-em-dois-pontos', false, 'stop'], [2, 'chamada-em-texto', true, 'toolUse']],
    );
    assert.equal(b.intervencoes()[1].texto, emTexto.texto);
    // O anúncio e a chamada escrita ficam fora de todos os pedidos, e só há a mensagem inicial do usuário.
    for (const p of trafego) {
      assert.equal(JSON.stringify(p.corpoPedido.messages).includes('<tool_call>'), false);
      assert.equal(soTexto(p.corpoPedido.messages).length, 0);
      assert.deepEqual(doUsuario(p.corpoPedido.messages), [b.prompt]);
    }
    // Cada chamada de verdade começou uma vez no Pi, e a escrita no texto não rodou.
    const feitas = r.respostas.flatMap((x) => x.chamadas);
    const inicios = eventosDe(b).filter((e) => e.type === 'tool_execution_start').map((e) => e.toolCallId);
    assert.deepEqual([...inicios].sort(), feitas.map((c) => c.id).sort());
    assert.equal(new Set(inicios).size, inicios.length);
    const pedida = JSON.parse(emTexto.texto.split('\n')[1]);
    assert.equal(feitas.filter((c) => c.nome === pedida.name && c.argumentos === JSON.stringify(pedida.arguments)).length, 1);
  } finally {
    await b.fechar();
  }
});

test('cenário 8, chamada escrita no texto repetida: saem os pedidos do limite, nada roda e o usuário recebe a última resposta', opcoesDeTeste, async () => {
  const escrita = '<tool_call>\n{"name":"write","arguments":{"path":"saida/a.txt","content":"feito"}}\n</tool_call>';
  const b = await montarFixo([LER, falar(ANUNCIO), ...Array(8).fill(falar(escrita))], { modo: 'obrigar' });
  try {
    const r = await b.motor.enviar(PEDIDO);
    assert.equal(r.encerramento, 'assentou', r.erro ?? '');
    assert.equal(r.ultimoTexto, escrita);
    const trafego = b.trafego();
    // A leitura, o anúncio e três pedidos refeitos, cada um com tool_choice.
    assert.equal(trafego.length, 5);
    assert.deepEqual(comEscolha(trafego), [2, 3, 4]);
    for (const i of [2, 3, 4]) assert.deepEqual(trafego[i].corpoPedido.messages, trafego[1].corpoPedido.messages);
    assert.deepEqual(
      b.intervencoes().map((l) => [l.tentativa, l.motivo, l.novaComChamada]),
      [[1, 'termina-em-dois-pontos', false], [2, 'chamada-em-texto', false], [3, 'chamada-em-texto', false]],
    );
    assert.equal(eventosDe(b).filter((e) => e.type === 'tool_execution_start').length, 1);
    assert.equal(fs.existsSync(path.join(b.pastaTarefa, 'saida')), false);

    // Na mensagem seguinte a conta recomeça, e a última chamada escrita está no histórico uma vez.
    const r2 = await b.motor.enviar(CONTINUE);
    assert.equal(r2.encerramento, 'assentou', r2.erro ?? '');
    const depois = b.trafego();
    assert.equal(depois.length, 9);
    assert.deepEqual(soTexto(depois[5].corpoPedido.messages).map(textoDe), [escrita]);
    assert.deepEqual(comEscolha(depois), [2, 3, 4, 6, 7, 8]);
    assert.deepEqual(b.intervencoes().map((l) => l.tentativa), [1, 2, 3, 1, 2, 3]);
  } finally {
    await b.fechar();
  }
});

test('cenário 8, hoje: no pedido refeito com tool_choice "required", a chamada com argumentos nulos volta ao modelo como erro, a chamada certa roda uma vez e o turno segue', opcoesDeTeste, async (t) => {
  const respostas = [
    LER,
    falar(ANUNCIO),
    { texto: '', chamadas: [{ nome: 'read', argumentos: 'null' }, { nome: 'read', argumentos: { path: 'LEIA.md' } }] },
    falar(CONCLUIDO),
  ];
  const b = await montarFixo(respostas, { modo: 'obrigar' });
  try {
    const r = await b.motor.enviar(PEDIDO);
    assert.equal(r.encerramento, 'assentou', r.erro ?? '');
    assert.equal(r.ultimoTexto, CONCLUIDO);
    const trafego = b.trafego();
    assert.equal(trafego.length, 4);
    assert.deepEqual(comEscolha(trafego), [2]);
    assert.deepEqual(b.intervencoes().map((l) => [l.modo, l.tentativa, l.novaComChamada, l.novaFinishReason]), [['obrigar', 1, true, 'toolUse']]);
    // No fio, os argumentos da primeira chamada são o texto "null".
    assert.match(trafego[2].pedacos.map((p) => p.texto).join(''), /"arguments":"null"/);
    // As duas chamadas da resposta voltam no pedido seguinte, cada uma com o resultado dela, uma vez.
    const ultimo = trafego[3].corpoPedido.messages;
    const duas = ultimo.filter((m) => m.role === 'assistant').at(-1).tool_calls;
    assert.equal(duas.length, 2);
    const resultados = ultimo.filter((m) => m.role === 'tool');
    assert.equal(resultados.length, 3);
    assert.deepEqual(resultados.slice(1).map((m) => m.tool_call_id), duas.map((c) => c.id));
    t.diagnostic(`argumentos nulos no histórico: ${JSON.stringify(duas[0].function.arguments)}; resultado: ${JSON.stringify(textoDe(resultados[1]).slice(0, 200))}`);
    // O Pi devolve a chamada ao modelo com um objeto vazio no lugar dos argumentos nulos, e o erro diz o que veio.
    assert.equal(duas[0].function.arguments, '{}');
    assert.match(textoDe(resultados[1]), /^Invalid arguments for tool "read"/);
    assert.equal(textoDe(resultados[1]).includes('Arquivo da tarefa.'), false);
    assert.ok(textoDe(resultados[2]).includes('Arquivo da tarefa.'));
    // O Pi marca o resultado da chamada com argumentos nulos como erro, e o da certa não.
    const fins = eventosDe(b).filter((e) => e.type === 'tool_execution_end');
    assert.deepEqual(fins.map((e) => e.isError), [false, true, false]);
    assert.equal(ultimo.some((m) => JSON.stringify(m).includes(ANUNCIO)), false);
  } finally {
    await b.fechar();
  }
});
