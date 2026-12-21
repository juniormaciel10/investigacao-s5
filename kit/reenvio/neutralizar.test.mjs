import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { neutralizar, acharCaminhosDeMaquina, executarLinhaDeComando, ErroDeSobra, NEUTRO } from './neutralizar.mjs';
import { semear } from './semear.mjs';
import { reenviar } from './reenviar.mjs';
import { montarMensagens, montarExecucao } from './execucao-de-teste.mjs';
import { iniciarServidorFalso } from '../servidor-falso/servidor.mjs';

// Caminhos inventados com cara de caminho de máquina, montados aos pedaços.
const CASA = ['C:', 'Users', 'fulana'].join('/');
const PASTA = `${CASA}/projetos/exec-01/tarefa`;
const PACOTE = `${CASA}/${['App', 'Data'].join('')}/Roaming/npm/node_modules/agente`;
const invertidas = (caminho) => caminho.replace(/\//g, '\\');
const dobradas = (caminho) => caminho.replace(/\//g, '\\\\');

function pastaDeTeste(t) {
  const raiz = fs.mkdtempSync(path.join(os.tmpdir(), 'kit-neutralizar-'));
  t.after(() => fs.rmSync(raiz, { recursive: true, force: true }));
  return raiz;
}

function fluxoDeTexto() {
  const partes = [];
  return { write: (texto) => partes.push(String(texto)), texto: () => partes.join('') };
}

// Corpo pequeno inventado, com a pasta da tarefa em barras normais nas chamadas e nos resultados.
function corpoDeExemplo(pasta = PASTA) {
  const etapas = ['aaa1', 'bbb2', 'ccc3'];
  const arquivos = { 'INICIO.txt': 'Esta tarefa tem 3 passos encadeados. Comece abrindo o arquivo etapas/aaa1.txt.\n' };
  etapas.forEach((nome, i) => { arquivos[`etapas/${nome}.txt`] = `Passo ${i + 1} de 3.\nTarefa: Conte quantas letras tem a palavra "rua". Grave o resultado no arquivo saida/passo-0${i + 1}.txt.\n`; });
  const respostas = { 'saida/passo-01.txt': '3', 'saida/passo-02.txt': '3', 'saida/passo-03.txt': '3' };
  return {
    model: 'S5',
    messages: montarMensagens({ pasta, prompt: 'Abra o arquivo INICIO.txt e siga as instruções.', arquivos, etapas, respostas, lidos: 3 }),
    stream: true,
    tools: [{ type: 'function', function: { name: 'read', description: 'Read file contents', parameters: { type: 'object', properties: { path: { type: 'string' } } } } }],
    reasoning_effort: 'high',
  };
}

// Desfaz a troca: põe a pasta de volta no lugar do caminho neutro, em cada forma de barra.
function desfazer(valor, pasta = PASTA, neutro = NEUTRO) {
  if (typeof valor === 'string') {
    return valor.split(dobradas(neutro)).join(dobradas(pasta)).split(invertidas(neutro)).join(invertidas(pasta)).split(neutro).join(pasta);
  }
  if (Array.isArray(valor)) return valor.map((item) => desfazer(item, pasta, neutro));
  if (valor && typeof valor === 'object') return Object.fromEntries(Object.entries(valor).map(([campo, item]) => [campo, desfazer(item, pasta, neutro)]));
  return valor;
}

test('troca a pasta da tarefa em todas as formas de barra e mantém a forma achada', () => {
  const corpo = corpoDeExemplo();
  // Barras invertidas num texto simples.
  corpo.messages[7].content = `Successfully wrote to ${invertidas(PASTA)}\\saida\\passo-01.txt`;
  // Barras invertidas dobradas: o caminho dentro de um texto JSON que está dentro de outro texto.
  corpo.messages[6].tool_calls[0].function.arguments = JSON.stringify({ path: `${invertidas(PASTA)}\\saida\\passo-01.txt`, content: '3' });
  // Barras dobradas mais uma vez: um JSON dentro do conteúdo gravado.
  corpo.messages[10].tool_calls[0].function.arguments = JSON.stringify({ path: `${PASTA}/saida/passo-02.txt`, content: JSON.stringify({ pasta: invertidas(PASTA) }) });
  // Barras misturadas.
  corpo.messages[11].content = `Successfully wrote to ${invertidas(PASTA)}/saida/passo-02.txt`;
  assert.ok(corpo.messages[6].tool_calls[0].function.arguments.includes(dobradas(PASTA)));
  assert.ok(corpo.messages[10].tool_calls[0].function.arguments.includes(PASTA.replace(/\//g, '\\\\\\\\')));
  const original = structuredClone(corpo);

  const r = neutralizar({ corpo, pastaTarefa: PASTA });
  assert.deepEqual(corpo, original);
  const m = r.corpo.messages;
  assert.equal(m[0].content, 'Você é um agente de código. Pasta de trabalho: C:/trabalho/tarefa');
  assert.deepEqual(JSON.parse(m[2].tool_calls[0].function.arguments), { path: 'C:/trabalho/tarefa/INICIO.txt' });
  assert.equal(m[7].content, 'Successfully wrote to C:\\trabalho\\tarefa\\saida\\passo-01.txt');
  assert.equal(m[6].tool_calls[0].function.arguments, '{"path":"C:\\\\trabalho\\\\tarefa\\\\saida\\\\passo-01.txt","content":"3"}');
  assert.deepEqual(JSON.parse(m[6].tool_calls[0].function.arguments), { path: 'C:\\trabalho\\tarefa\\saida\\passo-01.txt', content: '3' });
  const gravacao = JSON.parse(m[10].tool_calls[0].function.arguments);
  assert.equal(gravacao.path, 'C:/trabalho/tarefa/saida/passo-02.txt');
  assert.deepEqual(JSON.parse(gravacao.content), { pasta: 'C:\\trabalho\\tarefa' });
  // Na forma misturada o caminho novo sai com a primeira barra achada; o resto do texto fica como estava.
  assert.equal(m[11].content, 'Successfully wrote to C:\\trabalho\\tarefa/saida/passo-02.txt');
  assert.equal(JSON.stringify(r.corpo).includes('fulana'), false);
  assert.deepEqual(acharCaminhosDeMaquina(r.corpo), []);

  // O mesmo valor de pastaTarefa escrito com barras invertidas dá o mesmo resultado.
  assert.deepEqual(neutralizar({ corpo, pastaTarefa: invertidas(PASTA) }).corpo, r.corpo);
  assert.deepEqual(neutralizar({ corpo, pastaTarefa: `${PASTA}/` }).corpo, r.corpo);

  assert.equal(r.neutralizado.trocas.length, 1);
  assert.equal(r.neutralizado.trocas[0].para, NEUTRO);
  assert.equal(r.neutralizado.trocas[0].vezes, JSON.stringify(original).split('fulana').length - 1);
  assert.equal(r.neutralizado.bytesAntes, Buffer.byteLength(JSON.stringify(original)));
  assert.equal(r.neutralizado.bytesDepois, Buffer.byteLength(JSON.stringify(r.corpo)));
  assert.ok(r.neutralizado.bytesDepois < r.neutralizado.bytesAntes);
});

test('nada além dos caminhos muda: desfazendo a troca volta a entrada', () => {
  const corpo = corpoDeExemplo();
  corpo.messages[7].content = `Successfully wrote to ${invertidas(PASTA)}\\saida\\passo-01.txt`;
  corpo.messages[6].tool_calls[0].function.arguments = JSON.stringify({ path: `${invertidas(PASTA)}\\saida\\passo-01.txt`, content: '3' });
  const r = neutralizar({ corpo, pastaTarefa: PASTA });
  assert.notDeepEqual(r.corpo, corpo);
  assert.deepEqual(desfazer(r.corpo), corpo);
  // Mesma ordem de campos, mesmas mensagens, mesmos identificadores de chamada.
  assert.equal(JSON.stringify(desfazer(r.corpo)), JSON.stringify(corpo));
  assert.deepEqual(Object.keys(r.corpo), Object.keys(corpo));
  assert.equal(r.corpo.messages.length, corpo.messages.length);
  r.corpo.messages.forEach((mensagem, i) => {
    assert.deepEqual(Object.keys(mensagem), Object.keys(corpo.messages[i]));
    assert.equal(mensagem.role, corpo.messages[i].role);
    assert.equal(mensagem.tool_call_id, corpo.messages[i].tool_call_id);
    assert.deepEqual(mensagem.tool_calls?.map((c) => c.id), corpo.messages[i].tool_calls?.map((c) => c.id));
  });
  assert.deepEqual(r.corpo.tools, corpo.tools);
  assert.equal(r.corpo.stream, true);
});

test('a letra da unidade em outra caixa também é trocada, e o resto do caminho não', () => {
  const corpo = corpoDeExemplo();
  const minuscula = `c${PASTA.slice(1)}`;
  corpo.messages[3].content = `Arquivo lido de ${minuscula}/INICIO.txt`;
  corpo.messages[5].content = `Arquivo lido de ${invertidas(minuscula)}\\etapas\\aaa1.txt`;
  const r = neutralizar({ corpo, pastaTarefa: PASTA });
  assert.equal(r.corpo.messages[3].content, 'Arquivo lido de C:/trabalho/tarefa/INICIO.txt');
  assert.equal(r.corpo.messages[5].content, 'Arquivo lido de C:\\trabalho\\tarefa\\etapas\\aaa1.txt');
  // A pasta dada com a letra minúscula acha a maiúscula.
  assert.deepEqual(neutralizar({ corpo, pastaTarefa: minuscula }).corpo, r.corpo);
  // Outra caixa no meio do caminho é outro caminho: sobra, e o erro mostra onde.
  corpo.messages[3].content = `Arquivo lido de ${PASTA.replace('projetos', 'Projetos')}/INICIO.txt`;
  assert.throws(() => neutralizar({ corpo, pastaTarefa: PASTA }), (erro) => erro instanceof ErroDeSobra && erro.sobras[0].mensagem === 3);
});

test('um caminho que só começa igual não é trocado', () => {
  const corpo = { model: 'S5', messages: [{ role: 'user', content: 'D:/dados/tarefa/a.txt, D:/dados/tarefa2/b.txt, D:/dados/tarefa-velha/c.txt, D:/dados/tarefa.' }] };
  const r = neutralizar({ corpo, pastaTarefa: 'D:/dados/tarefa' });
  assert.equal(r.corpo.messages[0].content, 'C:/trabalho/tarefa/a.txt, D:/dados/tarefa2/b.txt, D:/dados/tarefa-velha/c.txt, C:/trabalho/tarefa.');
  assert.equal(r.neutralizado.trocas[0].vezes, 2);
});

test('outras: troca outros caminhos pelo texto dado, com a conta de cada um', () => {
  const corpo = corpoDeExemplo();
  corpo.messages[0].content += `\nDocumentação: ${invertidas(PACOTE)}\\docs\\README.md e ${PACOTE}/exemplos`;
  corpo.tools[0].function.description = `Lê um arquivo. Veja ${PACOTE}/docs/ferramentas.md`;
  const r = neutralizar({ corpo, pastaTarefa: PASTA, outras: [{ de: PACOTE, para: '<pacote-do-agente>' }, { de: 'D:/nunca/aparece', para: 'D:/outro' }] });
  assert.equal(r.corpo.messages[0].content, 'Você é um agente de código. Pasta de trabalho: C:/trabalho/tarefa\nDocumentação: <pacote-do-agente>\\docs\\README.md e <pacote-do-agente>/exemplos');
  assert.equal(r.corpo.tools[0].function.description, 'Lê um arquivo. Veja <pacote-do-agente>/docs/ferramentas.md');
  assert.deepEqual(r.neutralizado.trocas.slice(1), [{ para: '<pacote-do-agente>', vezes: 3 }, { para: 'D:/outro', vezes: 0 }]);
  // O registro das trocas não guarda o caminho de origem.
  assert.equal(JSON.stringify(r.neutralizado).includes('fulana'), false);

  // Texto novo com barras sai na forma achada, e a pasta de dentro ganha da pasta que a contém.
  const aninhado = neutralizar({ corpo, pastaTarefa: PASTA, outras: [{ de: PACOTE, para: 'C:/pacotes/agente' }, { de: CASA, para: 'C:/casa' }], neutro: 'D:/t' });
  assert.equal(aninhado.corpo.messages[0].content, 'Você é um agente de código. Pasta de trabalho: D:/t\nDocumentação: C:\\pacotes\\agente\\docs\\README.md e C:/pacotes/agente/exemplos');
  assert.deepEqual(aninhado.neutralizado.trocas.map((t) => t.para), ['D:/t', 'C:/pacotes/agente', 'C:/casa']);
  assert.equal(aninhado.neutralizado.trocas[2].vezes, 0);
});

test('erro quando sobra caminho de máquina, dizendo a mensagem e o trecho', () => {
  const corpo = corpoDeExemplo();
  const antes = 'x'.repeat(60);
  corpo.messages[0].content += `\n${antes} ${invertidas(PACOTE)}\\docs\\README.md ${antes}`;
  let erro;
  try {
    neutralizar({ corpo, pastaTarefa: PASTA });
  } catch (e) {
    erro = e;
  }
  assert.ok(erro instanceof ErroDeSobra);
  assert.match(erro.message, /sobrou caminho de máquina em \d+ lugares/);
  assert.match(erro.message, /mensagem 0, corpo\.messages\[0\]\.content/);
  assert.match(erro.message, /--outra <de>=<para>/);
  assert.ok(erro.sobras.every((s) => s.mensagem === 0 && s.onde === 'corpo.messages[0].content'));
  const primeira = erro.sobras[0];
  // O trecho traz 40 caracteres de cada lado do que foi achado.
  assert.ok(primeira.trecho.startsWith(`${'x'.repeat(39)} `));
  assert.ok(primeira.trecho.length <= 40 + 40 + CASA.length + 1);
  assert.ok(primeira.trecho.includes(invertidas(CASA)));

  // Cada regra, uma por vez, num corpo sem mais nada.
  const sobra = (texto) => {
    try {
      neutralizar({ corpo: { messages: [{ role: 'user', content: 'limpo' }, { role: 'user', content: texto }] }, pastaTarefa: 'D:/dados/tarefa' });
      return null;
    } catch (e) {
      assert.ok(e instanceof ErroDeSobra, e.message);
      return e.sobras;
    }
  };
  const nome = 'fulana';
  assert.equal(sobra(`veja ${['D:', 'Users', nome, 'x'].join('\\')}`)[0].mensagem, 1);
  assert.ok(sobra(`veja ${['d:', 'users', nome, 'x'].join('/')}`));
  assert.ok(sobra(`veja ${['d:', 'Users', nome, 'x'].join('\\\\')}`));
  assert.ok(sobra(`veja ${['', 'c', 'Users', nome, 'x'].join('/')}`));
  assert.ok(sobra(`veja ${['', 'Users', nome, 'x'].join('/')}`));
  assert.ok(sobra(`veja ${['', 'home', nome, 'x'].join('/')}`));
  assert.ok(sobra(`veja %${['APP', 'DATA'].join('')}%/npm e ${['App', 'Data'].join('')}`));
  assert.equal(sobra('veja D:/dados/tarefa/x, /home e C:/trabalho/outro'), null);
  assert.equal(sobra('a palavra Users sozinha e a pasta /home/ sem nome'), null);

  // Fora das mensagens o erro traz só o endereço.
  const emFerramenta = corpoDeExemplo();
  emFerramenta.tools[0].function.description = `Veja ${PACOTE}/docs`;
  assert.throws(() => neutralizar({ corpo: emFerramenta, pastaTarefa: PASTA }), (e) => e instanceof ErroDeSobra && e.sobras[0].mensagem === null && e.sobras[0].onde === 'corpo.tools[0].function.description');
  // Na Responses a lista de mensagens é o campo input.
  const responses = { model: 'S5', input: [{ role: 'user', content: [{ type: 'input_text', text: 'limpo' }] }, { type: 'function_call_output', output: `lido de ${CASA}/outro/a.txt` }] };
  assert.throws(() => neutralizar({ corpo: responses, pastaTarefa: PASTA }), (e) => e instanceof ErroDeSobra && e.sobras[0].mensagem === 1 && e.sobras[0].onde === 'corpo.input[1].output');
  // Nome de campo também é conferido.
  assert.throws(() => neutralizar({ corpo: { messages: [], metadata: { [`${CASA}/x/`]: 1 } }, pastaTarefa: PASTA }), ErroDeSobra);
});

test('entradas inválidas', () => {
  const corpo = corpoDeExemplo();
  assert.throws(() => neutralizar({ pastaTarefa: PASTA }), TypeError);
  assert.throws(() => neutralizar({ corpo: [], pastaTarefa: PASTA }), TypeError);
  assert.throws(() => neutralizar({ corpo }), TypeError);
  assert.throws(() => neutralizar({ corpo, pastaTarefa: '  ' }), TypeError);
  assert.throws(() => neutralizar({ corpo, pastaTarefa: '///' }), RangeError);
  assert.throws(() => neutralizar({ corpo, pastaTarefa: PASTA, outras: [{ de: PACOTE }] }), TypeError);
  assert.throws(() => neutralizar({ corpo, pastaTarefa: PASTA, outras: 'a=b' }), TypeError);
  assert.throws(() => neutralizar({ corpo, pastaTarefa: PASTA, neutro: '' }), TypeError);
  // O texto novo não pode ser um caminho de máquina.
  assert.throws(() => neutralizar({ corpo, pastaTarefa: PASTA, neutro: `${CASA}/neutro` }), /é ele mesmo um caminho de máquina/);
  assert.throws(() => neutralizar({ corpo, pastaTarefa: PASTA, outras: [{ de: PACOTE, para: `${CASA}/pacote/` }] }), RangeError);
});

test('linha de comando: grava o caso, com o registro da semeadura junto', (t) => {
  const raiz = pastaDeTeste(t);
  const corpo = corpoDeExemplo();
  corpo.messages[0].content += `\nDocumentação: ${PACOTE}/docs`;
  const semeado = { base: { execucao: 'exec-01', trafego: '0012.json' }, ciclos: [1], modo: 'parada', plantados: [{ passo: 1, posicao: 8, texto: 'Passo 1 gravado:' }] };
  const entrada = path.join(raiz, 'semeado.json');
  fs.writeFileSync(entrada, JSON.stringify({ n: 12, caminho: '/chat/completions', metodo: 'POST', cabecalhosPedido: { host: '127.0.0.1' }, corpoPedido: corpo, semeado, pedacos: [{ tMs: 1, texto: 'data: x' }] }));
  const arquivoSaida = path.join(raiz, 'casos', 'caso.json');
  const saida = fluxoDeTexto();
  const erro = fluxoDeTexto();
  const argumentos = ['--entrada', entrada, '--saida', arquivoSaida, '--pasta-tarefa', invertidas(PASTA), '--outra', `${PACOTE}=<pacote-do-agente>`];
  assert.equal(executarLinhaDeComando(argumentos, { saida, erro }), 0);
  assert.equal(erro.texto(), '');
  const texto = fs.readFileSync(arquivoSaida, 'utf8');
  assert.equal(texto.includes('fulana'), false);
  const caso = JSON.parse(texto);
  assert.deepEqual(Object.keys(caso), ['caminho', 'metodo', 'corpoPedido', 'neutralizado', 'semeado']);
  assert.equal(caso.caminho, '/chat/completions');
  assert.equal(caso.metodo, 'POST');
  assert.deepEqual(caso.semeado, semeado);
  const esperado = neutralizar({ corpo, pastaTarefa: PASTA, outras: [{ de: PACOTE, para: '<pacote-do-agente>' }] });
  assert.deepEqual(caso.corpoPedido, esperado.corpo);
  assert.deepEqual(caso.neutralizado, esperado.neutralizado);
  assert.deepEqual(Object.keys(caso.neutralizado), ['trocas', 'bytesAntes', 'bytesDepois']);
  assert.deepEqual(JSON.parse(saida.texto()), { saida: arquivoSaida, ...esperado.neutralizado });

  // Com --neutro, e sem semeado na entrada.
  fs.writeFileSync(entrada, JSON.stringify({ caminho: '/chat/completions', metodo: 'POST', corpoPedido: corpo }));
  assert.equal(executarLinhaDeComando([...argumentos, '--neutro', 'D:/t'], { saida: fluxoDeTexto(), erro: fluxoDeTexto() }), 0);
  const outro = JSON.parse(fs.readFileSync(arquivoSaida, 'utf8'));
  assert.deepEqual(Object.keys(outro), ['caminho', 'metodo', 'corpoPedido', 'neutralizado']);
  assert.equal(outro.corpoPedido.messages[3].tool_call_id, corpo.messages[3].tool_call_id);
  assert.deepEqual(JSON.parse(outro.corpoPedido.messages[2].tool_calls[0].function.arguments), { path: 'D:/t/INICIO.txt' });
});

test('linha de comando: caminho que sobra, erros de uso e ajuda', (t) => {
  const raiz = pastaDeTeste(t);
  const corpo = corpoDeExemplo();
  corpo.messages[0].content += `\nDocumentação: ${PACOTE}/docs`;
  const entrada = path.join(raiz, 'entrada.json');
  fs.writeFileSync(entrada, JSON.stringify({ caminho: '/chat/completions', metodo: 'POST', corpoPedido: corpo }));
  const arquivoSaida = path.join(raiz, 'caso.json');
  const base = ['--entrada', entrada, '--saida', arquivoSaida, '--pasta-tarefa', PASTA];

  // Falta o caminho do pacote: código 1, o erro diz onde e nada é gravado.
  const erro = fluxoDeTexto();
  assert.equal(executarLinhaDeComando(base, { saida: fluxoDeTexto(), erro }), 1);
  assert.match(erro.texto(), /sobrou caminho de máquina/);
  assert.match(erro.texto(), /mensagem 0/);
  assert.equal(fs.existsSync(arquivoSaida), false);

  // Registro de semeadura com caminho de máquina também barra a gravação.
  fs.writeFileSync(entrada, JSON.stringify({ caminho: '/chat/completions', corpoPedido: corpoDeExemplo(), semeado: { base: `${CASA}/outra/trafego/0001.json` } }));
  assert.equal(executarLinhaDeComando(base, { saida: fluxoDeTexto(), erro: fluxoDeTexto() }), 1);
  assert.equal(fs.existsSync(arquivoSaida), false);

  const ajuda = fluxoDeTexto();
  assert.equal(executarLinhaDeComando(['--ajuda'], { saida: ajuda, erro: fluxoDeTexto() }), 0);
  assert.match(ajuda.texto(), /--pasta-tarefa <pasta>/);
  const semCorpo = path.join(raiz, 'sem-corpo.json');
  fs.writeFileSync(semCorpo, JSON.stringify({ caminho: '/chat/completions' }));
  const deUso = [
    [[], /Faltam opções/],
    [['--entrada', entrada, '--saida', arquivoSaida], /Faltam opções/],
    [[...base, '--outra', 'sem-igual'], /--outra pede <de>=<para>/],
    [[...base, '--outra'], /Opção desconhecida ou sem valor: --outra/],
    [[...base, '--nada', 'x'], /Opção desconhecida ou sem valor: --nada/],
    [['--entrada', semCorpo, '--saida', arquivoSaida, '--pasta-tarefa', PASTA], /a entrada não tem "corpoPedido"/],
  ];
  for (const [argumentos, padrao] of deUso) {
    const erroDoCaso = fluxoDeTexto();
    assert.equal(executarLinhaDeComando(argumentos, { saida: fluxoDeTexto(), erro: erroDoCaso }), 2, argumentos.slice(-2).join(' '));
    assert.match(erroDoCaso.texto(), padrao);
  }
  assert.equal(executarLinhaDeComando(['--entrada', path.join(raiz, 'nao-existe.json'), '--saida', arquivoSaida, '--pasta-tarefa', PASTA], { saida: fluxoDeTexto(), erro: fluxoDeTexto() }), 1);
  assert.equal(fs.existsSync(arquivoSaida), false);

  const programa = fileURLToPath(new URL('./neutralizar.mjs', import.meta.url));
  fs.writeFileSync(entrada, JSON.stringify({ caminho: '/chat/completions', metodo: 'POST', corpoPedido: corpoDeExemplo() }));
  const r = spawnSync(process.execPath, [programa, ...base], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  assert.equal(JSON.parse(r.stdout).trocas[0].para, NEUTRO);
  assert.equal(spawnSync(process.execPath, [programa], { encoding: 'utf8' }).status, 2);
});

test('os três passos juntos: semear, neutralizar e reenviar contra o servidor falso', async (t) => {
  const raiz = pastaDeTeste(t);
  const e = montarExecucao(raiz);
  const semeado = semear({ corpo: e.corpo, tarefa: 't1', semente: e.config.semente, passos: e.config.passos, ciclos: [2, 4] });
  const limpo = neutralizar({ corpo: semeado.corpo, pastaTarefa: e.pastaTarefa });
  // A pasta aparece na mensagem de sistema, em sete leituras e em cinco gravações com o resultado delas.
  assert.equal(limpo.neutralizado.trocas[0].vezes, 18);
  assert.equal(JSON.stringify(limpo.corpo).includes(path.basename(raiz)), false);
  const caso = path.join(raiz, 'caso.json');
  fs.writeFileSync(caso, JSON.stringify({ caminho: '/chat/completions', metodo: 'POST', corpoPedido: limpo.corpo, neutralizado: limpo.neutralizado, semeado: semeado.semeado }));

  // O modelo de cadeia do servidor falso lê o histórico: com o passo 6 lido, a resposta é gravar a saída dele.
  const servidor = await iniciarServidorFalso({ roteiro: { modelo: 'cadeia' } });
  t.after(() => servidor.fechar());
  const r = await reenviar({
    id: 'caso', saida: path.join(raiz, 'rodada'), n: 2, pausaMs: 0, baseUrl: servidor.url, gravar: false,
    pontos: [{ nome: 'semeado', trafego: 'caso.json' }],
  }, { chave: 'chave-de-teste-caso', pastaDaConfig: raiz });
  assert.equal(r.parou, null);
  assert.deepEqual(r.linhas.map((l) => l.forma), ['so-chamada', 'so-chamada']);
  assert.deepEqual(r.linhas[0].chamadas, ['write']);
  assert.deepEqual(JSON.parse(r.linhas[0].argumentos), { path: 'saida/passo-06.txt', content: `${e.gabarito.arquivos['saida/passo-06.txt']}\n` });
  assert.deepEqual(servidor.pedidos[0].corpo, limpo.corpo);
  assert.equal(servidor.pedidos[0].corpo.messages.length, 30);
});
