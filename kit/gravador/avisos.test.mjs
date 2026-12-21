import { test } from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import { existsSync, mkdtempSync, readdirSync, rmSync } from 'node:fs';

import { iniciarGravador } from './gravador.mjs';
import { iniciarServidorFalso } from '../servidor-falso/servidor.mjs';
import { dirigir } from '../servidor-falso/cliente-de-teste.mjs';
import { gerarT1, verificarT1 } from '../tarefas/t1.mjs';

const CONTINUAR = 'Continue de onde parou até concluir a tarefa.';

function pastaNova(t) {
  const pasta = mkdtempSync(path.join(os.tmpdir(), 'gravador-avisos-'));
  t.after(() => rmSync(pasta, { recursive: true, force: true }));
  return pasta;
}

async function subirFalso(t, roteiro) {
  const servidor = await iniciarServidorFalso({ roteiro });
  t.after(() => servidor.fechar());
  return servidor;
}

test('aoTrocar avisa uma vez, antes de o destino seguinte receber o pedido; aoGravar avisa a cada arquivo, já gravado', async (t) => {
  const primeiro = await subirFalso(t, { modelo: 'cadeia', prefixo: { passos: 2, paradas: [1] } });
  const segundo = await subirFalso(t, { modelo: 'cadeia' });
  const pasta = pastaNova(t);
  const trocas = [];
  const gravados = [];
  const gravador = await iniciarGravador({
    destino: primeiro.url, destinoSeguinte: segundo.url, pasta,
    avisos: {
      aoTrocar: (aviso) => trocas.push({ ...aviso, pedidosNoSegundo: segundo.pedidos.length }),
      aoGravar: (aviso) => gravados.push({ ...aviso, noDisco: existsSync(path.join(pasta, String(aviso.n).padStart(4, '0') + '.json')) }),
    },
  });
  t.after(() => gravador.fechar());
  const pastaTarefa = pastaNova(t);
  const { prompt, gabarito } = gerarT1({ pasta: pastaTarefa, semente: 81, passos: 4 });
  const r = await dirigir({ url: gravador.url, api: 'chat', fluxo: true, pasta: pastaTarefa, mensagens: [prompt, CONTINUAR] });
  assert.equal(verificarT1({ pasta: pastaTarefa, gabarito }).concluida, true);
  // Prefixo: INICIO, 2 leituras, 2 gravações e 1 parada. O sétimo pedido é o da troca.
  assert.deepEqual(trocas, [{ n: 7, pedidosNoSegundo: 0 }]);
  assert.equal(gravados.length, r.pedidos);
  assert.equal(gravados.length, readdirSync(pasta).length);
  assert.deepEqual(gravados.map((g) => g.n), gravados.map((_, i) => i + 1));
  assert.deepEqual(gravados.map((g) => g.fase), [...Array(6).fill(1), ...Array(gravados.length - 6).fill(2)]);
  assert.ok(gravados.every((g) => g.noDisco && g.status === 200 && g.erro === null));
});

test('erro dentro de um aviso não interrompe o repasse, e avisos inválidos são recusados', async (t) => {
  const destino = await subirFalso(t, { modelo: 'eco', texto: 'ok' });
  const pasta = pastaNova(t);
  const gravador = await iniciarGravador({ destino: destino.url, pasta, avisos: { aoGravar: () => { throw new Error('aviso quebrado de teste'); } } });
  t.after(() => gravador.fechar());
  const escrita = process.stderr.write;
  const erros = [];
  process.stderr.write = (texto) => { erros.push(String(texto)); return true; };
  let r;
  try {
    r = await dirigir({ url: gravador.url, api: 'chat', fluxo: false, pasta, mensagens: ['oi'] });
  } finally {
    process.stderr.write = escrita;
  }
  assert.deepEqual(r.textos, ['ok']);
  assert.equal(readdirSync(pasta).filter((nome) => nome.endsWith('.json')).length, 1);
  assert.ok(erros.some((texto) => texto.includes('o aviso aoGravar falhou: aviso quebrado de teste')));
  await assert.rejects(iniciarGravador({ destino: destino.url, pasta, avisos: { aoTrocar: 'x' } }), /avisos\.aoTrocar tem de ser uma funcao/);
  await assert.rejects(iniciarGravador({ destino: destino.url, pasta, avisos: [] }), /avisos tem de ser um objeto/);
});
