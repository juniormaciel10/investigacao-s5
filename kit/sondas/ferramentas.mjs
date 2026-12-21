// Ferramentas mandadas nas sondas, no formato da Chat Completions e no da Responses.
import fs from 'node:fs';

/** A ferramenta de leitura de arquivo, no formato da Chat Completions. */
export const FERRAMENTA_READ = {
  type: 'function',
  function: {
    name: 'read',
    description: 'Read the contents of a file. Use offset and limit to read part of a large file.',
    parameters: {
      type: 'object',
      properties: {
        path: { type: 'string', description: 'Path to the file to read' },
        offset: { type: 'number', description: 'Line number to start reading from' },
        limit: { type: 'number', description: 'Maximum number of lines to read' },
      },
      required: ['path'],
    },
  },
};

/**
 * Recebe uma lista de ferramentas em qualquer dos dois formatos e devolve as duas versões:
 * { chat: [{ type, function: { name, ... } }], responses: [{ type, name, ... }] }.
 * Só entram as ferramentas do tipo "function".
 */
export function converterFerramentas(ferramentas) {
  if (!Array.isArray(ferramentas)) throw new Error('As ferramentas têm de vir numa lista.');
  const chat = [];
  const responses = [];
  for (const f of ferramentas) {
    if (!f || typeof f !== 'object' || f.type !== 'function') continue;
    if (f.function && typeof f.function === 'object') {
      chat.push(structuredClone(f));
      responses.push({ type: 'function', ...structuredClone(f.function) });
    } else if (typeof f.name === 'string') {
      const { type, ...resto } = structuredClone(f);
      responses.push({ type, ...resto });
      chat.push({ type: 'function', function: resto });
    }
  }
  if (chat.length === 0) throw new Error('Nenhuma ferramenta do tipo "function" na lista.');
  return { chat, responses };
}

/** Lê as ferramentas do campo "tools" de um arquivo JSON com o corpo de um pedido. */
export function lerFerramentasDe(arquivo) {
  let corpo;
  try {
    corpo = JSON.parse(fs.readFileSync(arquivo, 'utf8'));
  } catch (erro) {
    throw new Error(`Não consegui ler as ferramentas de ${arquivo}: ${erro.message}`);
  }
  if (!Array.isArray(corpo?.tools)) throw new Error(`O arquivo ${arquivo} não tem o campo "tools" em lista.`);
  return converterFerramentas(corpo.tools);
}

export const FERRAMENTAS_PADRAO = converterFerramentas([FERRAMENTA_READ]);
