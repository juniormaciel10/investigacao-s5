import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { execFile } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { iniciarServidorFalso } from '../servidor-falso/servidor.mjs';
import { rodarSondas, verificarBase, escada, SONDAS, VEREDITOS } from './sondar.mjs';
import { retirar, tem } from './escada.mjs';
import { CANDIDATOS_R01 } from './definicoes.mjs';
import { FERRAMENTA_READ, converterFerramentas, lerFerramentasDe } from './ferramentas.mjs';
import { custoEstimado, normalizarUso, TABELA } from './custo.mjs';
import { lerChat, lerResponses, forma } from './leitura.mjs';

const SONDAR = fileURLToPath(new URL('./sondar.mjs', import.meta.url));
const CHAVE = 'chave-de-teste-sondas-123';
const RITMO_DE_TESTE = 60000;

// Um modelo de mentira que sempre responde com uma frase e a leitura de um arquivo.
const ROTEIRO_COMPLETO = {
  modelo: 'fixo',
  raciocinio: 'cifrado',
  fase: true,
  respostas: [{ texto: 'Vou ler o arquivo pedido.', chamadas: [{ nome: 'read', argumentos: { path: 'notas/lista.txt' } }] }],
};

function pastaTemporaria() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'sondas-'));
}

function todosOsArquivos(pasta) {
  const achados = [];
  for (const item of fs.readdirSync(pasta, { withFileTypes: true })) {
    const caminho = path.join(pasta, item.name);
    if (item.isDirectory()) achados.push(...todosOsArquivos(caminho));
    else achados.push(caminho);
  }
  return achados;
}

async function comServidor(roteiro, funcao) {
  const servidor = await iniciarServidorFalso({ roteiro });
  const saida = pastaTemporaria();
  try {
    return await funcao(servidor, saida);
  } finally {
    await servidor.fechar();
    fs.rmSync(saida, { recursive: true, force: true });
  }
}

function rodarComando(argumentos, ambiente = {}) {
  return new Promise((resolver) => {
    execFile(process.execPath, [SONDAR, ...argumentos], { env: { ...process.env, ...ambiente } }, (erro, stdout, stderr) => {
      resolver({ codigo: erro ? erro.code : 0, stdout, stderr });
    });
  });
}

test('recusa base que não é local sem apiReal, e explica o motivo', async () => {
  assert.throws(() => verificarBase('https://api.exemplo.test/api'), /servidor falso.*gastar sem querer/s);
  await assert.rejects(
    rodarSondas({ base: 'https://api.exemplo.test/api', saida: path.join(os.tmpdir(), 'sondas-nao-usada') }),
    /Base recusada.*--api-real/s,
  );
  assert.equal(fs.existsSync(path.join(os.tmpdir(), 'sondas-nao-usada')), false);
});

test('verificarBase aceita 127.0.0.1 e localhost, exige https fora da máquina e recusa texto que não é URL', () => {
  assert.equal(verificarBase('http://127.0.0.1:8787/'), 'http://127.0.0.1:8787');
  assert.equal(verificarBase('http://localhost:8787/api'), 'http://localhost:8787/api');
  assert.equal(verificarBase('https://api.exemplo.test/api/', true), 'https://api.exemplo.test/api');
  assert.throws(() => verificarBase('http://api.exemplo.test/api', true), /https/);
  assert.throws(() => verificarBase('http://127.0.0.1.exemplo.test'), /Base recusada/);
  assert.throws(() => verificarBase('sem-esquema'), /Base inválida/);
});

test('com apiReal a chave é obrigatória e o erro vem antes de qualquer pedido', async () => {
  const antes = process.env.MARITACA_API_KEY;
  delete process.env.MARITACA_API_KEY;
  try {
    await assert.rejects(
      rodarSondas({ base: 'https://api.exemplo.test/api', saida: path.join(os.tmpdir(), 'sondas-nao-usada'), apiReal: true, sondas: ['G01'] }),
      /MARITACA_API_KEY/,
    );
  } finally {
    if (antes !== undefined) process.env.MARITACA_API_KEY = antes;
  }
});

test('cada sonda roda contra o servidor falso e grava os arquivos e a matriz', async () => {
  await comServidor(ROTEIRO_COMPLETO, async (servidor, saida) => {
    const r = await rodarSondas({ base: servidor.url, saida, ritmoPorMinuto: RITMO_DE_TESTE });
    assert.equal(r.parou, null);
    assert.equal(r.pedidos.length, servidor.pedidos.length);
    assert.equal(r.matriz.pedidos, 51);
    assert.deepEqual(r.matriz.linhas.map((l) => l.id), SONDAS.map((s) => s.id));
    assert.ok(servidor.pedidos.every((p) => p.temAutorizacao));

    for (const sonda of SONDAS) {
      for (const passo of sonda.passos) {
        const arquivo = path.join(saida, sonda.id, `${passo.nome}.json`);
        assert.ok(fs.existsSync(arquivo), `falta ${sonda.id}/${passo.nome}.json`);
        const registro = JSON.parse(fs.readFileSync(arquivo, 'utf8'));
        assert.equal(registro.pedido.metodo, passo.metodo);
        assert.equal(registro.pedido.caminho, passo.caminho);
        assert.equal(registro.status, 200, `${sonda.id}/${passo.nome}`);
        assert.equal(registro.erro, null);
        assert.equal(typeof registro.duracaoMs, 'number');
        assert.ok(typeof registro.cabecalhosResposta['content-type'] === 'string');
        if (passo.fluxo) {
          assert.ok(registro.pedacos.length > 0);
          assert.ok(registro.pedacos.every((p) => typeof p.tMs === 'number' && typeof p.texto === 'string'));
          assert.equal(typeof registro.tPrimeiroByteMs, 'number');
          assert.equal(typeof registro.maiorSilencioMs, 'number');
        } else {
          assert.equal(typeof registro.corpoTexto, 'string');
        }
        if (passo.metodo === 'POST') assert.equal(registro.pedido.corpo.model, 'S5');
      }
      const linha = r.matriz.linhas.find((l) => l.id === sonda.id);
      assert.ok(VEREDITOS.includes(linha.veredito));
      assert.equal(linha.motivo, sonda.motivo);
      assert.ok(linha.observado.length > 0);
    }

    const vereditos = Object.fromEntries(r.matriz.linhas.map((l) => [l.id, l.veredito]));
    assert.deepEqual(vereditos, {
      G01: 'diferente da documentacao',
      C01: 'igual',
      C02: 'igual',
      C03: 'diferente da documentacao',
      C04: 'igual',
      C05: 'igual',
      C06: 'igual',
      C07: 'igual',
      C08: 'igual',
      R01: 'igual',
      R02: 'sem esperado',
      R03: 'igual',
      R04: 'igual',
      R05: 'sem esperado',
      R06: 'sem esperado',
      U01: 'igual',
      U02: 'igual',
    });

    const emDisco = JSON.parse(fs.readFileSync(path.join(saida, 'matriz.json'), 'utf8'));
    assert.deepEqual(emDisco, r.matriz);
    const md = fs.readFileSync(path.join(saida, 'matriz.md'), 'utf8');
    for (const sonda of SONDAS) assert.ok(md.includes(`| ${sonda.id} |`));
    assert.ok(r.custoEstimado > 0 && r.custoEstimado < 0.01);
  });
});

test('os corpos seguem o que cada sonda promete', async () => {
  await comServidor(ROTEIRO_COMPLETO, async (servidor, saida) => {
    await rodarSondas({ base: servidor.url, saida, ritmoPorMinuto: RITMO_DE_TESTE, modelo: 'S5-nano' });
    const corpo = (id, passo) => JSON.parse(fs.readFileSync(path.join(saida, id, `${passo}.json`), 'utf8')).pedido.corpo;

    const c01 = corpo('C01', 'corpo-do-pi');
    assert.deepEqual(Object.keys(c01), ['model', 'messages', 'stream', 'stream_options', 'max_completion_tokens', 'tools', 'reasoning_effort']);
    assert.equal(c01.model, 'S5-nano');
    assert.deepEqual(c01.tools, [FERRAMENTA_READ]);
    assert.equal(c01.messages[1].content[0].type, 'text');

    assert.equal(corpo('C02', 'store-false').store, false);
    assert.equal(corpo('C02', 'store-true').store, true);
    assert.deepEqual(SONDAS.find((s) => s.id === 'C02').passos.map((p) => p.nome), ['store-false', 'store-true']);

    const c03 = corpo('C03', 'os-dois');
    assert.equal(c03.max_tokens, 64);
    assert.equal(c03.max_completion_tokens, 128);
    assert.equal(c03.tools, undefined);
    assert.equal(c03.reasoning_effort, 'none');
    assert.equal(corpo('C03', 'max-tokens').max_completion_tokens, undefined);

    assert.equal(corpo('C04', 'sem-fluxo').stream, false);
    const c05 = corpo('C05', 'usuario-depois-de-tool');
    assert.deepEqual(c05.messages.map((m) => m.role), ['system', 'user', 'assistant', 'tool', 'user']);
    assert.equal(c05.messages[2].content, null);
    assert.equal(c05.messages[3].tool_call_id, c05.messages[2].tool_calls[0].id);
    assert.equal(corpo('C06', 'xhigh').reasoning_effort, 'xhigh');

    const semCampo = corpo('C08', 'sem-campo');
    assert.deepEqual(Object.keys(semCampo), ['model', 'messages', 'stream', 'stream_options', 'max_completion_tokens', 'reasoning_effort']);
    assert.equal(semCampo.stream, true);
    assert.equal(semCampo.reasoning_effort, 'high');
    assert.match(semCampo.messages[1].content[0].text, /17 vezes 23/);
    const amostragem = {
      'presence_penalty-0': { presence_penalty: 0 },
      'presence_penalty-1.5': { presence_penalty: 1.5 },
      'presence_penalty-2': { presence_penalty: 2 },
      'frequency_penalty-0': { frequency_penalty: 0 },
      'frequency_penalty-0.5': { frequency_penalty: 0.5 },
      'temperature-0': { temperature: 0 },
      'temperature-0.7': { temperature: 0.7 },
      'top_p-1': { top_p: 1 },
      'top_p-0.95': { top_p: 0.95 },
      'top_p-0.9': { top_p: 0.9 },
    };
    // Cada passo é o pedido sem campo mais um campo só.
    for (const [passo, campos] of Object.entries(amostragem)) assert.deepEqual(corpo('C08', passo), { ...semCampo, ...campos }, passo);
    assert.deepEqual(corpo('C08', 'presence_penalty-0-sem-raciocinio'), { ...semCampo, reasoning_effort: 'none', presence_penalty: 0 });
    assert.deepEqual(
      SONDAS.find((s) => s.id === 'C08').passos.map((p) => p.nome),
      ['sem-campo', ...Object.keys(amostragem).slice(0, 3), 'presence_penalty-0-sem-raciocinio', ...Object.keys(amostragem).slice(3)],
    );

    const r01 = corpo('R01', 'corpo-do-pi');
    assert.deepEqual(Object.keys(r01), ['model', 'input', 'stream', 'prompt_cache_key', 'store', 'max_output_tokens', 'tools', 'reasoning', 'include']);
    assert.deepEqual(r01.tools[0], { type: 'function', ...FERRAMENTA_READ.function });
    assert.equal(r01.input[1].content[0].type, 'input_text');

    const r03 = corpo('R03', 'segunda-volta');
    assert.deepEqual(r03.input.map((i) => i.type ?? i.role), ['system', 'user', 'reasoning', 'message', 'function_call', 'function_call_output']);
    assert.equal(r03.input[5].call_id, r03.input[4].call_id);
    assert.ok(r03.input[2].encrypted_content.length > 0);
    const r04 = corpo('R04', 'segunda-volta');
    assert.deepEqual(r04.input.map((i) => i.type ?? i.role), ['system', 'user', 'message', 'function_call', 'function_call_output']);
    const r05 = corpo('R05', 'segunda-volta');
    const mensagem = r05.input.find((i) => i.type === 'message');
    assert.equal(mensagem.phase, 'commentary');
    assert.ok(mensagem.id && mensagem.status && Array.isArray(mensagem.content[0].annotations));

    assert.equal(corpo('R06', 'sem-strict').tools[0].strict, undefined);
    assert.equal(corpo('R06', 'strict-false').tools[0].strict, false);
  });
});

test('sem mensagem de texto na primeira volta, a R05 pula a segunda e diz por quê', async () => {
  const roteiro = { modelo: 'fixo', respostas: [{ texto: '', chamadas: [{ nome: 'read', argumentos: { path: 'notas/lista.txt' } }] }] };
  await comServidor(roteiro, async (servidor, saida) => {
    const r = await rodarSondas({ base: servidor.url, saida, sondas: ['R05', 'C07'], ritmoPorMinuto: RITMO_DE_TESTE });
    assert.equal(servidor.pedidos.length, 6);
    const registro = JSON.parse(fs.readFileSync(path.join(saida, 'R05', 'segunda-volta.json'), 'utf8'));
    assert.match(registro.erro, /passo pulado/);
    assert.equal(r.matriz.linhas[0].veredito, 'sem esperado');
    assert.match(r.matriz.linhas[0].observado, /segunda volta pulada/);
    assert.equal(r.matriz.linhas[1].veredito, 'diferenca de compatibilidade');
    assert.match(r.matriz.linhas[1].observado, /so-chamada: 5/);
  });
});

test('o ritmo é respeitado: os pedidos saem com o intervalo mínimo entre eles', async () => {
  await comServidor({ modelo: 'eco' }, async (servidor, saida) => {
    const r = await rodarSondas({ base: servidor.url, saida, sondas: ['C02', 'C05'], ritmoPorMinuto: 600 });
    assert.equal(r.pedidos.length, 4);
    for (let i = 1; i < r.pedidos.length; i++) {
      const intervalo = r.pedidos[i].inicioMs - r.pedidos[i - 1].inicioMs;
      assert.ok(intervalo >= 95, `intervalo de ${intervalo} ms entre os pedidos ${i} e ${i + 1}`);
    }
  });
  await assert.rejects(rodarSondas({ base: 'http://127.0.0.1:9', saida: 'x', ritmoPorMinuto: 0 }), /ritmo/);
});

test('um status 429 para o lote inteiro, registra o Retry-After e não repete o pedido', async () => {
  const roteiro = { modelo: 'eco', desvios: [{ noPedido: 2, fazer: 'http-429' }] };
  await comServidor(roteiro, async (servidor, saida) => {
    const r = await rodarSondas({ base: servidor.url, saida, sondas: ['C02', 'C05', 'R02'], ritmoPorMinuto: RITMO_DE_TESTE });
    assert.equal(servidor.pedidos.length, 2);
    assert.equal(r.parou.motivo, 'http-429');
    assert.equal(r.parou.retryAfter, '1');
    assert.equal(r.parou.sonda, 'C02');
    assert.equal(r.parou.passo, 'store-true');
    assert.deepEqual(r.matriz.linhas.map((l) => l.veredito), ['falha de infraestrutura', 'nao rodou', 'nao rodou']);
    assert.equal(fs.existsSync(path.join(saida, 'C05')), false);
    const registro = JSON.parse(fs.readFileSync(path.join(saida, 'C02', 'store-true.json'), 'utf8'));
    assert.equal(registro.status, 429);
    assert.equal(registro.cabecalhosResposta['retry-after'], '1');
    assert.match(fs.readFileSync(path.join(saida, 'matriz.md'), 'utf8'), /O lote parou antes do fim: status 429/);
  });
});

// Servidor local que recusa com status 400 os pedidos que recusar(corpo) apontar e responde aos outros
// com um fluxo curto da Chat Completions. recusar devolve o corpo do erro, ou null para aceitar.
async function comServidorDeRecusas(recusar, funcao) {
  const pedidos = [];
  const servidor = http.createServer((pedido, resposta) => {
    const partes = [];
    pedido.on('data', (parte) => partes.push(parte));
    pedido.on('end', () => {
      const corpo = JSON.parse(Buffer.concat(partes).toString('utf8'));
      pedidos.push(corpo);
      const recusa = recusar(corpo);
      if (recusa !== null) {
        resposta.writeHead(recusa.status ?? 400, { 'content-type': 'application/json' });
        resposta.end(JSON.stringify(recusa.corpo));
        return;
      }
      const pedaco = (dados) => `data: ${JSON.stringify({ id: 'chatcmpl-teste', object: 'chat.completion.chunk', model: corpo.model, ...dados })}\n\n`;
      resposta.writeHead(200, { 'content-type': 'text/event-stream' });
      resposta.write(pedaco({ choices: [{ index: 0, delta: { role: 'assistant', content: '391' }, finish_reason: null }] }));
      resposta.write(pedaco({ choices: [{ index: 0, delta: {}, finish_reason: 'stop' }] }));
      resposta.write(pedaco({ choices: [], usage: { prompt_tokens: 30, completion_tokens: 2, total_tokens: 32 } }));
      resposta.end('data: [DONE]\n\n');
    });
  });
  await new Promise((resolver) => servidor.listen(0, '127.0.0.1', resolver));
  const saida = pastaTemporaria();
  try {
    return await funcao({ url: `http://127.0.0.1:${servidor.address().port}`, pedidos }, saida);
  } finally {
    await new Promise((resolver) => servidor.close(resolver));
    fs.rmSync(saida, { recursive: true, force: true });
  }
}

// Recusa inventada: cada campo só aceita o valor de unicos[campo]; campo fora de unicos aceita tudo.
function soOValorUnico(unicos, montarCorpo) {
  return (corpo) => {
    for (const [campo, unico] of Object.entries(unicos)) {
      if (corpo[campo] === undefined || corpo[campo] === unico) continue;
      const comRaciocinio = corpo.reasoning_effort === 'none' ? ' with reasoning_effort none' : '';
      const mensagem = `Unsupported value: '${campo}' does not support ${corpo[campo]} with this model${comRaciocinio}. Only the default (${unico}) value is supported.`;
      return { corpo: montarCorpo(mensagem, campo) };
    }
    return null;
  };
}
const erroNoFormatoDaOpenAI = (mensagem, campo) => ({ error: { message: mensagem, type: 'invalid_request_error', param: campo, code: 'unsupported_value' } });

test('C08: valores recusados com status 400 aparecem por campo, com o erro e o único valor aceito', async () => {
  const recusar = soOValorUnico({ presence_penalty: 2, top_p: 0.95 }, erroNoFormatoDaOpenAI);
  await comServidorDeRecusas(recusar, async (servidor, saida) => {
    const r = await rodarSondas({ base: servidor.url, saida, sondas: ['C08'], ritmoPorMinuto: RITMO_DE_TESTE });
    assert.equal(r.parou, null);
    assert.equal(servidor.pedidos.length, 12);
    const linha = r.matriz.linhas[0];
    assert.equal(linha.id, 'C08');
    assert.equal(linha.veredito, 'diferente da documentacao');
    assert.equal(
      linha.observado,
      'sem os campos: 200. ' +
        "presence_penalty: aceitos 2; recusados 0, 1.5, 0 com reasoning_effort none (erro: Unsupported value: 'presence_penalty' does not support 0 with this model. Only the default (2) value is supported.). " +
        'frequency_penalty: aceitos 0, 0.5. ' +
        'temperature: aceitos 0, 0.7. ' +
        "top_p: aceitos 0.95; recusados 1, 0.9 (erro: Unsupported value: 'top_p' does not support 1 with this model. Only the default (0.95) value is supported.)",
    );
    assert.deepEqual(linha.detalhes, {
      passos: {
        'sem-campo': 200,
        'presence_penalty-0': 400,
        'presence_penalty-1.5': 400,
        'presence_penalty-2': 200,
        'presence_penalty-0-sem-raciocinio': 400,
        'frequency_penalty-0': 200,
        'frequency_penalty-0.5': 200,
        'temperature-0': 200,
        'temperature-0.7': 200,
        'top_p-1': 400,
        'top_p-0.95': 200,
        'top_p-0.9': 400,
      },
      padraoDeclarado: { presence_penalty: 2, top_p: 0.95 },
    });
    assert.deepEqual(linha.passos.map((p) => p.status), [200, 400, 400, 200, 400, 200, 200, 200, 200, 400, 200, 400]);
    // O registro do passo recusado guarda o corpo do erro inteiro.
    const registro = JSON.parse(fs.readFileSync(path.join(saida, 'C08', 'presence_penalty-0-sem-raciocinio.json'), 'utf8'));
    assert.equal(registro.status, 400);
    assert.match(registro.corpoTexto, /with reasoning_effort none\. Only the default \(2\) value is supported/);
    assert.equal(registro.pedido.corpo.reasoning_effort, 'none');
    assert.match(fs.readFileSync(path.join(saida, 'matriz.md'), 'utf8'), /\| C08 \|.*recusados 1, 0\.9.*\| diferente da documentacao \|/);
  });
});

test('C08: outro valor único, erro fora do formato da OpenAI e texto de erro cortado em 160 caracteres', async () => {
  const emDetail = (mensagem) => ({ detail: mensagem });
  const recusar = soOValorUnico({ presence_penalty: 1.5, frequency_penalty: 0 }, emDetail);
  await comServidorDeRecusas(recusar, async (servidor, saida) => {
    const r = await rodarSondas({ base: servidor.url, saida, sondas: ['C08'], ritmoPorMinuto: RITMO_DE_TESTE, modelo: 'S5-nano' });
    const linha = r.matriz.linhas[0];
    assert.equal(linha.veredito, 'diferente da documentacao');
    assert.match(linha.observado, /presence_penalty: aceitos 1\.5; recusados 0, 2, 0 com reasoning_effort none \(erro: \{"detail":"Unsupported value: 'presence_penalty' does not support 0 with this model\. Only the default \(1\.5\) value is supported\."\}\)/);
    assert.match(linha.observado, /frequency_penalty: aceitos 0; recusados 0\.5 \(erro: /);
    assert.match(linha.observado, /temperature: aceitos 0, 0\.7\. top_p: aceitos 1, 0\.95, 0\.9$/);
    assert.deepEqual(linha.detalhes.padraoDeclarado, { presence_penalty: 1.5, frequency_penalty: 0 });
    assert.equal(linha.detalhes.passos['presence_penalty-2'], 400);
    assert.equal(linha.detalhes.passos['presence_penalty-1.5'], 200);
  });

  // Erro comprido e sem a frase do valor único: o texto é cortado e padraoDeclarado fica vazio.
  const comprido = `O campo temperature foi recusado. ${'x'.repeat(300)}`;
  const recusarTemperatura = (corpo) => (corpo.temperature === undefined ? null : { status: 422, corpo: { error: { message: comprido } } });
  await comServidorDeRecusas(recusarTemperatura, async (servidor, saida) => {
    const r = await rodarSondas({ base: servidor.url, saida, sondas: ['C08'], ritmoPorMinuto: RITMO_DE_TESTE });
    const linha = r.matriz.linhas[0];
    assert.equal(linha.veredito, 'diferente da documentacao');
    assert.ok(linha.observado.includes(`temperature: recusados 0, 0.7 (erro: ${comprido.slice(0, 160)})`));
    assert.equal(linha.observado.includes(comprido.slice(0, 161)), false);
    assert.deepEqual(linha.detalhes.padraoDeclarado, {});
    assert.equal(linha.detalhes.passos['temperature-0'], 422);
  });
});

test('C08: com todos os valores aceitos o veredito é igual, e status 5xx conta como falha de infraestrutura', async () => {
  await comServidorDeRecusas(() => null, async (servidor, saida) => {
    const r = await rodarSondas({ base: servidor.url, saida, sondas: ['C08'], ritmoPorMinuto: RITMO_DE_TESTE });
    const linha = r.matriz.linhas[0];
    assert.equal(linha.veredito, 'igual');
    assert.equal(
      linha.observado,
      'sem os campos: 200. presence_penalty: aceitos 0, 1.5, 2, 0 com reasoning_effort none. frequency_penalty: aceitos 0, 0.5. temperature: aceitos 0, 0.7. top_p: aceitos 1, 0.95, 0.9',
    );
    assert.ok(Object.values(linha.detalhes.passos).every((status) => status === 200));
    assert.equal(Object.keys(linha.detalhes.passos).length, 12);
    assert.deepEqual(linha.detalhes.padraoDeclarado, {});
  });

  const quebrar = (corpo) => (corpo.top_p === 0.9 ? { status: 500, corpo: { error: { message: 'erro interno' } } } : null);
  await comServidorDeRecusas(quebrar, async (servidor, saida) => {
    const r = await rodarSondas({ base: servidor.url, saida, sondas: ['C08'], ritmoPorMinuto: RITMO_DE_TESTE });
    const linha = r.matriz.linhas[0];
    assert.equal(linha.veredito, 'falha de infraestrutura');
    assert.match(linha.observado, /top_p: aceitos 1, 0\.95; sem resposta 0\.9 \(500\)$/);
    assert.deepEqual(linha.detalhes.padraoDeclarado, {});
  });
});

test('a escada da R01 acha o campo recusado quando o erro aponta o campo', async () => {
  const roteiro = { ...ROTEIRO_COMPLETO, desvios: [{ noPedido: 1, fazer: 'http-422', campo: 'store' }] };
  await comServidor(roteiro, async (servidor, saida) => {
    const r = await rodarSondas({ base: servidor.url, saida, sondas: ['R01', 'R03'], ritmoPorMinuto: RITMO_DE_TESTE });
    const linha = r.matriz.linhas[0];
    assert.equal(linha.veredito, 'diferente da documentacao');
    assert.match(linha.observado, /status 422.*passou sem store/);
    assert.equal(linha.detalhes.escada.pista, 'store');
    assert.deepEqual(linha.detalhes.escada.tentativas, [{ retirado: 'store', status: 200 }]);

    assert.equal(servidor.pedidos[0].corpo.store, false);
    assert.equal(servidor.pedidos[1].corpo.store, undefined);
    const registro = JSON.parse(fs.readFileSync(path.join(saida, 'R01', 'corpo-do-pi.json'), 'utf8'));
    assert.equal(registro.status, 422);
    assert.equal(registro.escada.retiradaQuePassou, 'store');
    assert.equal(JSON.parse(fs.readFileSync(path.join(saida, 'R01', 'corpo-do-pi-sem-store.json'), 'utf8')).status, 200);

    // As sondas seguintes partem do corpo que passou.
    assert.equal(servidor.pedidos.length, 4);
    assert.equal(servidor.pedidos[2].corpo.store, undefined);
    assert.equal(servidor.pedidos[3].corpo.store, undefined);
    assert.equal(r.matriz.linhas[1].veredito, 'igual');
  });
});

test('a escada tira um candidato por vez, na ordem, quando o erro não aponta nenhum', async () => {
  const roteiro = { ...ROTEIRO_COMPLETO, desvios: [{ noPedido: 1, fazer: 'http-422', campo: 'outro_campo', vezes: 3 }] };
  await comServidor(roteiro, async (servidor, saida) => {
    const r = await rodarSondas({ base: servidor.url, saida, sondas: ['R01'], ritmoPorMinuto: RITMO_DE_TESTE });
    const degraus = r.matriz.linhas[0].detalhes.escada;
    assert.equal(degraus.pista, null);
    assert.deepEqual(degraus.tentativas, [
      { retirado: 'include', status: 422 },
      { retirado: 'reasoning.summary', status: 422 },
      { retirado: 'prompt_cache_key', status: 200 },
    ]);
    assert.equal(degraus.retiradaQuePassou, 'prompt_cache_key');
    assert.equal(servidor.pedidos.length, 4);
    assert.equal(servidor.pedidos[1].corpo.include, undefined);
    assert.ok(servidor.pedidos[2].corpo.include, 'cada retirada parte do corpo original');
    assert.deepEqual(servidor.pedidos[2].corpo.reasoning, { effort: 'high' });
  });
});

test('escada: no máximo um pedido mais um por candidato, e nenhum a mais quando o primeiro passa', async () => {
  const corpo = { a: 1, b: { c: 2, d: 3 }, e: 4 };
  const enviados = [];
  const sempreRecusa = async (c, retirado) => {
    enviados.push({ c, retirado });
    return { status: 400, json: { error: { param: 'b.d' } }, texto: null };
  };
  const r = await escada({ corpo, candidatos: ['a', 'b.c', 'b.d', 'ausente', 'a'], enviar: sempreRecusa });
  assert.equal(enviados.length, 4);
  assert.deepEqual(enviados.map((e) => e.retirado), [null, 'b.d', 'a', 'b.c']);
  assert.equal(r.pista, 'b.d');
  assert.equal(r.retiradaQuePassou, null);
  assert.equal(r.passouDireto, false);
  assert.deepEqual(corpo, { a: 1, b: { c: 2, d: 3 }, e: 4 });

  let pedidos = 0;
  const direto = await escada({ corpo, candidatos: ['a'], enviar: async () => ({ status: (pedidos += 1) && 200 }) });
  assert.equal(pedidos, 1);
  assert.equal(direto.passouDireto, true);

  pedidos = 0;
  const cincoCem = await escada({ corpo, candidatos: ['a'], enviar: async () => ({ status: (pedidos += 1) && 500 }) });
  assert.equal(pedidos, 1);
  assert.deepEqual(cincoCem.tentativas, []);

  assert.deepEqual(retirar(corpo, 'b.c'), { a: 1, b: { d: 3 }, e: 4 });
  assert.deepEqual(retirar(corpo, 'x.y'), corpo);
  assert.equal(tem(corpo, 'b.d'), true);
  assert.equal(tem(corpo, 'b.x'), false);
  assert.ok(CANDIDATOS_R01.includes('reasoning.summary'));
});

test('o teto de custo para o lote', async () => {
  await comServidor({ modelo: 'eco' }, async (servidor, saida) => {
    const r = await rodarSondas({
      base: servidor.url, saida, sondas: ['C02', 'C05'], ritmoPorMinuto: RITMO_DE_TESTE, tetoReais: 0.000001,
    });
    assert.equal(servidor.pedidos.length, 1);
    assert.equal(r.parou.motivo, 'teto');
    assert.ok(r.custoEstimado > 0.000001);
    assert.deepEqual(r.matriz.linhas.map((l) => l.veredito), ['nao rodou', 'nao rodou']);
    assert.match(r.matriz.linhas[0].observado, /passou do teto/);
  });
});

test('custo: tabela em reais por milhão de tokens e leitura do uso das duas APIs', () => {
  const uso = { entrada: 1e6, cache: 1e6, saida: 1e6 };
  assert.equal(custoEstimado({ modelo: 'S5', uso }), 0.5 + 0.05 + 2.5);
  assert.ok(Math.abs(custoEstimado({ modelo: 'S5-br-sp', uso }) - 3.05 * 1.3) < 1e-9);
  assert.ok(Math.abs(custoEstimado({ modelo: 'S5-nano', uso }) - 0.71) < 1e-9);
  assert.equal(custoEstimado({ modelo: 'desconhecido', uso }), custoEstimado({ modelo: 'S5-br-sp', uso }));
  assert.equal(custoEstimado({ modelo: 'S5', uso: null }), 0);
  assert.deepEqual(Object.keys(TABELA), ['S5', 'S5-br-sp', 'S5-nano']);
  assert.deepEqual(
    normalizarUso({ prompt_tokens: 100, completion_tokens: 20, prompt_tokens_details: { cached_tokens: 40 }, completion_tokens_details: { reasoning_tokens: 5 } }),
    { entrada: 60, cache: 40, saida: 20, raciocinio: 5 },
  );
  assert.deepEqual(normalizarUso({ input_tokens: 10, output_tokens: 3 }), { entrada: 10, cache: 0, saida: 3, raciocinio: null });
  assert.equal(normalizarUso(null), null);
  assert.equal(normalizarUso({}), null);
});

test('a chave não aparece em nenhum arquivo gravado, nem quando a resposta a devolve', async () => {
  const antes = process.env.MARITACA_API_KEY;
  process.env.MARITACA_API_KEY = CHAVE;
  const avisos = [];
  try {
    await comServidor({ modelo: 'eco', texto: `Eco: ${CHAVE}. Fim.` }, async (servidor, saida) => {
      await rodarSondas({
        base: servidor.url, saida, sondas: ['G01', 'C01', 'C04', 'R01', 'R02', 'R05'], ritmoPorMinuto: RITMO_DE_TESTE,
        avisar: (texto) => avisos.push(texto),
      });
      assert.ok(servidor.pedidos.length >= 8);
      assert.ok(servidor.pedidos.every((p) => p.temAutorizacao));
      const arquivos = todosOsArquivos(saida);
      assert.ok(arquivos.length >= 10);
      let trocas = 0;
      for (const arquivo of arquivos) {
        const texto = fs.readFileSync(arquivo, 'utf8');
        assert.equal(texto.includes(CHAVE), false, `chave em ${path.basename(arquivo)}`);
        assert.equal(/authorization/i.test(texto), false, `cabeçalho de autorização em ${path.basename(arquivo)}`);
        assert.equal(/Bearer/.test(texto), false);
        if (texto.includes('<chave>')) trocas += 1;
      }
      assert.ok(trocas >= 4, 'o valor devolvido pelo servidor virou <chave>');
      assert.equal(avisos.join('\n').includes(CHAVE), false);
    });
  } finally {
    if (antes === undefined) delete process.env.MARITACA_API_KEY;
    else process.env.MARITACA_API_KEY = antes;
  }
});

test('falha de transporte vira falha de infraestrutura e o lote segue', async () => {
  const roteiro = { modelo: 'eco', desvios: [{ noPedido: 1, fazer: 'cortar-fluxo' }, { noPedido: 4, fazer: 'http-500' }] };
  await comServidor(roteiro, async (servidor, saida) => {
    const r = await rodarSondas({ base: servidor.url, saida, sondas: ['C01', 'C05', 'R02'], ritmoPorMinuto: RITMO_DE_TESTE });
    assert.equal(r.parou, null);
    assert.equal(servidor.pedidos.length, 5);
    assert.deepEqual(r.matriz.linhas.map((l) => l.veredito), ['falha de infraestrutura', 'igual', 'falha de infraestrutura']);
    const registro = JSON.parse(fs.readFileSync(path.join(saida, 'C01', 'corpo-do-pi.json'), 'utf8'));
    assert.equal(typeof registro.erro, 'string');
    assert.ok(registro.pedacos.length > 0);
  });
});

test('ferramentas: conversão entre os dois formatos e troca pelas de um corpo capturado', async () => {
  const daChat = [{ type: 'function', function: { name: 'ler', description: 'Lê.', parameters: { type: 'object', properties: {} } } }];
  const daResponses = [{ type: 'function', name: 'ler', description: 'Lê.', parameters: { type: 'object', properties: {} }, strict: false }, { type: 'web_search' }];
  assert.deepEqual(converterFerramentas(daChat).responses, [{ type: 'function', name: 'ler', description: 'Lê.', parameters: { type: 'object', properties: {} } }]);
  assert.deepEqual(converterFerramentas(daResponses).chat, [
    { type: 'function', function: { name: 'ler', description: 'Lê.', parameters: { type: 'object', properties: {} }, strict: false } },
  ]);
  assert.throws(() => converterFerramentas([{ type: 'web_search' }]), /Nenhuma ferramenta/);
  assert.throws(() => converterFerramentas('x'), /lista/);

  const pasta = pastaTemporaria();
  const arquivo = path.join(pasta, 'corpo.json');
  fs.writeFileSync(arquivo, JSON.stringify({ model: 'S5', tools: daResponses }));
  fs.writeFileSync(path.join(pasta, 'sem-tools.json'), '{}');
  assert.throws(() => lerFerramentasDe(path.join(pasta, 'sem-tools.json')), /tools/);
  assert.throws(() => lerFerramentasDe(path.join(pasta, 'nao-existe.json')), /Não consegui ler/);

  const servidor = await iniciarServidorFalso({ roteiro: { modelo: 'eco' } });
  try {
    const r = await rodarComando([
      '--base', servidor.url, '--saida', path.join(pasta, 'saida'), '--so', 'c01,r06', '--ritmo', String(RITMO_DE_TESTE), '--ferramentas-de', arquivo,
    ]);
    assert.equal(r.codigo, 0, r.stderr);
    assert.deepEqual(servidor.pedidos[0].corpo.tools, converterFerramentas(daResponses).chat);
    assert.deepEqual(servidor.pedidos[1].corpo.tools, [daResponses[0]]);
    assert.match(r.stdout, /Pedidos: 3\./);
    assert.match(r.stdout, /matriz\.md/);
  } finally {
    await servidor.fechar();
    fs.rmSync(pasta, { recursive: true, force: true });
  }
});

test('leitura: fluxo da Chat, resposta inteira da Responses e formas', () => {
  const pedaco = (delta, fim = null) => ({ dados: 'x', json: { choices: [{ delta, finish_reason: fim }], usage: null } });
  const lida = lerChat({
    eventos: [
      pedaco({ role: 'assistant', content: '' }),
      pedaco({ content: 'Vou ler.' }),
      pedaco({ tool_calls: [{ index: 0, id: 'c1', type: 'function', function: { name: 'read', arguments: '' } }] }),
      pedaco({ tool_calls: [{ index: 0, function: { arguments: '{"path":' } }] }),
      pedaco({ tool_calls: [{ index: 0, function: { arguments: '"a.txt"}' } }] }),
      pedaco({}, 'tool_calls'),
      { dados: 'x', json: { choices: [], usage: { prompt_tokens: 9, completion_tokens: 4 } } },
      { dados: '[DONE]', json: null },
    ],
  });
  assert.deepEqual(lida.chavesDelta, ['role', 'content', 'tool_calls']);
  assert.equal(lida.finishReason, 'tool_calls');
  assert.equal(lida.texto, 'Vou ler.');
  assert.equal(lida.usoNoUltimoPedaco, true);
  assert.equal(lida.temDone, true);
  assert.deepEqual(lida.chamadas, [{
    index: 0, id: 'c1', type: 'function', nome: 'read', argumentos: '{"path":"a.txt"}', fragmentos: 2,
    chavesPrimeiroDelta: ['index', 'id', 'type', 'function', 'function.name', 'function.arguments'],
  }]);
  assert.equal(forma(lida.texto, lida.chamadas), 'mensagem-e-chamada');
  assert.equal(forma('', lida.chamadas), 'so-chamada');
  assert.equal(forma('Oi.', []), 'so-mensagem');
  assert.equal(forma(' ', []), 'vazia');

  const inteira = lerResponses({ eventos: [], json: { status: 'completed', output: [{ type: 'reasoning' }, { type: 'message' }], usage: { input_tokens: 7 } } });
  assert.deepEqual(inteira.itensNaOrdem, ['reasoning', 'message']);
  assert.equal(inteira.status, 'completed');
  assert.equal(inteira.uso.input_tokens, 7);
  assert.deepEqual(lerResponses({ eventos: [], json: { error: {} } }).output, []);
});

test('linha de comando: --ajuda e --listar saem com zero; erro de uso sai com código diferente de zero', async () => {
  const ajuda = await rodarComando(['--ajuda']);
  assert.equal(ajuda.codigo, 0);
  for (const opcao of ['--base', '--saida', '--so', '--modelo', '--api-real', '--listar', '--ritmo', '--teto', '--ferramentas-de']) {
    assert.ok(ajuda.stdout.includes(opcao), `a ajuda cita ${opcao}`);
  }

  const lista = await rodarComando(['--listar']);
  assert.equal(lista.codigo, 0);
  for (const sonda of SONDAS) {
    assert.ok(lista.stdout.includes(sonda.id));
    assert.ok(lista.stdout.includes(sonda.motivo));
  }

  const semBase = await rodarComando([]);
  assert.equal(semBase.codigo, 1);
  assert.match(semBase.stderr, /--base e --saida/);
  const errada = await rodarComando(['--nao-existe']);
  assert.equal(errada.codigo, 1);
  const recusada = await rodarComando(['--base', 'https://api.exemplo.test/api', '--saida', path.join(os.tmpdir(), 'sondas-nao-usada')]);
  assert.equal(recusada.codigo, 1);
  assert.match(recusada.stderr, /servidor falso/);
  const desconhecida = await rodarComando(['--base', 'http://127.0.0.1:9', '--saida', path.join(os.tmpdir(), 'sondas-nao-usada'), '--so', 'Z99']);
  assert.equal(desconhecida.codigo, 1);
  assert.match(desconhecida.stderr, /Sonda desconhecida/);
});

test('linha de comando: código 2 no status 429 e código 3 no teto', async () => {
  await comServidor({ modelo: 'eco', desvios: [{ noPedido: 1, fazer: 'http-429' }] }, async (servidor, saida) => {
    const r = await rodarComando(['--base', servidor.url, '--saida', saida, '--so', 'C02', '--ritmo', String(RITMO_DE_TESTE)]);
    assert.equal(r.codigo, 2);
    assert.match(r.stderr, /429/);
    assert.equal(servidor.pedidos.length, 1);
  });
  await comServidor({ modelo: 'eco' }, async (servidor, saida) => {
    const r = await rodarComando(['--base', servidor.url, '--saida', saida, '--so', 'C02', '--ritmo', String(RITMO_DE_TESTE), '--teto', '0,000001']);
    assert.equal(r.codigo, 3);
    assert.match(r.stderr, /teto/);
  });
});

test('as definições têm os campos pedidos e motivo público', () => {
  assert.deepEqual(SONDAS.map((s) => s.id), ['G01', 'C01', 'C02', 'C03', 'C04', 'C05', 'C06', 'C07', 'C08', 'R01', 'R02', 'R03', 'R04', 'R05', 'R06', 'U01', 'U02']);
  for (const sonda of SONDAS) {
    assert.ok(sonda.titulo && sonda.motivo.length > 20);
    assert.ok(sonda.esperado === null || (sonda.esperado.texto && ['maritaca', 'openai'].includes(sonda.esperado.fonte)));
    assert.equal(typeof sonda.observar, 'function');
    assert.ok(sonda.passos.length > 0);
    assert.equal(new Set(sonda.passos.map((p) => p.nome)).size, sonda.passos.length);
    for (const passo of sonda.passos) {
      assert.ok(['GET', 'POST'].includes(passo.metodo));
      assert.ok(passo.caminho.startsWith('/'));
      assert.equal(typeof passo.fluxo, 'boolean');
    }
  }
});
