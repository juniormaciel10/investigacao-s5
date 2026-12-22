// Testes com o Pi de verdade, sempre contra o servidor falso. Rodam um processo do Pi por vez.
// Sem o Pi instalado, cada teste é pulado com o motivo.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { iniciarServidorFalso } from '../servidor-falso/servidor.mjs';
import { iniciarGravador } from '../gravador/gravador.mjs';
import { gerarT1, verificarT1 } from '../tarefas/t1.mjs';
import { criarMotor, resolverBinarioPi, lerVersaoDoPi } from './motor.mjs';
import { capturarCorpos } from './capturar-corpo.mjs';
import { gravarInstrucoes, montarInstrucoes, EXTENSAO_FERRAMENTAS, REGRA_TOPO, REGRA_FUNDO, REGRA_REESCRITA } from './carregado/regras.mjs';

process.env.MARITACA_API_KEY = 'chave-de-teste';

const BINARIO = process.env.KIT_BINARIO_DO_PI ?? 'pi';
let motivoParaPular = false;
try {
  resolverBinarioPi(BINARIO);
} catch (erro) {
  motivoParaPular = `Pi não encontrado (${erro.message}). Instale o Pi ou aponte KIT_BINARIO_DO_PI para ele.`;
}
const opcoesDeTeste = { skip: motivoParaPular, timeout: 180000 };

const CONTINUE = 'Continue de onde parou até concluir a tarefa.';
const TEXTO_DO_ANUNCIO = 'Vou abrir o próximo arquivo e seguir as instruções dele:';
const temporarias = [];
test.after(() => {
  for (const pasta of temporarias) fs.rmSync(pasta, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
});

async function montar({ api = 'chat', roteiro = { modelo: 'cadeia', preambulo: true }, passos = 12, semente = 5, comGravador = false, opcoes = {} } = {}) {
  const raiz = fs.mkdtempSync(path.join(os.tmpdir(), 'integra-pi-'));
  temporarias.push(raiz);
  const pastaTarefa = path.join(raiz, 'tarefa');
  fs.mkdirSync(pastaTarefa);
  const { prompt, gabarito } = gerarT1({ pasta: pastaTarefa, semente, passos });
  const servidor = await iniciarServidorFalso({ roteiro });
  const gravador = comGravador ? await iniciarGravador({ destino: servidor.url, pasta: path.join(raiz, 'trafego') }) : null;
  const pastaRegistro = path.join(raiz, 'registro');
  const motor = await criarMotor({
    pastaTarefa,
    baseUrl: gravador ? gravador.url : servidor.url,
    api,
    modelo: 'S5',
    pastaRegistro,
    prazoMs: 120000,
    binario: BINARIO,
    ...opcoes,
  });
  return {
    raiz, pastaTarefa, pastaRegistro, prompt, gabarito, servidor, gravador, motor,
    verificar: () => verificarT1({ pasta: pastaTarefa, gabarito }),
    fechar: async () => {
      await motor.fechar();
      if (gravador) await gravador.fechar();
      await servidor.fechar();
    },
  };
}

function textoDeSistema(corpo) {
  const itens = corpo.messages ?? corpo.input ?? [];
  const primeiro = itens[0];
  return typeof primeiro.content === 'string' ? primeiro.content : primeiro.content.map((p) => p.text ?? '').join('');
}

function textosDoUsuario(corpo) {
  return (corpo.messages ?? corpo.input ?? [])
    .filter((m) => m.role === 'user')
    .map((m) => (typeof m.content === 'string' ? m.content : m.content.map((p) => p.text ?? '').join('')));
}

function nomesDasFerramentas(corpo) {
  return (corpo.tools ?? []).map((t) => t.name ?? t.function?.name);
}

test('variante chat: o Pi conclui uma T1 de 12 passos pelo motor', opcoesDeTeste, async () => {
  const b = await montar({ api: 'chat', comGravador: true });
  try {
    const r = await b.motor.enviar(b.prompt);
    assert.equal(r.encerramento, 'assentou', r.erro ?? '');
    assert.equal(r.erro, null);
    const v = b.verificar();
    assert.equal(v.concluida, true, JSON.stringify(v));
    assert.equal(v.certos, 12);
    // 1 leitura do INICIO, 12 leituras, 12 gravações, 1 FIM e a resposta final.
    assert.equal(r.respostas.length, 27);
    assert.equal(b.servidor.pedidos.length, 27);
    assert.ok(b.servidor.pedidos.every((p) => p.caminho === '/chat/completions' && p.temAutorizacao));
    assert.equal(r.ultimoTexto, 'Tarefa concluída.');
    assert.equal(r.respostas.at(-1).finishReason, 'stop');
    assert.deepEqual(r.respostas.at(-1).chamadas, []);
    const primeira = r.respostas[0];
    assert.equal(primeira.finishReason, 'tool_calls');
    assert.equal(primeira.finishReasonBruto, 'toolUse');
    assert.equal(primeira.chamadas.length, 1);
    assert.equal(primeira.chamadas[0].nome, 'read');
    assert.deepEqual(JSON.parse(primeira.chamadas[0].argumentos), { path: 'INICIO.txt' });
    assert.equal(primeira.idResposta, 'chatcmpl-falso-0001');
    assert.ok(primeira.uso.entrada > 0 && primeira.uso.saida > 0);
    assert.equal(primeira.uso.cache, 0);
    assert.ok(r.respostas[1].uso.cache > 0, 'o cache aparece a partir do segundo pedido');
    assert.deepEqual(nomesDasFerramentas(b.servidor.pedidos[0].corpo), ['read', 'write', 'edit', 'ls', 'grep', 'find']);
    // Perfil, sessões e pasta de usuário ficam dentro do registro da execução.
    assert.ok(fs.existsSync(path.join(b.pastaRegistro, 'pi-eventos-1.jsonl')));
    assert.equal(fs.readdirSync(path.join(b.pastaRegistro, 'pi-sessoes')).length, 1);
    assert.ok(fs.existsSync(path.join(b.pastaRegistro, 'pi-perfil', 'models.json')));
    // O processo do Pi não deixa cache de compilação do Node na pasta de usuário da execução.
    assert.equal(fs.existsSync(path.join(b.pastaRegistro, 'pi-casa', 'temp', 'node-compile-cache')), false);
    // Nada gravado traz o valor da chave.
    const gravados = fs.readdirSync(path.join(b.raiz, 'trafego'));
    assert.equal(gravados.length, 27);
    const um = fs.readFileSync(path.join(b.raiz, 'trafego', gravados[0]), 'utf8');
    assert.equal(JSON.parse(um).cabecalhosPedido.authorization, '<mascarado>');
    assert.equal(fs.readFileSync(path.join(b.pastaRegistro, 'pi-eventos-1.jsonl'), 'utf8').includes('chave-de-teste'), false);
  } finally {
    await b.fechar();
  }
});

test('desvio anunciar-e-parar: o motor devolve "assentou" com o texto do anuncio e a mensagem seguinte retoma', opcoesDeTeste, async () => {
  const b = await montar({ api: 'chat', roteiro: { modelo: 'cadeia', preambulo: true, desvios: [{ noPasso: 5, fazer: 'anunciar-e-parar' }] } });
  try {
    const r1 = await b.motor.enviar(b.prompt);
    assert.equal(r1.encerramento, 'assentou', r1.erro ?? '');
    assert.equal(r1.ultimoTexto, TEXTO_DO_ANUNCIO);
    assert.equal(r1.respostas.at(-1).finishReason, 'stop');
    assert.deepEqual(r1.respostas.at(-1).chamadas, []);
    const parcial = b.verificar();
    assert.equal(parcial.concluida, false);
    assert.equal(parcial.certos, 4);
    assert.equal(parcial.primeiroFaltante, 5);

    const antes = b.servidor.pedidos.length;
    const r2 = await b.motor.enviar(CONTINUE);
    assert.equal(r2.encerramento, 'assentou', r2.erro ?? '');
    assert.equal(r2.ultimoTexto, 'Tarefa concluída.');
    assert.equal(b.verificar().concluida, true);
    // A segunda mensagem continua a mesma sessão: o pedido leva as duas mensagens do usuário e o anúncio.
    const corpo = b.servidor.pedidos[antes].corpo;
    assert.deepEqual(textosDoUsuario(corpo), [b.prompt, CONTINUE]);
    assert.ok(JSON.stringify(corpo).includes(TEXTO_DO_ANUNCIO));
    assert.equal(r2.respostas.length, b.servidor.pedidos.length - antes, 'respostas só desde a última mensagem do usuário');
    assert.ok(fs.existsSync(path.join(b.pastaRegistro, 'pi-eventos-2.jsonl')));
    assert.equal(fs.readdirSync(path.join(b.pastaRegistro, 'pi-sessoes')).length, 1, 'uma sessão só');
  } finally {
    await b.fechar();
  }
});

test('variante responses: o Pi chama /v1/responses e conclui uma T1 de 12 passos', opcoesDeTeste, async () => {
  const b = await montar({ api: 'responses', roteiro: { modelo: 'cadeia', preambulo: true, raciocinio: 'cifrado', fase: true } });
  try {
    const r = await b.motor.enviar(b.prompt);
    assert.equal(r.encerramento, 'assentou', r.erro ?? '');
    assert.equal(b.verificar().concluida, true);
    assert.equal(r.respostas.length, 27);
    assert.ok(b.servidor.pedidos.every((p) => p.caminho === '/v1/responses' && p.temAutorizacao));
    const primeiro = b.servidor.pedidos[0].corpo;
    assert.deepEqual(Object.keys(primeiro), ['model', 'input', 'stream', 'store', 'max_output_tokens', 'tools', 'reasoning', 'include']);
    assert.equal(primeiro.store, false);
    assert.equal(primeiro.input[0].role, 'system');
    assert.deepEqual(primeiro.reasoning, { effort: 'high', summary: 'auto' });
    assert.deepEqual(primeiro.include, ['reasoning.encrypted_content']);
    // O raciocínio cifrado e a fase voltam no pedido seguinte.
    const terceiro = b.servidor.pedidos[2].corpo.input;
    const raciocinios = terceiro.filter((i) => i.type === 'reasoning');
    assert.equal(raciocinios.length, 2);
    assert.ok(raciocinios.every((i) => typeof i.encrypted_content === 'string' && i.encrypted_content.length > 0));
    assert.ok(terceiro.filter((i) => i.type === 'message').every((i) => i.phase === 'commentary'));
    assert.equal(r.respostas[0].idResposta, 'resp_falso_0001');
    assert.equal(r.respostas[0].chamadas[0].nome, 'read');
    assert.ok(r.respostas[0].uso.raciocinio > 0);
  } finally {
    await b.fechar();
  }
});

test('desvio anunciar-e-parar na variante responses: para e retoma do mesmo jeito', opcoesDeTeste, async () => {
  const b = await montar({ api: 'responses', passos: 6, roteiro: { modelo: 'cadeia', preambulo: true, desvios: [{ noPasso: 3, fazer: 'anunciar-e-parar' }] } });
  try {
    const r1 = await b.motor.enviar(b.prompt);
    assert.equal(r1.encerramento, 'assentou', r1.erro ?? '');
    assert.equal(r1.ultimoTexto, TEXTO_DO_ANUNCIO);
    assert.equal(b.verificar().certos, 2);
    const r2 = await b.motor.enviar(CONTINUE);
    assert.equal(r2.encerramento, 'assentou', r2.erro ?? '');
    assert.equal(b.verificar().concluida, true);
  } finally {
    await b.fechar();
  }
});

test('a mensagem chega inteira ao modelo: acento, aspas, quebra de linha, traco e arroba no comeco', opcoesDeTeste, async () => {
  const b = await montar({ api: 'chat', passos: 1, roteiro: { modelo: 'eco', texto: 'ok' } });
  try {
    const mensagens = [
      'Olá: "aspas duplas", \'simples\', ação, ü\nsegunda linha\r\nterceira\tcom tab %PATH% $HOME ^ & | < > \\ "\\" fim\\',
      '--help começa com traço',
      '@INICIO.txt começa com arroba\ne tem "aspas"',
    ];
    for (const [i, mensagem] of mensagens.entries()) {
      const r = await b.motor.enviar(mensagem);
      assert.equal(r.encerramento, 'assentou', r.erro ?? '');
      assert.equal(r.ultimoTexto, 'ok');
      assert.deepEqual(textosDoUsuario(b.servidor.pedidos.at(-1).corpo), mensagens.slice(0, i + 1));
    }
  } finally {
    await b.fechar();
  }
});

test('http-500 em dois pedidos seguidos: o Pi repete sozinho, a tarefa conclui e as tentativas com erro ficam nas respostas', opcoesDeTeste, async () => {
  const b = await montar({ api: 'chat', passos: 2, roteiro: { modelo: 'cadeia', desvios: [{ noPedido: 2, fazer: 'http-500', vezes: 2 }] } });
  try {
    const r = await b.motor.enviar(b.prompt);
    assert.equal(r.encerramento, 'assentou', r.erro ?? '');
    assert.equal(r.erro, null);
    assert.equal(b.verificar().concluida, true);
    const comErro = r.respostas.filter((x) => x.finishReason === 'error');
    assert.equal(comErro.length, 2);
    assert.ok(comErro.every((x) => /500/.test(x.erro)));
    assert.equal(r.respostas.length, b.servidor.pedidos.length);
  } finally {
    await b.fechar();
  }
});

test('http-500 em todos os pedidos: o motor devolve "erro" depois das repeticoes do Pi', opcoesDeTeste, async () => {
  const b = await montar({ api: 'responses', passos: 1, roteiro: { modelo: 'cadeia', desvios: [{ noPedido: 1, fazer: 'http-500', vezes: 50 }] } });
  try {
    const r = await b.motor.enviar(b.prompt);
    assert.equal(r.encerramento, 'erro');
    assert.match(r.erro, /500/);
    assert.ok(r.respostas.length >= 2, 'houve repetição');
    assert.ok(r.respostas.every((x) => x.finishReason === 'error'));
    assert.equal(b.verificar().certos, 0);
  } finally {
    await b.fechar();
  }
});

test('http-422 em todos os pedidos: o motor devolve "erro" com o texto que veio do servidor', opcoesDeTeste, async () => {
  const b = await montar({ api: 'chat', passos: 1, roteiro: { modelo: 'cadeia', desvios: [{ noPedido: 1, fazer: 'http-422', vezes: 50 }] } });
  try {
    const r = await b.motor.enviar(b.prompt);
    assert.equal(r.encerramento, 'erro');
    assert.match(r.erro, /422/);
    assert.equal(r.respostas.at(-1).finishReason, 'error');
    assert.equal(b.verificar().certos, 0);
  } finally {
    await b.fechar();
  }
});

test('perfil carregado: sobe com as 40 ferramentas de mentira e as tres variantes de instrucao aparecem no corpo', opcoesDeTeste, async () => {
  const fonte = fs.readFileSync(EXTENSAO_FERRAMENTAS, 'utf8');
  const falsas = [...fonte.matchAll(/^ {4}name: "([a-z_]+)",$/gm)].map((m) => m[1]);
  assert.equal(falsas.length, 40);
  const casos = [
    { variante: 'sem-regra', api: 'chat', tem: [], naoTem: [REGRA_TOPO, REGRA_FUNDO, REGRA_REESCRITA] },
    { variante: 'com-regra', api: 'chat', tem: [REGRA_TOPO, REGRA_FUNDO], naoTem: [REGRA_REESCRITA] },
    { variante: 'regra-reescrita', api: 'chat', tem: [REGRA_REESCRITA], naoTem: [REGRA_TOPO, REGRA_FUNDO] },
    { variante: 'com-regra', api: 'responses', tem: [REGRA_TOPO, REGRA_FUNDO], naoTem: [REGRA_REESCRITA] },
  ];
  for (const caso of casos) {
    const roteiro = {
      modelo: 'fixo',
      respostas: [
        { texto: '', chamadas: [{ nome: 'agenda_listar_eventos', argumentos: { periodo: { inicio: '2031-03-04T09:00:00-03:00', fim: '2031-03-04T18:00:00-03:00' } } }] },
        { texto: 'Pronto.', chamadas: [] },
      ],
    };
    const raizDasInstrucoes = fs.mkdtempSync(path.join(os.tmpdir(), 'instrucoes-pi-'));
    temporarias.push(raizDasInstrucoes);
    const instrucoes = gravarInstrucoes(caso.variante, path.join(raizDasInstrucoes, 'instrucoes.md'));
    const b = await montar({ api: caso.api, passos: 1, roteiro, opcoes: { instrucoes, extensoes: [EXTENSAO_FERRAMENTAS] } });
    try {
      const r = await b.motor.enviar('Liste os eventos de hoje.');
      const rotulo = `${caso.variante}/${caso.api}`;
      assert.equal(r.encerramento, 'assentou', `${rotulo}: ${r.erro ?? ''}`);
      assert.equal(r.ultimoTexto, 'Pronto.');
      const corpo = b.servidor.pedidos[0].corpo;
      const nomes = nomesDasFerramentas(corpo);
      assert.equal(nomes.length, 46, rotulo);
      assert.deepEqual(nomes.slice(0, 6).sort(), ['edit', 'find', 'grep', 'ls', 'read', 'write']);
      assert.deepEqual(nomes.slice(6), falsas, rotulo);
      assert.equal(nomes.includes('bash'), false);
      assert.ok(JSON.stringify(corpo.tools).length > 60000, 'as definições das ferramentas são grandes');
      const sistema = textoDeSistema(corpo);
      const esperado = montarInstrucoes(caso.variante);
      assert.ok(sistema.includes(esperado.trim()), `${rotulo}: o texto inteiro das instruções está no pedido`);
      for (const trecho of caso.tem) assert.ok(sistema.includes(trecho), `${rotulo}: falta a regra`);
      for (const trecho of caso.naoTem) assert.equal(sistema.includes(trecho), false, `${rotulo}: regra que não devia estar`);
      assert.equal(sistema.includes('{{'), false);
      // A ferramenta de mentira roda e devolve o texto fixo ao modelo.
      const segundo = JSON.stringify(b.servidor.pedidos[1].corpo);
      assert.ok(segundo.includes('Ferramenta indisponível nesta bancada.'), rotulo);
      assert.equal(r.respostas[0].chamadas[0].nome, 'agenda_listar_eventos');
    } finally {
      await b.fechar();
    }
  }
});

test('capturar-corpo: grava os quatro corpos e o LEIA-ME numa pasta nova, sem caminho de maquina', opcoesDeTeste, async () => {
  const pastaSaida = fs.mkdtempSync(path.join(os.tmpdir(), 'capturas-pi-'));
  temporarias.push(pastaSaida);
  const { arquivos } = await capturarCorpos({ pastaSaida, binario: BINARIO, comLevantamento: false });
  assert.deepEqual(arquivos.map((a) => path.basename(a)), ['corpo-chat-1.json', 'corpo-chat-3.json', 'corpo-responses-1.json', 'corpo-responses-3.json', 'LEIA-ME.md']);
  const ler = (nome) => JSON.parse(fs.readFileSync(path.join(pastaSaida, nome), 'utf8'));
  assert.equal(ler('corpo-chat-1.json').messages.length, 2);
  assert.equal(ler('corpo-chat-3.json').messages.length, 6);
  assert.equal(ler('corpo-responses-1.json').input.length, 2);
  assert.equal(ler('corpo-responses-3.json').input.length, 8);
  const sistema = ler('corpo-chat-1.json').messages[0].content;
  assert.ok(sistema.includes('<pasta>'));
  const casa = os.homedir();
  for (const nome of fs.readdirSync(pastaSaida)) {
    const texto = fs.readFileSync(path.join(pastaSaida, nome), 'utf8');
    assert.equal(texto.includes(casa), false, nome);
    assert.equal(texto.includes(casa.replace(/\\/g, '/')), false, nome);
    assert.equal(texto.includes(JSON.stringify(casa).slice(1, -1)), false, nome);
    assert.equal(texto.includes('captura-pi-'), false, nome);
  }
  assert.ok(fs.readFileSync(path.join(pastaSaida, 'LEIA-ME.md'), 'utf8').includes('| `store` | `false` | `false` |'));
});

test('versão do Pi em uso: o motor diz qual é, e o texto de sistema nomeia o modelo a partir da 1.9.1', opcoesDeTeste, async (t) => {
  const b = await montar({ roteiro: { modelo: 'eco', texto: 'ok' }, passos: 1 });
  try {
    const versao = b.motor.comando.versao;
    t.diagnostic(`Pi ${versao} em ${b.motor.comando.entrada}`);
    assert.match(versao ?? '', /^\d+\.\d+\.\d+/);
    assert.equal(versao, lerVersaoDoPi(resolverBinarioPi(BINARIO).entrada));
    const r = await b.motor.enviar(b.prompt);
    assert.equal(r.encerramento, 'assentou', r.erro ?? '');
    const sistema = b.servidor.pedidos.find((p) => p.metodo === 'POST').corpo.messages[0];
    const texto = typeof sistema.content === 'string' ? sistema.content : sistema.content.map((p) => p.text ?? '').join('');
    const [maior, menor, ajuste] = versao.split('.').map((n) => parseInt(n, 10));
    const nomeiaOModelo = maior > 1 || menor > 9 || (menor === 9 && ajuste >= 1);
    const secao = '<model>\nYou are powered by the model S5 (provider: maritaca).\n</model>';
    assert.equal(texto.includes(secao), nomeiaOModelo, `Pi ${versao}`);
    assert.equal(texto.includes('You are powered by'), nomeiaOModelo);
    // A seção do modelo vem logo antes da seção da pasta de trabalho.
    if (nomeiaOModelo) assert.ok(texto.includes(`${secao}\n\n<cwd>`) || texto.includes(`${secao}\n<cwd>`), texto.slice(texto.indexOf('<model>') - 40, texto.indexOf('<model>') + 160));
  } finally {
    await b.fechar();
  }
});
