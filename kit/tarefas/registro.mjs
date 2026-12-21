// Registro das tarefas da bancada: cada nome traz a descrição, o gerador e o verificador.
import { conferirT1, gerarT1, verificarT1 } from './t1.mjs';
import { conferirT3, gerarT3, verificarT3 } from './t3.mjs';
import { conferirT4, gerarT4, verificarT4 } from './t4.mjs';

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
    verificar: ({ pasta, gabarito }) => verificarT1({ pasta, gabarito }),
  };
}

/**
 * Tarefas aceitas pela bancada. Cada entrada:
 *   descricao: uma frase sobre a tarefa.
 *   gerar({ pasta, semente, tamanho, opcoes }): cria a tarefa e devolve { prompt, gabarito }.
 *   verificar({ pasta, gabarito }): confere a pasta e devolve as contagens.
 *   conferir({ tamanho, opcoes }): lança erro se o tamanho ou as opções não servem, sem gravar nada.
 * tamanho é o número de passos (t1, t8), de itens (t4) ou de arquivos (t3).
 */
export const TAREFAS = Object.freeze({
  t1: cadeia('t1', 'cadeia de passos: cada arquivo traz um passo e o nome do arquivo seguinte', false),
  t8: cadeia('t8', 'cadeia de passos narrada: a mesma cadeia, com uma frase pedida antes de cada passo', true),
  t4: {
    descricao: 'lista de operações: um arquivo com todos os itens, divididos em partes',
    conferir: ({ tamanho, opcoes } = {}) => {
      conferirTamanho(tamanho);
      conferirT4({ ...opcoesAceitas('t4', opcoes, ['partes', 'prompt']), itens: tamanho });
    },
    gerar: ({ pasta, semente, tamanho, opcoes }) =>
      gerarT4({ ...opcoesAceitas('t4', opcoes, ['partes', 'prompt']), pasta, semente, itens: tamanho }),
    verificar: ({ pasta, gabarito }) => verificarT4({ pasta, gabarito }),
  },
  t3: {
    descricao: 'a mesma mudança em vários arquivos: trocar o valor de uma chave em todos os arquivos de uma pasta',
    conferir: ({ tamanho, opcoes } = {}) => {
      conferirTamanho(tamanho);
      conferirT3({ ...opcoesAceitas('t3', opcoes, ['prompt']), arquivos: tamanho });
    },
    gerar: ({ pasta, semente, tamanho, opcoes }) =>
      gerarT3({ ...opcoesAceitas('t3', opcoes, ['prompt']), pasta, semente, arquivos: tamanho }),
    verificar: ({ pasta, gabarito }) => verificarT3({ pasta, gabarito }),
  },
});

/** Nomes das tarefas do registro, na ordem em que foram declaradas. */
export const NOMES_DAS_TAREFAS = Object.freeze(Object.keys(TAREFAS));
