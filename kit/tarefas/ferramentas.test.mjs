import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { conferirFerramentas, lerRegistroDasFerramentas, montarFerramentasDaTarefa, prepararFerramentasDaTarefa, NOME_DE_FERRAMENTA } from './ferramentas.mjs';
import { TAREFAS } from './registro.mjs';
import { gerarT2 } from './t2.mjs';

function pastaTemporaria(t) {
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'ferramentas-'));
  t.after(() => fs.rmSync(pasta, { recursive: true, force: true }));
  return pasta;
}

const linhasDe = (arquivo) => fs.readFileSync(arquivo, 'utf8').split('\n').filter((l) => l !== '').map((l) => JSON.parse(l));
const ferramenta = (nome, executar = () => 'ok') => ({ nome, descricao: `Faz ${nome}.`, parametros: { type: 'object', properties: {} }, executar });

// Registro de mentira: uma tarefa com duas ferramentas, uma sem o campo e uma com a lista vazia.
function registroDeTeste(vistos = []) {
  return {
    com: {
      ferramentas: (contexto) => {
        vistos.push(contexto);
        return [
          ferramenta('somar', ({ a, b }) => {
            if (typeof a !== 'number' || typeof b !== 'number') throw new Error('a e b têm de ser números');
            return String(a + b);
          }),
          ferramenta('devagar', async () => {
            await new Promise((pronto) => setTimeout(pronto, 30));
            return ['resultado-da-ferramenta'];
          }),
        ];
      },
    },
    sem: {},
    vazia: { ferramentas: () => [] },
    torta: { ferramentas: () => [ferramenta('Nome Ruim')] },
  };
}

test('conferirFerramentas aceita a lista certa, devolve a propria lista e aceita a lista vazia', () => {
  const lista = [ferramenta('rodar_testes'), ferramenta('a1')];
  assert.equal(conferirFerramentas(lista), lista);
  assert.equal(conferirFerramentas(lista, { reservados: ['read', 'write'] }), lista);
  assert.deepEqual(conferirFerramentas([]), []);
  assert.ok(NOME_DE_FERRAMENTA.test('a' + 'b'.repeat(39)));
  assert.ok(!NOME_DE_FERRAMENTA.test('a' + 'b'.repeat(40)));
});

test('conferirFerramentas recusa o que nao e lista, entrada torta, nome repetido e nome reservado', () => {
  assert.throws(() => conferirFerramentas(undefined), TypeError);
  assert.throws(() => conferirFerramentas({ nome: 'x' }), /têm de vir numa lista/);
  assert.throws(() => conferirFerramentas([null]), TypeError);
  assert.throws(() => conferirFerramentas(['texto']), TypeError);
  assert.throws(() => conferirFerramentas([{ descricao: 'x' }]), /falta o nome/);
  for (const nome of ['', 'Rodar', '1a', 'rodar-testes', 'rodar testes', '_a', 'ação', 'a'.repeat(41)]) {
    assert.throws(() => conferirFerramentas([ferramenta(nome)]), RangeError, nome);
  }
  assert.throws(() => conferirFerramentas([{ ...ferramenta('a'), descricao: 1 }]), /descricao tem de ser um texto/);
  assert.throws(() => conferirFerramentas([{ ...ferramenta('a'), descricao: undefined }]), TypeError);
  for (const parametros of [undefined, null, 'object', [], {}, { type: 'string' }]) {
    assert.throws(() => conferirFerramentas([{ ...ferramenta('a'), parametros }]), /JSON Schema de objeto/);
  }
  assert.throws(() => conferirFerramentas([{ ...ferramenta('a'), executar: 'x' }]), /executar tem de ser uma função/);
  assert.throws(() => conferirFerramentas([ferramenta('a'), ferramenta('b'), ferramenta('a')]), /"a" da tarefa: o nome aparece mais de uma vez/);
  assert.throws(() => conferirFerramentas([ferramenta('read')], { reservados: ['read', 'write'] }), /o agente já tem uma ferramenta com esse nome/);
  assert.throws(() => conferirFerramentas([ferramenta('read')], { reservados: ['read'] }), RangeError);
});

test('montarFerramentasDaTarefa chama a tarefa com a pasta, o gabarito e o arquivo de estado, e anota cada chamada', async (t) => {
  const pasta = pastaTemporaria(t);
  const arquivoDeRegistro = path.join(pasta, 'registro', 'chamadas.jsonl');
  const vistos = [];
  const gabarito = { segredo: 'chave-de-teste-do-gabarito' };
  const lista = montarFerramentasDaTarefa({
    registro: registroDeTeste(vistos), tarefa: 'com', pasta: 'a-pasta', gabarito, arquivoDeEstado: 'o-estado.json', arquivoDeRegistro, reservados: ['read'],
  });
  assert.deepEqual(vistos, [{ pasta: 'a-pasta', gabarito, arquivoDeEstado: 'o-estado.json' }]);
  assert.deepEqual(lista.map((f) => [f.nome, f.descricao, f.parametros]), [
    ['somar', 'Faz somar.', { type: 'object', properties: {} }], ['devagar', 'Faz devagar.', { type: 'object', properties: {} }],
  ]);
  // A linha "carregou" entra antes de qualquer chamada.
  assert.deepEqual(linhasDe(arquivoDeRegistro).map((l) => [l.evento, l.ferramentas]), [['carregou', ['somar', 'devagar']]]);

  assert.equal(await lista[0].executar({ a: 2, b: 3 }), '5');
  await assert.rejects(lista[0].executar({ a: 'chave-de-teste-argumento' }), /a e b têm de ser números/);
  // O resultado que não é texto volta como texto.
  assert.equal(await lista[1].executar({}), 'resultado-da-ferramenta');

  const linhas = linhasDe(arquivoDeRegistro);
  assert.deepEqual(linhas.map((l) => [l.evento ?? null, l.nome ?? null, l.erro ?? null]), [
    ['carregou', null, null], [null, 'somar', false], [null, 'somar', true], [null, 'devagar', false],
  ]);
  for (const linha of linhas) assert.ok(!Number.isNaN(Date.parse(linha.quando)));
  for (const linha of linhas.slice(1)) {
    assert.deepEqual(Object.keys(linha), ['quando', 'nome', 'erro', 'duracaoMs']);
    assert.ok(Number.isInteger(linha.duracaoMs) && linha.duracaoMs >= 0);
  }
  assert.ok(linhas[3].duracaoMs >= 20);
  // Nem os argumentos nem o resultado nem o gabarito entram no registro.
  const bruto = fs.readFileSync(arquivoDeRegistro, 'utf8');
  assert.ok(!bruto.includes('chave-de-teste') && !bruto.includes('"5"') && !bruto.includes('resultado-da-ferramenta'));
  assert.deepEqual(lerRegistroDasFerramentas(arquivoDeRegistro), { nomes: ['somar', 'devagar'], carregou: true, chamadas: 3, erros: 1 });

  // Outra lista no mesmo processo e no mesmo arquivo não repete a linha "carregou".
  const outra = montarFerramentasDaTarefa({ registro: registroDeTeste(), tarefa: 'com', pasta: 'a-pasta', gabarito, arquivoDeRegistro });
  await outra[0].executar({ a: 1, b: 1 });
  assert.equal(linhasDe(arquivoDeRegistro).filter((l) => l.evento === 'carregou').length, 1);
  assert.equal(lerRegistroDasFerramentas(arquivoDeRegistro).chamadas, 4);
});

test('sem arquivo de registro nada e gravado, e falha ao gravar o registro nao derruba a chamada', async (t) => {
  const pasta = pastaTemporaria(t);
  const semRegistro = montarFerramentasDaTarefa({ registro: registroDeTeste(), tarefa: 'com', pasta, gabarito: {} });
  assert.equal(await semRegistro[0].executar({ a: 1, b: 2 }), '3');
  await assert.rejects(semRegistro[0].executar({}), /números/);
  assert.deepEqual(fs.readdirSync(pasta), []);

  // O caminho do registro passa por dentro de um arquivo: não dá para criar a pasta nem gravar.
  fs.writeFileSync(path.join(pasta, 'arquivo'), 'x');
  const impossivel = path.join(pasta, 'arquivo', 'registro.jsonl');
  const lista = montarFerramentasDaTarefa({ registro: registroDeTeste(), tarefa: 'com', pasta, gabarito: {}, arquivoDeRegistro: impossivel });
  assert.equal(await lista[0].executar({ a: 4, b: 4 }), '8');
  await assert.rejects(lista[0].executar({}), /números/);
  assert.deepEqual(lerRegistroDasFerramentas(impossivel), { nomes: [], carregou: false, chamadas: 0, erros: 0 });
});

test('tarefa sem ferramentas ou com a lista vazia devolve lista vazia e nao grava a linha carregou', (t) => {
  const pasta = pastaTemporaria(t);
  const arquivoDeRegistro = path.join(pasta, 'chamadas.jsonl');
  for (const tarefa of ['sem', 'vazia']) {
    assert.deepEqual(montarFerramentasDaTarefa({ registro: registroDeTeste(), tarefa, pasta, gabarito: {}, arquivoDeRegistro }), []);
  }
  assert.equal(fs.existsSync(arquivoDeRegistro), false);
  assert.deepEqual(lerRegistroDasFerramentas(arquivoDeRegistro), { nomes: [], carregou: false, chamadas: 0, erros: 0 });
  // A tarefa sem ferramentas nem pede o gabarito.
  assert.deepEqual(montarFerramentasDaTarefa({ registro: registroDeTeste(), tarefa: 'sem', pasta }), []);
});

test('tarefa desconhecida, lista torta, nome reservado e falta do gabarito sao recusados sem gravar a linha carregou', (t) => {
  const pasta = pastaTemporaria(t);
  const arquivoDeRegistro = path.join(pasta, 'chamadas.jsonl');
  const base = { registro: registroDeTeste(), pasta, gabarito: {}, arquivoDeRegistro };
  assert.throws(() => montarFerramentasDaTarefa({ ...base, tarefa: 'outra' }), /Tarefa desconhecida: outra/);
  assert.throws(() => montarFerramentasDaTarefa({ ...base, tarefa: 'toString' }), RangeError);
  assert.throws(() => montarFerramentasDaTarefa({ ...base, tarefa: 'torta' }), RangeError);
  assert.throws(() => montarFerramentasDaTarefa({ ...base, tarefa: 'com', reservados: ['somar'] }), /o agente já tem uma ferramenta com esse nome/);
  assert.throws(() => montarFerramentasDaTarefa({ ...base, tarefa: 'com', gabarito: undefined }), /pede o gabarito ou o arquivo dele/);
  assert.throws(() => montarFerramentasDaTarefa({ ...base, tarefa: 'com', pasta: '' }), TypeError);
  assert.throws(() => montarFerramentasDaTarefa({ ...base, registro: undefined, tarefa: 'com' }), TypeError);
  assert.equal(fs.existsSync(arquivoDeRegistro), false);
});

test('o gabarito e lido do arquivo quando o objeto nao vem', (t) => {
  const pasta = pastaTemporaria(t);
  const arquivoDoGabarito = path.join(pasta, 'gabarito.json');
  fs.writeFileSync(arquivoDoGabarito, JSON.stringify({ valor: 7 }));
  const vistos = [];
  montarFerramentasDaTarefa({ registro: registroDeTeste(vistos), tarefa: 'com', pasta, arquivoDoGabarito, arquivoDeEstado: 'e.json' });
  assert.deepEqual(vistos[0].gabarito, { valor: 7 });
  assert.throws(() => montarFerramentasDaTarefa({ registro: registroDeTeste(), tarefa: 'com', pasta, arquivoDoGabarito: path.join(pasta, 'falta.json') }), /ENOENT/);
});

test('prepararFerramentasDaTarefa usa o registro do kit: a t2 com conferir "ferramenta" entrega rodar_testes e as outras, nada', async (t) => {
  const pasta = pastaTemporaria(t);
  const fora = pastaTemporaria(t);
  const { gabarito } = gerarT2({ pasta, semente: 3, funcoes: 4, fases: 2, conferir: 'ferramenta' });
  const arquivoDoGabarito = path.join(fora, 'gabarito.json');
  fs.writeFileSync(arquivoDoGabarito, JSON.stringify(gabarito));
  const arquivoDeRegistro = path.join(fora, 'chamadas.jsonl');
  const arquivoDeEstado = path.join(fora, 'estado.json');
  const lista = await prepararFerramentasDaTarefa({ tarefa: 't2', pasta, arquivoDoGabarito, arquivoDeEstado, arquivoDeRegistro, reservados: ['read', 'write', 'ls'] });
  assert.deepEqual(lista.map((f) => f.nome), ['rodar_testes']);
  assert.match(await lista[0].executar({ fase: 1 }), /Fase 1: 0 de 2 funções passam\.\nCódigo de saída: 1$/);
  await assert.rejects(lista[0].executar({ fase: 9 }), /fase/);
  assert.deepEqual(lerRegistroDasFerramentas(arquivoDeRegistro), { nomes: ['rodar_testes'], carregou: true, chamadas: 2, erros: 1 });
  assert.equal(TAREFAS.t2.verificar({ pasta, gabarito, arquivoDeEstado }).detalhe.rodadas, 1);

  await assert.rejects(prepararFerramentasDaTarefa({ tarefa: 't2', pasta, arquivoDoGabarito, reservados: ['rodar_testes'] }), RangeError);
  await assert.rejects(prepararFerramentasDaTarefa({ tarefa: 'nao-existe', pasta, gabarito }), /Tarefa desconhecida/);
  const comando = gerarT2({ pasta: pastaTemporaria(t), semente: 3, funcoes: 4, fases: 2 });
  assert.deepEqual(await prepararFerramentasDaTarefa({ tarefa: 't2', pasta, gabarito: comando.gabarito, arquivoDeRegistro: path.join(fora, 'outro.jsonl') }), []);
  for (const tarefa of ['t1', 't8', 't3', 't4']) assert.deepEqual(await prepararFerramentasDaTarefa({ tarefa, pasta }), []);
  assert.equal(fs.existsSync(path.join(fora, 'outro.jsonl')), false);
  // O registro passado por parâmetro vale no lugar do registro do kit.
  assert.deepEqual((await prepararFerramentasDaTarefa({ registro: { t2: { ferramentas: () => [ferramenta('outra')] } }, tarefa: 't2', pasta, gabarito: {} })).map((f) => f.nome), ['outra']);
});
