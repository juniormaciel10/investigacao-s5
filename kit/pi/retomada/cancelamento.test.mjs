// Interrupção pelo usuário diante da retomada, com o Pi de verdade contra o servidor falso.
// O modo json do Pi, que o motor do kit usa, não tem comando de interromper: ali só dá para encerrar o processo.
// Estes testes usam o modo rpc, que aceita o comando `abort`, o mesmo que uma interface manda quando a pessoa interrompe.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  motivoParaPular, VERSAO, limparTemporarias, montarRpc, LER, ANUNCIO, CONCLUIDO, PEDIDO, chamar, falar, rodaram, esperar, soTexto, textoDe, doUsuario,
} from './apoio-de-teste.mjs';

const opcoesDeTeste = { skip: motivoParaPular, timeout: 240000 };
const MODOS = ['obrigar', 'refazer'];
const GRAVAR = chamar('write', { path: 'saida/depois.txt', content: 'gravado' });
const LONGO = `Li o arquivo da tarefa e já sei o que falta fazer nesta etapa do trabalho. ${ANUNCIO}`;
test.after(limparTemporarias);

const pedidosDeModelo = (b) => b.servidor.pedidos.filter((p) => p.metodo === 'POST').length;
async function atePedidos(b, n, prazoMs = 60000) {
  const limite = Date.now() + prazoMs;
  while (pedidosDeModelo(b) < n && Date.now() < limite) await esperar(25);
  assert.ok(pedidosDeModelo(b) >= n, `o pedido ${n} chegou ao servidor. Saída de erro do Pi: ${b.erros().slice(-300)}`);
}

function estado(b) {
  const assistentes = b.eventos.filter((e) => e.type === 'message_end' && e.message?.role === 'assistant');
  return {
    pedidosNoServidor: pedidosDeModelo(b),
    comToolChoice: b.servidor.pedidos.filter((p) => p.metodo === 'POST').map((p, i) => (Object.hasOwn(p.corpo ?? {}, 'tool_choice') ? i : -1)).filter((i) => i >= 0),
    rodaram: rodaram(b.eventos).map((e) => e.toolName),
    gravado: fs.existsSync(path.join(b.pastaTarefa, 'saida', 'depois.txt')),
    fins: assistentes.map((e) => e.message.stopReason),
    assentou: b.eventos.filter((e) => e.type === 'agent_settled').map((e) => e.aborted),
    fimDeTurno: b.eventos.filter((e) => e.type === 'turn_end').length,
    intervencoes: b.intervencoes().map((l) => [l.tentativa, l.motivo, l.novaComChamada, l.novaFinishReason]),
    edicoesNaSessao: ((b.sessao() ?? '').match(/"type":\s*"context_edit"/g) ?? []).length,
  };
}

// Manda a mensagem seguinte do usuário no mesmo processo e devolve o corpo do primeiro pedido que ela causa.
async function mensagemSeguinte(b, texto) {
  const antes = pedidosDeModelo(b);
  const desde = b.eventos.length;
  const resposta = await b.comando({ type: 'prompt', message: texto });
  assert.equal(resposta.success, true, JSON.stringify(resposta));
  await b.ateEvento((e) => e.type === 'agent_settled', 60000, desde);
  const corpo = b.servidor.pedidos.filter((p) => p.metodo === 'POST')[antes].corpo;
  return {
    comToolChoice: Object.hasOwn(corpo, 'tool_choice'),
    usuario: doUsuario(corpo.messages),
    textosDoAssistente: soTexto(corpo.messages).map(textoDe),
  };
}

for (const modo of MODOS) {
  test(`${modo}, interrupção enquanto a resposta com o anúncio chega: a extensão não age, nenhum pedido novo sai e nenhuma ferramenta roda`, opcoesDeTeste, async (t) => {
    const b = await montarRpc({ roteiro: { modelo: 'fixo', respostas: [LER, falar(LONGO), GRAVAR, falar(CONCLUIDO)], atrasoEntrePedacosMs: 250 }, retomada: { modo } });
    try {
      assert.equal((await b.comando({ type: 'prompt', message: PEDIDO })).success, true);
      await atePedidos(b, 2);
      await esperar(700);
      const resposta = await b.comando({ type: 'abort' });
      assert.equal(resposta.success, true, JSON.stringify(resposta));
      const naHora = estado(b);
      await esperar(4000);
      const depois = estado(b);
      const seguinte = await mensagemSeguinte(b, 'Pode seguir.');
      t.diagnostic(`Pi ${VERSAO} ${JSON.stringify({ depois, seguinte })}`);
      assert.deepEqual(
        { pedidosNoServidor: depois.pedidosNoServidor, comToolChoice: depois.comToolChoice, rodaram: depois.rodaram, gravado: depois.gravado, intervencoes: depois.intervencoes, edicoesNaSessao: depois.edicoesNaSessao },
        { pedidosNoServidor: 2, comToolChoice: [], rodaram: ['read'], gravado: false, intervencoes: [], edicoesNaSessao: 0 },
      );
      assert.equal(depois.fins.at(-1), 'aborted');
      assert.deepEqual(depois.assentou, [true]);
      // A mensagem seguinte sai sem tool_choice e sem a resposta interrompida.
      assert.deepEqual({ comToolChoice: seguinte.comToolChoice, usuario: seguinte.usuario, textosDoAssistente: seguinte.textosDoAssistente }, { comToolChoice: false, usuario: [PEDIDO, 'Pode seguir.'], textosDoAssistente: [] });
    } finally {
      await b.fechar();
    }
  });

  test(`${modo}, interrupção enquanto o pedido refeito chega: nenhuma tentativa nova sai, nenhuma ferramenta roda, e o anúncio descartado continua fora do contexto na mensagem seguinte`, opcoesDeTeste, async (t) => {
    // O terceiro pedido é o refeito depois do anúncio. O servidor segura a resposta dele.
    const roteiro = { modelo: 'fixo', respostas: [LER, falar(ANUNCIO), GRAVAR, falar(CONCLUIDO)], desvios: [{ noPedido: 3, fazer: 'silencio', ms: 5000 }] };
    const b = await montarRpc({ roteiro, retomada: { modo } });
    try {
      assert.equal((await b.comando({ type: 'prompt', message: PEDIDO })).success, true);
      await atePedidos(b, 3);
      await esperar(300);
      const resposta = await b.comando({ type: 'abort' });
      assert.equal(resposta.success, true, JSON.stringify(resposta));
      // Passado o tempo em que o servidor responderia, nada mais saiu e nada foi gravado.
      await esperar(7000);
      const depois = estado(b);
      const seguinte = await mensagemSeguinte(b, 'Pode seguir.');
      const noFim = estado(b);
      t.diagnostic(`Pi ${VERSAO} ${JSON.stringify({ depois, seguinte, noFim })}`);
      assert.deepEqual(
        { pedidosNoServidor: depois.pedidosNoServidor, comToolChoice: depois.comToolChoice, rodaram: depois.rodaram, gravado: depois.gravado, edicoesNaSessao: depois.edicoesNaSessao },
        { pedidosNoServidor: 3, comToolChoice: modo === 'obrigar' ? [2] : [], rodaram: ['read'], gravado: false, edicoesNaSessao: 1 },
      );
      assert.equal(depois.fins.at(-1), 'aborted');
      assert.deepEqual(depois.assentou, [true]);
      assert.deepEqual(depois.intervencoes.map((l) => l[0]), [1]);
      // A pessoa viu o anúncio na tela, mas ele não volta ao modelo: o pedido seguinte não o traz.
      assert.deepEqual({ comToolChoice: seguinte.comToolChoice, usuario: seguinte.usuario, textosDoAssistente: seguinte.textosDoAssistente }, { comToolChoice: false, usuario: [PEDIDO, 'Pode seguir.'], textosDoAssistente: [] });
    } finally {
      await b.fechar();
    }
  });

  test(`${modo}, interrupção mandada no instante em que o anúncio termina de chegar: depois da resposta do comando nenhum pedido novo sai e nenhuma ferramenta roda`, opcoesDeTeste, async (t) => {
    // Todo pedido espera 400 ms antes do primeiro byte: se o pedido refeito sair, ele ainda está sem resposta quando a interrupção chega.
    const roteiro = { modelo: 'fixo', respostas: [LER, falar(ANUNCIO), GRAVAR, falar(CONCLUIDO)], atrasoMs: 400 };
    const b = await montarRpc({ roteiro, retomada: { modo } });
    try {
      assert.equal((await b.comando({ type: 'prompt', message: PEDIDO })).success, true);
      await b.ateEvento((e) => e.type === 'message_end' && e.message?.role === 'assistant' && e.message.stopReason === 'stop');
      const resposta = await b.comando({ type: 'abort' });
      assert.equal(resposta.success, true, JSON.stringify(resposta));
      const naHora = estado(b);
      await esperar(4000);
      const depois = estado(b);
      t.diagnostic(`Pi ${VERSAO} ${JSON.stringify({ naHora, depois })}`);
      assert.equal(depois.pedidosNoServidor, naHora.pedidosNoServidor, 'nenhum pedido depois da resposta do comando');
      assert.ok(depois.pedidosNoServidor <= 3, `pedidos: ${depois.pedidosNoServidor}`);
      assert.deepEqual({ rodaram: depois.rodaram, gravado: depois.gravado }, { rodaram: ['read'], gravado: false });
      assert.deepEqual(depois.assentou, [true]);
    } finally {
      await b.fechar();
    }
  });
}
