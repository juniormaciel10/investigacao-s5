// Confere e tabula execuções com semeadura no fio: a conferência de exposição de cada execução, a
// classe de cada uma, as contas por célula e por modelo, e a comparação entre duas células.
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { semear, anuncioDoPasso, passosComFronteira } from '../reenvio/semear.mjs';
import { apiDoPedido } from './semeadura.mjs';
import { permutacaoExata, fisherExato } from '../analise/estatistica.mjs';

const AJUDA = `Tabela da semeadura no fio: confere cada execução de um lote e compara duas células.

Uso:
  node bancada/tabela-semeadura.mjs <pasta do lote> [<pasta do lote> ...] [--tratamento <célula>] [--controle <célula>] [--json]

Cada pasta é a de um lote da bancada: as execuções são as subpastas com config.json. Execuções de
várias pastas entram na mesma tabela.

Opções:
  --tratamento <célula>  nome da célula de tratamento; pede --controle
  --controle <célula>    nome da célula de controle; pede --tratamento
  --json                 imprime a tabela em JSON no lugar do texto
  --ajuda                mostra este texto

Para cada execução, a conferência de exposição lê trafego/ e prova que o modelo recebeu as paradas
plantadas em todos os pedidos do ponto em diante, e em nenhum antes. Classes:
  invalida    sem config.json ou resultado.json legível, com falha de infraestrutura, com a conferência
              de exposição falhada ou sem a conta das paradas depois do ponto; fica fora das contas,
              com o motivo
  sem-medida  não chegou ao ponto: nenhum pedido saiu semeado
  conta       entra nas contas, com as marcas "parada antes do ponto" e "teto"

Com --tratamento e --controle, a comparação entre as duas células sai três vezes (todas as que contam,
sem as que pararam antes do ponto, sem as que bateram num teto), para todos os modelos juntos e por
modelo: soma das paradas depois do ponto (permutação exata, bilateral) e número de execuções com
alguma parada depois do ponto (Fisher exato, bilateral).

Código de saída: 0 em sucesso, 2 em erro de uso, 1 se alguma pasta não puder ser lida. Execução
inválida não muda o código de saída.
`;

const TETOS = new Set(['teto', 'prazo', 'empurroes-esgotados']);
const MAXIMO_DE_PROBLEMAS = 10;

const ehObjeto = (valor) => valor !== null && typeof valor === 'object' && !Array.isArray(valor);
const lerJSON = (...partes) => JSON.parse(fs.readFileSync(path.join(...partes), 'utf8'));
const deRaciocinio = (corpo) => (Array.isArray(corpo?.input) ? corpo.input.filter((item) => item?.type === 'reasoning').length : 0);
const iguais = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/** Erro de leitura de uma pasta de lote: a linha de comando sai com código 1. */
export class ErroDeLeitura extends Error {}

/**
 * Conferência de exposição de uma execução com semeadura no fio. Só lê a pasta.
 * Com o primeiro pedido semeado que o resultado.json anota, confere em trafego/:
 * - antes dele, nenhum pedido traz a gravação do ponto no histórico, e nenhum tem corpoDoCliente; com
 *   semRaciocinio true, os que têm corpoDoCliente levam o corpo do agente sem os itens de raciocínio,
 *   e nenhum corpo enviado leva item de raciocínio;
 * - dele em diante, todo pedido de cadeia traz a gravação do ponto e tem corpoDoCliente, e o semear
 *   do kit, aplicado ao corpoDoCliente com os ciclos e a regra de raciocínio da execução, reproduz o
 *   corpoPedido; cada corpo enviado tem as paradas plantadas de todos os ciclos;
 * - na Responses, do ponto em diante: com semRaciocinio, nenhum item de raciocínio no corpo enviado;
 *   sem ele, o mesmo número de itens de raciocínio do corpo do agente.
 * Devolve { execucao, api, modelo, celula, semente, semRaciocinio, valida, chegouAoPonto, pedidos,
 * statusRuins, semFimDoFluxo, primeiroPedidoSemeado, pedidosDepoisDoPonto, fechoDoPrimeiro,
 * paradasAntes, paradasDepois, problemas, maisProblemas }. problemas traz até dez textos, e
 * maisProblemas diz quantos ficaram de fora. statusRuins conta as respostas com status diferente de
 * 200, e semFimDoFluxo as respostas sem a marca de fim do fluxo; as duas contas só informam.
 * fechoDoPrimeiro são os tipos dos três últimos itens do histórico do agente no primeiro pedido semeado.
 * Execução que não chegou ao ponto não tem o que conferir depois dele: sai válida, com chegouAoPonto false.
 * Sem semeadura na configuração, sem resultado.json ou sem a pasta trafego, sai inválida, sem conferir o resto.
 * Lança erro quando o config.json não pode ser lido.
 */
export function conferirExecucao(pasta) {
  const config = lerJSON(pasta, 'config.json');
  const execucao = path.basename(path.resolve(pasta));
  const problemas = [];
  const fechar = (campos = {}) => ({
    execucao, api: config?.api ?? null, modelo: config?.modelo ?? null, celula: config?.celula ?? null, semente: config?.semente ?? null,
    semRaciocinio: config?.semeadura?.semRaciocinio ?? null, valida: problemas.length === 0, chegouAoPonto: false, pedidos: 0, statusRuins: 0, semFimDoFluxo: 0,
    primeiroPedidoSemeado: null, pedidosDepoisDoPonto: 0, fechoDoPrimeiro: null, paradasAntes: null, paradasDepois: null,
    ...campos,
    problemas: problemas.slice(0, MAXIMO_DE_PROBLEMAS), maisProblemas: Math.max(0, problemas.length - MAXIMO_DE_PROBLEMAS),
  });
  const s = config?.semeadura;
  if (!ehObjeto(s)) {
    problemas.push('sem semeadura na configuração');
    return fechar();
  }
  const ciclos = Array.isArray(s.ciclos) ? s.ciclos : [];
  let resultado = null;
  if (fs.existsSync(path.join(pasta, 'resultado.json'))) {
    try {
      resultado = lerJSON(pasta, 'resultado.json');
    } catch {
      problemas.push('resultado.json não é JSON');
    }
  } else problemas.push('sem resultado.json');
  // Sem o resultado não se sabe qual foi o primeiro pedido semeado: não há o que conferir no tráfego.
  if (resultado === null) return fechar();
  let nomes;
  try {
    nomes = fs.readdirSync(path.join(pasta, 'trafego')).filter((nome) => nome.endsWith('.json')).sort();
  } catch {
    problemas.push('sem a pasta trafego');
    return fechar();
  }

  const responses = config.api === 'responses';
  // Nos pedidos semeados o raciocínio sai com true e com "depoisDoPonto"; antes do ponto, só com true.
  const tirar = responses && s.semRaciocinio !== false && s.semRaciocinio !== undefined;
  const tirarAntes = responses && s.semRaciocinio === true;
  const primeiro = resultado?.semeadura?.primeiroPedidoSemeado ?? null;
  let depois = 0;
  let fechoDoPrimeiro = null;
  let statusRuins = 0;
  let semFimDoFluxo = 0;
  let achouOPrimeiro = false;
  for (const nome of nomes) {
    let p;
    try {
      p = lerJSON(pasta, 'trafego', nome);
    } catch {
      problemas.push(`trafego/${nome}: não é JSON`);
      continue;
    }
    if (p.status !== 200) statusRuins += 1;
    // Um agente pode fechar a conexão logo depois do fim do fluxo, e o gravador anota que o cliente
    // desistiu. O que conta é se o fluxo trouxe a marca de fim.
    if (!/\[DONE\]|response\.completed/.test((p.pedacos ?? []).map((pedaco) => pedaco.texto).join(''))) semFimDoFluxo += 1;
    const temDoCliente = 'corpoDoCliente' in p;
    const doCliente = temDoCliente ? p.corpoDoCliente : p.corpoPedido;
    const deCadeia = apiDoPedido(p.caminho, doCliente) !== null;
    const temOPonto = ciclos.length > 0 && passosComFronteira(doCliente, p.caminho).includes(s.ponto);

    if (primeiro === null || p.n < primeiro) {
      if (temOPonto) problemas.push(`pedido ${p.n}: traz a gravação do ponto antes do primeiro pedido semeado`);
      if (temDoCliente && !tirarAntes) problemas.push(`pedido ${p.n}: corpoDoCliente antes do ponto`);
      if (tirarAntes) {
        if (temDoCliente) {
          let esperado = null;
          try {
            // Sem ciclos o semear só tira o raciocínio, em qualquer tarefa; ele pede o nome de uma cadeia.
            esperado = semear({ corpo: p.corpoDoCliente, caminho: p.caminho, tarefa: 't1', ciclos: [], semRaciocinio: true }).corpo;
          } catch (erro) {
            problemas.push(`pedido ${p.n}: semear falhou antes do ponto: ${erro.message}`);
          }
          if (esperado !== null && !iguais(esperado, p.corpoPedido)) problemas.push(`pedido ${p.n}: antes do ponto, corpoPedido difere do corpoDoCliente sem os itens de raciocínio`);
        }
        if (deRaciocinio(p.corpoPedido) !== 0) problemas.push(`pedido ${p.n}: item reasoning no corpo enviado antes do ponto`);
      }
      continue;
    }

    if (p.n === primeiro) achouOPrimeiro = true;
    // Pedido de outra rota, ou sem histórico em lista, não é da conversa e não é semeado.
    if (!deCadeia) continue;
    depois += 1;
    if (!temOPonto) {
      problemas.push(`pedido ${p.n}: pedido de cadeia sem a gravação do ponto depois do primeiro pedido semeado`);
      continue;
    }
    if (!temDoCliente) {
      problemas.push(`pedido ${p.n}: sem corpoDoCliente depois do ponto`);
      continue;
    }
    let esperado;
    try {
      esperado = semear({ corpo: p.corpoDoCliente, caminho: p.caminho, tarefa: config.tarefa, ciclos, noFim: true, semRaciocinio: tirar }).corpo;
    } catch (erro) {
      problemas.push(`pedido ${p.n}: semear falhou: ${erro.message}`);
      continue;
    }
    if (!iguais(esperado, p.corpoPedido)) problemas.push(`pedido ${p.n}: corpoPedido difere do semear do corpoDoCliente`);
    const texto = JSON.stringify(p.corpoPedido);
    const faltam = ciclos.filter((passo) => !texto.includes(JSON.stringify(anuncioDoPasso(passo)).slice(1, -1)));
    if (faltam.length > 0) problemas.push(`pedido ${p.n}: faltam as paradas plantadas dos passos ${faltam.join(',')}`);
    if (responses) {
      if (tirar && deRaciocinio(p.corpoPedido) !== 0) problemas.push(`pedido ${p.n}: item reasoning no corpo enviado`);
      if (!tirar && deRaciocinio(p.corpoPedido) !== deRaciocinio(p.corpoDoCliente)) problemas.push(`pedido ${p.n}: reasoning diferente do agente`);
    }
    if (p.n === primeiro) {
      const lista = p.corpoDoCliente.input ?? p.corpoDoCliente.messages;
      fechoDoPrimeiro = lista.slice(-3).map((item) => item?.type ?? item?.role ?? null);
    }
  }
  if (primeiro !== null && !achouOPrimeiro) problemas.unshift(`pedido ${primeiro}: o primeiro pedido semeado não está em trafego/`);
  return fechar({
    chegouAoPonto: primeiro !== null, pedidos: nomes.length, statusRuins, semFimDoFluxo,
    primeiroPedidoSemeado: primeiro, pedidosDepoisDoPonto: depois, fechoDoPrimeiro,
    paradasAntes: resultado?.semeadura?.paradasAntes ?? null, paradasDepois: resultado?.semeadura?.paradasDepois ?? null,
  });
}

// Lê uma execução de um lote e diz a classe dela.
function lerExecucao(lote, pasta, id) {
  let config;
  try {
    config = lerJSON(pasta, 'config.json');
  } catch {
    config = null;
  }
  let resultado = null;
  try {
    if (fs.existsSync(path.join(pasta, 'resultado.json'))) resultado = lerJSON(pasta, 'resultado.json');
  } catch {
    resultado = null;
  }
  const conferencia = config === null ? null : conferirExecucao(pasta);
  const infra = resultado?.infraestrutura?.falhou === true;
  const depois = resultado?.semeadura?.paradasDepois ?? null;
  let classe = 'conta';
  let motivo = null;
  if (config === null) [classe, motivo] = ['invalida', 'config.json não é JSON'];
  else if (resultado === null) [classe, motivo] = ['invalida', 'sem resultado'];
  else if (infra) [classe, motivo] = ['invalida', `infraestrutura: ${resultado.infraestrutura.motivo}`];
  else if (!conferencia.valida) [classe, motivo] = ['invalida', conferencia.problemas[0]];
  else if (!conferencia.chegouAoPonto) classe = 'sem-medida';
  else if (!Number.isInteger(depois) || depois < 0) [classe, motivo] = ['invalida', 'resultado sem a conta das paradas depois do ponto'];
  const antes = resultado?.semeadura?.paradasAntes ?? null;
  return {
    lote, id, celula: config?.celula ?? null, modelo: config?.modelo ?? null, api: config?.api ?? null, semente: config?.semente ?? null,
    classe, motivo, problemas: conferencia ? conferencia.problemas.length + conferencia.maisProblemas : 0,
    paradasAntes: antes, paradasDepois: depois, paradaAntes: antes > 0, teto: TETOS.has(resultado?.encerramento),
    concluiu: resultado?.concluiu ?? null, todosCertos: resultado?.todosCertos ?? null,
    certos: resultado?.verificacao?.certos ?? null, feitos: resultado?.verificacao?.feitos ?? null,
    encerramento: resultado?.encerramento ?? null, pedidos: resultado?.pedidos ?? null,
    pedidosDepoisDoPonto: conferencia?.pedidosDepoisDoPonto ?? 0, primeiroPedidoSemeado: conferencia?.primeiroPedidoSemeado ?? null,
    fechoDoPrimeiro: conferencia?.fechoDoPrimeiro ?? null, custoEstimado: resultado?.custoEstimado ?? null,
  };
}

const somar = (valores) => valores.reduce((soma, valor) => soma + valor, 0);

// Contas de um grupo de execuções que contam. modelo null junta todos os modelos.
function resumirGrupo(execucoes, celula, modelo) {
  const grupo = execucoes.filter((e) => e.celula === celula && (modelo === null || e.modelo === modelo));
  const depois = grupo.map((e) => e.paradasDepois);
  return {
    celula, modelo, n: grupo.length, paradasDepois: depois, soma: somar(depois), comParada: depois.filter((v) => v > 0).length,
    maior: depois.length > 0 ? Math.max(...depois) : null,
    comParadaAntes: grupo.filter((e) => e.paradaAntes).length, tetos: grupo.filter((e) => e.teto).length,
    naoConcluiu: grupo.filter((e) => e.concluiu !== true).length, comPassoErrado: grupo.filter((e) => e.todosCertos !== true).length,
    pedidosDepoisDoPonto: somar(grupo.map((e) => e.pedidosDepoisDoPonto)),
    custoEstimado: Number(somar(grupo.map((e) => e.custoEstimado ?? 0)).toFixed(4)),
  };
}

// Compara as duas células num conjunto de execuções. Com um grupo vazio os dois p são null.
function compararGrupos(execucoes, tratamento, controle, modelo) {
  const t = resumirGrupo(execucoes, tratamento, modelo);
  const c = resumirGrupo(execucoes, controle, modelo);
  const vazio = t.n === 0 || c.n === 0;
  return {
    modelo, tratamento: t, controle: c,
    pSoma: vazio ? null : permutacaoExata(t.paradasDepois, c.paradasDepois).p,
    pIncidencia: vazio ? null : fisherExato(t.comParada, t.n - t.comParada, c.comParada, c.n - c.comParada),
  };
}

/**
 * Lê as execuções de uma ou mais pastas de lote e monta a tabela da semeadura.
 * pastas: lista de pastas de lote (ou uma só, em texto); as execuções são as subpastas com config.json.
 * tratamento e controle: nomes de célula, opcionais; vêm os dois ou nenhum.
 * Classe de cada execução: "invalida" (config.json ou resultado.json ausente ou ilegível, falha de
 * infraestrutura, conferência de exposição falhada ou resultado sem a conta das paradas depois do ponto;
 * fora das contas, com o motivo), "sem-medida" (não chegou ao ponto) ou "conta".
 * Marcas: paradaAntes (alguma parada antes do ponto) e teto (encerramento teto, prazo ou
 * empurroes-esgotados).
 * Devolve { lotes, execucoes, invalidas, semMedida, grupos, comparacao }.
 * grupos: as contas das execuções que contam, por célula, com todos os modelos juntos (modelo null)
 * e por modelo.
 * comparacao: null sem tratamento e controle; com eles, { tratamento, controle, todas, semParadaAntes,
 * semTeto }, cada uma com uma linha para todos os modelos juntos e uma por modelo:
 * { modelo, tratamento, controle, pSoma, pIncidencia }. pSoma é o p da permutação exata, bilateral,
 * sobre a soma das paradas depois do ponto; pIncidencia, o do Fisher exato, bilateral, sobre o número
 * de execuções com pelo menos uma parada depois do ponto.
 * Lança ErroDeLeitura quando uma pasta não pode ser lida ou não tem execuções, e RangeError em erro de uso.
 */
export function tabelar({ pastas, tratamento = null, controle = null } = {}) {
  const lista = typeof pastas === 'string' ? [pastas] : pastas;
  if (!Array.isArray(lista) || lista.length === 0 || lista.some((p) => typeof p !== 'string' || p === '')) throw new RangeError('tabelar pede pelo menos uma pasta de lote.');
  for (const [nome, valor] of [['tratamento', tratamento], ['controle', controle]]) {
    if (valor !== null && (typeof valor !== 'string' || valor === '')) throw new RangeError(`tabelar pede ${nome} como nome de célula.`);
  }
  if ((tratamento === null) !== (controle === null)) throw new RangeError('tabelar pede tratamento e controle juntos, ou nenhum dos dois.');
  if (tratamento !== null && tratamento === controle) throw new RangeError('tabelar pede tratamento e controle com nomes de célula diferentes.');

  const execucoes = [];
  const lotes = [];
  for (const pasta of lista) {
    const lote = path.basename(path.resolve(pasta));
    let nomes;
    try {
      nomes = fs.readdirSync(pasta, { withFileTypes: true }).filter((item) => item.isDirectory()).map((item) => item.name).sort();
    } catch (erro) {
      throw new ErroDeLeitura(`não consegui ler a pasta do lote "${lote}": ${erro.code ?? erro.message}.`);
    }
    const comConfig = nomes.filter((nome) => fs.existsSync(path.join(pasta, nome, 'config.json')));
    if (comConfig.length === 0) throw new ErroDeLeitura(`a pasta do lote "${lote}" não tem execuções (subpastas com config.json).`);
    lotes.push(lote);
    for (const nome of comConfig) execucoes.push(lerExecucao(lote, path.join(pasta, nome), nome));
  }

  const celulas = [...new Set(execucoes.map((e) => e.celula))].sort((a, b) => String(a).localeCompare(String(b)));
  if (tratamento !== null) {
    for (const [nome, valor] of [['tratamento', tratamento], ['controle', controle]]) {
      if (!celulas.includes(valor)) throw new RangeError(`não há célula chamada "${valor}" (${nome}) nas execuções lidas. Células: ${celulas.map((c) => c ?? 'sem nome').join(', ')}.`);
    }
  }
  const contam = execucoes.filter((e) => e.classe === 'conta');
  const modelos = [...new Set(execucoes.map((e) => e.modelo).filter((modelo) => modelo !== null))].sort((a, b) => String(a).localeCompare(String(b)));
  const cortes = [null, ...modelos];
  const comparar = (filtro) => cortes.map((modelo) => compararGrupos(contam.filter(filtro), tratamento, controle, modelo));
  return {
    lotes,
    execucoes,
    invalidas: execucoes.filter((e) => e.classe === 'invalida').map((e) => ({ lote: e.lote, id: e.id, celula: e.celula, modelo: e.modelo, motivo: e.motivo })),
    semMedida: execucoes.filter((e) => e.classe === 'sem-medida').map((e) => ({ lote: e.lote, id: e.id, celula: e.celula, modelo: e.modelo, encerramento: e.encerramento, paradasAntes: e.paradasAntes })),
    grupos: celulas.flatMap((celula) => cortes.map((modelo) => resumirGrupo(contam, celula, modelo))).filter((g) => g.n > 0),
    comparacao: tratamento === null
      ? null
      : {
          tratamento, controle,
          todas: comparar(() => true),
          semParadaAntes: comparar((e) => !e.paradaAntes),
          semTeto: comparar((e) => !e.teto),
        },
  };
}

const coluna = (valor, largura) => String(valor ?? '-').padEnd(largura);
const escreverP = (p) => (p === null ? 'sem dado' : p >= 0.0001 ? p.toFixed(4).replace('.', ',') : p.toExponential(1).replace('.', ','));
const nomeDoModelo = (modelo) => modelo ?? 'todos';

/** Escreve a tabela devolvida por tabelar em texto. */
export function paraTexto(tabela) {
  const linhas = [];
  const titulos = ['lote', 'execução', 'célula', 'modelo', 'classe', 'antes', 'depois', 'fim', 'certos', 'encerramento', 'pedidos', 'pós-ponto', '1º semeado'];
  const larguras = titulos.map((titulo, i) => {
    const valores = tabela.execucoes.map((e) => [e.lote, e.id, e.celula, e.modelo, e.classe, e.paradasAntes, e.paradasDepois, 'sim', e.certos, e.encerramento, e.pedidos, e.pedidosDepoisDoPonto, e.primeiroPedidoSemeado][i]);
    return Math.max(titulo.length, ...valores.map((v) => String(v ?? '-').length)) + 2;
  });
  linhas.push('Execuções');
  linhas.push(titulos.map((titulo, i) => coluna(titulo, larguras[i])).join('').trimEnd());
  for (const e of tabela.execucoes) {
    const campos = [e.lote, e.id, e.celula, e.modelo, e.classe, e.paradasAntes, e.paradasDepois, e.concluiu === true ? 'sim' : 'não', e.certos, e.encerramento, e.pedidos, e.pedidosDepoisDoPonto, e.primeiroPedidoSemeado];
    const marcas = [e.classe === 'conta' && e.paradaAntes ? 'parada antes do ponto' : null, e.classe === 'conta' && e.teto ? 'teto' : null, e.motivo].filter(Boolean);
    linhas.push((campos.map((campo, i) => coluna(campo, larguras[i])).join('') + marcas.join('; ')).trimEnd());
  }

  linhas.push('', 'Grupos (só as execuções que contam)');
  for (const g of tabela.grupos) {
    linhas.push(`${g.celula ?? '-'} ${nomeDoModelo(g.modelo)}: n ${g.n}, soma das paradas depois do ponto ${g.soma}, com parada ${g.comParada}, maior ${g.maior}; parada antes do ponto ${g.comParadaAntes}, teto ${g.tetos}, não foram até o fim ${g.naoConcluiu}, com passo errado ${g.comPassoErrado}; pedidos depois do ponto ${g.pedidosDepoisDoPonto}; paradas por execução: ${g.paradasDepois.join(',')}`);
  }

  if (tabela.comparacao) {
    const c = tabela.comparacao;
    const lado = (g) => `soma ${g.soma} em ${g.n}, com parada ${g.comParada}, maior ${g.maior ?? '-'}, não foram até o fim ${g.naoConcluiu}, com passo errado ${g.comPassoErrado}`;
    for (const [titulo, lista] of [['todas as que contam', c.todas], ['sem as que pararam antes do ponto', c.semParadaAntes], ['sem as que bateram num teto', c.semTeto]]) {
      linhas.push('', `Comparação de ${c.tratamento} (tratamento) com ${c.controle} (controle): ${titulo}`);
      for (const linha of lista) {
        linhas.push(`${nomeDoModelo(linha.modelo)}: ${c.tratamento}: ${lado(linha.tratamento)} | ${c.controle}: ${lado(linha.controle)} | p da soma ${escreverP(linha.pSoma)} (permutação exata, bilateral), p da incidência ${escreverP(linha.pIncidencia)} (Fisher exato, bilateral)`);
      }
    }
  }

  linhas.push('', `Inválidas, fora das contas: ${tabela.invalidas.length}`);
  for (const e of tabela.invalidas) linhas.push(`  ${e.lote}/${e.id} (${e.celula ?? '-'}, ${e.modelo ?? '-'}): ${e.motivo}`);
  linhas.push(`Sem medida, não chegaram ao ponto: ${tabela.semMedida.length}`);
  for (const e of tabela.semMedida) linhas.push(`  ${e.lote}/${e.id} (${e.celula ?? '-'}, ${e.modelo ?? '-'}): ${e.encerramento ?? '-'}, paradas antes do ponto ${e.paradasAntes ?? '-'}`);
  return linhas.join('\n') + '\n';
}

/** Linha de comando. Devolve o código de saída. */
export function executarLinhaDeComando(argumentos, { saida = process.stdout, erro = process.stderr } = {}) {
  if (argumentos.includes('--ajuda') || argumentos.includes('-h')) {
    saida.write(AJUDA);
    return 0;
  }
  const pastas = [];
  const celulas = { tratamento: null, controle: null };
  let emJson = false;
  const deUso = (mensagem) => {
    erro.write(`${mensagem}\nUse --ajuda para ver as opções.\n`);
    return 2;
  };
  for (let i = 0; i < argumentos.length; i++) {
    const nome = argumentos[i];
    if (nome === '--json') emJson = true;
    else if ((nome === '--tratamento' || nome === '--controle') && i + 1 < argumentos.length && !argumentos[i + 1].startsWith('--') && argumentos[i + 1] !== '') {
      if (celulas[nome.slice(2)] !== null) return deUso(`A opção ${nome} veio mais de uma vez.`);
      celulas[nome.slice(2)] = argumentos[++i];
    } else if (nome.startsWith('--')) return deUso(`Opção desconhecida ou sem valor: ${nome}`);
    else pastas.push(nome);
  }
  if (pastas.length === 0) return deUso('Falta a pasta de um lote.');
  if ((celulas.tratamento === null) !== (celulas.controle === null)) return deUso('As opções --tratamento e --controle vêm juntas.');
  try {
    const tabela = tabelar({ pastas, ...celulas });
    saida.write(emJson ? JSON.stringify(tabela, null, 2) + '\n' : paraTexto(tabela));
    return 0;
  } catch (e) {
    if (e instanceof RangeError) return deUso(`Erro: ${e.message}`);
    erro.write(`Erro: ${e.message}\n`);
    return 1;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  process.exitCode = executarLinhaDeComando(process.argv.slice(2));
}
