// Ferramentas do agente mínimo: read, write e ls, presas à pasta da tarefa.
import fs from 'node:fs';
import path from 'node:path';
import { resolverDentro } from '../comum/caixa.mjs';
import { conferirFerramentas } from '../tarefas/ferramentas.mjs';

const MAX_LINHAS = 2000;
const MAX_BYTES = 50 * 1024;
const MAX_ARQUIVO = 5 * 1024 * 1024;

/** Definições neutras das três ferramentas, com os nomes e parâmetros do Pi. */
export const FERRAMENTAS_PADRAO = Object.freeze([
  {
    nome: 'read',
    descricao:
      'Lê um arquivo de texto da pasta de trabalho. A saída é limitada a 2000 linhas ou 50 KB; use offset e limit para ler arquivos grandes em partes.',
    parametros: {
      type: 'object',
      properties: {
        path: { type: 'string', description: 'Caminho do arquivo, relativo à pasta de trabalho.' },
        offset: { type: 'number', description: 'Linha em que a leitura começa, contando de 1.' },
        limit: { type: 'number', description: 'Número máximo de linhas a ler.' },
      },
      required: ['path'],
    },
  },
  {
    nome: 'write',
    descricao: 'Grava um arquivo na pasta de trabalho. Cria o arquivo e as pastas que faltarem; se o arquivo já existir, substitui o conteúdo.',
    parametros: {
      type: 'object',
      properties: {
        path: { type: 'string', description: 'Caminho do arquivo, relativo à pasta de trabalho.' },
        content: { type: 'string', description: 'Conteúdo a gravar.' },
      },
      required: ['path', 'content'],
    },
  },
  {
    nome: 'ls',
    descricao: 'Lista o conteúdo de uma pasta da área de trabalho, em ordem alfabética. Pastas aparecem com uma barra no fim.',
    parametros: {
      type: 'object',
      properties: {
        path: { type: 'string', description: 'Pasta a listar, relativa à pasta de trabalho. Sem valor, lista a própria pasta de trabalho.' },
      },
    },
  },
]);

/** Definição neutra da ferramenta opcional rodar_testes. */
export const FERRAMENTA_RODAR_TESTES = Object.freeze({
  nome: 'rodar_testes',
  descricao: 'Roda os testes da tarefa e devolve a saída.',
  parametros: { type: 'object', properties: {} },
});

export const TEXTO_INDISPONIVEL = 'Ferramenta indisponível nesta bancada.';

function exigirTexto(argumentos, campo) {
  if (typeof argumentos[campo] !== 'string' || (campo === 'path' && argumentos[campo] === '')) {
    throw new Error(`o parâmetro "${campo}" é obrigatório e tem de ser texto`);
  }
  return argumentos[campo];
}

function inteiroOpcional(argumentos, campo) {
  const valor = argumentos[campo];
  if (valor === undefined || valor === null) return null;
  if (!Number.isFinite(valor) || valor < 1) throw new Error(`o parâmetro "${campo}" tem de ser um número maior que zero`);
  return Math.floor(valor);
}

function ler(pasta, argumentos) {
  const relativo = exigirTexto(argumentos, 'path');
  const offset = inteiroOpcional(argumentos, 'offset') ?? 1;
  const limit = inteiroOpcional(argumentos, 'limit');
  const caminho = resolverDentro(pasta, relativo);
  let estado;
  try {
    estado = fs.statSync(caminho);
  } catch {
    throw new Error(`arquivo não encontrado: ${relativo}`);
  }
  if (estado.isDirectory()) throw new Error(`"${relativo}" é uma pasta; use ls para listar`);
  if (estado.size > MAX_ARQUIVO) throw new Error(`arquivo grande demais para ler: ${relativo}`);
  let texto;
  try {
    texto = fs.readFileSync(caminho, 'utf8');
  } catch (erro) {
    throw new Error(`não foi possível ler ${relativo} (${erro.code ?? 'erro'})`);
  }
  const linhas = texto.split('\n');
  const total = linhas.length;
  if (offset > total) throw new Error(`offset ${offset} passa do fim do arquivo (${total} linhas)`);

  const teto = Math.min(limit ?? MAX_LINHAS, MAX_LINHAS);
  const escolhidas = [];
  let bytes = 0;
  for (let i = offset - 1; i < total && escolhidas.length < teto; i++) {
    const tamanho = Buffer.byteLength(linhas[i], 'utf8') + 1;
    if (bytes + tamanho > MAX_BYTES && escolhidas.length > 0) break;
    escolhidas.push(linhas[i]);
    bytes += tamanho;
  }
  const ultima = offset - 1 + escolhidas.length;
  let saida = escolhidas.join('\n');
  if (ultima < total) {
    saida += `\n\n[Mostradas as linhas ${offset} a ${ultima} de ${total}. Use offset=${ultima + 1} para continuar.]`;
  }
  return saida;
}

function gravar(pasta, argumentos) {
  const relativo = exigirTexto(argumentos, 'path');
  const conteudo = exigirTexto(argumentos, 'content');
  const caminho = resolverDentro(pasta, relativo);
  try {
    fs.mkdirSync(path.dirname(caminho), { recursive: true });
    fs.writeFileSync(caminho, conteudo);
  } catch (erro) {
    throw new Error(`não foi possível gravar ${relativo} (${erro.code ?? 'erro'})`);
  }
  return `Gravado: ${relativo} (${Buffer.byteLength(conteudo, 'utf8')} bytes).`;
}

function listar(pasta, argumentos) {
  const relativo = typeof argumentos.path === 'string' && argumentos.path !== '' ? argumentos.path : '.';
  const caminho = resolverDentro(pasta, relativo);
  let entradas;
  try {
    entradas = fs.readdirSync(caminho, { withFileTypes: true });
  } catch (erro) {
    if (erro.code === 'ENOTDIR') throw new Error(`"${relativo}" não é uma pasta`);
    throw new Error(`pasta não encontrada: ${relativo}`);
  }
  if (entradas.length === 0) return '(pasta vazia)';
  return entradas
    .map((e) => (e.isDirectory() ? `${e.name}/` : e.name))
    .sort((a, b) => (a < b ? -1 : a > b ? 1 : 0))
    .join('\n');
}

/**
 * Cria o executor das ferramentas.
 * pastaTarefa: pasta a que todo caminho fica preso.
 * rodarTestes: função opcional da tarefa, async () => texto; liga a ferramenta rodar_testes.
 * ferramentasDaTarefa: lista opcional de ferramentas próprias da tarefa, { nome, descricao, parametros, executar },
 * no contrato de tarefas/ferramentas.mjs. O nome não pode repetir o de uma ferramenta que o executor já atende.
 * Os argumentos passam pela mesma leitura das outras; executar recebe o objeto e devolve o texto do resultado,
 * e o Error que ela lança volta como "Erro: <mensagem>".
 * Devolve async executar(nome, argumentosEmTexto) -> { texto, erro, invalida }.
 * Todo erro volta como texto, para o modelo ler. invalida marca argumentos que não são
 * um objeto JSON. Ferramenta sem implementação aqui devolve um aviso fixo, com erro.
 */
export function criarExecutor({ pastaTarefa, rodarTestes, ferramentasDaTarefa = [] } = {}) {
  if (typeof pastaTarefa !== 'string' || pastaTarefa === '') throw new TypeError('criarExecutor pede pastaTarefa.');
  const atendidas = ['read', 'write', 'ls', ...(typeof rodarTestes === 'function' ? [FERRAMENTA_RODAR_TESTES.nome] : [])];
  const daTarefa = new Map(conferirFerramentas(ferramentasDaTarefa, { reservados: atendidas }).map((f) => [f.nome, f]));
  return async function executar(nome, argumentosEmTexto) {
    let argumentos;
    try {
      argumentos = argumentosEmTexto === '' || argumentosEmTexto === undefined ? {} : JSON.parse(argumentosEmTexto);
    } catch {
      return { texto: 'Erro: os argumentos da chamada não são JSON válido.', erro: true, invalida: true };
    }
    if (argumentos === null || typeof argumentos !== 'object' || Array.isArray(argumentos)) {
      return { texto: 'Erro: os argumentos da chamada têm de ser um objeto JSON.', erro: true, invalida: true };
    }
    try {
      if (nome === 'read') return { texto: ler(pastaTarefa, argumentos), erro: false, invalida: false };
      if (nome === 'write') return { texto: gravar(pastaTarefa, argumentos), erro: false, invalida: false };
      if (nome === 'ls') return { texto: listar(pastaTarefa, argumentos), erro: false, invalida: false };
      if (nome === 'rodar_testes' && typeof rodarTestes === 'function') {
        return { texto: String(await rodarTestes()), erro: false, invalida: false };
      }
      if (daTarefa.has(nome)) return { texto: String(await daTarefa.get(nome).executar(argumentos)), erro: false, invalida: false };
    } catch (erro) {
      return { texto: `Erro: ${erro?.message ?? String(erro)}`, erro: true, invalida: false };
    }
    return { texto: TEXTO_INDISPONIVEL, erro: true, invalida: false };
  };
}
