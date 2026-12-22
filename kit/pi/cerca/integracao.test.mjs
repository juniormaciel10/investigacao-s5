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
import { criarMotor, resolverBinarioPi, EXTENSAO_CERCA, FERRAMENTAS_PADRAO } from '../motor.mjs';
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
