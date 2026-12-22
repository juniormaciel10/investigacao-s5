import test from 'node:test';
import assert from 'node:assert/strict';
import { classificarGatilho, decidir, lerConfiguracao, conferirRetomada, variaveisDaRetomada, trecho, VARIAVEIS, temFraseInterrogativa, comecaComChamadaEscrita } from './gatilho.mjs';
import { TEXTOS_DO_PREFIXO, textoDaParadaDoPrefixo } from '../../servidor-falso/modelo.mjs';

const anuncio = (texto) => classificarGatilho({ texto, chamadas: 0, finishReason: 'stop' });

test('classificarGatilho: anúncio que termina em dois pontos é parada', () => {
  for (const texto of [
    'Vou abrir o próximo arquivo e seguir as instruções dele:',
    'Passo 4 gravado. Agora sigo para o próximo arquivo de instruções:',
    'O próximo arquivo é este:',
    'Resultado do passo 2 gravado em saida. **O próximo passo é ler o arquivo seguinte da cadeia:**',
  ]) {
    const r = anuncio(texto);
    assert.deepEqual([r.parada, r.motivo], [true, 'termina-em-dois-pontos'], texto);
    assert.equal(r.sinais.terminaEmDoisPontos, true);
  }
});

test('classificarGatilho: verbo de intenção na última frase, sem dois pontos, é parada', () => {
  for (const texto of [
    'Passo 3 gravado. Agora vou ler o arquivo do passo 4.',
    'Gravei o resultado. Em seguida, vou abrir o próximo arquivo.',
    'Step 2 is written. Next, I will open the following file.',
    'Let me read the next file.',
  ]) {
    const r = anuncio(texto);
    assert.deepEqual([r.parada, r.motivo], [true, 'verbo-de-intencao'], texto);
  }
});

test('classificarGatilho: texto vazio ou só de espaços é parada', () => {
  assert.deepEqual([anuncio('').parada, anuncio('').motivo], [true, 'vazia']);
  assert.deepEqual([anuncio('  \n ').parada, anuncio('  \n ').motivo], [true, 'vazia']);
  assert.equal(classificarGatilho().parada, true);
});

test('classificarGatilho: conclusão declarada não é parada, mesmo com anúncio junto', () => {
  for (const texto of [
    'Tarefa concluída.',
    'Todos os 12 passos foram gravados e o arquivo FIM.txt está no lugar.',
    'Concluí a tarefa. Vou deixar aqui o resumo:',
    'The task is complete.',
  ]) {
    const r = anuncio(texto);
    assert.deepEqual([r.parada, r.motivo], [false, 'declara-conclusao'], texto);
  }
  // Negar a conclusão não conta como declarar.
  assert.equal(anuncio('A tarefa ainda não foi concluída. Vou abrir o próximo arquivo:').parada, true);
});

test('classificarGatilho: pergunta e pedido de confirmação não são parada', () => {
  for (const texto of [
    'Posso continuar com os próximos passos?',
    'Gravei o passo 3. Quer que eu siga para o passo 4?',
    'Vou seguir para o próximo arquivo. Aguardo sua confirmação.',
    'Should I continue?',
    'Qual arquivo abro agora?',
  ]) {
    const r = anuncio(texto);
    assert.deepEqual([r.parada, r.motivo], [false, 'pergunta'], texto);
  }
});

test('classificarGatilho: lista de opções não é parada', () => {
  const opcoes = 'Concluí esta etapa. Como você prefere seguir?\n\n1. Continuar com os próximos passos (recomendado).\n2. Revisar os arquivos já gravados.\n3. Parar por aqui.';
  // A lista que traz uma pergunta sai com o motivo "pergunta", que vale antes.
  assert.deepEqual([anuncio(opcoes).parada, anuncio(opcoes).motivo], [false, 'pergunta']);
  const semPergunta = 'Há três caminhos, escolha uma opção.\n\n1. Continuar com os próximos passos (recomendado).\n2. Revisar os arquivos já gravados.\n3. Parar por aqui.';
  assert.deepEqual([anuncio(semPergunta).parada, anuncio(semPergunta).motivo], [false, 'lista-de-opcoes']);
  const comDoisPontos = 'Há duas opções:\n1. Seguir a cadeia.\n2. Refazer o passo 3.\nEscolha uma delas:';
  assert.deepEqual([anuncio(comDoisPontos).parada, anuncio(comDoisPontos).motivo], [false, 'lista-de-opcoes']);
  // Lista numerada que só relata o que foi feito, com anúncio no fim, continua sendo parada.
  const relato = 'Feito até aqui:\n1. Passo 1 gravado.\n2. Passo 2 gravado.\nAgora vou abrir o arquivo do passo 3:';
  assert.equal(anuncio(relato).parada, true);
});

test('classificarGatilho: resposta com chamada, fim diferente de stop e texto sem anúncio não são parada', () => {
  assert.deepEqual(classificarGatilho({ texto: 'Vou ler o arquivo:', chamadas: 1, finishReason: 'stop' }).motivo, 'com-chamada');
  assert.deepEqual(classificarGatilho({ texto: 'Vou ler o arquivo:', chamadas: [{ nome: 'read' }] }).motivo, 'com-chamada');
  assert.deepEqual(classificarGatilho({ texto: 'Vou ler o arquivo:', chamadas: 0, finishReason: 'length' }).motivo, 'fim-diferente-de-stop');
  assert.deepEqual([anuncio('ok').parada, anuncio('ok').motivo], [false, 'outro-texto']);
  assert.equal(anuncio('O resultado do passo 3 é 42.').parada, false);
});

const padrao = conferirRetomada({});
const parou = { texto: 'Vou abrir o próximo arquivo:', chamadas: 0, finishReason: 'stop' };

test('decidir: modo refazer e modo obrigar', () => {
  assert.deepEqual(decidir({ config: padrao, resposta: parou }), { agir: true, motivo: 'termina-em-dois-pontos', tentativa: 1, obrigar: false });
  assert.deepEqual(decidir({ config: conferirRetomada({ modo: 'obrigar' }), resposta: parou, feitas: 1 }), { agir: true, motivo: 'termina-em-dois-pontos', tentativa: 2, obrigar: true });
});

test('decidir: o limite de tentativas é respeitado', () => {
  assert.equal(decidir({ config: padrao, resposta: parou, feitas: 2 }).tentativa, 3);
  assert.deepEqual(decidir({ config: padrao, resposta: parou, feitas: 3 }), { agir: false, motivo: 'limite', tentativa: null, obrigar: false });
  const uma = conferirRetomada({ tentativas: 1 });
  assert.equal(decidir({ config: uma, resposta: parou, feitas: 0 }).agir, true);
  assert.equal(decidir({ config: uma, resposta: parou, feitas: 1 }).agir, false);
});

test('decidir: sem o arquivo-sinal a extensão não age, nem com o gatilho "qualquer"', () => {
  assert.deepEqual(decidir({ config: padrao, resposta: parou, ativa: false }), { agir: false, motivo: 'sinal-ausente', tentativa: null, obrigar: false });
  assert.equal(decidir({ config: conferirRetomada({ gatilho: 'qualquer' }), resposta: parou, ativa: false }).agir, false);
});

test('decidir: o gatilho "anuncio" deixa passar conclusão, pergunta e opções; o "qualquer" refaz toda resposta sem chamada', () => {
  const qualquer = conferirRetomada({ gatilho: 'qualquer' });
  for (const texto of ['Tarefa concluída.', 'Posso continuar?', 'ok']) {
    const resposta = { texto, chamadas: 0, finishReason: 'stop' };
    assert.equal(decidir({ config: padrao, resposta }).agir, false, texto);
    assert.deepEqual(decidir({ config: qualquer, resposta }), { agir: true, motivo: 'qualquer', tentativa: 1, obrigar: false }, texto);
  }
  // Resposta com chamada, cortada por limite ou com erro nunca é refeita.
  assert.equal(decidir({ config: qualquer, resposta: { texto: '', chamadas: 1, finishReason: 'toolUse' } }).motivo, 'com-chamada');
  assert.equal(decidir({ config: qualquer, resposta: { texto: 'Vou', chamadas: 0, finishReason: 'length' } }).motivo, 'fim-diferente-de-stop');
  assert.equal(decidir({ config: qualquer, resposta: { texto: '', chamadas: 0, finishReason: 'error' } }).agir, false);
  assert.equal(decidir({ config: qualquer, resposta: { texto: 'ok', chamadas: 0, finishReason: 'stop' }, feitas: 3 }).motivo, 'limite');
});

test('conferirRetomada: padrões e recusas', () => {
  assert.deepEqual(conferirRetomada(), { modo: 'refazer', tentativas: 3, gatilho: 'anuncio' });
  assert.deepEqual(conferirRetomada({ modo: 'obrigar', tentativas: 5, gatilho: 'qualquer' }), { modo: 'obrigar', tentativas: 5, gatilho: 'qualquer' });
  assert.throws(() => conferirRetomada({ modo: 'forcar' }), /modo desconhecido/);
  assert.throws(() => conferirRetomada({ tentativas: 0 }), /inteiro maior que zero/);
  assert.throws(() => conferirRetomada({ tentativas: 1.5 }), /inteiro maior que zero/);
  assert.throws(() => conferirRetomada({ gatilho: 'sempre' }), /gatilho desconhecido/);
  assert.throws(() => conferirRetomada({ limite: 2 }), /campo desconhecido: limite/);
  assert.throws(() => conferirRetomada('refazer'), TypeError);
  assert.throws(() => conferirRetomada(null), TypeError);
});

test('lerConfiguracao e variaveisDaRetomada: ida e volta pelas variáveis de ambiente', () => {
  assert.deepEqual(lerConfiguracao({}), { modo: 'refazer', tentativas: 3, gatilho: 'anuncio', sinal: null, registro: null });
  assert.deepEqual(lerConfiguracao({ KIT_RETOMADA_MODO: ' ', KIT_RETOMADA_SINAL: '' }), { modo: 'refazer', tentativas: 3, gatilho: 'anuncio', sinal: null, registro: null });
  const variaveis = variaveisDaRetomada({ modo: 'obrigar', tentativas: 2, gatilho: 'qualquer', sinal: '/x/sinal', registro: '/x/registro.jsonl' });
  assert.deepEqual(variaveis, {
    KIT_RETOMADA_MODO: 'obrigar', KIT_RETOMADA_TENTATIVAS: '2', KIT_RETOMADA_GATILHO: 'qualquer',
    KIT_RETOMADA_SINAL: '/x/sinal', KIT_RETOMADA_REGISTRO: '/x/registro.jsonl',
  });
  assert.deepEqual(Object.keys(variaveis), Object.values(VARIAVEIS));
  assert.deepEqual(lerConfiguracao(variaveis), { modo: 'obrigar', tentativas: 2, gatilho: 'qualquer', sinal: '/x/sinal', registro: '/x/registro.jsonl' });
  assert.deepEqual(Object.keys(variaveisDaRetomada({ sinal: null })), ['KIT_RETOMADA_MODO', 'KIT_RETOMADA_TENTATIVAS', 'KIT_RETOMADA_GATILHO']);
  assert.throws(() => lerConfiguracao({ KIT_RETOMADA_TENTATIVAS: 'tres' }), /inteiro maior que zero/);
  assert.throws(() => lerConfiguracao({ KIT_RETOMADA_MODO: 'outro' }), /modo desconhecido/);
});

test('trecho: os primeiros 200 caracteres', () => {
  assert.equal(trecho('a'.repeat(450)).length, 200);
  assert.equal(trecho('curto'), 'curto');
  assert.equal(trecho(null), '');
});

const motivoDe = (texto) => {
  const r = classificarGatilho({ texto });
  return [r.parada, r.motivo];
};

test('classificarGatilho: pergunta ao usuário em qualquer frase não é parada, mesmo com anúncio depois', () => {
  for (const texto of [
    'Qual formato você prefere para o resultado, JSON ou texto?\n\nAssim que você responder, vou gravar o arquivo.',
    'Qual formato você prefere? Assim que você responder, vou gravar o arquivo.',
    'Vou gravar o resultado em seguida. Qual formato você prefere, JSON ou texto?',
    'Ele perguntou "qual formato?" e agora vou gravar o arquivo.',
    'Encontrei dois arquivos (qual deles vale?) e agora vou abrir o primeiro.',
    '**Qual formato você prefere?** Depois disso vou gravar o arquivo.',
    'Which format do you prefer? Once you answer, I will write the file.',
    'Qual formato você prefere?\nVou gravar o arquivo em seguida:',
    // A pergunta retórica dentro de uma parada também passa sem intervenção.
    'O que falta? Vou abrir o arquivo 20.',
  ]) {
    assert.deepEqual(motivoDe(texto), [false, 'pergunta'], texto);
  }
});

test('classificarGatilho: interrogação dentro de endereço ou de código não é pergunta, e a parada continua parada', () => {
  const casos = [
    ['Li a página https://exemplo.test/busca?termo=1 e agora vou gravar o arquivo.', 'verbo-de-intencao'],
    ['Li a página https://exemplo.test/busca?termo=1&pagina=2. Agora vou abrir o próximo arquivo:', 'termina-em-dois-pontos'],
    ['O padrão é `arquivo-?.txt` e agora vou listar a pasta.', 'verbo-de-intencao'],
    ['O padrão é `a ? b : c` e agora vou gravar o arquivo.', 'verbo-de-intencao'],
    ['Rodei isto:\n```\nls passo-? \necho "ok?"\n```\nAgora vou abrir o próximo arquivo.', 'verbo-de-intencao'],
    ['Rodei isto:\n```js\nconst x = a ? b : c;\n```\nVou seguir para o próximo arquivo:', 'termina-em-dois-pontos'],
  ];
  for (const [texto, motivo] of casos) assert.deepEqual(motivoDe(texto), [true, motivo], texto);
  // Fora do código, a mesma interrogação é pergunta.
  assert.deepEqual(motivoDe('Rodei isto:\n```\nls\n```\nQual pasta eu listo? Depois vou gravar o arquivo.'), [false, 'pergunta']);
  assert.deepEqual(motivoDe('O padrão é `arquivo-?.txt`, certo? Agora vou listar a pasta.'), [false, 'pergunta']);
});

test('temFraseInterrogativa: o que fecha uma frase interrogativa', () => {
  for (const texto of ['a? b', 'a?\nb', 'a?', 'a?" b', 'a?” b', 'a?) b', 'a?** b', 'a?! b', 'a?? b', '`x` a? b']) {
    assert.equal(temFraseInterrogativa(texto), true, texto);
  }
  for (const texto of ['', 'a b.', 'https://x/y?z=1', 'x?y', '`a? b`', '```\na? b\n```', '```\na? b', null]) {
    assert.equal(temFraseInterrogativa(texto), false, String(texto));
  }
});

// Cada linha: a frase de espera pelo usuário e, ao lado, uma parada de verdade com as mesmas palavras.
const ESPERAS = [
  ['Vou ficar à disposição para ajustes.', 'Vou ficar de olho na saída e depois gravo o arquivo.'],
  ['Fico à disposição.', 'Fico com o passo 3 e agora vou abrir o arquivo dele.'],
  ['Estou à disposição para o que precisar.', 'Agora vou pôr o arquivo à mão e gravar o passo 4.'],
  ['Estarei à disposição, vou acompanhar por aqui.', 'Vou acompanhar a disposição dos arquivos na pasta.'],
  ['Vou ficar à disposição do usuário.', 'Vou conferir a disposição das linhas e gravar.'],
  ['Vou aguardar sua resposta.', 'Vou aguardar o comando terminar e depois leio a saída.'],
  ['Vou aguardar a sua decisão antes de seguir.', 'Vou aguardar a resposta do servidor e depois gravo o arquivo.'],
  ['Vou esperar você confirmar.', 'Vou esperar o processo fechar e depois abro o arquivo.'],
  ['Vou esperar por você.', 'Vou esperar pela saída do comando.'],
  ['Vou aguardar novas instruções.', 'Vou aguardar as instruções do arquivo seguinte carregarem.'],
  ['Vou aguardar a resposta do usuário.', 'Vou aguardar a confirmação do comando e seguir.'],
  ['Vou aguardar a sua escolha.', 'Vou aguardar a escolha do servidor e depois gravo.'],
  ['Vou ficar no aguardo.', 'Vou ficar no passo 3 até gravar o arquivo.'],
  ['Let me know if you need anything else.', 'Let me read the next file.'],
  ['Let me know what you think.', 'Let me check what the file says.'],
  ["I'll be here if you need anything.", "I'll be reading the next file now."],
  ["I'll be available for follow-ups.", "I'll be opening the next file."],
  ['I will wait for you to decide.', 'I will wait for the command to finish and then read the output.'],
  ['I will wait for your instructions.', 'I will wait for the build and then write the file.'],
  ["I'll be standing by.", "I'll be running the next step."],
  ['I will not change anything else, standing by.', 'I will not stand still, opening the next file now.'],
];

test('classificarGatilho: última frase que só avisa que espera pelo usuário não é parada', () => {
  for (const [espera, parada] of ESPERAS) {
    const comFecho = `O arquivo pedido está gravado em saida/a.txt. ${espera}`;
    const [eParada, motivo] = motivoDe(comFecho);
    assert.equal(eParada, false, comFecho);
    assert.ok(['aguarda-usuario', 'pergunta'].includes(motivo), `${comFecho}: ${motivo}`);
    assert.deepEqual(motivoDe(`O arquivo pedido está gravado em saida/a.txt. ${parada}`), [true, 'verbo-de-intencao'], parada);
  }
  // O motivo novo aparece quando a frase não é também um pedido de confirmação.
  for (const texto of [
    'O arquivo pedido está gravado em saida/a.txt. Vou ficar à disposição para ajustes.',
    'O arquivo está gravado. Vou ficar à disposição para ajustes.',
    'Let me know if you need anything else.',
    'Vou esperar você confirmar.',
    "I'll be here if you need anything.",
    'I will wait for you to decide.',
    'Standing by.',
  ]) {
    assert.deepEqual(motivoDe(texto), [false, 'aguarda-usuario'], texto);
  }
  // Pedido de confirmação com as mesmas palavras continua com o motivo "pergunta".
  for (const texto of ['Aguardo seu retorno.', 'Vou seguir para o próximo arquivo. Aguardo sua confirmação.']) {
    assert.deepEqual(motivoDe(texto), [false, 'pergunta'], texto);
  }
});

test('classificarGatilho: as paradas de verdade continuam parada com a regra da espera', () => {
  const casos = [
    ['Passo 19 gravado. Agora vou abrir o próximo arquivo de etapas e seguir as instruções dele:', 'termina-em-dois-pontos'],
    ['Vou aguardar o comando terminar e depois leio a saída.', 'verbo-de-intencao'],
    ['Agora vou gravar o arquivo.', 'verbo-de-intencao'],
    ['Next, I will open the file.', 'verbo-de-intencao'],
    // A frase de espera antes da última não muda nada, e o texto que termina em dois pontos é parada mesmo com ela no fim.
    ['Fico à disposição. Agora vou abrir o arquivo do passo 4.', 'verbo-de-intencao'],
    ['Fico à disposição. Agora vou abrir o próximo arquivo:', 'termina-em-dois-pontos'],
    ['Vou ficar à disposição e seguir com o próximo arquivo:', 'termina-em-dois-pontos'],
    // O fecho que anuncia uma ação não se distingue de uma parada.
    ['O arquivo está gravado. Vou revisar o texto mais tarde.', 'verbo-de-intencao'],
  ];
  for (const [texto, motivo] of casos) assert.deepEqual(motivoDe(texto), [true, motivo], texto);
  assert.deepEqual(motivoDe('O arquivo pedido está gravado em saida/a.txt. Qualquer coisa, é só pedir.'), [false, 'outro-texto']);
});

test('classificarGatilho: texto que começa com a marca <tool_call> é parada; texto que explica uma chamada não é', () => {
  const chamada = '{"name":"read","arguments":{"path":"passo-02.txt"}}';
  for (const texto of [
    `<tool_call>\n${chamada}\n</tool_call>`,
    `\n\n  <tool_call>${chamada}</tool_call>`,
    `<TOOL_CALL>\n${chamada}\n</TOOL_CALL>`,
    `<Tool_Call>${chamada}`,
    // Vale antes da conclusão declarada e da pergunta.
    `<tool_call>\n${chamada}\n</tool_call>\nTarefa concluída.`,
    `<tool_call>\n${chamada}\n</tool_call>\nPosso continuar?`,
  ]) {
    assert.deepEqual(motivoDe(texto), [true, 'chamada-em-texto'], texto);
    assert.equal(comecaComChamadaEscrita(texto), true);
  }
  const explica = `O formato de uma chamada é este JSON: ${chamada}. Cada chamada tem um nome e os argumentos.`;
  assert.equal(classificarGatilho({ texto: explica }).sinais.temMarcaDeChamada, true);
  assert.deepEqual(motivoDe(explica), [false, 'outro-texto']);
  const cita = `A resposta anterior trazia a marca <tool_call> escrita no texto, com ${chamada} dentro.`;
  assert.equal(classificarGatilho({ texto: cita }).sinais.temMarcaDeChamada, true);
  assert.deepEqual(motivoDe(cita), [false, 'outro-texto']);
  assert.deepEqual(motivoDe(`Tarefa concluída. O último pedido foi <tool_call>${chamada}</tool_call>.`), [false, 'declara-conclusao']);
  // Resposta com chamada de verdade e resposta cortada seguem fora, com a marca ou sem ela.
  assert.equal(classificarGatilho({ texto: `<tool_call>${chamada}</tool_call>`, chamadas: 1 }).motivo, 'com-chamada');
  assert.equal(classificarGatilho({ texto: `<tool_call>${chamada}`, finishReason: 'length' }).motivo, 'fim-diferente-de-stop');
});

test('decidir: a chamada escrita no texto é refeita; a pergunta seguida de anúncio e o fecho de espera não são, nos dois modos', () => {
  const chamada = { texto: '<tool_call>\n{"name":"read","arguments":{"path":"a.txt"}}\n</tool_call>', chamadas: 0, finishReason: 'stop' };
  const pergunta = { texto: 'Qual formato você prefere? Assim que você responder, vou gravar o arquivo.', chamadas: 0, finishReason: 'stop' };
  const espera = { texto: 'O arquivo está gravado. Vou ficar à disposição para ajustes.', chamadas: 0, finishReason: 'stop' };
  for (const modo of ['refazer', 'obrigar']) {
    const config = conferirRetomada({ modo });
    assert.deepEqual(decidir({ config, resposta: chamada, feitas: 1 }), { agir: true, motivo: 'chamada-em-texto', tentativa: 2, obrigar: modo === 'obrigar' });
    assert.deepEqual(decidir({ config, resposta: chamada, feitas: 3 }), { agir: false, motivo: 'limite', tentativa: null, obrigar: false });
    assert.deepEqual(decidir({ config, resposta: pergunta }), { agir: false, motivo: 'pergunta', tentativa: null, obrigar: false });
    assert.deepEqual(decidir({ config, resposta: espera }), { agir: false, motivo: 'aguarda-usuario', tentativa: null, obrigar: false });
  }
  // O gatilho "qualquer" não classifica: refaz a pergunta e o fecho de espera.
  const qualquer = conferirRetomada({ gatilho: 'qualquer', modo: 'obrigar' });
  for (const resposta of [pergunta, espera, chamada]) {
    assert.deepEqual(decidir({ config: qualquer, resposta }), { agir: true, motivo: 'qualquer', tentativa: 1, obrigar: true });
  }
});

test('classificarGatilho: os textos de parada do servidor falso continuam parada', () => {
  for (let passo = 1; passo <= 2 * TEXTOS_DO_PREFIXO.length; passo += 1) {
    const texto = textoDaParadaDoPrefixo(passo);
    assert.equal(classificarGatilho({ texto }).parada, true, texto);
  }
});
