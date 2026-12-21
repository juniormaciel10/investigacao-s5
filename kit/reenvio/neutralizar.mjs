// Tira de um pedido gravado o que é da máquina: troca a pasta da tarefa (e outros caminhos dados) por
// um caminho neutro em todos os textos do corpo e confere que não sobrou caminho de máquina.
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

export const NEUTRO = 'C:/trabalho/tarefa';
const VIZINHANCA = 40;
const SOBRAS_NA_MENSAGEM = 10;

// O que conta como caminho de máquina num texto.
const REGRAS = [
  { nome: 'pasta de usuário com letra de unidade', padrao: /[A-Za-z]:[\\/]+Users[\\/]/gi },
  { nome: 'pasta de usuário no formato do Git Bash', padrao: /\/[A-Za-z]\/Users\//gi },
  { nome: 'pasta de usuário', padrao: /[\\/]Users[\\/]+[^\\/\s"']+[\\/]/gi },
  { nome: 'pasta de dados de aplicativos', padrao: /AppData/gi },
  { nome: 'pasta de usuário do Linux', padrao: /\/home\/[^/\s"']+\//g },
];

const AJUDA = `Tira de um pedido gravado o que é da máquina, para o corpo poder ser publicado como caso.

Uso:
  node reenvio/neutralizar.mjs --entrada <arquivo.json> --saida <arquivo.json> --pasta-tarefa <pasta>
                               [--outra <de>=<para> ...] [--neutro <caminho>]

Opções:
  --entrada <arquivo>     arquivo com "corpoPedido" e "caminho": do gravador ou do semear.mjs
  --saida <arquivo>       arquivo que recebe { caminho, metodo, corpoPedido, neutralizado } e, se a
                          entrada tinha, "semeado"
  --pasta-tarefa <pasta>  a pasta de trabalho do agente na execução gravada
  --outra <de>=<para>     troca outro caminho pelo texto dado (pode repetir)
  --neutro <caminho>      caminho que entra no lugar da pasta da tarefa (padrão: ${NEUTRO})
  --ajuda                 mostra este texto

A troca vale em todos os textos do corpo, em qualquer profundidade, com barras normais, invertidas ou
invertidas dobradas, e com a letra da unidade em maiúscula ou minúscula. O caminho novo sai com a mesma
barra do caminho achado. Depois da troca, se sobrar caminho de máquina, nada é gravado e o erro diz
onde, para o caminho que faltou entrar em --outra.
Código de saída: 0 em sucesso, 2 em erro de uso, 1 em outro erro (inclusive caminho que sobrou).
`;

/** Erro de quando sobra caminho de máquina depois da troca. sobras: [ { onde, mensagem, regra, trecho } ]. */
export class ErroDeSobra extends Error {
  constructor(sobras) {
    const linhas = sobras.slice(0, SOBRAS_NA_MENSAGEM).map((s) => `  ${s.mensagem === null ? '' : `mensagem ${s.mensagem}, `}${s.onde} (${s.regra}): ${JSON.stringify(s.trecho)}`);
    const resto = sobras.length > SOBRAS_NA_MENSAGEM ? `\n  e mais ${sobras.length - SOBRAS_NA_MENSAGEM}` : '';
    super(`sobrou caminho de máquina em ${sobras.length} ${sobras.length === 1 ? 'lugar' : 'lugares'}; passe o caminho que faltou em "outras" (--outra <de>=<para>):\n${linhas.join('\n')}${resto}`);
    this.name = 'ErroDeSobra';
    this.sobras = sobras;
  }
}

function escaparRegex(texto) {
  return texto.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// Monta, para um caminho, o trecho de expressão regular que o acha com qualquer barra entre as partes.
// A primeira barra achada fica no grupo <prefixo>s, para o caminho novo sair com a mesma barra.
function padraoDoCaminho(caminho, prefixo) {
  const partes = String(caminho).split(/[\\/]+/);
  const comecaComBarra = partes[0] === '';
  const nomes = partes.filter((parte) => parte !== '');
  if (nomes.length === 0) throw new RangeError('neutralizar: caminho vazio.');
  const escritos = nomes.map((nome, i) => {
    const unidade = i === 0 && !comecaComBarra ? /^([A-Za-z]):$/.exec(nome) : null;
    // A letra da unidade vale nas duas caixas.
    return unidade ? `[${unidade[1].toLowerCase()}${unidade[1].toUpperCase()}]:` : escaparRegex(nome);
  });
  let barraCapturada = false;
  const barra = () => {
    if (barraCapturada) return '[\\\\/]+';
    barraCapturada = true;
    return `(?<${prefixo}s>[\\\\/]+)`;
  };
  let fonte = comecaComBarra ? barra() : '';
  escritos.forEach((escrito, i) => {
    fonte += (i > 0 ? barra() : '') + escrito;
  });
  return `(?<${prefixo}>${fonte})`;
}

// Escreve o texto novo com a barra que foi achada no texto antigo.
function comABarra(para, barra) {
  return barra === undefined ? para : para.split(/[\\/]+/).join(barra);
}

function prepararTrocas(pares) {
  const trocas = pares.map(({ de, para }, i) => ({ de, para, vezes: 0, grupo: `c${i}` }));
  // O caminho mais comprido primeiro, para uma pasta de dentro ganhar da pasta que a contém.
  const ordenadas = [...trocas].sort((a, b) => b.de.length - a.de.length);
  const fonte = `(?:${ordenadas.map((t) => padraoDoCaminho(t.de, t.grupo)).join('|')})(?![\\w-])`;
  return { trocas, expressao: new RegExp(fonte, 'g') };
}

function trocarNoTexto(texto, preparadas) {
  return texto.replace(preparadas.expressao, (...achado) => {
    const grupos = achado[achado.length - 1];
    const troca = preparadas.trocas.find((t) => grupos[t.grupo] !== undefined);
    troca.vezes += 1;
    return comABarra(troca.para, grupos[`${troca.grupo}s`]);
  });
}

// Cópia do valor com a troca feita em todos os textos, em qualquer profundidade, na mesma ordem de campos.
function trocarEmTudo(valor, preparadas) {
  if (typeof valor === 'string') return trocarNoTexto(valor, preparadas);
  if (Array.isArray(valor)) return valor.map((item) => trocarEmTudo(item, preparadas));
  if (valor && typeof valor === 'object') return Object.fromEntries(Object.entries(valor).map(([campo, item]) => [campo, trocarEmTudo(item, preparadas)]));
  return valor;
}

/**
 * Procura caminho de máquina em todos os textos de um valor, nos nomes dos campos também.
 * Devolve [ { onde, mensagem, regra, trecho } ]: onde é o endereço do texto dentro do valor, mensagem é
 * o índice em messages ou em input (null fora deles) e trecho traz os 40 caracteres de cada lado.
 */
export function acharCaminhosDeMaquina(valor, raiz = 'corpo') {
  const sobras = [];
  const olhar = (texto, onde, mensagem) => {
    // Um mesmo lugar do texto entra uma vez só, pela primeira regra que o achar.
    const vistos = [];
    for (const regra of REGRAS) {
      for (const achado of texto.matchAll(regra.padrao)) {
        const inicio = achado.index;
        const fim = inicio + achado[0].length;
        if (vistos.some((v) => inicio < v.fim && fim > v.inicio)) continue;
        vistos.push({ inicio, fim });
        sobras.push({ onde, mensagem, regra: regra.nome, trecho: texto.slice(Math.max(0, inicio - VIZINHANCA), Math.min(texto.length, fim + VIZINHANCA)) });
      }
    }
  };
  const andar = (item, onde, mensagem) => {
    if (typeof item === 'string') olhar(item, onde, mensagem);
    else if (Array.isArray(item)) {
      const ehListaDeMensagens = onde === `${raiz}.messages` || onde === `${raiz}.input`;
      item.forEach((filho, i) => andar(filho, `${onde}[${i}]`, ehListaDeMensagens ? i : mensagem));
    } else if (item && typeof item === 'object') {
      for (const [campo, filho] of Object.entries(item)) {
        olhar(campo, `${onde} (nome do campo)`, mensagem);
        andar(filho, `${onde}.${campo}`, mensagem);
      }
    }
  };
  andar(valor, raiz, null);
  return sobras;
}

/**
 * Troca a pasta da tarefa pelo caminho neutro em todos os textos do corpo e confere o resultado.
 * corpo: o corpo do pedido (não é alterado). pastaTarefa: a pasta de trabalho da execução gravada.
 * outras: [ { de, para } ], outros caminhos a trocar pelo texto dado. neutro: o caminho que entra no
 * lugar da pasta da tarefa.
 * Um caminho é achado com barras normais, invertidas ou invertidas dobradas e com a letra da unidade
 * em qualquer caixa; o texto novo sai com a mesma barra do achado. Nada além disso muda.
 * Lança ErroDeSobra se depois da troca ainda houver caminho de máquina no corpo.
 * Devolve { corpo, neutralizado: { trocas: [ { para, vezes } ], bytesAntes, bytesDepois } }.
 */
export function neutralizar({ corpo, pastaTarefa, outras = [], neutro = NEUTRO } = {}) {
  if (corpo === null || typeof corpo !== 'object' || Array.isArray(corpo)) throw new TypeError('neutralizar pede o corpo do pedido: um objeto.');
  if (typeof pastaTarefa !== 'string' || pastaTarefa.trim() === '') throw new TypeError('neutralizar pede pastaTarefa: a pasta de trabalho da execução gravada.');
  if (typeof neutro !== 'string' || neutro === '') throw new TypeError('neutralizar pede neutro como texto.');
  if (!Array.isArray(outras) || outras.some((o) => typeof o?.de !== 'string' || o.de.trim() === '' || typeof o.para !== 'string')) {
    throw new TypeError('neutralizar pede outras como lista de { de, para }.');
  }
  const pares = [{ de: pastaTarefa, para: neutro }, ...outras.map((o) => ({ de: o.de, para: o.para }))];
  for (const par of pares) {
    const sobra = acharCaminhosDeMaquina(par.para, 'texto');
    if (sobra.length > 0) throw new RangeError(`neutralizar: o texto que entra no lugar de um caminho ("${par.para}") é ele mesmo um caminho de máquina.`);
  }
  const preparadas = prepararTrocas(pares);
  const novo = trocarEmTudo(corpo, preparadas);
  const sobras = acharCaminhosDeMaquina(novo);
  if (sobras.length > 0) throw new ErroDeSobra(sobras);
  return {
    corpo: novo,
    neutralizado: {
      trocas: preparadas.trocas.map((t) => ({ para: t.para, vezes: t.vezes })),
      bytesAntes: Buffer.byteLength(JSON.stringify(corpo)),
      bytesDepois: Buffer.byteLength(JSON.stringify(novo)),
    },
  };
}

function lerOpcoes(argumentos) {
  const lidas = { outras: [] };
  for (let i = 0; i < argumentos.length; i++) {
    const nome = argumentos[i];
    if (!['--entrada', '--saida', '--pasta-tarefa', '--outra', '--neutro'].includes(nome) || i + 1 >= argumentos.length) throw new RangeError(`Opção desconhecida ou sem valor: ${nome}`);
    const valor = argumentos[++i];
    if (nome === '--outra') {
      const corte = valor.indexOf('=');
      if (corte < 1) throw new RangeError('A opção --outra pede <de>=<para>.');
      lidas.outras.push({ de: valor.slice(0, corte), para: valor.slice(corte + 1) });
    } else lidas[nome.slice(2)] = valor;
  }
  if (!lidas.entrada || !lidas.saida || !lidas['pasta-tarefa']) throw new RangeError('Faltam opções: --entrada, --saida e --pasta-tarefa são obrigatórias.');
  return lidas;
}

/** Linha de comando. Devolve o código de saída. */
export function executarLinhaDeComando(argumentos, { saida = process.stdout, erro = process.stderr } = {}) {
  if (argumentos.includes('--ajuda') || argumentos.includes('-h')) {
    saida.write(AJUDA);
    return 0;
  }
  let opcoes;
  try {
    opcoes = lerOpcoes(argumentos);
  } catch (e) {
    erro.write(`${e.message}\nUse --ajuda para ver as opções.\n`);
    return 2;
  }
  try {
    const gravado = JSON.parse(fs.readFileSync(opcoes.entrada, 'utf8'));
    if (gravado === null || typeof gravado !== 'object' || gravado.corpoPedido === null || typeof gravado.corpoPedido !== 'object') throw new RangeError('a entrada não tem "corpoPedido".');
    const comuns = { pastaTarefa: opcoes['pasta-tarefa'], outras: opcoes.outras, ...(opcoes.neutro !== undefined ? { neutro: opcoes.neutro } : {}) };
    const r = neutralizar({ corpo: gravado.corpoPedido, ...comuns });
    const final = { caminho: gravado.caminho, metodo: gravado.metodo, corpoPedido: r.corpo, neutralizado: r.neutralizado };
    if (gravado.semeado !== undefined) {
      // O registro da semeadura vem junto e passa pela mesma troca e pela mesma conferência.
      final.semeado = neutralizar({ corpo: { semeado: gravado.semeado }, ...comuns }).corpo.semeado;
    }
    fs.mkdirSync(path.dirname(path.resolve(opcoes.saida)), { recursive: true });
    fs.writeFileSync(opcoes.saida, JSON.stringify(final) + '\n');
    saida.write(JSON.stringify({ saida: opcoes.saida, ...r.neutralizado }) + '\n');
    return 0;
  } catch (e) {
    erro.write(`Erro: ${e.message}\n`);
    return e instanceof RangeError || e instanceof TypeError || e instanceof SyntaxError ? 2 : 1;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  process.exitCode = executarLinhaDeComando(process.argv.slice(2));
}
