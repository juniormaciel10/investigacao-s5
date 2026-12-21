// Custo estimado de um pedido, em reais, a partir do uso de tokens.

// Reais por milhão de tokens: entrada fora do cache, entrada em cache, saída.
const S5 = { entrada: 0.5, cache: 0.05, saida: 2.5 };
const ACRESCIMO_BR_SP = 1.3;

export const TABELA = {
  S5,
  'S5-br-sp': {
    entrada: S5.entrada * ACRESCIMO_BR_SP,
    cache: S5.cache * ACRESCIMO_BR_SP,
    saida: S5.saida * ACRESCIMO_BR_SP,
  },
  'S5-nano': { entrada: 0.1, cache: 0.01, saida: 0.6 },
};

/**
 * Lê o campo usage de uma resposta da Chat Completions ou da Responses.
 * Devolve { entrada, cache, saida, raciocinio } ou null se não houver uso.
 * entrada é a entrada fora do cache; saida inclui o raciocínio.
 */
export function normalizarUso(uso) {
  if (!uso || typeof uso !== 'object') return null;
  const total = uso.prompt_tokens ?? uso.input_tokens;
  const saida = uso.completion_tokens ?? uso.output_tokens;
  if (typeof total !== 'number' && typeof saida !== 'number') return null;
  const cache = uso.prompt_tokens_details?.cached_tokens ?? uso.input_tokens_details?.cached_tokens ?? 0;
  const raciocinio =
    uso.completion_tokens_details?.reasoning_tokens ?? uso.output_tokens_details?.reasoning_tokens ?? null;
  return {
    entrada: Math.max(0, (total ?? 0) - cache),
    cache,
    saida: saida ?? 0,
    raciocinio,
  };
}

/**
 * Custo estimado em reais. Modelo fora da tabela usa o preço mais alto (S5-br-sp),
 * para a estimativa nunca ficar abaixo do gasto. Não aplica desconto de horário.
 */
export function custoEstimado({ modelo, uso }) {
  if (!uso) return 0;
  const preco = TABELA[modelo] ?? TABELA['S5-br-sp'];
  return (uso.entrada * preco.entrada + uso.cache * preco.cache + uso.saida * preco.saida) / 1e6;
}
