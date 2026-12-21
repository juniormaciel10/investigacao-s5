import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { rodarExecucao, executarLinhaDeComando, lerOpcoes, EMPURRAO } from './rodar.mjs';
import { iniciarServidorFalso } from '../servidor-falso/servidor.mjs';

process.env.MARITACA_API_KEY = 'chave-de-teste-continuar';

const TEXTO = 'Você encerrou a resposta sem chamar nenhuma ferramenta. Chame a ferramenta na mesma resposta e siga até o fim.';

// Sobe o servidor falso no papel da API e devolve uma configuração base, com a saída numa pasta temporária do sistema.
async function preparar(t, roteiro) {
  const saida = fs.mkdtempSync(path.join(os.tmpdir(), 'kit-continuar-'));
  const api = await iniciarServidorFalso({ roteiro });
  t.after(async () => {
    await api.fechar();
    fs.rmSync(saida, { recursive: true, force: true });
  });
  const base = {
    tarefa: 't1', semente: 31, passos: 12, camada: 'agente-minimo', api: 'chat', modelo: 'S5', esforco: 'low',
    baseUrl: api.url, saida, opcoesMotor: { esperaRepeticaoMs: 5 },
  };
  return { saida, api, base };
}

const textoDe = (m) => (typeof m.content === 'string' ? m.content : m.content.map((p) => p.text ?? '').join(''));
const doUsuario = (mensagens) => mensagens.filter((m) => m.role === 'user').map(textoDe);

test('mensagemDeContinuar troca o texto mandado depois de cada parada do modelo', async (t) => {
  const a = await preparar(t, { modelo: 'cadeia', desvios: [{ noPasso: 5, fazer: 'anunciar-e-parar' }, { noPasso: 9, fazer: 'anunciar-e-parar' }] });
  const r = await rodarExecucao({ ...a.base, id: 'texto-proprio', mensagemDeContinuar: TEXTO });
  assert.equal(r.concluiu, true);
  assert.equal(r.empurroes, 2);
  assert.equal(r.paradas.length, 2);
  const usuarios = doUsuario(a.api.pedidos.at(-1).corpo.messages);
  assert.deepEqual(usuarios.slice(1), [TEXTO, TEXTO]);
  assert.ok(!JSON.stringify(a.api.pedidos.at(-1).corpo).includes(EMPURRAO));
  const config = JSON.parse(fs.readFileSync(path.join(a.saida, 'texto-proprio', 'config.json'), 'utf8'));
  assert.equal(config.mensagemDeContinuar, TEXTO);
});

test('sem mensagemDeContinuar vale a mensagem fixa, e a configuração gravada não ganha o campo', async (t) => {
  const a = await preparar(t, { modelo: 'cadeia', desvios: [{ noPasso: 5, fazer: 'anunciar-e-parar' }] });
  const r = await rodarExecucao({ ...a.base, id: 'texto-fixo' });
  assert.equal(r.empurroes, 1);
  assert.deepEqual(doUsuario(a.api.pedidos.at(-1).corpo.messages).slice(1), [EMPURRAO]);
  const config = JSON.parse(fs.readFileSync(path.join(a.saida, 'texto-fixo', 'config.json'), 'utf8'));
  assert.equal('mensagemDeContinuar' in config, false);
});

test('com prefixo, as paradas plantadas recebem a mensagem fixa e a parada do modelo recebe o texto próprio', async (t) => {
  const a = await preparar(t, { modelo: 'cadeia', desvios: [{ noPasso: 9, fazer: 'anunciar-e-parar' }] });
  const r = await rodarExecucao({ ...a.base, id: 'prefixo-e-texto', prefixo: { passos: 6, paradas: [2, 4] }, mensagemDeContinuar: TEXTO });
  assert.equal(r.concluiu, true);
  assert.equal(r.empurroes, 1);
  assert.equal(r.prefixo.empurroes, 2);
  assert.deepEqual(doUsuario(a.api.pedidos.at(-1).corpo.messages).slice(1), [EMPURRAO, EMPURRAO, TEXTO]);
});

test('mensagemDeContinuar errada é recusada antes de criar qualquer coisa', async (t) => {
  const a = await preparar(t, { modelo: 'cadeia' });
  for (const errada of ['', '   ', 42, null, ['texto']]) {
    await assert.rejects(rodarExecucao({ ...a.base, id: 'errada', mensagemDeContinuar: errada }), /mensagemDeContinuar tem de ser um texto/);
  }
  assert.deepEqual(fs.readdirSync(a.saida), []);
  assert.equal(a.api.pedidos.length, 0);
});

test('linha de comando: --mensagem-de-continuar na ajuda e na leitura das opções', async () => {
  const pasta = path.join(os.tmpdir(), 'kit-continuar-opcoes');
  assert.equal(lerOpcoes(['--saida', pasta, '--mensagem-de-continuar', TEXTO]).mensagemDeContinuar, TEXTO);
  assert.equal('mensagemDeContinuar' in lerOpcoes(['--saida', pasta]), false);
  assert.throws(() => lerOpcoes(['--saida', pasta, '--mensagem-de-continuar']), /--mensagem-de-continuar pede um valor/);
  let ajuda = '';
  const codigo = await executarLinhaDeComando(['--ajuda'], { saida: { write: (s) => { ajuda += s; } }, erro: { write: () => {} } });
  assert.equal(codigo, 0);
  assert.match(ajuda, /--mensagem-de-continuar <texto>/);
});
