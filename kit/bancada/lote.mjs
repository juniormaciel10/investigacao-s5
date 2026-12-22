// Um lote da bancada: roda um manifesto de células e sementes, com orçamento e retomada.
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { criarSorteio } from '../comum/sorteio.mjs';
import { rodarExecucao } from './rodar.mjs';

const MAX_FALHAS_SEGUIDAS = 3;
const MEDIDAS_PARA_A_MEDIA = 3;

const AJUDA = `Lote da bancada: roda todas as execuções de um manifesto.

Uso:
  node bancada/lote.mjs --manifesto <arquivo.json> --saida <dir> [--base-url <url>] [--plano]

Opções:
  --manifesto <arquivo>  manifesto do lote, em JSON
  --saida <dir>          pasta onde o lote é criado, em <dir>/<id do lote>/
  --base-url <url>       base da API para todas as células (vale por cima do manifesto)
  --plano                só mostra a ordem das execuções, sem rodar nada
  --ajuda                mostra este texto

Manifesto:
  { "id", "descricao", "medidaPrincipal", "contraste", "regraDeExpansao",
    "base": { configuração comum a todas as células },
    "celulas": [ { "nome", ...configuração da célula } ],
    "sementes": [ ... ], "blocos": n, "concorrencia": 2,
    "orcamento": 5.00, "custoPorExecucao": 0.30 }
O campo "prefixo" (prefixo semeado, em bancada/LEIA-ME.md) pode vir na "base" ou numa célula.
O campo "retomada" (extensão de retomada do Pi, em bancada/LEIA-ME.md) também, só com a camada "pi".
O campo "semeadura" (semeadura no fio, em bancada/LEIA-ME.md) também; não combina com "prefixo" nem com "retomada".

Cada semente roda em todas as células. A ordem das células é sorteada dentro de cada
bloco, com semente fixa. Antes de cada execução o lote reserva custoPorExecucao (ou a
média medida no lote, quando já houver 3 execuções com custo); se a reserva passar do
orçamento, o lote para e diz por quê. Rodar de novo retoma: execução com resultado é
pulada, e execução que falhou por infraestrutura é posta de lado e repetida.

Código de saída: 0 lote completo, 4 lote parado ou incompleto, 2 erro de uso, 1 outro erro.
`;

const limparNome = (texto) => String(texto).replace(/[^A-Za-z0-9._-]/g, '_');

function conferirManifesto(manifesto) {
  const m = manifesto ?? {};
  if (typeof m.id !== 'string' || !/^[A-Za-z0-9._-]+$/.test(m.id)) {
    throw new RangeError('lote: o manifesto pede um id com letras, números, ponto, hífen e sublinhado.');
  }
  if (!Array.isArray(m.celulas) || m.celulas.length === 0) throw new RangeError('lote: o manifesto pede pelo menos uma célula.');
  const nomes = new Set();
  for (const celula of m.celulas) {
    if (typeof celula?.nome !== 'string' || celula.nome === '') throw new RangeError('lote: toda célula pede um nome.');
    if (nomes.has(limparNome(celula.nome))) throw new RangeError(`lote: nome de célula repetido: "${celula.nome}".`);
    nomes.add(limparNome(celula.nome));
  }
  if (!Array.isArray(m.sementes) || m.sementes.length === 0) throw new RangeError('lote: o manifesto pede pelo menos uma semente.');
  if (new Set(m.sementes.map(String)).size !== m.sementes.length) throw new RangeError('lote: há semente repetida no manifesto.');
  if (!Number.isFinite(m.orcamento) || m.orcamento <= 0) throw new RangeError('lote: o manifesto pede "orcamento" em reais, maior que zero.');
  if (!Number.isFinite(m.custoPorExecucao) || m.custoPorExecucao <= 0) {
    throw new RangeError('lote: o manifesto pede "custoPorExecucao" em reais, maior que zero.');
  }
  const blocos = m.blocos ?? m.sementes.length;
  if (!Number.isInteger(blocos) || blocos < 1 || blocos > m.sementes.length) {
    throw new RangeError('lote: "blocos" tem de ser um inteiro entre 1 e o número de sementes.');
  }
  const concorrencia = m.concorrencia ?? 2;
  if (!Number.isInteger(concorrencia) || concorrencia < 1) throw new RangeError('lote: "concorrencia" tem de ser um inteiro maior que zero.');
  return { ...m, blocos, concorrencia };
}

/**
 * Monta a lista ordenada das execuções de um manifesto.
 * As sementes são repartidas em blocos seguidos. Em cada bloco a ordem das células é
 * sorteada uma vez, com semente fixa (o id do lote e o número do bloco), e vale para
 * todas as sementes do bloco. Cada semente roda em todas as células.
 * Devolve [{ id, celula, semente, bloco, ordem, config }].
 */
export function planejarLote(manifesto) {
  const m = conferirManifesto(manifesto);
  const porBloco = Math.ceil(m.sementes.length / m.blocos);
  const plano = [];
  for (let b = 0; b < m.blocos; b++) {
    const sementes = m.sementes.slice(b * porBloco, (b + 1) * porBloco);
    if (sementes.length === 0) continue;
    const celulas = criarSorteio(`${m.id}:bloco:${b + 1}`).embaralhar(m.celulas);
    for (const semente of sementes) {
      for (const celula of celulas) {
        const { nome, ...resto } = celula;
        const id = `${limparNome(nome)}-s${limparNome(semente)}`;
        plano.push({
          id,
          celula: nome,
          semente,
          bloco: b + 1,
          ordem: plano.length + 1,
          config: { ...(m.base ?? {}), ...resto, id, semente, celula: nome, lote: m.id },
        });
      }
    }
  }
  return plano;
}

function lerResultado(pasta) {
  try {
    return JSON.parse(fs.readFileSync(path.join(pasta, 'resultado.json'), 'utf8'));
  } catch {
    return null;
  }
}

// Tira do caminho a pasta de uma execução que falhou por infraestrutura, sem apagar nada.
function separarFalha(pasta) {
  for (let n = 1; ; n++) {
    const destino = `${pasta}.falha-${n}`;
    if (!fs.existsSync(destino)) {
      fs.renameSync(pasta, destino);
      return;
    }
  }
}

function resumirCelulas(manifesto, execucoes) {
  return manifesto.celulas.map((celula) => {
    const dela = execucoes.filter((e) => e.celula === celula.nome);
    const feitas = dela.filter((e) => e.estado === 'feita');
    return {
      nome: celula.nome,
      n: feitas.length,
      concluiramSemEmpurrao: feitas.filter((e) => e.concluiuSemEmpurrao).length,
      concluiram: feitas.filter((e) => e.concluiu).length,
      falhasDeInfraestrutura: dela.filter((e) => e.estado === 'falha-de-infraestrutura' || e.estado === 'erro').length,
      pendentes: dela.filter((e) => e.estado === 'pendente' || e.estado === 'em-curso').length,
    };
  });
}

/**
 * Roda um manifesto.
 * opcoes: { saida, baseUrl, rodar }. saida é a pasta onde entra <id do lote>/. baseUrl, se
 * vier, vale para todas as células. rodar troca a função que roda uma execução (usado em teste).
 * Grava <saida>/<id>/manifesto.json e <saida>/<id>/lote.json, este a cada execução terminada.
 * Devolve o conteúdo de lote.json: { id, quando, atualizado, estado, motivoDaParada, manifesto,
 * orcamento: { teto, gasto, reservaPorExecucao }, execucoes, resumo }.
 * estado: "completo", "parado" (orçamento ou falhas seguidas) ou "incompleto" (sobrou falha
 * de infraestrutura para repetir).
 */
export async function rodarLote(manifesto, { saida, baseUrl, rodar = rodarExecucao } = {}) {
  const m = conferirManifesto(manifesto);
  if (typeof saida !== 'string' || saida === '') throw new TypeError('lote: falta a pasta de saída.');
  const pasta = path.join(saida, m.id);
  fs.mkdirSync(pasta, { recursive: true });
  fs.writeFileSync(path.join(pasta, 'manifesto.json'), JSON.stringify(manifesto, null, 2) + '\n');

  const quando = new Date().toISOString();
  const plano = planejarLote(m);
  const execucoes = plano.map((p) => ({
    id: p.id, celula: p.celula, semente: p.semente, bloco: p.bloco, ordem: p.ordem,
    estado: 'pendente', anterior: false, custo: null, concluiuSemEmpurrao: null, concluiu: null, empurroes: null, motivo: null,
  }));
  const anotar = (execucao, resultado) => {
    execucao.custo = resultado.custoEstimado ?? null;
    execucao.concluiuSemEmpurrao = resultado.concluiuSemEmpurrao ?? null;
    execucao.concluiu = resultado.concluiu ?? null;
    execucao.empurroes = resultado.empurroes ?? null;
    if (resultado.infraestrutura?.falhou) {
      execucao.estado = 'falha-de-infraestrutura';
      execucao.motivo = resultado.infraestrutura.motivo ?? null;
    } else {
      execucao.estado = 'feita';
      execucao.motivo = null;
    }
  };

  // O que já foi gasto nesta pasta entra na conta, com as falhas postas de lado.
  let gasto = 0;
  const custosMedidos = [];
  const contarCusto = (valor) => {
    if (Number.isFinite(valor)) {
      gasto += valor;
      custosMedidos.push(valor);
    } else gasto += m.custoPorExecucao;
  };
  for (const entrada of fs.readdirSync(pasta, { withFileTypes: true })) {
    if (!entrada.isDirectory()) continue;
    const resultado = lerResultado(path.join(pasta, entrada.name));
    if (resultado) contarCusto(resultado.custoEstimado);
  }
  for (const execucao of execucoes) {
    const pastaDaExecucao = path.join(pasta, execucao.id);
    const resultado = lerResultado(pastaDaExecucao);
    if (!resultado) continue;
    if (resultado.infraestrutura?.falhou) separarFalha(pastaDaExecucao);
    else {
      anotar(execucao, resultado);
      execucao.anterior = true;
    }
  }

  let motivoDaParada = null;
  let reservado = 0;
  let falhasSeguidas = 0;
  const reservaAtual = () =>
    custosMedidos.length >= MEDIDAS_PARA_A_MEDIA ? custosMedidos.reduce((s, v) => s + v, 0) / custosMedidos.length : m.custoPorExecucao;
  const emReais = (valor) => `R$ ${valor.toFixed(4)}`;

  const estadoAtual = () => {
    const pendentes = execucoes.filter((e) => e.estado === 'pendente' || e.estado === 'em-curso').length;
    const falhas = execucoes.filter((e) => e.estado === 'falha-de-infraestrutura' || e.estado === 'erro').length;
    let estado = 'em-andamento';
    if (motivoDaParada) estado = 'parado';
    else if (pendentes === 0) estado = falhas > 0 ? 'incompleto' : 'completo';
    return {
      id: m.id,
      quando,
      atualizado: new Date().toISOString(),
      estado,
      motivoDaParada,
      manifesto,
      orcamento: { teto: m.orcamento, gasto, reservaPorExecucao: reservaAtual() },
      execucoes,
      resumo: { celulas: resumirCelulas(m, execucoes) },
    };
  };
  const gravar = () => {
    const estado = estadoAtual();
    fs.writeFileSync(path.join(pasta, 'lote.json'), JSON.stringify(estado, null, 2) + '\n');
    return estado;
  };
  gravar();

  const fila = plano.filter((p) => execucoes[p.ordem - 1].estado === 'pendente');
  async function trabalhar() {
    for (;;) {
      if (motivoDaParada || fila.length === 0) return;
      const reserva = reservaAtual();
      if (gasto + reservado + reserva > m.orcamento + 1e-9) {
        // Com outra execução em curso, a decisão espera o custo dela.
        if (reservado > 0) return;
        motivoDaParada = `orçamento: gasto de ${emReais(gasto)} mais reserva de ${emReais(reserva)} passa do teto de ${emReais(m.orcamento)}`;
        return;
      }
      const item = fila.shift();
      const execucao = execucoes[item.ordem - 1];
      reservado += reserva;
      execucao.estado = 'em-curso';
      try {
        const config = { ...item.config, saida: pasta };
        if (baseUrl) config.baseUrl = baseUrl;
        const resultado = await rodar(config);
        anotar(execucao, resultado);
        contarCusto(resultado.custoEstimado);
      } catch (erro) {
        execucao.estado = 'erro';
        execucao.motivo = `erro: ${erro?.message ?? 'falha'}`;
        gasto += reserva;
      } finally {
        reservado -= reserva;
      }
      if (execucao.estado === 'feita') falhasSeguidas = 0;
      else {
        falhasSeguidas += 1;
        if (falhasSeguidas >= MAX_FALHAS_SEGUIDAS && !motivoDaParada) {
          motivoDaParada = `falhas: ${falhasSeguidas} execuções seguidas falharam; a última: ${execucao.motivo}`;
        }
      }
      gravar();
    }
  }

  // Quando um trabalhador sai por falta de orçamento com outro em curso, a fila é revista no fim.
  for (;;) {
    await Promise.all(Array.from({ length: Math.min(m.concorrencia, Math.max(1, fila.length)) }, () => trabalhar()));
    if (motivoDaParada || fila.length === 0) break;
  }
  return gravar();
}

class ErroDeUso extends Error {}

/** Linha de comando. Devolve o código de saída. */
export async function executarLinhaDeComando(argumentos, { saida = process.stdout, erro = process.stderr } = {}) {
  if (argumentos.includes('--ajuda') || argumentos.includes('-h')) {
    saida.write(AJUDA);
    return 0;
  }
  try {
    const lidas = {};
    for (let i = 0; i < argumentos.length; i++) {
      const nome = argumentos[i];
      if (nome === '--plano') lidas.plano = true;
      else if (['--manifesto', '--saida', '--base-url'].includes(nome)) {
        if (i + 1 >= argumentos.length) throw new ErroDeUso(`A opção ${nome} pede um valor.`);
        lidas[nome.slice(2)] = argumentos[++i];
      } else throw new ErroDeUso(`Opção desconhecida: ${nome}`);
    }
    if (!lidas.manifesto) throw new ErroDeUso('Falta a opção --manifesto.');
    let manifesto;
    try {
      manifesto = JSON.parse(fs.readFileSync(lidas.manifesto, 'utf8'));
    } catch (e) {
      throw new ErroDeUso(`Não foi possível ler o manifesto: ${e.message}`);
    }
    if (lidas.plano) {
      for (const p of planejarLote(manifesto)) saida.write(JSON.stringify({ ordem: p.ordem, bloco: p.bloco, id: p.id, celula: p.celula, semente: p.semente }) + '\n');
      return 0;
    }
    if (!lidas.saida) throw new ErroDeUso('Falta a opção --saida.');
    const r = await rodarLote(manifesto, { saida: lidas.saida, baseUrl: lidas['base-url'] });
    saida.write(JSON.stringify({ id: r.id, estado: r.estado, motivoDaParada: r.motivoDaParada, orcamento: r.orcamento, resumo: r.resumo }) + '\n');
    return r.estado === 'completo' ? 0 : 4;
  } catch (e) {
    if (e instanceof ErroDeUso || e instanceof RangeError || e instanceof TypeError) {
      erro.write(`${e.message}\nUse --ajuda para ver as opções.\n`);
      return 2;
    }
    erro.write(`Erro: ${e.message}\n`);
    return 1;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.exitCode = await executarLinhaDeComando(process.argv.slice(2));
}
