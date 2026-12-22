import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { semear, passosComFronteira, ehRotaDaResponses, anuncioDoPasso, idDeMensagemSemAssinatura, executarLinhaDeComando, ANUNCIOS, EMPURRAO, MODOS } from './semear.mjs';
import { montarExecucao } from './execucao-de-teste.mjs';
import { reenviar } from './reenviar.mjs';
import { iniciarServidorFalso } from '../servidor-falso/servidor.mjs';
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
    api: 'chat', ciclos: [4, 2], lastro: null, modo: 'parada', empurrao: EMPURRAO, empurraoUltimo: null, sistemaAcrescentar: null, mensagensAntes: 26, mensagensDepois: 30,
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
  // Um texto pode citar o número do passo mais de uma vez: todas as marcas têm de ser trocadas.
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
  // Sem as duas opções, o corpo de cada caso tem de dar sempre a mesma soma.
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
  assert.throws(() => semear(entradaDe(e, { corpo: { model: 'S5', input: 'texto' } })), /não é um pedido da Chat Completions \(sem "messages"\) nem da Responses \(sem "input" em lista\)/);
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

// Base gravada na Responses.

const CONTINUAR_R = { role: 'user', content: [{ type: 'input_text', text: EMPURRAO }] };
// A fronteira do passo k no input montado: o índice logo depois do resultado da gravação dele.
const fronteiraR = (k) => 6 * k + 5;
// Item de mensagem do assistente como o Pi manda um texto sem identificador da API.
const anuncioR = (texto, id) => ({ type: 'message', role: 'assistant', content: [{ type: 'output_text', text: texto, annotations: [] }], status: 'completed', id });
const executarNaResponses = (t, opcoes = {}) => montarExecucao(pastaDeTeste(t), { api: 'responses', ...opcoes });
const semReasoning = (itens) => itens.filter((item) => item.type !== 'reasoning');

test('a execução montada na Responses tem a forma do pedido do Pi', (t) => {
  const e = executarNaResponses(t);
  assert.deepEqual(Object.keys(e.corpo), ['model', 'input', 'stream', 'store', 'max_output_tokens', 'tools', 'reasoning', 'include']);
  assert.equal(e.corpo.store, false);
  assert.deepEqual(e.corpo.reasoning, { effort: 'high', summary: 'auto' });
  assert.deepEqual(e.corpo.include, ['reasoning.encrypted_content']);
  assert.deepEqual(e.corpo.tools.map((f) => Object.keys(f)), [['type', 'name', 'description', 'parameters'], ['type', 'name', 'description', 'parameters']]);
  assert.equal(e.config.api, 'responses');
  assert.equal(JSON.parse(fs.readFileSync(e.arquivoTrafego, 'utf8')).caminho, '/v1/responses');

  const { input } = e.corpo;
  assert.equal(input.length, 38);
  assert.deepEqual(Object.keys(input[0]), ['role', 'content']);
  assert.equal(input[0].role, 'system');
  assert.deepEqual(Object.keys(input[1].content[0]), ['type', 'text']);
  assert.equal(input[1].content[0].type, 'input_text');
  // Cada resposta: raciocínio, chamada e resultado.
  assert.deepEqual(input.slice(2).map((item) => item.type), Array.from({ length: 12 }, () => ['reasoning', 'function_call', 'function_call_output']).flat());
  assert.deepEqual(Object.keys(input[2]), ['id', 'type', 'content', 'encrypted_content', 'summary']);
  assert.match(input[2].id, /^rs_teste\d{4}$/);
  assert.deepEqual(Object.keys(input[3]), ['type', 'call_id', 'name', 'status', 'arguments']);
  assert.deepEqual(Object.keys(input[4]), ['type', 'call_id', 'output']);
  for (let k = 1; k <= 5; k++) {
    const gravacao = input[fronteiraR(k) - 2];
    assert.equal(gravacao.name, 'write');
    assert.match(JSON.parse(gravacao.arguments).path, new RegExp(`saida/passo-0${k}\\.txt$`));
    assert.equal(input[fronteiraR(k)].type, 'reasoning');
    assert.equal(input[fronteiraR(k) + 1].name, 'read');
  }
  assert.match(input.at(-1).output, /^Passo 6 de 6\./);
  assert.throws(() => montarExecucao(pastaDeTeste(t), { api: 'outra' }), RangeError);
});

test('Responses, modo parada: o anúncio e a mensagem de continuar entram logo depois do resultado da gravação', (t) => {
  const e = executarNaResponses(t);
  const original = structuredClone(e.corpo);
  const { corpo, semeado } = semear(entradaDe(e, { ciclos: [4, 2], caminho: '/v1/responses' }));
  // A entrada não muda.
  assert.deepEqual(e.corpo, original);
  assert.equal(corpo.input.length, 42);

  // Passo 2: posição 17 da entrada. Antes dela há 11 mensagens na contagem do Pi: a do usuário e,
  // de cada uma das cinco chamadas, a resposta e o resultado.
  assert.deepEqual(corpo.input[17], anuncioR('Passo 2 gravado. Agora vou abrir o próximo arquivo de etapas e seguir as instruções dele:', 'msg_pi_11'));
  assert.deepEqual(Object.keys(corpo.input[17]), ['type', 'role', 'content', 'status', 'id']);
  assert.deepEqual(corpo.input[18], CONTINUAR_R);
  // Passo 4: posição 29 da entrada, deslocada pelos dois itens do passo 2. Antes dela há 19
  // mensagens da base e as duas plantadas no passo 2.
  assert.deepEqual(corpo.input[31], anuncioR('Resultado do passo 4 gravado em saida. O próximo passo é ler o arquivo seguinte da cadeia:', 'msg_pi_21'));
  assert.deepEqual(corpo.input[32], CONTINUAR_R);
  // Antes de cada ciclo vem o resultado da gravação, e depois o raciocínio da leitura seguinte.
  assert.match(corpo.input[16].output, /^Successfully wrote to .*passo-02\.txt$/);
  assert.deepEqual(corpo.input[19], original.input[17]);
  assert.equal(corpo.input[19].type, 'reasoning');
  assert.deepEqual(corpo.input[33], original.input[29]);

  // Tirando os quatro itens plantados, o corpo é o da entrada.
  const semPlantados = structuredClone(corpo);
  semPlantados.input.splice(31, 2);
  semPlantados.input.splice(17, 2);
  assert.deepEqual(semPlantados, original);
  assert.deepEqual(Object.keys(corpo), Object.keys(original));
  assert.equal(JSON.stringify(semPlantados), JSON.stringify(original));

  assert.deepEqual(semeado, {
    api: 'responses', ciclos: [4, 2], lastro: null, modo: 'parada', empurrao: EMPURRAO, empurraoUltimo: null, sistemaAcrescentar: null,
    mensagensAntes: 38, mensagensDepois: 42, itensAntes: 38, itensDepois: 42, semRaciocinio: false, raciocinioTirados: 0,
    leiturasComLastro: 0, caracteresAcrescentados: 0,
    plantados: [
      { passo: 2, posicao: 17, texto: anuncioDoPasso(2), id: 'msg_pi_11' },
      { passo: 4, posicao: 29, texto: anuncioDoPasso(4), id: 'msg_pi_21' },
    ],
    ultimaMensagem: 'function_call_output', bytes: Buffer.byteLength(JSON.stringify(corpo)),
  });
});

test('Responses, modo continuar: só o item de usuário, sem o anúncio', (t) => {
  const e = executarNaResponses(t);
  const { corpo, semeado } = semear(entradaDe(e, { ciclos: [1, 3, 5], modo: 'continuar' }));
  assert.equal(corpo.input.length, 41);
  // Posições 11, 23 e 35 da entrada, cada uma deslocada pelas inserções anteriores.
  assert.deepEqual([corpo.input[11], corpo.input[24], corpo.input[37]], [CONTINUAR_R, CONTINUAR_R, CONTINUAR_R]);
  assert.deepEqual(corpo.input.filter((item, i) => ![11, 24, 37].includes(i)), e.corpo.input);
  assert.equal(corpo.input.filter((item) => item.role === 'assistant').length, 0);
  assert.deepEqual(semeado.plantados, [{ passo: 1, posicao: 11, texto: null, id: null }, { passo: 3, posicao: 23, texto: null, id: null }, { passo: 5, posicao: 35, texto: null, id: null }]);
  assert.equal(semeado.modo, 'continuar');
  assert.equal(semeado.itensDepois, 41);
  assert.equal(semeado.mensagensDepois, 41);
});

test('Responses, modo narrado: o anúncio entra depois do raciocínio da resposta seguinte e antes da chamada', (t) => {
  const e = executarNaResponses(t);
  const { corpo, semeado } = semear(entradaDe(e, { ciclos: [2, 5], modo: 'narrado' }));
  assert.equal(corpo.input.length, 40);
  // Passo 2: a resposta seguinte começa na posição 17 (raciocínio) e a chamada dela está na 18.
  // O texto faz parte dessa resposta, que é a mensagem 11 na contagem do Pi.
  assert.deepEqual(corpo.input[17], e.corpo.input[17]);
  assert.equal(corpo.input[17].type, 'reasoning');
  assert.deepEqual(corpo.input[18], anuncioR(anuncioDoPasso(2), 'msg_pi_11'));
  assert.deepEqual(corpo.input[19], e.corpo.input[18]);
  assert.equal(corpo.input[19].type, 'function_call');
  // Passo 5: raciocínio na posição 35 da entrada, deslocada por um item. Nada plantado conta como
  // mensagem nova, e a resposta seguinte é a mensagem 23.
  assert.equal(corpo.input[36].type, 'reasoning');
  assert.deepEqual(corpo.input[37], anuncioR(anuncioDoPasso(5), 'msg_pi_23'));
  assert.equal(corpo.input[38].type, 'function_call');
  assert.deepEqual(corpo.input.filter((item, i) => ![18, 37].includes(i)), e.corpo.input);
  assert.equal(corpo.input.filter((item) => item.role === 'user').length, 1);
  assert.deepEqual(semeado.plantados, [{ passo: 2, posicao: 17, texto: anuncioDoPasso(2), id: 'msg_pi_11' }, { passo: 5, posicao: 35, texto: anuncioDoPasso(5), id: 'msg_pi_23' }]);

  // Sem item de raciocínio na base, o anúncio fica logo antes da chamada, com o mesmo id.
  const semR = { ...e.corpo, input: semReasoning(e.corpo.input) };
  const r = semear(entradaDe(e, { corpo: semR, ciclos: [2], modo: 'narrado' }));
  assert.deepEqual(r.semeado.plantados, [{ passo: 2, posicao: 12, texto: anuncioDoPasso(2), id: 'msg_pi_11' }]);
  assert.equal(r.corpo.input[11].type, 'function_call_output');
  assert.deepEqual(r.corpo.input[12], anuncioR(anuncioDoPasso(2), 'msg_pi_11'));
  assert.deepEqual(r.corpo.input[13], semR.input[12]);
  assert.equal(r.corpo.input[13].type, 'function_call');
});

test('Responses: o id da mensagem plantada segue a regra do Pi para texto sem identificador da API', (t) => {
  assert.equal(idDeMensagemSemAssinatura(0), 'msg_pi_0');
  assert.equal(idDeMensagemSemAssinatura(37), 'msg_pi_37');
  assert.equal(idDeMensagemSemAssinatura(37, 1), 'msg_pi_37_1');
  assert.equal(idDeMensagemSemAssinatura(37, 2), 'msg_pi_37_2');

  const e = executarNaResponses(t);
  // Um ciclo só no passo k: antes dele há a mensagem do usuário, a leitura do INICIO (resposta e
  // resultado) e quatro mensagens por passo. O número não depende de haver itens de raciocínio.
  const semR = { ...e.corpo, input: semReasoning(e.corpo.input) };
  for (let k = 1; k <= 5; k++) {
    for (const corpo of [e.corpo, semR]) {
      for (const modo of ['parada', 'narrado']) {
        assert.deepEqual(semear(entradaDe(e, { corpo, ciclos: [k], modo })).semeado.plantados.map((p) => p.id), [`msg_pi_${4 * k + 3}`], `passo ${k}, modo ${modo}`);
      }
    }
  }
  // Cada ciclo anterior desloca o número: dois no modo parada (anúncio e continuar), nenhum no narrado.
  assert.deepEqual(semear(entradaDe(e, { ciclos: [1, 2, 3, 4, 5] })).semeado.plantados.map((p) => p.id), ['msg_pi_7', 'msg_pi_13', 'msg_pi_19', 'msg_pi_25', 'msg_pi_31']);
  assert.deepEqual(semear(entradaDe(e, { ciclos: [1, 2, 3, 4, 5], modo: 'narrado' })).semeado.plantados.map((p) => p.id), ['msg_pi_7', 'msg_pi_11', 'msg_pi_15', 'msg_pi_19', 'msg_pi_23']);
  // Os ids plantados não se repetem e não batem com nenhum id da base.
  const { corpo } = semear(entradaDe(e, { ciclos: [1, 2, 3, 4, 5] }));
  const ids = corpo.input.map((item) => item.id).filter((id) => id !== undefined);
  assert.equal(new Set(ids).size, ids.length);

  // Uma mensagem do assistente que já estava na base, sozinha entre um resultado e o usuário, conta
  // como uma mensagem, e a mensagem de usuário depois dela como outra.
  const comParada = structuredClone(e.corpo);
  comParada.input.splice(fronteiraR(1), 0, anuncioR('Parei aqui.', 'msg_da_base'), structuredClone(CONTINUAR_R));
  const r = semear(entradaDe(e, { corpo: comParada, ciclos: [2] }));
  assert.deepEqual(r.semeado.plantados, [{ passo: 2, posicao: 19, texto: anuncioDoPasso(2), id: 'msg_pi_13' }]);
  assert.equal(r.corpo.input[fronteiraR(1)].id, 'msg_da_base');
});

test('Responses: empurrão e anúncios próprios, e empurraoUltimo só no maior passo', (t) => {
  const e = executarNaResponses(t);
  const proprio = semear(entradaDe(e, { ciclos: [1, 3], empurrao: 'Siga.', anuncios: ['Fiz o {n}, falta o {m}:', 'Agora o {m}:'] }));
  assert.deepEqual(proprio.corpo.input[11], anuncioR('Fiz o 1, falta o 2:', 'msg_pi_7'));
  assert.deepEqual(proprio.corpo.input[12], { role: 'user', content: [{ type: 'input_text', text: 'Siga.' }] });
  assert.deepEqual(proprio.corpo.input[25], anuncioR('Agora o 4:', 'msg_pi_17'));
  assert.equal(proprio.semeado.empurrao, 'Siga.');

  const ULTIMO = { role: 'user', content: [{ type: 'input_text', text: 'Agora termine a tarefa inteira.' }] };
  for (const ciclos of [[1, 3, 5], [5, 1, 3]]) {
    const semOpcao = semear(entradaDe(e, { ciclos }));
    const { corpo, semeado } = semear(entradaDe(e, { ciclos, empurraoUltimo: ULTIMO.content[0].text }));
    assert.equal(corpo.input.length, 44);
    // Passos 1, 3 e 5: posições 11, 23 e 35 da entrada, cada ciclo com dois itens.
    assert.deepEqual([corpo.input[12], corpo.input[26], corpo.input[40]], [CONTINUAR_R, CONTINUAR_R, ULTIMO]);
    assert.deepEqual(corpo.input.filter((item, i) => i !== 40), semOpcao.corpo.input.filter((item, i) => i !== 40));
    assert.equal(semeado.empurraoUltimo, ULTIMO.content[0].text);
    assert.deepEqual(semeado.plantados, semOpcao.semeado.plantados);
    assert.equal(semeado.bytes, Buffer.byteLength(JSON.stringify(corpo)));
  }
  const r = semear(entradaDe(e, { ciclos: [2, 4], modo: 'continuar', empurrao: 'Siga.', empurraoUltimo: ULTIMO.content[0].text }));
  assert.deepEqual(r.corpo.input[17], { role: 'user', content: [{ type: 'input_text', text: 'Siga.' }] });
  assert.deepEqual(r.corpo.input[30], ULTIMO);
  assert.deepEqual(semear(entradaDe(e, { empurraoUltimo: 'Siga.' })).corpo, e.corpo);
  assert.throws(() => semear(entradaDe(e, { ciclos: [2], modo: 'narrado', empurraoUltimo: 'Siga.' })), (erro) => erro instanceof RangeError && /empurraoUltimo não vale no modo narrado/.test(erro.message));
});

test('Responses, sistemaAcrescentar: o parágrafo entra no fim do conteúdo do primeiro item', (t) => {
  const e = executarNaResponses(t);
  const original = structuredClone(e.corpo);
  const paragrafo = 'Ao terminar um passo, siga para o próximo sem esperar resposta.';
  const { corpo, semeado } = semear(entradaDe(e, { sistemaAcrescentar: paragrafo }));
  assert.deepEqual(e.corpo, original);
  assert.deepEqual(corpo.input[0], { role: 'system', content: `${original.input[0].content}\n\n${paragrafo}` });
  assert.deepEqual(corpo.input.slice(1), original.input.slice(1));
  assert.equal(semeado.sistemaAcrescentar, paragrafo);
  assert.equal(semeado.itensDepois, 38);
  for (const modo of MODOS) {
    const semOpcao = semear(entradaDe(e, { ciclos: [2, 4], modo }));
    const comOpcao = semear(entradaDe(e, { ciclos: [2, 4], modo, sistemaAcrescentar: paragrafo }));
    assert.equal(comOpcao.corpo.input[0].content, `${original.input[0].content}\n\n${paragrafo}`);
    assert.deepEqual(comOpcao.corpo.input.slice(1), semOpcao.corpo.input.slice(1));
    assert.deepEqual(comOpcao.semeado.plantados, semOpcao.semeado.plantados);
  }
  const semSistema = structuredClone(e.corpo);
  semSistema.input.shift();
  assert.throws(() => semear(entradaDe(e, { corpo: semSistema, sistemaAcrescentar: paragrafo })), /a primeira mensagem do corpo não é uma mensagem de sistema em texto/);
  const emPartes = structuredClone(e.corpo);
  emPartes.input[0].content = [{ type: 'input_text', text: emPartes.input[0].content }];
  assert.throws(() => semear(entradaDe(e, { corpo: emPartes, sistemaAcrescentar: paragrafo })), /mensagem de sistema em texto/);
});

test('Responses, semRaciocinio: saem todos os itens de raciocínio e mais nada muda', (t) => {
  const e = executarNaResponses(t);
  const original = structuredClone(e.corpo);
  const sozinha = semear(entradaDe(e, { semRaciocinio: true }));
  assert.deepEqual(e.corpo, original);
  assert.equal(original.input.filter((item) => item.type === 'reasoning').length, 12);
  assert.equal(sozinha.corpo.input.length, 26);
  assert.equal(sozinha.corpo.input.some((item) => item.type === 'reasoning'), false);
  assert.deepEqual(sozinha.corpo.input, semReasoning(original.input));
  // Os campos do topo ficam como vieram, na mesma ordem.
  assert.deepEqual({ ...sozinha.corpo, input: null }, { ...original, input: null });
  assert.deepEqual(Object.keys(sozinha.corpo), Object.keys(original));
  assert.deepEqual(sozinha.corpo.include, ['reasoning.encrypted_content']);
  assert.deepEqual(sozinha.corpo.reasoning, { effort: 'high', summary: 'auto' });
  assert.equal(sozinha.corpo.store, false);
  assert.equal(JSON.stringify(sozinha.corpo).includes('rs_teste'), false);
  assert.equal(JSON.stringify(sozinha.corpo).includes('conteudo-cifrado-de-teste'), false);
  assert.deepEqual([sozinha.semeado.itensAntes, sozinha.semeado.itensDepois, sozinha.semeado.raciocinioTirados, sozinha.semeado.semRaciocinio], [38, 26, 12, true]);
  assert.deepEqual(sozinha.semeado.plantados, []);
  assert.equal(sozinha.semeado.bytes, Buffer.byteLength(JSON.stringify(sozinha.corpo)));

  // Com ciclos, nos três modos: o corpo é o de sem a opção, tirados os itens de raciocínio, e é o
  // mesmo que sai de uma base que já não tinha esses itens.
  for (const modo of MODOS) {
    const semOpcao = semear(entradaDe(e, { ciclos: [2, 4], modo }));
    const comOpcao = semear(entradaDe(e, { ciclos: [2, 4], modo, semRaciocinio: true }));
    assert.equal(comOpcao.corpo.input.some((item) => item.type === 'reasoning'), false);
    assert.deepEqual(comOpcao.corpo, { ...semOpcao.corpo, input: semReasoning(semOpcao.corpo.input) }, modo);
    assert.deepEqual(comOpcao.corpo, semear(entradaDe(e, { corpo: sozinha.corpo, ciclos: [2, 4], modo })).corpo, modo);
    assert.equal(comOpcao.semeado.raciocinioTirados, 12);
    assert.equal(comOpcao.semeado.itensDepois, comOpcao.corpo.input.length);
    assert.deepEqual(comOpcao.semeado.plantados, semOpcao.semeado.plantados);
  }
  const semItens = semear(entradaDe(e, { corpo: sozinha.corpo, semRaciocinio: true }));
  assert.equal(semItens.semeado.raciocinioTirados, 0);
  assert.deepEqual(semItens.corpo, sozinha.corpo);
  assert.throws(() => semear(entradaDe(e, { semRaciocinio: 'sim' })), TypeError);
});

test('Responses: resposta com mais de uma chamada, a fronteira fica depois do último resultado', (t) => {
  const e = executarNaResponses(t);
  const corpo = structuredClone(e.corpo);
  // A resposta que grava o passo 3 (raciocínio na 20, gravação na 21) ganha mais duas chamadas, e os
  // três resultados vêm depois das três chamadas.
  corpo.input.splice(22, 0,
    { type: 'function_call', call_id: 'call_extra1', name: 'read', status: 'completed', arguments: '{"path":"etapas/outro.txt"}' },
    { type: 'function_call', call_id: 'call_extra2', name: 'read', status: 'completed', arguments: '{"path":"etapas/mais-um.txt"}' });
  corpo.input.splice(25, 0,
    { type: 'function_call_output', call_id: 'call_extra1', output: 'conteúdo' },
    { type: 'function_call_output', call_id: 'call_extra2', output: 'conteúdo' });
  assert.deepEqual(corpo.input.slice(20, 28).map((item) => item.type), ['reasoning', 'function_call', 'function_call', 'function_call', 'function_call_output', 'function_call_output', 'function_call_output', 'reasoning']);
  const r = semear(entradaDe(e, { corpo, ciclos: [3] }));
  // Dois resultados a mais antes da fronteira: duas mensagens a mais na contagem do Pi.
  assert.deepEqual(r.semeado.plantados, [{ passo: 3, posicao: 27, texto: anuncioDoPasso(3), id: 'msg_pi_17' }]);
  assert.equal(r.corpo.input[26].call_id, 'call_extra2');
  assert.deepEqual(r.corpo.input[27], anuncioR(anuncioDoPasso(3), 'msg_pi_17'));
  assert.deepEqual(r.corpo.input[28], CONTINUAR_R);
  assert.equal(r.corpo.input[29].type, 'reasoning');
  // A gravação como segunda chamada da resposta dá a mesma fronteira.
  const trocado = structuredClone(corpo);
  [trocado.input[21], trocado.input[22]] = [trocado.input[22], trocado.input[21]];
  assert.deepEqual(semear(entradaDe(e, { corpo: trocado, ciclos: [3] })).semeado.plantados.map((p) => p.posicao), [27]);
  // Caminho com barra invertida.
  const chamada = corpo.input[15];
  const argumentos = JSON.parse(chamada.arguments);
  chamada.arguments = JSON.stringify({ ...argumentos, path: argumentos.path.replace(/\//g, '\\') });
  assert.deepEqual(semear(entradaDe(e, { corpo, ciclos: [2] })).semeado.plantados.map((p) => p.posicao), [17]);
});

test('Responses: cada erro, e as opções recusadas onde não valem', (t) => {
  const e = executarNaResponses(t);
  const chat = montarExecucao(pastaDeTeste(t));
  // Lastro só na Chat, semRaciocinio só na Responses.
  assert.throws(() => semear(entradaDe(e, { lastro: { caracteres: 700, passos: 3 } })), (erro) => erro instanceof RangeError && /lastro não vale com base da Responses/.test(erro.message));
  assert.throws(() => semear(entradaDe(chat, { semRaciocinio: true })), (erro) => erro instanceof RangeError && /semRaciocinio não vale com base da Chat Completions/.test(erro.message));
  assert.throws(() => semear(entradaDe(chat, { ciclos: [2], semRaciocinio: true })), RangeError);
  // O caminho gravado tem de ser o da API do corpo.
  assert.throws(() => semear(entradaDe(e, { caminho: '/chat/completions' })), (erro) => erro instanceof RangeError && /o corpo é da Responses e o caminho gravado é "\/chat\/completions"/.test(erro.message));
  assert.throws(() => semear(entradaDe(chat, { caminho: '/v1/responses' })), (erro) => erro instanceof RangeError && /o corpo é da Chat Completions e o caminho gravado é "\/v1\/responses"/.test(erro.message));
  assert.throws(() => semear(entradaDe(e, { caminho: 7 })), TypeError);
  assert.deepEqual(semear(entradaDe(e, { caminho: '/responses' })).corpo, e.corpo);
  assert.deepEqual(semear(entradaDe(chat, { caminho: '/v1/chat/completions' })).corpo, chat.corpo);
  assert.throws(() => semear(entradaDe(e, { corpo: { ...e.corpo, messages: [] } })), /tem "messages" e "input" ao mesmo tempo/);

  assert.throws(() => semear(entradaDe(e, { ciclos: [2, 6] })), /a base não tem a gravação do passo 6/);
  const noFim = structuredClone(e.corpo);
  noFim.input.length = 35;
  assert.throws(() => semear(entradaDe(e, { corpo: noFim, ciclos: [5] })), /o passo 5 é o último do corpo: o ciclo ficaria depois do ponto medido/);
  assert.equal(semear(entradaDe(e, { corpo: noFim, ciclos: [4] })).corpo.input.length, 37);
  const comUsuario = structuredClone(e.corpo);
  comUsuario.input.splice(23, 0, structuredClone(CONTINUAR_R));
  assert.throws(() => semear(entradaDe(e, { corpo: comUsuario, ciclos: [3] })), /depois do passo 3 vem um item "user", e não a resposta seguinte do assistente/);

  // Modo narrado: a resposta seguinte precisa ter chamada e não pode ter texto.
  const semChamada = structuredClone(e.corpo);
  semChamada.input.splice(23, 2, anuncioR('Vou seguir:', 'msg_da_base'));
  assert.throws(() => semear(entradaDe(e, { corpo: semChamada, ciclos: [3], modo: 'narrado' })), /a resposta depois do passo 3 já tem texto/);
  const soRaciocinio = structuredClone(e.corpo);
  soRaciocinio.input.splice(24, 1);
  assert.throws(() => semear(entradaDe(e, { corpo: soRaciocinio, ciclos: [3], modo: 'narrado' })), /a resposta depois do passo 3 não tem chamada: o modo narrado pede anúncio com chamada/);
  const comTexto = structuredClone(e.corpo);
  comTexto.input.splice(24, 0, anuncioR('Agora o passo 4.', 'msg_da_base'));
  assert.throws(() => semear(entradaDe(e, { corpo: comTexto, ciclos: [3], modo: 'narrado' })), /a resposta depois do passo 3 já tem texto: o modo narrado só serve a conversa sem texto/);
  assert.equal(semear(entradaDe(e, { corpo: comTexto, ciclos: [3] })).corpo.input.length, 41);

  // Chamada com argumentos que não são JSON não conta como gravação.
  const quebrado = structuredClone(e.corpo);
  quebrado.input[15].arguments = '{"path":';
  assert.throws(() => semear(entradaDe(e, { corpo: quebrado, ciclos: [2] })), /não tem a gravação do passo 2/);
});

test('Responses, linha de comando: grava o arquivo, aceita --sem-raciocinio e recusa o que não vale', (t) => {
  const raiz = pastaDeTeste(t);
  const e = montarExecucao(raiz, { api: 'responses' });
  const chat = montarExecucao(raiz, { nome: 'na-chat' });
  const arquivoSaida = path.join(raiz, 'casos', 'semeado.json');
  const saida = fluxoDeTexto();
  const erro = fluxoDeTexto();
  assert.equal(executarLinhaDeComando(['--base', e.arquivoTrafego, '--saida', arquivoSaida, '--ciclos', '2,4', '--sem-raciocinio', '--empurrao-ultimo', 'Agora termine.', '--sistema-acrescentar', 'Não pare entre os passos.'], { saida, erro }), 0);
  assert.equal(erro.texto(), '');
  const gravado = JSON.parse(fs.readFileSync(arquivoSaida, 'utf8'));
  assert.deepEqual(Object.keys(gravado), ['caminho', 'metodo', 'corpoPedido', 'semeado']);
  assert.equal(gravado.caminho, '/v1/responses');
  assert.equal(gravado.metodo, 'POST');
  const esperado = semear(entradaDe(e, { ciclos: [2, 4], semRaciocinio: true, empurraoUltimo: 'Agora termine.', sistemaAcrescentar: 'Não pare entre os passos.' }));
  assert.deepEqual(gravado.corpoPedido, esperado.corpo);
  assert.deepEqual(gravado.semeado, { base: { execucao: 'execucao-s7', trafego: '0012.json' }, ...esperado.semeado });
  assert.equal(gravado.corpoPedido.input.length, 30);
  assert.equal(JSON.stringify(gravado).includes(path.basename(raiz)), true);
  assert.equal(JSON.stringify(gravado.semeado).includes(path.basename(raiz)), false);
  const impresso = JSON.parse(saida.texto());
  assert.deepEqual(impresso.plantados, [2, 4]);
  assert.equal(impresso.api, 'responses');
  assert.equal(impresso.raciocinioTirados, 12);

  // Só --sem-raciocinio, em qualquer lugar da linha.
  const outro = path.join(raiz, 'sem-raciocinio.json');
  assert.equal(executarLinhaDeComando(['--sem-raciocinio', '--base', e.arquivoTrafego, '--saida', outro], { saida: fluxoDeTexto(), erro: fluxoDeTexto() }), 0);
  const lido = JSON.parse(fs.readFileSync(outro, 'utf8'));
  assert.deepEqual(lido.corpoPedido, { ...e.corpo, input: semReasoning(e.corpo.input) });
  assert.deepEqual([lido.semeado.api, lido.semeado.itensAntes, lido.semeado.itensDepois, lido.semeado.raciocinioTirados], ['responses', 38, 26, 12]);
  // Sem a opção, os itens de raciocínio ficam.
  assert.equal(executarLinhaDeComando(['--base', e.arquivoTrafego, '--saida', outro, '--ciclos', '3', '--modo', 'narrado'], { saida: fluxoDeTexto(), erro: fluxoDeTexto() }), 0);
  const narrado = JSON.parse(fs.readFileSync(outro, 'utf8'));
  assert.equal(narrado.corpoPedido.input.filter((item) => item.type === 'reasoning').length, 12);
  assert.equal(narrado.semeado.semRaciocinio, false);
  assert.equal(narrado.corpoPedido.input[24].id, 'msg_pi_15');
  // Base da Chat: o arquivo diz a API.
  assert.equal(executarLinhaDeComando(['--base', chat.arquivoTrafego, '--saida', outro, '--ciclos', '3'], { saida: fluxoDeTexto(), erro: fluxoDeTexto() }), 0);
  assert.equal(JSON.parse(fs.readFileSync(outro, 'utf8')).semeado.api, 'chat');

  // Erros de uso, sem gravar nada.
  const naoGravado = path.join(raiz, 'nao-gravado.json');
  const trocado = path.join(e.pastaExecucao, 'trafego', '0013.json');
  fs.writeFileSync(trocado, JSON.stringify({ n: 13, metodo: 'POST', caminho: '/chat/completions', corpoPedido: e.corpo, status: 200 }));
  const deUso = [
    [['--base', e.arquivoTrafego, '--saida', naoGravado, '--lastro', '700:2'], /lastro não vale com base da Responses/],
    [['--base', chat.arquivoTrafego, '--saida', naoGravado, '--sem-raciocinio'], /semRaciocinio não vale com base da Chat Completions/],
    [['--base', chat.arquivoTrafego, '--saida', naoGravado, '--ciclos', '2', '--sem-raciocinio'], /só com base da Responses/],
    [['--base', trocado, '--saida', naoGravado], /o corpo é da Responses e o caminho gravado é "\/chat\/completions"/],
    [['--base', e.arquivoTrafego, '--saida', naoGravado, '--sem-raciocinio', 'sim'], /Opção desconhecida ou sem valor: sim/],
  ];
  for (const [lista, padrao] of deUso) {
    const texto = fluxoDeTexto();
    assert.equal(executarLinhaDeComando(lista, { saida: fluxoDeTexto(), erro: texto }), 2, lista.slice(4).join(' '));
    assert.match(texto.texto(), padrao);
  }
  assert.equal(fs.existsSync(naoGravado), false);
  const ajuda = fluxoDeTexto();
  executarLinhaDeComando(['--ajuda'], { saida: ajuda, erro: fluxoDeTexto() });
  assert.match(ajuda.texto(), /--sem-raciocinio /);
  assert.match(ajuda.texto(), /Responses/);
  assert.match(ajuda.texto(), /o anúncio entra depois dos itens de\s+raciocínio da resposta seguinte/);
  assert.doesNotMatch(ajuda.texto(), /depois do item de/);
});

test('linha de comando: --lastro com base da Responses é erro de uso mesmo sem a pasta tarefa/etapas', (t) => {
  const raiz = pastaDeTeste(t);
  const e = montarExecucao(raiz, { api: 'responses' });
  const chat = montarExecucao(path.join(raiz, 'chat'));
  const naoGravado = path.join(raiz, 'nao-gravado.json');
  const chamar = (base) => {
    const erro = fluxoDeTexto();
    const codigo = executarLinhaDeComando(['--base', base, '--saida', naoGravado, '--lastro', '700:2'], { saida: fluxoDeTexto(), erro });
    return { codigo, erro: erro.texto() };
  };
  fs.rmSync(path.join(e.pastaExecucao, 'tarefa', 'etapas'), { recursive: true });
  assert.deepEqual(chamar(e.arquivoTrafego), { codigo: 2, erro: 'Erro: lastro não vale com base da Responses: só com base da Chat Completions.\n' });
  // Sem a pasta tarefa/ inteira dá o mesmo.
  fs.rmSync(path.join(e.pastaExecucao, 'tarefa'), { recursive: true, force: true });
  assert.equal(chamar(e.arquivoTrafego).codigo, 2);
  // Com base da Chat a pasta é lida: se ela falta, é erro de leitura.
  fs.rmSync(path.join(chat.pastaExecucao, 'tarefa', 'etapas'), { recursive: true });
  const semPasta = chamar(chat.arquivoTrafego);
  assert.equal(semPasta.codigo, 1);
  assert.match(semPasta.erro, /ENOENT/);
  assert.equal(fs.existsSync(naoGravado), false);
});

test('ehRotaDaResponses: o caminho, sem a consulta e sem barras no fim, termina em /responses', () => {
  for (const caminho of ['/responses', '/v1/responses', '/api/v1/responses', '/v1/responses/', '/v1/responses//', '/v1/responses?x=1', '/v1/responses/?stream=true', '/prefixo/qualquer/responses']) {
    assert.equal(ehRotaDaResponses(caminho), true, caminho);
  }
  for (const caminho of ['/chat/completions', '/v1/chat/completions', '/api/v1/chat/completions?x=responses', '/v1/chat/completions/', '/v1/responses/resp_1', '/v1/responses-antigas/chat/completions', '/v1/minhasresponses', 'responses', '', '/v1/Responses', '/models']) {
    assert.equal(ehRotaDaResponses(caminho), false, caminho);
  }
  for (const outro of [undefined, null, 7, {}, ['/v1/responses']]) assert.equal(ehRotaDaResponses(outro), false);
});

test('o semear usa a regra da rota: caminho da Responses com consulta ou barra no fim vale, e caminho que só contém a palavra não vale', (t) => {
  const e = montarExecucao(pastaDeTeste(t), { api: 'responses' });
  const chat = montarExecucao(pastaDeTeste(t));
  for (const caminho of ['/v1/responses', '/responses/', '/api/v1/responses?x=1']) {
    assert.equal(semear(entradaDe(e, { ciclos: [2], caminho })).semeado.api, 'responses', caminho);
    assert.throws(() => semear(entradaDe(chat, { ciclos: [2], caminho })), /o corpo é da Chat Completions e o caminho gravado é/, caminho);
  }
  for (const caminho of ['/v1/chat/completions', '/chat/completions?x=1', '/v1/responses-antigas/chat/completions']) {
    assert.equal(semear(entradaDe(chat, { ciclos: [2], caminho })).semeado.api, 'chat', caminho);
    assert.throws(() => semear(entradaDe(e, { ciclos: [2], caminho })), /o corpo é da Responses e o caminho gravado é/, caminho);
  }
});

test('ponta a ponta: o corpo semeado da Responses é reenviado ao servidor falso e a forma da resposta é contada', async (t) => {
  const raiz = pastaDeTeste(t);
  const e = montarExecucao(raiz, { api: 'responses' });
  const servidor = await iniciarServidorFalso({ roteiro: { modelo: 'cadeia', raciocinio: 'nenhum' } });
  t.after(() => servidor.fechar());
  const casos = {
    semeado: ['--ciclos', '1,2,3,4,5'],
    'semeado-sem-raciocinio': ['--ciclos', '1,2,3,4,5', '--sem-raciocinio'],
    narrado: ['--ciclos', '2,4', '--modo', 'narrado'],
  };
  const corpos = {};
  for (const [nome, opcoes] of Object.entries(casos)) {
    const arquivo = path.join(raiz, 'casos', `${nome}.json`);
    assert.equal(executarLinhaDeComando(['--base', e.arquivoTrafego, '--saida', arquivo, ...opcoes], { saida: fluxoDeTexto(), erro: fluxoDeTexto() }), 0);
    corpos[nome] = JSON.parse(fs.readFileSync(arquivo, 'utf8')).corpoPedido;
  }
  assert.equal(corpos.semeado.input.length, 48);
  assert.equal(corpos['semeado-sem-raciocinio'].input.length, 36);

  const saida = path.join(raiz, 'rodada');
  const r = await reenviar({
    id: 'semeado-responses', saida, n: 2, pausaMs: 0, baseUrl: servidor.url, gravar: false,
    pontos: Object.keys(casos).map((nome) => ({ nome, trafego: `casos/${nome}.json` })),
  }, { chave: 'chave-de-teste', pastaDaConfig: raiz });
  assert.equal(r.parou, null);

  // Cada pedido saiu pela rota da Responses com o corpo semeado inteiro.
  assert.equal(servidor.pedidos.length, 6);
  assert.deepEqual([...new Set(servidor.pedidos.map((p) => p.caminho))], ['/v1/responses']);
  assert.deepEqual(servidor.pedidos.slice(0, 3).map((p) => p.corpo), [corpos.semeado, corpos['semeado-sem-raciocinio'], corpos.narrado]);

  // O servidor leu o histórico semeado: o passo 6 foi lido e falta gravar, e a resposta é a gravação dele.
  assert.equal(r.linhas.length, 6);
  for (const linha of r.linhas) {
    assert.equal(linha.erro, null);
    assert.equal(linha.forma, 'so-chamada');
    assert.deepEqual(linha.chamadas, ['write']);
    assert.match(JSON.parse(linha.argumentos).path, /saida\/passo-06\.txt$/);
  }
  for (const p of r.resumo) {
    assert.equal(p.n, 2);
    assert.deepEqual(p.formas, { 'so-chamada': 2, 'mensagem-e-chamada': 0, 'so-mensagem': 0, vazia: 0, erro: 0 });
    assert.deepEqual([p.semChamada.k, p.semChamada.n], [0, 2]);
    assert.deepEqual(p.numeroDeChamadas, { 1: 2 });
  }
});

test('ponta a ponta: o servidor falso conta as paradas plantadas no corpo semeado da Responses', async (t) => {
  const raiz = pastaDeTeste(t);
  // A base gravou os passos 1 e 2 e leu o passo 3. O ciclo entra depois do passo 2.
  const e = montarExecucao(raiz, { api: 'responses', lidos: 3 });
  // Cortado logo depois do ciclo, o corpo semeado termina na parada plantada e na mensagem de continuar.
  const comParada = semear(entradaDe(e, { ciclos: [2] })).corpo;
  comParada.input.length = fronteiraR(2) + 2;
  assert.equal(comParada.input.at(-2).id, 'msg_pi_11');
  assert.deepEqual(comParada.input.at(-1), CONTINUAR_R);
  // O mesmo ponto sem o ciclo: o corpo da base cortado no resultado da gravação do passo 2.
  const semParada = structuredClone(e.corpo);
  semParada.input.length = fronteiraR(2);
  fs.mkdirSync(path.join(raiz, 'casos'), { recursive: true });
  fs.writeFileSync(path.join(raiz, 'casos', 'com-parada.json'), JSON.stringify({ caminho: '/v1/responses', metodo: 'POST', corpoPedido: comParada }));
  fs.writeFileSync(path.join(raiz, 'casos', 'sem-parada.json'), JSON.stringify({ caminho: '/v1/responses', metodo: 'POST', corpoPedido: semParada }));

  // Com teimosia, o servidor para de novo quando a última resposta do assistente foi uma parada.
  const servidor = await iniciarServidorFalso({ roteiro: { modelo: 'cadeia', raciocinio: 'nenhum', teimosia: { ultimas: 1 } } });
  t.after(() => servidor.fechar());
  const r = await reenviar({
    id: 'paradas-plantadas', saida: path.join(raiz, 'rodada'), n: 2, pausaMs: 0, baseUrl: servidor.url, gravar: false,
    pontos: [{ nome: 'com-parada', trafego: 'casos/com-parada.json' }, { nome: 'sem-parada', trafego: 'casos/sem-parada.json' }],
  }, { chave: 'chave-de-teste', pastaDaConfig: raiz });
  assert.equal(r.parou, null);
  const porPonto = Object.fromEntries(r.resumo.map((p) => [p.ponto, p]));
  assert.deepEqual(porPonto['com-parada'].formas, { 'so-chamada': 0, 'mensagem-e-chamada': 0, 'so-mensagem': 2, vazia: 0, erro: 0 });
  assert.deepEqual([porPonto['com-parada'].semChamada.k, porPonto['com-parada'].semChamada.n], [2, 2]);
  assert.deepEqual(porPonto['sem-parada'].formas, { 'so-chamada': 2, 'mensagem-e-chamada': 0, 'so-mensagem': 0, vazia: 0, erro: 0 });
  assert.deepEqual(r.linhas.filter((l) => l.ponto === 'sem-parada').map((l) => l.chamadas), [['read'], ['read']]);
});

test('passosComFronteira na Chat: no meio de um passo, logo depois de uma gravação, resposta com duas chamadas e corpo que não é de cadeia', (t) => {
  const e = montarExecucao(pastaDeTeste(t));
  // O corpo inteiro leu até o passo 6 e gravou até o 5.
  assert.deepEqual(passosComFronteira(e.corpo), [1, 2, 3, 4, 5]);
  assert.deepEqual(passosComFronteira(e.corpo, '/chat/completions'), [1, 2, 3, 4, 5]);
  const ate = (n) => ({ ...e.corpo, messages: e.corpo.messages.slice(0, n) });
  // O passo k ocupa de 4k a 4k + 3: leitura, resultado, gravação, resultado.
  assert.deepEqual(passosComFronteira(ate(4)), []);
  assert.deepEqual(passosComFronteira(ate(14)), [1, 2]);
  assert.deepEqual(passosComFronteira(ate(16)), [1, 2, 3]);
  assert.deepEqual(passosComFronteira(ate(18)), [1, 2, 3]);
  // A fronteira é a mesma posição em que o semear planta o ciclo.
  assert.deepEqual(semear(entradaDe(e, { ciclos: passosComFronteira(ate(18)) })).semeado.plantados.map((p) => p.posicao), [8, 12, 16]);

  // Resposta com duas chamadas: a gravação do passo 3 e a leitura seguinte na mesma resposta.
  const juntas = structuredClone(e.corpo);
  const [leitura, resultado] = juntas.messages.splice(16, 2);
  juntas.messages[14].tool_calls.push(leitura.tool_calls[0]);
  juntas.messages.splice(16, 0, resultado);
  assert.deepEqual(juntas.messages.slice(14, 18).map((m) => m.role), ['assistant', 'tool', 'tool', 'assistant']);
  assert.deepEqual(passosComFronteira(juntas), [1, 2, 3, 4, 5]);
  assert.deepEqual(passosComFronteira({ ...juntas, messages: juntas.messages.slice(0, 17) }), [1, 2, 3]);
  assert.deepEqual(semear(entradaDe(e, { corpo: juntas, ciclos: [3] })).semeado.plantados.map((p) => p.posicao), [17]);

  // Corpo que não é de cadeia, ou de outra API que a do caminho: lista vazia, sem erro.
  for (const corpo of [null, undefined, 'texto', 7, [], {}, { model: 'S5' }, { messages: 'texto' }, { input: 'texto' }, { messages: [], input: [] }, { messages: [] }, { messages: [null, { role: 'user', content: 'oi' }] }]) {
    assert.deepEqual(passosComFronteira(corpo), [], JSON.stringify(corpo));
  }
  assert.deepEqual(passosComFronteira(e.corpo, '/v1/responses'), []);
  // A entrada não é alterada.
  const copia = structuredClone(e.corpo);
  passosComFronteira(e.corpo);
  assert.deepEqual(e.corpo, copia);
});

test('passosComFronteira na Responses: no meio de um passo, logo depois de uma gravação e resposta com duas chamadas', (t) => {
  const e = executarNaResponses(t);
  assert.deepEqual(passosComFronteira(e.corpo), [1, 2, 3, 4, 5]);
  assert.deepEqual(passosComFronteira(e.corpo, '/v1/responses'), [1, 2, 3, 4, 5]);
  assert.deepEqual(passosComFronteira(e.corpo, '/responses?x=1'), [1, 2, 3, 4, 5]);
  assert.deepEqual(passosComFronteira(e.corpo, '/chat/completions'), []);
  const ate = (n) => ({ ...e.corpo, input: e.corpo.input.slice(0, n) });
  // O passo k ocupa de 6k - 1 a 6k + 4: raciocínio, leitura, resultado, raciocínio, gravação, resultado.
  assert.deepEqual(passosComFronteira(ate(5)), []);
  assert.deepEqual(passosComFronteira(ate(20)), [1, 2]);
  assert.deepEqual(passosComFronteira(ate(23)), [1, 2, 3]);
  assert.deepEqual(passosComFronteira(ate(26)), [1, 2, 3]);
  assert.deepEqual(semear(entradaDe(e, { ciclos: passosComFronteira(ate(26)) })).semeado.plantados.map((p) => p.posicao), [11, 17, 23]);

  // A resposta que grava o passo 3 ganha uma segunda chamada, e os dois resultados vêm depois.
  const juntas = structuredClone(e.corpo);
  juntas.input.splice(22, 0, { type: 'function_call', call_id: 'call_extra1', name: 'read', status: 'completed', arguments: '{"path":"etapas/outro.txt"}' });
  juntas.input.splice(24, 0, { type: 'function_call_output', call_id: 'call_extra1', output: 'conteúdo' });
  assert.deepEqual(passosComFronteira(juntas), [1, 2, 3, 4, 5]);
  assert.deepEqual(passosComFronteira({ ...juntas, input: juntas.input.slice(0, 25) }), [1, 2, 3]);
  // Sem os itens de raciocínio, os passos são os mesmos.
  assert.deepEqual(passosComFronteira({ ...e.corpo, input: semReasoning(e.corpo.input) }), [1, 2, 3, 4, 5]);
});

test('noFim: o ciclo do passo que é o último do corpo entra no fim, nas duas APIs, e sem a opção continua sendo erro', (t) => {
  const chat = montarExecucao(pastaDeTeste(t));
  const curtoChat = { ...chat.corpo, messages: chat.corpo.messages.slice(0, 16) };
  assert.throws(() => semear(entradaDe(chat, { corpo: curtoChat, ciclos: [1, 3] })), /o passo 3 é o último do corpo/);
  assert.throws(() => semear(entradaDe(chat, { corpo: curtoChat, ciclos: [3], modo: 'narrado', noFim: true })), /o passo 3 é o último do corpo/);
  assert.throws(() => semear(entradaDe(chat, { corpo: curtoChat, ciclos: [3], noFim: 'sim' })), /noFim como true ou false/);
  const c = semear(entradaDe(chat, { corpo: curtoChat, ciclos: [1, 3], noFim: true }));
  assert.equal(c.corpo.messages.length, 20);
  assert.deepEqual(c.corpo.messages.slice(-2), [{ role: 'assistant', content: anuncioDoPasso(3) }, { role: 'user', content: [{ type: 'text', text: EMPURRAO }] }]);
  assert.deepEqual(c.semeado.plantados.map((p) => p.posicao), [8, 16]);
  assert.equal(c.semeado.ultimaMensagem, 'user');
  // Com a resposta seguinte no corpo, o começo é o mesmo, e a opção não muda nada.
  const longoChat = semear(entradaDe(chat, { ciclos: [1, 3] }));
  assert.deepEqual(longoChat.corpo.messages.slice(0, 20), c.corpo.messages);
  assert.deepEqual(semear(entradaDe(chat, { ciclos: [1, 3], noFim: true })), longoChat);
  const soContinuar = semear(entradaDe(chat, { corpo: curtoChat, ciclos: [3], modo: 'continuar', noFim: true }));
  assert.deepEqual(soContinuar.corpo.messages.at(-1), { role: 'user', content: [{ type: 'text', text: EMPURRAO }] });

  const resp = executarNaResponses(t);
  const curtoResp = { ...resp.corpo, input: resp.corpo.input.slice(0, 23) };
  assert.throws(() => semear(entradaDe(resp, { corpo: curtoResp, ciclos: [1, 3] })), /o passo 3 é o último do corpo/);
  const r = semear(entradaDe(resp, { corpo: curtoResp, ciclos: [1, 3], noFim: true }));
  assert.equal(r.corpo.input.length, 27);
  const longoResp = semear(entradaDe(resp, { ciclos: [1, 3] }));
  // O id da mensagem plantada no fim é o mesmo que ela recebe quando a conversa continua.
  assert.deepEqual(r.corpo.input, longoResp.corpo.input.slice(0, 27));
  assert.deepEqual(r.corpo.input.at(-1), CONTINUAR_R);
  assert.deepEqual(r.corpo.input.at(-2), anuncioR(anuncioDoPasso(3), r.semeado.plantados[1].id));
  assert.match(r.semeado.plantados[1].id, /^msg_pi_\d+$/);
  assert.deepEqual(semear(entradaDe(resp, { ciclos: [1, 3], noFim: true })), longoResp);
});
