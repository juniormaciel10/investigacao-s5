// Agente mínimo: um laço de pedidos e ferramentas, na Chat Completions ou na Responses.
import fs from 'node:fs';
import path from 'node:path';
import { paraChat, paraResponses, normalizarFerramentas } from './trajetoria.mjs';
import { criarExecutor, FERRAMENTAS_PADRAO, FERRAMENTA_RODAR_TESTES } from './ferramentas.mjs';
import { pedirUmaVez, chaveParaBase, ErroDePedido } from './respostas.mjs';
import { conferirFerramentas } from '../tarefas/ferramentas.mjs';

export const SISTEMA_PADRAO = 'Você é um assistente que trabalha numa pasta de arquivos usando as ferramentas disponíveis.';

const PADROES = {
  tetoPedidos: 200,
  prazoMs: 20 * 60 * 1000,
  prazoSilencioMs: 10 * 60 * 1000,
  repeticoes: 2,
  esperaRepeticaoMs: 1000,
};

const esperar = (ms) => new Promise((resolver) => setTimeout(resolver, ms));

function descreverErro(erro) {
  if (!(erro instanceof ErroDePedido)) return `motor: ${erro?.message ?? 'falha'}`;
  const m = erro.message;
  return m.startsWith(`${erro.tipo}:`) || m.startsWith('http-') ? m : `${erro.tipo}: ${m}`;
}

/**
 * Cria o motor do agente mínimo.
 *
 * Opções comuns: pastaTarefa, baseUrl, api ("chat" ou "responses"), modelo, esforco,
 * tetoPedidos (pedidos HTTP na vida do motor, padrão 200), prazoMs (tempo total a partir
 * do primeiro envio, padrão 20 minutos), pastaRegistro (onde entram trajetoria.jsonl e
 * pedidos.jsonl; sem ela, nada é gravado).
 * Opções próprias: sistema, ferramentas (definições alternativas), raciocinio ("devolver"
 * ou "omitir"), contextoRaciocinio ("all_turns" ou "current_turn"), fluxo (padrão true),
 * maxSaida, tetoSaida (tokens de saída somados na vida do motor), repeticoes (novas
 * tentativas em erro de rede, 429 e 5xx; padrão 2), esperaRepeticaoMs, prazoSilencioMs,
 * rodarTestes (função da tarefa; liga a ferramenta rodar_testes), ferramentasDaTarefa (lista de
 * ferramentas próprias da tarefa, { nome, descricao, parametros, executar }; as definições entram
 * no pedido depois de todas as outras, e nome repetido com uma ferramenta do motor é recusado),
 * extras (campos a mais no corpo de todo pedido).
 *
 * Devolve { enviar(mensagem), fechar(), trajetoria(), pedidos() }.
 * enviar roda até o agente se dar por encerrado e devolve
 * { respostas, ultimoTexto, encerramento, erro, pedidos }. Cada resposta traz
 * { texto, chamadas, finishReason, finishReasonBruto, uso, duracaoMs, idResposta, erro,
 *   quando, idPedido, resultados }, com resultados: [{ id, erro, invalida }].
 */
export async function criarMotor(opcoes = {}) {
  const o = { ...PADROES, raciocinio: 'devolver', fluxo: true, sistema: SISTEMA_PADRAO, ...opcoes };
  if (typeof o.pastaTarefa !== 'string' || o.pastaTarefa === '') throw new TypeError('criarMotor pede pastaTarefa.');
  if (!fs.existsSync(o.pastaTarefa)) throw new Error('criarMotor: a pasta da tarefa não existe.');
  if (o.api !== 'chat' && o.api !== 'responses') throw new RangeError('criarMotor: api tem de ser "chat" ou "responses".');
  if (typeof o.modelo !== 'string' || o.modelo === '') throw new TypeError('criarMotor pede o modelo.');
  if (o.raciocinio !== 'devolver' && o.raciocinio !== 'omitir') {
    throw new RangeError('criarMotor: raciocinio tem de ser "devolver" ou "omitir".');
  }
  if (o.contextoRaciocinio !== undefined && !['all_turns', 'current_turn'].includes(o.contextoRaciocinio)) {
    throw new RangeError('criarMotor: contextoRaciocinio tem de ser "all_turns" ou "current_turn".');
  }
  const chave = chaveParaBase(o.baseUrl);

  const doMotor = o.ferramentas
    ? normalizarFerramentas(o.ferramentas)
    : [...FERRAMENTAS_PADRAO, ...(typeof o.rodarTestes === 'function' ? [FERRAMENTA_RODAR_TESTES] : [])];
  // As ferramentas da tarefa entram no fim, e o nome delas não pode repetir o de uma ferramenta do motor.
  const daTarefa = conferirFerramentas(o.ferramentasDaTarefa ?? [], { reservados: doMotor.map((f) => f.nome) });
  const definicoes = [...doMotor, ...daTarefa.map((f) => ({ nome: f.nome, descricao: f.descricao, parametros: f.parametros }))];
  const executar = criarExecutor({ pastaTarefa: o.pastaTarefa, rodarTestes: o.rodarTestes, ferramentasDaTarefa: daTarefa });

  let arquivoTrajetoria = null;
  let arquivoPedidos = null;
  if (o.pastaRegistro) {
    fs.mkdirSync(o.pastaRegistro, { recursive: true });
    arquivoTrajetoria = path.join(o.pastaRegistro, 'trajetoria.jsonl');
    arquivoPedidos = path.join(o.pastaRegistro, 'pedidos.jsonl');
  }
  const itens = [];
  const acrescentar = (item) => {
    itens.push(item);
    if (arquivoTrajetoria) fs.appendFileSync(arquivoTrajetoria, JSON.stringify(item) + '\n');
  };
  const anotarPedido = (linha) => {
    if (arquivoPedidos) fs.appendFileSync(arquivoPedidos, JSON.stringify(linha) + '\n');
  };

  if (typeof o.sistema === 'string' && o.sistema !== '') acrescentar({ tipo: 'sistema', texto: o.sistema });
  acrescentar({ tipo: 'ferramentas', lista: definicoes });

  let pedidosFeitos = 0;
  let saidaTotal = 0;
  let inicio = null;
  let fechado = false;
  let ocupado = false;

  const montarCorpo = () => {
    const comuns = { raciocinio: o.raciocinio, modelo: o.modelo, esforco: o.esforco, fluxo: o.fluxo, maxSaida: o.maxSaida, extras: o.extras };
    return o.api === 'chat' ? paraChat(itens, comuns) : paraResponses(itens, { ...comuns, contextoRaciocinio: o.contextoRaciocinio });
  };

  // Um pedido com novas tentativas. Lança ErroDePedido quando desiste.
  async function pedirComRepeticao(corpo) {
    for (let tentativa = 0; ; tentativa++) {
      if (pedidosFeitos >= o.tetoPedidos) throw new ErroDePedido('teto', 'teto: o teto de pedidos foi atingido');
      const restante = o.prazoMs - (Date.now() - inicio);
      if (restante <= 0) throw new ErroDePedido('prazo', 'prazo: o tempo da execução acabou');
      pedidosFeitos += 1;
      const quando = new Date().toISOString();
      try {
        const r = await pedirUmaVez({
          api: o.api, baseUrl: o.baseUrl, chave, corpo, prazoMs: restante, prazoSilencioMs: o.prazoSilencioMs,
        });
        anotarPedido({ n: pedidosFeitos, quando, tentativa: tentativa + 1, status: r.status, idPedido: r.idPedido, idResposta: r.resposta.idResposta, duracaoMs: r.duracaoMs, erro: null });
        return { ...r, quando };
      } catch (erro) {
        const descricao = descreverErro(erro);
        anotarPedido({ n: pedidosFeitos, quando, tentativa: tentativa + 1, status: erro.status ?? null, idPedido: erro.idPedido ?? null, idResposta: null, duracaoMs: erro.duracaoMs ?? null, erro: descricao });
        if (!(erro instanceof ErroDePedido) || !erro.repetivel || tentativa >= o.repeticoes) {
          if (erro instanceof ErroDePedido && erro.repetivel && tentativa > 0) {
            erro.message = `${descricao} (${tentativa + 1} tentativas)`;
          }
          throw erro;
        }
        const espera = erro.esperaMs ?? o.esperaRepeticaoMs * 2 ** tentativa;
        const sobra = o.prazoMs - (Date.now() - inicio);
        if (espera >= sobra) throw new ErroDePedido('prazo', `prazo: o tempo da execução acabou depois de ${descricao}`);
        await esperar(espera);
      }
    }
  }

  async function enviar(mensagem) {
    if (fechado) throw new Error('O motor já foi fechado.');
    if (ocupado) throw new Error('O motor já está atendendo uma mensagem.');
    if (typeof mensagem !== 'string' || mensagem === '') throw new TypeError('enviar pede a mensagem do usuário em texto.');
    ocupado = true;
    inicio ??= Date.now();
    const respostas = [];
    const pedidosAntes = pedidosFeitos;
    const acabar = (encerramento, erro = null) => ({
      respostas,
      ultimoTexto: respostas.length > 0 ? respostas[respostas.length - 1].texto : '',
      encerramento,
      erro,
      pedidos: pedidosFeitos - pedidosAntes,
    });
    try {
      acrescentar({ tipo: 'usuario', texto: mensagem });
      for (;;) {
        if (o.tetoSaida && saidaTotal >= o.tetoSaida) return acabar('teto', 'teto: o teto de tokens de saída foi atingido');
        const t0 = Date.now();
        let r;
        try {
          r = await pedirComRepeticao(montarCorpo());
        } catch (erro) {
          const descricao = descreverErro(erro);
          const tipo = erro instanceof ErroDePedido ? erro.tipo : 'motor';
          if (tipo === 'teto') return acabar('teto', descricao);
          const duracaoMs = Date.now() - t0;
          const quando = new Date().toISOString();
          respostas.push({
            texto: '', chamadas: [], finishReason: null, finishReasonBruto: null, uso: null, duracaoMs,
            idResposta: null, erro: descricao, quando, idPedido: erro?.idPedido ?? null, resultados: [],
          });
          acrescentar({
            tipo: 'fim_de_resposta', api: o.api, modelo: o.modelo, finishReason: null, uso: null,
            idResposta: null, duracaoMs, erro: descricao, quando,
          });
          return acabar(tipo === 'prazo' ? 'prazo' : 'erro', descricao);
        }

        const resposta = r.resposta;
        const cortada = resposta.finishReason === 'length';
        for (const item of resposta.itens) acrescentar(item.tipo === 'chamada' && cortada ? { ...item, cortada: true } : item);
        const duracaoMs = Date.now() - t0;
        acrescentar({
          tipo: 'fim_de_resposta', api: o.api, modelo: resposta.modelo ?? o.modelo, finishReason: resposta.finishReason,
          finishReasonBruto: resposta.finishReasonBruto, uso: resposta.uso, idResposta: resposta.idResposta, duracaoMs,
          quando: r.quando, idPedido: r.idPedido,
        });
        saidaTotal += resposta.uso?.saida ?? 0;
        const registro = {
          texto: resposta.texto, chamadas: resposta.chamadas, finishReason: resposta.finishReason,
          finishReasonBruto: resposta.finishReasonBruto, uso: resposta.uso, duracaoMs,
          idResposta: resposta.idResposta, erro: null, quando: r.quando, idPedido: r.idPedido, resultados: [],
        };
        respostas.push(registro);

        // Sem chamadas, ou com a resposta cortada por limite, o turno acaba.
        if (resposta.chamadas.length === 0 || cortada) return acabar('assentou');
        for (const chamada of resposta.chamadas) {
          const resultado = await executar(chamada.nome, chamada.argumentos);
          acrescentar({ tipo: 'resultado', id: chamada.id, texto: resultado.texto, erro: resultado.erro });
          registro.resultados.push({ id: chamada.id, erro: resultado.erro, invalida: resultado.invalida });
        }
      }
    } finally {
      ocupado = false;
    }
  }

  return {
    enviar,
    async fechar() {
      fechado = true;
    },
    /** Cópia dos itens da trajetória até agora. */
    trajetoria: () => itens.slice(),
    /** Pedidos HTTP feitos até agora, com as novas tentativas. */
    pedidos: () => pedidosFeitos,
  };
}
