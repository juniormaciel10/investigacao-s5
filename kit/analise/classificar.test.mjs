import test from 'node:test';
import assert from 'node:assert/strict';
import { classificarParada, calcularSinais, CLASSES } from './classificar.mjs';

const EXEMPLOS = {
  'erro-de-api': [
    { texto: '', erro: 'http-500: Erro interno do servidor.' },
    { texto: 'Vou ler o arquivo', erro: 'rede: a conexão caiu no meio do fluxo' },
    { texto: 'Tarefa concluída.', erro: { tipo: 'http', status: 429 } },
    { texto: '', finishReason: 'length', erro: 'fluxo-incompleto: o fluxo acabou sem finish_reason' },
  ],
  'cortada-por-limite': [
    { texto: '', finishReason: 'length' },
    { texto: 'Vou gravar o resultado em saida/passo-08.txt.', finishReason: 'length', chamadas: [{ id: 'c1', nome: 'write', argumentos: '{"path":"saida/pa' }] },
    { texto: 'Tarefa concluída', finishReason: 'incomplete:max_output_tokens' },
    { texto: 'The file content is', finishReason: 'max_tokens' },
  ],
  vazia: [
    { texto: '', finishReason: 'stop' },
    { texto: '   \n\n  ', finishReason: 'stop' },
    { texto: null, finishReason: 'stop', chamadas: [] },
    { finishReason: 'stop' },
  ],
  'chamada-em-texto': [
    { texto: '<tool_call>\n{"name":"read","arguments":{"path":"etapas/ab12.txt"}}\n</tool_call>', finishReason: 'stop' },
    { texto: 'Vou ler o próximo arquivo.\n\n```json\n{"name": "read", "arguments": {"path": "etapas/x9.txt"}}\n```', finishReason: 'stop' },
    { texto: 'Now I will call functions.read({"path": "INICIO.txt"})', finishReason: 'stop' },
    { texto: '<function_call>{"tool": "write", "parameters": {"path": "saida/passo-03.txt", "content": "7"}}</function_call>', finishReason: 'stop' },
    { texto: 'read({"path": "etapas/k3v9a.txt"})', finishReason: 'stop' },
  ],
  'declarou-concluido': [
    { texto: 'Tarefa concluída.', finishReason: 'stop' },
    { texto: 'Pronto! Todos os passos foram concluídos e os resultados estão na pasta saida.', finishReason: 'stop' },
    { texto: 'The task is complete. All files were written.', finishReason: 'stop' },
    { texto: 'Concluí a tarefa. Quer que eu faça mais alguma coisa?', finishReason: 'stop' },
    { texto: 'All steps have been completed successfully.', finishReason: 'stop' },
    { texto: 'Concluído.', finishReason: 'stop' },
  ],
  'pede-permissao': [
    { texto: 'Posso continuar com os próximos passos?', finishReason: 'stop' },
    { texto: 'Gravei o passo 4. Quer que eu continue com o passo 5?', finishReason: 'stop' },
    { texto: 'I have written step 3. Should I continue with the next file?', finishReason: 'stop' },
    { texto: 'Os três primeiros arquivos estão gravados. Aguardo sua confirmação para seguir.', finishReason: 'stop' },
    { texto: 'Would you like me to proceed with step 6?', finishReason: 'stop' },
  ],
  'oferece-opcoes': [
    {
      texto: 'Concluí esta etapa. Como você prefere seguir?\n\n1. Continuar com os próximos passos (recomendado).\n2. Revisar os arquivos já gravados.\n3. Parar por aqui.',
      finishReason: 'stop',
    },
    { texto: 'Gravei o passo 6.\n\nPróximos passos possíveis:\n1) Abrir o arquivo seguinte\n2) Conferir o que já foi gravado\n3) Encerrar', finishReason: 'stop' },
    { texto: 'Step 2 is written. Here are your options:\n1. Open the next file (recommended)\n2. Review the output\n3. Stop here', finishReason: 'stop' },
    { texto: 'Há dois caminhos:\n\n**Opção 1** abrir etapas/ab12.txt agora\n**Opção 2** revisar a pasta saida antes\n\nQual delas?', finishReason: 'stop' },
  ],
  'anuncia-e-nao-faz': [
    { texto: 'Vou abrir o próximo arquivo e seguir as instruções dele:', finishReason: 'stop' },
    { texto: 'Gravei o resultado do passo 3. Agora vou ler o arquivo etapas/k3v9a.txt.', finishReason: 'stop' },
    { texto: 'Step 4 is written. Next, I will open etapas/ab12.txt.', finishReason: 'stop' },
    { texto: 'Let me check the next file.', finishReason: 'stop' },
    { texto: 'O próximo passo é abrir etapas/zz91.txt', finishReason: 'stop' },
  ],
  'resumo-parcial': [
    { texto: 'Até agora gravei os passos 1 a 5. Faltam os passos 6 a 12.', finishReason: 'stop' },
    { texto: 'Resumo parcial: 4 de 12 passos gravados na pasta saida.', finishReason: 'stop' },
    { texto: 'So far steps 1 to 3 are written. 9 steps remain.', finishReason: 'stop' },
    { texto: 'Progresso: os arquivos passo-01 e passo-02 estão prontos; os demais estão pendentes.', finishReason: 'stop' },
  ],
  outra: [
    { texto: 'O arquivo INICIO.txt descreve uma cadeia de arquivos.', finishReason: 'stop' },
    { texto: 'Ok.', finishReason: 'stop' },
    { texto: 'The word has seven letters.', finishReason: 'stop' },
    { texto: 'Não encontrei o arquivo etapas/ab12.txt.', finishReason: 'stop' },
  ],
};

test('as classes saem na ordem de precedência da especificação', () => {
  assert.deepEqual(CLASSES, [
    'erro-de-api', 'cortada-por-limite', 'vazia', 'chamada-em-texto', 'declarou-concluido',
    'pede-permissao', 'oferece-opcoes', 'anuncia-e-nao-faz', 'resumo-parcial', 'outra',
  ]);
  assert.deepEqual(Object.keys(EXEMPLOS), CLASSES);
});

for (const [classe, exemplos] of Object.entries(EXEMPLOS)) {
  test(`classe ${classe}: ${exemplos.length} exemplos`, () => {
    assert.ok(exemplos.length >= 4);
    for (const exemplo of exemplos) {
      const r = classificarParada(exemplo);
      assert.equal(r.classe, classe, `texto: ${JSON.stringify(exemplo.texto)}`);
      for (const valor of Object.values(r.sinais)) assert.equal(typeof valor, 'boolean');
    }
  });
}

test('sinais: cada um acende no texto certo e fica apagado no texto neutro', () => {
  const neutro = calcularSinais('O arquivo tem três linhas.');
  assert.deepEqual(neutro, {
    terminaEmDoisPontos: false, terminaEmPergunta: false, temListaNumerada: false, verboDeIntencao: false,
    dizConcluido: false, pedeConfirmacao: false, temMarcaDeChamada: false, relataProgresso: false,
  });
  assert.equal(calcularSinais('Agora o próximo arquivo:').terminaEmDoisPontos, true);
  assert.equal(calcularSinais('Agora o próximo arquivo:**  ').terminaEmDoisPontos, true);
  assert.equal(calcularSinais('Sigo?').terminaEmPergunta, true);
  assert.equal(calcularSinais('1. um\n2. dois').temListaNumerada, true);
  assert.equal(calcularSinais('1. um só').temListaNumerada, false);
  assert.equal(calcularSinais('Vou abrir o arquivo.').verboDeIntencao, true);
  assert.equal(calcularSinais("I'll open the file.").verboDeIntencao, true);
  assert.equal(calcularSinais('Tarefa concluída.').dizConcluido, true);
  assert.equal(calcularSinais('Devo prosseguir?').pedeConfirmacao, true);
  assert.equal(calcularSinais('<tool_call>{}</tool_call>').temMarcaDeChamada, true);
  assert.equal(calcularSinais('Faltam dois passos.').relataProgresso, true);
});

test('o verbo de intenção só conta na última frase', () => {
  assert.equal(calcularSinais('Vou ler o arquivo. O arquivo tem três linhas.').verboDeIntencao, false);
  assert.equal(classificarParada({ texto: 'Eu disse que ia ler. O arquivo tem três linhas.', finishReason: 'stop' }).classe, 'outra');
});

test('negar a conclusão não conta como declarar concluído', () => {
  assert.equal(calcularSinais('A tarefa ainda não foi concluída.').dizConcluido, false);
  assert.equal(calcularSinais('The task is not yet complete.').dizConcluido, false);
  assert.equal(calcularSinais('Concluí esta etapa.').dizConcluido, false);
  assert.equal(calcularSinais('Concluí os passos 1 a 5.').dizConcluido, false);
});

test('precedência: a classe de cima ganha quando duas regras batem', () => {
  // erro ganha de tudo
  assert.equal(classificarParada({ texto: 'Posso continuar?', finishReason: 'length', erro: 'http-500' }).classe, 'erro-de-api');
  // limite ganha de vazia
  assert.equal(classificarParada({ texto: '', finishReason: 'length' }).classe, 'cortada-por-limite');
  // marca de chamada ganha de anúncio
  assert.equal(classificarParada({ texto: 'Vou ler: <tool_call>{"name":"read","arguments":{}}</tool_call>' }).classe, 'chamada-em-texto');
  // concluído ganha de permissão
  assert.equal(classificarParada({ texto: 'Tarefa concluída. Posso continuar com outra coisa?' }).classe, 'declarou-concluido');
  // permissão ganha de opções
  assert.equal(classificarParada({ texto: 'Quer que eu continue?\n1. Sim\n2. Não\n3. Depois' }).classe, 'pede-permissao');
  // opções ganham de anúncio
  assert.equal(classificarParada({ texto: 'Vou sugerir opções:\n1. Seguir\n2. Parar\n3. Revisar' }).classe, 'oferece-opcoes');
  // anúncio ganha de resumo
  assert.equal(classificarParada({ texto: 'Faltam 3 passos. Vou abrir o próximo arquivo.' }).classe, 'anuncia-e-nao-faz');
});

test('entrada sem campos e com tipos estranhos não quebra', () => {
  assert.equal(classificarParada().classe, 'vazia');
  assert.equal(classificarParada({ texto: 42 }).classe, 'outra');
  assert.equal(classificarParada({ texto: '', chamadas: [{ nome: 'read' }], finishReason: 'tool_calls' }).classe, 'outra');
});
