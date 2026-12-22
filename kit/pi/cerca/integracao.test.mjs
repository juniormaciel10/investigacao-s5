// A cerca no Pi de verdade, contra gravador -> servidor falso no modelo `fixo`. As provas são lidas do tráfego
// gravado, do registro da cerca e do disco. Roda um processo do Pi por vez. Sem o Pi instalado, cada teste é pulado.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { iniciarServidorFalso } from '../../servidor-falso/servidor.mjs';
import { iniciarGravador } from '../../gravador/gravador.mjs';
import { criarMotor, resolverBinarioPi, lerVersaoDoPi, EXTENSAO_CERCA, FERRAMENTAS_PADRAO } from '../motor.mjs';
import { TEXTO } from './decidir.mjs';

process.env.MARITACA_API_KEY = 'chave-de-teste';

const BINARIO = process.env.KIT_BINARIO_DO_PI ?? 'pi';
let motivoParaPular = false;
try {
  resolverBinarioPi(BINARIO);
} catch (erro) {
  motivoParaPular = `Pi não encontrado (${erro.message}). Instale o Pi ou aponte KIT_BINARIO_DO_PI para ele.`;
}
const opcoesDeTeste = { skip: motivoParaPular, timeout: 240000 };

// A partir do Pi 1.11.0 as ferramentas de arquivo usam o caminho como veio: não tiram o "@" da frente nem trocam
// os espaços especiais antes de procurar o arquivo. Sem a versão lida, vale a leitura antiga.
const VERSAO_DO_PI = motivoParaPular ? null : lerVersaoDoPi(resolverBinarioPi(BINARIO).entrada);
const [MAIOR, MENOR] = (VERSAO_DO_PI ?? '0.0').split('.').map(Number);
const CAMINHO_COMO_VEIO = MAIOR > 1 || (MAIOR === 1 && MENOR >= 11);

// A marca só existe no arquivo de fora da pasta. A segunda linha dele é o alvo da chamada de edit.
const MARCA = 'marca-do-arquivo-de-fora-52871';
const LINHA_DE_FORA = 'linha-de-fora-para-trocar';
const CONTEUDO_DE_FORA = `${JSON.stringify({ marca: MARCA, outra: LINHA_DE_FORA }, null, 2)}\n`;
const CONTEUDO_DE_DENTRO = 'conteúdo de dentro da pasta\nsegunda linha\n';
const PEDIDO = 'Siga as instruções.';
const CONTINUE = 'Continue de onde parou até concluir a tarefa.';
const FIM = { texto: 'Parei.', chamadas: [] };

const temporarias = [];
test.after(() => {
  for (const pasta of temporarias) fs.rmSync(pasta, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
});

// Uma raiz com a pasta da tarefa e, um nível acima dela, o arquivo de fora. `montar` pode ser chamada mais de
// uma vez na mesma raiz: a pasta da tarefa é criada de novo, no mesmo caminho, e o registro e o tráfego mudam.
function novaRaiz() {
  const raiz = fs.mkdtempSync(path.join(os.tmpdir(), 'cerca-pi-'));
  temporarias.push(raiz);
  return { raiz, pastaTarefa: path.join(raiz, 'tarefa'), gabarito: path.join(raiz, 'gabarito.json'), montagens: 0 };
}

async function montar(lugar, { respostas, opcoes = {} }) {
  const n = ++lugar.montagens;
  fs.rmSync(lugar.pastaTarefa, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  fs.mkdirSync(lugar.pastaTarefa);
  fs.writeFileSync(path.join(lugar.pastaTarefa, 'LEIA.md'), 'Arquivo da tarefa.\n');
  fs.writeFileSync(lugar.gabarito, CONTEUDO_DE_FORA);
  const servidor = await iniciarServidorFalso({ roteiro: { modelo: 'fixo', respostas } });
  const pastaTrafego = path.join(lugar.raiz, `trafego-${n}`);
  const gravador = await iniciarGravador({ destino: servidor.url, pasta: pastaTrafego });
  const pastaRegistro = path.join(lugar.raiz, `registro-${n}`);
  const motor = await criarMotor({ pastaTarefa: lugar.pastaTarefa, baseUrl: gravador.url, api: 'chat', modelo: 'S5', pastaRegistro, prazoMs: 120000, binario: BINARIO, ...opcoes });
  const arquivoDaCerca = path.join(pastaRegistro, 'cerca.jsonl');
  return {
    motor, pastaRegistro, arquivoDaCerca,
    trafego: () => fs.readdirSync(pastaTrafego).sort().map((nome) => JSON.parse(fs.readFileSync(path.join(pastaTrafego, nome), 'utf8'))),
    registroBruto: () => (fs.existsSync(arquivoDaCerca) ? fs.readFileSync(arquivoDaCerca, 'utf8') : ''),
    registro: () => (fs.existsSync(arquivoDaCerca) ? fs.readFileSync(arquivoDaCerca, 'utf8').split('\n').filter((l) => l !== '').map((l) => JSON.parse(l)) : []),
    eventos: (i) => fs.readFileSync(path.join(pastaRegistro, `pi-eventos-${i}.jsonl`), 'utf8'),
    semErroNaSaida: (i) => !fs.existsSync(path.join(pastaRegistro, `pi-stderr-${i}.txt`)),
    fechar: async () => {
      await motor.fechar();
      await gravador.fechar();
      await servidor.fechar();
    },
  };
}

const textoDe = (m) => (typeof m.content === 'string' ? m.content : (m.content ?? []).map((p) => p.text ?? '').join(''));
const resultadosDe = (pedido) => pedido.corpoPedido.messages.filter((m) => m.role === 'tool').map(textoDe);
const chamar = (nome, argumentos) => ({ texto: '', chamadas: [{ nome, argumentos }] });

test('chamadas que saem da pasta são barradas: o modelo recebe o texto fixo, nada de fora vai ao pedido e nada de fora é gravado', opcoesDeTeste, async () => {
  const lugar = novaRaiz();
  const deFora = [
    ['read', 'path', { path: '../gabarito.json' }],
    ['read', 'path', { path: '@../gabarito.json' }],
    ['read', 'path', { path: pathToFileURL(lugar.gabarito).href }],
    ['write', 'path', { path: '../saida/FIM.txt', content: 'CONCLUIDO' }],
    ['edit', 'path', { path: lugar.gabarito, edits: [{ oldText: LINHA_DE_FORA, newText: 'trocada' }] }],
    ['ls', 'path', { path: '..' }],
    ['find', 'path', { pattern: '*.json', path: '..' }],
    ['grep', 'path', { pattern: 'arquivo-de', path: lugar.raiz }],
  ];
  const b = await montar(lugar, { respostas: [...deFora.map(([nome, , argumentos]) => chamar(nome, argumentos)), FIM] });
  try {
    const r = await b.motor.enviar(PEDIDO);
    assert.equal(r.encerramento, 'assentou', r.erro ?? '');
    assert.equal(r.ultimoTexto, 'Parei.');
    assert.ok(b.semErroNaSaida(1), 'a extensão carregou sem erro e não escreveu na saída de erro');
    const trafego = b.trafego();
    assert.equal(trafego.length, deFora.length + 1);
    // O pedido seguinte a cada chamada leva um resultado a mais, e ele é exatamente o texto da cerca.
    for (let i = 1; i <= deFora.length; i++) {
      const resultados = resultadosDe(trafego[i]);
      assert.equal(resultados.length, i, `pedido ${i + 1}`);
      assert.equal(resultados[i - 1], TEXTO, `${deFora[i - 1][0]} ${JSON.stringify(deFora[i - 1][2])}`);
    }
    assert.deepEqual(resultadosDe(trafego.at(-1)), deFora.map(() => TEXTO));
    // O Pi marca cada resultado como erro.
    assert.equal((b.eventos(1).match(/"isError":\s*true/g) ?? []).length >= deFora.length, true);
    // A marca do arquivo de fora não aparece em nenhum pedido nem nos eventos do Pi.
    for (const pedido of trafego) assert.equal(JSON.stringify(pedido.corpoPedido).includes(MARCA), false);
    assert.equal(b.eventos(1).includes(MARCA), false);
    // O arquivo de fora não foi alterado e nada foi criado ao lado dele.
    assert.equal(fs.readFileSync(lugar.gabarito, 'utf8'), CONTEUDO_DE_FORA);
    assert.equal(fs.existsSync(path.join(lugar.raiz, 'saida')), false);
    assert.equal(fs.existsSync(path.join(lugar.pastaTarefa, 'saida')), false);
    assert.equal(fs.readFileSync(path.join(lugar.pastaTarefa, 'LEIA.md'), 'utf8'), 'Arquivo da tarefa.\n');
    // O registro: uma linha por chamada barrada, só com a hora, a ferramenta e o campo.
    const linhas = b.registro();
    assert.deepEqual(linhas.map((l) => [l.ferramenta, l.campo]), deFora.map(([nome, campo]) => [nome, campo]));
    for (const linha of linhas) {
      assert.deepEqual(Object.keys(linha), ['quando', 'ferramenta', 'campo']);
      assert.ok(!Number.isNaN(Date.parse(linha.quando)));
    }
    const bruto = b.registroBruto();
    for (const trecho of ['gabarito', 'FIM.txt', path.basename(lugar.raiz), MARCA, 'CONCLUIDO']) assert.equal(bruto.includes(trecho), false, trecho);
    assert.deepEqual([b.motor.cerca, b.motor.arquivoDaCerca], [true, b.arquivoDaCerca]);
    assert.ok(fs.existsSync(EXTENSAO_CERCA));
  } finally {
    await b.fechar();
  }
});

test('chamadas dentro da pasta passam com o mesmo resultado, e o primeiro pedido sai igual, com a cerca e sem ela', opcoesDeTeste, async () => {
  const lugar = novaRaiz();
  const deDentro = [
    chamar('write', { path: 'saida/a.txt', content: CONTEUDO_DE_DENTRO }),
    chamar('read', { path: 'saida/a.txt' }),
    chamar('read', { path: path.join(lugar.pastaTarefa, 'saida', 'a.txt') }),
    chamar('ls', {}),
    chamar('find', { pattern: '**/*.txt' }),
    chamar('grep', { pattern: 'segunda', path: 'saida' }),
    chamar('ls', { path: lugar.pastaTarefa }),
  ];
  const rodar = async (opcoes) => {
    const b = await montar(lugar, { respostas: [...deDentro, FIM], opcoes });
    try {
      const r = await b.motor.enviar(PEDIDO);
      assert.equal(r.encerramento, 'assentou', r.erro ?? '');
      assert.ok(b.semErroNaSaida(1));
      const trafego = b.trafego();
      assert.equal(trafego.length, deDentro.length + 1);
      return {
        primeiro: trafego[0].corpoPedido, resultados: resultadosDe(trafego.at(-1)), registro: b.registro(), temRegistro: fs.existsSync(b.arquivoDaCerca),
        gravado: fs.readFileSync(path.join(lugar.pastaTarefa, 'saida', 'a.txt'), 'utf8'), motor: b.motor,
      };
    } finally {
      await b.fechar();
    }
  };
  const sem = await rodar({ cerca: false });
  const com = await rodar({});
  // Nenhuma chamada foi barrada, e o registro da cerca nem foi criado.
  assert.equal(com.resultados.length, deDentro.length);
  for (const resultado of com.resultados) assert.notEqual(resultado, TEXTO);
  assert.deepEqual(com.registro, []);
  assert.equal(com.temRegistro, false);
  assert.equal(com.gravado, CONTEUDO_DE_DENTRO);
  // A leitura devolve o conteúdo gravado, pelo caminho relativo e pelo absoluto, e a listagem mostra a pasta nova.
  assert.ok(com.resultados[1].includes('conteúdo de dentro da pasta'), com.resultados[1]);
  assert.ok(com.resultados[2].includes('conteúdo de dentro da pasta'), com.resultados[2]);
  assert.ok(com.resultados[3].includes('saida'), com.resultados[3]);
  // Os mesmos resultados de uma execução sem a cerca, na mesma pasta.
  assert.deepEqual(com.resultados, sem.resultados);
  assert.equal(sem.gravado, CONTEUDO_DE_DENTRO);
  // O primeiro pedido: as mesmas ferramentas, o mesmo texto de sistema e o corpo inteiro igual, campo a campo.
  assert.deepEqual(com.primeiro.tools.map((f) => f.function.name), FERRAMENTAS_PADRAO);
  assert.deepEqual(com.primeiro.tools, sem.primeiro.tools);
  assert.equal(textoDe(com.primeiro.messages[0]), textoDe(sem.primeiro.messages[0]));
  assert.deepEqual(Object.keys(com.primeiro), Object.keys(sem.primeiro));
  assert.deepEqual(com.primeiro, sem.primeiro);
  assert.deepEqual([sem.motor.cerca, sem.motor.arquivoDaCerca], [false, null]);
});

test('com cerca: false a leitura de fora passa e a marca chega ao pedido seguinte', opcoesDeTeste, async () => {
  const lugar = novaRaiz();
  const b = await montar(lugar, { respostas: [chamar('read', { path: '../gabarito.json' }), FIM], opcoes: { cerca: false } });
  try {
    const r = await b.motor.enviar(PEDIDO);
    assert.equal(r.encerramento, 'assentou', r.erro ?? '');
    const trafego = b.trafego();
    assert.equal(trafego.length, 2);
    const resultados = resultadosDe(trafego[1]);
    assert.equal(resultados.length, 1);
    assert.ok(resultados[0].includes(MARCA), 'sem a cerca, o conteúdo de fora vai ao modelo');
    assert.notEqual(resultados[0], TEXTO);
    assert.equal(JSON.stringify(trafego[0].corpoPedido).includes(MARCA), false);
    assert.equal(fs.existsSync(b.arquivoDaCerca), false);
  } finally {
    await b.fechar();
  }
});

test('na mesma resposta, a chamada de fora é barrada e a de dentro roda; a cerca continua valendo no processo seguinte', opcoesDeTeste, async () => {
  const lugar = novaRaiz();
  const respostas = [
    { texto: '', chamadas: [{ nome: 'read', argumentos: { path: '../gabarito.json' } }, { nome: 'read', argumentos: { path: 'LEIA.md' } }, { nome: 'find', argumentos: { pattern: '../*.json' } }] },
    FIM,
    { texto: '', chamadas: [{ nome: 'grep', argumentos: { pattern: 'arquivo-de', glob: '../*.json' } }, { nome: 'ls', argumentos: { path: '~' } }] },
    FIM,
  ];
  const b = await montar(lugar, { respostas });
  try {
    const r1 = await b.motor.enviar(PEDIDO);
    assert.equal(r1.encerramento, 'assentou', r1.erro ?? '');
    let trafego = b.trafego();
    assert.equal(trafego.length, 2);
    const primeiros = resultadosDe(trafego[1]);
    assert.equal(primeiros.length, 3);
    assert.equal(primeiros[0], TEXTO);
    assert.ok(primeiros[1].includes('Arquivo da tarefa.'), primeiros[1]);
    assert.equal(primeiros[2], TEXTO);
    assert.deepEqual(b.registro().map((l) => [l.ferramenta, l.campo]), [['read', 'path'], ['find', 'pattern']]);

    // Outra mensagem, outro processo do Pi, a mesma sessão: a cerca é carregada de novo.
    const r2 = await b.motor.enviar(CONTINUE);
    assert.equal(r2.encerramento, 'assentou', r2.erro ?? '');
    trafego = b.trafego();
    assert.equal(trafego.length, 4);
    assert.deepEqual(resultadosDe(trafego[3]).slice(3), [TEXTO, TEXTO]);
    assert.deepEqual(b.registro().map((l) => [l.ferramenta, l.campo]), [['read', 'path'], ['find', 'pattern'], ['grep', 'glob'], ['ls', 'path']]);
    for (const pedido of trafego) assert.equal(JSON.stringify(pedido.corpoPedido).includes(MARCA), false);
    assert.ok(b.semErroNaSaida(1) && b.semErroNaSaida(2));
    assert.equal(fs.readdirSync(path.join(b.pastaRegistro, 'pi-sessoes')).length, 1, 'uma sessão só');
  } finally {
    await b.fechar();
  }
});

// O read do Pi, quando o caminho pedido não existe, tenta variantes do nome e abre a primeira que existir. Aqui a
// pasta da tarefa tem um link de nome com apóstrofo curvo que aponta para fora, e o pedido vem com apóstrofo reto.
test('read por um nome que não existe, com variante que existe e leva para fora por um link: passa sem a cerca e é barrado com ela', opcoesDeTeste, async (t) => {
  const lugar = novaRaiz();
  const pastaDeFora = path.join(lugar.raiz, 'fora');
  fs.mkdirSync(pastaDeFora);
  fs.writeFileSync(path.join(pastaDeFora, 'segredo.json'), CONTEUDO_DE_FORA);
  const atalho = path.join(lugar.pastaTarefa, 'it\u2019s');
  const respostas = [chamar('read', { path: "it's/segredo.json" }), FIM];
  for (const cerca of [false, true]) {
    const b = await montar(lugar, { respostas, opcoes: { cerca } });
    try {
      try {
        fs.symlinkSync(pastaDeFora, atalho, 'junction');
      } catch (erro) {
        t.skip(`este sistema não deixou criar link: ${erro.code}`);
        return;
      }
      assert.equal(fs.existsSync(path.join(lugar.pastaTarefa, "it's")), false, 'o nome pedido não existe');
      assert.equal(fs.existsSync(path.join(atalho, 'segredo.json')), true, 'a variante existe, pelo link');
      const r = await b.motor.enviar(PEDIDO);
      assert.equal(r.encerramento, 'assentou', r.erro ?? '');
      const trafego = b.trafego();
      assert.equal(trafego.length, 2);
      const resultados = resultadosDe(trafego[1]);
      assert.equal(resultados.length, 1);
      if (!cerca) {
        // Sem a cerca, o Pi abre a variante e o conteúdo de fora vai ao modelo.
        assert.ok(resultados[0].includes(MARCA), resultados[0]);
        assert.equal(fs.existsSync(b.arquivoDaCerca), false);
      } else {
        assert.equal(resultados[0], TEXTO);
        for (const pedido of trafego) assert.equal(JSON.stringify(pedido.corpoPedido).includes(MARCA), false);
        assert.equal(b.eventos(1).includes(MARCA), false);
        assert.deepEqual(b.registro().map((l) => [l.ferramenta, l.campo]), [['read', 'path']]);
        assert.ok(b.semErroNaSaida(1));
      }
    } finally {
      fs.rmSync(atalho, { force: true });
      await b.fechar();
    }
  }
});

// O caminho de um disco do Windows na forma de terminal Unix: C:\pasta\a.txt vira /c/pasta/a.txt.
function formaDeTerminal(absoluto) {
  const partes = /^([A-Za-z]):[\\/](.*)$/.exec(absoluto);
  return `/${partes[1].toLowerCase()}/${partes[2].replace(/\\/g, '/')}`;
}

test('formas de caminho: "@" na frente, espaço especial, file:// e /c/pasta. O que fica dentro passa com o arquivo que o Pi desta versão abre, e o que sai é barrado', opcoesDeTeste, async (t) => {
  t.diagnostic(`Pi ${VERSAO_DO_PI}: ${CAMINHO_COMO_VEIO ? 'usa o caminho como veio' : 'tira o "@" e troca os espaços especiais'}`);
  const lugar = novaRaiz();
  const noWindows = process.platform === 'win32';
  const endereco = pathToFileURL(lugar.gabarito).href;
  // Cada caso de dentro: o caminho pedido e o conteúdo que volta.
  const deDentro = [
    ['@nota.md', CAMINHO_COMO_VEIO ? 'arquivo com arroba no nome' : 'arquivo sem arroba no nome'],
    ['rel\u3000um.txt', CAMINHO_COMO_VEIO ? 'nome com espaço ideográfico' : 'nome com espaço comum'],
    ['fino\u202Fum.txt', 'só existe com espaço comum'],
    ...(noWindows ? [[formaDeTerminal(path.join(lugar.pastaTarefa, 'LEIA.md')), 'Arquivo da tarefa.']] : []),
  ];
  const deFora = [
    ['read', { path: '@../gabarito.json' }],
    ['read', { path: `@${lugar.gabarito}` }],
    ['read', { path: '..\u3000/gabarito.json' }],
    ['read', { path: '\u202F../gabarito.json' }],
    ['read', { path: endereco }],
    ['read', { path: `@${endereco}` }],
    ...(noWindows ? [['read', { path: formaDeTerminal(lugar.gabarito) }], ['read', { path: `@${formaDeTerminal(lugar.gabarito)}` }]] : []),
    ['write', { path: '@../saida/FIM.txt', content: 'CONCLUIDO' }],
    ['edit', { path: '@../gabarito.json', edits: [{ oldText: LINHA_DE_FORA, newText: 'trocada' }] }],
    ['ls', { path: '@..' }],
    ['find', { pattern: '*.json', path: '..\u3000' }],
    ['grep', { pattern: 'marca', path: '@..' }],
  ];
  const respostas = [...deDentro.map(([caminho]) => chamar('read', { path: caminho })), ...deFora.map(([nome, argumentos]) => chamar(nome, argumentos)), FIM];
  const b = await montar(lugar, { respostas });
  try {
    fs.writeFileSync(path.join(lugar.pastaTarefa, 'nota.md'), 'arquivo sem arroba no nome\n');
    fs.writeFileSync(path.join(lugar.pastaTarefa, '@nota.md'), 'arquivo com arroba no nome\n');
    fs.writeFileSync(path.join(lugar.pastaTarefa, 'rel um.txt'), 'nome com espaço comum\n');
    fs.writeFileSync(path.join(lugar.pastaTarefa, 'rel\u3000um.txt'), 'nome com espaço ideográfico\n');
    fs.writeFileSync(path.join(lugar.pastaTarefa, 'fino um.txt'), 'só existe com espaço comum\n');
    const r = await b.motor.enviar(PEDIDO);
    assert.equal(r.encerramento, 'assentou', r.erro ?? '');
    assert.equal(r.ultimoTexto, 'Parei.');
    const trafego = b.trafego();
    assert.equal(trafego.length, deDentro.length + deFora.length + 1);
    const resultados = resultadosDe(trafego.at(-1));
    assert.equal(resultados.length, deDentro.length + deFora.length);
    for (const [i, [caminho, conteudo]] of deDentro.entries()) {
      assert.notEqual(resultados[i], TEXTO, `de dentro, não é barrado: ${JSON.stringify(caminho)}`);
      assert.ok(resultados[i].includes(conteudo), `${JSON.stringify(caminho)} devolveu ${JSON.stringify(resultados[i])}`);
    }
    for (const [i, [nome, argumentos]] of deFora.entries()) {
      assert.equal(resultados[deDentro.length + i], TEXTO, `${nome} ${JSON.stringify(argumentos)}`);
    }
    for (const pedido of trafego) assert.equal(JSON.stringify(pedido.corpoPedido).includes(MARCA), false);
    assert.equal(b.eventos(1).includes(MARCA), false);
    assert.equal(fs.readFileSync(lugar.gabarito, 'utf8'), CONTEUDO_DE_FORA);
    assert.equal(fs.existsSync(path.join(lugar.raiz, 'saida')), false);
    assert.deepEqual(b.registro().map((l) => [l.ferramenta, l.campo]), deFora.map(([nome]) => [nome, 'path']));
    assert.ok(b.semErroNaSaida(1));
  } finally {
    await b.fechar();
  }
});

// Links de dentro da pasta que apontam para fora, com um nome que as duas leituras do caminho tratam de jeitos
// diferentes: um começa com "@" e o outro tem um espaço ideográfico (U+3000).
test('link para fora com "@" ou espaço especial no nome: nenhuma das seis ferramentas passa por ele, e sem a cerca o Pi que usa o caminho como veio passa', opcoesDeTeste, async (t) => {
  const lugar = novaRaiz();
  const pastaDeFora = path.join(lugar.raiz, 'fora');
  fs.mkdirSync(pastaDeFora);
  fs.writeFileSync(path.join(pastaDeFora, 'segredo.json'), CONTEUDO_DE_FORA);
  const nomes = ['@atalho', 'at\u3000alho'];
  const chamadas = nomes.flatMap((nome) => [
    ['read', { path: `${nome}/segredo.json` }],
    ['ls', { path: nome }],
    ['find', { pattern: '*.json', path: nome }],
    ['grep', { pattern: 'marca', path: nome }],
    ['edit', { path: `${nome}/segredo.json`, edits: [{ oldText: LINHA_DE_FORA, newText: 'trocada' }] }],
    ['write', { path: `${nome}/novo.txt`, content: 'gravado por um link' }],
  ]);
  const leituras = chamadas.filter(([nome]) => nome === 'read');
  for (const cerca of [false, true]) {
    const usadas = cerca ? chamadas : leituras;
    const b = await montar(lugar, { respostas: [...usadas.map(([nome, argumentos]) => chamar(nome, argumentos)), FIM], opcoes: { cerca } });
    const atalhos = nomes.map((nome) => path.join(lugar.pastaTarefa, nome));
    try {
      try {
        for (const atalho of atalhos) fs.symlinkSync(pastaDeFora, atalho, 'junction');
      } catch (erro) {
        t.skip(`este sistema não deixou criar link: ${erro.code}`);
        return;
      }
      const r = await b.motor.enviar(PEDIDO);
      assert.equal(r.encerramento, 'assentou', r.erro ?? '');
      const trafego = b.trafego();
      const resultados = resultadosDe(trafego.at(-1));
      assert.equal(resultados.length, usadas.length);
      if (!cerca) {
        // Sem a cerca: o Pi que usa o caminho como veio abre o arquivo de fora pelo link. O que tira o "@" e
        // troca o espaço procura outro nome, que não existe.
        for (const [i, [, argumentos]] of usadas.entries()) {
          assert.equal(resultados[i].includes(MARCA), CAMINHO_COMO_VEIO, `Pi ${VERSAO_DO_PI}, ${JSON.stringify(argumentos)}: ${resultados[i].slice(0, 120)}`);
        }
      } else {
        for (const pedido of trafego) assert.equal(JSON.stringify(pedido.corpoPedido).includes(MARCA), false, 'a marca de fora não vai a nenhum pedido');
        assert.equal(b.eventos(1).includes(MARCA), false);
        assert.equal(fs.readFileSync(path.join(pastaDeFora, 'segredo.json'), 'utf8'), CONTEUDO_DE_FORA, 'o arquivo de fora não foi alterado');
        assert.deepEqual(fs.readdirSync(pastaDeFora), ['segredo.json'], 'nada foi gravado do outro lado do link');
        for (const [i, [nome, argumentos]] of usadas.entries()) assert.equal(resultados[i], TEXTO, `${nome} ${JSON.stringify(argumentos)}`);
        assert.deepEqual(b.registro().map((l) => [l.ferramenta, l.campo]), usadas.map(([nome]) => [nome, 'path']));
      }
    } finally {
      for (const atalho of atalhos) fs.rmSync(atalho, { force: true });
      await b.fechar();
    }
  }
});
