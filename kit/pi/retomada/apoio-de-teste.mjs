// Apoio dos testes da retomada com o Pi de verdade: monta servidor falso, gravador e o Pi (pelo motor do kit,
// um processo por mensagem, ou num processo só no modo rpc, que aceita o comando de abortar), e lê do tráfego
// gravado e dos eventos do Pi o que cada execução fez.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { iniciarServidorFalso } from '../../servidor-falso/servidor.mjs';
import { iniciarGravador } from '../../gravador/gravador.mjs';
import {
  criarMotor, resolverBinarioPi, escolherBinario, lerVersaoDoPi, montarAmbiente, montarArgumentos, criarLeitorJSONL,
  EXTENSAO_RETOMADA, FERRAMENTAS_PADRAO,
} from '../motor.mjs';
import { criarPerfilPi } from '../perfil.mjs';
import { variaveisDaRetomada } from './gatilho.mjs';

process.env.MARITACA_API_KEY = 'chave-de-teste';

export const BINARIO = escolherBinario(undefined);
export let motivoParaPular = false;
export let VERSAO = null;
try {
  VERSAO = lerVersaoDoPi(resolverBinarioPi(BINARIO).entrada);
} catch (erro) {
  motivoParaPular = `Pi não encontrado (${erro.message}). Instale o Pi ou aponte KIT_BINARIO_DO_PI para ele.`;
}

export const ANUNCIO = 'Vou abrir o próximo arquivo e seguir as instruções dele:';
export const CONCLUIDO = 'Tarefa concluída.';
export const PEDIDO = 'Siga as instruções.';
export const chamar = (nome, argumentos) => ({ texto: '', chamadas: [{ nome, argumentos }] });
export const falar = (texto) => ({ texto, chamadas: [] });
export const LER = chamar('read', { path: 'LEIA.md' });
export const esperar = (ms) => new Promise((resolver) => setTimeout(resolver, ms));

const temporarias = [];
export function limparTemporarias() {
  for (const pasta of temporarias) fs.rmSync(pasta, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
}

function novaRaiz() {
  const raiz = fs.mkdtempSync(path.join(os.tmpdir(), 'retomada-pi-'));
  temporarias.push(raiz);
  return raiz;
}

// Uma pasta de tarefa só com LEIA.md, para os roteiros do modelo `fixo`.
export function pastaSimples(raiz = novaRaiz()) {
  const pastaTarefa = path.join(raiz, 'tarefa');
  fs.mkdirSync(pastaTarefa);
  fs.writeFileSync(path.join(pastaTarefa, 'LEIA.md'), 'Arquivo da tarefa.\n');
  return pastaTarefa;
}

function lerLinhas(arquivo) {
  return fs.existsSync(arquivo)
    ? fs.readFileSync(arquivo, 'utf8').split('\n').filter((l) => l.trim() !== '').map((l) => JSON.parse(l))
    : [];
}

function lerTrafego(pastaTrafego) {
  return fs.existsSync(pastaTrafego)
    ? fs.readdirSync(pastaTrafego).sort().map((nome) => JSON.parse(fs.readFileSync(path.join(pastaTrafego, nome), 'utf8')))
    : [];
}

export const comEscolha = (trafego) => trafego.map((p, i) => (Object.hasOwn(p.corpoPedido ?? {}, 'tool_choice') ? i : -1)).filter((i) => i >= 0);
export const textoDe = (m) => (typeof m.content === 'string' ? m.content : (m.content ?? []).map((p) => p.text ?? '').join(''));
export const soTexto = (mensagens) => mensagens.filter((m) => m.role === 'assistant' && !(m.tool_calls?.length > 0));
export const doUsuario = (mensagens) => mensagens.filter((m) => m.role === 'user').map(textoDe);

/**
 * Monta servidor falso, gravador e o motor do kit (um processo `pi --mode json` por mensagem).
 * Devolve o que os testes leem: motor, servidor, trafego(), intervencoes(), eventos(n) e fechar().
 */
export async function montar({ roteiro, retomada, pastaTarefa = null, opcoes = {} } = {}) {
  const raiz = novaRaiz();
  pastaTarefa = pastaTarefa ?? pastaSimples(raiz);
  const servidor = await iniciarServidorFalso({ roteiro });
  const pastaTrafego = path.join(raiz, 'trafego');
  const gravador = await iniciarGravador({ destino: servidor.url, pasta: pastaTrafego });
  const pastaRegistro = path.join(raiz, 'registro');
  const motor = await criarMotor({
    pastaTarefa, baseUrl: gravador.url, api: 'chat', modelo: 'S5', pastaRegistro, prazoMs: 120000, binario: BINARIO,
    ...(retomada ? { retomada } : {}),
    ...opcoes,
  });
  return {
    raiz, pastaTarefa, pastaRegistro, servidor, motor,
    trafego: () => lerTrafego(pastaTrafego),
    intervencoes: () => lerLinhas(motor.arquivoRetomada),
    eventos: (n = 1) => lerLinhas(path.join(pastaRegistro, `pi-eventos-${n}.jsonl`)),
    fechar: async () => {
      await motor.fechar();
      await gravador.fechar();
      await servidor.fechar();
    },
  };
}

export const montarFixo = (respostas, retomada, extras = {}) => montar({ roteiro: { modelo: 'fixo', respostas, ...(extras.roteiro ?? {}) }, retomada, opcoes: extras.opcoes ?? {} });

function matarArvore(filho) {
  if (!filho || filho.pid === undefined) return;
  if (process.platform === 'win32') {
    const raiz = process.env.SystemRoot ?? process.env.SYSTEMROOT;
    const comando = raiz ? path.join(raiz, 'System32', 'taskkill.exe') : 'taskkill.exe';
    spawnSync(comando, ['/PID', String(filho.pid), '/T', '/F'], { stdio: 'ignore', windowsHide: true });
  }
  try {
    filho.kill('SIGKILL');
  } catch {
    // já acabou
  }
}

/**
 * Monta servidor falso, gravador e UM processo `pi --mode rpc`, com o mesmo perfil, o mesmo ambiente e os
 * mesmos argumentos do motor do kit, menos o modo e a extensão da cerca. O modo rpc aceita os comandos
 * `prompt` e `abort` pela entrada padrão e mantém a extensão viva entre uma mensagem e outra.
 * Devolve: comando(objeto) -> a resposta do comando; eventos (lista viva); ateEvento(filtro, prazoMs);
 * trafego(); intervencoes(); fechar().
 */
export async function montarRpc({ roteiro, retomada } = {}) {
  const raiz = novaRaiz();
  const pastaTarefa = pastaSimples(raiz);
  const servidor = await iniciarServidorFalso({ roteiro });
  const pastaTrafego = path.join(raiz, 'trafego');
  const gravador = await iniciarGravador({ destino: servidor.url, pasta: pastaTrafego });
  const pastaRegistro = path.join(raiz, 'registro');
  const pastaPerfil = path.join(pastaRegistro, 'pi-perfil');
  const pastaSessoes = path.join(pastaRegistro, 'pi-sessoes');
  const pastaCasa = path.join(pastaRegistro, 'pi-casa');
  for (const pasta of [pastaSessoes, pastaCasa]) fs.mkdirSync(pasta, { recursive: true });
  criarPerfilPi({ pasta: pastaPerfil, baseUrl: gravador.url, api: 'chat' });
  const arquivoRetomada = path.join(pastaRegistro, 'retomada.jsonl');
  const ambiente = montarAmbiente({
    pastaCasa, chave: 'chave-de-teste',
    extras: variaveisDaRetomada({ ...retomada, registro: arquivoRetomada }),
  });
  const binario = resolverBinarioPi(BINARIO);
  const argumentos = montarArgumentos({
    pastaPerfil, pastaSessoes, modelo: 'S5', nivel: 'high', ferramentas: FERRAMENTAS_PADRAO, instrucoes: null,
    extensoes: [EXTENSAO_RETOMADA], continuar: false, mensagem: null,
  });
  argumentos[argumentos.indexOf('--mode') + 1] = 'rpc';
  const filho = spawn(binario.comando, [...binario.argumentos, ...argumentos], {
    cwd: pastaTarefa, env: ambiente, stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true,
  });
  filho.stdin.on('error', () => {});
  const eventos = [];
  const ouvintes = new Set();
  const leitor = criarLeitorJSONL();
  let erros = '';
  filho.stdout.on('data', (bytes) => {
    for (const evento of leitor.alimentar(bytes)) {
      evento.recebidoEm = Date.now();
      eventos.push(evento);
      for (const ouvinte of [...ouvintes]) ouvinte(evento);
    }
  });
  filho.stderr.on('data', (bytes) => {
    if (erros.length < 100000) erros += bytes.toString('utf8');
  });

  // Espera o primeiro evento que passa no filtro, contando os que já chegaram a partir de `desde`.
  function ateEvento(filtro, prazoMs = 60000, desde = 0) {
    const achado = eventos.slice(desde).find(filtro);
    if (achado) return Promise.resolve(achado);
    return new Promise((resolver, rejeitar) => {
      const relogio = setTimeout(() => {
        ouvintes.delete(ouvinte);
        rejeitar(new Error(`prazo de ${prazoMs} ms esperando evento do Pi. Saída de erro: ${erros.slice(-400)}`));
      }, prazoMs);
      function ouvinte(evento) {
        if (!filtro(evento)) return;
        clearTimeout(relogio);
        ouvintes.delete(ouvinte);
        resolver(evento);
      }
      ouvintes.add(ouvinte);
    });
  }

  let proximoId = 0;
  async function comando(objeto, prazoMs = 60000) {
    proximoId += 1;
    const id = `c${proximoId}`;
    const resposta = ateEvento((e) => e.type === 'response' && e.id === id, prazoMs, eventos.length);
    filho.stdin.write(`${JSON.stringify({ id, ...objeto })}\n`);
    return resposta;
  }

  return {
    raiz, pastaTarefa, pastaRegistro, servidor, eventos, ateEvento, comando,
    erros: () => erros,
    trafego: () => lerTrafego(pastaTrafego),
    intervencoes: () => lerLinhas(arquivoRetomada),
    sessao: () => {
      const arquivos = fs.readdirSync(pastaSessoes, { recursive: true }).map((nome) => path.join(pastaSessoes, String(nome))).filter((a) => fs.statSync(a).isFile());
      return arquivos.length === 1 ? fs.readFileSync(arquivos[0], 'utf8') : null;
    },
    fechar: async () => {
      matarArvore(filho);
      await gravador.fechar();
      await servidor.fechar();
    },
  };
}

// Quantas chamadas de ferramenta começaram a rodar no Pi, pelos eventos.
export const rodaram = (eventos) => eventos.filter((e) => e.type === 'tool_execution_start');
