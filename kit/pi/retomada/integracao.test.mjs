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
