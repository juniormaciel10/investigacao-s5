// Falta de progresso diante da retomada, com o Pi de verdade contra o servidor falso: o modelo que só anuncia
// e o modelo que alterna uma chamada inútil com um anúncio. Com os limites do turno nos padrões, a extensão
// para de refazer esse ciclo. Com os dois desligados, quem o encerra é o teto de pedidos do teste.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  motivoParaPular, VERSAO, limparTemporarias, montarFixo, montarRpc, LER, ANUNCIO, PEDIDO, falar, comEscolha, rodaram, doUsuario, soTexto, textoDe,
} from './apoio-de-teste.mjs';
import { ehIntervencao } from './gatilho.mjs';

const opcoesDeTeste = { skip: motivoParaPular, timeout: 240000 };
const MODOS = ['obrigar', 'refazer'];
const CONTINUE = 'Continue de onde parou até concluir a tarefa.';
test.after(limparTemporarias);

const linhas = (b) => b.intervencoes().map((l) => [l.tentativa, l.motivo, l.novaComChamada, l.novaFinishReason]);

test('hoje, modelo que só anuncia: saem o pedido da parada e mais três, o turno encerra com a parada, e a conta recomeça na mensagem seguinte (processo novo)', opcoesDeTeste, async (t) => {
  for (const modo of MODOS) {
    const b = await montarFixo([LER, ...Array(12).fill(falar(ANUNCIO))], { modo });
    try {
      const r1 = await b.motor.enviar(PEDIDO);
      const primeiro = { modo, encerramento: r1.encerramento, ultimoTexto: r1.ultimoTexto, pedidos: b.trafego().length, comToolChoice: comEscolha(b.trafego()), rodaram: rodaram(b.eventos()).map((e) => e.toolName), intervencoes: linhas(b) };
      const r2 = await b.motor.enviar(CONTINUE);
      const trafego = b.trafego();
      const segundo = { encerramento: r2.encerramento, ultimoTexto: r2.ultimoTexto, pedidos: trafego.length, comToolChoice: comEscolha(trafego), rodaram: rodaram(b.eventos(2)).map((e) => e.toolName), intervencoes: linhas(b) };
      t.diagnostic(`Pi ${VERSAO} ${modo}: ${JSON.stringify({ primeiro, segundo })}`);
      assert.deepEqual(
        { encerramento: primeiro.encerramento, ultimoTexto: primeiro.ultimoTexto, pedidos: primeiro.pedidos, comToolChoice: primeiro.comToolChoice, rodaram: primeiro.rodaram },
        { encerramento: 'assentou', ultimoTexto: ANUNCIO, pedidos: 5, comToolChoice: modo === 'obrigar' ? [2, 3, 4] : [], rodaram: ['read'] },
      );
      assert.deepEqual(primeiro.intervencoes, [1, 2, 3].map((n) => [n, 'termina-em-dois-pontos', false, 'stop']));
      assert.deepEqual(
        { encerramento: segundo.encerramento, ultimoTexto: segundo.ultimoTexto, pedidos: segundo.pedidos, comToolChoice: segundo.comToolChoice, rodaram: segundo.rodaram },
        { encerramento: 'assentou', ultimoTexto: ANUNCIO, pedidos: 9, comToolChoice: modo === 'obrigar' ? [2, 3, 4, 6, 7, 8] : [], rodaram: [] },
      );
      assert.deepEqual(segundo.intervencoes.map((l) => l[0]), [1, 2, 3, 1, 2, 3]);
      // No último pedido só a parada que passou do limite no primeiro turno está no histórico.
      assert.deepEqual(soTexto(trafego.at(-1).corpoPedido.messages).map(textoDe), [ANUNCIO]);
      assert.deepEqual(doUsuario(trafego.at(-1).corpoPedido.messages), [PEDIDO, CONTINUE]);
    } finally {
      await b.fechar();
    }
  }
});

test('hoje, modelo que só anuncia, no mesmo processo do Pi (modo rpc): a conta recomeça na mensagem seguinte do usuário', opcoesDeTeste, async (t) => {
  for (const modo of MODOS) {
    const b = await montarRpc({ roteiro: { modelo: 'fixo', respostas: [LER, ...Array(12).fill(falar(ANUNCIO))] }, retomada: { modo } });
    try {
      const r1 = await b.comando({ type: 'prompt', message: PEDIDO });
      assert.equal(r1.success, true, JSON.stringify(r1));
      await b.ateEvento((e) => e.type === 'agent_settled');
      const depoisDoPrimeiro = b.eventos.length;
      const pedidos1 = b.trafego().length;
      const r2 = await b.comando({ type: 'prompt', message: CONTINUE });
      assert.equal(r2.success, true, JSON.stringify(r2));
      await b.ateEvento((e) => e.type === 'agent_settled', 60000, depoisDoPrimeiro);
      const trafego = b.trafego();
      const medida = { modo, pedidosDoPrimeiro: pedidos1, pedidos: trafego.length, comToolChoice: comEscolha(trafego), rodaram: rodaram(b.eventos).map((e) => e.toolName), intervencoes: linhas(b) };
      t.diagnostic(`Pi ${VERSAO} ${JSON.stringify(medida)}`);
      assert.deepEqual(
        { pedidosDoPrimeiro: medida.pedidosDoPrimeiro, pedidos: medida.pedidos, comToolChoice: medida.comToolChoice, rodaram: medida.rodaram },
        { pedidosDoPrimeiro: 5, pedidos: 9, comToolChoice: modo === 'obrigar' ? [2, 3, 4, 6, 7, 8] : [], rodaram: ['read'] },
      );
      assert.deepEqual(medida.intervencoes.map((l) => l[0]), [1, 2, 3, 1, 2, 3]);
    } finally {
      await b.fechar();
    }
  }
});

// O modelo alterna: uma chamada que não avança a tarefa (lê de novo o mesmo arquivo) e um anúncio.
// A cada anúncio a extensão refaz o pedido; a resposta nova traz a chamada e zera a conta de tentativas.
const TETO_DO_TESTE = 30;
const ciclos = new Map();
function rodarCiclo(modo) {
  if (!ciclos.has(modo)) {
    ciclos.set(modo, (async () => {
      const b = await montarFixo([LER, falar(ANUNCIO)], { modo, repetidas: 0, tetoDoTurno: 0 }, { opcoes: { tetoPedidos: TETO_DO_TESTE } });
      try {
        const r = await b.motor.enviar(PEDIDO);
        const trafego = b.trafego();
        const medida = {
          modo, encerramento: r.encerramento, erro: r.erro, respostasNoMotor: r.respostas.length, pedidos: trafego.length,
          comToolChoice: comEscolha(trafego).length, rodaram: rodaram(b.eventos()).length,
          intervencoes: b.intervencoes().length, tentativas: [...new Set(b.intervencoes().map((l) => l.tentativa))],
          anunciosNoUltimoPedido: soTexto(trafego.at(-1).corpoPedido.messages).length,
          resultadosNoUltimoPedido: trafego.at(-1).corpoPedido.messages.filter((m) => m.role === 'tool').length,
        };
        return medida;
      } finally {
        await b.fechar();
      }
    })());
  }
  return ciclos.get(modo);
}

for (const modo of MODOS) {
  test(`${modo}, chamada inútil e anúncio em ciclo, com os dois limites do turno desligados: toda intervenção é a tentativa 1, o ciclo segue até o teto de ${TETO_DO_TESTE} pedidos do teste, e quem para é o teste`, opcoesDeTeste, async (t) => {
    const m = await rodarCiclo(modo);
    t.diagnostic(`Pi ${VERSAO} ${JSON.stringify(m)}`);
    assert.equal(m.encerramento, 'teto', m.erro ?? '');
    // O motor só encerra o Pi numa resposta com chamada: a de número 30 é um anúncio, e a 31 traz a chamada.
    assert.equal(m.respostasNoMotor, TETO_DO_TESTE + 1);
    // Entre a resposta 31 e o encerramento do processo, o pedido seguinte pode ou não ter saído.
    assert.ok(m.pedidos === TETO_DO_TESTE + 1 || m.pedidos === TETO_DO_TESTE + 2, `pedidos ao servidor: ${m.pedidos}`);
    assert.equal(m.intervencoes, 15);
    assert.equal(m.rodaram, 16);
    assert.ok(m.pedidos >= TETO_DO_TESTE, `pedidos ao servidor: ${m.pedidos}`);
    // Metade dos pedidos são refeitos depois de um anúncio; no modo obrigar cada um leva tool_choice.
    assert.ok(m.intervencoes >= TETO_DO_TESTE / 2 - 1, `intervenções: ${m.intervencoes}`);
    assert.deepEqual(m.tentativas, [1]);
    // A intervenção em curso quando o teste encerra o Pi não chega a ser gravada no registro.
    if (modo === 'obrigar') assert.ok(m.comToolChoice === m.intervencoes || m.comToolChoice === m.intervencoes + 1, `com tool_choice: ${m.comToolChoice}`);
    else assert.equal(m.comToolChoice, 0);
    assert.ok(m.rodaram >= TETO_DO_TESTE / 2 - 1, `chamadas que rodaram: ${m.rodaram}`);
    // Nenhum anúncio fica no contexto: o modelo não vê que já anunciou a mesma coisa.
    assert.equal(m.anunciosNoUltimoPedido, 0);
  });
}

// Uma execução do ciclo com a configuração dada; devolve o que os testes dos limites conferem.
async function cicloCom(retomada) {
  const b = await montarFixo([LER, falar(ANUNCIO)], retomada, { opcoes: { tetoPedidos: TETO_DO_TESTE } });
  try {
    const r = await b.motor.enviar(PEDIDO);
    const trafego = b.trafego();
    const linhasDoRegistro = b.intervencoes();
    return {
      encerramento: r.encerramento, ultimoTexto: r.ultimoTexto, pedidos: trafego.length, comToolChoice: comEscolha(trafego).length,
      rodaram: rodaram(b.eventos()).length, intervencoes: linhasDoRegistro.filter(ehIntervencao).map((l) => l.tentativa),
      saidas: linhasDoRegistro.filter((l) => !ehIntervencao(l)).map((l) => [l.agiu, l.limite, l.noTurno, l.iguais, l.texto]),
    };
  } finally {
    await b.fechar();
  }
}

for (const modo of MODOS) {
  test(`${modo}, chamada inútil e anúncio em ciclo, com os limites nos padrões: depois de três vezes o mesmo par de chamada e anúncio a extensão para de refazer, o anúncio chega à pessoa e a saída fica no registro`, opcoesDeTeste, async (t) => {
    const m = await cicloCom({ modo });
    t.diagnostic(`Pi ${VERSAO} ${JSON.stringify(m)}`);
    // Pedidos: a leitura, e quatro vezes o anúncio; depois de cada um dos três primeiros, o pedido refeito com a mesma leitura.
    assert.deepEqual(m, {
      encerramento: 'assentou', ultimoTexto: ANUNCIO, pedidos: 8, comToolChoice: modo === 'obrigar' ? 3 : 0,
      rodaram: 4, intervencoes: [1, 1, 1], saidas: [[false, 'texto-repetido', 3, 3, ANUNCIO]],
    });
  });

  test(`${modo}, chamada inútil e anúncio em ciclo, só com o teto do turno: depois de dez intervenções a extensão para de refazer, o anúncio chega à pessoa e a saída fica no registro`, opcoesDeTeste, async (t) => {
    const m = await cicloCom({ modo, repetidas: 0 });
    t.diagnostic(`Pi ${VERSAO} ${JSON.stringify(m)}`);
    // Pedidos: a leitura, e onze vezes o anúncio; depois de cada um dos dez primeiros, o pedido refeito com a mesma leitura.
    assert.deepEqual(m, {
      encerramento: 'assentou', ultimoTexto: ANUNCIO, pedidos: 22, comToolChoice: modo === 'obrigar' ? 10 : 0,
      rodaram: 11, intervencoes: Array(10).fill(1), saidas: [[false, 'teto-do-turno', 10, 10, ANUNCIO]],
    });
  });
}
