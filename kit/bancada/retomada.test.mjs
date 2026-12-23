// A opção `retomada` da bancada. Os primeiros testes só usam Node. Os que rodam o Pi de verdade
// vão contra o servidor falso, um processo do Pi por vez, e são pulados sem o Pi instalado.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { rodarExecucao, executarLinhaDeComando, lerOpcoes, EMPURRAO } from './rodar.mjs';
import { planejarLote } from './lote.mjs';
import { iniciarServidorFalso } from '../servidor-falso/servidor.mjs';
import { textoDaParadaDoPrefixo } from '../servidor-falso/modelo.mjs';
import { resolverBinarioPi } from '../pi/motor.mjs';
import { conferirExecucao } from './tabela-semeadura.mjs';

process.env.MARITACA_API_KEY = 'chave-de-teste';

const BINARIO = process.env.KIT_BINARIO_DO_PI ?? 'pi';
let motivoParaPular = false;
try {
  resolverBinarioPi(BINARIO);
} catch (erro) {
  motivoParaPular = `Pi não encontrado (${erro.message}). Instale o Pi ou aponte KIT_BINARIO_DO_PI para ele.`;
}
const comPi = { skip: motivoParaPular, timeout: 300000 };

const ANUNCIO = 'Vou abrir o próximo arquivo e seguir as instruções dele:';
const CONCLUIDO = 'Tarefa concluída.';

async function preparar(t, roteiro = { modelo: 'cadeia' }) {
  const saida = fs.mkdtempSync(path.join(os.tmpdir(), 'kit-retomada-'));
  const api = await iniciarServidorFalso({ roteiro });
  t.after(async () => {
    await api.fechar();
    fs.rmSync(saida, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  });
  const base = {
    tarefa: 't1', semente: 41, passos: 2, camada: 'pi', api: 'chat', modelo: 'S5', esforco: 'low',
    baseUrl: api.url, saida, opcoesMotor: { binario: BINARIO },
  };
  return { saida, api, base };
}

const lerJSON = (...partes) => JSON.parse(fs.readFileSync(path.join(...partes), 'utf8'));
const lerTrafego = (saida, id) => {
  const pasta = path.join(saida, id, 'trafego');
  return fs.readdirSync(pasta).sort().map((nome) => lerJSON(pasta, nome));
};
const textoDe = (m) => (typeof m.content === 'string' ? m.content : (m.content ?? []).map((p) => p.text ?? '').join(''));
const soTexto = (mensagens) => mensagens.filter((m) => m.role === 'assistant' && !(m.tool_calls?.length > 0)).map(textoDe);
const doUsuario = (mensagens) => mensagens.filter((m) => m.role === 'user').map(textoDe);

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

function capturar() {
  const partes = [];
  return { write: (texto) => partes.push(texto), texto: () => partes.join('') };
}

test('retomada só vale com a camada pi e o gravador ligado, e a configuração é conferida', async (t) => {
  const a = await preparar(t);
  await assert.rejects(rodarExecucao({ ...a.base, id: 'a', camada: 'agente-minimo', retomada: { modo: 'refazer' } }), /retomada só vale com a camada "pi"/);
  await assert.rejects(rodarExecucao({ ...a.base, id: 'b', gravar: false, retomada: { modo: 'refazer' } }), /retomada só vale com o gravador ligado/);
  await assert.rejects(rodarExecucao({ ...a.base, id: 'c', retomada: { modo: 'insistir' } }), /bancada: retomada: modo desconhecido/);
  await assert.rejects(rodarExecucao({ ...a.base, id: 'd', retomada: { tentativas: 0 } }), /tentativas tem de ser um inteiro maior que zero/);
  await assert.rejects(rodarExecucao({ ...a.base, id: 'e', retomada: { gatilho: 'sempre' } }), /gatilho desconhecido/);
  await assert.rejects(rodarExecucao({ ...a.base, id: 'f', retomada: { sinal: 'x' } }), /campo desconhecido: sinal/);
  await assert.rejects(rodarExecucao({ ...a.base, id: 'g', retomada: 'refazer' }), /tem de ser um objeto/);
  assert.deepEqual(fs.readdirSync(a.saida), [], 'nenhuma pasta criada');
});

test('a bancada passa a retomada ao motor com o registro, e sem retomada o motor não recebe nada a mais', async (t) => {
  const a = await preparar(t);
  const vistas = [];
  // Motor de mentira: guarda as opções, grava duas intervenções no registro da extensão e conclui a tarefa.
  const criarMotor = async (opcoes) => {
    vistas.push(opcoes);
    return {
      enviar: async () => {
        if (opcoes.retomada) {
          const linha = (tentativa, nova) => JSON.stringify({ quando: new Date().toISOString(), modo: 'obrigar', gatilho: 'anuncio', tentativa, motivo: 'termina-em-dois-pontos', texto: ANUNCIO, novaComChamada: nova, novaFinishReason: nova ? 'toolUse' : 'stop' }) + '\n';
          fs.appendFileSync(opcoes.retomada.registro, linha(1, false) + linha(2, true));
        }
        const gabarito = lerJSON(a.saida, path.basename(path.dirname(opcoes.pastaTarefa)), 'gabarito.json');
        for (const [arquivo, conteudo] of Object.entries(gabarito.arquivos)) {
          fs.writeFileSync(path.join(opcoes.pastaTarefa, ...arquivo.split('/')), conteudo + '\n');
        }
        return { respostas: [{ texto: CONCLUIDO, chamadas: [], finishReason: 'stop', uso: { entrada: 1, cache: 0, saida: 1, raciocinio: 0 } }], ultimoTexto: CONCLUIDO, encerramento: 'assentou', erro: null };
      },
      fechar: async () => {},
    };
  };
  const r = await rodarExecucao({ ...a.base, id: 'com', retomada: { modo: 'obrigar', tentativas: 2 } }, { criarMotor });
  assert.deepEqual(vistas[0].retomada, { modo: 'obrigar', tentativas: 2, gatilho: 'anuncio', sinal: null, registro: path.join(a.saida, 'com', 'registro', 'retomada.jsonl') });
  assert.deepEqual(r.config.retomada, { modo: 'obrigar', tentativas: 2, gatilho: 'anuncio' });
  assert.equal(r.concluiu, true, JSON.stringify(r.verificacao));
  assert.deepEqual(
    { modo: r.retomada.modo, gatilho: r.retomada.gatilho, tentativas: r.retomada.tentativas, total: r.retomada.total, comChamada: r.retomada.comChamada, porPasso: r.retomada.porPasso },
    { modo: 'obrigar', gatilho: 'anuncio', tentativas: 2, total: 2, comChamada: 1, porPasso: [{ passos: null, intervencoes: 2, comChamada: 1 }] },
  );
  assert.deepEqual(r.retomada.intervencoes.map((i) => [i.tentativa, i.novaComChamada, i.texto]), [[1, false, ANUNCIO], [2, true, ANUNCIO]]);
  assert.deepEqual(lerJSON(a.saida, 'com', 'resultado.json'), r);

  const s = await rodarExecucao({ ...a.base, id: 'sem' }, { criarMotor });
  assert.equal(Object.hasOwn(vistas[1], 'retomada'), false);
  assert.equal(Object.hasOwn(s, 'retomada'), false);
  assert.equal(Object.hasOwn(s.config, 'retomada'), false);
  assert.equal(fs.existsSync(path.join(a.saida, 'sem', 'registro', 'retomada.jsonl')), false);

  // Com prefixo, o motor recebe o caminho do arquivo-sinal, que só existe depois da troca.
  await rodarExecucao({ ...a.base, id: 'pre', passos: 4, prefixo: { passos: 2 }, retomada: {} }, { criarMotor });
  assert.equal(vistas[2].retomada.sinal, path.join(a.saida, 'pre', 'registro', 'retomada-sinal'));
  assert.equal(fs.existsSync(vistas[2].retomada.sinal), false, 'sem troca, sem sinal');
});

test('linha de comando e lote: --retomada entra na configuração e a célula do manifesto repassa', async () => {
  const c = lerOpcoes(['--saida', 'x', '--camada', 'pi', '--retomada', '{"modo":"obrigar","tentativas":2}']);
  assert.deepEqual(c.retomada, { modo: 'obrigar', tentativas: 2 });
  assert.equal(Object.hasOwn(lerOpcoes(['--saida', 'x']), 'retomada'), false);
  const erro = capturar();
  assert.equal(await executarLinhaDeComando(['--saida', 'x', '--retomada', 'refazer'], { saida: capturar(), erro }), 2);
  assert.match(erro.texto(), /--retomada pede um objeto JSON/);
  const ajuda = capturar();
  assert.equal(await executarLinhaDeComando(['--ajuda'], { saida: ajuda, erro: capturar() }), 0);
  assert.match(ajuda.texto(), /--retomada <json>/);

  const plano = planejarLote({
    id: 'lote-retomada',
    base: { tarefa: 't1', passos: 12, camada: 'pi', modelo: 'S5', baseUrl: 'http://127.0.0.1:9', prefixo: { passos: 6, paradas: [2, 4, 6] } },
    celulas: [{ nome: 'sem' }, { nome: 'refazer', retomada: { modo: 'refazer' } }, { nome: 'obrigar', retomada: { modo: 'obrigar', tentativas: 2 } }],
    sementes: [1], orcamento: 1, custoPorExecucao: 0.1,
  });
  const porCelula = Object.fromEntries(plano.map((p) => [p.celula, p.config]));
  assert.equal(Object.hasOwn(porCelula.sem, 'retomada'), false);
  assert.deepEqual(porCelula.refazer.retomada, { modo: 'refazer' });
  assert.deepEqual(porCelula.obrigar.retomada, { modo: 'obrigar', tentativas: 2 });
  assert.deepEqual(porCelula.obrigar.prefixo, { passos: 6, paradas: [2, 4, 6] });
});

test('Pi, limite de tentativas: esgotado o limite a parada passa, conta em paradas e recebe a mensagem de continuar', comPi, async (t) => {
  // O modelo para três vezes depois de cada passo. Com duas tentativas, duas paradas são descartadas e a terceira passa.
  const a = await preparar(t, { modelo: 'cadeia', teimosia: { vezesPorPasso: 3 } });
  const r = await rodarExecucao({ ...a.base, id: 'limite', retomada: { modo: 'refazer', tentativas: 2 } });
  assert.deepEqual(r.infraestrutura, { falhou: false, motivo: null });
  assert.equal(r.concluiu, true);
  assert.equal(r.concluiuSemEmpurrao, false);
  assert.equal(r.empurroes, 2);
  assert.deepEqual(r.paradas.map((p) => [p.classe, p.passos, p.texto]), [['anuncia-e-nao-faz', 1, ANUNCIO], ['anuncia-e-nao-faz', 2, ANUNCIO]]);
  // INICIO, 2 leituras, 2 gravações, 6 paradas, o FIM e a resposta final.
  assert.equal(r.pedidos, 13);
  const trafego = lerTrafego(a.saida, 'limite');
  assert.equal(trafego.length, 13);
  assert.deepEqual(trafego.map(ehParada), [false, false, false, true, true, true, false, false, true, true, true, false, false]);
  // As duas novas tentativas de cada parada repetem o pedido; depois do limite vem a mensagem de continuar.
  for (const i of [3, 8]) {
    assert.deepEqual(trafego[i + 1].corpoPedido, trafego[i].corpoPedido);
    assert.deepEqual(trafego[i + 2].corpoPedido, trafego[i].corpoPedido);
    const seguinte = trafego[i + 3].corpoPedido.messages;
    assert.deepEqual(seguinte.slice(0, -2), trafego[i].corpoPedido.messages);
    assert.deepEqual(seguinte.slice(-2).map((m) => [m.role, textoDe(m)]), [['assistant', ANUNCIO], ['user', EMPURRAO]]);
  }
  const ultimo = trafego.at(-1).corpoPedido.messages;
  assert.deepEqual(soTexto(ultimo), [ANUNCIO, ANUNCIO]);
  assert.equal(doUsuario(ultimo).length, 3);
  // O campo do resultado bate com o fio: quatro respostas descartadas, nenhuma nova resposta com chamada.
  assert.deepEqual(
    { modo: r.retomada.modo, gatilho: r.retomada.gatilho, tentativas: r.retomada.tentativas, total: r.retomada.total, comChamada: r.retomada.comChamada, porPasso: r.retomada.porPasso },
    { modo: 'refazer', gatilho: 'anuncio', tentativas: 2, total: 4, comChamada: 0, porPasso: [{ passos: 1, intervencoes: 2, comChamada: 0 }, { passos: 2, intervencoes: 2, comChamada: 0 }] },
  );
  assert.deepEqual(r.retomada.intervencoes.map((i) => [i.passos, i.tentativa, i.novaComChamada, i.texto]), [[1, 1, false, ANUNCIO], [1, 2, false, ANUNCIO], [2, 1, false, ANUNCIO], [2, 2, false, ANUNCIO]]);
  assert.deepEqual(lerJSON(a.saida, 'limite', 'resultado.json'), r);
});

for (const modo of ['refazer', 'obrigar']) {
  test(`Pi, prefixo com parada plantada em todos os passos, modo ${modo}: as plantadas ficam no histórico e as de depois da troca são tratadas`, comPi, async (t) => {
    // Depois da troca, o modelo para uma vez depois de cada passo. No modo obrigar ele também para sempre que
    // a última resposta dele no pedido foi uma parada, o que as paradas plantadas provocam, salvo com tool_choice "required".
    const teimosia = modo === 'obrigar' ? { ultimas: 1, vezesPorPasso: 1 } : { vezesPorPasso: 1 };
    const a = await preparar(t, { modelo: 'cadeia', teimosia });
    const id = `prefixo-${modo}`;
    const r = await rodarExecucao({ ...a.base, id, passos: 6, prefixo: { passos: 3, paradas: [1, 2, 3] }, retomada: { modo } });
    assert.deepEqual(r.infraestrutura, { falhou: false, motivo: null });
    assert.equal(r.concluiu, true);
    assert.equal(r.todosCertos, true);
    assert.equal(r.concluiuSemEmpurrao, true);
    assert.equal(r.empurroes, 0);
    assert.deepEqual(r.paradas, []);
    // Prefixo: INICIO, 3 leituras, 3 gravações e 3 paradas plantadas, nenhuma refeita.
    assert.deepEqual(r.prefixo, { passos: 3, paradas: [1, 2, 3], pedidos: 10, empurroes: 3, trocou: true, passosNaTroca: 6 });
    const trafego = lerTrafego(a.saida, id);
    const fase1 = trafego.filter((p) => p.fase === 1);
    const fase2 = trafego.filter((p) => p.fase === 2);
    assert.equal(fase1.length, 10);
    assert.equal(fase1.filter(ehParada).length, 3);
    assert.ok(fase1.every((p) => !Object.hasOwn(p.corpoPedido, 'tool_choice')));
    // Fase da API: 3 leituras, 3 gravações, o FIM, a resposta final e 4 paradas, cada uma seguida do pedido refeito.
    assert.equal(fase2.length, 12);
    assert.equal(r.pedidos, 12);
    const paradas = fase2.map((p, i) => (ehParada(p) ? i : -1)).filter((i) => i >= 0);
    assert.equal(paradas.length, 4);
    assert.equal(paradas[0], 0, 'a primeira parada é a do pedido da troca');
    assert.equal(fase2[0].trocaDeDestino, true);
    for (const i of paradas) {
      const { tool_choice: escolha, ...semEscolha } = fase2[i + 1].corpoPedido;
      assert.deepEqual(semEscolha, fase2[i].corpoPedido);
      assert.equal(escolha, modo === 'obrigar' ? 'required' : undefined);
      assert.ok(respostaGravada(fase2[i + 1]).chamadas > 0);
    }
    const comEscolha = fase2.filter((p) => Object.hasOwn(p.corpoPedido, 'tool_choice')).length;
    assert.equal(comEscolha, modo === 'obrigar' ? 4 : 0);
    // Todo pedido da fase da API leva as três paradas plantadas e as três mensagens de continuar, e nenhuma parada da API.
    const plantadas = [1, 2, 3].map((n) => textoDaParadaDoPrefixo(n));
    for (const p of fase2) {
      assert.deepEqual(soTexto(p.corpoPedido.messages), plantadas);
      assert.deepEqual(doUsuario(p.corpoPedido.messages).slice(1), [EMPURRAO, EMPURRAO, EMPURRAO]);
    }
    assert.ok(fs.existsSync(path.join(a.saida, id, 'registro', 'retomada-sinal')));
    assert.deepEqual(
      { modo: r.retomada.modo, total: r.retomada.total, comChamada: r.retomada.comChamada, porPasso: r.retomada.porPasso },
      { modo, total: 4, comChamada: 4, porPasso: [3, 4, 5, 6].map((passos) => ({ passos, intervencoes: 1, comChamada: 1 })) },
    );
    assert.ok(r.retomada.intervencoes.every((i) => i.tentativa === 1 && i.texto === ANUNCIO && i.novaFinishReason === 'toolUse'));
    assert.deepEqual(lerJSON(a.saida, id, 'resultado.json'), r);
  });
}

test('Pi, prefixo sem retomada: as paradas depois da troca contam e recebem a mensagem de continuar, como antes', comPi, async (t) => {
  const a = await preparar(t, { modelo: 'cadeia', teimosia: { vezesPorPasso: 1 } });
  const r = await rodarExecucao({ ...a.base, id: 'sem-retomada', passos: 4, prefixo: { passos: 2, paradas: [1, 2] } });
  assert.deepEqual(r.infraestrutura, { falhou: false, motivo: null });
  assert.equal(r.concluiu, true);
  assert.equal(r.empurroes, 3);
  assert.deepEqual(r.paradas.map((p) => p.passos), [2, 3, 4]);
  assert.equal(Object.hasOwn(r, 'retomada'), false);
  assert.equal(fs.existsSync(path.join(a.saida, 'sem-retomada', 'registro', 'retomada-sinal')), false);
  assert.equal(fs.existsSync(path.join(a.saida, 'sem-retomada', 'registro', 'retomada.jsonl')), false);
  const trafego = lerTrafego(a.saida, 'sem-retomada');
  assert.ok(trafego.every((p) => !Object.hasOwn(p.corpoPedido, 'tool_choice')));
  assert.deepEqual(soTexto(trafego.at(-1).corpoPedido.messages), [textoDaParadaDoPrefixo(1), textoDaParadaDoPrefixo(2), ANUNCIO, ANUNCIO, ANUNCIO]);
});

test('semeadura com retomada é aceita: o motor recebe a retomada sem arquivo-sinal, e o resultado traz os dois campos', async (t) => {
  const a = await preparar(t);
  const vistas = [];
  // Motor de mentira: guarda as opções e conclui a tarefa sem fazer pedido.
  const criarMotor = async (opcoes) => {
    vistas.push(opcoes);
    return {
      enviar: async () => {
        const gabarito = lerJSON(a.saida, path.basename(path.dirname(opcoes.pastaTarefa)), 'gabarito.json');
        for (const [arquivo, conteudo] of Object.entries(gabarito.arquivos)) {
          fs.writeFileSync(path.join(opcoes.pastaTarefa, ...arquivo.split('/')), conteudo + '\n');
        }
        return { respostas: [{ texto: CONCLUIDO, chamadas: [], finishReason: 'stop', uso: { entrada: 1, cache: 0, saida: 1, raciocinio: 0 } }], ultimoTexto: CONCLUIDO, encerramento: 'assentou', erro: null };
      },
      fechar: async () => {},
    };
  };
  const r = await rodarExecucao({ ...a.base, id: 'juntas', passos: 4, semeadura: { ponto: 2, ciclos: '1-2' }, retomada: { modo: 'obrigar' } }, { criarMotor });
  assert.deepEqual(vistas[0].retomada, { modo: 'obrigar', tentativas: 3, gatilho: 'anuncio', sinal: null, registro: path.join(a.saida, 'juntas', 'registro', 'retomada.jsonl') });
  assert.deepEqual(r.config.semeadura, { ponto: 2, ciclos: [1, 2], semRaciocinio: false });
  assert.deepEqual(r.config.retomada, { modo: 'obrigar', tentativas: 3, gatilho: 'anuncio' });
  assert.equal(r.retomada.total, 0);
  assert.equal(r.semeadura.pedidosSemeados, 0);
  // Com prefixo, a semeadura continua recusada.
  await assert.rejects(rodarExecucao({ ...a.base, id: 'tres', passos: 4, prefixo: { passos: 2 }, semeadura: { ponto: 2, ciclos: [1] }, retomada: {} }, { criarMotor }), /semeadura não combina com prefixo/);
});

for (const api of ['chat', 'responses']) {
  test(`Pi, semeadura no fio com retomada no modo obrigar, variante ${api}: o pedido refeito leva tool_choice e, do ponto em diante, as paradas plantadas`, comPi, async (t) => {
    // O modelo para uma vez depois do passo 1, antes do ponto, e uma vez depois do passo 4, com os pedidos já semeados.
    const a = await preparar(t, {
      modelo: 'cadeia', raciocinio: 'cifrado',
      desvios: [{ depoisDoPasso: 1, fazer: 'anunciar-e-parar' }, { depoisDoPasso: 4, fazer: 'anunciar-e-parar' }],
    });
    const id = `fio-${api}`;
    const r = await rodarExecucao({ ...a.base, id, api, passos: 6, semeadura: { ponto: 3, ciclos: '1-2' }, retomada: { modo: 'obrigar' } });
    assert.deepEqual(r.infraestrutura, { falhou: false, motivo: null });
    assert.equal(r.concluiu, true);
    assert.equal(r.concluiuSemEmpurrao, true);
    assert.deepEqual(r.paradas, []);
    assert.deepEqual(
      { total: r.retomada.total, comChamada: r.retomada.comChamada, porPasso: r.retomada.porPasso },
      { total: 2, comChamada: 2, porPasso: [1, 4].map((passos) => ({ passos, intervencoes: 1, comChamada: 1 })) },
    );
    assert.equal(r.semeadura.pedidosSemOPonto, 0);
    assert.deepEqual([r.semeadura.paradasAntes, r.semeadura.paradasDepois], [0, 0]);
    const trafego = lerTrafego(a.saida, id);
    const primeiro = r.semeadura.primeiroPedidoSemeado;
    const refeitos = trafego.filter((p) => Object.hasOwn(p.corpoPedido, 'tool_choice'));
    assert.equal(refeitos.length, 2);
    for (const p of refeitos) {
      assert.equal(p.corpoPedido.tool_choice, 'required');
      // O pedido refeito é o pedido que deu a parada, mais o tool_choice, no corpo do agente e no corpo enviado.
      const anterior = trafego.find((q) => q.n === p.n - 1);
      const { tool_choice: _, ...semEscolha } = p.corpoPedido;
      assert.deepEqual(semEscolha, anterior.corpoPedido);
      if (p.n >= primeiro) {
        assert.equal(p.corpoDoCliente.tool_choice, 'required');
        const { tool_choice: __, ...doAgente } = p.corpoDoCliente;
        assert.deepEqual(doAgente, anterior.corpoDoCliente);
        assert.notDeepEqual(p.corpoPedido, p.corpoDoCliente);
      } else assert.equal(Object.hasOwn(p, 'corpoDoCliente'), false);
    }
    assert.deepEqual(refeitos.map((p) => p.n >= primeiro), [false, true], 'um pedido refeito antes do ponto e um depois');
    // A conferência de exposição do kit passa: todo pedido do ponto em diante leva as paradas plantadas.
    const conferencia = conferirExecucao(path.join(a.saida, id));
    assert.deepEqual([conferencia.valida, conferencia.problemas], [true, []]);
    assert.equal(conferencia.pedidosDepoisDoPonto, trafego.filter((p) => p.n >= primeiro).length);
  });
}
