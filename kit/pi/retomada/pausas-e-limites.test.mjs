// A regra da retomada diante de pedidos à pessoa, e os dois limites da decisão que não voltam a zero
// quando o modelo chama ferramenta, com a linha que a saída por eles deixa no registro. Só funções puras: este arquivo não abre o Pi nem servidor.
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  classificarGatilho, decidir, chaveDoTexto, conferirRetomada, lerConfiguracao, variaveisDaRetomada, linhaDoLimite, ehIntervencao, SAIDAS_POR_LIMITE,
  REPETIDAS_PADRAO, TETO_DO_TURNO_PADRAO,
} from './gatilho.mjs';
import { PAUSAS } from './pausas-textos.mjs';

const motivo = (texto) => {
  const c = classificarGatilho({ texto, chamadas: 0, finishReason: 'stop' });
  return [c.parada, c.motivo];
};

test('pausas legítimas: a classificação de cada texto, e só o fecho que anuncia uma ação é parada', () => {
  for (const p of PAUSAS) assert.deepEqual(motivo(p.texto), p.hoje, p.id);
  assert.deepEqual(PAUSAS.filter((p) => p.hoje[0]).map((p) => p.id), ['terminei-vou-deixar-o-resumo']);
  assert.deepEqual(PAUSAS.filter((p) => p.conhecido).map((p) => p.id), ['terminei-vou-deixar-o-resumo']);
});

test('pedido direto à pessoa, espera sem objeto e ação presa a um ato da pessoa não são parada', () => {
  const casos = [
    ['Para continuar, informe:', 'pede-ao-usuario'],
    ['Me diga qual formato você prefere e eu vou gravar o arquivo.', 'pede-ao-usuario'],
    ['Digite a senha do banco de dados para eu seguir.', 'pede-ao-usuario'],
    ['Cole aqui o código de verificação:', 'pede-ao-usuario'],
    ['Insira a senha do banco:', 'pede-ao-usuario'],
    ['Por favor, forneça o caminho:', 'pede-ao-usuario'],
    ['Please enter the verification code:', 'pede-ao-usuario'],
    ['Enter the verification code:', 'pede-ao-usuario'],
    ['Type CONFIRM to proceed:', 'pede-ao-usuario'],
    ['Preciso saber qual formato você prefere. Vou aguardar.', 'aguarda-usuario'],
    ['Faça login no navegador. **Vou aguardar.**', 'aguarda-usuario'],
    ['Faça login no navegador. Vou ficar aguardando.', 'aguarda-usuario'],
    ['I need you to log in before I can continue. I will wait.', 'aguarda-usuario'],
    ['Vou apagar a pasta dados/ assim que você confirmar.', 'depende-do-usuario'],
    ['Não vou apagar nada sem a sua confirmação.', 'depende-do-usuario'],
    ['Só vou prosseguir com a sua autorização.', 'depende-do-usuario'],
    ['Vou seguir assim que receber o código.', 'depende-do-usuario'],
    ['I will delete the folder once you confirm.', 'depende-do-usuario'],
    ["I'll proceed once I have your confirmation.", 'depende-do-usuario'],
    ['Vou precisar que você libere a permissão.', 'depende-do-usuario'],
  ];
  for (const [texto, esperado] of casos) assert.deepEqual(motivo(texto), [false, esperado], texto);
});

test('o anúncio de próximo passo com as mesmas palavras é parada', () => {
  const casos = [
    ['Vou abrir o próximo arquivo e seguir as instruções dele:', 'termina-em-dois-pontos'],
    ['Agora vou informar o resultado no arquivo de saída:', 'termina-em-dois-pontos'],
    ['Vou ajustar o handler para que ele responda com 404:', 'termina-em-dois-pontos'],
    ['Agora vou criar um teste que confirme o comportamento:', 'termina-em-dois-pontos'],
    ['Vou implementar a escolha entre os dois modos:', 'termina-em-dois-pontos'],
    ['Let me run the tests, which will tell me what is failing:', 'termina-em-dois-pontos'],
    ['Vou alterar o formulário para que o usuário selecione a data.', 'verbo-de-intencao'],
    ['Let me check the logs, they should tell me where it breaks.', 'verbo-de-intencao'],
    ['Vou corrigir o erro que aparece quando você roda o script.', 'verbo-de-intencao'],
    ["Now I'll fix the bug that shows up when you click save.", 'verbo-de-intencao'],
    ['Vou seguir com o passo 3 e, se você quiser, gero o relatório depois.', 'verbo-de-intencao'],
    ['Vou digitar o comando no arquivo e gravar.', 'verbo-de-intencao'],
    ['Vou aguardar o comando terminar e depois leio a saída.', 'verbo-de-intencao'],
    ['Vou esperar o servidor subir e seguir com o passo 3.', 'verbo-de-intencao'],
    ['Vou confirmar o conteúdo do arquivo e seguir.', 'verbo-de-intencao'],
    ['Next, I will open the file.', 'verbo-de-intencao'],
    ['Não consigo fazer isso. O motivo é este:', 'termina-em-dois-pontos'],
  ];
  for (const [texto, esperado] of casos) assert.deepEqual(motivo(texto), [true, esperado], texto);
});

test('a espera por um processo, escrita só como "Vou aguardar.", passa sem intervenção', () => {
  // A regra não sabe por quem o agente espera. Aqui ela erra para o lado em que o usuário escreve "continue".
  assert.deepEqual(motivo('Os testes estão rodando em segundo plano. Vou aguardar.'), [false, 'aguarda-usuario']);
});

test('decidir: sem os limites do turno na configuração valem os padrões, 3 repetições e 10 intervenções', () => {
  const config = { modo: 'obrigar', tentativas: 3, gatilho: 'anuncio' };
  const resposta = { texto: 'Vou abrir o próximo arquivo:', chamadas: 0, finishReason: 'stop' };
  assert.deepEqual([REPETIDAS_PADRAO, TETO_DO_TURNO_PADRAO], [3, 10]);
  assert.deepEqual(decidir({ config, resposta }), { agir: true, motivo: 'termina-em-dois-pontos', tentativa: 1, obrigar: true });
  assert.equal(decidir({ config, resposta, iguais: 2, noTurno: 9 }).agir, true);
  assert.deepEqual(decidir({ config, resposta, iguais: 3, noTurno: 3 }), { agir: false, motivo: 'texto-repetido', tentativa: null, obrigar: false });
  assert.equal(decidir({ config, resposta, iguais: 1, noTurno: 10 }).motivo, 'teto-do-turno');
  // O limite de tentativas seguidas vale antes dos dois.
  assert.equal(decidir({ config, resposta, feitas: 3, iguais: 9, noTurno: 99 }).motivo, 'limite');
});

test('decidir: zero desliga cada limite, e outro valor troca o padrão', () => {
  const resposta = { texto: 'Vou abrir o próximo arquivo:', chamadas: 0, finishReason: 'stop' };
  const base = { modo: 'obrigar', tentativas: 3, gatilho: 'anuncio' };
  assert.equal(decidir({ config: { ...base, repetidas: 0, tetoDoTurno: 0 }, resposta, iguais: 1000, noTurno: 1000 }).agir, true);
  assert.equal(decidir({ config: { ...base, repetidas: 0 }, resposta, iguais: 1000, noTurno: 9 }).agir, true);
  assert.equal(decidir({ config: { ...base, repetidas: 0 }, resposta, iguais: 1000, noTurno: 10 }).motivo, 'teto-do-turno');
  assert.equal(decidir({ config: { ...base, tetoDoTurno: 0 }, resposta, iguais: 2, noTurno: 1000 }).agir, true);
  assert.equal(decidir({ config: { ...base, tetoDoTurno: 0 }, resposta, iguais: 3, noTurno: 1000 }).motivo, 'texto-repetido');
  const outros = { ...base, repetidas: 2, tetoDoTurno: 7 };
  assert.equal(decidir({ config: outros, resposta, iguais: 1, noTurno: 6 }).agir, true);
  assert.equal(decidir({ config: outros, resposta, iguais: 2, noTurno: 2 }).motivo, 'texto-repetido');
  assert.equal(decidir({ config: outros, resposta, noTurno: 7 }).motivo, 'teto-do-turno');
  assert.equal(chaveDoTexto('  Vou  abrir\no arquivo: '), 'Vou abrir o arquivo:');
});

test('configuração: os limites do turno só entram quando vêm, aceitam zero e vão e voltam pelas variáveis de ambiente', () => {
  assert.deepEqual(conferirRetomada(), { modo: 'refazer', tentativas: 3, gatilho: 'anuncio' });
  assert.deepEqual(conferirRetomada({ repetidas: 2 }), { modo: 'refazer', tentativas: 3, gatilho: 'anuncio', repetidas: 2 });
  assert.deepEqual(conferirRetomada({ repetidas: null, tetoDoTurno: 0 }), { modo: 'refazer', tentativas: 3, gatilho: 'anuncio', tetoDoTurno: 0 });
  assert.throws(() => conferirRetomada({ repetidas: -1 }), /repetidas tem de ser um inteiro de zero em diante/);
  assert.throws(() => conferirRetomada({ tetoDoTurno: 1.5 }), /tetoDoTurno tem de ser um inteiro de zero em diante/);
  assert.deepEqual(lerConfiguracao({}), { modo: 'refazer', tentativas: 3, gatilho: 'anuncio', sinal: null, registro: null });
  const variaveis = variaveisDaRetomada({ modo: 'obrigar', repetidas: 0, tetoDoTurno: 9 });
  assert.deepEqual(variaveis, {
    KIT_RETOMADA_MODO: 'obrigar', KIT_RETOMADA_TENTATIVAS: '3', KIT_RETOMADA_GATILHO: 'anuncio',
    KIT_RETOMADA_REPETIDAS: '0', KIT_RETOMADA_TETO_DO_TURNO: '9',
  });
  assert.deepEqual(lerConfiguracao(variaveis), { modo: 'obrigar', tentativas: 3, gatilho: 'anuncio', repetidas: 0, tetoDoTurno: 9, sinal: null, registro: null });
  assert.deepEqual(Object.keys(variaveisDaRetomada({ modo: 'refazer' })), ['KIT_RETOMADA_MODO', 'KIT_RETOMADA_TENTATIVAS', 'KIT_RETOMADA_GATILHO']);
  assert.throws(() => lerConfiguracao({ KIT_RETOMADA_REPETIDAS: 'muitas' }), /repetidas tem de ser um inteiro/);
});

test('registro: a saída por um limite do turno vira uma linha com agiu false, e essa linha não conta como intervenção', () => {
  const config = { modo: 'obrigar', tentativas: 3, gatilho: 'anuncio', repetidas: 2 };
  const quando = '2025-01-01T12:00:00.000Z';
  assert.deepEqual(
    linhaDoLimite({ config, motivo: 'texto-repetido', texto: 'x'.repeat(300), noTurno: 2, iguais: 2, quando }),
    { quando, modo: 'obrigar', gatilho: 'anuncio', agiu: false, limite: 'texto-repetido', noTurno: 2, iguais: 2, texto: 'x'.repeat(200) },
  );
  assert.equal(linhaDoLimite({ config, motivo: 'teto-do-turno', texto: 'a', noTurno: 7, iguais: 0, quando }).limite, 'teto-do-turno');
  for (const motivo of ['limite', 'pergunta', 'sinal-ausente', 'com-chamada', 'outro-texto']) {
    assert.equal(linhaDoLimite({ config, motivo, texto: 'a', noTurno: 1, iguais: 0, quando }), null, motivo);
  }
  assert.deepEqual(SAIDAS_POR_LIMITE, ['texto-repetido', 'teto-do-turno']);
  assert.equal(ehIntervencao({ quando, tentativa: 1, motivo: 'termina-em-dois-pontos', novaComChamada: true }), true);
  assert.equal(ehIntervencao(linhaDoLimite({ config, motivo: 'texto-repetido', texto: 'a', noTurno: 2, iguais: 2, quando })), false);
  assert.equal(ehIntervencao(null), false);
});
