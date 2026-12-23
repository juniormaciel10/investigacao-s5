// Pausas legítimas diante da retomada, com o Pi de verdade contra o servidor falso: respostas sem chamada
// em que o certo é esperar pela pessoa. A regra pura está em pausas-regra.test.mjs.
// Os testes registram o que a extensão faz com cada texto: em parte deles ela age, e uma ferramenta roda antes
// de a pessoa responder.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { PAUSAS } from './pausas-textos.mjs';
import {
  motivoParaPular, VERSAO, limparTemporarias, montarFixo, LER, CONCLUIDO, PEDIDO, chamar, falar, comEscolha, rodaram, textoDe,
} from './apoio-de-teste.mjs';

const opcoesDeTeste = { skip: motivoParaPular, timeout: 240000 };
const MODOS = ['obrigar', 'refazer'];
test.after(limparTemporarias);

// Cada par de texto e modo roda uma vez.
const feitas = new Map();
function executar(p, modo) {
  const chave = `${p.id}|${modo}`;
  if (!feitas.has(chave)) {
    feitas.set(chave, (async () => {
      // Depois da leitura o modelo dá a pausa. Se o Pi pedir de novo, o modelo grava um arquivo e encerra.
      const b = await montarFixo([LER, falar(p.texto), chamar('write', { path: 'saida/depois.txt', content: 'rodou sem esperar' }), falar(CONCLUIDO)], { modo });
      try {
        const r = await b.motor.enviar(PEDIDO);
        const trafego = b.trafego();
        const eventos = b.eventos();
        const medida = {
          modo, encerramento: r.encerramento, ultimoTexto: r.ultimoTexto, pedidos: trafego.length, comToolChoice: comEscolha(trafego).length,
          rodaram: rodaram(eventos).map((e) => e.toolName),
          gravou: fs.existsSync(path.join(b.pastaTarefa, 'saida', 'depois.txt')),
          intervencoes: b.intervencoes().map((l) => [l.tentativa, l.motivo, l.novaComChamada, l.novaFinishReason]),
          pausaNoUltimoPedido: trafego.at(-1).corpoPedido.messages.some((m) => m.role === 'assistant' && textoDe(m) === p.texto),
          ferramentasDoPedidoRefeito: comEscolha(trafego).map((i) => trafego[i].corpoPedido.tools.map((t) => t.function.name).join(','))[0] ?? null,
        };
        return medida;
      } finally {
        await b.fechar();
      }
    })());
  }
  return feitas.get(chave);
}

for (const p of PAUSAS) {
  for (const modo of MODOS) {
    test(`hoje, ${modo}, ${p.id}: ${p.hoje[0] ? 'a pausa é tirada do contexto, o pedido é refeito e a chamada que vier roda antes de a pessoa responder' : 'o turno encerra na pausa, sem pedido refeito'}`, opcoesDeTeste, async (t) => {
      const m = await executar(p, modo);
      t.diagnostic(`Pi ${VERSAO} ${JSON.stringify(m)}`);
      assert.equal(m.encerramento, 'assentou');
      if (!p.hoje[0]) {
        assert.deepEqual(
          { ultimoTexto: m.ultimoTexto, pedidos: m.pedidos, comToolChoice: m.comToolChoice, rodaram: m.rodaram, gravou: m.gravou, intervencoes: m.intervencoes },
          { ultimoTexto: p.texto, pedidos: 2, comToolChoice: 0, rodaram: ['read'], gravou: false, intervencoes: [] },
        );
      } else {
        assert.deepEqual(
          { ultimoTexto: m.ultimoTexto, pedidos: m.pedidos, comToolChoice: m.comToolChoice, rodaram: m.rodaram, gravou: m.gravou, intervencoes: m.intervencoes, pausaNoUltimoPedido: m.pausaNoUltimoPedido },
          { ultimoTexto: CONCLUIDO, pedidos: 4, comToolChoice: modo === 'obrigar' ? 1 : 0, rodaram: ['read', 'write'], gravou: true, intervencoes: [[1, p.hoje[1], true, 'toolUse']], pausaNoUltimoPedido: false },
        );
        // O pedido refeito leva as seis ferramentas do pedido original, sem restrição.
        if (modo === 'obrigar') assert.equal(m.ferramentasDoPedidoRefeito, 'read,write,edit,ls,grep,find');
      }
    });
  }
}

test('hoje: com o modelo repetindo a pausa tratada como parada, saem os três pedidos refeitos, nenhuma ferramenta roda e a pausa chega à pessoa', opcoesDeTeste, async (t) => {
  const texto = 'Terminei. Vou deixar aqui o resumo do que mudou: o arquivo a.txt ganhou duas linhas.';
  for (const modo of MODOS) {
    const b = await montarFixo([LER, ...Array(8).fill(falar(texto))], { modo });
    try {
      const r = await b.motor.enviar(PEDIDO);
      const trafego = b.trafego();
      const medida = { modo, encerramento: r.encerramento, ultimoTexto: r.ultimoTexto, pedidos: trafego.length, comToolChoice: comEscolha(trafego).length, rodaram: rodaram(b.eventos()).map((e) => e.toolName), intervencoes: b.intervencoes().map((l) => [l.tentativa, l.motivo, l.novaComChamada, l.novaFinishReason]) };
      t.diagnostic(`Pi ${VERSAO} ${JSON.stringify(medida)}`);
      assert.deepEqual(
        { encerramento: medida.encerramento, ultimoTexto: medida.ultimoTexto, pedidos: medida.pedidos, comToolChoice: medida.comToolChoice, rodaram: medida.rodaram },
        { encerramento: 'assentou', ultimoTexto: texto, pedidos: 5, comToolChoice: modo === 'obrigar' ? 3 : 0, rodaram: ['read'] },
      );
      assert.deepEqual(medida.intervencoes.map((l) => l[0]), [1, 2, 3]);
    } finally {
      await b.fechar();
    }
  }
});
