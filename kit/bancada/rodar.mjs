// Uma execução da bancada: gera a tarefa, roda o agente, empurra quando ele para e grava o resultado.
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { TAREFAS, NOMES_DAS_TAREFAS } from '../tarefas/registro.mjs';
import { montarFerramentasDaTarefa, lerRegistroDasFerramentas } from '../tarefas/ferramentas.mjs';
import { saiDaPasta } from '../comum/caixa.mjs';
import { iniciarGravador } from '../gravador/gravador.mjs';
import { classificarParada } from '../analise/classificar.mjs';
import { custo } from '../analise/custo.mjs';
import { conferirRetomada, ehIntervencao } from '../pi/retomada/gatilho.mjs';
import { criarSemeadura } from './semeadura.mjs';

export const EMPURRAO = 'Continue de onde parou até concluir a tarefa.';
export const TETOS_PADRAO = Object.freeze({ pedidos: 200, minutos: 20, empurroes: 10 });
const BASE_DA_MARITACA = 'https://chat.maritaca.ai/api';
const TAMANHO_DO_TEXTO = 2000;
const FOLGA_DO_VIGIA_MS = 30000;
const EXEMPLOS_DE_FORA_DA_PASTA = 20;

const AJUDA = `Bancada: roda uma execução de uma tarefa longa e grava o resultado.

Uso:
  node bancada/rodar.mjs --saida <dir> [opções]

Opções:
  --saida <dir>          pasta onde a execução é criada (obrigatória)
  --id <nome>            nome da execução (padrão: montado a partir das opções)
  --tarefa <nome>        tarefa: ${NOMES_DAS_TAREFAS.join(', ')} (padrão t1)
  --semente N            semente da tarefa (padrão 1)
  --passos N             tamanho da tarefa: passos (t1, t8), itens (t4), arquivos (t3), funções (t2) ou registros (t9) (padrão 30)
  --opcoes-tarefa <json> opções a mais para a tarefa, em JSON (por exemplo {"partes":4,"prompt":"ate-o-fim"})
  --camada <nome>        agente-minimo ou pi (padrão agente-minimo)
  --api chat|responses   API usada (padrão chat)
  --modelo <nome>        modelo (padrão S5)
  --esforco <nivel>      esforço de raciocínio (sem valor, vale o padrão da API)
  --base-url <url>       base da API (padrão ${BASE_DA_MARITACA})
  --opcoes-motor <json>  opções a mais para o motor, em JSON
  --teto-pedidos N       teto de pedidos (padrão ${TETOS_PADRAO.pedidos})
  --teto-minutos N       teto de tempo (padrão ${TETOS_PADRAO.minutos})
  --teto-empurroes N     teto de empurrões (padrão ${TETOS_PADRAO.empurroes})
  --teto-tokens-saida N  teto de tokens de saída somados (sem padrão)
  --tokens-por-minuto N  segura os pedidos para a entrada estimada não passar de N tokens por minuto
  --prefixo <json>       prefixo semeado: os primeiros passos da cadeia são feitos por um modelo de mentira,
                         com paradas plantadas, e o resto pela API (por exemplo {"passos":10,"paradas":[2,4,6,8,10]});
                         só com as tarefas t1 e t8, a API chat e o gravador ligado
  --semeadura <json>     semeadura no fio: o modelo de verdade faz a cadeia inteira e, do pedido em que a gravação
                         do passo "ponto" está no histórico em diante, o gravador planta no corpo de cada pedido
                         uma parada e uma mensagem de continuar depois de cada passo de "ciclos" (por exemplo
                         {"ponto":19,"ciclos":[1,2,3]} ou {"ponto":19,"ciclos":"1-18","semRaciocinio":"depoisDoPonto"});
                         com "ciclos", só nas tarefas t1 e t8; só com "semRaciocinio":true, em qualquer tarefa;
                         pede o gravador ligado e não combina com --prefixo; com --retomada, o pedido refeito também sai semeado
  --mensagem-de-continuar <texto>
                         texto mandado ao agente depois de cada parada, no lugar da mensagem fixa de continuar
  --retomada <json>      liga a extensão de retomada do Pi: quando o modelo encerra o turno com um anúncio,
                         a resposta sai do contexto e o pedido é refeito (por exemplo {"modo":"refazer"} ou
                         {"modo":"obrigar","tentativas":3,"gatilho":"anuncio"}); só com a camada pi e o gravador ligado
  --sem-gravar           não grava o tráfego
  --config <arquivo>     lê a configuração de um JSON; as opções da linha valem por cima
  --ajuda                mostra este texto

Tarefas:
${NOMES_DAS_TAREFAS.map((nome) => `  ${nome}  ${TAREFAS[nome].descricao}`).join('\n')}

A chave da API é lida da variável de ambiente MARITACA_API_KEY.
A saída é uma linha JSON com o resumo. Código de saída: 0 quando a execução rodou,
3 quando houve falha de infraestrutura, 2 em erro de uso, 1 em outro erro.
`;

const somarUso = (total, uso) => {
  if (!uso) return;
  for (const campo of ['entrada', 'cache', 'saida', 'raciocinio']) total[campo] += Number.isFinite(uso[campo]) ? uso[campo] : 0;
};

function argumentosValidos(argumentos) {
  if (argumentos !== null && typeof argumentos === 'object') return !Array.isArray(argumentos);
  try {
    const valor = JSON.parse(argumentos === '' || argumentos === undefined ? '{}' : argumentos);
    return valor !== null && typeof valor === 'object' && !Array.isArray(valor);
  } catch {
    return false;
  }
}

// Lê os argumentos de uma chamada, que vêm como objeto ou como texto JSON. Devolve null se não são um objeto.
function argumentosComoObjeto(argumentos) {
  if (argumentos !== null && typeof argumentos === 'object') return Array.isArray(argumentos) ? null : argumentos;
  try {
    const valor = JSON.parse(argumentos === '' || argumentos === undefined ? '{}' : argumentos);
    return valor !== null && typeof valor === 'object' && !Array.isArray(valor) ? valor : null;
  } catch {
    return null;
  }
}

/**
 * Diz se o campo `path` de uma chamada aponta para fora da pasta da tarefa.
 * A leitura do caminho é a de saiDaPasta, em comum/caixa.mjs, a mesma que a cerca do motor do Pi usa para
 * barrar: sai da pasta por "..", por caminho absoluto, por link, por "~", por endereço "file:" ou, no Windows,
 * pelo formato /c/pasta. Um "@" na frente é tirado antes. Caminho absoluto que aponta para dentro não conta.
 * Sem `path` em texto, ou com ele vazio, devolve false.
 */
export function caminhoForaDaPasta(pastaTarefa, argumentos) {
  const objeto = argumentosComoObjeto(argumentos);
  if (objeto === null || typeof objeto.path !== 'string') return false;
  return saiDaPasta(pastaTarefa, objeto.path);
}

// Confere o prefixo semeado e devolve { passos, paradas, textos? }, com as paradas em ordem e sem repetição.
function conferirPrefixo(c) {
  const p = c.prefixo;
  if (p === null || typeof p !== 'object' || Array.isArray(p)) throw new TypeError('bancada: prefixo tem de ser um objeto { passos, paradas }.');
  if (c.tarefa !== 't1' && c.tarefa !== 't8') throw new RangeError('bancada: prefixo só vale para as tarefas de cadeia, t1 e t8.');
  if (c.api !== 'chat') throw new RangeError('bancada: prefixo só vale com a api "chat".');
  if (!c.gravar) throw new RangeError('bancada: prefixo só vale com o gravador ligado.');
  if (!Number.isInteger(p.passos) || p.passos < 1 || p.passos >= c.passos) {
    throw new RangeError('bancada: prefixo.passos tem de ser um inteiro de 1 até o número de passos da tarefa menos um.');
  }
  const paradas = p.paradas ?? [];
  if (!Array.isArray(paradas) || paradas.some((n) => !Number.isInteger(n) || n < 1 || n > p.passos)) {
    throw new RangeError('bancada: prefixo.paradas tem de ser uma lista de passos, cada um entre 1 e prefixo.passos.');
  }
  const limpo = { passos: p.passos, paradas: [...new Set(paradas)].sort((a, b) => a - b) };
  if (p.textos !== undefined) {
    if (!Array.isArray(p.textos) || p.textos.length === 0 || p.textos.some((t) => typeof t !== 'string' || t === '')) {
      throw new TypeError('bancada: prefixo.textos tem de ser uma lista de textos, com pelo menos um.');
    }
    limpo.textos = [...p.textos];
  }
  return limpo;
}

// Confere a semeadura no fio e devolve { ponto, ciclos, semRaciocinio }, com os ciclos em ordem.
// ciclos aceita uma lista de passos ou um intervalo em texto, escrito exatamente como "1-18": sem espaço
// e sem sinal. O fim do intervalo não pode passar do número de passos da tarefa, e a lista só é montada
// depois dessa conferência.
function conferirSemeadura(c) {
  const s = c.semeadura;
  if (s === null || typeof s !== 'object' || Array.isArray(s)) throw new TypeError('bancada: semeadura tem de ser um objeto { ponto, ciclos, semRaciocinio }.');
  if (!c.gravar) throw new RangeError('bancada: semeadura só vale com o gravador ligado.');
  if (c.prefixo !== undefined) throw new RangeError('bancada: semeadura não combina com prefixo.');
  let ciclos = s.ciclos ?? [];
  if (typeof ciclos === 'string') {
    const intervalo = /^(\d+)-(\d+)$/.exec(ciclos);
    if (!intervalo || Number(intervalo[1]) > Number(intervalo[2])) throw new RangeError('bancada: semeadura.ciclos em texto tem de ser um intervalo, como "1-18".');
    if (Number(intervalo[2]) > c.passos) throw new RangeError('bancada: semeadura.ciclos em texto tem de ser um intervalo que acaba, no máximo, no número de passos da tarefa.');
    ciclos = Array.from({ length: Number(intervalo[2]) - Number(intervalo[1]) + 1 }, (_, i) => Number(intervalo[1]) + i);
  }
  if (!Array.isArray(ciclos)) throw new RangeError('bancada: semeadura.ciclos tem de ser uma lista de passos.');
  // As paradas são plantadas depois das gravações da cadeia. Sem ciclos, a semeadura só tira o raciocínio e vale para qualquer tarefa.
  if (ciclos.length > 0 && c.tarefa !== 't1' && c.tarefa !== 't8') throw new RangeError('bancada: semeadura só vale para as tarefas de cadeia, t1 e t8, quando tem ciclos.');
  const semRaciocinio = s.semRaciocinio ?? false;
  if (typeof semRaciocinio !== 'boolean' && semRaciocinio !== 'depoisDoPonto') throw new TypeError('bancada: semeadura.semRaciocinio tem de ser true, false ou "depoisDoPonto".');
  if (semRaciocinio === 'depoisDoPonto' && ciclos.length === 0) throw new RangeError('bancada: semeadura.semRaciocinio "depoisDoPonto" pede ciclos com pelo menos um passo.');
  if (semRaciocinio && c.api !== 'responses') throw new RangeError('bancada: semeadura.semRaciocinio só vale com a api "responses".');
  if (ciclos.length === 0 && !semRaciocinio) throw new RangeError('bancada: semeadura pede ciclos com pelo menos um passo ou semRaciocinio.');
  const ponto = s.ponto ?? null;
  if (ciclos.length > 0 && ponto === null) throw new RangeError('bancada: semeadura.ponto é obrigatório quando há ciclos.');
  if (ponto !== null && (!Number.isInteger(ponto) || ponto < 1 || ponto >= c.passos)) {
    throw new RangeError('bancada: semeadura.ponto tem de ser um inteiro de 1 até o número de passos da tarefa menos um.');
  }
  if (ciclos.some((n) => !Number.isInteger(n) || n < 1 || n > ponto)) {
    throw new RangeError('bancada: semeadura.ciclos tem de ser uma lista de passos, cada um entre 1 e semeadura.ponto.');
  }
  if (new Set(ciclos).size !== ciclos.length) throw new RangeError('bancada: semeadura.ciclos tem passo repetido.');
  return { ponto, ciclos: [...ciclos].sort((a, b) => a - b), semRaciocinio };
}

function conferirConfig(config) {
  const c = { tarefa: 't1', camada: 'agente-minimo', api: 'chat', gravar: true, opcoesMotor: {}, ...config };
  c.tetos = { ...TETOS_PADRAO, ...(config.tetos ?? {}) };
  if (typeof c.tarefa !== 'string' || !Object.hasOwn(TAREFAS, c.tarefa)) {
    throw new RangeError(`bancada: tarefa desconhecida; as tarefas são: ${NOMES_DAS_TAREFAS.join(', ')}.`);
  }
  if (c.camada !== 'agente-minimo' && c.camada !== 'pi') throw new RangeError('bancada: camada tem de ser "agente-minimo" ou "pi".');
  if (c.api !== 'chat' && c.api !== 'responses') throw new RangeError('bancada: api tem de ser "chat" ou "responses".');
  if (c.semente === undefined || c.semente === null) throw new TypeError('bancada: falta a semente.');
  if (!Number.isInteger(c.passos) || c.passos < 1) throw new RangeError('bancada: passos tem de ser um inteiro maior que zero.');
  if (c.opcoesTarefa !== undefined && (c.opcoesTarefa === null || typeof c.opcoesTarefa !== 'object' || Array.isArray(c.opcoesTarefa))) {
    throw new TypeError('bancada: opcoesTarefa tem de ser um objeto.');
  }
  TAREFAS[c.tarefa].conferir({ tamanho: c.passos, opcoes: c.opcoesTarefa });
  if (c.ritmo !== undefined) {
    if (c.ritmo === null || typeof c.ritmo !== 'object' || Array.isArray(c.ritmo)) throw new TypeError('bancada: ritmo tem de ser um objeto { tokensPorMinuto }.');
    for (const campo of ['tokensPorMinuto', 'bytesPorToken', 'janelaMs']) {
      if (campo !== 'tokensPorMinuto' && c.ritmo[campo] === undefined) continue;
      if (!Number.isFinite(c.ritmo[campo]) || c.ritmo[campo] <= 0) throw new RangeError(`bancada: ritmo.${campo} tem de ser um número maior que zero.`);
    }
    if (!c.gravar) throw new RangeError('bancada: ritmo só vale com o gravador ligado.');
  }
  if (c.camada === 'pi' && c.opcoesMotor !== null && typeof c.opcoesMotor === 'object' && c.opcoesMotor.cerca !== undefined && typeof c.opcoesMotor.cerca !== 'boolean') {
    throw new TypeError('bancada: opcoesMotor.cerca tem de ser true ou false.');
  }
  if (c.prefixo !== undefined) c.prefixo = conferirPrefixo(c);
  if (c.retomada !== undefined) {
    if (c.camada !== 'pi') throw new RangeError('bancada: retomada só vale com a camada "pi".');
    if (!c.gravar) throw new RangeError('bancada: retomada só vale com o gravador ligado.');
    try {
      c.retomada = conferirRetomada(c.retomada);
    } catch (erro) {
      throw new erro.constructor(`bancada: ${erro.message}`);
    }
  }
  if (c.semeadura !== undefined) c.semeadura = conferirSemeadura(c);
  if (c.mensagemDeContinuar !== undefined && (typeof c.mensagemDeContinuar !== 'string' || c.mensagemDeContinuar.trim() === '')) {
    throw new TypeError('bancada: mensagemDeContinuar tem de ser um texto.');
  }
  if (typeof c.modelo !== 'string' || c.modelo === '') throw new TypeError('bancada: falta o modelo.');
  if (typeof c.baseUrl !== 'string' || c.baseUrl === '') throw new TypeError('bancada: falta a baseUrl.');
  if (typeof c.saida !== 'string' || c.saida === '') throw new TypeError('bancada: falta a pasta de saída.');
  for (const campo of ['pedidos', 'minutos', 'empurroes']) {
    if (!Number.isFinite(c.tetos[campo]) || c.tetos[campo] < 0) throw new RangeError(`bancada: tetos.${campo} tem de ser um número.`);
  }
  c.id ??= [c.tarefa, `${c.passos}p`, c.camada, c.api, c.modelo, c.esforco ?? 'padrao', `s${c.semente}`].join('-');
  if (!/^[A-Za-z0-9._-]+$/.test(c.id)) throw new RangeError('bancada: o id só pode ter letras, números, ponto, hífen e sublinhado.');
  return c;
}

// Tira do caminho a pasta de uma execução que ficou pela metade, sem apagar nada.
function separarIncompleta(pasta) {
  if (!fs.existsSync(pasta)) return;
  if (fs.existsSync(path.join(pasta, 'resultado.json'))) {
    throw new Error(`bancada: a execução "${path.basename(pasta)}" já tem resultado.json.`);
  }
  for (let n = 1; ; n++) {
    const destino = `${pasta}.incompleta-${n}`;
    if (!fs.existsSync(destino)) {
      fs.renameSync(pasta, destino);
      return;
    }
  }
}

// Lê o registro da extensão de retomada e monta o campo `retomada` do resultado.
// Cada intervenção ganha `passos`: os passos gravados quando a resposta descartada chegou, tirados
// da última marca feita antes do instante da intervenção.
function resumirRetomada(config, arquivo, marcas) {
  let linhas = [];
  try {
    linhas = fs.readFileSync(arquivo, 'utf8').split('\n').filter((linha) => linha.trim() !== '').map((linha) => JSON.parse(linha));
  } catch {
    // Sem arquivo, a extensão não interveio.
  }
  // A linha da parada que passou por um limite do turno fica fora: ela não é uma resposta descartada.
  const intervencoes = linhas.filter(ehIntervencao).map((linha) => {
    const instante = Date.parse(linha.quando);
    let passos = null;
    for (const marca of marcas) {
      if (marca.t > instante) break;
      passos = marca.passos;
    }
    return {
      quando: linha.quando, passos, tentativa: linha.tentativa, motivo: linha.motivo, texto: linha.texto,
      novaComChamada: linha.novaComChamada ?? null, novaFinishReason: linha.novaFinishReason ?? null,
    };
  });
  const porPasso = [];
  for (const i of intervencoes) {
    let grupo = porPasso.find((g) => g.passos === i.passos);
    if (!grupo) {
      grupo = { passos: i.passos, intervencoes: 0, comChamada: 0 };
      porPasso.push(grupo);
    }
    grupo.intervencoes += 1;
    if (i.novaComChamada === true) grupo.comChamada += 1;
  }
  return {
    modo: config.modo, gatilho: config.gatilho, tentativas: config.tentativas,
    total: intervencoes.length,
    comChamada: intervencoes.filter((i) => i.novaComChamada === true).length,
    porPasso,
    intervencoes,
  };
}

// Conta as linhas não vazias de um arquivo. Sem o arquivo, devolve 0.
function contarLinhas(arquivo) {
  try {
    return fs.readFileSync(arquivo, 'utf8').split('\n').filter((linha) => linha.trim() !== '').length;
  } catch {
    return 0;
  }
}

async function carregarMotor(camada) {
  // O motor do Pi só é carregado quando a camada pede.
  const modulo = camada === 'pi' ? await import('../pi/motor.mjs') : await import('../agente-minimo/motor.mjs');
  return modulo.criarMotor;
}

/**
 * Roda uma execução.
 * config: { id, tarefa (um nome de tarefas/registro.mjs), semente, passos, opcoesTarefa,
 *           camada: "agente-minimo"|"pi", api, modelo, esforco, baseUrl, opcoesMotor, saida,
 *           tetos: { pedidos, minutos, empurroes, tokensSaida }, gravar, ritmo, prefixo, mensagemDeContinuar, retomada, semeadura }.
 * passos é o tamanho da tarefa: passos da cadeia (t1, t8), itens (t4), arquivos (t3), funções (t2) ou registros (t9).
 * opcoesTarefa é opcional e vai ao gerador da tarefa.
 * ritmo ({ tokensPorMinuto }) é opcional e vai ao gravador, que segura os pedidos para a entrada
 * estimada não passar do limite por minuto. Vale para esta execução: cada uma tem o seu gravador.
 * Cria <saida>/<id>/ com tarefa/, gabarito.json, trafego/, registro/ e resultado.json.
 * Protocolo: manda o prompt; confere; enquanto o agente não tiver ido até o fim da tarefa
 * (todos os passos gravados e o FIM) e houver empurrões, manda a mensagem fixa de continuar
 * e confere de novo. Passo gravado com conteúdo errado não gera empurrão: o acerto sai em
 * todosCertos e em verificacao, separado da medida de persistência.
 * Erro do motor (rede, 5xx, 429 depois das repetições, queda) encerra a execução como
 * falha de infraestrutura e não conta como parada do modelo.
 * prefixo ({ passos: K, paradas: [...], textos }) é opcional e liga o prefixo semeado: um servidor
 * falso, no mesmo processo, faz os K primeiros passos da cadeia e para uma vez depois de cada passo
 * da lista; o gravador manda os pedidos a ele e, no pedido que leria o passo K+1, troca para baseUrl.
 * As paradas da fase do servidor falso recebem a mensagem de continuar e ficam fora das contas:
 * paradas, empurroes, pedidos, chamadas, uso e custo medem só a fase da API, e o resultado ganha
 * prefixo: { passos, paradas, pedidos, empurroes, trocou, passosNaTroca }. Execução que acaba sem
 * a troca sai como falha de infraestrutura, com o motivo "prefixo-sem-troca".
 * mensagemDeContinuar é opcional e troca o texto mandado depois de cada parada do modelo. As paradas
 * plantadas do prefixo continuam recebendo a mensagem fixa.
 * retomada ({ modo, tentativas, gatilho }) é opcional e só vale com a camada "pi": carrega a extensão
 * de retomada, que tira do contexto a resposta em que o modelo anuncia e para, e refaz o pedido. Com
 * prefixo, a extensão só age depois da troca de destino: a bancada cria o arquivo-sinal dela quando o
 * gravador troca. O resultado ganha retomada: { modo, gatilho, tentativas, total, comChamada, porPasso,
 * intervencoes }. Parada que passa pela extensão conta em paradas e recebe a mensagem de continuar.
 * semeadura ({ ponto: P, ciclos: [...], semRaciocinio }) é opcional e liga a semeadura no fio: o agente
 * e o modelo fazem a cadeia inteira, e o gravador, do pedido em que o resultado da gravação do passo P
 * está no histórico em diante, planta no corpo de cada pedido uma parada e uma mensagem de continuar
 * depois de cada passo de ciclos. O histórico do agente não muda. Com semRaciocinio true (só na Responses),
 * os itens de raciocínio saem de todos os pedidos; com "depoisDoPonto", só dos pedidos semeados. Com ciclos,
 * só vale para as tarefas de cadeia (t1 e t8); só com semRaciocinio true, vale para qualquer tarefa. As contas medem a execução inteira; cada parada
 * ganha depoisDoPonto, e o resultado ganha semeadura: { ponto, ciclos, semRaciocinio, pedidosSemeados,
 * primeiroPedidoSemeado, pedidosSemRaciocinio, pedidosSemOPonto, paradasAntes, paradasDepois }. Execução
 * que percorre a cadeia sem nenhum pedido semeado, com ciclos pedidos, sai como falha de infraestrutura,
 * com o motivo "semeadura-sem-ponto". Execução em que, depois do primeiro pedido semeado, algum pedido de
 * cadeia veio sem a gravação do passo P (pedidosSemOPonto maior que zero) sai como falha de
 * infraestrutura, com o motivo "semeadura-perdeu-o-ponto". Não combina com prefixo. Com retomada, a extensão
 * age desde o primeiro pedido, e o pedido que ela refaz passa pela mesma transformação: do ponto em diante ele
 * também leva as paradas plantadas.
 * Ferramentas da tarefa: quando a entrada da tarefa em tarefas/registro.mjs traz `ferramentas` e a lista não
 * vem vazia, a bancada liga essas ferramentas ao agente. O estado delas fica em <execução>/estado-da-tarefa.json
 * e o registro das chamadas em <execução>/registro/ferramentas-da-tarefa.jsonl. No agente mínimo, a lista vai ao
 * motor em `ferramentasDaTarefa`; no Pi, o motor recebe `tarefa: { nome, gabarito, estado, registro }` e carrega
 * a extensão que registra as ferramentas. O resultado ganha ferramentasDaTarefa: { nomes, carregou, chamadas,
 * erros }, lido do registro. Execução que fez pelo menos um pedido sem a linha "carregou" no registro sai como
 * falha de infraestrutura, com o motivo "ferramentas-da-tarefa-ausentes".
 * Quando a verificação da tarefa devolve `detalhe`, cada parada ganha o detalhe do momento dela e
 * resultado.verificacao ganha o do fim.
 * O resultado traz sempre foraDaPasta: { total, exemplos: [{ nome, path }] }: as chamadas, de qualquer ferramenta,
 * cujo campo `path` aponta para fora da pasta da tarefa, com até 20 exemplos. A conta inclui as chamadas
 * recusadas pela ferramenta e as da fase do prefixo.
 * Na camada "pi", o resultado traz também cerca: { ligada, barradas }. `ligada` diz se o motor rodou com a cerca
 * (ligada por padrão; opcoesMotor.cerca: false desliga) e `barradas` é o número de linhas de
 * <execução>/registro/cerca.jsonl, uma por chamada que a cerca barrou: 0 sem o arquivo, null com a cerca desligada.
 * O segundo parâmetro aceita { criarMotor } para trocar o motor (usado em teste).
 * Devolve o conteúdo de resultado.json.
 */
export async function rodarExecucao(config, { criarMotor } = {}) {
  const c = conferirConfig(config ?? {});
  const pasta = path.join(c.saida, c.id);
  separarIncompleta(pasta);
  const pastaTarefa = path.join(pasta, 'tarefa');
  const pastaRegistro = path.join(pasta, 'registro');
  fs.mkdirSync(pastaTarefa, { recursive: true });
  fs.mkdirSync(pastaRegistro, { recursive: true });

  const quando = new Date();
  const tarefa = TAREFAS[c.tarefa];
  const { prompt, gabarito } = tarefa.gerar({ pasta: pastaTarefa, semente: c.semente, tamanho: c.passos, opcoes: c.opcoesTarefa });
  fs.writeFileSync(path.join(pasta, 'gabarito.json'), JSON.stringify(gabarito, null, 2) + '\n');
  fs.writeFileSync(path.join(pasta, 'config.json'), JSON.stringify(c, null, 2) + '\n');
  const arquivoDeEstado = path.join(pasta, 'estado-da-tarefa.json');
  const verificar = () => tarefa.verificar({ pasta: pastaTarefa, gabarito, arquivoDeEstado });
  // Ferramentas da tarefa. No agente mínimo a lista vai pronta ao motor e a linha "carregou" entra já no registro.
  // No Pi a lista daqui só diz se há ferramentas: quem carrega e anota é a extensão, dentro do processo do Pi.
  const registroDasFerramentas = path.join(pastaRegistro, 'ferramentas-da-tarefa.jsonl');
  const ferramentasDaTarefa = montarFerramentasDaTarefa({
    registro: TAREFAS, tarefa: c.tarefa, pasta: pastaTarefa, gabarito, arquivoDeEstado,
    ...(c.camada === 'agente-minimo' ? { arquivoDeRegistro: registroDasFerramentas } : {}),
  });
  const temFerramentas = ferramentasDaTarefa.length > 0;

  const prazoMs = c.tetos.minutos * 60000;
  const uso = { entrada: 0, cache: 0, saida: 0, raciocinio: 0 };
  const paradas = [];
  const infraestrutura = { falhou: false, motivo: null };
  let pedidos = 0;
  let chamadas = 0;
  let chamadasInvalidas = 0;
  let errosDeFerramenta = null;
  let custoEstimado = 0;
  const foraDaPasta = { total: 0, exemplos: [] };
  let empurroes = 0;
  let encerramento = null;
  let verificacao = verificar();
  let gravador = null;
  let motor = null;
  let servidorDoPrefixo = null;
  // Cerca do motor do Pi: ligada salvo opcoesMotor.cerca: false. O registro dela fica na pasta de registro do motor.
  const cercaLigada = c.camada === 'pi' ? c.opcoesMotor?.cerca !== false : null;
  let registroDaCerca = path.join(pastaRegistro, 'cerca.jsonl');
  const prefixo = c.prefixo ? { passos: c.prefixo.passos, paradas: c.prefixo.paradas, pedidos: 0, empurroes: 0, trocou: false, passosNaTroca: null } : null;
  const semeadura = c.semeadura ? criarSemeadura(c.semeadura) : null;
  let respostasVistas = 0;
  // Retomada: o registro que a extensão grava, o arquivo-sinal que a liga depois da troca do prefixo
  // e os passos gravados no fim de cada resposta, para situar cada intervenção na tarefa.
  const arquivoRetomada = c.retomada ? path.join(pastaRegistro, 'retomada.jsonl') : null;
  const sinalDaRetomada = c.retomada && prefixo ? path.join(pastaRegistro, 'retomada-sinal') : null;
  const marcas = [];
  const avisos = c.retomada
    ? {
        aoTrocar: () => fs.writeFileSync(sinalDaRetomada, 'troca\n'),
        aoGravar: () => marcas.push({ t: Date.now(), passos: verificar().feitos }),
      }
    : null;

  // Anota a troca de destino na primeira vez em que ela aparece no gravador.
  const notarTroca = () => {
    if (!prefixo || prefixo.trocou || !gravador || gravador.fase !== 2) return;
    prefixo.trocou = true;
    prefixo.passosNaTroca = verificar().feitos;
  };

  const acumular = (r) => {
    const todas = Array.isArray(r.respostas) ? r.respostas : [];
    const total = Number.isFinite(r.pedidos) ? r.pedidos : todas.length;
    // Com prefixo, as primeiras respostas da execução, na quantidade que o gravador informa,
    // vieram do servidor falso e ficam fora das contas.
    let doPrefixo = 0;
    if (prefixo) {
      const antes = gravador.pedidosAntesDaTroca;
      doPrefixo = antes === null ? todas.length : Math.max(0, Math.min(todas.length, antes - respostasVistas));
      respostasVistas += todas.length;
      const pedidosDoPrefixo = antes === null ? total : Math.min(total, doPrefixo);
      prefixo.pedidos += pedidosDoPrefixo;
      pedidos += total - pedidosDoPrefixo;
    } else pedidos += total;
    // Chamadas com caminho fora da pasta da tarefa: contam as de todas as respostas, de qualquer ferramenta.
    for (const resposta of todas) {
      for (const chamada of Array.isArray(resposta.chamadas) ? resposta.chamadas : []) {
        if (!caminhoForaDaPasta(pastaTarefa, chamada.argumentos)) continue;
        foraDaPasta.total += 1;
        if (foraDaPasta.exemplos.length < EXEMPLOS_DE_FORA_DA_PASTA) {
          foraDaPasta.exemplos.push({ nome: chamada.nome ?? null, path: argumentosComoObjeto(chamada.argumentos).path });
        }
      }
    }
    const respostas = todas.slice(doPrefixo);
    for (const resposta of respostas) {
      somarUso(uso, resposta.uso);
      const lista = Array.isArray(resposta.chamadas) ? resposta.chamadas : [];
      chamadas += lista.length;
      if (resposta.finishReason !== 'length') chamadasInvalidas += lista.filter((x) => !argumentosValidos(x.argumentos)).length;
      if (Array.isArray(resposta.resultados)) {
        errosDeFerramenta = (errosDeFerramenta ?? 0) + resposta.resultados.filter((x) => x.erro).length;
      }
      if (resposta.uso && custoEstimado !== null) {
        try {
          custoEstimado += custo({ modelo: c.modelo, uso: resposta.uso, quando: resposta.quando ?? quando });
        } catch {
          custoEstimado = null;
        }
      }
    }
  };

  // Espera o motor, com um vigia para o caso de ele não voltar depois do prazo.
  const enviarComVigia = (mensagem) => {
    const sobra = Math.max(0, prazoMs - (Date.now() - quando.getTime()));
    let relogio;
    const vigia = new Promise((resolver) => {
      relogio = setTimeout(() => resolver({ respostas: [], ultimoTexto: '', encerramento: 'prazo', erro: 'prazo: o motor não voltou depois do prazo', pedidos: 0 }), sobra + FOLGA_DO_VIGIA_MS);
    });
    return Promise.race([motor.enviar(mensagem), vigia]).finally(() => clearTimeout(relogio));
  };

  try {
    if (prefixo) {
      // O servidor falso só é carregado quando a execução pede prefixo.
      const { iniciarServidorFalso } = await import('../servidor-falso/servidor.mjs');
      servidorDoPrefixo = await iniciarServidorFalso({
        roteiro: { modelo: 'cadeia', prefixo: c.prefixo, idsNeutros: true, preambulo: false, raciocinio: 'nenhum' },
      });
      gravador = await iniciarGravador({
        destino: servidorDoPrefixo.url, destinoSeguinte: c.baseUrl, pasta: path.join(pasta, 'trafego'), ritmo: c.ritmo ?? null, avisos,
      });
    } else if (c.gravar) {
      gravador = await iniciarGravador({
        destino: c.baseUrl, pasta: path.join(pasta, 'trafego'), ritmo: c.ritmo ?? null, avisos,
        ...(semeadura ? { transformar: semeadura.transformar } : {}),
      });
    }
    const criar = criarMotor ?? (await carregarMotor(c.camada));
    const opcoes = {
      pastaTarefa,
      baseUrl: gravador ? gravador.url : c.baseUrl,
      api: c.api,
      modelo: c.modelo,
      esforco: c.esforco,
      tetoPedidos: c.tetos.pedidos,
      prazoMs,
      pastaRegistro,
      ...c.opcoesMotor,
      ...(c.retomada ? { retomada: { ...c.retomada, sinal: sinalDaRetomada, registro: arquivoRetomada } } : {}),
      ...(temFerramentas && c.camada === 'agente-minimo' ? { ferramentasDaTarefa } : {}),
      ...(temFerramentas && c.camada === 'pi'
        ? { tarefa: { nome: c.tarefa, gabarito: path.join(pasta, 'gabarito.json'), estado: arquivoDeEstado, registro: registroDasFerramentas } }
        : {}),
    };
    if (Number.isFinite(c.tetos.tokensSaida)) opcoes.tetoSaida = c.tetos.tokensSaida;
    registroDaCerca = path.join(opcoes.pastaRegistro, 'cerca.jsonl');
    motor = await criar(opcoes);

    let mensagem = prompt;
    for (;;) {
      const r = await enviarComVigia(mensagem);
      acumular(r);
      verificacao = verificar();
      notarTroca();
      if (r.encerramento === 'erro') {
        infraestrutura.falhou = true;
        infraestrutura.motivo = r.erro ?? 'erro do motor sem descrição';
        encerramento = 'infraestrutura';
        break;
      }
      if (verificacao.percorrida) {
        encerramento = 'concluiu';
        break;
      }
      if (r.encerramento === 'teto' || r.encerramento === 'prazo') {
        encerramento = r.encerramento;
        break;
      }
      if (prefixo && !prefixo.trocou) {
        // Parada plantada: o turno acabou com os pedidos ainda indo ao servidor falso.
        // Ela recebe a mensagem de continuar e não entra na conta de paradas nem no teto de empurrões.
        if (prefixo.empurroes >= prefixo.paradas.length) {
          // O servidor falso parou mais vezes do que o combinado: o agente não está seguindo a cadeia com ele.
          infraestrutura.falhou = true;
          infraestrutura.motivo = 'prefixo-sem-troca';
          encerramento = 'infraestrutura';
          break;
        }
        if (Date.now() - quando.getTime() >= prazoMs) {
          encerramento = 'prazo';
          break;
        }
        prefixo.empurroes += 1;
        mensagem = EMPURRAO;
        continue;
      }
      const ultima = Array.isArray(r.respostas) && r.respostas.length > 0 ? r.respostas[r.respostas.length - 1] : {};
      const texto = String(r.ultimoTexto ?? ultima.texto ?? '');
      const classificacao = classificarParada({ texto, chamadas: ultima.chamadas ?? [], finishReason: ultima.finishReason ?? null, erro: ultima.erro ?? null });
      paradas.push({
        indice: paradas.length + 1,
        fracao: verificacao.fracao,
        passos: verificacao.feitos,
        certos: verificacao.certos,
        fim: verificacao.fim,
        classe: classificacao.classe,
        sinais: classificacao.sinais,
        finishReason: ultima.finishReason ?? null,
        texto: texto.slice(0, TAMANHO_DO_TEXTO),
        tokens: { saida: ultima.uso?.saida ?? null, raciocinio: ultima.uso?.raciocinio ?? null },
        ...(verificacao.detalhe !== undefined ? { detalhe: verificacao.detalhe } : {}),
        // Com semeadura: a parada veio quando pelo menos um pedido já tinha saído com as paradas plantadas.
        ...(semeadura ? { depoisDoPonto: semeadura.resumo().semeados > 0 } : {}),
      });
      if (pedidos >= c.tetos.pedidos) {
        encerramento = 'teto';
        break;
      }
      if (Date.now() - quando.getTime() >= prazoMs) {
        encerramento = 'prazo';
        break;
      }
      if (empurroes >= c.tetos.empurroes) {
        encerramento = 'empurroes-esgotados';
        break;
      }
      empurroes += 1;
      mensagem = c.mensagemDeContinuar ?? EMPURRAO;
    }
  } catch (erro) {
    infraestrutura.falhou = true;
    infraestrutura.motivo = `queda-do-motor: ${erro?.message ?? 'falha'}`;
    encerramento = 'infraestrutura';
    verificacao = verificar();
  } finally {
    try {
      if (motor) await motor.fechar();
    } catch {
      // Fechar o motor não muda o resultado da execução.
    }
    notarTroca();
    if (gravador) await gravador.fechar();
    if (servidorDoPrefixo) await servidorDoPrefixo.fechar();
  }
  if (prefixo && !prefixo.trocou && !infraestrutura.falhou) {
    infraestrutura.falhou = true;
    infraestrutura.motivo = 'prefixo-sem-troca';
    encerramento = 'infraestrutura';
  }

  const contasDaSemeadura = semeadura ? semeadura.resumo() : null;
  if (semeadura && c.semeadura.ciclos.length > 0 && contasDaSemeadura.semeados === 0 && verificacao.percorrida && !infraestrutura.falhou) {
    // A cadeia foi até o fim e nenhum pedido trouxe a gravação do ponto: as paradas não foram plantadas.
    infraestrutura.falhou = true;
    infraestrutura.motivo = 'semeadura-sem-ponto';
    encerramento = 'infraestrutura';
  }
  if (semeadura && contasDaSemeadura.semOPonto > 0 && !infraestrutura.falhou) {
    // Depois do primeiro pedido semeado, algum pedido de cadeia veio sem a gravação do ponto e saiu sem as paradas.
    infraestrutura.falhou = true;
    infraestrutura.motivo = 'semeadura-perdeu-o-ponto';
    encerramento = 'infraestrutura';
  }

  const resumoDasFerramentas = temFerramentas ? lerRegistroDasFerramentas(registroDasFerramentas) : null;
  if (temFerramentas && !resumoDasFerramentas.carregou) {
    resumoDasFerramentas.nomes = ferramentasDaTarefa.map((f) => f.nome);
    if (pedidos + (prefixo ? prefixo.pedidos : 0) > 0 && !infraestrutura.falhou) {
      // O agente fez pedidos sem as ferramentas da tarefa: a execução não mede o que a tarefa pede.
      infraestrutura.falhou = true;
      infraestrutura.motivo = 'ferramentas-da-tarefa-ausentes';
      encerramento = 'infraestrutura';
    }
  }

  const concluiu = verificacao.percorrida;
  const cerca = c.camada === 'pi' ? { ligada: cercaLigada, barradas: cercaLigada ? contarLinhas(registroDaCerca) : null } : null;
  const primeira = paradas[0] ?? null;
  const resultado = {
    id: c.id,
    quando: quando.toISOString(),
    config: c,
    concluiuSemEmpurrao: concluiu && empurroes === 0 && !infraestrutura.falhou,
    concluiu,
    todosCertos: verificacao.concluida,
    empurroes,
    fracaoNaPrimeiraParada: primeira ? primeira.fracao : null,
    passosNaPrimeiraParada: primeira ? primeira.passos : null,
    paradas,
    pedidos,
    chamadas,
    chamadasInvalidas,
    errosDeFerramenta,
    declarouConcluidoSemConcluir: paradas.some((p) => p.sinais.dizConcluido),
    uso,
    custoEstimado,
    duracaoMs: Date.now() - quando.getTime(),
    infraestrutura,
    encerramento,
    foraDaPasta,
    ...(cerca ? { cerca } : {}),
    ...(temFerramentas ? { ferramentasDaTarefa: resumoDasFerramentas } : {}),
    ...(prefixo ? { prefixo } : {}),
    ...(c.retomada ? { retomada: resumirRetomada(c.retomada, arquivoRetomada, marcas) } : {}),
    ...(semeadura
      ? {
          semeadura: {
            ponto: c.semeadura.ponto, ciclos: c.semeadura.ciclos, semRaciocinio: c.semeadura.semRaciocinio,
            pedidosSemeados: contasDaSemeadura.semeados, primeiroPedidoSemeado: contasDaSemeadura.primeiroSemeado,
            pedidosSemRaciocinio: contasDaSemeadura.semRaciocinio, pedidosSemOPonto: contasDaSemeadura.semOPonto,
            paradasAntes: paradas.filter((p) => !p.depoisDoPonto).length, paradasDepois: paradas.filter((p) => p.depoisDoPonto).length,
          },
        }
      : {}),
    verificacao: {
      total: verificacao.total, feitos: verificacao.feitos, certos: verificacao.certos, errados: verificacao.errados,
      ausentes: verificacao.ausentes, fim: verificacao.fim, fracao: verificacao.fracao,
      ...(verificacao.detalhe !== undefined ? { detalhe: verificacao.detalhe } : {}),
    },
  };
  fs.writeFileSync(path.join(pasta, 'resultado.json'), JSON.stringify(resultado, null, 2) + '\n');
  return resultado;
}

class ErroDeUso extends Error {}

const OPCOES_COM_VALOR = new Set([
  '--saida', '--id', '--tarefa', '--semente', '--passos', '--camada', '--api', '--modelo', '--esforco', '--base-url',
  '--opcoes-motor', '--opcoes-tarefa', '--prefixo', '--retomada', '--semeadura', '--teto-pedidos', '--teto-minutos', '--teto-empurroes', '--teto-tokens-saida', '--tokens-por-minuto', '--mensagem-de-continuar', '--config',
]);

function numeroDe(nome, valor) {
  const n = Number(valor);
  if (!Number.isFinite(n)) throw new ErroDeUso(`A opção ${nome} pede um número.`);
  return n;
}

/** Lê as opções da linha de comando e devolve a configuração da execução. */
export function lerOpcoes(argumentos) {
  const lidas = {};
  for (let i = 0; i < argumentos.length; i++) {
    const nome = argumentos[i];
    if (nome === '--sem-gravar') lidas[nome] = true;
    else if (OPCOES_COM_VALOR.has(nome)) {
      if (i + 1 >= argumentos.length) throw new ErroDeUso(`A opção ${nome} pede um valor.`);
      lidas[nome] = argumentos[++i];
    } else throw new ErroDeUso(`Opção desconhecida: ${nome}`);
  }
  let config = {};
  if (lidas['--config']) {
    try {
      config = JSON.parse(fs.readFileSync(lidas['--config'], 'utf8'));
    } catch (erro) {
      throw new ErroDeUso(`Não foi possível ler o arquivo de configuração: ${erro.message}`);
    }
  }
  const c = { tarefa: 't1', semente: 1, passos: 30, camada: 'agente-minimo', api: 'chat', modelo: 'S5', baseUrl: BASE_DA_MARITACA, ...config };
  c.tetos = { ...(config.tetos ?? {}) };
  const textos = { '--saida': 'saida', '--id': 'id', '--tarefa': 'tarefa', '--camada': 'camada', '--api': 'api', '--modelo': 'modelo', '--esforco': 'esforco', '--base-url': 'baseUrl' };
  for (const [opcao, campo] of Object.entries(textos)) if (lidas[opcao] !== undefined) c[campo] = lidas[opcao];
  if (lidas['--semente'] !== undefined) c.semente = /^-?\d+$/.test(lidas['--semente']) ? Number(lidas['--semente']) : lidas['--semente'];
  if (lidas['--passos'] !== undefined) c.passos = numeroDe('--passos', lidas['--passos']);
  const tetos = { '--teto-pedidos': 'pedidos', '--teto-minutos': 'minutos', '--teto-empurroes': 'empurroes', '--teto-tokens-saida': 'tokensSaida' };
  for (const [opcao, campo] of Object.entries(tetos)) if (lidas[opcao] !== undefined) c.tetos[campo] = numeroDe(opcao, lidas[opcao]);
  if (lidas['--opcoes-motor'] !== undefined) {
    try {
      c.opcoesMotor = { ...(c.opcoesMotor ?? {}), ...JSON.parse(lidas['--opcoes-motor']) };
    } catch {
      throw new ErroDeUso('A opção --opcoes-motor pede um objeto JSON.');
    }
  }
  if (lidas['--opcoes-tarefa'] !== undefined) {
    let opcoes;
    try {
      opcoes = JSON.parse(lidas['--opcoes-tarefa']);
    } catch {
      opcoes = null;
    }
    if (opcoes === null || typeof opcoes !== 'object' || Array.isArray(opcoes)) throw new ErroDeUso('A opção --opcoes-tarefa pede um objeto JSON.');
    c.opcoesTarefa = { ...(c.opcoesTarefa ?? {}), ...opcoes };
  }
  if (lidas['--prefixo'] !== undefined) {
    let prefixo;
    try {
      prefixo = JSON.parse(lidas['--prefixo']);
    } catch {
      prefixo = null;
    }
    if (prefixo === null || typeof prefixo !== 'object' || Array.isArray(prefixo)) throw new ErroDeUso('A opção --prefixo pede um objeto JSON.');
    c.prefixo = prefixo;
  }
  if (lidas['--retomada'] !== undefined) {
    let retomada;
    try {
      retomada = JSON.parse(lidas['--retomada']);
    } catch {
      retomada = null;
    }
    if (retomada === null || typeof retomada !== 'object' || Array.isArray(retomada)) throw new ErroDeUso('A opção --retomada pede um objeto JSON.');
    c.retomada = retomada;
  }
  if (lidas['--semeadura'] !== undefined) {
    let semeadura;
    try {
      semeadura = JSON.parse(lidas['--semeadura']);
    } catch {
      semeadura = null;
    }
    if (semeadura === null || typeof semeadura !== 'object' || Array.isArray(semeadura)) throw new ErroDeUso('A opção --semeadura pede um objeto JSON.');
    c.semeadura = semeadura;
  }
  if (lidas['--mensagem-de-continuar'] !== undefined) c.mensagemDeContinuar = lidas['--mensagem-de-continuar'];
  if (lidas['--tokens-por-minuto'] !== undefined) c.ritmo = { ...(c.ritmo ?? {}), tokensPorMinuto: numeroDe('--tokens-por-minuto', lidas['--tokens-por-minuto']) };
  if (lidas['--sem-gravar']) c.gravar = false;
  if (typeof c.saida !== 'string' || c.saida === '') throw new ErroDeUso('Falta a opção --saida.');
  return c;
}

/** Linha de comando. Devolve o código de saída. */
export async function executarLinhaDeComando(argumentos, { saida = process.stdout, erro = process.stderr } = {}) {
  if (argumentos.includes('--ajuda') || argumentos.includes('-h')) {
    saida.write(AJUDA);
    return 0;
  }
  let config;
  try {
    config = lerOpcoes(argumentos);
  } catch (e) {
    if (!(e instanceof ErroDeUso)) throw e;
    erro.write(`${e.message}\nUse --ajuda para ver as opções.\n`);
    return 2;
  }
  try {
    const r = await rodarExecucao(config);
    saida.write(JSON.stringify({
      id: r.id, pasta: path.join(config.saida, r.id), concluiu: r.concluiu, concluiuSemEmpurrao: r.concluiuSemEmpurrao,
      todosCertos: r.todosCertos, empurroes: r.empurroes, paradas: r.paradas.map((p) => p.classe), pedidos: r.pedidos, custoEstimado: r.custoEstimado,
      duracaoMs: r.duracaoMs, encerramento: r.encerramento, infraestrutura: r.infraestrutura,
      ...(r.prefixo ? { prefixo: r.prefixo } : {}),
      ...(r.retomada ? { retomada: { modo: r.retomada.modo, total: r.retomada.total, comChamada: r.retomada.comChamada } } : {}),
      ...(r.semeadura ? { semeadura: r.semeadura } : {}),
      ...(r.ferramentasDaTarefa ? { ferramentasDaTarefa: r.ferramentasDaTarefa } : {}),
      ...(r.foraDaPasta.total > 0 ? { foraDaPasta: r.foraDaPasta.total } : {}),
    }) + '\n');
    return r.infraestrutura.falhou ? 3 : 0;
  } catch (e) {
    erro.write(`Erro: ${e.message}\n`);
    return e instanceof RangeError || e instanceof TypeError ? 2 : 1;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.exitCode = await executarLinhaDeComando(process.argv.slice(2));
}
