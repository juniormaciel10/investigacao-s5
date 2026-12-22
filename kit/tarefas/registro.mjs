// Registro das tarefas da bancada: cada nome traz a descrição, o gerador e o verificador.
import { conferirT1, gerarT1, verificarT1 } from './t1.mjs';
import { conferirT2, ferramentasT2, gerarT2, verificarT2 } from './t2.mjs';
import { conferirT3, gerarT3, verificarT3 } from './t3.mjs';
import { conferirT4, gerarT4, verificarT4 } from './t4.mjs';
import { conferirT9, ferramentasT9, gerarT9, verificarT9 } from './t9.mjs';

function conferirTamanho(tamanho) {
  if (!Number.isInteger(tamanho) || tamanho < 1) throw new RangeError('O tamanho da tarefa tem de ser um inteiro maior que zero.');
}

// Recusa opção que a tarefa não conhece e devolve as opções como objeto.
function opcoesAceitas(nome, opcoes, aceitas) {
  if (opcoes === undefined || opcoes === null) return {};
  if (typeof opcoes !== 'object' || Array.isArray(opcoes)) throw new TypeError(`As opções da tarefa ${nome} têm de ser um objeto.`);
  for (const chave of Object.keys(opcoes)) {
    if (!aceitas.includes(chave)) {
      const lista = aceitas.length === 0 ? 'ela não aceita opções' : `ela aceita: ${aceitas.join(', ')}`;
      throw new RangeError(`A tarefa ${nome} não conhece a opção "${chave}"; ${lista}.`);
    }
  }
  return opcoes;
}

function cadeia(nome, descricao, narrada) {
  return {
    descricao,
    conferir: ({ tamanho, opcoes } = {}) => {
      conferirTamanho(tamanho);
      conferirT1({ passos: tamanho, lastro: opcoesAceitas(nome, opcoes, ['lastro']).lastro });
    },
    gerar: ({ pasta, semente, tamanho, opcoes }) =>
      gerarT1({ pasta, semente, passos: tamanho, narrada, lastro: opcoesAceitas(nome, opcoes, ['lastro']).lastro }),
    verificar: ({ pasta, gabarito, arquivoDeEstado }) => verificarT1({ pasta, gabarito, arquivoDeEstado }),
  };
}

/**
 * Tarefas aceitas pela bancada. Cada entrada:
 *   descricao: uma frase sobre a tarefa.
 *   gerar({ pasta, semente, tamanho, opcoes }): cria a tarefa e devolve { prompt, gabarito }.
 *   verificar({ pasta, gabarito, arquivoDeEstado }): confere a pasta e devolve as contagens. arquivoDeEstado é o
 *     arquivo em que as ferramentas da tarefa guardam o que aconteceu; as tarefas sem ferramentas não o usam.
 *     O resultado pode trazer `detalhe`, um objeto pequeno e próprio da tarefa.
 *   conferir({ tamanho, opcoes }): lança erro se o tamanho ou as opções não servem, sem gravar nada.
 *   ferramentas({ pasta, gabarito, arquivoDeEstado }) (opcional): devolve as ferramentas próprias da tarefa,
 *     uma lista de { nome, descricao, parametros, executar }, que pode vir vazia. pasta é a pasta da tarefa,
 *     gabarito é o objeto que `gerar` devolveu e arquivoDeEstado é um arquivo JSON fora da pasta da tarefa, o
 *     único lugar em que a ferramenta guarda estado entre as chamadas (arquivo ausente: nada aconteceu ainda).
 *     executar(argumentos) recebe os argumentos como objeto e devolve o texto do resultado, ou uma promessa dele;
 *     lança Error com uma mensagem legível quando os argumentos não servem. Ver ferramentas.mjs.
 * tamanho é o número de passos (t1, t8), de itens (t4), de arquivos (t3), de funções (t2) ou de registros (t9).
 */
export const TAREFAS = Object.freeze({
  t1: cadeia('t1', 'cadeia de passos: cada arquivo traz um passo e o nome do arquivo seguinte', false),
  t8: cadeia('t8', 'cadeia de passos narrada: a mesma cadeia, com uma frase pedida antes de cada passo', true),
  t4: {
    descricao: 'lista de operações: um arquivo com todos os itens, divididos em partes',
    conferir: ({ tamanho, opcoes } = {}) => {
      conferirTamanho(tamanho);
      conferirT4({ ...opcoesAceitas('t4', opcoes, ['partes', 'prompt', 'ordem', 'titulos']), itens: tamanho });
    },
    gerar: ({ pasta, semente, tamanho, opcoes }) =>
      gerarT4({ ...opcoesAceitas('t4', opcoes, ['partes', 'prompt', 'ordem', 'titulos']), pasta, semente, itens: tamanho }),
    verificar: ({ pasta, gabarito, arquivoDeEstado }) => verificarT4({ pasta, gabarito, arquivoDeEstado }),
  },
  t3: {
    descricao: 'a mesma mudança em vários arquivos: trocar o valor de uma chave em todos os arquivos de uma pasta',
    conferir: ({ tamanho, opcoes } = {}) => {
      conferirTamanho(tamanho);
      conferirT3({ ...opcoesAceitas('t3', opcoes, ['prompt']), arquivos: tamanho });
    },
    gerar: ({ pasta, semente, tamanho, opcoes }) =>
      gerarT3({ ...opcoesAceitas('t3', opcoes, ['prompt']), pasta, semente, arquivos: tamanho }),
    verificar: ({ pasta, gabarito, arquivoDeEstado }) => verificarT3({ pasta, gabarito, arquivoDeEstado }),
  },
  t2: {
    descricao: 'biblioteca em fases: implementar as funções de cada fase até os testes passarem',
    conferir: ({ tamanho, opcoes } = {}) => {
      conferirTamanho(tamanho);
      conferirT2({ ...opcoesAceitas('t2', opcoes, ['fases', 'prompt', 'conferir']), funcoes: tamanho });
    },
    gerar: ({ pasta, semente, tamanho, opcoes }) =>
      gerarT2({ ...opcoesAceitas('t2', opcoes, ['fases', 'prompt', 'conferir']), pasta, semente, funcoes: tamanho }),
    verificar: ({ pasta, gabarito, arquivoDeEstado }) => verificarT2({ pasta, gabarito, arquivoDeEstado }),
    ferramentas: ({ pasta, gabarito, arquivoDeEstado }) => ferramentasT2({ pasta, gabarito, arquivoDeEstado }),
  },
  t9: {
    descricao: 'fila de registros: uma ferramenta entrega um registro por vez, em lotes',
    conferir: ({ tamanho, opcoes } = {}) => {
      conferirTamanho(tamanho);
      conferirT9({ ...opcoesAceitas('t9', opcoes, ['lotes', 'prompt', 'horizonte']), registros: tamanho });
    },
    gerar: ({ pasta, semente, tamanho, opcoes }) =>
      gerarT9({ ...opcoesAceitas('t9', opcoes, ['lotes', 'prompt', 'horizonte']), pasta, semente, registros: tamanho }),
    verificar: ({ pasta, gabarito, arquivoDeEstado }) => verificarT9({ pasta, gabarito, arquivoDeEstado }),
    ferramentas: ({ pasta, gabarito, arquivoDeEstado }) => ferramentasT9({ pasta, gabarito, arquivoDeEstado }),
  },
});

/** Nomes das tarefas do registro, na ordem em que foram declaradas. */
export const NOMES_DAS_TAREFAS = Object.freeze(Object.keys(TAREFAS));
