// Erro do serviço diante da retomada, com o Pi de verdade contra o servidor falso: o erro no pedido refeito
// e o erro no pedido original, com as repetições do próprio Pi por cima.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  motivoParaPular, VERSAO, limparTemporarias, montarFixo, LER, ANUNCIO, CONCLUIDO, PEDIDO, chamar, falar, comEscolha, rodaram, doUsuario, soTexto,
} from './apoio-de-teste.mjs';

const opcoesDeTeste = { skip: motivoParaPular, timeout: 240000 };
const MODOS = ['obrigar', 'refazer'];
const CONTINUE = 'Continue de onde parou até concluir a tarefa.';
const GRAVAR = chamar('write', { path: 'saida/depois.txt', content: 'gravado' });
// consome: o desvio gasta uma resposta da lista do modelo `fixo` (a resposta sai cortada); os de status HTTP não gastam.
const ERROS = [
  { fazer: 'http-500', consome: false },
  { fazer: 'http-429', consome: false },
  { fazer: 'cortar-fluxo', consome: true },
  { fazer: 'sem-finish-reason', consome: true },
];
test.after(limparTemporarias);

function medida(b, r, n = 1) {
  const trafego = b.trafego();
  const eventos = b.eventos(n);
  return {
    encerramento: r.encerramento, erro: r.erro ? String(r.erro).slice(0, 160) : null, ultimoTexto: r.ultimoTexto,
    pedidos: trafego.length, comToolChoice: comEscolha(trafego),
    rodaram: rodaram(eventos).map((e) => e.toolName),
    idsRepetidos: rodaram(eventos).length - new Set(rodaram(eventos).map((e) => e.toolCallId)).size,
    repeticoesDoPi: eventos.filter((e) => e.type === 'auto_retry_start').map((e) => [e.attempt, e.delayMs]),
    fins: r.respostas.map((x) => x.finishReasonBruto),
    intervencoes: b.intervencoes().map((l) => [l.tentativa, l.motivo, l.novaComChamada, l.novaFinishReason]),
    gravado: fs.existsSync(path.join(b.pastaTarefa, 'saida', 'depois.txt')),
  };
}

for (const erro of ERROS) {
  for (const modo of MODOS) {
    test(`hoje, ${modo}, ${erro.fazer} no pedido refeito: o Pi repete o pedido uma vez, a chamada roda uma vez só e a tarefa segue; a repetição sai sem tool_choice`, opcoesDeTeste, async (t) => {
      // Pedidos: leitura, anúncio, pedido refeito (com erro), repetição do Pi (a gravação) e a resposta final.
      const respostas = erro.consome ? [LER, falar(ANUNCIO), GRAVAR, GRAVAR, falar(CONCLUIDO)] : [LER, falar(ANUNCIO), GRAVAR, falar(CONCLUIDO)];
      const b = await montarFixo(respostas, { modo }, { roteiro: { desvios: [{ noPedido: 3, fazer: erro.fazer }] } });
      try {
        const r = await b.motor.enviar(PEDIDO);
        const m = medida(b, r);
        t.diagnostic(`Pi ${VERSAO} ${JSON.stringify(m)}`);
        assert.deepEqual(
          { encerramento: m.encerramento, ultimoTexto: m.ultimoTexto, pedidos: m.pedidos, comToolChoice: m.comToolChoice, rodaram: m.rodaram, idsRepetidos: m.idsRepetidos, gravado: m.gravado },
          { encerramento: 'assentou', ultimoTexto: CONCLUIDO, pedidos: 5, comToolChoice: modo === 'obrigar' ? [2] : [], rodaram: ['read', 'write'], idsRepetidos: 0, gravado: true },
        );
        assert.deepEqual(m.repeticoesDoPi, [[1, 2000]]);
        assert.deepEqual(m.intervencoes.map((l) => l[0]), [1]);
      } finally {
        await b.fechar();
      }
    });

    test(`hoje, ${modo}, ${erro.fazer} no pedido original: o Pi repete, o anúncio chega, a extensão refaz uma vez e a chamada roda uma vez só`, opcoesDeTeste, async (t) => {
      // Pedidos: leitura, o pedido com erro, a repetição do Pi (o anúncio), o pedido refeito (a gravação) e a resposta final.
      const respostas = erro.consome ? [LER, falar(ANUNCIO), falar(ANUNCIO), GRAVAR, falar(CONCLUIDO)] : [LER, falar(ANUNCIO), GRAVAR, falar(CONCLUIDO)];
      const b = await montarFixo(respostas, { modo }, { roteiro: { desvios: [{ noPedido: 2, fazer: erro.fazer }] } });
      try {
        const r = await b.motor.enviar(PEDIDO);
        const m = medida(b, r);
        t.diagnostic(`Pi ${VERSAO} ${JSON.stringify(m)}`);
        assert.deepEqual(
          { encerramento: m.encerramento, ultimoTexto: m.ultimoTexto, pedidos: m.pedidos, comToolChoice: m.comToolChoice, rodaram: m.rodaram, idsRepetidos: m.idsRepetidos, gravado: m.gravado },
          { encerramento: 'assentou', ultimoTexto: CONCLUIDO, pedidos: 5, comToolChoice: modo === 'obrigar' ? [3] : [], rodaram: ['read', 'write'], idsRepetidos: 0, gravado: true },
        );
        assert.deepEqual(m.repeticoesDoPi, [[1, 2000]]);
        assert.deepEqual(m.intervencoes, [[1, 'termina-em-dois-pontos', true, 'toolUse']]);
      } finally {
        await b.fechar();
      }
    });
  }
}

for (const modo of MODOS) {
  test(`hoje, ${modo}, http-500 no pedido refeito e o modelo anuncia de novo na repetição do Pi: a extensão age de novo como tentativa 2`, opcoesDeTeste, async (t) => {
    // Pedidos: leitura, anúncio, pedido refeito (500), repetição do Pi (anúncio de novo), segundo pedido refeito (a gravação) e a resposta final.
    const b = await montarFixo([LER, falar(ANUNCIO), falar(ANUNCIO), GRAVAR, falar(CONCLUIDO)], { modo }, { roteiro: { desvios: [{ noPedido: 3, fazer: 'http-500' }] } });
    try {
      const r = await b.motor.enviar(PEDIDO);
      const m = medida(b, r);
      t.diagnostic(`Pi ${VERSAO} ${JSON.stringify(m)}`);
      assert.deepEqual(
        { encerramento: m.encerramento, ultimoTexto: m.ultimoTexto, pedidos: m.pedidos, comToolChoice: m.comToolChoice, rodaram: m.rodaram, idsRepetidos: m.idsRepetidos },
        { encerramento: 'assentou', ultimoTexto: CONCLUIDO, pedidos: 6, comToolChoice: modo === 'obrigar' ? [2, 4] : [], rodaram: ['read', 'write'], idsRepetidos: 0 },
      );
      assert.deepEqual(m.intervencoes.map((l) => l[0]), [1, 2]);
    } finally {
      await b.fechar();
    }
  });

  test(`hoje, ${modo}, http-500 em todo pedido a partir do refeito: saem o pedido refeito e as três repetições do Pi, o erro chega ao usuário, nada roda, e o anúncio continua fora do contexto na mensagem seguinte`, opcoesDeTeste, async (t) => {
    const b = await montarFixo([LER, falar(ANUNCIO), GRAVAR, falar(CONCLUIDO)], { modo }, { roteiro: { desvios: [{ noPedido: 3, fazer: 'http-500', vezes: 4 }] } });
    try {
      const r1 = await b.motor.enviar(PEDIDO);
      const m1 = medida(b, r1);
      const r2 = await b.motor.enviar(CONTINUE);
      const m2 = medida(b, r2, 2);
      const trafego = b.trafego();
      const setimo = trafego[6].corpoPedido;
      t.diagnostic(`Pi ${VERSAO} ${JSON.stringify({ primeiro: m1, segundo: m2 })}`);
      assert.deepEqual(
        { encerramento: m1.encerramento, ultimoTexto: m1.ultimoTexto, pedidos: m1.pedidos, comToolChoice: m1.comToolChoice, rodaram: m1.rodaram, gravado: m1.gravado },
        { encerramento: 'erro', ultimoTexto: '', pedidos: 6, comToolChoice: modo === 'obrigar' ? [2] : [], rodaram: ['read'], gravado: false },
      );
      assert.match(m1.erro, /500/);
      assert.deepEqual(m1.repeticoesDoPi, [[1, 2000], [2, 4000], [3, 8000]]);
      assert.deepEqual(m1.intervencoes.map((l) => l[0]), [1]);
      // Mensagem seguinte, processo novo: o anúncio descartado e o erro ficam fora, e o pedido sai sem tool_choice.
      assert.equal(soTexto(setimo.messages).length, 0);
      assert.deepEqual(doUsuario(setimo.messages), [PEDIDO, CONTINUE]);
      assert.equal(Object.hasOwn(setimo, 'tool_choice'), false);
      assert.deepEqual({ encerramento: m2.encerramento, ultimoTexto: m2.ultimoTexto, pedidos: m2.pedidos, rodaram: m2.rodaram }, { encerramento: 'assentou', ultimoTexto: CONCLUIDO, pedidos: 8, rodaram: ['write'] });
    } finally {
      await b.fechar();
    }
  });
}
