// A regra da retomada diante de pausas legítimas: respostas sem chamada em que o certo é esperar pela pessoa.
// Só funções puras: este arquivo não abre o Pi nem servidor.
import test from 'node:test';
import assert from 'node:assert/strict';
import { classificarGatilho, decidir } from './gatilho.mjs';
import { PAUSAS } from './pausas-textos.mjs';

const MODOS = ['obrigar', 'refazer'];

test('hoje, regra: a classificação de cada texto de pausa legítima', () => {
  for (const p of PAUSAS) {
    const c = classificarGatilho({ texto: p.texto, chamadas: 0, finishReason: 'stop' });
    assert.deepEqual([c.parada, c.motivo], p.hoje, p.id);
    for (const modo of MODOS) {
      const d = decidir({ config: { modo, tentativas: 3, gatilho: 'anuncio' }, resposta: { texto: p.texto, chamadas: 0, finishReason: 'stop' }, feitas: 0 });
      assert.deepEqual([d.agir, d.obrigar], [p.hoje[0], p.hoje[0] && modo === 'obrigar'], `${p.id} ${modo}`);
    }
  }
});
