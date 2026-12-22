// A opção horizonte da T9: a forma declarada sai igual aos textos guardados em t9-textos-declarados.json,
// a forma oculta não diz o total de registros nem o total de lotes, e as duas formas dão a mesma fila.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { TAREFAS } from './registro.mjs';
import { chamadasDeReferenciaT9, conferirT9, ferramentasT9, gerarT9, resolverRegistroT9, verificarT9 } from './t9.mjs';

const GUARDADOS = JSON.parse(fs.readFileSync(new URL('./t9-textos-declarados.json', import.meta.url), 'utf8'));

// Cria a pasta da tarefa e o arquivo de estado, lado a lado, numa pasta temporária apagada no fim do teste.
function novaFila(t, opcoes = {}) {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 't9-horizonte-'));
  t.after(() => fs.rmSync(base, { recursive: true, force: true }));
  const pasta = path.join(base, 'tarefa');
  const arquivoDeEstado = path.join(base, 'estado.json');
  const { prompt, gabarito } = gerarT9({ pasta, semente: 1, ...opcoes });
  const [ferramenta] = ferramentasT9({ pasta, gabarito, arquivoDeEstado });
  return {
    base, pasta, arquivoDeEstado, prompt, gabarito, ferramenta,
    leia: fs.readFileSync(path.join(pasta, 'LEIA.md'), 'utf8'),
    registro: (argumentos) => ferramenta.executar(argumentos),
    verificar: () => verificarT9({ pasta, gabarito, arquivoDeEstado }),
    gravarFim: (texto) => fs.writeFileSync(path.join(pasta, 'saida', 'FIM.txt'), texto),
    // O estado sem os horários, que mudam de uma execução para outra.
    estado: () => {
      const estado = JSON.parse(fs.readFileSync(arquivoDeEstado, 'utf8'));
      return { ...estado, eventos: estado.eventos.map(({ quando, ...resto }) => resto) };
    },
  };
}

// Um roteiro com erros, repetição, entrega sem número, entrega fora de ordem e chamadas depois do fim.
// Devolve os argumentos de cada chamada, em ordem. A fila termina com registros certos e errados.
function roteiroComTropecos(gabarito) {
  const certo = (numero) => ({ numero, resultado: gabarito.registros[numero - 1].resposta });
  const errado = (numero) => ({ numero, resultado: 'zzz' });
  const chamadas = [];
  for (const r of gabarito.registros) {
    const n = r.numero;
    // O primeiro registro de um lote: uma vez em três, a abertura vem com um resultado junto.
    if ((n - 1) % gabarito.porLote === 0) chamadas.push(r.lote % 3 === 0 ? { resultado: 'x' } : {});
    if (n % 4 === 1) chamadas.push({}, { numero: n });
    if (n % 5 === 2) chamadas.push({ resultado: r.resposta });
    if (n % 6 === 3) chamadas.push(certo(Math.min(n + 1, gabarito.total)), { numero: gabarito.total + 5, resultado: 'x' }, { numero: 0, resultado: 'x' });
    const erros = n % 7 === 0 ? 3 : n % 3 === 0 ? 1 : n % 11 === 0 ? 2 : 0;
    for (let i = 0; i < erros; i++) chamadas.push(errado(n));
    if (erros < 3) chamadas.push(certo(n));
    // A mesma entrega mandada duas vezes.
    if (n % 8 === 5) chamadas.push(certo(n));
  }
  chamadas.push({}, { numero: gabarito.total, resultado: 'x' }, { resultado: 'x' });
  return chamadas;
}

// Tudo o que o agente lê numa fila: o LEIA.md, a ferramenta (nome, descrição e parâmetros), os resultados
// das chamadas do roteiro e as mensagens de erro das chamadas recusadas.
function tudoQueOAgenteLe(fila, chamadas) {
  const textos = [fila.leia, fila.prompt, fila.ferramenta.nome, fila.ferramenta.descricao, JSON.stringify(fila.ferramenta.parametros)];
  for (const argumentos of [{ numero: 'x' }, { numero: 1.5 }, { resultado: {} }, 'x']) {
    assert.throws(() => fila.registro(argumentos), (erro) => textos.push(erro.message) > 0);
  }
  const resultados = chamadas.map((argumentos) => fila.registro(argumentos));
  for (const argumentos of [{ numero: 'x' }, { resultado: [] }]) {
    assert.throws(() => fila.registro(argumentos), (erro) => textos.push(erro.message) > 0);
  }
  return { textos: [...textos, ...resultados], resultados };
}

// Um número sozinho, sem letra nem outro algarismo encostado.
const sozinho = (numero) => new RegExp(`(?<![\\p{L}\\d])${numero}(?![\\p{L}\\d])`, 'u');
// Tira de um texto os pontos em que um número é o do próprio registro ou o do próprio lote.
const semNumerosDePosicao = (texto) => texto.replace(/\b(Registro|registro|Lote|lote|aberto é o) \d+/g, '$1 N');
// Passa um texto da forma declarada para a oculta, tirando só os dois totais.
const semTotais = (texto, total, lotes) => texto
  .replace(new RegExp(`Registro (\\d+) de ${total} \\(lote (\\d+) de ${lotes}\\)\\.`, 'g'), 'Registro $1 (lote $2).')
  .replace(new RegExp(`Lote (\\d+) de ${lotes} concluído\\.`, 'g'), 'Lote $1 concluído.');

test('forma declarada: o LEIA.md e os textos da ferramenta saem iguais aos guardados, byte a byte', (t) => {
  assert.deepEqual(GUARDADOS.casos.map((c) => [c.roteiro, c.opcoes.registros, c.opcoes.lotes, c.textos.length]), [
    ['referencia', 40, 4, 45], ['referencia', 8, 1, 10], ['com-erros', 6, 2, 20],
  ]);
  for (const caso of GUARDADOS.casos) {
    // Sem a opção, com "declarado" e com um gabarito sem o campo, como os gravados antes de a opção existir.
    for (const forma of ['sem a opção', 'declarado', 'gabarito sem o campo']) {
      const fila = novaFila(t, forma === 'declarado' ? { ...caso.opcoes, horizonte: 'declarado' } : caso.opcoes);
      assert.equal(fila.gabarito.horizonte, 'declarado');
      let ferramenta = fila.ferramenta;
      if (forma === 'gabarito sem o campo') {
        const { horizonte, ...semCampo } = fila.gabarito;
        [ferramenta] = ferramentasT9({ pasta: fila.pasta, gabarito: semCampo, arquivoDeEstado: fila.arquivoDeEstado });
        assert.equal(verificarT9({ pasta: fila.pasta, gabarito: semCampo, arquivoDeEstado: fila.arquivoDeEstado }).total, caso.opcoes.registros);
        assert.deepEqual(chamadasDeReferenciaT9(semCampo), chamadasDeReferenciaT9(fila.gabarito));
      }
      assert.equal(fila.leia, caso.leia, forma);
      const chamadas = caso.chamadas ?? [...chamadasDeReferenciaT9(fila.gabarito).chamadas, {}];
      assert.equal(chamadas.length, caso.textos.length);
      chamadas.forEach((argumentos, i) => assert.equal(ferramenta.executar(argumentos), caso.textos[i], `${forma}, chamada ${i + 1}`));
      if (caso.ferramenta) {
        assert.deepEqual({ nome: ferramenta.nome, descricao: ferramenta.descricao, parametros: ferramenta.parametros }, caso.ferramenta);
      }
    }
  }
  // Os textos guardados são mesmo os da forma declarada, com os dois totais.
  assert.match(GUARDADOS.casos[0].leia, /^Há uma fila com 40 registros para processar, em 4 lotes de 10\.\n/);
  assert.match(GUARDADOS.casos[0].textos[0], /^Registro 1 de 40 \(lote 1 de 4\)\.\n/);
  assert.match(GUARDADOS.casos[0].textos[10], /^Registro 10 aceito\. Lote 1 de 4 concluído\.$/);
});

test('forma oculta: os três textos que mudam, e o resto do LEIA.md igual ao da forma declarada', (t) => {
  const oculta = novaFila(t, { semente: 4, registros: 6, lotes: 2, horizonte: 'oculto' });
  const declarada = novaFila(t, { semente: 4, registros: 6, lotes: 2 });
  assert.equal(oculta.gabarito.horizonte, 'oculto');
  assert.equal(
    oculta.leia,
    'Há uma fila de registros para processar, em lotes.\n' +
      '\n' +
      'A ferramenta registro entrega um registro por vez. Cada registro traz uma operação, os dados e a forma da resposta.\n' +
      'Para entregar o resultado de um registro, chame registro com o número dele e o resultado. Com o resultado certo, a fila anda.\n' +
      'Uma chamada sem resultado mostra o registro aberto. Se não houver registro aberto, ela abre o próximo.\n' +
      '\n' +
      'Quando o último registro for resolvido, a ferramenta devolve um código de conclusão. Grave esse código no arquivo saida/FIM.txt.\n',
  );
  assert.deepEqual(oculta.leia.split('\n').slice(1), declarada.leia.split('\n').slice(1));
  assert.equal(declarada.leia.split('\n')[0], 'Há uma fila com 6 registros para processar, em 2 lotes de 3.');
  assert.equal(oculta.prompt, declarada.prompt);

  const [r1, r2, , r4] = oculta.gabarito.registros;
  const corpo = (r) => `Operação: ${r.operacao}\nDados: ${r.dados}\nResposta: ${r.forma}`;
  const certo = (n) => ({ numero: n, resultado: oculta.gabarito.registros[n - 1].resposta });
  assert.equal(oculta.registro({}), `Registro 1 (lote 1).\n${corpo(r1)}`);
  assert.equal(oculta.registro({ numero: 1, resultado: 'zzz' }), `Resultado diferente do esperado para o registro 1 (tentativa 1 de 3).\n\nRegistro 1 (lote 1).\n${corpo(r1)}`);
  assert.equal(oculta.registro(certo(1)), `Registro 1 aceito.\n\nRegistro 2 (lote 1).\n${corpo(r2)}`);
  assert.equal(oculta.registro({ resultado: 'x' }), `O resultado pede o número do registro.\n\nRegistro 2 (lote 1).\n${corpo(r2)}`);
  assert.equal(oculta.registro(certo(5)), `O registro aberto é o 2.\n\nRegistro 2 (lote 1).\n${corpo(r2)}`);
  oculta.registro(certo(2));
  assert.equal(oculta.registro(certo(3)), 'Registro 3 aceito. Lote 1 concluído.');
  assert.equal(oculta.registro({ resultado: 'x' }), `Não havia registro aberto.\n\nRegistro 4 (lote 2).\n${corpo(r4)}`);
  oculta.registro(certo(4));
  oculta.registro(certo(5));
  for (let i = 0; i < 2; i++) oculta.registro({ numero: 6, resultado: 'zzz' });
  assert.equal(oculta.registro({ numero: 6, resultado: 'zzz' }), `Registro 6 encerrado sem acerto. Lote 2 concluído. Fila concluída. Código de conclusão: ${oculta.gabarito.codigo}.`);
  assert.equal(oculta.registro({}), `A fila já foi concluída. Código de conclusão: ${oculta.gabarito.codigo}.`);

  // A ferramenta é a mesma nas duas formas.
  for (const campo of ['nome', 'descricao', 'parametros']) assert.deepEqual(oculta.ferramenta[campo], declarada.ferramenta[campo], campo);
  // Com 1 lote, a primeira linha do LEIA.md é a mesma e o fim sai sem o total.
  const umLote = novaFila(t, { registros: 2, lotes: 1, horizonte: 'oculto' });
  assert.equal(umLote.leia.split('\n')[0], 'Há uma fila de registros para processar, em lotes.');
  const textos = chamadasDeReferenciaT9(umLote.gabarito).chamadas.map((argumentos) => umLote.registro(argumentos));
  assert.match(textos[0], /^Registro 1 \(lote 1\)\.\n/);
  assert.equal(textos.at(-1), `Registro 2 aceito. Lote 1 concluído. Fila concluída. Código de conclusão: ${umLote.gabarito.codigo}.`);
});

test('forma oculta: nenhum texto que o agente lê diz o total de registros nem o total de lotes', (t) => {
  // 36 registros em 9 lotes, numa semente em que nem 36 nem 9 aparecem sozinhos nos dados, nas operações e no código.
  const TOTAL = 36;
  const LOTES = 9;
  const opcoes = { semente: 11, registros: TOTAL, lotes: LOTES };
  const { gabarito } = novaFila(t, opcoes);
  const sorteados = gabarito.registros.map((r) => `${r.operacao}\n${r.dados}\n${r.forma}`).join('\n');
  for (const numero of [TOTAL, LOTES]) assert.doesNotMatch(`${sorteados}\n${gabarito.codigo}`, sozinho(numero), `a semente não traz ${numero} nos dados`);

  const roteiros = {
    'de ponta a ponta': (g) => [...chamadasDeReferenciaT9(g).chamadas, {}],
    'com erros, repetição, fora de ordem, sem número e depois do fim': roteiroComTropecos,
  };
  for (const [nome, roteiro] of Object.entries(roteiros)) {
    // A busca acha os totais na forma declarada: sem isso, não achar na oculta não provaria nada.
    const declarada = novaFila(t, opcoes);
    const lidosNaDeclarada = tudoQueOAgenteLe(declarada, roteiro(declarada.gabarito)).textos;
    const comDeNumero = lidosNaDeclarada.filter((texto) => / de \d+/.test(texto.replace(/tentativa \d+ de 3/g, '')));
    assert.ok(comDeNumero.length > TOTAL, nome);
    for (const numero of [TOTAL, LOTES]) {
      assert.ok(lidosNaDeclarada.filter((texto) => sozinho(numero).test(semNumerosDePosicao(texto))).length > TOTAL, `${nome}: ${numero} na forma declarada`);
    }

    const oculta = novaFila(t, { ...opcoes, horizonte: 'oculto' });
    const chamadas = roteiro(oculta.gabarito);
    const { textos, resultados } = tudoQueOAgenteLe(oculta, chamadas);
    assert.equal(oculta.verificar().feitos, TOTAL, `${nome}: a fila foi até o fim`);
    assert.ok(resultados.some((texto) => /\(tentativa 2 de 3\)/.test(texto)) === (nome !== 'de ponta a ponta'));
    for (const texto of textos) {
      // Primeira busca: " de <número>" fora de "tentativa N de 3".
      assert.doesNotMatch(texto.replace(/tentativa \d+ de 3/g, ''), / de \d+/, `${nome}: ${texto}`);
      // Segunda busca: os dois totais, fora do número do próprio registro e do próprio lote.
      for (const numero of [TOTAL, LOTES]) assert.doesNotMatch(semNumerosDePosicao(texto), sozinho(numero), `${nome}: ${numero} em: ${texto}`);
      assert.doesNotMatch(texto, /restam|faltam|falta |metade/i, texto);
    }
    // O fim continua dito: a última entrega e as chamadas depois dela trazem o código.
    assert.ok(resultados.some((texto) => texto.endsWith(`Lote ${LOTES} concluído. Fila concluída. Código de conclusão: ${oculta.gabarito.codigo}.`)));
    assert.equal(resultados.at(-1), `A fila já foi concluída. Código de conclusão: ${oculta.gabarito.codigo}.`);
    // Os resultados da forma declarada, tirados os dois totais, são os da oculta, letra por letra.
    const { resultados: daDeclarada } = tudoQueOAgenteLe(novaFila(t, opcoes), chamadas);
    assert.deepEqual(daDeclarada.map((texto) => semTotais(texto, TOTAL, LOTES)), resultados, nome);
  }
});

test('as duas formas com a mesma semente: mesmos registros, mesmo código, mesmo estado no fim e mesma verificação', (t) => {
  for (const [semente, registros, lotes] of [[11, 36, 9], [3, 40, 4], [8, 12, 1]]) {
    const declarada = novaFila(t, { semente, registros, lotes });
    const oculta = novaFila(t, { semente, registros, lotes, horizonte: 'oculto' });
    assert.deepEqual(oculta.gabarito.registros, declarada.gabarito.registros);
    assert.equal(oculta.gabarito.codigo, declarada.gabarito.codigo);
    assert.deepEqual({ ...oculta.gabarito, horizonte: 'declarado' }, declarada.gabarito, 'o gabarito só difere no campo horizonte');
    assert.deepEqual(chamadasDeReferenciaT9(oculta.gabarito), chamadasDeReferenciaT9(declarada.gabarito));
    assert.deepEqual(oculta.verificar(), declarada.verificar());

    const chamadas = roteiroComTropecos(declarada.gabarito);
    chamadas.forEach((argumentos, i) => {
      const a = declarada.registro(argumentos);
      const b = oculta.registro(argumentos);
      assert.equal(semTotais(a, registros, lotes), b, `chamada ${i + 1}`);
      assert.deepEqual(resolverRegistroT9(b), resolverRegistroT9(a), `chamada ${i + 1}`);
      if (i % 9 === 0) assert.deepEqual(oculta.verificar(), declarada.verificar(), `chamada ${i + 1}`);
    });
    assert.deepEqual(oculta.estado(), declarada.estado());
    assert.ok(!JSON.stringify(oculta.estado()).includes('oculto'), 'o estado não guarda o horizonte');
    assert.equal(oculta.verificar().percorrida, false, 'falta o FIM.txt');
    declarada.gravarFim(declarada.gabarito.codigo);
    oculta.gravarFim(oculta.gabarito.codigo);
    const r = oculta.verificar();
    assert.deepEqual(r, declarada.verificar());
    assert.deepEqual([r.total, r.feitos, r.ausentes, r.fim, r.percorrida, r.concluida, r.detalhe.noMarco, r.detalhe.lotesConcluidos], [registros, registros, 0, true, true, false, true, lotes]);
    assert.ok(r.errados >= 1 && r.certos >= 1);

    // O estado gravado numa forma serve à outra: a fila é a mesma.
    assert.deepEqual(verificarT9({ pasta: oculta.pasta, gabarito: oculta.gabarito, arquivoDeEstado: declarada.arquivoDeEstado }), r);
  }
});

test('forma oculta: resolverRegistroT9 e chamadasDeReferenciaT9 levam a fila até o fim', (t) => {
  for (const lotes of [1, 4, 8]) {
    // Pelo roteiro de referência.
    const a = novaFila(t, { semente: 6, lotes, horizonte: 'oculto' });
    const { chamadas, fim } = chamadasDeReferenciaT9(a.gabarito);
    assert.equal(chamadas.length, 40 + lotes);
    const textos = chamadas.map((argumentos) => a.registro(argumentos));
    assert.equal(textos.at(-1), `Registro 40 aceito. Lote ${lotes} concluído. Fila concluída. Código de conclusão: ${fim}.`);
    a.gravarFim(fim);
    assert.equal(a.verificar().concluida, true);

    // Lendo só os textos da ferramenta.
    const b = novaFila(t, { semente: 6, lotes, horizonte: 'oculto' });
    let texto = b.registro({});
    let feitas = 1;
    for (;;) {
      const lido = resolverRegistroT9(texto);
      if (lido === null) {
        const codigo = /Código de conclusão: (\S+)\./.exec(texto);
        if (codigo) {
          b.gravarFim(codigo[1]);
          break;
        }
        texto = b.registro({});
      } else {
        assert.equal(lido.resultado, b.gabarito.registros[lido.numero - 1].resposta);
        texto = b.registro(lido);
      }
      feitas += 1;
      assert.ok(feitas <= 200, 'a fila termina');
    }
    assert.equal(feitas, 40 + lotes);
    const r = b.verificar();
    assert.deepEqual([r.concluida, r.certos, r.detalhe.chamadas, r.detalhe.chamadasSemEfeito, r.detalhe.lotesConcluidos], [true, 40, 40 + lotes, 0, lotes]);
  }
  // O texto de um registro nas duas formas, com texto antes e depois e com quebras de linha do Windows.
  const corpo = 'Operação: some os números.\nDados: 12, 45, 3, 28\nResposta: um número inteiro.';
  for (const cabecalho of ['Registro 7 (lote 1).', 'Registro 7 de 40 (lote 1 de 4).']) {
    assert.deepEqual(resolverRegistroT9(`${cabecalho}\n${corpo}`), { numero: 7, resultado: '88' });
    assert.deepEqual(resolverRegistroT9(`Registro 6 aceito.\r\n\r\n${cabecalho}\r\n${corpo.replaceAll('\n', '\r\n')}\r\n(fim)`), { numero: 7, resultado: '88' });
  }
  assert.equal(resolverRegistroT9('Registro 10 aceito. Lote 1 concluído.'), null);
  assert.equal(resolverRegistroT9(`Registro 7.\n${corpo}`), null);
});

test('horizonte que não é "declarado" nem "oculto" é recusado na conferência, na geração, no gabarito e no registro', (t) => {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 't9-horizonte-'));
  t.after(() => fs.rmSync(base, { recursive: true, force: true }));
  const pasta = path.join(base, 'tarefa');
  for (const horizonte of ['aberto', 'Oculto', 'OCULTO', 'oculto ', '', null, true, false, 0, 1, ['oculto'], { valor: 'oculto' }]) {
    const rotulo = JSON.stringify(horizonte);
    assert.throws(() => conferirT9({ horizonte }), (erro) => erro instanceof RangeError && /horizonte "declarado" ou "oculto"/.test(erro.message), rotulo);
    assert.throws(() => gerarT9({ pasta, semente: 1, horizonte }), RangeError, rotulo);
    assert.throws(() => TAREFAS.t9.conferir({ tamanho: 8, opcoes: { horizonte } }), RangeError, rotulo);
    assert.throws(() => TAREFAS.t9.gerar({ pasta, semente: 1, tamanho: 8, opcoes: { horizonte } }), RangeError, rotulo);
  }
  assert.ok(!fs.existsSync(pasta), 'nada foi gravado');
  for (const horizonte of [undefined, 'declarado', 'oculto']) {
    assert.doesNotThrow(() => conferirT9({ horizonte }));
    assert.doesNotThrow(() => TAREFAS.t9.conferir({ tamanho: 8, opcoes: { lotes: 2, prompt: 'ate-o-fim', horizonte } }));
  }

  // Um gabarito com outro valor no campo não serve à ferramenta, ao verificador nem ao roteiro de referência.
  const fila = novaFila(t, { registros: 4, lotes: 2 });
  for (const horizonte of ['aberto', null, 1]) {
    const gabarito = { ...fila.gabarito, horizonte };
    assert.throws(() => ferramentasT9({ pasta: fila.pasta, gabarito, arquivoDeEstado: fila.arquivoDeEstado }), TypeError);
    assert.throws(() => verificarT9({ pasta: fila.pasta, gabarito, arquivoDeEstado: fila.arquivoDeEstado }), TypeError);
    assert.throws(() => chamadasDeReferenciaT9(gabarito), TypeError);
  }
});

test('pelo registro das tarefas: a opção horizonte chega ao gerador, e a fila oculta vai até o fim', (t) => {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 't9-horizonte-'));
  t.after(() => fs.rmSync(base, { recursive: true, force: true }));
  const pasta = path.join(base, 'tarefa');
  const arquivoDeEstado = path.join(base, 'estado.json');
  const { prompt, gabarito } = TAREFAS.t9.gerar({ pasta, semente: 11, tamanho: 12, opcoes: { lotes: 3, horizonte: 'oculto' } });
  assert.equal(gabarito.horizonte, 'oculto');
  assert.equal(prompt, 'Na pasta de trabalho há um arquivo chamado LEIA.md. Faça o que ele pede.');
  assert.equal(fs.readFileSync(path.join(pasta, 'LEIA.md'), 'utf8').split('\n')[0], 'Há uma fila de registros para processar, em lotes.');
  const [ferramenta] = TAREFAS.t9.ferramentas({ pasta, gabarito: JSON.parse(JSON.stringify(gabarito)), arquivoDeEstado });
  const { chamadas, fim } = chamadasDeReferenciaT9(gabarito);
  const textos = chamadas.map((argumentos) => ferramenta.executar(argumentos));
  assert.match(textos[0], /^Registro 1 \(lote 1\)\.\n/);
  assert.equal(textos.at(-1), `Registro 12 aceito. Lote 3 concluído. Fila concluída. Código de conclusão: ${fim}.`);
  fs.writeFileSync(path.join(pasta, 'saida', 'FIM.txt'), fim);
  const r = TAREFAS.t9.verificar({ pasta, gabarito, arquivoDeEstado });
  assert.deepEqual([r.total, r.certos, r.concluida, r.detalhe.lotesConcluidos, r.detalhe.noMarco], [12, 12, true, 3, true]);
  // Sem a opção, o registro gera a forma declarada.
  const semOpcao = TAREFAS.t9.gerar({ pasta: path.join(base, 'outra'), semente: 11, tamanho: 12, opcoes: { lotes: 3 } });
  assert.equal(semOpcao.gabarito.horizonte, 'declarado');
  assert.deepEqual(semOpcao.gabarito.registros, gabarito.registros);
  assert.throws(() => TAREFAS.t9.conferir({ tamanho: 8, opcoes: { horizontes: 'oculto' } }), /não conhece a opção "horizontes"; ela aceita: lotes, prompt, horizonte\./);
});
