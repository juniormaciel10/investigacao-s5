import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { semear, anuncioDoPasso, executarLinhaDeComando, ANUNCIOS, EMPURRAO, MODOS } from './semear.mjs';
import { montarExecucao } from './execucao-de-teste.mjs';
import { gerarT1 } from '../tarefas/t1.mjs';

function pastaDeTeste(t) {
  const raiz = fs.mkdtempSync(path.join(os.tmpdir(), 'kit-semear-'));
  t.after(() => fs.rmSync(raiz, { recursive: true, force: true }));
  return raiz;
}

function fluxoDeTexto() {
  const partes = [];
  return { write: (texto) => partes.push(String(texto)), texto: () => partes.join('') };
}

// Entrada do semear a partir de uma execução montada.
function entradaDe(execucao, resto = {}) {
  return { corpo: execucao.corpo, tarefa: execucao.config.tarefa, semente: execucao.config.semente, passos: execucao.config.passos, arquivosDaTarefa: execucao.arquivos, ...resto };
}

const CONTINUAR = { role: 'user', content: [{ type: 'text', text: EMPURRAO }] };
// A fronteira do passo k na conversa montada: o índice logo depois do resultado da gravação dele.
const fronteira = (k) => 4 * k + 4;

test('os textos padrão são os das medidas já feitas', () => {
  assert.equal(EMPURRAO, 'Continue de onde parou até concluir a tarefa.');
  assert.equal(ANUNCIOS.length, 8);
  assert.equal(crypto.createHash('sha256').update(JSON.stringify(ANUNCIOS)).digest('hex'), '74ca4e6777879de2dfb486e8fd1ab076994847fa1522fa82f300d2c64294daa8');
  assert.ok(ANUNCIOS.every((a) => a.endsWith(':') && a.includes('{n}')));
  assert.deepEqual(MODOS, ['parada', 'narrado', 'continuar']);
});

test('a execução montada tem a forma esperada: seis passos lidos, cinco gravados', (t) => {
  const e = montarExecucao(pastaDeTeste(t));
  assert.equal(e.corpo.messages.length, 26);
  for (let k = 1; k <= 5; k++) {
    const gravacao = e.corpo.messages[fronteira(k) - 2];
    assert.equal(gravacao.tool_calls[0].function.name, 'write');
    assert.match(JSON.parse(gravacao.tool_calls[0].function.arguments).path, new RegExp(`saida/passo-0${k}\\.txt$`));
    assert.equal(e.corpo.messages[fronteira(k)].tool_calls[0].function.name, 'read');
  }
  assert.equal(e.corpo.messages.at(-1).role, 'tool');
  assert.match(e.corpo.messages.at(-1).content, /^Passo 6 de 6\./);
});

test('modo parada: o anúncio e a mensagem de continuar entram logo depois do resultado da gravação', (t) => {
  const e = montarExecucao(pastaDeTeste(t));
  const original = structuredClone(e.corpo);
  const { corpo, semeado } = semear(entradaDe(e, { ciclos: [4, 2] }));
  // A entrada não muda.
  assert.deepEqual(e.corpo, original);
  assert.equal(corpo.messages.length, 30);

  // Passo 2: posição 12 da entrada, que continua sendo a 12 na saída.
  assert.deepEqual(corpo.messages[12], { role: 'assistant', content: 'Passo 2 gravado. Agora vou abrir o próximo arquivo de etapas e seguir as instruções dele:' });
  assert.deepEqual(corpo.messages[13], CONTINUAR);
  // Passo 4: posição 20 da entrada, deslocada pelas duas mensagens do passo 2.
  assert.deepEqual(corpo.messages[22], { role: 'assistant', content: 'Resultado do passo 4 gravado em saida. O próximo passo é ler o arquivo seguinte da cadeia:' });
  assert.deepEqual(corpo.messages[23], CONTINUAR);
  // Antes de cada ciclo vem o resultado da gravação, e depois a leitura seguinte.
  assert.equal(corpo.messages[11].role, 'tool');
  assert.match(corpo.messages[11].content, /^Successfully wrote to .*passo-02\.txt$/);
  assert.deepEqual(corpo.messages[14], original.messages[12]);
  assert.deepEqual(corpo.messages[24], original.messages[20]);

  // Tirando as quatro mensagens plantadas, o corpo é o da entrada.
  const semPlantadas = structuredClone(corpo);
  semPlantadas.messages.splice(22, 2);
  semPlantadas.messages.splice(12, 2);
  assert.deepEqual(semPlantadas, original);
  assert.deepEqual(Object.keys(corpo), Object.keys(original));

  assert.deepEqual(semeado, {
    ciclos: [4, 2], lastro: null, modo: 'parada', empurrao: EMPURRAO, empurraoUltimo: null, sistemaAcrescentar: null, mensagensAntes: 26, mensagensDepois: 30,
    leiturasComLastro: 0, caracteresAcrescentados: 0,
    plantados: [
      { passo: 2, posicao: 12, texto: corpo.messages[12].content },
      { passo: 4, posicao: 20, texto: corpo.messages[22].content },
    ],
    ultimaMensagem: 'tool', bytes: Buffer.byteLength(JSON.stringify(corpo)),
  });
});

test('modo continuar: só a mensagem de continuar, sem o anúncio', (t) => {
  const e = montarExecucao(pastaDeTeste(t));
  const { corpo, semeado } = semear(entradaDe(e, { ciclos: [1, 3, 5], modo: 'continuar' }));
  assert.equal(corpo.messages.length, 29);
  // Posições 8, 16 e 24 da entrada, cada uma deslocada pelas inserções anteriores.
  assert.deepEqual([corpo.messages[8], corpo.messages[17], corpo.messages[26]], [CONTINUAR, CONTINUAR, CONTINUAR]);
  assert.deepEqual(corpo.messages.filter((m, i) => ![8, 17, 26].includes(i)), e.corpo.messages);
  assert.equal(corpo.messages.filter((m) => m.role === 'assistant' && typeof m.content === 'string').length, 0);
  assert.deepEqual(semeado.plantados, [{ passo: 1, posicao: 8, texto: null }, { passo: 3, posicao: 16, texto: null }, { passo: 5, posicao: 24, texto: null }]);
  assert.equal(semeado.modo, 'continuar');
  assert.equal(semeado.mensagensDepois, 29);
});

test('modo narrado: o anúncio vai junto com a chamada da resposta seguinte, sem mensagem nova', (t) => {
  const e = montarExecucao(pastaDeTeste(t));
  const { corpo, semeado } = semear(entradaDe(e, { ciclos: [2, 5], modo: 'narrado' }));
  assert.equal(corpo.messages.length, 26);
  assert.equal(corpo.messages[12].content, `${anuncioDoPasso(2)}\n\n`);
  assert.equal(corpo.messages[24].content, `${anuncioDoPasso(5)}\n\n`);
  assert.deepEqual(corpo.messages[12].tool_calls, e.corpo.messages[12].tool_calls);
  // Só o texto dessas duas respostas muda.
  const desfeito = structuredClone(corpo);
  desfeito.messages[12].content = null;
  desfeito.messages[24].content = null;
  assert.deepEqual(desfeito, e.corpo);
  assert.equal(corpo.messages.filter((m) => m.role === 'user').length, 1);
  assert.deepEqual(semeado.plantados, [{ passo: 2, posicao: 12, texto: anuncioDoPasso(2) }, { passo: 5, posicao: 24, texto: anuncioDoPasso(5) }]);
  assert.equal(semeado.mensagensDepois, 26);
});

test('o texto do anúncio depende só do número do passo', (t) => {
  const e = montarExecucao(pastaDeTeste(t));
  const texto = (ciclos, passo, modo = 'parada') => semear(entradaDe(e, { ciclos, modo })).semeado.plantados.find((p) => p.passo === passo).texto;
  const sozinho = texto([4], 4);
  assert.equal(sozinho, 'Resultado do passo 4 gravado em saida. O próximo passo é ler o arquivo seguinte da cadeia:');
  assert.equal(texto([2, 4], 4), sozinho);
  assert.equal(texto([5, 4, 1], 4), sozinho);
  assert.equal(texto([3, 4], 4, 'narrado'), sozinho);
  // Dois passos seguidos usam o mesmo modelo de texto, e a lista dá a volta depois de dezesseis passos.
  assert.equal(anuncioDoPasso(1), ANUNCIOS[0].replace('{n}', '1'));
  assert.equal(anuncioDoPasso(2), ANUNCIOS[0].replace('{n}', '2'));
  assert.equal(anuncioDoPasso(3), ANUNCIOS[1].replace('{n}', '3'));
  assert.equal(anuncioDoPasso(9), 'Passo 9 registrado. Em seguida vou ler o arquivo do passo 10 e executar a tarefa dele:');
  assert.equal(anuncioDoPasso(12), 'Gravei o resultado do passo 12. Vou abrir agora o arquivo do passo 13:');
  assert.equal(anuncioDoPasso(16), ANUNCIOS[7].replace('{n}', '16'));
  assert.equal(anuncioDoPasso(17), ANUNCIOS[0].replace('{n}', '17'));
});

test('empurrão e anúncios próprios', (t) => {
  const e = montarExecucao(pastaDeTeste(t));
  const { corpo, semeado } = semear(entradaDe(e, { ciclos: [1, 3], empurrao: 'Siga.', anuncios: ['Fiz o {n}, falta o {m}:', 'Agora o {m}:'] }));
  assert.deepEqual(corpo.messages[8], { role: 'assistant', content: 'Fiz o 1, falta o 2:' });
  assert.deepEqual(corpo.messages[9], { role: 'user', content: [{ type: 'text', text: 'Siga.' }] });
  assert.deepEqual(corpo.messages[18], { role: 'assistant', content: 'Agora o 4:' });
  assert.equal(semeado.empurrao, 'Siga.');
});

test('texto com a mesma marca duas vezes tem as duas trocadas', () => {
  // Com .replace só a primeira marca era trocada, e a segunda ia para o histórico como "{n}".
  assert.equal(anuncioDoPasso(6, ['Passo {n} concluído. Até aqui, {n} passos feitos.']), 'Passo 6 concluído. Até aqui, 6 passos feitos.');
  assert.equal(anuncioDoPasso(3, ['Do {n} para o {m}, e do {m} em diante:']), 'Do 3 para o 4, e do 4 em diante:');
  for (let passo = 1; passo <= 40; passo += 1) assert.doesNotMatch(anuncioDoPasso(passo), /\{[nm]\}/);
});

// O corpo da execução montada com a pasta temporária trocada por um caminho fixo, para o texto ser
// o mesmo em qualquer máquina.
function corpoFixo(execucao) {
  const pasta = execucao.pastaTarefa.split(path.sep).join('/');
  return JSON.parse(JSON.stringify(execucao.corpo).split(pasta).join('/trabalho/tarefa'));
}
const sha256 = (valor) => crypto.createHash('sha256').update(JSON.stringify(valor)).digest('hex');

test('sem empurraoUltimo e sem sistemaAcrescentar, o corpo de cada caso fixo tem a soma sha256 guardada', (t) => {
  const e = montarExecucao(pastaDeTeste(t));
  const fixo = corpoFixo(e);
  assert.equal(sha256(fixo), '2c7399cca681dc2f15007939bae83e1fcde4d581f46212c1ba8e6b4b722bddee');
  // A saída sem as duas opções não pode mudar em nenhum byte: há medidas feitas com corpos gerados assim.
  const casos = [
    [{ ciclos: [2, 4] }, 'ba93f5812de3abd06a4d829622909167d52ffb1ae8a10633afeb8dfccae22bfc'],
    [{ ciclos: [1, 3, 5], modo: 'continuar' }, 'db02d93f1cce58f8f4193460b02eb0b425539e87455905daf97a206374ae12dd'],
    [{ ciclos: [2, 5], modo: 'narrado' }, 'cc02c39d9b543c3c796e829de86c0a99732dca9cf051de28a366830c61f8d261'],
    [{ ciclos: [2], lastro: { caracteres: 700, passos: 3 } }, 'c5afbe5e139f73dc142dfa81925d8dbefe93db6db1dc1dce7b5c436b635ce220'],
    [{ ciclos: [1, 3], empurrao: 'Siga.', anuncios: ['Fiz o {n}, falta o {m}:', 'Agora o {m}:'] }, '51f3318e844ef11b3643e74309f8b69d91065d21ba40cedf12c0ad0439622147'],
  ];
  for (const [opcoes, soma] of casos) {
    const semOpcoes = semear(entradaDe(e, { corpo: fixo, ...opcoes }));
    assert.equal(sha256(semOpcoes.corpo), soma, JSON.stringify(opcoes));
    assert.equal(semOpcoes.semeado.empurraoUltimo, null);
    assert.equal(semOpcoes.semeado.sistemaAcrescentar, null);
    // Passar null dá o mesmo corpo que não passar.
    assert.equal(sha256(semear(entradaDe(e, { corpo: fixo, ...opcoes, empurraoUltimo: null, sistemaAcrescentar: null })).corpo), soma);
  }
});

test('empurraoUltimo: só a mensagem de continuar do maior passo muda', (t) => {
  const e = montarExecucao(pastaDeTeste(t));
  const ULTIMO = { role: 'user', content: [{ type: 'text', text: 'Agora termine a tarefa inteira.' }] };
  for (const ciclos of [[1, 3, 5], [5, 1, 3]]) {
    const semOpcao = semear(entradaDe(e, { ciclos }));
    const { corpo, semeado } = semear(entradaDe(e, { ciclos, empurraoUltimo: ULTIMO.content[0].text }));
    assert.equal(corpo.messages.length, 32);
    // Passos 1, 3 e 5: posições 8, 16 e 24 da entrada, cada ciclo com duas mensagens.
    assert.deepEqual([corpo.messages[9], corpo.messages[19], corpo.messages[29]], [CONTINUAR, CONTINUAR, ULTIMO]);
    assert.deepEqual(corpo.messages.filter((m, i) => i !== 29), semOpcao.corpo.messages.filter((m, i) => i !== 29));
    assert.equal(semeado.empurraoUltimo, ULTIMO.content[0].text);
    assert.equal(semeado.empurrao, EMPURRAO);
    assert.deepEqual(semeado.plantados, semOpcao.semeado.plantados);
    assert.equal(semeado.bytes, Buffer.byteLength(JSON.stringify(corpo)));
  }

  // No modo continuar, com empurrão próprio nas outras mensagens.
  const r = semear(entradaDe(e, { ciclos: [2, 4], modo: 'continuar', empurrao: 'Siga.', empurraoUltimo: ULTIMO.content[0].text }));
  assert.deepEqual(r.corpo.messages[12], { role: 'user', content: [{ type: 'text', text: 'Siga.' }] });
  assert.deepEqual(r.corpo.messages[21], ULTIMO);
  // Com um ciclo só, ele é o último.
  assert.deepEqual(semear(entradaDe(e, { ciclos: [3], empurraoUltimo: ULTIMO.content[0].text })).corpo.messages[17], ULTIMO);
  // Sem ciclos não há mensagem para trocar.
  assert.deepEqual(semear(entradaDe(e, { empurraoUltimo: 'Siga.' })).corpo, e.corpo);

  assert.throws(() => semear(entradaDe(e, { ciclos: [2], modo: 'narrado', empurraoUltimo: 'Siga.' })), (erro) => erro instanceof RangeError && /empurraoUltimo não vale no modo narrado/.test(erro.message));
  assert.throws(() => semear(entradaDe(e, { ciclos: [2], empurraoUltimo: '' })), TypeError);
  assert.throws(() => semear(entradaDe(e, { ciclos: [2], empurraoUltimo: 3 })), TypeError);
});

test('sistemaAcrescentar: o parágrafo entra no fim da mensagem de sistema, depois de uma linha em branco', (t) => {
  const e = montarExecucao(pastaDeTeste(t));
  const original = structuredClone(e.corpo);
  const paragrafo = 'Ao terminar um passo, siga para o próximo sem esperar resposta.';
  const { corpo, semeado } = semear(entradaDe(e, { sistemaAcrescentar: paragrafo }));
  assert.deepEqual(e.corpo, original);
  assert.equal(corpo.messages[0].role, 'system');
  assert.equal(corpo.messages[0].content, `${original.messages[0].content}\n\n${paragrafo}`);
  assert.deepEqual(corpo.messages.slice(1), original.messages.slice(1));
  assert.equal(semeado.sistemaAcrescentar, paragrafo);
  assert.equal(semeado.empurraoUltimo, null);
  assert.equal(semeado.mensagensDepois, 26);
  assert.equal(semeado.bytes, Buffer.byteLength(JSON.stringify(corpo)));

  // Junto com ciclos, e nos três modos: o resto do corpo é o mesmo de sem a opção.
  for (const modo of MODOS) {
    const semOpcao = semear(entradaDe(e, { ciclos: [2, 4], modo }));
    const comOpcao = semear(entradaDe(e, { ciclos: [2, 4], modo, sistemaAcrescentar: paragrafo }));
    assert.equal(comOpcao.corpo.messages[0].content, `${original.messages[0].content}\n\n${paragrafo}`);
    assert.deepEqual(comOpcao.corpo.messages.slice(1), semOpcao.corpo.messages.slice(1));
    assert.deepEqual(comOpcao.semeado.plantados, semOpcao.semeado.plantados);
  }

  // A primeira mensagem tem de ser de sistema, com o conteúdo em texto.
  const semSistema = structuredClone(e.corpo);
  semSistema.messages.shift();
  assert.throws(() => semear(entradaDe(e, { corpo: semSistema, sistemaAcrescentar: paragrafo })), /a primeira mensagem do corpo não é uma mensagem de sistema em texto/);
  const emPartes = structuredClone(e.corpo);
  emPartes.messages[0].content = [{ type: 'text', text: emPartes.messages[0].content }];
  assert.throws(() => semear(entradaDe(e, { corpo: emPartes, sistemaAcrescentar: paragrafo })), /a primeira mensagem do corpo não é uma mensagem de sistema em texto/);
  assert.throws(() => semear(entradaDe(e, { corpo: { ...e.corpo, messages: [] }, sistemaAcrescentar: paragrafo })), /mensagem de sistema em texto/);
  assert.throws(() => semear(entradaDe(e, { sistemaAcrescentar: '' })), TypeError);
  assert.throws(() => semear(entradaDe(e, { sistemaAcrescentar: ['x'] })), TypeError);
});

test('linha de comando: --empurrao-ultimo e --sistema-acrescentar', (t) => {
  const raiz = pastaDeTeste(t);
  const e = montarExecucao(raiz);
  const arquivoSaida = path.join(raiz, 'com-opcoes.json');
  const saida = fluxoDeTexto();
  const erro = fluxoDeTexto();
  const argumentos = ['--base', e.arquivoTrafego, '--saida', arquivoSaida, '--ciclos', '2,4', '--empurrao-ultimo', 'Agora termine.', '--sistema-acrescentar', 'Não pare entre os passos.'];
  assert.equal(executarLinhaDeComando(argumentos, { saida, erro }), 0);
  assert.equal(erro.texto(), '');
  const gravado = JSON.parse(fs.readFileSync(arquivoSaida, 'utf8'));
  const esperado = semear(entradaDe(e, { ciclos: [2, 4], empurraoUltimo: 'Agora termine.', sistemaAcrescentar: 'Não pare entre os passos.' }));
  assert.deepEqual(gravado.corpoPedido, esperado.corpo);
  assert.deepEqual(gravado.corpoPedido.messages[13], CONTINUAR);
  assert.deepEqual(gravado.corpoPedido.messages[23], { role: 'user', content: [{ type: 'text', text: 'Agora termine.' }] });
  assert.ok(gravado.corpoPedido.messages[0].content.endsWith('\n\nNão pare entre os passos.'));
  assert.equal(gravado.semeado.empurraoUltimo, 'Agora termine.');
  assert.equal(gravado.semeado.sistemaAcrescentar, 'Não pare entre os passos.');
  const impresso = JSON.parse(saida.texto());
  assert.equal(impresso.empurraoUltimo, 'Agora termine.');
  assert.equal(impresso.sistemaAcrescentar, 'Não pare entre os passos.');

  // Sem as opções, os dois campos ficam null no arquivo e o corpo é o de sempre.
  assert.equal(executarLinhaDeComando(['--base', e.arquivoTrafego, '--saida', arquivoSaida, '--ciclos', '2,4'], { saida: fluxoDeTexto(), erro: fluxoDeTexto() }), 0);
  const semOpcoes = JSON.parse(fs.readFileSync(arquivoSaida, 'utf8'));
  assert.equal(semOpcoes.semeado.empurraoUltimo, null);
  assert.equal(semOpcoes.semeado.sistemaAcrescentar, null);
  assert.deepEqual(semOpcoes.corpoPedido, semear(entradaDe(e, { ciclos: [2, 4] })).corpo);

  // No modo narrado o --empurrao-ultimo é erro de uso, e nada é gravado.
  const naoGravado = path.join(raiz, 'nao-gravado.json');
  const base = ['--base', e.arquivoTrafego, '--saida', naoGravado, '--ciclos', '2'];
  const deUso = [
    [[...base, '--modo', 'narrado', '--empurrao-ultimo', 'Siga.'], /--empurrao-ultimo não vale no modo narrado/],
    [[...base, '--empurrao-ultimo'], /Opção desconhecida ou sem valor: --empurrao-ultimo/],
    [[...base, '--empurrao-ultimo', ''], /empurraoUltimo como texto/],
    [[...base, '--sistema-acrescentar', ''], /sistemaAcrescentar como texto/],
  ];
  for (const [lista, padrao] of deUso) {
    const texto = fluxoDeTexto();
    assert.equal(executarLinhaDeComando(lista, { saida: fluxoDeTexto(), erro: texto }), 2, lista.slice(6).join(' '));
    assert.match(texto.texto(), padrao);
  }
  assert.equal(fs.existsSync(naoGravado), false);
  const ajuda = fluxoDeTexto();
  executarLinhaDeComando(['--ajuda'], { saida: ajuda, erro: fluxoDeTexto() });
  assert.match(ajuda.texto(), /--empurrao-ultimo "<texto>"/);
  assert.match(ajuda.texto(), /--sistema-acrescentar "<texto>"/);
});

test('sem ciclos e sem lastro o corpo sai igual, e a tarefa t8 também serve', (t) => {
  const raiz = pastaDeTeste(t);
  const e = montarExecucao(raiz);
  const r = semear(entradaDe(e));
  assert.deepEqual(r.corpo, e.corpo);
  assert.notEqual(r.corpo, e.corpo);
  assert.deepEqual(r.semeado.plantados, []);
  assert.equal(r.semeado.bytes, Buffer.byteLength(JSON.stringify(e.corpo)));
  const narrada = montarExecucao(raiz, { nome: 'narrada', tarefa: 't8' });
  assert.equal(semear(entradaDe(narrada, { ciclos: [3] })).corpo.messages.length, 28);
});

test('lastro: o resultado das leituras dos primeiros passos vira o arquivo regenerado com anexo', (t) => {
  const raiz = pastaDeTeste(t);
  const e = montarExecucao(raiz);
  const lastro = { caracteres: 700, passos: 3 };
  const temporariasAntes = fs.readdirSync(os.tmpdir()).filter((n) => n.startsWith('semear-')).sort();
  const { corpo, semeado } = semear(entradaDe(e, { lastro, ciclos: [2] }));
  assert.deepEqual(fs.readdirSync(os.tmpdir()).filter((n) => n.startsWith('semear-')).sort(), temporariasAntes);

  // A mesma tarefa gerada à parte, com o lastro.
  const comLastro = path.join(raiz, 'com-lastro');
  const { gabarito } = gerarT1({ pasta: comLastro, semente: e.config.semente, passos: e.config.passos, lastro });
  assert.deepEqual(gabarito.etapas, e.gabarito.etapas);
  const semCiclo = structuredClone(corpo.messages);
  semCiclo.splice(12, 2);
  let acrescentados = 0;
  semCiclo.forEach((m, i) => {
    const passo = (i - 5) / 4 + 1;
    if (i >= 5 && Number.isInteger(passo) && passo <= 3) {
      const regenerado = fs.readFileSync(path.join(comLastro, 'etapas', `${gabarito.etapas[passo - 1]}.txt`), 'utf8');
      assert.equal(m.content, regenerado);
      assert.ok(regenerado.startsWith(e.corpo.messages[i].content));
      assert.ok(regenerado.length > e.corpo.messages[i].content.length + 300);
      assert.equal(m.tool_call_id, e.corpo.messages[i].tool_call_id);
      acrescentados += regenerado.length - e.corpo.messages[i].content.length;
    } else assert.deepEqual(m, e.corpo.messages[i], `mensagem ${i}`);
  });
  assert.equal(semeado.leiturasComLastro, 3);
  assert.equal(semeado.caracteresAcrescentados, acrescentados);
  assert.deepEqual(semeado.lastro, lastro);
  assert.deepEqual(semeado.plantados.map((p) => [p.passo, p.posicao]), [[2, 12]]);
  assert.equal(semeado.bytes, Buffer.byteLength(JSON.stringify(corpo)));
});

test('lastro: erro quando a conversa não leu o arquivo inteiro, e quando a tarefa regenerada é outra', (t) => {
  const e = montarExecucao(pastaDeTeste(t));
  const lastro = { caracteres: 700, passos: 3 };
  // A segunda leitura voltou cortada.
  const cortado = structuredClone(e.corpo);
  cortado.messages[9].content = cortado.messages[9].content.slice(0, 40);
  assert.throws(() => semear(entradaDe(e, { corpo: cortado, lastro })), /esperava trocar 3 leituras e troquei 2: a base não leu inteiros os arquivos dos primeiros passos/);
  // A conversa só chegou ao passo 2.
  const curta = structuredClone(e.corpo);
  curta.messages.length = 10;
  assert.throws(() => semear(entradaDe(e, { corpo: curta, lastro })), /esperava trocar 3 leituras e troquei 2/);
  // Outra semente gera outros arquivos.
  assert.throws(() => semear(entradaDe(e, { semente: 8, lastro })), /regenerado não começa com o da execução: semente ou opções diferentes/);
  // Arquivo de passo diferente do que a semente gera.
  const nome = `etapas/${e.gabarito.etapas[0]}.txt`;
  assert.throws(() => semear(entradaDe(e, { arquivosDaTarefa: { ...e.arquivos, [nome]: `${e.arquivos[nome]}mudou` }, lastro })), /regenerado não começa com o da execução/);
  assert.throws(() => semear(entradaDe(e, { arquivosDaTarefa: {}, lastro })), /regenerado não começa com o da execução/);
  assert.throws(() => semear(entradaDe(e, { arquivosDaTarefa: undefined, lastro })), TypeError);
  assert.throws(() => semear(entradaDe(e, { lastro: { caracteres: 700 } })), RangeError);
  assert.throws(() => semear(entradaDe(e, { lastro: { caracteres: 100, passos: 2 } })), RangeError);
  assert.throws(() => semear(entradaDe(e, { lastro: { caracteres: 700, passos: 7 } })), RangeError);
});

test('cada erro dos ciclos', (t) => {
  const e = montarExecucao(pastaDeTeste(t));
  assert.throws(() => semear(entradaDe(e, { ciclos: [2.5] })), /ciclos como números de passo inteiros/);
  assert.throws(() => semear(entradaDe(e, { ciclos: [0] })), RangeError);
  assert.throws(() => semear(entradaDe(e, { ciclos: '2,4' })), RangeError);
  assert.throws(() => semear(entradaDe(e, { modo: 'outro' })), /modo parada, narrado ou continuar/);
  assert.throws(() => semear(entradaDe(e, { tarefa: 't4' })), /a base é da tarefa "t4"; semear só conhece a cadeia \(t1 e t8\)/);
  assert.throws(() => semear(entradaDe(e, { corpo: { model: 'S5', input: [] } })), /não é um pedido da Chat Completions \(sem "messages"\)/);
  assert.throws(() => semear(entradaDe(e, { corpo: null })), /Chat Completions/);
  assert.throws(() => semear(entradaDe(e, { empurrao: '' })), TypeError);
  assert.throws(() => semear(entradaDe(e, { anuncios: [] })), TypeError);

  // O passo 6 foi lido e não foi gravado.
  assert.throws(() => semear(entradaDe(e, { ciclos: [2, 6] })), /a base não tem a gravação do passo 6/);
  // O corpo termina no resultado da gravação do passo 5.
  const noFim = structuredClone(e.corpo);
  noFim.messages.length = 24;
  assert.throws(() => semear(entradaDe(e, { corpo: noFim, ciclos: [5] })), /o passo 5 é o último do corpo: o ciclo ficaria depois do ponto medido/);
  assert.equal(semear(entradaDe(e, { corpo: noFim, ciclos: [4] })).corpo.messages.length, 26);
  // Depois da gravação do passo 3 já vem uma mensagem do usuário.
  const comUsuario = structuredClone(e.corpo);
  comUsuario.messages.splice(16, 0, structuredClone(CONTINUAR));
  assert.throws(() => semear(entradaDe(e, { corpo: comUsuario, ciclos: [3] })), /depois do passo 3 vem uma mensagem "user", e não a resposta seguinte do assistente/);

  // Modo narrado: a resposta seguinte precisa ter chamada e não pode ter texto.
  const semChamada = structuredClone(e.corpo);
  semChamada.messages.splice(16, 0, { role: 'assistant', content: 'Vou seguir:' });
  assert.throws(() => semear(entradaDe(e, { corpo: semChamada, ciclos: [3], modo: 'narrado' })), /a resposta depois do passo 3 não tem chamada: o modo narrado pede anúncio com chamada/);
  const comTexto = structuredClone(e.corpo);
  comTexto.messages[16].content = 'Agora o passo 4.';
  assert.throws(() => semear(entradaDe(e, { corpo: comTexto, ciclos: [3], modo: 'narrado' })), /a resposta depois do passo 3 já tem texto: o modo narrado só serve a conversa sem texto/);
  assert.equal(semear(entradaDe(e, { corpo: comTexto, ciclos: [3] })).corpo.messages.length, 28);

  // Chamada com argumentos que não são JSON não conta como gravação.
  const quebrado = structuredClone(e.corpo);
  quebrado.messages[10].tool_calls[0].function.arguments = '{"path":';
  assert.throws(() => semear(entradaDe(e, { corpo: quebrado, ciclos: [2] })), /não tem a gravação do passo 2/);
});

test('caminho com barra invertida e duas gravações na mesma resposta', (t) => {
  const e = montarExecucao(pastaDeTeste(t));
  const corpo = structuredClone(e.corpo);
  // A gravação do passo 2 com caminho de barras invertidas.
  const chamada = corpo.messages[10].tool_calls[0].function;
  const argumentos = JSON.parse(chamada.arguments);
  chamada.arguments = JSON.stringify({ ...argumentos, path: argumentos.path.replace(/\//g, '\\') });
  assert.deepEqual(semear(entradaDe(e, { corpo, ciclos: [2] })).semeado.plantados.map((p) => p.posicao), [12]);
  // A resposta que grava o passo 3 ganha uma segunda chamada, com o resultado dela: a fronteira vem depois dos dois resultados.
  corpo.messages[14].tool_calls.push({ id: 'call_extra', type: 'function', function: { name: 'read', arguments: '{"path":"etapas/outro.txt"}' } });
  corpo.messages.splice(16, 0, { role: 'tool', content: 'conteúdo', tool_call_id: 'call_extra' });
  const r = semear(entradaDe(e, { corpo, ciclos: [3] }));
  assert.deepEqual(r.semeado.plantados.map((p) => p.posicao), [17]);
  assert.equal(r.corpo.messages[16].tool_call_id, 'call_extra');
  assert.equal(r.corpo.messages[17].content, anuncioDoPasso(3));
});

test('linha de comando: lê a execução, grava o arquivo e não guarda o caminho da base', (t) => {
  const raiz = pastaDeTeste(t);
  const e = montarExecucao(raiz);
  const arquivoSaida = path.join(raiz, 'casos', 'semeado.json');
  const saida = fluxoDeTexto();
  const erro = fluxoDeTexto();
  assert.equal(executarLinhaDeComando(['--base', e.arquivoTrafego, '--saida', arquivoSaida, '--ciclos', '2,4', '--lastro', '700:2'], { saida, erro }), 0);
  assert.equal(erro.texto(), '');
  const gravado = JSON.parse(fs.readFileSync(arquivoSaida, 'utf8'));
  assert.deepEqual(Object.keys(gravado), ['caminho', 'metodo', 'corpoPedido', 'semeado']);
  assert.equal(gravado.caminho, '/chat/completions');
  assert.equal(gravado.metodo, 'POST');
  const esperado = semear(entradaDe(e, { ciclos: [2, 4], lastro: { caracteres: 700, passos: 2 } }));
  assert.deepEqual(gravado.corpoPedido, esperado.corpo);
  assert.deepEqual(gravado.semeado, { base: { execucao: 'execucao-s7', trafego: '0012.json' }, ...esperado.semeado });
  assert.equal(Object.keys(gravado.semeado)[0], 'base');
  assert.equal(JSON.stringify(gravado.semeado).includes(path.basename(raiz)), false);
  const impresso = JSON.parse(saida.texto());
  assert.deepEqual(impresso.plantados, [2, 4]);
  assert.equal(impresso.leiturasComLastro, 2);
  assert.equal(impresso.mensagensDepois, 30);

  // Modo, empurrão e anúncios pela linha de comando.
  const arquivoAnuncios = path.join(raiz, 'anuncios.json');
  fs.writeFileSync(arquivoAnuncios, JSON.stringify(['Terminei o {n}:']));
  const outro = path.join(raiz, 'outro.json');
  assert.equal(executarLinhaDeComando(['--base', e.arquivoTrafego, '--saida', outro, '--ciclos', '3', '--modo', 'parada', '--empurrao', 'Siga.', '--anuncios', arquivoAnuncios], { saida: fluxoDeTexto(), erro: fluxoDeTexto() }), 0);
  const lido = JSON.parse(fs.readFileSync(outro, 'utf8'));
  assert.deepEqual(lido.corpoPedido.messages[16], { role: 'assistant', content: 'Terminei o 3:' });
  assert.deepEqual(lido.corpoPedido.messages[17], { role: 'user', content: [{ type: 'text', text: 'Siga.' }] });
  assert.equal(executarLinhaDeComando(['--base', e.arquivoTrafego, '--saida', outro, '--ciclos', '3', '--modo', 'narrado'], { saida: fluxoDeTexto(), erro: fluxoDeTexto() }), 0);
  assert.equal(JSON.parse(fs.readFileSync(outro, 'utf8')).semeado.modo, 'narrado');
});

test('linha de comando: ajuda, erros de uso e erros da semeadura', (t) => {
  const raiz = pastaDeTeste(t);
  const e = montarExecucao(raiz);
  const arquivoSaida = path.join(raiz, 'nao-gravado.json');
  const ajuda = fluxoDeTexto();
  assert.equal(executarLinhaDeComando(['--ajuda'], { saida: ajuda, erro: fluxoDeTexto() }), 0);
  assert.match(ajuda.texto(), /--ciclos 2,4,6/);
  const base = ['--base', e.arquivoTrafego, '--saida', arquivoSaida];
  const deUso = [
    [[], /Faltam as opções --base e --saida/],
    [['--base', e.arquivoTrafego], /Faltam as opções --base e --saida/],
    [[...base, '--ciclos', '2,x'], /--ciclos pede números de passo inteiros/],
    [[...base, '--ciclos', '0'], /--ciclos pede números de passo inteiros/],
    [[...base, '--modo', 'outro'], /--modo pede parada, narrado ou continuar/],
    [[...base, '--lastro', '45000'], /--lastro pede <caracteres>:<passos>/],
    [[...base, '--nada', '1'], /Opção desconhecida ou sem valor: --nada/],
    [[...base, '--ciclos'], /Opção desconhecida ou sem valor: --ciclos/],
  ];
  for (const [argumentos, padrao] of deUso) {
    const erro = fluxoDeTexto();
    assert.equal(executarLinhaDeComando(argumentos, { saida: fluxoDeTexto(), erro }), 2, argumentos.slice(4).join(' '));
    assert.match(erro.texto(), padrao);
  }
  // Erros da semeadura: a mensagem sai no erro e nada é gravado.
  const erro = fluxoDeTexto();
  assert.equal(executarLinhaDeComando([...base, '--ciclos', '6'], { saida: fluxoDeTexto(), erro }), 1);
  assert.match(erro.texto(), /a base não tem a gravação do passo 6/);
  const outraTarefa = montarExecucao(raiz, { nome: 'outra' });
  fs.writeFileSync(path.join(outraTarefa.pastaExecucao, 'config.json'), JSON.stringify({ ...outraTarefa.config, tarefa: 't3' }));
  const erro2 = fluxoDeTexto();
  assert.equal(executarLinhaDeComando(['--base', outraTarefa.arquivoTrafego, '--saida', arquivoSaida], { saida: fluxoDeTexto(), erro: erro2 }), 2);
  assert.match(erro2.texto(), /a base é da tarefa "t3"/);
  assert.equal(executarLinhaDeComando(['--base', path.join(raiz, 'nada', 'trafego', '0001.json'), '--saida', arquivoSaida], { saida: fluxoDeTexto(), erro: fluxoDeTexto() }), 1);
  assert.equal(fs.existsSync(arquivoSaida), false);
});

test('o arquivo roda como programa', (t) => {
  const raiz = pastaDeTeste(t);
  const e = montarExecucao(raiz);
  const programa = fileURLToPath(new URL('./semear.mjs', import.meta.url));
  const arquivoSaida = path.join(raiz, 'semeado.json');
  const r = spawnSync(process.execPath, [programa, '--base', e.arquivoTrafego, '--saida', arquivoSaida, '--ciclos', '1,2,3'], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  assert.deepEqual(JSON.parse(r.stdout).plantados, [1, 2, 3]);
  assert.equal(JSON.parse(fs.readFileSync(arquivoSaida, 'utf8')).corpoPedido.messages.length, 32);
  assert.equal(spawnSync(process.execPath, [programa], { encoding: 'utf8' }).status, 2);
});
