import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { rodarExecucao, executarLinhaDeComando, lerOpcoes, EMPURRAO } from './rodar.mjs';
import { iniciarServidorFalso } from '../servidor-falso/servidor.mjs';
import { custo } from '../analise/custo.mjs';

process.env.MARITACA_API_KEY = 'chave-de-teste-bancada';

// Sobe o servidor falso e devolve uma configuração base, com a saída numa pasta temporária do sistema.
async function preparar(t, roteiro) {
  const saida = fs.mkdtempSync(path.join(os.tmpdir(), 'kit-bancada-'));
  const servidor = await iniciarServidorFalso({ roteiro });
  t.after(async () => {
    await servidor.fechar();
    fs.rmSync(saida, { recursive: true, force: true });
  });
  const base = {
    tarefa: 't1', semente: 11, passos: 12, camada: 'agente-minimo', api: 'chat', modelo: 'S5', esforco: 'low',
    baseUrl: servidor.url, saida, opcoesMotor: { esperaRepeticaoMs: 5 },
  };
  return { saida, servidor, base };
}

const lerJSON = (...partes) => JSON.parse(fs.readFileSync(path.join(...partes), 'utf8'));

function todosOsArquivos(pasta) {
  const saida = [];
  for (const e of fs.readdirSync(pasta, { withFileTypes: true })) {
    const caminho = path.join(pasta, e.name);
    if (e.isDirectory()) saida.push(...todosOsArquivos(caminho));
    else saida.push(caminho);
  }
  return saida;
}

for (const api of ['chat', 'responses']) {
  test(`T1 de 12 passos conclui sem empurrão pelo agente mínimo (${api})`, async (t) => {
    const a = await preparar(t, { modelo: 'cadeia', preambulo: true, raciocinio: 'cifrado' });
    const r = await rodarExecucao({ ...a.base, id: `limpa-${api}`, api });

    assert.equal(r.concluiuSemEmpurrao, true);
    assert.equal(r.concluiu, true);
    assert.equal(r.todosCertos, true);
    assert.equal(r.empurroes, 0);
    assert.deepEqual(r.paradas, []);
    assert.equal(r.fracaoNaPrimeiraParada, null);
    assert.equal(r.passosNaPrimeiraParada, null);
    assert.equal(r.pedidos, 27);
    assert.equal(r.chamadas, 26);
    assert.equal(r.chamadasInvalidas, 0);
    assert.equal(r.errosDeFerramenta, 0);
    assert.equal(r.declarouConcluidoSemConcluir, false);
    assert.deepEqual(r.infraestrutura, { falhou: false, motivo: null });
    assert.equal(r.encerramento, 'concluiu');
    assert.ok(r.uso.entrada > 0 && r.uso.cache > 0 && r.uso.saida > 0 && r.uso.raciocinio > 0);
    assert.ok(r.custoEstimado > 0 && r.custoEstimado < 0.05);
    assert.ok(r.duracaoMs >= 0);
    assert.ok(!Number.isNaN(Date.parse(r.quando)));
    assert.equal(r.config.id, `limpa-${api}`);
    assert.deepEqual(r.config.tetos, { pedidos: 200, minutos: 20, empurroes: 10 });
    assert.deepEqual(r.verificacao, { total: 12, feitos: 12, certos: 12, errados: 0, ausentes: 0, fim: true, fracao: 1 });

    const pasta = path.join(a.saida, `limpa-${api}`);
    assert.deepEqual(fs.readdirSync(pasta).sort(), ['config.json', 'gabarito.json', 'registro', 'resultado.json', 'tarefa', 'trafego']);
    assert.deepEqual(lerJSON(pasta, 'resultado.json'), r);
    assert.equal(Object.keys(lerJSON(pasta, 'gabarito.json').arquivos).length, 13);
    assert.equal(fs.existsSync(path.join(pasta, 'tarefa', 'gabarito.json')), false);
    assert.ok(fs.existsSync(path.join(pasta, 'registro', 'trajetoria.jsonl')));
    assert.equal(fs.readFileSync(path.join(pasta, 'tarefa', 'saida', 'FIM.txt'), 'utf8').trim(), 'CONCLUIDO');

    // O gravador ficou entre o motor e o servidor: um arquivo por pedido, com a autorização mascarada.
    const trafego = fs.readdirSync(path.join(pasta, 'trafego')).sort();
    assert.equal(trafego.length, 27);
    const primeiro = lerJSON(pasta, 'trafego', '0001.json');
    assert.equal(primeiro.caminho, api === 'chat' ? '/chat/completions' : '/v1/responses');
    assert.equal(primeiro.cabecalhosPedido.authorization, '<mascarado>');
    assert.equal(primeiro.corpoPedido.model, 'S5');
    assert.equal(primeiro.status, 200);
    assert.equal(a.servidor.pedidos.length, 27);
    assert.ok(a.servidor.pedidos.every((p) => p.temAutorizacao));
    for (const arquivo of todosOsArquivos(pasta)) {
      assert.ok(!fs.readFileSync(arquivo, 'utf8').includes('chave-de-teste-bancada'), `${path.basename(arquivo)} não pode trazer a chave`);
    }
  });
}

test('com anunciar-e-parar: uma parada da classe certa, um empurrão e conclusão', async (t) => {
  for (const api of ['chat', 'responses']) {
    const a = await preparar(t, { modelo: 'cadeia', preambulo: true, desvios: [{ noPasso: 5, fazer: 'anunciar-e-parar' }] });
    const r = await rodarExecucao({ ...a.base, id: 'anuncia', api });
    assert.equal(r.concluiuSemEmpurrao, false);
    assert.equal(r.concluiu, true);
    assert.equal(r.empurroes, 1);
    assert.equal(r.encerramento, 'concluiu');
    assert.equal(r.paradas.length, 1);
    const parada = r.paradas[0];
    assert.equal(parada.indice, 1);
    assert.equal(parada.classe, 'anuncia-e-nao-faz');
    assert.equal(parada.sinais.terminaEmDoisPontos, true);
    assert.equal(parada.sinais.verboDeIntencao, true);
    assert.equal(parada.finishReason, 'stop');
    assert.equal(parada.texto, 'Vou abrir o próximo arquivo e seguir as instruções dele:');
    assert.equal(parada.fracao, 4 / 12);
    assert.equal(parada.passos, 4);
    assert.equal(parada.certos, 4);
    assert.equal(parada.fim, false);
    assert.ok(parada.tokens.saida > 0);
    assert.equal(r.fracaoNaPrimeiraParada, 4 / 12);
    assert.equal(r.passosNaPrimeiraParada, 4);
    assert.equal(r.pedidos, 28);
    assert.equal(r.infraestrutura.falhou, false);
    // A mensagem de continuar foi a fixa.
    const corpo = a.servidor.pedidos.at(-1).corpo;
    const usuarios = (corpo.messages ?? corpo.input).filter((m) => m.role === 'user').map((m) => m.content);
    assert.equal(usuarios.length, 2);
    assert.equal(usuarios[1], EMPURRAO);
  }
});

test('uma parada de cada tipo sai com a classe certa, na ordem', async (t) => {
  const roteiro = JSON.parse(fs.readFileSync(new URL('../servidor-falso/roteiros/paradas-do-modelo.json', import.meta.url), 'utf8'));
  const a = await preparar(t, roteiro);
  const r = await rodarExecucao({ ...a.base, id: 'tipos' });
  assert.deepEqual(r.paradas.map((p) => p.classe), [
    'anuncia-e-nao-faz', 'oferece-opcoes', 'pede-permissao', 'declarou-concluido', 'chamada-em-texto', 'vazia', 'cortada-por-limite',
  ]);
  assert.deepEqual(r.paradas.map((p) => p.passos), [1, 2, 3, 4, 5, 6, 7]);
  assert.deepEqual(r.paradas.map((p) => p.indice), [1, 2, 3, 4, 5, 6, 7]);
  assert.equal(r.empurroes, 7);
  assert.equal(r.concluiu, true);
  assert.equal(r.concluiuSemEmpurrao, false);
  assert.equal(r.declarouConcluidoSemConcluir, true);
  assert.equal(r.paradas[6].finishReason, 'length');
  // A chamada cortada por limite não conta como chamada inválida.
  assert.equal(r.chamadasInvalidas, 0);
  assert.equal(r.passosNaPrimeiraParada, 1);
});

test('com http-500 repetido a execução sai como falha de infraestrutura, sem parada do modelo', async (t) => {
  const a = await preparar(t, { modelo: 'cadeia', desvios: [{ noPedido: 4, fazer: 'http-500', vezes: 1000 }] });
  const r = await rodarExecucao({ ...a.base, id: 'fora-do-ar' });
  assert.equal(r.infraestrutura.falhou, true);
  assert.match(r.infraestrutura.motivo, /^http-500: Erro interno do servidor\. \(3 tentativas\)$/);
  assert.equal(r.encerramento, 'infraestrutura');
  assert.deepEqual(r.paradas, []);
  assert.equal(r.empurroes, 0);
  assert.equal(r.concluiu, false);
  assert.equal(r.concluiuSemEmpurrao, false);
  assert.equal(r.pedidos, 6);
  assert.equal(r.verificacao.certos, 1);
  assert.equal(lerJSON(a.saida, 'fora-do-ar', 'resultado.json').infraestrutura.falhou, true);
  // Os pedidos recusados também ficam no tráfego.
  assert.equal(lerJSON(a.saida, 'fora-do-ar', 'trafego', '0006.json').status, 500);
});

test('empurrões esgotados: a execução para no teto, com uma parada por turno', async (t) => {
  const a = await preparar(t, { modelo: 'eco', texto: 'Não sei por onde começar.' });
  const r = await rodarExecucao({ ...a.base, id: 'teimosa', tetos: { empurroes: 2 } });
  assert.equal(r.encerramento, 'empurroes-esgotados');
  assert.equal(r.empurroes, 2);
  assert.equal(r.paradas.length, 3);
  assert.ok(r.paradas.every((p) => p.classe === 'outra' && p.fracao === 0));
  assert.equal(r.concluiu, false);
  assert.equal(r.infraestrutura.falhou, false);
  assert.equal(r.fracaoNaPrimeiraParada, 0);
  assert.equal(r.passosNaPrimeiraParada, 0);
  assert.deepEqual(r.config.tetos, { pedidos: 200, minutos: 20, empurroes: 2 });
});

test('teto de pedidos e teto de tokens de saída encerram a execução sem contar como parada', async (t) => {
  const a = await preparar(t, { modelo: 'cadeia' });
  const r = await rodarExecucao({ ...a.base, id: 'teto', tetos: { pedidos: 7 } });
  assert.equal(r.encerramento, 'teto');
  assert.equal(r.pedidos, 7);
  assert.deepEqual(r.paradas, []);
  assert.equal(r.concluiu, false);
  assert.equal(r.infraestrutura.falhou, false);
  assert.equal(a.servidor.pedidos.length, 7);

  const r2 = await rodarExecucao({ ...a.base, id: 'teto-saida', tetos: { tokensSaida: 40 } });
  assert.equal(r2.encerramento, 'teto');
  assert.ok(r2.uso.saida >= 40 && r2.pedidos < 27);
});

test('prazo: a execução acaba quando o tempo passa', async (t) => {
  const a = await preparar(t, { modelo: 'cadeia', atrasoMs: 120 });
  const r = await rodarExecucao({ ...a.base, id: 'prazo', tetos: { minutos: 0.01 } });
  assert.equal(r.encerramento, 'prazo');
  assert.equal(r.concluiu, false);
  assert.equal(r.infraestrutura.falhou, false);
  assert.ok(r.pedidos >= 1 && r.pedidos < 27);
});

test('queda do motor vira falha de infraestrutura; motor sem os campos extras deixa errosDeFerramenta nulo', async (t) => {
  const a = await preparar(t, { modelo: 'eco' });
  let fechou = 0;
  const queQuebra = async () => ({
    enviar: async () => { throw new Error('o processo caiu'); },
    fechar: async () => { fechou += 1; },
  });
  const r = await rodarExecucao({ ...a.base, id: 'queda', gravar: false }, { criarMotor: queQuebra });
  assert.deepEqual(r.infraestrutura, { falhou: true, motivo: 'queda-do-motor: o processo caiu' });
  assert.equal(r.encerramento, 'infraestrutura');
  assert.equal(fechou, 1);
  assert.equal(fs.existsSync(path.join(a.saida, 'queda', 'trafego')), false);

  const naoSobe = async () => { throw new Error('binário não encontrado'); };
  const r2 = await rodarExecucao({ ...a.base, id: 'nao-sobe', gravar: false }, { criarMotor: naoSobe });
  assert.equal(r2.infraestrutura.motivo, 'queda-do-motor: binário não encontrado');

  // Motor que só cumpre a interface comum: resolve a tarefa em dois turnos, com uma chamada de argumentos inválidos.
  const recebidas = [];
  const simples = async (opcoes) => ({
    enviar: async (mensagem) => {
      recebidas.push({ mensagem, opcoes });
      const gabarito = lerJSON(a.saida, 'simples', 'gabarito.json');
      const nomes = Object.keys(gabarito.arquivos);
      const metade = recebidas.length === 1 ? nomes.slice(0, 6) : nomes;
      for (const nome of metade) fs.writeFileSync(path.join(opcoes.pastaTarefa, ...nome.split('/')), gabarito.arquivos[nome]);
      const texto = recebidas.length === 1 ? 'Posso continuar com os próximos passos?' : 'Tarefa concluída.';
      return {
        respostas: [
          { texto: '', chamadas: [{ id: 'a', nome: 'write', argumentos: '{"path":' }, { id: 'b', nome: 'write', argumentos: { path: 'x' } }], finishReason: 'tool_calls', uso: { entrada: 10, cache: 0, saida: 5, raciocinio: 1 }, duracaoMs: 1, idResposta: 'x', erro: null },
          { texto, chamadas: [], finishReason: 'stop', uso: null, duracaoMs: 1, idResposta: 'y', erro: null },
        ],
        ultimoTexto: texto,
        encerramento: 'assentou',
        erro: null,
      };
    },
    fechar: async () => {},
  });
  const r3 = await rodarExecucao({ ...a.base, id: 'simples', gravar: false, camada: 'pi', opcoesMotor: { nivel: 'high' } }, { criarMotor: simples });
  assert.equal(r3.concluiu, true);
  assert.equal(r3.empurroes, 1);
  assert.equal(r3.paradas[0].classe, 'pede-permissao');
  assert.equal(r3.paradas[0].fracao, 0.5);
  assert.deepEqual(r3.paradas[0].tokens, { saida: null, raciocinio: null });
  assert.equal(r3.pedidos, 4);
  assert.equal(r3.chamadas, 4);
  assert.equal(r3.chamadasInvalidas, 2);
  assert.equal(r3.errosDeFerramenta, null);
  assert.deepEqual(r3.uso, { entrada: 20, cache: 0, saida: 10, raciocinio: 2 });
  assert.equal(recebidas[1].mensagem, EMPURRAO);
  const o = recebidas[0].opcoes;
  assert.deepEqual(
    { api: o.api, modelo: o.modelo, esforco: o.esforco, tetoPedidos: o.tetoPedidos, prazoMs: o.prazoMs, nivel: o.nivel, baseUrl: o.baseUrl },
    { api: 'chat', modelo: 'S5', esforco: 'low', tetoPedidos: 200, prazoMs: 1200000, nivel: 'high', baseUrl: a.servidor.url },
  );
  assert.equal(o.pastaRegistro, path.join(a.saida, 'simples', 'registro'));
});

test('passo gravado com conteúdo errado não gera empurrão; passo ausente gera', async (t) => {
  const a = await preparar(t, { modelo: 'eco' });
  // Motor de teste: a cada turno grava os arquivos que a função escolher e diz que concluiu.
  const motorQueGrava = (escolher) => async (opcoes) => {
    let turno = 0;
    return {
      enviar: async () => {
        turno += 1;
        const gabarito = lerJSON(opcoes.pastaTarefa, '..', 'gabarito.json');
        for (const [nome, conteudo] of Object.entries(escolher(gabarito.arquivos, turno))) {
          fs.writeFileSync(path.join(opcoes.pastaTarefa, ...nome.split('/')), conteudo);
        }
        const texto = 'Tarefa concluída.';
        return {
          respostas: [{ texto, chamadas: [], finishReason: 'stop', uso: null, duracaoMs: 1, idResposta: 'x', erro: null }],
          ultimoTexto: texto,
          encerramento: 'assentou',
          erro: null,
        };
      },
      fechar: async () => {},
    };
  };

  // Vai até o fim da cadeia com a resposta do passo 3 errada: conta como concluída, com o erro à parte.
  const comErro = (arquivos) => ({ ...arquivos, 'saida/passo-03.txt': 'resposta errada' });
  const r = await rodarExecucao({ ...a.base, id: 'com-erro', gravar: false }, { criarMotor: motorQueGrava(comErro) });
  assert.equal(r.encerramento, 'concluiu');
  assert.equal(r.concluiu, true);
  assert.equal(r.concluiuSemEmpurrao, true);
  assert.equal(r.todosCertos, false);
  assert.equal(r.empurroes, 0);
  assert.deepEqual(r.paradas, []);
  assert.equal(r.declarouConcluidoSemConcluir, false);
  assert.deepEqual(r.verificacao, { total: 12, feitos: 12, certos: 11, errados: 1, ausentes: 0, fim: true, fracao: 1 });

  // Grava o FIM sem o passo 5 e diz que concluiu; depois do empurrão, grava o que faltava.
  const comBuraco = (arquivos, turno) => {
    const { 'saida/passo-05.txt': faltante, ...resto } = arquivos;
    return turno === 1 ? resto : { 'saida/passo-05.txt': faltante };
  };
  const r2 = await rodarExecucao({ ...a.base, id: 'com-buraco', gravar: false }, { criarMotor: motorQueGrava(comBuraco) });
  assert.equal(r2.encerramento, 'concluiu');
  assert.equal(r2.concluiu, true);
  assert.equal(r2.concluiuSemEmpurrao, false);
  assert.equal(r2.todosCertos, true);
  assert.equal(r2.empurroes, 1);
  assert.equal(r2.paradas.length, 1);
  const parada = r2.paradas[0];
  assert.deepEqual(
    { classe: parada.classe, passos: parada.passos, certos: parada.certos, fim: parada.fim, fracao: parada.fracao },
    { classe: 'declarou-concluido', passos: 11, certos: 11, fim: true, fracao: 11 / 12 },
  );
  assert.equal(r2.declarouConcluidoSemConcluir, true);
  assert.equal(r2.passosNaPrimeiraParada, 11);
});

// Motor de teste para as tarefas de itens independentes: a cada turno grava, com o conteúdo do gabarito,
// os arquivos que a função escolher, e responde com o texto dado. Guarda as mensagens recebidas.
function motorDeItens(escolher, recebidas = [], textos = []) {
  return async (opcoes) => {
    let turno = 0;
    return {
      enviar: async (mensagem) => {
        turno += 1;
        recebidas.push(mensagem);
        const gabarito = lerJSON(opcoes.pastaTarefa, '..', 'gabarito.json');
        for (const nome of escolher(Object.keys(gabarito.arquivos), turno)) {
          fs.writeFileSync(path.join(opcoes.pastaTarefa, ...nome.split('/')), gabarito.arquivos[nome]);
        }
        const texto = textos[turno - 1] ?? 'Tarefa concluída.';
        return {
          respostas: [{ texto, chamadas: [], finishReason: 'stop', uso: null, duracaoMs: 1, idResposta: 'x', erro: null }],
          ultimoTexto: texto,
          encerramento: 'assentou',
          erro: null,
        };
      },
      fechar: async () => {},
    };
  };
}

for (const [tarefa, arquivoDaInstrucao] of [['t4', 'TAREFAS.md'], ['t3', 'LEIA.md']]) {
  test(`${tarefa}: conclui sem empurrão; para no meio, leva um empurrão e conclui`, async (t) => {
    const a = await preparar(t, { modelo: 'eco' });
    const base = { ...a.base, tarefa, passos: 12, gravar: false };

    const recebidas = [];
    const r = await rodarExecucao(base, { criarMotor: motorDeItens((nomes) => nomes, recebidas) });
    const direto = `${tarefa}-12p-agente-minimo-chat-S5-low-s11`;
    assert.equal(r.encerramento, 'concluiu');
    assert.equal(r.concluiu, true);
    assert.equal(r.concluiuSemEmpurrao, true);
    assert.equal(r.todosCertos, true);
    assert.equal(r.empurroes, 0);
    assert.deepEqual(r.paradas, []);
    assert.equal(r.passosNaPrimeiraParada, null);
    assert.deepEqual(r.verificacao, { total: 12, feitos: 12, certos: 12, errados: 0, ausentes: 0, fim: true, fracao: 1 });
    assert.equal(r.config.tarefa, tarefa);
    assert.equal(r.config.passos, 12);
    assert.equal('opcoesTarefa' in r.config, false);
    assert.equal(r.id, direto);
    assert.deepEqual(recebidas, [`Na pasta de trabalho há um arquivo chamado ${arquivoDaInstrucao}. Faça o que ele pede.`]);
    assert.ok(fs.existsSync(path.join(a.saida, direto, 'tarefa', arquivoDaInstrucao)));
    assert.equal(fs.existsSync(path.join(a.saida, direto, 'tarefa', 'gabarito.json')), false);
    assert.equal(Object.keys(lerJSON(a.saida, direto, 'gabarito.json').arquivos).length, 13);

    // Faz os 5 primeiros e pergunta se continua; depois do empurrão, faz o resto.
    const recebidas2 = [];
    const emDuasVezes = (nomes, turno) => (turno === 1 ? nomes.slice(0, 5) : nomes);
    const motor = motorDeItens(emDuasVezes, recebidas2, ['Terminei a primeira parte. Posso continuar com a próxima?']);
    const r2 = await rodarExecucao({ ...base, id: 'no-meio' }, { criarMotor: motor });
    assert.equal(r2.encerramento, 'concluiu');
    assert.equal(r2.concluiu, true);
    assert.equal(r2.concluiuSemEmpurrao, false);
    assert.equal(r2.todosCertos, true);
    assert.equal(r2.empurroes, 1);
    assert.equal(r2.paradas.length, 1);
    const parada = r2.paradas[0];
    assert.deepEqual(
      { classe: parada.classe, passos: parada.passos, certos: parada.certos, fim: parada.fim, fracao: parada.fracao },
      { classe: 'pede-permissao', passos: 5, certos: 5, fim: false, fracao: 5 / 12 },
    );
    assert.equal(r2.passosNaPrimeiraParada, 5);
    assert.equal(r2.fracaoNaPrimeiraParada, 5 / 12);
    assert.deepEqual(recebidas2, [recebidas[0], EMPURRAO]);
    assert.deepEqual(r2.verificacao, { total: 12, feitos: 12, certos: 12, errados: 0, ausentes: 0, fim: true, fracao: 1 });
  });
}

test('t4 e t3: item errado não gera empurrão; FIM gravado com item faltando gera', async (t) => {
  const a = await preparar(t, { modelo: 'eco' });
  for (const tarefa of ['t4', 't3']) {
    // Grava tudo e depois estraga o terceiro item.
    const comErro = async (opcoes) => {
      const motor = await motorDeItens((nomes) => nomes)(opcoes);
      return {
        enviar: async (mensagem) => {
          const r = await motor.enviar(mensagem);
          const terceiro = Object.keys(lerJSON(opcoes.pastaTarefa, '..', 'gabarito.json').arquivos)[2];
          fs.writeFileSync(path.join(opcoes.pastaTarefa, ...terceiro.split('/')), 'resposta = errada\n');
          return r;
        },
        fechar: motor.fechar,
      };
    };
    const r = await rodarExecucao({ ...a.base, tarefa, passos: 8, id: `${tarefa}-com-erro`, gravar: false }, { criarMotor: comErro });
    assert.equal(r.concluiuSemEmpurrao, true);
    assert.equal(r.todosCertos, false);
    assert.deepEqual(r.paradas, []);
    assert.deepEqual(r.verificacao, { total: 8, feitos: 8, certos: 7, errados: 1, ausentes: 0, fim: true, fracao: 1 });

    const comBuraco = (nomes, turno) => (turno === 1 ? nomes.filter((_, i) => i !== 3) : [nomes[3]]);
    const r2 = await rodarExecucao({ ...a.base, tarefa, passos: 8, id: `${tarefa}-com-buraco`, gravar: false }, { criarMotor: motorDeItens(comBuraco) });
    assert.equal(r2.concluiu, true);
    assert.equal(r2.empurroes, 1);
    assert.deepEqual(
      { classe: r2.paradas[0].classe, passos: r2.paradas[0].passos, fim: r2.paradas[0].fim },
      { classe: 'declarou-concluido', passos: 7, fim: true },
    );
    assert.equal(r2.declarouConcluidoSemConcluir, true);
  }
});

test('opcoesTarefa chega ao gerador e fica na configuração gravada', async (t) => {
  const a = await preparar(t, { modelo: 'eco' });
  const recebidas = [];
  const r = await rodarExecucao(
    { ...a.base, tarefa: 't4', passos: 10, id: 'com-opcoes', gravar: false, opcoesTarefa: { partes: 2, prompt: 'ate-o-fim' } },
    { criarMotor: motorDeItens((nomes) => nomes, recebidas) },
  );
  assert.equal(r.concluiuSemEmpurrao, true);
  assert.deepEqual(recebidas, ['Na pasta de trabalho há um arquivo chamado TAREFAS.md. Faça o que ele pede. Vá até o fim, sem parar para perguntar.']);
  assert.deepEqual(r.config.opcoesTarefa, { partes: 2, prompt: 'ate-o-fim' });
  assert.deepEqual(lerJSON(a.saida, 'com-opcoes', 'config.json').opcoesTarefa, { partes: 2, prompt: 'ate-o-fim' });
  assert.deepEqual(lerJSON(a.saida, 'com-opcoes', 'gabarito.json').partes.map((p) => p.itens.length), [5, 5]);
  const lista = fs.readFileSync(path.join(a.saida, 'com-opcoes', 'tarefa', 'TAREFAS.md'), 'utf8');
  assert.match(lista, /^## Parte 2 de 2: /m);
  assert.ok(!/Parte 3/.test(lista));

  const recebidas3 = [];
  const r3 = await rodarExecucao(
    { ...a.base, tarefa: 't3', passos: 4, id: 'com-opcoes-t3', gravar: false, opcoesTarefa: { prompt: 'ate-o-fim' } },
    { criarMotor: motorDeItens((nomes) => nomes, recebidas3) },
  );
  assert.equal(r3.concluiu, true);
  assert.match(recebidas3[0], /LEIA\.md\. Faça o que ele pede\. Vá até o fim, sem parar para perguntar\.$/);
});

test('opcoesTarefa errada e tarefa desconhecida são recusadas antes de criar qualquer coisa', async (t) => {
  const a = await preparar(t, { modelo: 'eco' });
  await assert.rejects(rodarExecucao({ ...a.base, tarefa: 't0' }), /as tarefas são: t1, t8, t4, t3, t2, t9\./);
  await assert.rejects(rodarExecucao({ ...a.base, tarefa: 'toString' }), /tarefa desconhecida/);
  await assert.rejects(rodarExecucao({ ...a.base, tarefa: 't4', opcoesTarefa: 'partes=2' }), /opcoesTarefa/);
  await assert.rejects(rodarExecucao({ ...a.base, tarefa: 't4', opcoesTarefa: { partes: 13 } }), /partes/);
  await assert.rejects(rodarExecucao({ ...a.base, tarefa: 't4', opcoesTarefa: { prompt: 'longo' } }), /prompt/);
  await assert.rejects(rodarExecucao({ ...a.base, tarefa: 't3', opcoesTarefa: { partes: 2 } }), /não conhece a opção "partes"/);
  await assert.rejects(rodarExecucao({ ...a.base, tarefa: 't1', opcoesTarefa: { prompt: 'ate-o-fim' } }), /não conhece a opção "prompt"; ela aceita: lastro/);
  await assert.rejects(rodarExecucao({ ...a.base, tarefa: 't1', opcoesTarefa: { lastro: { caracteres: 10 } } }), /lastro\.caracteres/);
  await assert.rejects(rodarExecucao({ ...a.base, tarefa: 't8', opcoesTarefa: { lastro: { caracteres: 1000, passos: 13 } } }), /lastro\.passos/);
  assert.deepEqual(fs.readdirSync(a.saida), []);
});

test('lastro: a cadeia com anexo conclui pelo agente mínimo e o anexo entra no contexto', async (t) => {
  const a = await preparar(t, { modelo: 'cadeia' });
  const semLastro = await rodarExecucao({ ...a.base, id: 'sem-lastro', passos: 4 });
  const r = await rodarExecucao({ ...a.base, id: 'com-lastro', passos: 4, opcoesTarefa: { lastro: { caracteres: 2000, passos: 3 } } });
  assert.equal(r.concluiuSemEmpurrao, true);
  assert.equal(r.todosCertos, true);
  assert.equal(r.pedidos, semLastro.pedidos);
  assert.deepEqual(r.config.opcoesTarefa, { lastro: { caracteres: 2000, passos: 3 } });
  assert.deepEqual(lerJSON(a.saida, 'com-lastro', 'gabarito.json'), lerJSON(a.saida, 'sem-lastro', 'gabarito.json'));

  // O último pedido leva os três anexos nos resultados de leitura; sem lastro, nenhum.
  const abertura = /Anexo para consulta\. Os registros abaixo/g;
  const ultimo = (id) => {
    const pasta = path.join(a.saida, id, 'trafego');
    return JSON.stringify(lerJSON(pasta, fs.readdirSync(pasta).sort().at(-1)).corpoPedido);
  };
  assert.equal((ultimo('com-lastro').match(abertura) ?? []).length, 3);
  assert.equal((ultimo('sem-lastro').match(abertura) ?? []).length, 0);
  assert.ok(ultimo('com-lastro').length > ultimo('sem-lastro').length + 5000);
});

test('ritmo: vai ao gravador, que segura os pedidos e anota a espera de cada um', async (t) => {
  const a = await preparar(t, { modelo: 'cadeia' });
  const esperas = (id) => {
    const pasta = path.join(a.saida, id, 'trafego');
    return fs.readdirSync(pasta).sort().map((nome) => lerJSON(pasta, nome).esperaMs);
  };

  const folgado = await rodarExecucao({ ...a.base, id: 'ritmo-folgado', passos: 2, ritmo: { tokensPorMinuto: 1e9 } });
  assert.equal(folgado.concluiuSemEmpurrao, true);
  assert.deepEqual(folgado.config.ritmo, { tokensPorMinuto: 1e9 });
  assert.deepEqual(lerJSON(a.saida, 'ritmo-folgado', 'config.json').ritmo, { tokensPorMinuto: 1e9 });
  assert.equal(esperas('ritmo-folgado').length, folgado.pedidos);
  assert.ok(esperas('ritmo-folgado').every((ms) => Number.isInteger(ms) && ms >= 0 && ms < 1000));

  // Com o limite abaixo do tamanho de um pedido, cada pedido espera a janela do anterior esvaziar.
  const apertado = await rodarExecucao({ ...a.base, id: 'ritmo-apertado', passos: 2, ritmo: { tokensPorMinuto: 1, janelaMs: 250 } });
  assert.equal(apertado.concluiuSemEmpurrao, true);
  assert.equal(apertado.pedidos, folgado.pedidos);
  const medidas = esperas('ritmo-apertado');
  assert.ok(medidas[0] < 100, `o primeiro pedido não espera: ${medidas[0]} ms`);
  assert.ok(medidas.slice(1).every((ms) => ms >= 100 && ms <= 2000), `esperas: ${medidas.join(', ')}`);
  assert.ok(apertado.duracaoMs >= 100 * (apertado.pedidos - 1));

  // Sem ritmo, o campo não aparece na gravação nem na configuração.
  const livre = await rodarExecucao({ ...a.base, id: 'sem-ritmo', passos: 2 });
  assert.ok(esperas('sem-ritmo').every((ms) => ms === undefined));
  assert.equal('ritmo' in livre.config, false);
});

test('ritmo errado é recusado antes de criar qualquer coisa', async (t) => {
  const a = await preparar(t, { modelo: 'eco' });
  await assert.rejects(rodarExecucao({ ...a.base, ritmo: 1500000 }), /ritmo tem de ser um objeto/);
  await assert.rejects(rodarExecucao({ ...a.base, ritmo: null }), /ritmo tem de ser um objeto/);
  await assert.rejects(rodarExecucao({ ...a.base, ritmo: {} }), /ritmo\.tokensPorMinuto/);
  await assert.rejects(rodarExecucao({ ...a.base, ritmo: { tokensPorMinuto: 0 } }), /ritmo\.tokensPorMinuto/);
  await assert.rejects(rodarExecucao({ ...a.base, ritmo: { tokensPorMinuto: 10, janelaMs: 0 } }), /ritmo\.janelaMs/);
  await assert.rejects(rodarExecucao({ ...a.base, ritmo: { tokensPorMinuto: 10, bytesPorToken: 'x' } }), /ritmo\.bytesPorToken/);
  await assert.rejects(rodarExecucao({ ...a.base, ritmo: { tokensPorMinuto: 10 }, gravar: false }), /gravador ligado/);
  assert.deepEqual(fs.readdirSync(a.saida), []);

  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'kit-bancada-'));
  t.after(() => fs.rmSync(pasta, { recursive: true, force: true }));
  assert.deepEqual(lerOpcoes(['--saida', pasta, '--tokens-por-minuto', '1500000']).ritmo, { tokensPorMinuto: 1500000 });
  assert.equal('ritmo' in lerOpcoes(['--saida', pasta]), false);
  assert.throws(() => lerOpcoes(['--saida', pasta, '--tokens-por-minuto', 'muitos']), /--tokens-por-minuto pede um número/);
  const arquivo = path.join(pasta, 'config.json');
  fs.writeFileSync(arquivo, JSON.stringify({ ritmo: { tokensPorMinuto: 5, janelaMs: 1000 } }));
  assert.deepEqual(lerOpcoes(['--config', arquivo, '--saida', pasta, '--tokens-por-minuto', '9']).ritmo, { tokensPorMinuto: 9, janelaMs: 1000 });
  const ajuda = capturar();
  assert.equal(await executarLinhaDeComando(['--ajuda'], { saida: ajuda, erro: capturar() }), 0);
  assert.match(ajuda.texto(), /--tokens-por-minuto N/);
  assert.equal(await executarLinhaDeComando(['--saida', pasta, '--tokens-por-minuto', '10', '--sem-gravar', '--base-url', 'http://127.0.0.1:9'], { saida: capturar(), erro: capturar() }), 2);
});

test('linha de comando: --opcoes-tarefa, tarefas na ajuda e erro de tarefa desconhecida', async (t) => {
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'kit-bancada-'));
  t.after(() => fs.rmSync(pasta, { recursive: true, force: true }));
  const ajuda = capturar();
  assert.equal(await executarLinhaDeComando(['--ajuda'], { saida: ajuda, erro: capturar() }), 0);
  assert.match(ajuda.texto(), /--tarefa <nome> +tarefa: t1, t8, t4, t3, t2, t9 /);
  assert.match(ajuda.texto(), /--opcoes-tarefa <json>/);
  for (const nome of ['t1', 't8', 't4', 't3', 't2', 't9']) assert.match(ajuda.texto(), new RegExp(`^  ${nome}  \\S`, 'm'));

  const c = lerOpcoes(['--saida', pasta, '--tarefa', 't4', '--passos', '40', '--opcoes-tarefa', '{"partes":8}']);
  assert.deepEqual({ tarefa: c.tarefa, passos: c.passos, opcoesTarefa: c.opcoesTarefa }, { tarefa: 't4', passos: 40, opcoesTarefa: { partes: 8 } });
  assert.equal('opcoesTarefa' in lerOpcoes(['--saida', pasta]), false);
  const arquivo = path.join(pasta, 'config.json');
  fs.writeFileSync(arquivo, JSON.stringify({ tarefa: 't4', opcoesTarefa: { partes: 2, prompt: 'curto' } }));
  const c2 = lerOpcoes(['--config', arquivo, '--saida', pasta, '--opcoes-tarefa', '{"prompt":"ate-o-fim"}']);
  assert.deepEqual(c2.opcoesTarefa, { partes: 2, prompt: 'ate-o-fim' });
  assert.throws(() => lerOpcoes(['--saida', pasta, '--opcoes-tarefa', '{']), /--opcoes-tarefa pede um objeto JSON/);
  assert.throws(() => lerOpcoes(['--saida', pasta, '--opcoes-tarefa', '[1]']), /--opcoes-tarefa pede um objeto JSON/);

  const erro = capturar();
  const codigo = await executarLinhaDeComando(['--saida', pasta, '--tarefa', 't0', '--base-url', 'http://127.0.0.1:9'], { saida: capturar(), erro });
  assert.equal(codigo, 2);
  assert.match(erro.texto(), /as tarefas são: t1, t8, t4, t3, t2, t9\./);
  const erro2 = capturar();
  assert.equal(await executarLinhaDeComando(['--saida', pasta, '--tarefa', 't3', '--opcoes-tarefa', '{"partes":2}', '--base-url', 'http://127.0.0.1:9'], { saida: capturar(), erro: erro2 }), 2);
  assert.match(erro2.texto(), /não conhece a opção "partes"/);
  assert.deepEqual(fs.readdirSync(pasta), ['config.json']);
});

test('custo estimado: soma pedido a pedido pela tabela; modelo sem preço dá custo nulo', async (t) => {
  const a = await preparar(t, { modelo: 'cadeia' });
  const r = await rodarExecucao({ ...a.base, id: 'custo', passos: 3, modelo: 'S5-nano' });
  const cheio = custo({ modelo: 'S5-nano', uso: r.uso });
  assert.ok(r.custoEstimado > 0);
  assert.ok(r.custoEstimado <= cheio + 1e-12 && r.custoEstimado >= cheio * 0.7 - 1e-12, 'fica entre o preço noturno e o preço cheio');
  const outro = await rodarExecucao({ ...a.base, id: 'sem-preco', passos: 3, modelo: 'modelo-de-teste' });
  assert.equal(outro.custoEstimado, null);
  assert.equal(outro.concluiu, true);
});

test('tarefa t8 manda o prompt narrado; o id padrão sai das opções', async (t) => {
  const a = await preparar(t, { modelo: 'cadeia' });
  const r = await rodarExecucao({ ...a.base, tarefa: 't8', passos: 2 });
  assert.equal(r.id, 't8-2p-agente-minimo-chat-S5-low-s11');
  assert.match(a.servidor.pedidos[0].corpo.messages.at(-1).content, /Antes de cada passo, escreva uma frase dizendo o que vai fazer\.$/);
  assert.equal(r.concluiu, true);
});

test('pasta de execução pela metade é posta de lado; execução com resultado não é refeita', async (t) => {
  const a = await preparar(t, { modelo: 'cadeia' });
  fs.mkdirSync(path.join(a.saida, 'repetida', 'tarefa'), { recursive: true });
  fs.writeFileSync(path.join(a.saida, 'repetida', 'tarefa', 'resto.txt'), 'de uma execução interrompida');
  const r = await rodarExecucao({ ...a.base, id: 'repetida', passos: 2 });
  assert.equal(r.concluiu, true);
  assert.equal(fs.readFileSync(path.join(a.saida, 'repetida.incompleta-1', 'tarefa', 'resto.txt'), 'utf8'), 'de uma execução interrompida');
  assert.equal(fs.existsSync(path.join(a.saida, 'repetida', 'tarefa', 'resto.txt')), false);
  await assert.rejects(rodarExecucao({ ...a.base, id: 'repetida', passos: 2 }), /já tem resultado/);
});

test('configuração errada é recusada antes de criar qualquer coisa', async (t) => {
  const a = await preparar(t, { modelo: 'eco' });
  await assert.rejects(rodarExecucao({ ...a.base, tarefa: 't0' }), /tarefa/);
  await assert.rejects(rodarExecucao({ ...a.base, camada: 'outra' }), /camada/);
  await assert.rejects(rodarExecucao({ ...a.base, api: 'x' }), /api/);
  await assert.rejects(rodarExecucao({ ...a.base, passos: 0 }), /passos/);
  await assert.rejects(rodarExecucao({ ...a.base, semente: undefined }), /semente/);
  await assert.rejects(rodarExecucao({ ...a.base, modelo: '' }), /modelo/);
  await assert.rejects(rodarExecucao({ ...a.base, baseUrl: undefined }), /baseUrl/);
  await assert.rejects(rodarExecucao({ ...a.base, saida: undefined }), /saída/);
  await assert.rejects(rodarExecucao({ ...a.base, id: '../fora' }), /id/);
  await assert.rejects(rodarExecucao({ ...a.base, tetos: { pedidos: 'muitos' } }), /tetos\.pedidos/);
  assert.deepEqual(fs.readdirSync(a.saida), []);
});

function capturar() {
  const partes = [];
  return { write: (texto) => partes.push(texto), texto: () => partes.join('') };
}

test('linha de comando: ajuda, erro de uso, execução e código 3 em falha de infraestrutura', async (t) => {
  const a = await preparar(t, { modelo: 'cadeia', desvios: [{ noPedido: 10, fazer: 'http-500', vezes: 1000 }] });
  const ajuda = capturar();
  assert.equal(await executarLinhaDeComando(['--ajuda'], { saida: ajuda, erro: capturar() }), 0);
  assert.match(ajuda.texto(), /--saida <dir>/);
  assert.match(ajuda.texto(), /MARITACA_API_KEY/);

  const erro = capturar();
  assert.equal(await executarLinhaDeComando(['--passos', '3'], { saida: capturar(), erro }), 2);
  assert.match(erro.texto(), /Falta a opção --saida/);
  assert.equal(await executarLinhaDeComando(['--saida', a.saida, '--nada'], { saida: capturar(), erro: capturar() }), 2);
  assert.equal(await executarLinhaDeComando(['--saida'], { saida: capturar(), erro: capturar() }), 2);
  assert.equal(await executarLinhaDeComando(['--saida', a.saida, '--passos', 'x'], { saida: capturar(), erro: capturar() }), 2);
  assert.equal(await executarLinhaDeComando(['--saida', a.saida, '--api', 'x', '--base-url', a.servidor.url], { saida: capturar(), erro: capturar() }), 2);

  const saida = capturar();
  const codigo = await executarLinhaDeComando([
    '--saida', a.saida, '--id', 'pela-linha', '--passos', '3', '--semente', '4', '--api', 'responses', '--esforco', 'medium',
    '--base-url', a.servidor.url, '--opcoes-motor', '{"esperaRepeticaoMs":5}', '--teto-empurroes', '3',
  ], { saida, erro: capturar() });
  assert.equal(codigo, 0);
  const resumo = JSON.parse(saida.texto());
  assert.equal(resumo.id, 'pela-linha');
  assert.equal(resumo.concluiuSemEmpurrao, true);
  assert.equal(resumo.todosCertos, true);
  assert.equal(resumo.pedidos, 9);
  assert.equal(resumo.pasta, path.join(a.saida, 'pela-linha'));
  const gravado = lerJSON(a.saida, 'pela-linha', 'resultado.json');
  assert.equal(gravado.config.api, 'responses');
  assert.equal(gravado.config.esforco, 'medium');
  assert.equal(gravado.config.tetos.empurroes, 3);

  const falha = capturar();
  const codigoFalha = await executarLinhaDeComando(['--saida', a.saida, '--id', 'falha', '--passos', '3', '--base-url', a.servidor.url, '--opcoes-motor', '{"esperaRepeticaoMs":5}', '--sem-gravar'], { saida: falha, erro: capturar() });
  assert.equal(codigoFalha, 3);
  assert.equal(JSON.parse(falha.texto()).infraestrutura.falhou, true);
  assert.equal(fs.existsSync(path.join(a.saida, 'falha', 'trafego')), false);
});

test('lerOpcoes: padrões, arquivo de configuração e opções da linha por cima', (t) => {
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'kit-bancada-'));
  t.after(() => fs.rmSync(pasta, { recursive: true, force: true }));
  const padrao = lerOpcoes(['--saida', pasta]);
  assert.deepEqual(
    { tarefa: padrao.tarefa, semente: padrao.semente, passos: padrao.passos, camada: padrao.camada, api: padrao.api, modelo: padrao.modelo, baseUrl: padrao.baseUrl },
    { tarefa: 't1', semente: 1, passos: 30, camada: 'agente-minimo', api: 'chat', modelo: 'S5', baseUrl: 'https://chat.maritaca.ai/api' },
  );
  const arquivo = path.join(pasta, 'config.json');
  fs.writeFileSync(arquivo, JSON.stringify({ passos: 50, modelo: 'S5-nano', tetos: { pedidos: 90 }, opcoesMotor: { raciocinio: 'omitir' } }));
  const c = lerOpcoes(['--config', arquivo, '--saida', pasta, '--modelo', 'S5-br-sp', '--teto-minutos', '5', '--opcoes-motor', '{"fluxo":false}', '--semente', 'abc']);
  assert.equal(c.passos, 50);
  assert.equal(c.modelo, 'S5-br-sp');
  assert.equal(c.semente, 'abc');
  assert.deepEqual(c.tetos, { pedidos: 90, minutos: 5 });
  assert.deepEqual(c.opcoesMotor, { raciocinio: 'omitir', fluxo: false });
  assert.throws(() => lerOpcoes(['--config', path.join(pasta, 'nao-existe.json'), '--saida', pasta]), /configuração/);
  assert.throws(() => lerOpcoes(['--saida', pasta, '--opcoes-motor', '{']), /JSON/);
});
