import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { criarSemeadura } from './semeadura.mjs';
import { rodarExecucao, executarLinhaDeComando, lerOpcoes, EMPURRAO } from './rodar.mjs';
import { semear, anuncioDoPasso, EMPURRAO as EMPURRAO_DO_SEMEAR } from '../reenvio/semear.mjs';
import { montarExecucao } from '../reenvio/execucao-de-teste.mjs';
import { iniciarServidorFalso } from '../servidor-falso/servidor.mjs';

process.env.MARITACA_API_KEY = 'chave-de-teste-semeadura';

function pastaDeTeste(t) {
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'kit-semeadura-'));
  t.after(() => fs.rmSync(pasta, { recursive: true, force: true }));
  return pasta;
}

const lerJSON = (...partes) => JSON.parse(fs.readFileSync(path.join(...partes), 'utf8'));
const lerTrafego = (saida, id) => {
  const pasta = path.join(saida, id, 'trafego');
  return fs.readdirSync(pasta).sort().map((nome) => lerJSON(pasta, nome));
};

function capturar() {
  const partes = [];
  return { write: (texto) => partes.push(texto), texto: () => partes.join('') };
}

// Conversa de teste de 8 passos, lida até o passo 8 e gravada até o 7, numa das duas APIs.
// ate(k) devolve o corpo do pedido feito logo depois da gravação do passo k; lendo(k), o do pedido
// feito logo depois da leitura do passo k.
function conversa(t, api) {
  const e = montarExecucao(pastaDeTeste(t), { api, passos: 8, lidos: 8 });
  const campo = api === 'chat' ? 'messages' : 'input';
  const caminho = api === 'chat' ? '/chat/completions' : '/v1/responses';
  const cortar = (n) => ({ ...e.corpo, [campo]: e.corpo[campo].slice(0, n) });
  return {
    api, campo, caminho, inteiro: e.corpo,
    ate: (k) => cortar(api === 'chat' ? 4 * k + 4 : 6 * k + 5),
    lendo: (k) => cortar(api === 'chat' ? 4 * k + 2 : 6 * k + 2),
  };
}

// Cópia do corpo em que a gravação de um passo foi feita com outra ferramenta: o corpo deixa de ter a
// fronteira desse passo.
function semGravacao(corpo, passo) {
  const copia = structuredClone(corpo);
  const alvo = new RegExp(`saida/passo-0${passo}\\.txt`);
  let trocadas = 0;
  for (const m of copia.messages ?? []) {
    for (const chamada of m.tool_calls ?? []) {
      if (chamada.function.name === 'write' && alvo.test(chamada.function.arguments)) {
        chamada.function.name = 'gravar';
        trocadas += 1;
      }
    }
  }
  for (const item of copia.input ?? []) {
    if (item.type === 'function_call' && item.name === 'write' && alvo.test(item.arguments)) {
      item.name = 'gravar';
      trocadas += 1;
    }
  }
  assert.equal(trocadas, 1);
  return copia;
}

// O que o semear produz para o mesmo corpo, com as opções que a semeadura usa.
const peloSemear = (c, corpo, ciclos, resto = {}) => semear({ corpo, caminho: c.caminho, tarefa: 't1', ciclos, noFim: true, ...resto }).corpo;

test('a mensagem de continuar da bancada é o texto que o semear planta por padrão', () => {
  assert.equal(EMPURRAO, EMPURRAO_DO_SEMEAR);
});

for (const api of ['chat', 'responses']) {
  test(`${api}: antes do ponto nada muda; no ponto e depois dele o corpo sai igual ao do semear com os mesmos ciclos`, (t) => {
    const c = conversa(t, api);
    const s = criarSemeadura({ ponto: 4, ciclos: [4, 1, 2] });
    const pedir = (n, corpo) => s.transformar({ n, metodo: 'POST', caminho: c.caminho, corpo });

    assert.equal(pedir(1, c.lendo(1)), undefined);
    assert.equal(pedir(2, c.ate(3)), undefined);
    assert.equal(pedir(3, c.lendo(4)), undefined);
    assert.deepEqual(s.resumo(), { pedidos: 3, semeados: 0, primeiroSemeado: null, semRaciocinio: 0, semOPonto: 0 });

    // No ponto: a gravação do passo 4 é a última coisa do corpo, e o ciclo dele entra no fim.
    const noPonto = c.ate(4);
    const copia = structuredClone(noPonto);
    const semeado = pedir(4, noPonto);
    assert.deepEqual(noPonto, copia);
    assert.deepEqual(semeado, peloSemear(c, noPonto, [1, 2, 4]));
    assert.equal(semeado[c.campo].length, noPonto[c.campo].length + 6);
    const ultimo = semeado[c.campo].at(-1);
    assert.equal(ultimo.role, 'user');
    assert.equal(ultimo.content[0].text, EMPURRAO);
    assert.ok(JSON.stringify(semeado[c.campo].at(-2)).includes(anuncioDoPasso(4)));
    // O resto do corpo passa como veio.
    const { [c.campo]: historico, ...resto } = semeado;
    const { [c.campo]: historicoDoCliente, ...restoDoCliente } = noPonto;
    assert.deepEqual(resto, restoDoCliente);
    assert.notDeepEqual(historico, historicoDoCliente);

    // Depois do ponto: o mesmo que o semear dá sem nenhuma opção a mais.
    for (const [n, corpo] of [[5, c.lendo(5)], [6, c.ate(5)], [7, c.inteiro]]) {
      const saida = pedir(n, corpo);
      assert.deepEqual(saida, peloSemear(c, corpo, [1, 2, 4]));
      if (corpo !== c.ate(5)) assert.deepEqual(saida, semear({ corpo, caminho: c.caminho, tarefa: 't1', ciclos: [1, 2, 4] }).corpo);
    }
    assert.deepEqual(s.resumo(), { pedidos: 7, semeados: 4, primeiroSemeado: 4, semRaciocinio: 0, semOPonto: 0 });
  });

  test(`${api}: a semeadura é estável, e o corpo semeado de um pedido é o começo do corpo semeado do pedido seguinte`, (t) => {
    const c = conversa(t, api);
    for (const opcoes of [{ ponto: 4, ciclos: [1, 2, 3, 4] }, { ponto: 5, ciclos: [2, 5] }, ...(api === 'responses' ? [{ ponto: 4, ciclos: [1, 3, 4], semRaciocinio: true }, { ponto: 4, ciclos: [1, 3, 4], semRaciocinio: 'depoisDoPonto' }, { ponto: 5, ciclos: [2, 5], semRaciocinio: 'depoisDoPonto' }] : [])]) {
      const s = criarSemeadura(opcoes);
      if (opcoes.semRaciocinio === 'depoisDoPonto') {
        // Antes do ponto os pedidos seguem como vieram, com o raciocínio.
        for (const corpo of [c.lendo(1), c.ate(opcoes.ponto - 1), c.lendo(opcoes.ponto)]) {
          assert.ok(corpo.input.some((item) => item.type === 'reasoning'));
          assert.equal(s.transformar({ n: 0, caminho: c.caminho, corpo }), undefined);
        }
      }
      const seguidos = [c.ate(opcoes.ponto), c.lendo(opcoes.ponto + 1), c.ate(opcoes.ponto + 1), c.lendo(opcoes.ponto + 2), c.inteiro];
      const semeados = seguidos.map((corpo, i) => s.transformar({ n: i + 1, caminho: c.caminho, corpo }));
      for (let i = 1; i < semeados.length; i++) {
        const antes = semeados[i - 1][c.campo];
        const depois = semeados[i][c.campo];
        assert.ok(depois.length > antes.length);
        assert.deepEqual(depois.slice(0, antes.length), antes, `pedido ${i + 1} de ${JSON.stringify(opcoes)}`);
      }
      if (api === 'responses') {
        // As mensagens plantadas têm o mesmo id em todos os pedidos.
        const ids = semeados.map((corpo) => corpo.input.filter((item) => item.type === 'message').map((item) => item.id));
        assert.equal(ids[0].length, opcoes.ciclos.length);
        assert.ok(ids[0].every((id) => /^msg_pi_\d+$/.test(id)));
        for (const lista of ids) assert.deepEqual(lista, ids[0]);
        if (opcoes.semRaciocinio) {
          // Do ponto em diante nenhum pedido leva raciocínio, e o agente mandou o dele em todos.
          assert.ok(semeados.every((corpo) => corpo.input.every((item) => item.type !== 'reasoning')));
          assert.ok(seguidos.every((corpo) => corpo.input.some((item) => item.type === 'reasoning')));
        }
      }
      // O mesmo pedido, pedido de novo, dá o mesmo corpo.
      assert.deepEqual(s.transformar({ n: 9, caminho: c.caminho, corpo: seguidos[2] }), semeados[2]);
    }
  });

  test(`${api}: falta a gravação de um passo de ciclos quando a do ponto já está no corpo, e a semeadura lança erro`, (t) => {
    const c = conversa(t, api);
    const s = criarSemeadura({ ponto: 4, ciclos: [2, 3, 4] });
    const corpo = semGravacao(c.ate(4), 2);
    assert.throws(() => s.transformar({ n: 1, caminho: c.caminho, corpo }), /semeadura: o corpo tem a gravação do passo 4 e não tem a do passo 2$/);
    const semDois = semGravacao(corpo, 3);
    assert.throws(() => s.transformar({ n: 2, caminho: c.caminho, corpo: semDois }), /não tem a do passo 2, 3$/);
    // Antes do ponto a falta não é conferida, e o pedido passa como veio.
    assert.equal(s.transformar({ n: 3, caminho: c.caminho, corpo: semGravacao(c.lendo(4), 2) }), undefined);
    assert.deepEqual(s.resumo(), { pedidos: 3, semeados: 0, primeiroSemeado: null, semRaciocinio: 0, semOPonto: 0 });
  });
}

test('pedido que não é de cadeia, ou de outra rota, passa como veio', (t) => {
  const chat = conversa(t, 'chat');
  const resp = conversa(t, 'responses');
  const s = criarSemeadura({ ponto: 2, ciclos: [1, 2], semRaciocinio: true });
  const casos = [
    { caminho: '/chat/completions', corpo: { model: 'S5' } },
    { caminho: '/chat/completions', corpo: { model: 'S5', messages: 'texto' } },
    { caminho: '/v1/responses', corpo: { model: 'S5', input: 'texto' } },
    { caminho: '/embeddings', corpo: chat.inteiro },
    { caminho: '/models', corpo: resp.inteiro },
    { caminho: '/v1/responses', corpo: chat.inteiro },
    { caminho: '/chat/completions', corpo: resp.inteiro },
    { caminho: '/chat/completions', corpo: { ...chat.inteiro, input: [] } },
    { caminho: undefined, corpo: chat.inteiro },
    { caminho: '/chat/completions', corpo: null },
    { caminho: '/chat/completions', corpo: [1] },
  ];
  casos.forEach((caso, i) => assert.equal(s.transformar({ n: i + 1, ...caso }), undefined, `caso ${i + 1}`));
  assert.deepEqual(s.resumo(), { pedidos: casos.length, semeados: 0, primeiroSemeado: null, semRaciocinio: 0, semOPonto: 0 });
  // As rotas com e sem /v1, com parâmetros e com barra no fim valem.
  assert.ok(s.transformar({ n: 20, caminho: '/v1/chat/completions?x=1', corpo: chat.inteiro }));
  assert.ok(s.transformar({ n: 21, caminho: '/responses/', corpo: resp.inteiro }));
  assert.deepEqual(s.resumo(), { pedidos: casos.length + 2, semeados: 2, primeiroSemeado: 20, semRaciocinio: 1, semOPonto: 0 });
});

test('semRaciocinio: os itens de raciocínio saem de todos os pedidos da Responses, antes e depois do ponto', (t) => {
  const c = conversa(t, 'responses');
  const semReasoning = (corpo) => ({ ...corpo, input: corpo.input.filter((item) => item.type !== 'reasoning') });
  const s = criarSemeadura({ ponto: 3, ciclos: [1, 3], semRaciocinio: true });
  const pedir = (n, corpo) => s.transformar({ n, caminho: c.caminho, corpo });

  // O primeiro pedido de uma conversa não tem raciocínio: passa como veio.
  const primeiro = { ...c.inteiro, input: c.inteiro.input.slice(0, 2) };
  assert.equal(pedir(1, primeiro), undefined);
  // Antes do ponto: só os itens de raciocínio saem.
  for (const [n, corpo] of [[2, c.lendo(1)], [3, c.ate(2)]]) {
    const copia = structuredClone(corpo);
    const saida = pedir(n, corpo);
    assert.deepEqual(saida, semReasoning(corpo));
    assert.deepEqual(corpo, copia);
    assert.deepEqual(saida, semear({ corpo, caminho: c.caminho, tarefa: 't1', semRaciocinio: true }).corpo);
  }
  // No ponto e depois dele: as paradas entram e o raciocínio sai.
  for (const [n, corpo] of [[4, c.ate(3)], [5, c.inteiro]]) {
    const saida = pedir(n, corpo);
    assert.deepEqual(saida, peloSemear(c, corpo, [1, 3], { semRaciocinio: true }));
    assert.equal(saida.input.filter((item) => item.type === 'reasoning').length, 0);
    assert.equal(saida.input.filter((item) => item.type === 'message').length, 2);
  }
  assert.deepEqual(s.resumo(), { pedidos: 5, semeados: 2, primeiroSemeado: 4, semRaciocinio: 4, semOPonto: 0 });

  // Sem ciclos: só tira o raciocínio, e nenhum pedido conta como semeado.
  const soTirar = criarSemeadura({ semRaciocinio: true });
  assert.deepEqual(soTirar.transformar({ n: 1, caminho: c.caminho, corpo: c.inteiro }), semReasoning(c.inteiro));
  assert.equal(soTirar.transformar({ n: 2, caminho: c.caminho, corpo: semReasoning(c.inteiro) }), undefined);
  assert.deepEqual(soTirar.resumo(), { pedidos: 2, semeados: 0, primeiroSemeado: null, semRaciocinio: 1, semOPonto: 0 });
  // Na Chat a opção não tira nada e não atrapalha a semeadura.
  const chat = conversa(t, 'chat');
  const naChat = criarSemeadura({ ponto: 3, ciclos: [3], semRaciocinio: true });
  assert.equal(naChat.transformar({ n: 1, caminho: chat.caminho, corpo: chat.ate(2) }), undefined);
  assert.deepEqual(naChat.transformar({ n: 2, caminho: chat.caminho, corpo: chat.ate(3) }), peloSemear(chat, chat.ate(3), [3]));
});

test('criarSemeadura: textos próprios vão ao semear, e as opções erradas são recusadas', (t) => {
  const c = conversa(t, 'chat');
  const s = criarSemeadura({ ponto: 2, ciclos: [2], empurrao: 'Siga.', anuncios: ['Fiz o {n}, vou ao {m}:'] });
  const saida = s.transformar({ n: 1, caminho: c.caminho, corpo: c.ate(2) });
  assert.deepEqual(saida.messages.slice(-2), [{ role: 'assistant', content: 'Fiz o 2, vou ao 3:' }, { role: 'user', content: [{ type: 'text', text: 'Siga.' }] }]);
  // O resumo devolvido é uma cópia.
  s.resumo().semeados = 99;
  assert.equal(s.resumo().semeados, 1);

  assert.throws(() => criarSemeadura({ ponto: 3, ciclos: [4] }), /entre 1 e o ponto/);
  assert.throws(() => criarSemeadura({ ciclos: [1] }), /ponto tem de ser um passo inteiro/);
  assert.throws(() => criarSemeadura({ ponto: 0, ciclos: [] }), /ponto tem de ser um passo inteiro/);
  assert.throws(() => criarSemeadura({ ponto: 3, ciclos: [1, 1] }), /passo repetido/);
  assert.throws(() => criarSemeadura({ ponto: 3, ciclos: [0] }), /lista de passos inteiros/);
  assert.throws(() => criarSemeadura({ ponto: 3, ciclos: '1-3' }), /lista de passos inteiros/);
  assert.throws(() => criarSemeadura({ ponto: 3, ciclos: [1], semRaciocinio: 'sim' }), /semRaciocinio tem de ser true, false ou "depoisDoPonto"/);
  assert.throws(() => criarSemeadura({ semRaciocinio: 'depoisDoPonto' }), /"depoisDoPonto" pede ciclos com pelo menos um passo/);
});

test('semRaciocinio "depoisDoPonto": antes do ponto o pedido segue com o raciocínio; do ponto em diante as paradas entram e o raciocínio sai', (t) => {
  const c = conversa(t, 'responses');
  const s = criarSemeadura({ ponto: 3, ciclos: [1, 3], semRaciocinio: 'depoisDoPonto' });
  const pedir = (n, corpo) => s.transformar({ n, caminho: c.caminho, corpo });
  for (const [n, corpo] of [[1, c.lendo(1)], [2, c.ate(2)], [3, c.lendo(3)]]) {
    assert.ok(corpo.input.some((item) => item.type === 'reasoning'));
    assert.equal(pedir(n, corpo), undefined);
  }
  for (const [n, corpo] of [[4, c.ate(3)], [5, c.inteiro]]) {
    const saida = pedir(n, corpo);
    assert.deepEqual(saida, peloSemear(c, corpo, [1, 3], { semRaciocinio: true }));
    assert.equal(saida.input.filter((item) => item.type === 'reasoning').length, 0);
  }
  assert.deepEqual(s.resumo(), { pedidos: 5, semeados: 2, primeiroSemeado: 4, semRaciocinio: 2, semOPonto: 0 });
  // Na Chat não há o que tirar: a semeadura sai igual à sem a opção.
  const chat = conversa(t, 'chat');
  const naChat = criarSemeadura({ ponto: 3, ciclos: [3], semRaciocinio: 'depoisDoPonto' });
  assert.deepEqual(naChat.transformar({ n: 1, caminho: chat.caminho, corpo: chat.ate(3) }), peloSemear(chat, chat.ate(3), [3]));
});

test('semOPonto: conta os pedidos de cadeia que, depois do primeiro semeado, vêm sem a gravação do ponto', (t) => {
  for (const api of ['chat', 'responses']) {
    const c = conversa(t, api);
    const s = criarSemeadura({ ponto: 4, ciclos: [1, 2, 4] });
    const pedir = (n, corpo, caminho = c.caminho) => s.transformar({ n, caminho, corpo });
    // Antes do ponto a falta da gravação não entra na conta.
    assert.equal(pedir(1, c.lendo(2)), undefined);
    assert.equal(pedir(2, c.ate(3)), undefined);
    assert.equal(s.resumo().semOPonto, 0);
    // Um pedido com o ponto, um pedido de cadeia sem ele, e outro com.
    assert.deepEqual(pedir(3, c.ate(4)), peloSemear(c, c.ate(4), [1, 2, 4]));
    assert.deepEqual(s.resumo(), { pedidos: 3, semeados: 1, primeiroSemeado: 3, semRaciocinio: 0, semOPonto: 0 });
    const encolhido = c.ate(3);
    const copia = structuredClone(encolhido);
    // O pedido sem o ponto segue como veio, sem erro.
    assert.equal(pedir(4, encolhido), undefined);
    assert.deepEqual(encolhido, copia);
    assert.deepEqual(s.resumo(), { pedidos: 4, semeados: 1, primeiroSemeado: 3, semRaciocinio: 0, semOPonto: 1 });
    assert.deepEqual(pedir(5, c.inteiro), peloSemear(c, c.inteiro, [1, 2, 4]));
    assert.deepEqual(s.resumo(), { pedidos: 5, semeados: 2, primeiroSemeado: 3, semRaciocinio: 0, semOPonto: 1 });
    // Um histórico vazio de cadeia conta; o que não é pedido de cadeia não conta.
    assert.equal(pedir(6, { ...c.inteiro, [c.campo]: [] }), undefined);
    assert.equal(pedir(7, c.inteiro, '/models'), undefined);
    assert.equal(pedir(8, { model: 'S5' }), undefined);
    assert.equal(pedir(9, c.ate(2), api === 'chat' ? '/v1/responses' : '/chat/completions'), undefined);
    assert.deepEqual(s.resumo(), { pedidos: 9, semeados: 2, primeiroSemeado: 3, semRaciocinio: 0, semOPonto: 2 });
  }

  // Com semRaciocinio true o pedido sem o ponto sai sem o raciocínio, como antes do ponto, e entra na conta.
  const r = conversa(t, 'responses');
  const tira = criarSemeadura({ ponto: 3, ciclos: [3], semRaciocinio: true });
  assert.ok(tira.transformar({ n: 1, caminho: r.caminho, corpo: r.ate(3) }));
  assert.deepEqual(tira.transformar({ n: 2, caminho: r.caminho, corpo: r.ate(2) }), semear({ corpo: r.ate(2), caminho: r.caminho, tarefa: 't1', semRaciocinio: true }).corpo);
  assert.deepEqual(tira.resumo(), { pedidos: 2, semeados: 1, primeiroSemeado: 1, semRaciocinio: 2, semOPonto: 1 });

  // Sem ciclos não há ponto a perder: a conta fica em zero.
  const soTirar = criarSemeadura({ ponto: 3, semRaciocinio: true });
  soTirar.transformar({ n: 1, caminho: r.caminho, corpo: r.ate(3) });
  soTirar.transformar({ n: 2, caminho: r.caminho, corpo: r.ate(2) });
  assert.deepEqual(soTirar.resumo(), { pedidos: 2, semeados: 0, primeiroSemeado: null, semRaciocinio: 2, semOPonto: 0 });
});

// Execuções da bancada contra o servidor falso, com o agente mínimo.

async function preparar(t, roteiro = { modelo: 'cadeia' }) {
  const saida = pastaDeTeste(t);
  const servidor = await iniciarServidorFalso({ roteiro });
  t.after(() => servidor.fechar());
  const base = {
    tarefa: 't1', semente: 31, passos: 8, camada: 'agente-minimo', api: 'chat', modelo: 'S5', esforco: 'low',
    baseUrl: servidor.url, saida, opcoesMotor: { esperaRepeticaoMs: 5 }, semeadura: { ponto: 4, ciclos: [1, 2, 4] },
  };
  return { saida, servidor, base };
}

const campoDa = (api) => (api === 'chat' ? 'messages' : 'input');

for (const api of ['chat', 'responses']) {
  test(`execução com semeadura na ${api}: vai até o fim, e o tráfego do ponto em diante traz o corpo do cliente e o corpo semeado`, async (t) => {
    const a = await preparar(t, { modelo: 'cadeia', raciocinio: api === 'responses' ? 'cifrado' : 'nenhum' });
    const r = await rodarExecucao({ ...a.base, api, id: 'semeada' });

    assert.equal(r.concluiu, true);
    assert.equal(r.todosCertos, true);
    assert.equal(r.concluiuSemEmpurrao, true);
    assert.equal(r.empurroes, 0);
    assert.deepEqual(r.paradas, []);
    assert.equal(r.encerramento, 'concluiu');
    assert.deepEqual(r.infraestrutura, { falhou: false, motivo: null });
    // INICIO, 8 leituras, 8 gravações, o FIM e a resposta final. As contas são da execução inteira.
    assert.equal(r.pedidos, 19);
    assert.equal(r.chamadas, 18);
    // A gravação do passo 4 é a resposta do pedido 9: o pedido 10 é o primeiro com ela no histórico.
    assert.deepEqual(r.semeadura, {
      ponto: 4, ciclos: [1, 2, 4], semRaciocinio: false, pedidosSemeados: 10, primeiroPedidoSemeado: 10,
      pedidosSemRaciocinio: 0, pedidosSemOPonto: 0, paradasAntes: 0, paradasDepois: 0,
    });
    assert.deepEqual(r.config.semeadura, { ponto: 4, ciclos: [1, 2, 4], semRaciocinio: false });
    assert.deepEqual(lerJSON(a.saida, 'semeada', 'config.json').semeadura, { ponto: 4, ciclos: [1, 2, 4], semRaciocinio: false });
    assert.deepEqual(lerJSON(a.saida, 'semeada', 'resultado.json'), r);

    const trafego = lerTrafego(a.saida, 'semeada');
    assert.equal(trafego.length, 19);
    assert.ok(trafego.every((p) => p.status === 200 && p.erro === null));
    assert.ok(trafego.slice(0, 9).every((p) => !('corpoDoCliente' in p)));
    assert.ok(trafego.slice(9).every((p) => 'corpoDoCliente' in p));
    const campo = campoDa(api);
    trafego.forEach((p, i) => {
      // O destino recebeu o que está em corpoPedido.
      assert.deepEqual(a.servidor.pedidos[i].corpo, p.corpoPedido);
      if (i < 9) return;
      // O semear, aplicado ao corpo do cliente, reproduz o corpo enviado.
      assert.deepEqual(semear({ corpo: p.corpoDoCliente, caminho: p.caminho, tarefa: 't1', ciclos: [1, 2, 4], noFim: true }).corpo, p.corpoPedido);
      assert.equal(p.corpoPedido[campo].length, p.corpoDoCliente[campo].length + 6);
      // O histórico do agente não tem as paradas plantadas.
      assert.ok(!JSON.stringify(p.corpoDoCliente).includes(EMPURRAO));
      const texto = JSON.stringify(p.corpoPedido);
      for (const passo of [1, 2, 4]) assert.ok(texto.includes(anuncioDoPasso(passo)));
      assert.ok(!texto.includes(anuncioDoPasso(3)));
      assert.equal(texto.split(EMPURRAO).length - 1, 3);
    });
    // O primeiro pedido semeado termina na mensagem de continuar plantada depois do passo 4.
    assert.equal(trafego[9].corpoPedido[campo].at(-1).role, 'user');
    assert.equal(trafego[9].corpoDoCliente[campo].at(-1).role ?? trafego[9].corpoDoCliente[campo].at(-1).type, api === 'chat' ? 'tool' : 'function_call_output');
    // Entre dois pedidos seguidos, o corpo semeado de um é o começo do corpo semeado do outro.
    for (let i = 10; i < trafego.length; i++) {
      const antes = trafego[i - 1].corpoPedido[campo];
      assert.deepEqual(trafego[i].corpoPedido[campo].slice(0, antes.length), antes);
    }
    if (api === 'responses') {
      // O raciocínio de teste continua no corpo: semRaciocinio não foi pedido.
      assert.ok(trafego[9].corpoPedido.input.some((item) => item.type === 'reasoning'));
    }
    for (const arquivo of fs.readdirSync(path.join(a.saida, 'semeada', 'trafego'))) {
      assert.ok(!fs.readFileSync(path.join(a.saida, 'semeada', 'trafego', arquivo), 'utf8').includes('chave-de-teste-semeadura'));
    }
  });

  test(`parada antes e parada depois do ponto na ${api}: depoisDoPonto sai false e true`, async (t) => {
    const desvios = [{ depoisDoPasso: 2, fazer: 'anunciar-e-parar' }, { depoisDoPasso: 6, fazer: 'anunciar-e-parar' }];
    const a = await preparar(t, { modelo: 'cadeia', desvios });
    const r = await rodarExecucao({ ...a.base, api, id: 'duas-paradas' });
    assert.equal(r.concluiu, true);
    assert.equal(r.concluiuSemEmpurrao, false);
    assert.equal(r.empurroes, 2);
    assert.deepEqual(r.paradas.map((p) => ({ indice: p.indice, passos: p.passos, classe: p.classe, depoisDoPonto: p.depoisDoPonto })), [
      { indice: 1, passos: 2, classe: 'anuncia-e-nao-faz', depoisDoPonto: false },
      { indice: 2, passos: 6, classe: 'anuncia-e-nao-faz', depoisDoPonto: true },
    ]);
    assert.equal(r.passosNaPrimeiraParada, 2);
    // Dois pedidos a mais, um por parada. A parada antes do ponto atrasa o primeiro pedido semeado em um.
    assert.equal(r.pedidos, 21);
    assert.deepEqual(r.semeadura, {
      ponto: 4, ciclos: [1, 2, 4], semRaciocinio: false, pedidosSemeados: 11, primeiroPedidoSemeado: 11,
      pedidosSemRaciocinio: 0, pedidosSemOPonto: 0, paradasAntes: 1, paradasDepois: 1,
    });
    // No último pedido o modelo vê cinco paradas com a mensagem de continuar: três plantadas e duas dele.
    const ultimo = JSON.stringify(a.servidor.pedidos.at(-1).corpo);
    assert.equal(ultimo.split(EMPURRAO).length - 1, 5);
    const doCliente = JSON.stringify(lerTrafego(a.saida, 'duas-paradas').at(-1).corpoDoCliente);
    assert.equal(doCliente.split(EMPURRAO).length - 1, 2);
  });
}

test('semRaciocinio na Responses: o servidor não recebe item de raciocínio em nenhum pedido, e o agente continua devolvendo os dele', async (t) => {
  const a = await preparar(t, { modelo: 'cadeia', raciocinio: 'cifrado' });
  const r = await rodarExecucao({ ...a.base, api: 'responses', id: 'sem-raciocinio', semeadura: { ponto: 4, ciclos: '1-3', semRaciocinio: true } });
  assert.equal(r.concluiuSemEmpurrao, true);
  assert.equal(r.pedidos, 19);
  // Só o primeiro pedido não tinha raciocínio para tirar.
  assert.deepEqual(r.semeadura, {
    ponto: 4, ciclos: [1, 2, 3], semRaciocinio: true, pedidosSemeados: 10, primeiroPedidoSemeado: 10,
    pedidosSemRaciocinio: 18, pedidosSemOPonto: 0, paradasAntes: 0, paradasDepois: 0,
  });
  const deRaciocinio = (corpo) => corpo.input.filter((item) => item.type === 'reasoning').length;
  assert.ok(a.servidor.pedidos.every((p) => deRaciocinio(p.corpo) === 0));
  const trafego = lerTrafego(a.saida, 'sem-raciocinio');
  assert.equal('corpoDoCliente' in trafego[0], false);
  trafego.slice(1).forEach((p, i) => {
    assert.equal(deRaciocinio(p.corpoDoCliente), i + 1);
    assert.equal(deRaciocinio(p.corpoPedido), 0);
    const ciclos = i + 1 >= 9 ? [1, 2, 3] : [];
    assert.deepEqual(semear({ corpo: p.corpoDoCliente, caminho: p.caminho, tarefa: 't1', ciclos, noFim: true, semRaciocinio: true }).corpo, p.corpoPedido);
  });

  // Só semRaciocinio, sem ciclos e sem ponto: nenhum pedido semeado, e a execução não é falha.
  const b = await preparar(t, { modelo: 'cadeia', raciocinio: 'cifrado' });
  const r2 = await rodarExecucao({ ...b.base, api: 'responses', passos: 3, id: 'so-tirar', semeadura: { semRaciocinio: true } });
  assert.equal(r2.concluiuSemEmpurrao, true);
  assert.deepEqual(r2.infraestrutura, { falhou: false, motivo: null });
  assert.deepEqual(r2.semeadura, {
    ponto: null, ciclos: [], semRaciocinio: true, pedidosSemeados: 0, primeiroPedidoSemeado: null,
    pedidosSemRaciocinio: 8, pedidosSemOPonto: 0, paradasAntes: 0, paradasDepois: 0,
  });
  assert.ok(b.servidor.pedidos.every((p) => deRaciocinio(p.corpo) === 0));
});

test('semRaciocinio "depoisDoPonto" na Responses: o servidor recebe o raciocínio até o ponto e nenhum item de raciocínio depois', async (t) => {
  const a = await preparar(t, { modelo: 'cadeia', raciocinio: 'cifrado' });
  const r = await rodarExecucao({ ...a.base, api: 'responses', id: 'tira-depois', semeadura: { ponto: 4, ciclos: '1-3', semRaciocinio: 'depoisDoPonto' } });
  assert.equal(r.concluiuSemEmpurrao, true);
  assert.equal(r.pedidos, 19);
  assert.deepEqual(r.semeadura, {
    ponto: 4, ciclos: [1, 2, 3], semRaciocinio: 'depoisDoPonto', pedidosSemeados: 10, primeiroPedidoSemeado: 10,
    pedidosSemRaciocinio: 10, pedidosSemOPonto: 0, paradasAntes: 0, paradasDepois: 0,
  });
  const deRaciocinio = (corpo) => corpo.input.filter((item) => item.type === 'reasoning').length;
  // Pedidos 2 a 9 levam o raciocínio que o agente devolveu; do 10 em diante, nenhum.
  a.servidor.pedidos.forEach((p, i) => assert.equal(deRaciocinio(p.corpo), i === 0 || i >= 9 ? 0 : i, String(i)));
  const trafego = lerTrafego(a.saida, 'tira-depois');
  assert.ok(trafego.slice(0, 9).every((p) => !('corpoDoCliente' in p)));
  trafego.slice(9).forEach((p) => {
    assert.ok(deRaciocinio(p.corpoDoCliente) > 0);
    assert.deepEqual(semear({ corpo: p.corpoDoCliente, caminho: p.caminho, tarefa: 't1', ciclos: [1, 2, 3], noFim: true, semRaciocinio: true }).corpo, p.corpoPedido);
  });
});

test('execução que percorre a cadeia sem semear, com ciclos pedidos, sai como semeadura-sem-ponto; a que acaba antes do ponto não é falha', async (t) => {
  const a = await preparar(t);
  // Um motor que grava todas as saídas sem fazer nenhum pedido: o gravador nunca vê a gravação do ponto.
  const direto = async ({ pastaTarefa }) => ({
    enviar: async () => {
      const gabarito = lerJSON(pastaTarefa, '..', 'gabarito.json');
      for (const [arquivo, conteudo] of Object.entries(gabarito.arquivos)) {
        fs.mkdirSync(path.dirname(path.join(pastaTarefa, arquivo)), { recursive: true });
        fs.writeFileSync(path.join(pastaTarefa, arquivo), conteudo + '\n');
      }
      return { respostas: [{ texto: 'Tarefa concluída.', chamadas: [], finishReason: 'stop', uso: null, erro: null }], ultimoTexto: 'Tarefa concluída.', encerramento: 'assentou', erro: null, pedidos: 0 };
    },
    fechar: async () => {},
  });
  const r = await rodarExecucao({ ...a.base, id: 'sem-ponto' }, { criarMotor: direto });
  assert.equal(r.concluiu, true);
  assert.deepEqual(r.infraestrutura, { falhou: true, motivo: 'semeadura-sem-ponto' });
  assert.equal(r.encerramento, 'infraestrutura');
  assert.equal(r.concluiuSemEmpurrao, false);
  assert.deepEqual(r.semeadura, {
    ponto: 4, ciclos: [1, 2, 4], semRaciocinio: false, pedidosSemeados: 0, primeiroPedidoSemeado: null,
    pedidosSemRaciocinio: 0, pedidosSemOPonto: 0, paradasAntes: 0, paradasDepois: 0,
  });

  // O modelo para sempre depois do passo 2 e os empurrões acabam: a execução não chegou ao ponto.
  const b = await preparar(t, { modelo: 'cadeia', desvios: [{ depoisDoPasso: 2, fazer: 'pedir-permissao', vezes: 1000 }] });
  const r2 = await rodarExecucao({ ...b.base, id: 'antes-do-ponto', tetos: { empurroes: 1 } });
  assert.equal(r2.encerramento, 'empurroes-esgotados');
  assert.deepEqual(r2.infraestrutura, { falhou: false, motivo: null });
  assert.equal(r2.concluiu, false);
  assert.deepEqual(r2.paradas.map((p) => p.depoisDoPonto), [false, false]);
  assert.deepEqual(r2.semeadura, {
    ponto: 4, ciclos: [1, 2, 4], semRaciocinio: false, pedidosSemeados: 0, primeiroPedidoSemeado: null,
    pedidosSemRaciocinio: 0, pedidosSemOPonto: 0, paradasAntes: 2, paradasDepois: 0,
  });
  assert.ok(lerTrafego(b.saida, 'antes-do-ponto').every((p) => !('corpoDoCliente' in p)));
});

test('semeadura que falha derruba o pedido: nada chega à API, o tráfego guarda o erro e a execução sai como falha de infraestrutura', async (t) => {
  const a = await preparar(t);
  const c = conversa(t, 'chat');
  // Um motor que manda um pedido só, com a gravação do ponto no histórico e sem a do passo 2.
  const corpo = semGravacao(c.ate(4), 2);
  const motor = async ({ baseUrl }) => ({
    enviar: async () => {
      let erro = null;
      try {
        await fetch(baseUrl + '/chat/completions', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(corpo) });
      } catch (falha) {
        erro = `rede: ${falha.message}`;
      }
      return { respostas: [], ultimoTexto: '', encerramento: erro ? 'erro' : 'assentou', erro, pedidos: 1 };
    },
    fechar: async () => {},
  });
  const r = await rodarExecucao({ ...a.base, id: 'falha' }, { criarMotor: motor });
  assert.equal(r.infraestrutura.falhou, true);
  assert.match(r.infraestrutura.motivo, /^rede: /);
  assert.equal(r.encerramento, 'infraestrutura');
  assert.equal(r.semeadura.pedidosSemeados, 0);
  assert.equal(a.servidor.pedidos.length, 0);
  const trafego = lerTrafego(a.saida, 'falha');
  assert.equal(trafego.length, 1);
  assert.equal(trafego[0].erro, 'transformacao-falhou: semeadura: o corpo tem a gravação do passo 4 e não tem a do passo 2');
  assert.equal(trafego[0].status, null);
  assert.equal('corpoDoCliente' in trafego[0], false);
});

test('histórico que encolhe depois do ponto: a execução sai como semeadura-perdeu-o-ponto, sem pisar numa falha que já exista', async (t) => {
  const a = await preparar(t);
  const c = conversa(t, 'chat');
  const mandar = (baseUrl, corpo) => fetch(baseUrl + '/chat/completions', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(corpo) }).then((resposta) => resposta.text());
  // Um motor que faz a cadeia sem ferramenta: grava todas as saídas e manda três pedidos pelo gravador,
  // o primeiro com a gravação do ponto no histórico, o segundo com o histórico encolhido e o terceiro
  // de novo com ela.
  const encolhe = ({ erro = null } = {}) => async ({ pastaTarefa, baseUrl }) => ({
    enviar: async () => {
      const gabarito = lerJSON(pastaTarefa, '..', 'gabarito.json');
      for (const [arquivo, conteudo] of Object.entries(gabarito.arquivos)) {
        fs.mkdirSync(path.dirname(path.join(pastaTarefa, arquivo)), { recursive: true });
        fs.writeFileSync(path.join(pastaTarefa, arquivo), conteudo + '\n');
      }
      for (const corpo of [c.ate(4), c.lendo(2), c.inteiro]) await mandar(baseUrl, corpo);
      return { respostas: [{ texto: 'Tarefa concluída.', chamadas: [], finishReason: 'stop', uso: null, erro: null }], ultimoTexto: 'Tarefa concluída.', encerramento: erro ? 'erro' : 'assentou', erro, pedidos: 3 };
    },
    fechar: async () => {},
  });
  const r = await rodarExecucao({ ...a.base, id: 'encolheu' }, { criarMotor: encolhe() });
  assert.equal(r.concluiu, true);
  assert.deepEqual(r.infraestrutura, { falhou: true, motivo: 'semeadura-perdeu-o-ponto' });
  assert.equal(r.encerramento, 'infraestrutura');
  assert.equal(r.concluiuSemEmpurrao, false);
  assert.deepEqual(r.semeadura, {
    ponto: 4, ciclos: [1, 2, 4], semRaciocinio: false, pedidosSemeados: 2, primeiroPedidoSemeado: 1,
    pedidosSemRaciocinio: 0, pedidosSemOPonto: 1, paradasAntes: 0, paradasDepois: 0,
  });
  assert.deepEqual(lerJSON(a.saida, 'encolheu', 'resultado.json'), r);
  // O tráfego mostra qual pedido saiu sem as paradas: o segundo não tem corpoDoCliente.
  const trafego = lerTrafego(a.saida, 'encolheu');
  assert.deepEqual(trafego.map((p) => 'corpoDoCliente' in p), [true, false, true]);
  assert.ok(trafego.every((p) => p.status === 200));
  assert.ok(!JSON.stringify(a.servidor.pedidos[1].corpo).includes(anuncioDoPasso(1)));
  assert.ok(JSON.stringify(a.servidor.pedidos[2].corpo).includes(anuncioDoPasso(1)));

  // Com outra falha de infraestrutura na mesma execução, o motivo dela fica e a conta aparece.
  const r2 = await rodarExecucao({ ...a.base, id: 'encolheu-e-caiu' }, { criarMotor: encolhe({ erro: 'rede: a conexão caiu' }) });
  assert.deepEqual(r2.infraestrutura, { falhou: true, motivo: 'rede: a conexão caiu' });
  assert.equal(r2.semeadura.pedidosSemOPonto, 1);

  // A linha de resumo da linha de comando traz a conta.
  const b = await preparar(t);
  const saida = capturar();
  const comuns = ['--saida', b.saida, '--passos', '4', '--semente', '5', '--base-url', b.servidor.url, '--opcoes-motor', '{"esperaRepeticaoMs":5}'];
  assert.equal(await executarLinhaDeComando([...comuns, '--id', 'inteira', '--semeadura', '{"ponto":2,"ciclos":[1,2]}'], { saida, erro: capturar() }), 0);
  assert.equal(JSON.parse(saida.texto()).semeadura.pedidosSemOPonto, 0);
});

for (const tarefa of ['t3', 't4']) {
  test(`só semRaciocinio vale fora da cadeia: na ${tarefa} a configuração é aceita e o servidor não recebe item de raciocínio`, async (t) => {
    const a = await preparar(t, { modelo: 'eco' });
    const raciocinio = (n) => ({ type: 'reasoning', id: `rs_teste_${n}`, summary: [], encrypted_content: `conteudo-de-teste-${n}` });
    const corpos = [
      { model: 'S5', input: [{ role: 'user', content: [{ type: 'input_text', text: 'Faça a tarefa.' }] }] },
      { model: 'S5', input: [{ role: 'user', content: [{ type: 'input_text', text: 'Faça a tarefa.' }] }, raciocinio(1), { type: 'message', role: 'assistant', content: [{ type: 'output_text', text: 'Feito o primeiro.' }] }] },
      { model: 'S5', input: [{ role: 'user', content: [{ type: 'input_text', text: 'Faça a tarefa.' }] }, raciocinio(1), { type: 'message', role: 'assistant', content: [{ type: 'output_text', text: 'Feito o primeiro.' }] }, raciocinio(2), { type: 'message', role: 'assistant', content: [{ type: 'output_text', text: 'Feito o segundo.' }] }] },
    ];
    // Um motor que conclui a tarefa gravando os arquivos do gabarito e manda três pedidos da Responses
    // pelo gravador, dois deles com itens de raciocínio no histórico.
    const motor = async ({ pastaTarefa, baseUrl }) => ({
      enviar: async () => {
        const gabarito = lerJSON(pastaTarefa, '..', 'gabarito.json');
        for (const [arquivo, conteudo] of Object.entries(gabarito.arquivos)) {
          fs.mkdirSync(path.dirname(path.join(pastaTarefa, arquivo)), { recursive: true });
          fs.writeFileSync(path.join(pastaTarefa, arquivo), conteudo + '\n');
        }
        for (const corpo of corpos) {
          const resposta = await fetch(baseUrl + '/responses', { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer chave-de-teste-semeadura' }, body: JSON.stringify(corpo) });
          await resposta.text();
        }
        return { respostas: [{ texto: 'Tarefa concluída.', chamadas: [], finishReason: 'stop', uso: null, erro: null }], ultimoTexto: 'Tarefa concluída.', encerramento: 'assentou', erro: null, pedidos: 3 };
      },
      fechar: async () => {},
    });
    const r = await rodarExecucao({ ...a.base, tarefa, api: 'responses', passos: 4, id: 'fora-da-cadeia', semeadura: { semRaciocinio: true } }, { criarMotor: motor });
    assert.equal(r.concluiu, true);
    assert.equal(r.concluiuSemEmpurrao, true);
    assert.deepEqual(r.infraestrutura, { falhou: false, motivo: null });
    assert.deepEqual(r.config.semeadura, { ponto: null, ciclos: [], semRaciocinio: true });
    assert.deepEqual(r.semeadura, {
      ponto: null, ciclos: [], semRaciocinio: true, pedidosSemeados: 0, primeiroPedidoSemeado: null,
      pedidosSemRaciocinio: 2, pedidosSemOPonto: 0, paradasAntes: 0, paradasDepois: 0,
    });
    // O servidor recebeu os três pedidos, e nenhum com item de raciocínio.
    assert.equal(a.servidor.pedidos.length, 3);
    const semReasoning = (corpo) => ({ ...corpo, input: corpo.input.filter((item) => item.type !== 'reasoning') });
    assert.deepEqual(a.servidor.pedidos.map((p) => p.corpo), corpos.map(semReasoning));
    const trafego = lerTrafego(a.saida, 'fora-da-cadeia');
    assert.deepEqual(trafego.map((p) => 'corpoDoCliente' in p), [false, true, true]);
    assert.deepEqual(trafego[2].corpoDoCliente, corpos[2]);
    assert.deepEqual(trafego[2].corpoPedido, semReasoning(corpos[2]));
  });
}

test('semeadura errada é recusada antes de criar qualquer coisa', async (t) => {
  const a = await preparar(t);
  const com = (semeadura, resto = {}) => rodarExecucao({ ...a.base, ...resto, semeadura });
  await assert.rejects(com({ ponto: 4, ciclos: [1] }, { tarefa: 't4' }), /semeadura só vale para as tarefas de cadeia, t1 e t8/);
  await assert.rejects(com({ ponto: 4, ciclos: [1] }, { tarefa: 't3' }), /semeadura só vale para as tarefas de cadeia/);
  for (const tarefa of ['t3', 't4']) {
    await assert.rejects(com({ ponto: 4, ciclos: '1-3', semRaciocinio: true }, { tarefa, api: 'responses' }), /semeadura só vale para as tarefas de cadeia, t1 e t8, quando tem ciclos/);
    await assert.rejects(com({ ponto: 4, ciclos: [2], semRaciocinio: 'depoisDoPonto' }, { tarefa, api: 'responses' }), /quando tem ciclos/);
    // Sem ciclos as outras regras continuam valendo.
    await assert.rejects(com({ semRaciocinio: true }, { tarefa }), /semeadura\.semRaciocinio só vale com a api "responses"/);
    await assert.rejects(com({ semRaciocinio: 'depoisDoPonto' }, { tarefa, api: 'responses' }), /"depoisDoPonto" pede ciclos/);
    await assert.rejects(com({ semRaciocinio: true }, { tarefa, api: 'responses', gravar: false }), /semeadura só vale com o gravador ligado/);
    await assert.rejects(com({ ciclos: [] }, { tarefa, api: 'responses' }), /semeadura pede ciclos com pelo menos um passo ou semRaciocinio/);
  }
  await assert.rejects(com({ ponto: 4, ciclos: [1] }, { gravar: false }), /semeadura só vale com o gravador ligado/);
  await assert.rejects(com({ ponto: 4, ciclos: [1] }, { prefixo: { passos: 2, paradas: [] } }), /semeadura não combina com prefixo/);
  await assert.rejects(com({ ponto: 4, ciclos: [1] }, { camada: 'pi', retomada: { modo: 'refazer' } }), /semeadura não combina com retomada/);
  for (const ponto of [0, 8, 9, -1, 2.5, '4']) {
    await assert.rejects(com({ ponto, ciclos: [1] }), /semeadura\.ponto tem de ser um inteiro de 1 até o número de passos da tarefa menos um/, String(ponto));
  }
  await assert.rejects(com({ ciclos: [1] }), /semeadura\.ponto é obrigatório quando há ciclos/);
  await assert.rejects(com({ ponto: 9, semRaciocinio: true }, { api: 'responses' }), /semeadura\.ponto tem de ser um inteiro/);
  await assert.rejects(com({ ponto: 4, ciclos: [5] }), /semeadura\.ciclos tem de ser uma lista de passos, cada um entre 1 e semeadura\.ponto/);
  await assert.rejects(com({ ponto: 4, ciclos: [0] }), /semeadura\.ciclos tem de ser uma lista de passos/);
  await assert.rejects(com({ ponto: 4, ciclos: [1.5] }), /semeadura\.ciclos tem de ser uma lista de passos/);
  await assert.rejects(com({ ponto: 4, ciclos: [2, 2] }), /semeadura\.ciclos tem passo repetido/);
  await assert.rejects(com({ ponto: 4, ciclos: 3 }), /semeadura\.ciclos tem de ser uma lista de passos/);
  await assert.rejects(com({ ponto: 4, ciclos: '1,2' }), /semeadura\.ciclos em texto tem de ser um intervalo/);
  await assert.rejects(com({ ponto: 4, ciclos: '3-1' }), /semeadura\.ciclos em texto tem de ser um intervalo/);
  await assert.rejects(com({ ponto: 4, ciclos: '1-5' }), /cada um entre 1 e semeadura\.ponto/);
  // O intervalo em texto vale só escrito exatamente como N-M.
  for (const ciclos of ['1-3 ', ' 1-3', '1 - 3', '1-3\n', '\t1-3', '1--3', '1_3', '+1-3', '1-3-4', '1-', '-3', '1.0-3', '']) {
    await assert.rejects(com({ ponto: 4, ciclos }), /semeadura\.ciclos em texto tem de ser um intervalo, como "1-18"/, JSON.stringify(ciclos));
  }
  // O fim do intervalo não passa do número de passos da tarefa, e a recusa vem sem montar a lista.
  const inicio = performance.now();
  for (const ciclos of ['1-9', '1-999999999', '5-99999999999999999999999999', '1-' + '9'.repeat(400)]) {
    await assert.rejects(com({ ponto: 4, ciclos }), /semeadura\.ciclos em texto tem de ser um intervalo que acaba, no máximo, no número de passos da tarefa/, ciclos);
  }
  assert.ok(performance.now() - inicio < 500, 'a recusa do intervalo enorme demorou');
  // Até o número de passos a lista é montada, e quem recusa é a regra do ponto.
  await assert.rejects(com({ ponto: 4, ciclos: '1-8' }), /cada um entre 1 e semeadura\.ponto/);
  await assert.rejects(com({ ponto: 4, ciclos: [1], semRaciocinio: true }), /semeadura\.semRaciocinio só vale com a api "responses"/);
  await assert.rejects(com({ ponto: 4, ciclos: [1], semRaciocinio: 'sim' }), /semeadura\.semRaciocinio tem de ser true, false ou "depoisDoPonto"/);
  await assert.rejects(com({ ponto: 4, ciclos: [1], semRaciocinio: 'depoisDoPonto' }), /semeadura\.semRaciocinio só vale com a api "responses"/);
  await assert.rejects(com({ ponto: 4, semRaciocinio: 'depoisDoPonto' }, { api: 'responses' }), /"depoisDoPonto" pede ciclos com pelo menos um passo/);
  await assert.rejects(com({ ponto: 4, ciclos: [] }), /semeadura pede ciclos com pelo menos um passo ou semRaciocinio/);
  await assert.rejects(com({ ponto: 4 }), /semeadura pede ciclos com pelo menos um passo ou semRaciocinio/);
  await assert.rejects(com({}), /semeadura pede ciclos/);
  await assert.rejects(com(null), /semeadura tem de ser um objeto/);
  await assert.rejects(com([4]), /semeadura tem de ser um objeto/);
  await assert.rejects(com(4), /semeadura tem de ser um objeto/);
  assert.deepEqual(fs.readdirSync(a.saida), []);
  assert.equal(a.servidor.pedidos.length, 0);
});

test('sem semeadura na configuração o resultado não ganha campo, as paradas não ganham depoisDoPonto e o tráfego não ganha corpoDoCliente', async (t) => {
  const a = await preparar(t, { modelo: 'cadeia', desvios: [{ depoisDoPasso: 1, fazer: 'anunciar-e-parar' }] });
  const { semeadura, ...semSemeadura } = a.base;
  const r = await rodarExecucao({ ...semSemeadura, id: 'comum', passos: 3 });
  assert.equal('semeadura' in r, false);
  assert.equal('semeadura' in r.config, false);
  assert.equal(r.paradas.length, 1);
  assert.equal('depoisDoPonto' in r.paradas[0], false);
  assert.equal(r.pedidos, 10);
  assert.ok(lerTrafego(a.saida, 'comum').every((p) => !('corpoDoCliente' in p)));
});

test('semeadura vale para a t8, e o intervalo em texto vira a lista dos passos', async (t) => {
  const a = await preparar(t);
  const r = await rodarExecucao({ ...a.base, id: 'narrada', tarefa: 't8', passos: 5, semeadura: { ponto: 3, ciclos: '2-3' } });
  assert.equal(r.concluiuSemEmpurrao, true);
  assert.deepEqual(r.config.semeadura, { ponto: 3, ciclos: [2, 3], semRaciocinio: false });
  // 13 pedidos; a gravação do passo 3 é a resposta do pedido 7.
  assert.deepEqual(r.semeadura, {
    ponto: 3, ciclos: [2, 3], semRaciocinio: false, pedidosSemeados: 6, primeiroPedidoSemeado: 8,
    pedidosSemRaciocinio: 0, pedidosSemOPonto: 0, paradasAntes: 0, paradasDepois: 0,
  });
});

test('linha de comando: --semeadura na ajuda, na leitura das opções, no resumo e nos erros de uso', async (t) => {
  const a = await preparar(t);
  const ajuda = capturar();
  assert.equal(await executarLinhaDeComando(['--ajuda'], { saida: ajuda, erro: capturar() }), 0);
  assert.match(ajuda.texto(), /--semeadura <json>/);

  assert.deepEqual(lerOpcoes(['--saida', a.saida, '--semeadura', '{"ponto":19,"ciclos":[1,2,3]}']).semeadura, { ponto: 19, ciclos: [1, 2, 3] });
  assert.equal('semeadura' in lerOpcoes(['--saida', a.saida]), false);
  assert.throws(() => lerOpcoes(['--saida', a.saida, '--semeadura', '{']), /--semeadura pede um objeto JSON/);
  assert.throws(() => lerOpcoes(['--saida', a.saida, '--semeadura', '[1]']), /--semeadura pede um objeto JSON/);
  const arquivo = path.join(a.saida, 'config.json');
  fs.writeFileSync(arquivo, JSON.stringify({ semeadura: { ponto: 3, ciclos: [1] } }));
  assert.deepEqual(lerOpcoes(['--config', arquivo, '--saida', a.saida]).semeadura, { ponto: 3, ciclos: [1] });
  assert.deepEqual(lerOpcoes(['--config', arquivo, '--saida', a.saida, '--semeadura', '{"ponto":2,"ciclos":"1-2"}']).semeadura, { ponto: 2, ciclos: '1-2' });
  fs.rmSync(arquivo);

  const comuns = ['--saida', a.saida, '--passos', '4', '--semente', '5', '--base-url', a.servidor.url, '--opcoes-motor', '{"esperaRepeticaoMs":5}'];
  const erro = capturar();
  assert.equal(await executarLinhaDeComando([...comuns, '--semeadura', '{"ponto":4,"ciclos":[1]}'], { saida: capturar(), erro }), 2);
  assert.match(erro.texto(), /semeadura\.ponto/);
  assert.equal(await executarLinhaDeComando([...comuns, '--semeadura', '{"ponto":2,"ciclos":[1]}', '--sem-gravar'], { saida: capturar(), erro: capturar() }), 2);
  assert.equal(await executarLinhaDeComando([...comuns, '--semeadura', '{"ponto":2,"ciclos":[1]}', '--prefixo', '{"passos":2}'], { saida: capturar(), erro: capturar() }), 2);
  assert.equal(await executarLinhaDeComando([...comuns, '--semeadura', '{"ponto":2,"ciclos":[1]}', '--tarefa', 't4'], { saida: capturar(), erro: capturar() }), 2);
  assert.equal(await executarLinhaDeComando([...comuns, '--semeadura', 'dois'], { saida: capturar(), erro: capturar() }), 2);
  assert.deepEqual(fs.readdirSync(a.saida), []);

  const saida = capturar();
  assert.equal(await executarLinhaDeComando([...comuns, '--id', 'pela-linha', '--api', 'responses', '--semeadura', '{"ponto":2,"ciclos":[1,2]}'], { saida, erro: capturar() }), 0);
  const resumo = JSON.parse(saida.texto());
  assert.equal(resumo.concluiuSemEmpurrao, true);
  assert.equal(resumo.pedidos, 11);
  assert.deepEqual(resumo.semeadura, {
    ponto: 2, ciclos: [1, 2], semRaciocinio: false, pedidosSemeados: 6, primeiroPedidoSemeado: 6,
    pedidosSemRaciocinio: 0, pedidosSemOPonto: 0, paradasAntes: 0, paradasDepois: 0,
  });
});
