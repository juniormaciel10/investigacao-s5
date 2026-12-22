import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { conferirExecucao, tabelar, paraTexto, executarLinhaDeComando, ErroDeLeitura } from './tabela-semeadura.mjs';
import { rodarExecucao } from './rodar.mjs';
import { iniciarServidorFalso } from '../servidor-falso/servidor.mjs';
import { permutacaoExata, fisherExato } from '../analise/estatistica.mjs';
import { anuncioDoPasso } from '../reenvio/semear.mjs';

process.env.MARITACA_API_KEY = 'chave-de-teste-tabela';

const RAIZ = fs.mkdtempSync(path.join(os.tmpdir(), 'kit-tabela-semeadura-'));
after(() => fs.rmSync(RAIZ, { recursive: true, force: true }));

const lerJSON = (...partes) => JSON.parse(fs.readFileSync(path.join(...partes), 'utf8'));
const gravarJSON = (arquivo, valor) => fs.writeFileSync(arquivo, JSON.stringify(valor, null, 2) + '\n');
const perto = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} != ${b}`);

function capturar() {
  const partes = [];
  return { write: (texto) => partes.push(String(texto)), texto: () => partes.join('') };
}

function chamar(argumentos) {
  const saida = capturar();
  const erro = capturar();
  const codigo = executarLinhaDeComando(argumentos, { saida, erro });
  return { codigo, saida: saida.texto(), erro: erro.texto() };
}

const PARA = (passo) => ({ depoisDoPasso: passo, fazer: 'anunciar-e-parar' });
const PARA_SEMPRE = (passo) => ({ depoisDoPasso: passo, fazer: 'pedir-permissao', vezes: 1000 });
const UM = { ponto: 3, ciclos: [3] };
const TRES = { ponto: 3, ciclos: '1-3' };

// Um motor que grava todas as saídas sem fazer nenhum pedido: a cadeia termina sem nenhum pedido semeado.
const semPedidos = async ({ pastaTarefa }) => ({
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

// As execuções dos dois lotes de teste. Cada uma roda na bancada, com o agente mínimo, contra um
// servidor falso com os desvios dela. A célula "a" planta uma parada e a "b" planta três.
const PLANO = {
  'lote-chat': [
    { id: 'a-s1', celula: 'a', semeadura: UM },
    { id: 'a-s2', celula: 'a', semeadura: UM },
    // Para sempre depois do passo 4 e os empurrões acabam: duas paradas depois do ponto e um teto.
    { id: 'a-s3', celula: 'a', semeadura: UM, desvios: [PARA_SEMPRE(4)], tetos: { empurroes: 1 } },
    // Para sempre depois do passo 1: não chega ao ponto.
    { id: 'a-s4', celula: 'a', semeadura: UM, desvios: [PARA_SEMPRE(1)], tetos: { empurroes: 1 } },
    { id: 'b-s1', celula: 'b', semeadura: TRES, desvios: [PARA(4)] },
    { id: 'b-s2', celula: 'b', semeadura: TRES, desvios: [PARA(4), PARA(5)] },
    { id: 'b-s3', celula: 'b', semeadura: TRES, desvios: [PARA(1), PARA(5)] },
    // Falha de infraestrutura: a cadeia termina sem nenhum pedido semeado.
    { id: 'b-s4', celula: 'b', semeadura: TRES, criarMotor: semPedidos },
  ],
  'lote-responses': [
    { id: 'a-s1', celula: 'a', semeadura: UM },
    { id: 'a-s2', celula: 'a', semeadura: UM },
    { id: 'b-s1', celula: 'b', semeadura: { ...TRES, semRaciocinio: 'depoisDoPonto' }, desvios: [PARA(4)] },
    { id: 'b-s2', celula: 'b', semeadura: { ...TRES, semRaciocinio: true } },
  ],
};

async function montarLotes() {
  for (const [lote, execucoes] of Object.entries(PLANO)) {
    const responses = lote === 'lote-responses';
    for (const [i, e] of execucoes.entries()) {
      const servidor = await iniciarServidorFalso({ roteiro: { modelo: 'cadeia', raciocinio: responses ? 'cifrado' : 'nenhum', ...(e.desvios ? { desvios: e.desvios } : {}) } });
      try {
        await rodarExecucao({
          tarefa: 't1', semente: i + 1, passos: 6, camada: 'agente-minimo', api: responses ? 'responses' : 'chat', modelo: responses ? 'S5-nano' : 'S5', esforco: 'low',
          baseUrl: servidor.url, saida: path.join(RAIZ, lote), id: e.id, celula: e.celula, opcoesMotor: { esperaRepeticaoMs: 5 }, semeadura: e.semeadura,
          ...(e.tetos ? { tetos: e.tetos } : {}),
        }, e.criarMotor ? { criarMotor: e.criarMotor } : undefined);
      } finally {
        await servidor.fechar();
      }
    }
  }
  // Uma execução que ficou pela metade: tem config.json e não tem resultado.json.
  fs.cpSync(path.join(RAIZ, 'lote-chat', 'a-s1'), path.join(RAIZ, 'lote-chat', 'a-s5'), { recursive: true });
  fs.rmSync(path.join(RAIZ, 'lote-chat', 'a-s5', 'resultado.json'));
  // Uma pasta que não é execução, e um arquivo solto.
  fs.mkdirSync(path.join(RAIZ, 'lote-chat', 'anotacoes'));
  fs.writeFileSync(path.join(RAIZ, 'lote-chat', 'estado.json'), '{}\n');
  return { chat: path.join(RAIZ, 'lote-chat'), responses: path.join(RAIZ, 'lote-responses') };
}

let prontos = null;
const lotes = () => (prontos ??= montarLotes());

// Cópia de uma execução, para plantar um defeito sem mexer na original.
let copias = 0;
function copiar(origem) {
  const destino = path.join(RAIZ, 'copias', `c${++copias}`, path.basename(origem));
  fs.cpSync(origem, destino, { recursive: true });
  return destino;
}

// Muda um arquivo de trafego/ de uma cópia da execução e devolve a conferência dela.
function comDefeito(origem, numero, mudar) {
  const pasta = copiar(origem);
  const arquivo = path.join(pasta, 'trafego', `${String(numero).padStart(4, '0')}.json`);
  const pedido = lerJSON(arquivo);
  mudar(pedido);
  gravarJSON(arquivo, pedido);
  return conferirExecucao(pasta);
}

test('conferirExecucao: as execuções boas passam, nas duas APIs e com as três regras de raciocínio', async () => {
  const l = await lotes();
  const boa = conferirExecucao(path.join(l.chat, 'b-s1'));
  assert.deepEqual(boa, {
    execucao: 'b-s1', api: 'chat', modelo: 'S5', celula: 'b', semente: 5, semRaciocinio: false, valida: true, chegouAoPonto: true,
    pedidos: 16, statusRuins: 0, semFimDoFluxo: 0, primeiroPedidoSemeado: 8, pedidosDepoisDoPonto: 9,
    fechoDoPrimeiro: ['tool', 'assistant', 'tool'], paradasAntes: 0, paradasDepois: 1, problemas: [], maisProblemas: 0,
  });
  for (const [lote, id, esperado] of [
    ['chat', 'a-s1', { paradasDepois: 0, pedidos: 15, pedidosDepoisDoPonto: 8 }],
    ['chat', 'a-s3', { paradasDepois: 2, primeiroPedidoSemeado: 8 }],
    ['chat', 'b-s2', { paradasDepois: 2, pedidos: 17 }],
    // A parada antes do ponto atrasa o primeiro pedido semeado em um.
    ['chat', 'b-s3', { paradasAntes: 1, paradasDepois: 1, primeiroPedidoSemeado: 9 }],
    ['responses', 'a-s1', { semRaciocinio: false, paradasDepois: 0, fechoDoPrimeiro: ['reasoning', 'function_call', 'function_call_output'] }],
    ['responses', 'b-s1', { semRaciocinio: 'depoisDoPonto', paradasDepois: 1 }],
    ['responses', 'b-s2', { semRaciocinio: true, paradasDepois: 0, pedidosDepoisDoPonto: 8 }],
  ]) {
    const r = conferirExecucao(path.join(l[lote], id));
    assert.deepEqual(r.problemas, [], `${lote}/${id}`);
    assert.equal(r.valida, true);
    assert.equal(r.chegouAoPonto, true);
    for (const [campo, valor] of Object.entries(esperado)) assert.deepEqual(r[campo], valor, `${lote}/${id}: ${campo}`);
  }
  // A que não chegou ao ponto não tem o que conferir depois dele: vale, sem medida.
  const antes = conferirExecucao(path.join(l.chat, 'a-s4'));
  assert.deepEqual([antes.valida, antes.chegouAoPonto, antes.primeiroPedidoSemeado, antes.pedidosDepoisDoPonto, antes.paradasAntes, antes.paradasDepois], [true, false, null, 0, 2, 0]);
  // A conferência só lê.
  const pasta = path.join(l.chat, 'b-s1');
  const listar = () => fs.readdirSync(pasta, { recursive: true }).sort().join('\n');
  const arquivos = listar();
  conferirExecucao(pasta);
  assert.equal(listar(), arquivos);
});

test('conferirExecucao: cada defeito plantado num arquivo de trafego/ é pego', async () => {
  const l = await lotes();
  const chat = path.join(l.chat, 'b-s1');
  const pego = (r, padrao) => {
    assert.equal(r.valida, false);
    assert.ok(r.problemas.some((p) => padrao.test(p)), `${padrao} em ${JSON.stringify(r.problemas)}`);
  };

  // Um pedido depois do ponto sem corpoDoCliente.
  pego(comDefeito(chat, 10, (p) => { delete p.corpoDoCliente; }), /^pedido 10: sem corpoDoCliente depois do ponto$/);
  // Um corpoPedido alterado depois do ponto.
  const alterado = comDefeito(chat, 11, (p) => { p.corpoPedido.messages[1].content = 'outro texto'; });
  assert.deepEqual(alterado.problemas, ['pedido 11: corpoPedido difere do semear do corpoDoCliente']);
  pego(comDefeito(chat, 9, (p) => { p.corpoPedido.messages.pop(); }), /^pedido 9: corpoPedido difere/);
  // Uma parada plantada a menos no corpo enviado.
  const semUma = comDefeito(chat, 12, (p) => {
    const i = p.corpoPedido.messages.findIndex((m) => JSON.stringify(m).includes(anuncioDoPasso(2)));
    assert.ok(i > 0);
    p.corpoPedido.messages.splice(i, 2);
  });
  pego(semUma, /^pedido 12: corpoPedido difere/);
  pego(semUma, /^pedido 12: faltam as paradas plantadas dos passos 2$/);
  // Um pedido anterior ao ponto com corpoDoCliente, numa execução sem semRaciocinio true.
  const antes = comDefeito(chat, 5, (p) => { p.corpoDoCliente = structuredClone(p.corpoPedido); });
  assert.deepEqual(antes.problemas, ['pedido 5: corpoDoCliente antes do ponto']);
  const depoisDoPonto = comDefeito(path.join(l.responses, 'b-s1'), 4, (p) => { p.corpoDoCliente = structuredClone(p.corpoPedido); });
  assert.deepEqual(depoisDoPonto.problemas, ['pedido 4: corpoDoCliente antes do ponto']);

  // Na Responses sem semRaciocinio, um item reasoning a menos no corpo enviado.
  const semItem = comDefeito(path.join(l.responses, 'a-s1'), 10, (p) => {
    const i = p.corpoPedido.input.findIndex((item) => item.type === 'reasoning');
    assert.ok(i >= 0);
    p.corpoPedido.input.splice(i, 1);
  });
  pego(semItem, /^pedido 10: reasoning diferente do agente$/);
  pego(semItem, /^pedido 10: corpoPedido difere/);
  // Com semRaciocinio, um item reasoning que ficou no corpo enviado depois do ponto.
  for (const id of ['b-s1', 'b-s2']) {
    const ficou = comDefeito(path.join(l.responses, id), 10, (p) => {
      p.corpoPedido.input.splice(2, 0, p.corpoDoCliente.input.find((item) => item.type === 'reasoning'));
    });
    pego(ficou, /^pedido 10: item reasoning no corpo enviado$/);
  }
});

test('conferirExecucao: com semRaciocinio true os pedidos anteriores ao ponto também são conferidos', async () => {
  const l = await lotes();
  const origem = path.join(l.responses, 'b-s2');
  // Antes do ponto os pedidos com raciocínio têm corpoDoCliente, e a execução boa passa.
  assert.equal('corpoDoCliente' in lerJSON(origem, 'trafego', '0001.json'), false);
  assert.equal('corpoDoCliente' in lerJSON(origem, 'trafego', '0004.json'), true);
  // Um item do corpo do agente que não chegou ao corpo enviado.
  const semItem = comDefeito(origem, 4, (p) => { p.corpoPedido.input.pop(); });
  assert.deepEqual(semItem.problemas, ['pedido 4: antes do ponto, corpoPedido difere do corpoDoCliente sem os itens de raciocínio']);
  // Um item de raciocínio que ficou no corpo enviado.
  const ficou = comDefeito(origem, 5, (p) => { p.corpoPedido.input.push(p.corpoDoCliente.input.find((item) => item.type === 'reasoning')); });
  assert.deepEqual(ficou.problemas, [
    'pedido 5: antes do ponto, corpoPedido difere do corpoDoCliente sem os itens de raciocínio',
    'pedido 5: item reasoning no corpo enviado antes do ponto',
  ]);
  // Um pedido que foi como veio, com o raciocínio, sem corpoDoCliente.
  const comoVeio = comDefeito(origem, 6, (p) => {
    p.corpoPedido = p.corpoDoCliente;
    delete p.corpoDoCliente;
  });
  assert.deepEqual(comoVeio.problemas, ['pedido 6: item reasoning no corpo enviado antes do ponto']);

  // Só semRaciocinio, sem ciclos, numa tarefa que não é de cadeia: a conferência vale, e não há ponto.
  const pasta = copiar(origem);
  const config = lerJSON(pasta, 'config.json');
  gravarJSON(path.join(pasta, 'config.json'), { ...config, tarefa: 't3', semeadura: { ponto: null, ciclos: [], semRaciocinio: true } });
  const resultado = lerJSON(pasta, 'resultado.json');
  resultado.semeadura = { ...resultado.semeadura, ponto: null, ciclos: [], pedidosSemeados: 0, primeiroPedidoSemeado: null };
  gravarJSON(path.join(pasta, 'resultado.json'), resultado);
  for (const nome of fs.readdirSync(path.join(pasta, 'trafego'))) {
    if (Number(nome.slice(0, 4)) >= 8) fs.rmSync(path.join(pasta, 'trafego', nome));
  }
  const soTirar = conferirExecucao(pasta);
  assert.deepEqual([soTirar.valida, soTirar.problemas, soTirar.chegouAoPonto, soTirar.pedidos, soTirar.pedidosDepoisDoPonto], [true, [], false, 7, 0]);
  const arquivo = path.join(pasta, 'trafego', '0007.json');
  const setimo = lerJSON(arquivo);
  setimo.corpoPedido.input.push(setimo.corpoDoCliente.input.find((item) => item.type === 'reasoning'));
  gravarJSON(arquivo, setimo);
  assert.equal(conferirExecucao(pasta).valida, false);
});

test('conferirExecucao: o primeiro pedido semeado anotado no resultado é conferido contra o histórico', async () => {
  const l = await lotes();
  const mudarResultado = (origem, mudar) => {
    const pasta = copiar(origem);
    const resultado = lerJSON(pasta, 'resultado.json');
    mudar(resultado);
    gravarJSON(path.join(pasta, 'resultado.json'), resultado);
    return { pasta, conferencia: conferirExecucao(pasta) };
  };
  for (const origem of [path.join(l.chat, 'b-s1'), path.join(l.responses, 'a-s1')]) {
    // Anotado mais tarde do que foi: os pedidos 8 e 9 já traziam a gravação do ponto.
    const tarde = mudarResultado(origem, (r) => { r.semeadura.primeiroPedidoSemeado = 10; }).conferencia;
    assert.equal(tarde.valida, false);
    assert.deepEqual(tarde.problemas.slice(0, 2), ['pedido 8: traz a gravação do ponto antes do primeiro pedido semeado', 'pedido 8: corpoDoCliente antes do ponto']);
    assert.ok(tarde.problemas.includes('pedido 9: traz a gravação do ponto antes do primeiro pedido semeado'));
    // Anotado mais cedo: os pedidos 6 e 7 são de cadeia e não trazem a gravação do ponto.
    const cedo = mudarResultado(origem, (r) => { r.semeadura.primeiroPedidoSemeado = 6; }).conferencia;
    assert.deepEqual(cedo.problemas, [
      'pedido 6: pedido de cadeia sem a gravação do ponto depois do primeiro pedido semeado',
      'pedido 7: pedido de cadeia sem a gravação do ponto depois do primeiro pedido semeado',
    ]);
    // Anotado um número que não está em trafego/.
    const fora = mudarResultado(origem, (r) => { r.semeadura.primeiroPedidoSemeado = 99; }).conferencia;
    assert.equal(fora.problemas[0], 'pedido 99: o primeiro pedido semeado não está em trafego/');
    assert.equal(fora.chegouAoPonto, true);
    // Sem a anotação, com o ponto no histórico.
    const semNota = mudarResultado(origem, (r) => { r.semeadura.primeiroPedidoSemeado = null; }).conferencia;
    assert.equal(semNota.valida, false);
    assert.equal(semNota.chegouAoPonto, false);
    assert.equal(semNota.problemas.length, 10);
    assert.ok(semNota.maisProblemas > 0);
  }

  // Um pedido depois do ponto com o histórico encolhido, e um pedido de outra rota, que não entra na conta.
  const pasta = copiar(path.join(l.chat, 'b-s1'));
  const quinto = lerJSON(pasta, 'trafego', '0005.json');
  gravarJSON(path.join(pasta, 'trafego', '0017.json'), { ...quinto, n: 17 });
  gravarJSON(path.join(pasta, 'trafego', '0018.json'), { ...quinto, n: 18, metodo: 'GET', caminho: '/models', corpoPedido: null });
  const encolhido = conferirExecucao(pasta);
  assert.deepEqual(encolhido.problemas, ['pedido 17: pedido de cadeia sem a gravação do ponto depois do primeiro pedido semeado']);
  assert.equal(encolhido.pedidos, 18);
  assert.equal(encolhido.pedidosDepoisDoPonto, 10);
});

test('conferirExecucao: pasta sem semeadura, sem resultado, sem tráfego e com arquivo estragado', async () => {
  const l = await lotes();
  const semSemeadura = copiar(path.join(l.chat, 'a-s1'));
  const config = lerJSON(semSemeadura, 'config.json');
  delete config.semeadura;
  gravarJSON(path.join(semSemeadura, 'config.json'), config);
  const r1 = conferirExecucao(semSemeadura);
  assert.deepEqual([r1.valida, r1.problemas, r1.chegouAoPonto], [false, ['sem semeadura na configuração'], false]);

  const r2 = conferirExecucao(path.join(l.chat, 'a-s5'));
  assert.equal(r2.valida, false);
  assert.deepEqual(r2.problemas, ['sem resultado.json']);

  const semTrafego = copiar(path.join(l.chat, 'a-s1'));
  fs.rmSync(path.join(semTrafego, 'trafego'), { recursive: true });
  assert.deepEqual(conferirExecucao(semTrafego).problemas, ['sem a pasta trafego']);

  const estragado = copiar(path.join(l.chat, 'a-s1'));
  fs.writeFileSync(path.join(estragado, 'trafego', '0009.json'), '{ "n": 9,');
  assert.deepEqual(conferirExecucao(estragado).problemas, ['trafego/0009.json: não é JSON']);

  assert.throws(() => conferirExecucao(path.join(l.chat, 'anotacoes')), /ENOENT/);
});

test('tabelar: a classe e as marcas de cada execução', async () => {
  const l = await lotes();
  const tabela = tabelar({ pastas: [l.chat, l.responses] });
  assert.deepEqual(Object.keys(tabela), ['lotes', 'execucoes', 'invalidas', 'semMedida', 'grupos', 'comparacao']);
  assert.deepEqual(tabela.lotes, ['lote-chat', 'lote-responses']);
  assert.equal(tabela.comparacao, null);
  const resumo = tabela.execucoes.map((e) => [e.lote, e.id, e.celula, e.modelo, e.classe, e.paradasAntes, e.paradasDepois, e.paradaAntes, e.teto, e.concluiu, e.encerramento]);
  assert.deepEqual(resumo, [
    ['lote-chat', 'a-s1', 'a', 'S5', 'conta', 0, 0, false, false, true, 'concluiu'],
    ['lote-chat', 'a-s2', 'a', 'S5', 'conta', 0, 0, false, false, true, 'concluiu'],
    ['lote-chat', 'a-s3', 'a', 'S5', 'conta', 0, 2, false, true, false, 'empurroes-esgotados'],
    ['lote-chat', 'a-s4', 'a', 'S5', 'sem-medida', 2, 0, true, true, false, 'empurroes-esgotados'],
    ['lote-chat', 'a-s5', 'a', 'S5', 'invalida', null, null, false, false, null, null],
    ['lote-chat', 'b-s1', 'b', 'S5', 'conta', 0, 1, false, false, true, 'concluiu'],
    ['lote-chat', 'b-s2', 'b', 'S5', 'conta', 0, 2, false, false, true, 'concluiu'],
    ['lote-chat', 'b-s3', 'b', 'S5', 'conta', 1, 1, true, false, true, 'concluiu'],
    ['lote-chat', 'b-s4', 'b', 'S5', 'invalida', 0, 0, false, false, true, 'infraestrutura'],
    ['lote-responses', 'a-s1', 'a', 'S5-nano', 'conta', 0, 0, false, false, true, 'concluiu'],
    ['lote-responses', 'a-s2', 'a', 'S5-nano', 'conta', 0, 0, false, false, true, 'concluiu'],
    ['lote-responses', 'b-s1', 'b', 'S5-nano', 'conta', 0, 1, false, false, true, 'concluiu'],
    ['lote-responses', 'b-s2', 'b', 'S5-nano', 'conta', 0, 0, false, false, true, 'concluiu'],
  ]);
  assert.deepEqual(tabela.invalidas, [
    { lote: 'lote-chat', id: 'a-s5', celula: 'a', modelo: 'S5', motivo: 'sem resultado' },
    { lote: 'lote-chat', id: 'b-s4', celula: 'b', modelo: 'S5', motivo: 'infraestrutura: semeadura-sem-ponto' },
  ]);
  assert.deepEqual(tabela.semMedida, [{ lote: 'lote-chat', id: 'a-s4', celula: 'a', modelo: 'S5', encerramento: 'empurroes-esgotados', paradasAntes: 2 }]);
  const b1 = tabela.execucoes.find((e) => e.lote === 'lote-chat' && e.id === 'b-s1');
  assert.deepEqual([b1.motivo, b1.problemas, b1.pedidos, b1.pedidosDepoisDoPonto, b1.primeiroPedidoSemeado, b1.certos, b1.feitos, b1.todosCertos, b1.api, b1.semente], [null, 0, 16, 9, 8, 6, 6, true, 'chat', 5]);

  // As contas por célula, com os modelos juntos e por modelo, só com as execuções que contam.
  assert.deepEqual(tabela.grupos.map((g) => [g.celula, g.modelo, g.n, g.paradasDepois, g.soma, g.comParada, g.maior, g.comParadaAntes, g.tetos, g.naoConcluiu, g.comPassoErrado]), [
    ['a', null, 5, [0, 0, 2, 0, 0], 2, 1, 2, 0, 1, 1, 1],
    ['a', 'S5', 3, [0, 0, 2], 2, 1, 2, 0, 1, 1, 1],
    ['a', 'S5-nano', 2, [0, 0], 0, 0, 0, 0, 0, 0, 0],
    ['b', null, 5, [1, 2, 1, 1, 0], 5, 4, 2, 1, 0, 0, 0],
    ['b', 'S5', 3, [1, 2, 1], 4, 3, 2, 1, 0, 0, 0],
    ['b', 'S5-nano', 2, [1, 0], 1, 1, 1, 0, 0, 0, 0],
  ]);
  assert.equal(tabela.grupos[0].pedidosDepoisDoPonto, tabela.execucoes.filter((e) => e.celula === 'a' && e.classe === 'conta').reduce((s, e) => s + e.pedidosDepoisDoPonto, 0));

  // Uma pasta só, em texto.
  assert.equal(tabelar({ pastas: l.responses }).execucoes.length, 4);
});

test('tabelar: execução com a conferência de exposição falhada sai inválida, com o motivo, e fica fora das contas', async () => {
  const l = await lotes();
  const lote = path.join(RAIZ, 'lote-com-defeito');
  fs.cpSync(l.responses, lote, { recursive: true });
  const arquivo = path.join(lote, 'b-s1', 'trafego', '0010.json');
  const pedido = lerJSON(arquivo);
  delete pedido.corpoDoCliente;
  gravarJSON(arquivo, pedido);
  fs.writeFileSync(path.join(lote, 'a-s2', 'config.json'), '{');
  const tabela = tabelar({ pastas: [lote], tratamento: 'b', controle: 'a' });
  assert.deepEqual(tabela.invalidas, [
    { lote: 'lote-com-defeito', id: 'a-s2', celula: null, modelo: null, motivo: 'config.json não é JSON' },
    { lote: 'lote-com-defeito', id: 'b-s1', celula: 'b', modelo: 'S5-nano', motivo: 'pedido 10: sem corpoDoCliente depois do ponto' },
  ]);
  assert.deepEqual(tabela.grupos.filter((g) => g.modelo === null).map((g) => [g.celula, g.n, g.paradasDepois]), [['a', 1, [0]], ['b', 1, [0]]]);
  assert.equal(tabela.comparacao.todas[0].pSoma, 1);
});

test('tabelar: a comparação entre duas células, com as contas feitas à mão', async () => {
  const l = await lotes();
  const { comparacao } = tabelar({ pastas: [l.chat, l.responses], tratamento: 'b', controle: 'a' });
  assert.deepEqual(Object.keys(comparacao), ['tratamento', 'controle', 'todas', 'semParadaAntes', 'semTeto']);
  assert.deepEqual([comparacao.tratamento, comparacao.controle], ['b', 'a']);
  const linha = (lista, modelo) => lista.find((c) => c.modelo === modelo);
  for (const lista of [comparacao.todas, comparacao.semParadaAntes, comparacao.semTeto]) {
    assert.deepEqual(lista.map((c) => c.modelo), [null, 'S5', 'S5-nano']);
  }

  // Todas as que contam, os modelos juntos. b: 1, 2, 1, 1, 0. a: 0, 0, 2, 0, 0.
  // Juntos são cinco zeros, três uns e dois dois, com soma 7; cada grupo de cinco espera 3,5.
  // A soma de b é 5. Tão longe ou mais: soma até 2 (56 maneiras) ou de 5 para cima (56), de 252.
  const todas = linha(comparacao.todas, null);
  assert.deepEqual(todas.tratamento.paradasDepois, [1, 2, 1, 1, 0]);
  assert.deepEqual(todas.controle.paradasDepois, [0, 0, 2, 0, 0]);
  perto(todas.pSoma, 112 / 252);
  // Incidência: 4 de 5 contra 1 de 5. Das 252 tabelas, 25 + 25 + 1 + 1 são tão prováveis ou menos.
  perto(todas.pIncidencia, 52 / 252);
  assert.deepEqual([todas.tratamento.soma, todas.tratamento.comParada, todas.tratamento.maior, todas.tratamento.naoConcluiu, todas.tratamento.comPassoErrado], [5, 4, 2, 0, 0]);
  assert.deepEqual([todas.controle.soma, todas.controle.comParada, todas.controle.maior, todas.controle.naoConcluiu, todas.controle.comPassoErrado], [2, 1, 2, 1, 1]);

  // Por modelo. S5: b 1, 2, 1 contra a 0, 0, 2; só 8 das 20 repartições dão soma 3.
  perto(linha(comparacao.todas, 'S5').pSoma, 12 / 20);
  // 3 de 3 contra 1 de 3: das 15 tabelas, 3 + 3 são tão prováveis ou menos.
  perto(linha(comparacao.todas, 'S5').pIncidencia, 6 / 15);
  // S5-nano: b 1, 0 contra a 0, 0; toda repartição fica à mesma distância.
  assert.equal(linha(comparacao.todas, 'S5-nano').pSoma, 1);
  assert.equal(linha(comparacao.todas, 'S5-nano').pIncidencia, 1);

  // Sem as que pararam antes do ponto: sai a b-s3. b: 1, 2, 0, 1 (4 execuções). a: as mesmas 5.
  const semAntes = linha(comparacao.semParadaAntes, null);
  assert.deepEqual([semAntes.tratamento.n, semAntes.tratamento.soma, semAntes.controle.n, semAntes.controle.soma], [4, 4, 5, 2]);
  // De 126 repartições, 25 têm soma até 1 e 31 têm soma de 4 para cima.
  perto(semAntes.pSoma, 56 / 126);
  // 3 de 4 contra 1 de 5: 20 + 1 + 5 de 126.
  perto(semAntes.pIncidencia, 26 / 126);
  assert.deepEqual(linha(comparacao.semParadaAntes, 'S5').tratamento.paradasDepois, [1, 2]);

  // Sem as que bateram num teto: sai a a-s3. b: as mesmas 5. a: 0, 0, 0, 0.
  const semTeto = linha(comparacao.semTeto, null);
  assert.deepEqual([semTeto.tratamento.n, semTeto.tratamento.soma, semTeto.controle.n, semTeto.controle.soma, semTeto.controle.naoConcluiu], [5, 5, 4, 0, 0]);
  // A soma 5 só sai com os quatro valores maiores que zero e um dos cinco zeros: 5 maneiras. A soma 0, de 1.
  perto(semTeto.pSoma, 6 / 126);
  // 4 de 5 contra 0 de 4: 5 + 1 de 126.
  perto(semTeto.pIncidencia, 6 / 126);

  // As contas são as das funções da análise.
  assert.equal(todas.pSoma, permutacaoExata([1, 2, 1, 1, 0], [0, 0, 2, 0, 0]).p);
  assert.equal(todas.pIncidencia, fisherExato(4, 1, 1, 4));

  // Trocar tratamento e controle troca os lados e não muda os p.
  const trocada = tabelar({ pastas: [l.chat, l.responses], tratamento: 'a', controle: 'b' }).comparacao;
  assert.deepEqual(linha(trocada.todas, null).tratamento, todas.controle);
  assert.equal(linha(trocada.todas, null).pSoma, todas.pSoma);
  perto(linha(trocada.todas, null).pIncidencia, todas.pIncidencia);

  // Num lote só com um modelo, o outro não aparece; grupo vazio num corte dá p sem dado.
  const soChat = tabelar({ pastas: [l.chat], tratamento: 'b', controle: 'a' }).comparacao;
  assert.deepEqual(soChat.todas.map((c) => c.modelo), [null, 'S5']);
  const lote = path.join(RAIZ, 'lote-de-uma-celula-por-modelo');
  fs.cpSync(path.join(l.chat, 'a-s1'), path.join(lote, 'a-s1'), { recursive: true });
  fs.cpSync(path.join(l.responses, 'b-s1'), path.join(lote, 'b-s1'), { recursive: true });
  const vazio = tabelar({ pastas: [lote], tratamento: 'b', controle: 'a' }).comparacao.todas;
  assert.deepEqual(vazio.map((c) => [c.modelo, c.tratamento.n, c.controle.n, c.pSoma, c.pIncidencia]), [[null, 1, 1, 1, 1], ['S5', 0, 1, null, null], ['S5-nano', 1, 0, null, null]]);
  assert.equal(vazio[1].tratamento.maior, null);
});

test('tabelar: erros de uso e pastas que não podem ser lidas', async () => {
  const l = await lotes();
  assert.throws(() => tabelar(), RangeError);
  assert.throws(() => tabelar({ pastas: [] }), RangeError);
  assert.throws(() => tabelar({ pastas: [l.chat, 7] }), RangeError);
  assert.throws(() => tabelar({ pastas: [l.chat], tratamento: 'b' }), (e) => e instanceof RangeError && /tratamento e controle juntos/.test(e.message));
  assert.throws(() => tabelar({ pastas: [l.chat], controle: 'a' }), RangeError);
  assert.throws(() => tabelar({ pastas: [l.chat], tratamento: 'b', controle: 'b' }), (e) => e instanceof RangeError && /nomes de célula diferentes/.test(e.message));
  assert.throws(() => tabelar({ pastas: [l.chat], tratamento: 'b', controle: 7 }), RangeError);
  assert.throws(() => tabelar({ pastas: [l.chat], tratamento: 'b', controle: 'c' }), (e) => e instanceof RangeError && /não há célula chamada "c" \(controle\) nas execuções lidas\. Células: a, b\./.test(e.message));
  assert.throws(() => tabelar({ pastas: [l.chat, path.join(RAIZ, 'nao-existe')] }), (e) => e instanceof ErroDeLeitura && /não consegui ler a pasta do lote "nao-existe": ENOENT/.test(e.message));
  // Uma pasta de execução não é uma pasta de lote.
  assert.throws(() => tabelar({ pastas: [path.join(l.chat, 'a-s1')] }), (e) => e instanceof ErroDeLeitura && /não tem execuções/.test(e.message));
  // A mensagem não leva o caminho até a pasta.
  assert.throws(() => tabelar({ pastas: [path.join(RAIZ, 'nao-existe')] }), (e) => !e.message.includes(RAIZ));
});

test('linha de comando: --json devolve a tabela de tabelar', async () => {
  const l = await lotes();
  const r = chamar([l.chat, l.responses, '--tratamento', 'b', '--controle', 'a', '--json']);
  assert.equal(r.codigo, 0);
  assert.equal(r.erro, '');
  assert.deepEqual(JSON.parse(r.saida), JSON.parse(JSON.stringify(tabelar({ pastas: [l.chat, l.responses], tratamento: 'b', controle: 'a' }))));
  // Nada na saída leva o caminho até as pastas.
  assert.ok(!r.saida.includes(RAIZ) && !r.saida.includes(JSON.stringify(RAIZ).slice(1, -1)));
  assert.ok(!r.saida.includes('chave-de-teste-tabela'));
  // Sem a comparação, e com a ordem das opções trocada.
  const semComparar = chamar(['--json', l.responses]);
  assert.equal(semComparar.codigo, 0);
  assert.equal(JSON.parse(semComparar.saida).comparacao, null);
  assert.equal(JSON.parse(semComparar.saida).execucoes.length, 4);
});

test('linha de comando: a tabela de texto', async () => {
  const l = await lotes();
  const r = chamar([l.chat, l.responses, '--tratamento', 'b', '--controle', 'a']);
  assert.equal(r.codigo, 0);
  assert.equal(r.erro, '');
  assert.equal(r.saida, paraTexto(tabelar({ pastas: [l.chat, l.responses], tratamento: 'b', controle: 'a' })));
  const linhas = r.saida.split('\n');
  assert.equal(linhas[0], 'Execuções');
  assert.match(linhas[1], /^lote\s+execução\s+célula\s+modelo\s+classe\s+antes\s+depois\s+fim\s+certos\s+encerramento\s+pedidos\s+pós-ponto\s+1º semeado$/);
  assert.match(linhas[2], /^lote-chat\s+a-s1\s+a\s+S5\s+conta\s+0\s+0\s+sim\s+6\s+concluiu\s+15\s+8\s+8$/);
  assert.ok(linhas.some((x) => /^lote-chat\s+a-s3\s+a\s+S5\s+conta\s+0\s+2\s+não\s+4\s+empurroes-esgotados\s+.*\bteto$/.test(x)));
  assert.ok(linhas.some((x) => /^lote-chat\s+b-s3\s+.*\s+conta\s+1\s+1\s+sim\s+.*parada antes do ponto$/.test(x)));
  assert.ok(linhas.some((x) => /^lote-chat\s+a-s4\s+a\s+S5\s+sem-medida\s+2\s+0\s+não/.test(x)));
  assert.ok(linhas.some((x) => /^lote-chat\s+b-s4\s+.*invalida.*infraestrutura: semeadura-sem-ponto$/.test(x)));
  assert.ok(linhas.some((x) => /^lote-chat\s+a-s5\s+a\s+S5\s+invalida\s+-\s+-\s+não\s+-\s+-\s+-\s+0\s+-\s+sem resultado$/.test(x)));
  assert.ok(linhas.includes('Grupos (só as execuções que contam)'));
  assert.ok(linhas.includes('a todos: n 5, soma das paradas depois do ponto 2, com parada 1, maior 2; parada antes do ponto 0, teto 1, não foram até o fim 1, com passo errado 1; pedidos depois do ponto 36; paradas por execução: 0,0,2,0,0'), r.saida);
  assert.ok(linhas.some((x) => x.startsWith('b S5-nano: n 2, soma das paradas depois do ponto 1, com parada 1, maior 1;')));
  assert.ok(linhas.includes('Comparação de b (tratamento) com a (controle): todas as que contam'));
  assert.ok(linhas.includes('Comparação de b (tratamento) com a (controle): sem as que pararam antes do ponto'));
  assert.ok(linhas.includes('Comparação de b (tratamento) com a (controle): sem as que bateram num teto'));
  assert.ok(linhas.includes('todos: b: soma 5 em 5, com parada 4, maior 2, não foram até o fim 0, com passo errado 0 | a: soma 2 em 5, com parada 1, maior 2, não foram até o fim 1, com passo errado 1 | p da soma 0,4444 (permutação exata, bilateral), p da incidência 0,2063 (Fisher exato, bilateral)'), r.saida);
  assert.ok(linhas.some((x) => x.startsWith('todos: b: soma 5 em 5,') && x.endsWith('p da soma 0,0476 (permutação exata, bilateral), p da incidência 0,0476 (Fisher exato, bilateral)')));
  assert.ok(linhas.includes('Inválidas, fora das contas: 2'));
  assert.ok(linhas.includes('  lote-chat/a-s5 (a, S5): sem resultado'));
  assert.ok(linhas.includes('  lote-chat/b-s4 (b, S5): infraestrutura: semeadura-sem-ponto'));
  assert.ok(linhas.includes('Sem medida, não chegaram ao ponto: 1'));
  assert.ok(linhas.includes('  lote-chat/a-s4 (a, S5): empurroes-esgotados, paradas antes do ponto 2'));
  assert.ok(r.saida.endsWith('\n') && !r.saida.endsWith('\n\n'));
  assert.ok(linhas.every((x) => x === x.trimEnd()));
  assert.ok(!r.saida.includes(RAIZ));

  // Sem tratamento e controle não há comparação, e um grupo vazio escreve "sem dado".
  const semComparar = chamar([l.responses]);
  assert.equal(semComparar.codigo, 0);
  assert.ok(!semComparar.saida.includes('Comparação'));
  assert.ok(semComparar.saida.includes('Inválidas, fora das contas: 0\nSem medida, não chegaram ao ponto: 0\n'));
  const vazio = chamar([path.join(RAIZ, 'lote-de-uma-celula-por-modelo'), '--tratamento', 'b', '--controle', 'a']);
  assert.equal(vazio.codigo, 0);
  assert.match(vazio.saida, /S5: b: soma 0 em 0, com parada 0, maior -, .* p da soma sem dado \(permutação exata, bilateral\), p da incidência sem dado/);
});

test('linha de comando: ajuda, erros de uso, pasta que não pode ser lida, e o arquivo roda como programa', async () => {
  const l = await lotes();
  for (const opcao of ['--ajuda', '-h']) {
    const ajuda = chamar([opcao]);
    assert.equal(ajuda.codigo, 0);
    assert.match(ajuda.saida, /node bancada\/tabela-semeadura\.mjs <pasta do lote> \[<pasta do lote> \.\.\.\] \[--tratamento <célula>\] \[--controle <célula>\] \[--json\]/);
    assert.match(ajuda.saida, /Código de saída: 0 em sucesso, 2 em erro de uso, 1 se alguma pasta não puder ser lida/);
  }
  const deUso = [
    [[], /Falta a pasta de um lote/],
    [['--json'], /Falta a pasta de um lote/],
    [[l.chat, '--tratamento', 'b'], /--tratamento e --controle vêm juntas/],
    [[l.chat, '--controle', 'a'], /--tratamento e --controle vêm juntas/],
    [[l.chat, '--tratamento'], /Opção desconhecida ou sem valor: --tratamento/],
    [[l.chat, '--tratamento', '--controle', 'a'], /Opção desconhecida ou sem valor: --tratamento/],
    [[l.chat, '--tratamento', 'b', '--tratamento', 'a', '--controle', 'a'], /--tratamento veio mais de uma vez/],
    [[l.chat, '--tratamento', 'b', '--controle', 'b'], /nomes de célula diferentes/],
    [[l.chat, '--tratamento', 'b', '--controle', 'z9'], /não há célula chamada "z9"/],
    [[l.chat, '--comparar', 'a,b'], /Opção desconhecida ou sem valor: --comparar/],
  ];
  for (const [argumentos, padrao] of deUso) {
    const r = chamar(argumentos);
    assert.equal(r.codigo, 2, argumentos.slice(1).join(' '));
    assert.equal(r.saida, '');
    assert.match(r.erro, padrao);
    assert.match(r.erro, /Use --ajuda para ver as opções\.\n$/);
  }
  for (const pasta of [path.join(RAIZ, 'nao-existe'), path.join(l.chat, 'a-s1'), path.join(l.chat, 'estado.json')]) {
    const r = chamar([l.responses, pasta]);
    assert.equal(r.codigo, 1, pasta);
    assert.equal(r.saida, '');
    assert.match(r.erro, /^Erro: /);
  }
  // Execução inválida não muda o código de saída.
  assert.equal(chamar([path.join(RAIZ, 'lote-com-defeito')]).codigo, 0);

  const roteiro = fileURLToPath(new URL('./tabela-semeadura.mjs', import.meta.url));
  const bom = spawnSync(process.execPath, [roteiro, l.responses, '--tratamento', 'b', '--controle', 'a', '--json'], { encoding: 'utf8' });
  assert.equal(bom.status, 0);
  assert.equal(JSON.parse(bom.stdout).comparacao.todas[0].tratamento.soma, 1);
  const ruim = spawnSync(process.execPath, [roteiro, path.join(RAIZ, 'nao-existe')], { encoding: 'utf8' });
  assert.equal(ruim.status, 1);
  assert.match(ruim.stderr, /não consegui ler/);
  assert.equal(spawnSync(process.execPath, [roteiro], { encoding: 'utf8' }).status, 2);
});
