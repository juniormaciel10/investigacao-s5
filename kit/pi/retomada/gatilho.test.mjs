import test from 'node:test';
import assert from 'node:assert/strict';
import { classificarGatilho, decidir, lerConfiguracao, conferirRetomada, variaveisDaRetomada, trecho, VARIAVEIS } from './gatilho.mjs';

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
  assert.deepEqual([anuncio(opcoes).parada, anuncio(opcoes).motivo], [false, 'lista-de-opcoes']);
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
