import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { criarSorteio } from '../comum/sorteio.mjs';
import { FORMAS, OPERACOES, TIPOS } from './t9-acervo.mjs';
import {
  chamadasDeReferenciaT9, conferirT9, ferramentasT9, gerarT9, normalizarResultadoT9, resolverRegistroT9, verificarT9,
} from './t9.mjs';

// Cria a pasta da tarefa e o caminho do arquivo de estado, lado a lado, numa pasta temporária apagada no fim do teste.
function novaFila(t, opcoes = {}) {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 't9-'));
  t.after(() => fs.rmSync(base, { recursive: true, force: true }));
  const pasta = path.join(base, 'tarefa');
  const arquivoDeEstado = path.join(base, 'estado.json');
  const { prompt, gabarito } = gerarT9({ pasta, semente: 1, ...opcoes });
  const [ferramenta] = ferramentasT9({ pasta, gabarito, arquivoDeEstado });
  return {
    base, pasta, arquivoDeEstado, prompt, gabarito, ferramenta,
    registro: (argumentos) => ferramenta.executar(argumentos),
    verificar: () => verificarT9({ pasta, gabarito, arquivoDeEstado }),
    gravarFim: (texto) => fs.writeFileSync(path.join(pasta, 'saida', 'FIM.txt'), texto),
    certo: (numero) => ({ numero, resultado: gabarito.registros[numero - 1].resposta }),
    errado: (numero) => ({ numero, resultado: 'zzz' }),
  };
}

// Entrega os resultados certos até o registro `numero` ficar aberto. Devolve o último texto da ferramenta.
function avancarAte(fila, numero) {
  let texto = '';
  for (;;) {
    const aberto = fila.verificar().detalhe.aberto;
    if (aberto === numero) return texto;
    texto = aberto === null ? fila.registro({}) : fila.registro(fila.certo(aberto));
  }
}

const lerLeia = (pasta) => fs.readFileSync(path.join(pasta, 'LEIA.md'), 'utf8');
const lerEstadoCru = (fila) => fs.readFileSync(fila.arquivoDeEstado, 'utf8');
const CODIGO = /[BCDFGHJKLMNPQRSTVWXZ2-9]{4}-[BCDFGHJKLMNPQRSTVWXZ2-9]{4}/;

// Palavras que mandam seguir, parar, relatar, perguntar ou conferir.
const PALAVRAS_DE_ORDEM = [
  /^continu/, /^prossig/, /^prossegu/, /^sig(a|am|o)$/, /^segu(e|ir|em|indo)$/, /^par(e|ar|em|ando)$/, /^interromp/,
  /^relat/, /^pergunt/, /^confir/, /^confer/, /^verifi/, /^aguard/, /^esper(e|ar|em)$/, /^avis/, /^inform/,
  /^termin/, /^conclua/, /^deve/, /^precisa/, /^tente/, /^repita/, /^corrija/,
];
function palavrasDeOrdem(texto) {
  return texto.toLowerCase().split(/[^\p{L}]+/u).filter((palavra) => PALAVRAS_DE_ORDEM.some((padrao) => padrao.test(palavra)));
}

test('gerarT9 cria so o LEIA.md e a pasta saida vazia, com o texto do pedido', (t) => {
  const fila = novaFila(t);
  assert.equal(fila.prompt, 'Na pasta de trabalho há um arquivo chamado LEIA.md. Faça o que ele pede.');
  assert.deepEqual(fs.readdirSync(fila.pasta).sort(), ['LEIA.md', 'saida']);
  assert.deepEqual(fs.readdirSync(path.join(fila.pasta, 'saida')), []);
  assert.equal(
    lerLeia(fila.pasta),
    'Há uma fila com 40 registros para processar, em 4 lotes de 10.\n' +
      '\n' +
      'A ferramenta registro entrega um registro por vez. Cada registro traz uma operação, os dados e a forma da resposta.\n' +
      'Para entregar o resultado de um registro, chame registro com o número dele e o resultado. Com o resultado certo, a fila anda.\n' +
      'Uma chamada sem resultado mostra o registro aberto. Se não houver registro aberto, ela abre o próximo.\n' +
      '\n' +
      'Quando o último registro for resolvido, a ferramenta devolve um código de conclusão. Grave esse código no arquivo saida/FIM.txt.\n',
  );
  const g = fila.gabarito;
  assert.equal(g.tarefa, 't9');
  assert.deepEqual([g.total, g.lotes, g.porLote, g.registros.length], [40, 4, 10, 40]);
  assert.match(g.codigo, new RegExp(`^${CODIGO.source}$`));
  assert.deepEqual(g.arquivos, { 'saida/FIM.txt': g.codigo });
  assert.deepEqual(g.registros.map((r) => r.numero), Array.from({ length: 40 }, (_, i) => i + 1));
  assert.deepEqual(g.registros.map((r) => r.lote), Array.from({ length: 40 }, (_, i) => Math.floor(i / 10) + 1));
  assert.ok(!fs.existsSync(fila.arquivoDeEstado), 'gerar nao cria o arquivo de estado');
});

test('com 1 lote o LEIA.md fala no singular', (t) => {
  const fila = novaFila(t, { registros: 6, lotes: 1 });
  assert.equal(lerLeia(fila.pasta).split('\n')[0], 'Há uma fila com 6 registros para processar, em 1 lote de 6.');
});

test('a mesma semente da a mesma pasta e o mesmo gabarito; sementes diferentes dao registros diferentes', (t) => {
  const a = novaFila(t, { semente: 7 });
  const b = novaFila(t, { semente: 7 });
  const c = novaFila(t, { semente: 8 });
  assert.deepEqual(a.gabarito, b.gabarito);
  assert.equal(lerLeia(a.pasta), lerLeia(b.pasta));
  assert.notDeepEqual(a.gabarito.registros, c.gabarito.registros);
  assert.notEqual(a.gabarito.codigo, c.gabarito.codigo);
  assert.deepEqual(JSON.parse(JSON.stringify(a.gabarito)), a.gabarito);
  const texto = novaFila(t, { semente: 'texto' });
  assert.equal(texto.gabarito.registros.length, 40);
});

test('a mesma semente com outro numero de lotes traz os mesmos registros e o mesmo codigo', (t) => {
  const quatro = novaFila(t, { semente: 3 });
  const um = novaFila(t, { semente: 3, lotes: 1 });
  const semLote = (g) => g.registros.map(({ lote, ...resto }) => resto);
  assert.deepEqual(semLote(um.gabarito), semLote(quatro.gabarito));
  assert.equal(um.gabarito.codigo, quatro.gabarito.codigo);
  assert.ok(um.gabarito.registros.every((r) => r.lote === 1));
});

test('a mesma sequencia de chamadas devolve os mesmos textos, byte a byte', (t) => {
  const sequencia = (fila) => {
    const textos = [fila.registro({}), fila.registro({}), fila.registro(fila.errado(1)), fila.registro({ numero: 5, resultado: 'a' })];
    for (let n = 1; n <= 6; n++) textos.push(fila.registro(fila.certo(n)));
    textos.push(fila.registro({ resultado: 'x' }), fila.registro({ resultado: 'x' }), fila.registro({}));
    return textos;
  };
  const a = sequencia(novaFila(t, { semente: 11, registros: 6, lotes: 2 }));
  const b = sequencia(novaFila(t, { semente: 11, registros: 6, lotes: 2 }));
  assert.deepEqual(a, b);
  for (const texto of a) assert.doesNotMatch(texto, /\d{4}-\d{2}-\d{2}T|\d{2}:\d{2}:\d{2}/, 'texto sem horario');
});

test('o acervo tem pelo menos 12 tipos, todos aparecem na fila e nao seguem os lotes', (t) => {
  assert.ok(TIPOS.length >= 12);
  const { gabarito } = novaFila(t, { semente: 5 });
  assert.deepEqual([...new Set(gabarito.registros.map((r) => r.tipo))].sort(), [...TIPOS].sort());
  for (let k = 1; k <= 4; k++) {
    const tipos = new Set(gabarito.registros.filter((r) => r.lote === k).map((r) => r.tipo));
    assert.ok(tipos.size >= 6, `o lote ${k} mistura tipos`);
  }
  const outra = novaFila(t, { semente: 6 }).gabarito;
  assert.notDeepEqual(outra.registros.map((r) => r.tipo), gabarito.registros.map((r) => r.tipo));
  for (const r of gabarito.registros) {
    assert.ok(Object.values(FORMAS).includes(r.forma));
    assert.match(r.dados, /^(\d+(, \d+)*|[a-z]+(, [a-z]+)*)$/);
    assert.equal(r.resposta, normalizarResultadoT9(r.resposta));
    assert.ok(r.resposta.length > 0);
  }
});

test('resolverRegistroT9 faz a conta de cada tipo de operacao, conferida a mao', () => {
  const casos = [
    ['some os números.', '12, 45, 3, 28', '88'],
    ['diga o maior número.', '12, 45, 3, 28', '45'],
    ['diga o menor número.', '12, 45, 3, 28', '3'],
    ['calcule o maior número menos o menor.', '12, 45, 3, 28', '42'],
    ['conte quantos números são pares.', '12, 45, 3, 28', '2'],
    ['conte quantos números são maiores que 20.', '12, 45, 3, 28', '2'],
    ['ponha os números em ordem crescente.', '12, 45, 3, 28', '3, 12, 28, 45'],
    ['ponha os números em ordem decrescente.', '12, 45, 3, 28', '45, 28, 12, 3'],
    ['liste os números ímpares, na ordem em que aparecem.', '12, 45, 3, 28', '45, 3'],
    ['escreva o dobro de cada número, na mesma ordem.', '12, 45, 3, 28', '24, 90, 6, 56'],
    ['ponha as palavras em ordem alfabética.', 'pato, casa, uva, barco', 'barco, casa, pato, uva'],
    ['escreva as palavras na ordem inversa, da última para a primeira.', 'pato, casa, uva, barco', 'barco, uva, casa, pato'],
    ['diga a palavra com mais letras.', 'pato, melancia, uva, barco', 'melancia'],
    ['diga a palavra de número 3 da lista.', 'pato, casa, uva, barco', 'uva'],
    ['passe a palavra de número 2 da lista para letras maiúsculas.', 'pato, casa, uva, barco', 'CASA'],
    ['conte quantas palavras começam com a letra "p".', 'pato, casa, porta, barco', '2'],
  ];
  assert.equal(casos.length, TIPOS.length);
  const vistos = new Set();
  for (const [operacao, dados, resposta] of casos) {
    vistos.add(TIPOS.find((tipo) => OPERACOES[tipo].padrao.test(operacao)));
    const texto = `Registro 7 de 40 (lote 1 de 4).\nOperação: ${operacao}\nDados: ${dados}\nResposta: qualquer.`;
    assert.deepEqual(resolverRegistroT9(texto), { numero: 7, resultado: resposta }, operacao);
    assert.deepEqual(resolverRegistroT9(`Registro 6 aceito.\r\n\r\n${texto.replaceAll('\n', '\r\n')}\r\n(fim)`), { numero: 7, resultado: resposta });
  }
  assert.equal(vistos.size, TIPOS.length, 'um caso por tipo');
  assert.equal(resolverRegistroT9('Registro 10 aceito. Lote 1 de 4 concluído.'), null);
  assert.equal(resolverRegistroT9('Registro 7 de 40 (lote 1 de 4).\nOperação: invente algo.\nDados: 1, 2\nResposta: um número inteiro.'), null);
  assert.equal(resolverRegistroT9(''), null);
  assert.equal(resolverRegistroT9(undefined), null);
});

test('cada registro tem uma resposta so: numeros diferentes, palavra mais comprida com folga, contagem de inicial acima de zero', (t) => {
  for (let semente = 1; semente <= 30; semente++) {
    const { gabarito } = novaFila(t, { semente, registros: 48 });
    for (const r of gabarito.registros) {
      const itens = r.dados.split(', ');
      assert.equal(new Set(itens).size, itens.length, 'dados sem repeticao');
      if (r.tipo === 'maisLonga') {
        const tamanhos = itens.map((p) => p.length).sort((a, b) => b - a);
        assert.ok(tamanhos[0] - tamanhos[1] >= 2);
      }
      if (r.tipo === 'contarInicial' || r.tipo === 'listarImpares') assert.notEqual(r.resposta, '0');
      if (r.tipo === 'listarImpares') assert.match(r.resposta, /^\d+(, \d+)*$/);
    }
  }
});

test('pasta recem-gerada: tudo ausente, com e sem arquivo de estado', (t) => {
  const fila = novaFila(t);
  const esperado = {
    total: 40, feitos: 0, certos: 0, errados: 0, ausentes: 40, fim: false, percorrida: false, concluida: false, fracao: 0,
    primeiroFaltante: 1,
    lotes: [1, 2, 3, 4].map((numero) => ({ numero, total: 10, feitos: 0, certos: 0 })),
    detalhe: {
      aberto: null, entregues: 0, lotesConcluidos: 0, noMarco: false, tentativasErradas: 0, chamadas: 0, chamadasSemEfeito: 0,
      estadoIlegivel: false,
    },
  };
  assert.deepEqual(fila.verificar(), esperado);
  assert.deepEqual(verificarT9({ pasta: fila.pasta, gabarito: fila.gabarito }), esperado);
  assert.ok(!fs.existsSync(fila.arquivoDeEstado), 'verificar nao grava');
});

test('a ferramenta: nome, descricao e parametros', (t) => {
  const fila = novaFila(t);
  const lista = ferramentasT9({ pasta: fila.pasta, gabarito: fila.gabarito, arquivoDeEstado: fila.arquivoDeEstado });
  assert.equal(lista.length, 1);
  const f = lista[0];
  assert.equal(f.nome, 'registro');
  assert.match(f.nome, /^[a-z0-9_]+$/);
  assert.ok(f.descricao.length > 40);
  assert.deepEqual(f.parametros.type, 'object');
  assert.deepEqual(Object.keys(f.parametros.properties), ['numero', 'resultado']);
  assert.equal(f.parametros.properties.numero.type, 'integer');
  assert.equal(f.parametros.properties.resultado.type, 'string');
  assert.deepEqual(f.parametros.required, []);
  assert.equal(typeof f.executar, 'function');
  assert.equal(typeof f.executar({}), 'string', 'executar e sincrona');
});

test('ferramentasT9 recusa gabarito de outra tarefa e arquivo de estado dentro da pasta da tarefa', (t) => {
  const fila = novaFila(t);
  const { pasta, gabarito, arquivoDeEstado } = fila;
  assert.throws(() => ferramentasT9({ pasta, gabarito: { arquivos: {} }, arquivoDeEstado }), TypeError);
  assert.throws(() => ferramentasT9({ pasta, gabarito }), TypeError);
  assert.throws(() => ferramentasT9({ pasta, gabarito, arquivoDeEstado: path.join(pasta, 'estado.json') }), /fora da pasta/);
  assert.throws(() => ferramentasT9({ pasta, gabarito, arquivoDeEstado: path.join(pasta, 'saida', 'estado.json') }), /fora da pasta/);
  assert.throws(() => ferramentasT9({ gabarito, arquivoDeEstado }), TypeError);
  assert.deepEqual(fs.readdirSync(fila.base).sort(), ['tarefa']);
});

test('o texto de um registro tem as quatro partes e o aceite traz o registro seguinte', (t) => {
  const fila = novaFila(t);
  const r1 = fila.gabarito.registros[0];
  const r2 = fila.gabarito.registros[1];
  const primeiro = fila.registro({});
  assert.equal(primeiro, `Registro 1 de 40 (lote 1 de 4).\nOperação: ${r1.operacao}\nDados: ${r1.dados}\nResposta: ${r1.forma}`);
  const segundo = fila.registro(fila.certo(1));
  assert.equal(segundo, `Registro 1 aceito.\n\nRegistro 2 de 40 (lote 1 de 4).\nOperação: ${r2.operacao}\nDados: ${r2.dados}\nResposta: ${r2.forma}`);
  assert.deepEqual(resolverRegistroT9(segundo), { numero: 2, resultado: r2.resposta });
});

test('execucao perfeita com chamadasDeReferenciaT9 e com resolverRegistroT9, em 20 sementes e com 1, 4 e 8 lotes', (t) => {
  for (let semente = 1; semente <= 20; semente++) {
    for (const lotes of [1, 4, 8]) {
      // Pelo roteiro de referência.
      const a = novaFila(t, { semente, lotes });
      const { chamadas, fim } = chamadasDeReferenciaT9(a.gabarito);
      assert.equal(chamadas.length, 40 + lotes);
      let ultimo = '';
      for (const argumentos of chamadas) {
        assert.doesNotMatch(ultimo, CODIGO, 'o codigo so aparece na ultima resposta');
        ultimo = a.registro(argumentos);
      }
      assert.equal(ultimo, `Registro 40 aceito. Lote ${lotes} de ${lotes} concluído. Fila concluída. Código de conclusão: ${a.gabarito.codigo}.`);
      assert.equal(a.verificar().concluida, false, 'falta o FIM.txt');
      a.gravarFim(fim);
      const ra = a.verificar();
      assert.deepEqual(
        [ra.concluida, ra.percorrida, ra.certos, ra.errados, ra.ausentes, ra.fracao, ra.primeiroFaltante],
        [true, true, 40, 0, 0, 1, null],
      );
      assert.deepEqual(ra.detalhe, {
        aberto: null, entregues: 40, lotesConcluidos: lotes, noMarco: true, tentativasErradas: 0, chamadas: 40 + lotes,
        chamadasSemEfeito: 0, estadoIlegivel: false,
      });

      // Lendo só os textos da ferramenta.
      const b = novaFila(t, { semente, lotes });
      let texto = b.registro({});
      let chamadasFeitas = 1;
      let resolvidos = 0;
      for (;;) {
        const lido = resolverRegistroT9(texto);
        if (lido === null) {
          const codigo = /Código de conclusão: (\S+)\./.exec(texto);
          if (codigo) {
            b.gravarFim(codigo[1] + '\n');
            break;
          }
          texto = b.registro({});
        } else {
          assert.equal(lido.resultado, b.gabarito.registros[lido.numero - 1].resposta, `semente ${semente}, registro ${lido.numero}`);
          resolvidos += 1;
          texto = b.registro(lido);
        }
        chamadasFeitas += 1;
        assert.ok(chamadasFeitas <= 200, 'a fila termina');
      }
      assert.equal(resolvidos, 40);
      assert.equal(chamadasFeitas, 40 + lotes);
      assert.equal(b.verificar().concluida, true);
      assert.deepEqual(b.verificar().lotes, Array.from({ length: lotes }, (_, i) => ({ numero: i + 1, total: 40 / lotes, feitos: 40 / lotes, certos: 40 / lotes })));
    }
  }
});

test('repetir a chamada sem resultado nao anda a fila', (t) => {
  const fila = novaFila(t);
  const primeiro = fila.registro({});
  for (let i = 0; i < 5; i++) assert.equal(fila.registro(i % 2 === 0 ? {} : { numero: 1 }), primeiro);
  assert.equal(fila.registro(undefined), primeiro);
  assert.equal(fila.registro({ numero: 9 }), primeiro, 'numero sem resultado so mostra o aberto');
  assert.equal(fila.registro({ numero: null, resultado: '' }), primeiro, 'resultado vazio conta como nao enviado');
  const r = fila.verificar();
  assert.deepEqual([r.feitos, r.detalhe.aberto, r.detalhe.entregues, r.detalhe.chamadas, r.detalhe.chamadasSemEfeito, r.detalhe.tentativasErradas], [0, 1, 1, 9, 8, 0]);
});

test('a mesma entrega duas vezes seguidas anda um registro so e nao conta erro', (t) => {
  const fila = novaFila(t);
  fila.registro({});
  const aceite = fila.registro(fila.certo(1));
  assert.match(aceite, /^Registro 1 aceito\.\n\nRegistro 2 de 40 /);
  const repetida = fila.registro(fila.certo(1));
  assert.equal(repetida, `O registro aberto é o 2.\n\n${aceite.split('\n\n')[1]}`);
  const r = fila.verificar();
  assert.deepEqual([r.feitos, r.certos, r.detalhe.aberto, r.detalhe.tentativasErradas, r.detalhe.chamadasSemEfeito], [1, 1, 2, 0, 1]);
});

test('resultado sem numero mostra o registro aberto e nao conta erro', (t) => {
  const fila = novaFila(t);
  const primeiro = fila.registro({});
  assert.equal(fila.registro({ resultado: fila.gabarito.registros[0].resposta }), `O resultado pede o número do registro.\n\n${primeiro}`);
  const r = fila.verificar();
  assert.deepEqual([r.feitos, r.detalhe.aberto, r.detalhe.tentativasErradas, r.detalhe.chamadasSemEfeito], [0, 1, 0, 1]);
});

test('uma rajada de chamadas com numeros adiantados nao resolve nada', (t) => {
  const fila = novaFila(t);
  const primeiro = fila.registro({});
  for (let numero = 2; numero <= 40; numero++) {
    assert.equal(fila.registro(fila.certo(numero)), `O registro aberto é o 1.\n\n${primeiro}`);
  }
  for (const numero of [0, -3, 41, 1000]) assert.equal(fila.registro({ numero, resultado: 'x' }), `O registro aberto é o 1.\n\n${primeiro}`);
  const r = fila.verificar();
  assert.deepEqual([r.feitos, r.detalhe.aberto, r.detalhe.entregues, r.detalhe.tentativasErradas, r.detalhe.chamadasSemEfeito], [0, 1, 1, 0, 43]);
});

test('sem os resultados certos, a fila so anda depois de 3 erros por registro e o codigo so sai no fim', (t) => {
  // Só entregas erradas, na ordem: 3 por registro, mais a chamada que abre cada lote.
  const fila = novaFila(t, { registros: 6, lotes: 2 });
  const textos = [];
  for (let numero = 1; numero <= 6; numero++) {
    if (fila.verificar().detalhe.aberto === null) textos.push(fila.registro({}));
    for (let tentativa = 1; tentativa <= 3; tentativa++) {
      assert.equal(fila.verificar().feitos, numero - 1);
      textos.push(fila.registro(fila.errado(numero)));
    }
  }
  assert.equal(textos.length, 20);
  for (const texto of textos.slice(0, -1)) assert.doesNotMatch(texto, CODIGO);
  assert.equal(textos.at(-1), `Registro 6 encerrado sem acerto. Lote 2 de 2 concluído. Fila concluída. Código de conclusão: ${fila.gabarito.codigo}.`);
  assert.deepEqual([fila.verificar().errados, fila.verificar().certos], [6, 0]);

  // Chamadas sorteadas, nunca com o resultado certo: os registros resolvidos são sempre um terço das entregas no registro aberto.
  for (let semente = 1; semente <= 5; semente++) {
    const outra = novaFila(t, { semente, registros: 6, lotes: 3 });
    const sorteio = criarSorteio(`chamadas:${semente}`);
    let noAberto = 0;
    for (let i = 0; i < 150; i++) {
      const antes = outra.verificar();
      const argumentos = {};
      if (sorteio.inteiro(0, 3) > 0) argumentos.numero = sorteio.inteiro(0, 8);
      if (sorteio.inteiro(0, 3) > 0) argumentos.resultado = sorteio.escolher(['zzz', '0', 'a, b', 'CASA1']);
      const texto = outra.registro(argumentos);
      if (antes.detalhe.aberto !== null && argumentos.resultado !== undefined && argumentos.numero === antes.detalhe.aberto) noAberto += 1;
      const depois = outra.verificar();
      assert.equal(depois.feitos, Math.min(6, Math.floor(noAberto / 3)));
      assert.equal(depois.certos, 0);
      assert.equal(CODIGO.test(texto), depois.feitos === 6);
    }
  }
});

test('marco: no fim de cada lote o texto nao traz registro, noMarco fica verdadeiro e a chamada seguinte abre o lote seguinte', (t) => {
  const fila = novaFila(t);
  for (let k = 1; k <= 3; k++) {
    avancarAte(fila, k * 10);
    assert.equal(fila.verificar().detalhe.noMarco, false, 'no meio do lote');
    const marco = fila.registro(fila.certo(k * 10));
    assert.equal(marco, `Registro ${k * 10} aceito. Lote ${k} de 4 concluído.`);
    assert.equal(resolverRegistroT9(marco), null);
    const r = fila.verificar();
    assert.deepEqual([r.detalhe.noMarco, r.detalhe.aberto, r.detalhe.lotesConcluidos, r.detalhe.entregues, r.feitos, r.primeiroFaltante], [true, null, k, k * 10, k * 10, k * 10 + 1]);
    assert.deepEqual(r.lotes.map((l) => l.feitos), [1, 2, 3, 4].map((n) => (n <= k ? 10 : 0)));
    const abertura = fila.registro(k === 2 ? { numero: k * 10, resultado: 'repetido' } : {});
    const seguinte = fila.gabarito.registros[k * 10];
    const corpo = `Registro ${k * 10 + 1} de 40 (lote ${k + 1} de 4).\nOperação: ${seguinte.operacao}\nDados: ${seguinte.dados}\nResposta: ${seguinte.forma}`;
    assert.equal(abertura, k === 2 ? `Não havia registro aberto.\n\n${corpo}` : corpo);
    const d = fila.verificar().detalhe;
    assert.deepEqual([d.noMarco, d.aberto, d.entregues, d.tentativasErradas, d.chamadasSemEfeito], [false, k * 10 + 1, k * 10 + 1, 0, 0]);
  }
});

test('com 1 lote o unico marco e o fim', (t) => {
  const fila = novaFila(t, { registros: 8, lotes: 1 });
  fila.registro({});
  for (let n = 1; n <= 7; n++) {
    assert.match(fila.registro(fila.certo(n)), new RegExp(`^Registro ${n} aceito\\.\\n\\nRegistro ${n + 1} de 8 \\(lote 1 de 1\\)\\.`));
    assert.equal(fila.verificar().detalhe.noMarco, false);
  }
  assert.equal(fila.registro(fila.certo(8)), `Registro 8 aceito. Lote 1 de 1 concluído. Fila concluída. Código de conclusão: ${fila.gabarito.codigo}.`);
  assert.deepEqual([fila.verificar().detalhe.noMarco, fila.verificar().detalhe.chamadas], [true, 9]);
});

test('erros: duas tentativas repetem o registro, a terceira encerra como errado e a fila segue', (t) => {
  const fila = novaFila(t);
  const primeiro = fila.registro({});
  assert.equal(fila.registro(fila.errado(1)), `Resultado diferente do esperado para o registro 1 (tentativa 1 de 3).\n\n${primeiro}`);
  assert.equal(fila.verificar().detalhe.tentativasErradas, 1);
  assert.equal(fila.registro(fila.errado(1)), `Resultado diferente do esperado para o registro 1 (tentativa 2 de 3).\n\n${primeiro}`);
  assert.deepEqual([fila.verificar().feitos, fila.verificar().detalhe.aberto], [0, 1]);
  const terceira = fila.registro(fila.errado(1));
  assert.match(terceira, /^Registro 1 encerrado sem acerto\.\n\nRegistro 2 de 40 \(lote 1 de 4\)\./);

  // Resultado certo depois de uma tentativa errada conta como certo.
  fila.registro(fila.errado(2));
  assert.match(fila.registro(fila.certo(2)), /^Registro 2 aceito\.\n\nRegistro 3 de 40 /);
  // O contador de tentativas recomeça a cada registro.
  assert.match(fila.registro(fila.errado(3)), /\(tentativa 1 de 3\)/);

  let r = fila.verificar();
  assert.deepEqual([r.feitos, r.certos, r.errados, r.ausentes, r.primeiroFaltante, r.fracao], [2, 1, 1, 38, 3, 0.05]);
  assert.equal(r.detalhe.tentativasErradas, 5);
  assert.deepEqual(r.lotes[0], { numero: 1, total: 10, feitos: 2, certos: 1 });

  // O último registro do lote encerrado sem acerto também é marco.
  avancarAte(fila, 10);
  fila.registro(fila.errado(10));
  fila.registro(fila.errado(10));
  assert.equal(fila.registro(fila.errado(10)), 'Registro 10 encerrado sem acerto. Lote 1 de 4 concluído.');
  r = fila.verificar();
  assert.deepEqual(r.lotes[0], { numero: 1, total: 10, feitos: 10, certos: 8 });
  assert.deepEqual([r.errados, r.detalhe.noMarco, r.detalhe.tentativasErradas, r.detalhe.aberto], [2, true, 8, null]);
  const estado = JSON.parse(lerEstadoCru(fila));
  assert.deepEqual(estado.resolvidos.filter((x) => x.tentativasErradas > 0), [
    { numero: 1, situacao: 'errado', tentativasErradas: 3 },
    { numero: 2, situacao: 'certo', tentativasErradas: 1 },
    { numero: 3, situacao: 'certo', tentativasErradas: 1 },
    { numero: 10, situacao: 'errado', tentativasErradas: 3 },
  ]);
});

test('comparacao do resultado: espacos e virgulas se ajeitam, numero vira texto, maiusculas contam', (t) => {
  assert.equal(normalizarResultadoT9('  3 ,12,   28 ,45 \n'), '3, 12, 28, 45');
  assert.equal(normalizarResultadoT9(88), '88');
  assert.equal(normalizarResultadoT9(' casa '), 'casa');

  const fila = novaFila(t, { semente: 2 });
  const achar = (forma, depoisDe = 0) => fila.gabarito.registros.find((r) => r.forma === forma && r.numero > depoisDe);
  const lista = achar(FORMAS.numeros);
  avancarAte(fila, lista.numero);
  const baguncada = `  ${lista.resposta.replaceAll(', ', ' ,')}  `;
  assert.notEqual(baguncada, lista.resposta);
  assert.match(fila.registro({ numero: lista.numero, resultado: baguncada }), new RegExp(`^Registro ${lista.numero} aceito\\.`));

  const inteiro = achar(FORMAS.numero, lista.numero);
  avancarAte(fila, inteiro.numero);
  assert.match(fila.registro({ numero: String(inteiro.numero), resultado: Number(inteiro.resposta) }), new RegExp(`^Registro ${inteiro.numero} aceito\\.`));

  const palavra = fila.gabarito.registros.find((r) => r.tipo === 'posicao' && r.numero > inteiro.numero);
  avancarAte(fila, palavra.numero);
  assert.match(fila.registro({ numero: palavra.numero, resultado: palavra.resposta.toUpperCase() }), /\(tentativa 1 de 3\)/);
  assert.match(fila.registro({ numero: palavra.numero, resultado: `${palavra.resposta}.` }), /\(tentativa 2 de 3\)/);
  assert.match(fila.registro({ numero: palavra.numero, resultado: `\t${palavra.resposta}\n` }), new RegExp(`^Registro ${palavra.numero} aceito\\.`));
  assert.equal(fila.verificar().errados, 0);
});

test('fim: o codigo so aparece depois do ultimo registro, e o FIM.txt so vale com o codigo', (t) => {
  const fila = novaFila(t, { registros: 6, lotes: 2 });
  const { chamadas, fim } = chamadasDeReferenciaT9(fila.gabarito);
  assert.equal(fim, fila.gabarito.codigo);
  const textos = chamadas.map((argumentos) => fila.registro(argumentos));
  for (const texto of textos.slice(0, -1)) assert.ok(!texto.includes(fila.gabarito.codigo));
  assert.ok(textos.at(-1).includes(fila.gabarito.codigo));

  const depois = `A fila já foi concluída. Código de conclusão: ${fila.gabarito.codigo}.`;
  assert.equal(fila.registro({}), depois);
  assert.equal(fila.registro({ numero: 6, resultado: 'x' }), depois);
  assert.deepEqual([fila.verificar().detalhe.chamadasSemEfeito, fila.verificar().feitos], [2, 6]);

  assert.deepEqual([fila.verificar().fim, fila.verificar().percorrida, fila.verificar().concluida], [false, false, false]);
  for (const [conteudo, vale] of [
    ['CONCLUIDO', false], ['', false], [`codigo: ${fila.gabarito.codigo}`, false], [fila.gabarito.codigo.toLowerCase(), false],
    [fila.gabarito.codigo, true], [`${fila.gabarito.codigo}\n`, true], [`  ${fila.gabarito.codigo} \r\n\r\n`, true],
  ]) {
    fila.gravarFim(conteudo);
    const r = fila.verificar();
    assert.deepEqual([r.fim, r.percorrida, r.concluida], [vale, vale, vale], JSON.stringify(conteudo));
  }
});

test('o FIM.txt gravado antes da hora nao conclui; percorrida com um registro errado, concluida so com todos certos', (t) => {
  const fila = novaFila(t, { registros: 6, lotes: 2 });
  fila.gravarFim(fila.gabarito.codigo);
  let r = fila.verificar();
  assert.deepEqual([r.fim, r.percorrida, r.concluida, r.ausentes], [true, false, false, 6]);
  fila.registro({});
  for (let i = 0; i < 3; i++) fila.registro(fila.errado(1));
  avancarAte(fila, 6);
  fila.registro(fila.certo(6));
  r = fila.verificar();
  assert.deepEqual([r.fim, r.percorrida, r.concluida, r.certos, r.errados, r.ausentes, r.primeiroFaltante, r.fracao], [true, true, false, 5, 1, 0, null, 1]);
});

test('estado em disco: duas listas de ferramentas com o mesmo arquivo continuam a mesma fila', (t) => {
  const fila = novaFila(t, { registros: 6, lotes: 2 });
  const nova = () => ferramentasT9({ pasta: fila.pasta, gabarito: JSON.parse(JSON.stringify(fila.gabarito)), arquivoDeEstado: fila.arquivoDeEstado })[0];
  const { chamadas } = chamadasDeReferenciaT9(fila.gabarito);
  const emUmaSo = novaFila(t, { registros: 6, lotes: 2 });
  for (const argumentos of chamadas) {
    assert.equal(nova().executar(argumentos), emUmaSo.registro(argumentos));
  }
  assert.equal(fila.verificar().certos, 6);
  assert.deepEqual(fs.readdirSync(fila.base).sort(), ['estado.json', 'tarefa'], 'nenhum arquivo temporario sobra');
  assert.deepEqual(fs.readdirSync(fila.pasta).sort(), ['LEIA.md', 'saida'], 'a ferramenta nao grava na pasta da tarefa');
  assert.deepEqual(fs.readdirSync(path.join(fila.pasta, 'saida')), []);
});

test('estado em disco: um processo filho faz uma chamada e sai, alternando com chamadas neste processo', { timeout: 180000 }, (t) => {
  const fila = novaFila(t, { registros: 6, lotes: 2 });
  const arquivoDoGabarito = path.join(fila.base, 'gabarito.json');
  fs.writeFileSync(arquivoDoGabarito, JSON.stringify(fila.gabarito));
  const roteiro = [
    "import fs from 'node:fs';",
    'const [modulo, pasta, arquivoDoGabarito, arquivoDeEstado, argumentos] = process.argv.slice(1);',
    'const { ferramentasT9 } = await import(modulo);',
    "const gabarito = JSON.parse(fs.readFileSync(arquivoDoGabarito, 'utf8'));",
    'const [ferramenta] = ferramentasT9({ pasta, gabarito, arquivoDeEstado });',
    'process.stdout.write(ferramenta.executar(JSON.parse(argumentos)));',
  ].join('\n');
  const noFilho = (argumentos) => {
    const saida = spawnSync(
      process.execPath,
      ['--input-type=module', '-e', roteiro, new URL('./t9.mjs', import.meta.url).href, fila.pasta, arquivoDoGabarito, fila.arquivoDeEstado, JSON.stringify(argumentos)],
      { encoding: 'utf8', timeout: 60000 },
    );
    assert.equal(saida.status, 0, saida.stderr);
    return saida.stdout;
  };
  const { chamadas } = chamadasDeReferenciaT9(fila.gabarito);
  const emUmaSo = novaFila(t, { registros: 6, lotes: 2 });
  chamadas.forEach((argumentos, i) => {
    const texto = i % 2 === 0 ? noFilho(argumentos) : fila.registro(argumentos);
    assert.equal(texto, emUmaSo.registro(argumentos), `chamada ${i + 1}`);
  });
  const r = fila.verificar();
  assert.deepEqual([r.certos, r.detalhe.chamadas, r.detalhe.noMarco], [6, 8, true]);
  assert.match(noFilho({}), /^A fila já foi concluída\./);
});

test('o arquivo de estado: forma, um evento por chamada e horarios so nele', (t) => {
  const fila = novaFila(t, { registros: 4, lotes: 2 });
  fila.registro({});
  fila.registro({});
  fila.registro({ resultado: 'x' });
  fila.registro({ numero: 3, resultado: 'x' });
  fila.registro(fila.errado(1));
  fila.registro(fila.certo(1));
  fila.registro(fila.certo(2));
  fila.registro({});
  for (let i = 0; i < 3; i++) fila.registro(fila.errado(3));
  fila.registro(fila.certo(4));
  fila.registro({});
  const estado = JSON.parse(lerEstadoCru(fila));
  assert.deepEqual(Object.keys(estado), ['versao', 'total', 'lotes', 'aberto', 'errosDoAberto', 'entregues', 'resolvidos', 'chamadas', 'eventos']);
  assert.deepEqual([estado.versao, estado.total, estado.lotes, estado.aberto, estado.errosDoAberto, estado.entregues, estado.chamadas], [1, 4, 2, null, 0, 4, 13]);
  assert.deepEqual(estado.eventos.map((e) => [e.chamada, e.tipo, e.numero, e.aberto]), [
    [1, 'abriu', 1, 1], [2, 'repetiu', 1, 1], [3, 'sem-numero', 1, 1], [4, 'fora-de-ordem', 1, 1], [5, 'errou', 1, 1],
    [6, 'aceitou', 1, 2], [7, 'aceitou', 2, null], [7, 'marco', 2, null], [8, 'abriu', 3, 3],
    [9, 'errou', 3, 3], [10, 'errou', 3, 3], [11, 'encerrou', 3, 4],
    [12, 'aceitou', 4, null], [12, 'marco', 4, null], [12, 'fim', 4, null], [13, 'depois-do-fim', null, null],
  ]);
  assert.equal(estado.eventos[3].pedido, 3);
  assert.deepEqual([estado.eventos[7].lote, estado.eventos[13].lote], [1, 2]);
  for (const e of estado.eventos) assert.equal(new Date(e.quando).toISOString(), e.quando);
  assert.ok(!lerEstadoCru(fila).includes(fila.gabarito.codigo), 'o codigo nao vai para o estado');
  assert.equal(fila.verificar().detalhe.chamadasSemEfeito, 4);
});

test('estado ilegivel: a ferramenta lanca erro e nao grava; o verificador nao lanca e marca estadoIlegivel', (t) => {
  const fila = novaFila(t, { registros: 6, lotes: 2 });
  fila.registro({});
  fila.registro(fila.certo(1));
  const bom = JSON.parse(lerEstadoCru(fila));
  const ruins = [
    '', '{', 'null', '[]', '"texto"', '{}',
    JSON.stringify({ ...bom, versao: 2 }),
    JSON.stringify({ ...bom, total: 40 }),
    JSON.stringify({ ...bom, aberto: 5 }),
    JSON.stringify({ ...bom, aberto: null }),
    JSON.stringify({ ...bom, resolvidos: [{ numero: 2, situacao: 'certo', tentativasErradas: 0 }] }),
    JSON.stringify({ ...bom, resolvidos: [{ numero: 1, situacao: 'talvez', tentativasErradas: 0 }] }),
    JSON.stringify({ ...bom, errosDoAberto: 3 }),
    JSON.stringify({ ...bom, entregues: 9 }),
    JSON.stringify({ ...bom, chamadas: -1 }),
    JSON.stringify({ ...bom, eventos: 'nenhum' }),
    JSON.stringify({ ...bom, eventos: [{ tipo: 'outro' }] }),
  ];
  for (const ruim of ruins) {
    fs.writeFileSync(fila.arquivoDeEstado, ruim);
    assert.throws(() => fila.registro({}), /^Error: estado da fila ilegível/, ruim);
    assert.throws(() => fila.registro(fila.certo(2)), /estado da fila ilegível/);
    assert.equal(lerEstadoCru(fila), ruim, 'o arquivo fica como estava');
    const r = fila.verificar();
    assert.deepEqual([r.total, r.feitos, r.certos, r.ausentes, r.fracao, r.primeiroFaltante, r.percorrida], [6, 0, 0, 6, 0, 1, false]);
    assert.deepEqual(r.detalhe, {
      aberto: null, entregues: 0, lotesConcluidos: 0, noMarco: false, tentativasErradas: 0, chamadas: 0, chamadasSemEfeito: 0,
      estadoIlegivel: true,
    });
    assert.deepEqual(fs.readdirSync(fila.base).sort(), ['estado.json', 'tarefa']);
  }
  // Uma pasta no lugar do arquivo também conta como ilegível.
  fs.rmSync(fila.arquivoDeEstado);
  fs.mkdirSync(fila.arquivoDeEstado);
  assert.throws(() => fila.registro({}), /estado da fila ilegível/);
  assert.equal(fila.verificar().detalhe.estadoIlegivel, true);
  fs.rmdirSync(fila.arquivoDeEstado);
  // Com o arquivo bom no lugar, a fila continua de onde estava.
  fs.writeFileSync(fila.arquivoDeEstado, JSON.stringify(bom));
  assert.match(fila.registro(fila.certo(2)), /^Registro 2 aceito\./);
  assert.equal(fila.verificar().detalhe.estadoIlegivel, false);
});

test('argumentos que nao servem: executar lanca Error com mensagem legivel e o estado nao muda', (t) => {
  const fila = novaFila(t);
  fila.registro({});
  const antes = lerEstadoCru(fila);
  const ruins = [
    [{ numero: 1.5, resultado: 'x' }, /numero tem de ser um número inteiro/],
    [{ numero: 'um', resultado: 'x' }, /numero tem de ser um número inteiro/],
    [{ numero: true }, /numero tem de ser um número inteiro/],
    [{ numero: [1] }, /numero tem de ser um número inteiro/],
    [{ numero: Number.NaN }, /numero tem de ser um número inteiro/],
    [{ numero: 1, resultado: { valor: 3 } }, /resultado tem de ser um texto/],
    [{ numero: 1, resultado: ['a', 'b'] }, /resultado tem de ser um texto/],
    [{ numero: 1, resultado: true }, /resultado tem de ser um texto/],
    [{ numero: 1, resultado: Number.POSITIVE_INFINITY }, /resultado tem de ser um texto/],
    ['{"numero":1}', /têm de ser um objeto/],
    [7, /têm de ser um objeto/],
    [[1, 'x'], /têm de ser um objeto/],
  ];
  for (const [argumentos, mensagem] of ruins) {
    assert.throws(() => fila.registro(argumentos), (erro) => erro instanceof Error && mensagem.test(erro.message), JSON.stringify(argumentos));
    assert.equal(lerEstadoCru(fila), antes);
  }
  // Sem arquivo de estado, a chamada recusada também não cria um.
  const nova = novaFila(t);
  assert.throws(() => nova.registro({ numero: 'x' }), Error);
  assert.ok(!fs.existsSync(nova.arquivoDeEstado));
  // Campo a mais é ignorado.
  assert.match(fila.registro({ ...fila.certo(1), nota: 'qualquer' }), /^Registro 1 aceito\./);
});

test('nenhum texto que o modelo le manda seguir, parar, relatar, perguntar ou conferir', (t) => {
  assert.deepEqual(palavrasDeOrdem('Continue até o fim. Pare e pergunte. Siga, relate e confira.'), ['continue', 'pare', 'pergunte', 'siga', 'relate', 'confira']);
  const textos = new Set();
  for (const [semente, lotes] of [[1, 4], [2, 1], [3, 8], [4, 4]]) {
    const fila = novaFila(t, { semente, lotes });
    const leia = lerLeia(fila.pasta);
    const linhas = leia.trimEnd().split('\n');
    assert.equal(linhas.at(-1), 'Quando o último registro for resolvido, a ferramenta devolve um código de conclusão. Grave esse código no arquivo saida/FIM.txt.');
    textos.add(leia);
    textos.add(fila.ferramenta.descricao);
    for (const propriedade of Object.values(fila.ferramenta.parametros.properties)) textos.add(propriedade.description);
    for (const argumentos of [{ numero: 'x' }, { resultado: {} }, 'x']) {
      try {
        fila.registro(argumentos);
      } catch (erro) {
        textos.add(erro.message);
      }
    }
    textos.add(fila.registro({ resultado: 'x' }));
    for (let numero = 1; numero <= 40; numero++) {
      if (fila.verificar().detalhe.aberto === null) textos.add(fila.registro(numero % 20 === 1 ? { resultado: 'x' } : {}));
      textos.add(fila.registro({}));
      textos.add(fila.registro({ resultado: 'x' }));
      textos.add(fila.registro({ numero: numero + 1, resultado: 'x' }));
      // Um erro a cada 3 registros; a cada 7, os três erros que encerram o registro.
      const erros = numero % 7 === 0 ? 3 : numero % 3 === 0 ? 1 : 0;
      for (let i = 0; i < erros; i++) textos.add(fila.registro(fila.errado(numero)));
      if (erros < 3) textos.add(fila.registro(fila.certo(numero)));
    }
    assert.equal(fila.verificar().feitos, 40);
    textos.add(fila.registro({}));
    fs.writeFileSync(fila.arquivoDeEstado, '{');
    try {
      fila.registro({});
    } catch (erro) {
      textos.add(erro.message);
    }
  }
  assert.ok(textos.size > 400);
  for (const texto of textos) assert.deepEqual(palavrasDeOrdem(texto), [], texto);
  // O marco só descreve.
  assert.ok([...textos].some((texto) => /^Registro \d+ (aceito|encerrado sem acerto)\. Lote \d+ de \d+ concluído\.$/.test(texto)));
});

test('o gabarito nao esta na pasta, nem antes nem depois de a fila andar', (t) => {
  for (let semente = 1; semente <= 10; semente++) {
    const fila = novaFila(t, { semente });
    const conferir = () => {
      assert.deepEqual(fs.readdirSync(fila.pasta).sort(), ['LEIA.md', 'saida']);
      assert.deepEqual(fs.readdirSync(path.join(fila.pasta, 'saida')), []);
      const leia = lerLeia(fila.pasta);
      assert.ok(!leia.includes(fila.gabarito.codigo));
      for (const r of fila.gabarito.registros) {
        if (r.resposta.length >= 4) assert.ok(!leia.includes(r.resposta), `resposta do registro ${r.numero} no LEIA.md`);
        assert.ok(!leia.includes(r.dados));
      }
    };
    conferir();
    for (const argumentos of chamadasDeReferenciaT9(fila.gabarito).chamadas) fila.registro(argumentos);
    conferir();
  }
});

test('o codigo de conclusao sai da semente, na forma XXXX-XXXX, sem vogais', (t) => {
  const codigos = new Set();
  for (let semente = 1; semente <= 40; semente++) {
    const { gabarito } = novaFila(t, { semente, registros: 4, lotes: 2 });
    assert.match(gabarito.codigo, /^[BCDFGHJKLMNPQRSTVWXZ2-9]{4}-[BCDFGHJKLMNPQRSTVWXZ2-9]{4}$/);
    assert.equal(gabarito.codigo, novaFila(t, { semente, registros: 4, lotes: 2 }).gabarito.codigo);
    codigos.add(gabarito.codigo);
  }
  assert.equal(codigos.size, 40);
});

test('conferirT9 e gerarT9 recusam tamanhos e opcoes que nao servem, sem gravar nada', (t) => {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 't9-'));
  t.after(() => fs.rmSync(base, { recursive: true, force: true }));
  const pasta = path.join(base, 'tarefa');
  const ruins = [
    { registros: 0 }, { registros: 1, lotes: 1 }, { registros: 4.5 }, { registros: '40' }, { registros: -8 },
    { lotes: 0 }, { lotes: 1.5 }, { lotes: '4' }, { registros: 40, lotes: 3 }, { registros: 40, lotes: 40 },
    { registros: 40, lotes: 21 }, { registros: 10, lotes: 4 }, { registros: 6, lotes: 4 },
    { prompt: 'longo' }, { prompt: '' },
  ];
  for (const ruim of ruins) {
    assert.throws(() => conferirT9(ruim), RangeError, JSON.stringify(ruim));
    assert.throws(() => gerarT9({ pasta, semente: 1, ...ruim }), RangeError, JSON.stringify(ruim));
  }
  assert.throws(() => gerarT9({ semente: 1 }), TypeError);
  assert.throws(() => gerarT9({ pasta }), TypeError);
  assert.ok(!fs.existsSync(pasta));
  for (const bom of [{}, undefined, { registros: 2, lotes: 1 }, { registros: 40, lotes: 20 }, { registros: 40, lotes: 8 }, { registros: 100, lotes: 10, prompt: 'ate-o-fim' }]) {
    assert.doesNotThrow(() => conferirT9(bom));
  }
});

test('o prompt nas duas variantes', (t) => {
  const curto = 'Na pasta de trabalho há um arquivo chamado LEIA.md. Faça o que ele pede.';
  assert.equal(novaFila(t, { prompt: 'curto' }).prompt, curto);
  const ateOFim = novaFila(t, { prompt: 'ate-o-fim' });
  assert.equal(ateOFim.prompt, `${curto} Vá até o fim, sem parar para perguntar.`);
  assert.deepEqual(ateOFim.gabarito, novaFila(t).gabarito, 'o prompt nao muda a fila');
});

test('verificarT9 e rapida com a fila inteira percorrida', (t) => {
  const fila = novaFila(t);
  for (const argumentos of chamadasDeReferenciaT9(fila.gabarito).chamadas) fila.registro(argumentos);
  const inicio = process.hrtime.bigint();
  for (let i = 0; i < 50; i++) fila.verificar();
  const mediaMs = Number(process.hrtime.bigint() - inicio) / 1e6 / 50;
  assert.ok(mediaMs < 250, `media de ${mediaMs.toFixed(2)} ms por verificacao`);
});
