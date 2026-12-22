import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { rodarLote, planejarLote, executarLinhaDeComando } from './lote.mjs';
import { iniciarServidorFalso } from '../servidor-falso/servidor.mjs';
import { resumir } from '../analise/resumir.mjs';

process.env.MARITACA_API_KEY = 'chave-de-teste-lote';

function pastaDeTeste(t) {
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'kit-lote-'));
  t.after(() => fs.rmSync(pasta, { recursive: true, force: true }));
  return pasta;
}

const lerJSON = (...partes) => JSON.parse(fs.readFileSync(path.join(...partes), 'utf8'));

const MANIFESTO = {
  id: 'lote-de-teste',
  descricao: 'Manifesto usado nos testes.',
  medidaPrincipal: 'concluiu sem empurrão',
  contraste: 'a contra b',
  regraDeExpansao: 'nenhuma',
  base: { tarefa: 't1', passos: 3, camada: 'agente-minimo', modelo: 'S5' },
  celulas: [{ nome: 'a', api: 'chat' }, { nome: 'b', api: 'responses' }, { nome: 'c', api: 'chat', esforco: 'low' }],
  sementes: [1, 2, 3, 4],
  blocos: 2,
  concorrencia: 1,
  orcamento: 5,
  custoPorExecucao: 0.3,
};

// Faz as vezes de rodarExecucao: grava um resultado.json com o custo e a falha pedidos.
function rodarDeMentira({ custo = 0.4, falhar = () => false, atrasoMs = 0 } = {}) {
  const estado = { chamadas: [], emCurso: 0, simultaneas: [] };
  const rodar = async (config) => {
    estado.emCurso += 1;
    estado.simultaneas.push(estado.emCurso);
    estado.chamadas.push(config.id);
    if (atrasoMs > 0) await new Promise((r) => setTimeout(r, atrasoMs));
    const falhou = falhar(config, estado);
    const resultado = {
      id: config.id, config, concluiuSemEmpurrao: !falhou, concluiu: !falhou, empurroes: 0, paradas: [],
      custoEstimado: typeof custo === 'function' ? custo(config) : custo, duracaoMs: 10, encerramento: falhou ? 'infraestrutura' : 'concluiu',
      infraestrutura: { falhou, motivo: falhou ? 'http-500: de mentira' : null },
    };
    fs.mkdirSync(path.join(config.saida, config.id), { recursive: true });
    fs.writeFileSync(path.join(config.saida, config.id, 'resultado.json'), JSON.stringify(resultado));
    estado.emCurso -= 1;
    return resultado;
  };
  return { rodar, estado };
}

test('planejarLote: cada semente roda em todas as células, com a ordem sorteada por bloco e semente fixa', () => {
  const plano = planejarLote(MANIFESTO);
  assert.equal(plano.length, 12);
  assert.deepEqual(plano.map((p) => p.ordem), Array.from({ length: 12 }, (_, i) => i + 1));
  for (const semente of MANIFESTO.sementes) {
    const celulas = plano.filter((p) => p.semente === semente).map((p) => p.celula);
    assert.deepEqual([...celulas].sort(), ['a', 'b', 'c']);
  }
  assert.deepEqual(plano.map((p) => p.bloco), [1, 1, 1, 1, 1, 1, 2, 2, 2, 2, 2, 2]);
  assert.deepEqual(plano.slice(0, 6).map((p) => p.semente), [1, 1, 1, 2, 2, 2]);
  // Dentro de um bloco a ordem das células é a mesma para todas as sementes.
  assert.deepEqual(plano.slice(0, 3).map((p) => p.celula), plano.slice(3, 6).map((p) => p.celula));
  assert.deepEqual(plano.slice(6, 9).map((p) => p.celula), plano.slice(9, 12).map((p) => p.celula));
  // O mesmo manifesto dá sempre o mesmo plano; outro id de lote dá outro sorteio.
  assert.deepEqual(planejarLote(MANIFESTO), plano);
  const ordens = new Set();
  for (let i = 0; i < 12; i++) ordens.add(planejarLote({ ...MANIFESTO, id: `outro-${i}`, blocos: 1 }).slice(0, 3).map((p) => p.celula).join(''));
  assert.ok(ordens.size > 1, 'ids diferentes produzem ordens diferentes');

  const um = plano.find((p) => p.celula === 'c' && p.semente === 3);
  assert.equal(um.id, 'c-s3');
  assert.deepEqual(um.config, { tarefa: 't1', passos: 3, camada: 'agente-minimo', modelo: 'S5', api: 'chat', esforco: 'low', id: 'c-s3', semente: 3, celula: 'c', lote: 'lote-de-teste' });
  // Sem "blocos", cada semente é um bloco.
  assert.deepEqual(planejarLote({ ...MANIFESTO, blocos: undefined }).map((p) => p.bloco), [1, 1, 1, 2, 2, 2, 3, 3, 3, 4, 4, 4]);
});

test('manifesto errado é recusado', () => {
  const casos = [
    [{ id: 'com espaço' }, /id/], [{ celulas: [] }, /célula/], [{ celulas: [{ api: 'chat' }] }, /nome/],
    [{ celulas: [{ nome: 'a' }, { nome: 'a' }] }, /repetido/], [{ sementes: [] }, /semente/], [{ sementes: [1, 1] }, /repetida/],
    [{ orcamento: undefined }, /orcamento/], [{ orcamento: 0 }, /orcamento/], [{ custoPorExecucao: undefined }, /custoPorExecucao/],
    [{ blocos: 9 }, /blocos/], [{ concorrencia: 0 }, /concorrencia/],
  ];
  for (const [mudanca, esperado] of casos) assert.throws(() => planejarLote({ ...MANIFESTO, ...mudanca }), esperado);
});

test('lote de verdade contra o servidor falso: roda tudo, grava lote.json e retoma sem refazer', async (t) => {
  const saida = pastaDeTeste(t);
  const servidor = await iniciarServidorFalso({ roteiro: { modelo: 'cadeia', preambulo: true, desvios: [{ noPasso: 2, fazer: 'pedir-permissao' }] } });
  t.after(() => servidor.fechar());
  const manifesto = { ...MANIFESTO, celulas: MANIFESTO.celulas.slice(0, 2), sementes: [1, 2], concorrencia: 2, blocos: 1 };
  const r = await rodarLote(manifesto, { saida, baseUrl: servidor.url });

  assert.equal(r.estado, 'completo');
  assert.equal(r.motivoDaParada, null);
  assert.equal(r.execucoes.length, 4);
  assert.ok(r.execucoes.every((e) => e.estado === 'feita' && e.concluiu === true && e.anterior === false && e.custo > 0));
  // O desvio do servidor acontece uma vez só: uma execução teve uma parada e as outras três, nenhuma.
  assert.equal(r.execucoes.filter((e) => e.concluiuSemEmpurrao).length, 3);
  assert.equal(r.execucoes.filter((e) => e.empurroes === 1).length, 1);
  assert.deepEqual(r.resumo.celulas.map((c) => [c.nome, c.n, c.concluiram, c.falhasDeInfraestrutura, c.pendentes]), [['a', 2, 2, 0, 0], ['b', 2, 2, 0, 0]]);
  assert.equal(r.resumo.celulas.reduce((s, c) => s + c.concluiramSemEmpurrao, 0), 3);
  assert.ok(r.orcamento.gasto > 0 && r.orcamento.gasto < 0.05);
  assert.equal(r.orcamento.teto, 5);
  assert.deepEqual(r.manifesto, manifesto);

  const pasta = path.join(saida, 'lote-de-teste');
  assert.deepEqual(lerJSON(pasta, 'lote.json'), r);
  assert.deepEqual(lerJSON(pasta, 'manifesto.json'), manifesto);
  for (const id of ['a-s1', 'a-s2', 'b-s1', 'b-s2']) {
    const resultado = lerJSON(pasta, id, 'resultado.json');
    assert.equal(resultado.config.celula, id[0]);
    assert.equal(resultado.config.lote, 'lote-de-teste');
    assert.equal(resultado.config.api, id[0] === 'a' ? 'chat' : 'responses');
    assert.ok(fs.existsSync(path.join(pasta, id, 'trafego', '0001.json')));
  }

  const pedidosAntes = servidor.pedidos.length;
  const denovo = await rodarLote(manifesto, { saida, baseUrl: servidor.url });
  assert.equal(servidor.pedidos.length, pedidosAntes, 'nenhuma execução foi refeita');
  assert.equal(denovo.estado, 'completo');
  assert.ok(denovo.execucoes.every((e) => e.estado === 'feita' && e.anterior === true));
  assert.ok(Math.abs(denovo.orcamento.gasto - r.orcamento.gasto) < 1e-12);

  // O resumo da análise lê a pasta do lote.
  const resumo = resumir({ pasta });
  assert.deepEqual(resumo.celulas.map((c) => [c.nome, c.n]), [['a', 2], ['b', 2]]);
  assert.deepEqual(Object.values(resumo.celulas.map((c) => c.classesDeParada).reduce((s, c) => ({ ...s, ...c }), {})), [1]);
  assert.ok(fs.existsSync(path.join(pasta, 'resumo.md')));
});

test('prefixo na base ou na célula do manifesto chega à execução', async (t) => {
  const manifesto = {
    ...MANIFESTO,
    id: 'lote-com-prefixo',
    base: { ...MANIFESTO.base, passos: 4, api: 'chat', prefixo: { passos: 2, paradas: [1, 2] } },
    celulas: [{ nome: 'da-base' }, { nome: 'da-celula', prefixo: { passos: 3, paradas: [] } }],
    sementes: [1],
    blocos: 1,
  };
  // No plano, a célula sem prefixo fica com o da base, e o da célula substitui inteiro o da base.
  const plano = planejarLote(manifesto);
  assert.deepEqual(Object.fromEntries(plano.map((p) => [p.celula, p.config.prefixo])), {
    'da-base': { passos: 2, paradas: [1, 2] },
    'da-celula': { passos: 3, paradas: [] },
  });
  const { rodar, estado } = rodarDeMentira();
  const vistas = {};
  await rodarLote(manifesto, { saida: pastaDeTeste(t), rodar: (config) => { vistas[config.celula] = config.prefixo; return rodar(config); } });
  assert.equal(estado.chamadas.length, 2);
  assert.deepEqual(vistas, { 'da-base': { passos: 2, paradas: [1, 2] }, 'da-celula': { passos: 3, paradas: [] } });

  // De verdade, com um servidor falso no papel da API: cada execução faz o seu prefixo e troca de destino.
  const saida = pastaDeTeste(t);
  const servidor = await iniciarServidorFalso({ roteiro: { modelo: 'cadeia' } });
  t.after(() => servidor.fechar());
  const r = await rodarLote(manifesto, { saida, baseUrl: servidor.url });
  assert.equal(r.estado, 'completo');
  assert.ok(r.execucoes.every((e) => e.estado === 'feita' && e.concluiuSemEmpurrao === true && e.empurroes === 0));
  const pasta = path.join(saida, 'lote-com-prefixo');
  assert.deepEqual(lerJSON(pasta, 'da-base-s1', 'resultado.json').prefixo, { passos: 2, paradas: [1, 2], pedidos: 7, empurroes: 2, trocou: true, passosNaTroca: 4 });
  assert.deepEqual(lerJSON(pasta, 'da-celula-s1', 'resultado.json').prefixo, { passos: 3, paradas: [], pedidos: 7, empurroes: 0, trocou: true, passosNaTroca: 4 });
  // A API só recebeu a fase real das duas execuções: 6 pedidos de uma e 4 da outra.
  assert.equal(servidor.pedidos.length, 10);
});

test('semeadura na base ou na célula do manifesto chega à execução', async (t) => {
  const manifesto = {
    ...MANIFESTO,
    id: 'lote-com-semeadura',
    base: { ...MANIFESTO.base, passos: 4, api: 'chat', semeadura: { ponto: 2, ciclos: [1, 2] } },
    celulas: [{ nome: 'da-base' }, { nome: 'da-celula', semeadura: { ponto: 3, ciclos: '1-3' } }, { nome: 'na-responses', api: 'responses', semeadura: { ponto: 2, ciclos: [2], semRaciocinio: true } }],
    sementes: [1],
    blocos: 1,
  };
  // No plano, a célula sem semeadura fica com a da base, e a da célula substitui inteira a da base.
  const esperadas = {
    'da-base': { ponto: 2, ciclos: [1, 2] },
    'da-celula': { ponto: 3, ciclos: '1-3' },
    'na-responses': { ponto: 2, ciclos: [2], semRaciocinio: true },
  };
  const plano = planejarLote(manifesto);
  assert.deepEqual(Object.fromEntries(plano.map((p) => [p.celula, p.config.semeadura])), esperadas);
  const { rodar, estado } = rodarDeMentira();
  const vistas = {};
  await rodarLote(manifesto, { saida: pastaDeTeste(t), rodar: (config) => { vistas[config.celula] = config.semeadura; return rodar(config); } });
  assert.equal(estado.chamadas.length, 3);
  assert.deepEqual(vistas, esperadas);

  // De verdade, contra o servidor falso: cada execução semeia os pedidos dela a partir do ponto.
  const saida = pastaDeTeste(t);
  const servidor = await iniciarServidorFalso({ roteiro: { modelo: 'cadeia', raciocinio: 'cifrado' } });
  t.after(() => servidor.fechar());
  const r = await rodarLote(manifesto, { saida, baseUrl: servidor.url });
  assert.equal(r.estado, 'completo');
  assert.ok(r.execucoes.every((e) => e.estado === 'feita' && e.concluiuSemEmpurrao === true && e.empurroes === 0));
  const pasta = path.join(saida, 'lote-com-semeadura');
  // Cada execução faz 11 pedidos; a gravação do passo k é a resposta do pedido 2k + 1.
  const contas = (id) => lerJSON(pasta, id, 'resultado.json').semeadura;
  assert.deepEqual(contas('da-base-s1'), { ponto: 2, ciclos: [1, 2], semRaciocinio: false, pedidosSemeados: 6, primeiroPedidoSemeado: 6, pedidosSemRaciocinio: 0, pedidosSemOPonto: 0, paradasAntes: 0, paradasDepois: 0 });
  assert.deepEqual(contas('da-celula-s1'), { ponto: 3, ciclos: [1, 2, 3], semRaciocinio: false, pedidosSemeados: 4, primeiroPedidoSemeado: 8, pedidosSemRaciocinio: 0, pedidosSemOPonto: 0, paradasAntes: 0, paradasDepois: 0 });
  assert.deepEqual(contas('na-responses-s1'), { ponto: 2, ciclos: [2], semRaciocinio: true, pedidosSemeados: 6, primeiroPedidoSemeado: 6, pedidosSemRaciocinio: 10, pedidosSemOPonto: 0, paradasAntes: 0, paradasDepois: 0 });
  assert.equal(servidor.pedidos.length, 33);
});

test('orçamento: o lote para antes da execução cuja reserva não cabe, diz por quê e retoma com teto maior', async (t) => {
  const saida = pastaDeTeste(t);
  const falso = rodarDeMentira({ custo: 0.4 });
  const manifesto = { ...MANIFESTO, orcamento: 1.0 };
  const r = await rodarLote(manifesto, { saida, rodar: falso.rodar });
  // 0 + 0,30 cabe; 0,40 + 0,30 cabe; 0,80 + 0,30 passa de 1,00.
  assert.equal(falso.estado.chamadas.length, 2);
  assert.equal(r.estado, 'parado');
  assert.match(r.motivoDaParada, /^orçamento: gasto de R\$ 0\.8000 mais reserva de R\$ 0\.3000 passa do teto de R\$ 1\.0000$/);
  assert.ok(Math.abs(r.orcamento.gasto - 0.8) < 1e-9);
  assert.deepEqual(r.execucoes.map((e) => e.estado), ['feita', 'feita', ...Array(10).fill('pendente')]);
  assert.equal(lerJSON(saida, 'lote-de-teste', 'lote.json').estado, 'parado');

  // Com 3 custos medidos, a reserva passa a ser a média (0,40).
  const mais = await rodarLote({ ...manifesto, orcamento: 2.0 }, { saida, rodar: falso.rodar });
  assert.equal(falso.estado.chamadas.length, 5);
  assert.equal(mais.estado, 'parado');
  assert.ok(Math.abs(mais.orcamento.gasto - 2.0) < 1e-9);
  assert.ok(Math.abs(mais.orcamento.reservaPorExecucao - 0.4) < 1e-9);
  assert.deepEqual(mais.execucoes.slice(0, 5).map((e) => e.anterior), [true, true, false, false, false]);

  const fim = await rodarLote({ ...manifesto, orcamento: 10 }, { saida, rodar: falso.rodar });
  assert.equal(fim.estado, 'completo');
  assert.equal(falso.estado.chamadas.length, 12);
  assert.equal(new Set(falso.estado.chamadas).size, 12, 'nenhuma execução rodou duas vezes');
});

test('orçamento: com 3 custos medidos a reserva vira a média do lote', async (t) => {
  const saida = pastaDeTeste(t);
  const falso = rodarDeMentira({ custo: 0.01 });
  // Com a reserva fixa de 0,30, a quarta execução não caberia em 0,32 (0,03 + 0,30).
  const r = await rodarLote({ ...MANIFESTO, orcamento: 0.32 }, { saida, rodar: falso.rodar });
  assert.equal(r.estado, 'completo');
  assert.equal(falso.estado.chamadas.length, 12);
  assert.ok(Math.abs(r.orcamento.reservaPorExecucao - 0.01) < 1e-9);
});

test('orçamento: execução sem custo medido conta pela reserva, e orçamento menor que a reserva não roda nada', async (t) => {
  const saida = pastaDeTeste(t);
  const falso = rodarDeMentira({ custo: null });
  const r = await rodarLote({ ...MANIFESTO, orcamento: 0.7 }, { saida, rodar: falso.rodar });
  assert.equal(falso.estado.chamadas.length, 2);
  assert.ok(Math.abs(r.orcamento.gasto - 0.6) < 1e-9);
  assert.equal(r.estado, 'parado');

  const outro = rodarDeMentira();
  const nada = await rodarLote({ ...MANIFESTO, id: 'sem-verba', orcamento: 0.2 }, { saida, rodar: outro.rodar });
  assert.equal(outro.estado.chamadas.length, 0);
  assert.equal(nada.estado, 'parado');
  assert.match(nada.motivoDaParada, /^orçamento: /);
});

test('concorrência: no máximo o que o manifesto pede, e as reservas em curso contam no orçamento', async (t) => {
  const saida = pastaDeTeste(t);
  const livre = rodarDeMentira({ custo: 0.01, atrasoMs: 15 });
  await rodarLote({ ...MANIFESTO, concorrencia: 2 }, { saida, rodar: livre.rodar });
  assert.equal(Math.max(...livre.estado.simultaneas), 2);
  assert.equal(livre.estado.chamadas.length, 12);

  // Teto de 0,50 e reserva de 0,30: duas reservas ao mesmo tempo não cabem, então começa uma por vez.
  const apertado = rodarDeMentira({ custo: 0.1, atrasoMs: 15 });
  const r = await rodarLote({ ...MANIFESTO, id: 'apertado', concorrencia: 2, orcamento: 0.5 }, { saida, rodar: apertado.rodar });
  assert.deepEqual(apertado.estado.simultaneas.slice(0, 3), [1, 1, 1]);
  assert.equal(r.estado, 'parado');
  assert.ok(r.orcamento.gasto <= 0.5 + 1e-9);
  assert.equal(apertado.estado.chamadas.length, 5);
});

test('falha de infraestrutura fica em estado próprio; na retomada a pasta é posta de lado e a execução é repetida', async (t) => {
  const saida = pastaDeTeste(t);
  let primeiraVez = true;
  const falso = rodarDeMentira({
    custo: 0.01,
    falhar: (config) => {
      if (config.id === 'b-s2' && primeiraVez) {
        primeiraVez = false;
        return true;
      }
      return false;
    },
  });
  const r = await rodarLote(MANIFESTO, { saida, rodar: falso.rodar });
  assert.equal(r.estado, 'incompleto');
  assert.equal(r.motivoDaParada, null);
  const falha = r.execucoes.find((e) => e.id === 'b-s2');
  assert.equal(falha.estado, 'falha-de-infraestrutura');
  assert.equal(falha.motivo, 'http-500: de mentira');
  assert.equal(r.execucoes.filter((e) => e.estado === 'feita').length, 11);
  assert.deepEqual(r.resumo.celulas.find((c) => c.nome === 'b'), { nome: 'b', n: 3, concluiramSemEmpurrao: 3, concluiram: 3, falhasDeInfraestrutura: 1, pendentes: 0 });

  const denovo = await rodarLote(MANIFESTO, { saida, rodar: falso.rodar });
  assert.equal(denovo.estado, 'completo');
  assert.equal(falso.estado.chamadas.length, 13);
  assert.equal(falso.estado.chamadas.at(-1), 'b-s2');
  const pasta = path.join(saida, 'lote-de-teste');
  assert.equal(lerJSON(pasta, 'b-s2.falha-1', 'resultado.json').infraestrutura.falhou, true);
  assert.equal(lerJSON(pasta, 'b-s2', 'resultado.json').infraestrutura.falhou, false);
  // O custo da execução que falhou continua na conta: 13 execuções de 0,01.
  assert.ok(Math.abs(denovo.orcamento.gasto - 0.13) < 1e-9);
});

test('três falhas seguidas param o lote; erro ao rodar uma execução também conta', async (t) => {
  const saida = pastaDeTeste(t);
  const falso = rodarDeMentira({ custo: 0.01, falhar: (config, estado) => estado.chamadas.length >= 2 });
  const r = await rodarLote(MANIFESTO, { saida, rodar: falso.rodar });
  assert.equal(r.estado, 'parado');
  assert.match(r.motivoDaParada, /^falhas: 3 execuções seguidas falharam; a última: http-500: de mentira$/);
  assert.equal(falso.estado.chamadas.length, 4);
  assert.deepEqual(r.execucoes.slice(0, 5).map((e) => e.estado), ['feita', 'falha-de-infraestrutura', 'falha-de-infraestrutura', 'falha-de-infraestrutura', 'pendente']);

  const quebrado = async () => { throw new Error('disco cheio'); };
  const r2 = await rodarLote({ ...MANIFESTO, id: 'quebrado' }, { saida, rodar: quebrado });
  assert.equal(r2.estado, 'parado');
  assert.equal(r2.execucoes[0].estado, 'erro');
  assert.equal(r2.execucoes[0].motivo, 'erro: disco cheio');
  assert.ok(Math.abs(r2.orcamento.gasto - 0.9) < 1e-9);
});

function capturar() {
  const partes = [];
  return { write: (texto) => partes.push(texto), texto: () => partes.join('') };
}

test('linha de comando: ajuda, plano, erros de uso e execução do manifesto', async (t) => {
  const saida = pastaDeTeste(t);
  const servidor = await iniciarServidorFalso({ roteiro: { modelo: 'cadeia' } });
  t.after(() => servidor.fechar());
  const arquivo = path.join(saida, 'manifesto.json');
  fs.writeFileSync(arquivo, JSON.stringify({ ...MANIFESTO, id: 'pela-linha', celulas: [{ nome: 'a', api: 'chat' }], sementes: [1, 2], blocos: 1 }));

  const ajuda = capturar();
  assert.equal(await executarLinhaDeComando(['--ajuda'], { saida: ajuda, erro: capturar() }), 0);
  assert.match(ajuda.texto(), /--manifesto <arquivo>/);

  const plano = capturar();
  assert.equal(await executarLinhaDeComando(['--manifesto', arquivo, '--plano'], { saida: plano, erro: capturar() }), 0);
  assert.deepEqual(plano.texto().trim().split('\n').map((l) => JSON.parse(l).id), ['a-s1', 'a-s2']);
  assert.equal(fs.existsSync(path.join(saida, 'pela-linha')), false);

  const erro = capturar();
  assert.equal(await executarLinhaDeComando(['--saida', saida], { saida: capturar(), erro }), 2);
  assert.match(erro.texto(), /Falta a opção --manifesto/);
  assert.equal(await executarLinhaDeComando(['--manifesto', arquivo], { saida: capturar(), erro: capturar() }), 2);
  assert.equal(await executarLinhaDeComando(['--manifesto', path.join(saida, 'nao-existe.json'), '--saida', saida], { saida: capturar(), erro: capturar() }), 2);
  assert.equal(await executarLinhaDeComando(['--nada'], { saida: capturar(), erro: capturar() }), 2);

  const rodou = capturar();
  assert.equal(await executarLinhaDeComando(['--manifesto', arquivo, '--saida', saida, '--base-url', servidor.url], { saida: rodou, erro: capturar() }), 0);
  const resumo = JSON.parse(rodou.texto());
  assert.equal(resumo.estado, 'completo');
  assert.deepEqual(resumo.resumo.celulas, [{ nome: 'a', n: 2, concluiramSemEmpurrao: 2, concluiram: 2, falhasDeInfraestrutura: 0, pendentes: 0 }]);

  fs.writeFileSync(arquivo, JSON.stringify({ ...MANIFESTO, id: 'sem-verba', orcamento: 0.1 }));
  assert.equal(await executarLinhaDeComando(['--manifesto', arquivo, '--saida', saida, '--base-url', servidor.url], { saida: capturar(), erro: capturar() }), 4);
});

test('os arquivos rodam como programa: --ajuda sai com zero e opção errada sai com erro', () => {
  const aqui = path.dirname(fileURLToPath(import.meta.url));
  for (const arquivo of ['lote.mjs', 'rodar.mjs']) {
    const ajuda = spawnSync(process.execPath, [path.join(aqui, arquivo), '--ajuda'], { encoding: 'utf8' });
    assert.equal(ajuda.status, 0);
    assert.match(ajuda.stdout, /Uso:/);
    const errado = spawnSync(process.execPath, [path.join(aqui, arquivo), '--nada'], { encoding: 'utf8' });
    assert.equal(errado.status, 2);
    assert.match(errado.stderr, /Opção desconhecida/);
  }
});
