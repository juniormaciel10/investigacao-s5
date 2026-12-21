// Custo estimado de um uso de tokens, em reais, pela tabela pública da Maritaca.

const MILHAO = 1_000_000;
const ACRESCIMO_BR_SP = 1.3;
const DESCONTO_NOTURNO = 0.3;
const INICIO_DA_NOITE = 22;
const FIM_DA_NOITE = 6;
const FUSO_DE_BRASILIA_H = -3;

const S5 = { entrada: 0.5, cache: 0.05, saida: 2.5 };

/** Preço em reais por milhão de tokens: entrada fora do cache, entrada em cache e saída. */
export const TABELA = Object.freeze({
  s5: Object.freeze({ ...S5 }),
  's5-br-sp': Object.freeze({
    entrada: S5.entrada * ACRESCIMO_BR_SP,
    cache: S5.cache * ACRESCIMO_BR_SP,
    saida: S5.saida * ACRESCIMO_BR_SP,
  }),
  's5-nano': Object.freeze({ entrada: 0.1, cache: 0.01, saida: 0.6 }),
});

/** Preços do modelo, ou null se ele não está na tabela. O nome vale em maiúsculas e minúsculas. */
export function precoDe(modelo) {
  return TABELA[String(modelo ?? '').trim().toLowerCase()] ?? null;
}

/** Diz se o instante cai no horário do desconto noturno, das 22:00 às 06:00 de Brasília. */
export function ehNoturno(quando) {
  const data = quando instanceof Date ? quando : new Date(quando);
  if (Number.isNaN(data.getTime())) throw new RangeError('custo: "quando" não é uma data válida.');
  const hora = (((data.getUTCHours() + FUSO_DE_BRASILIA_H) % 24) + 24) % 24;
  return hora >= INICIO_DA_NOITE || hora < FIM_DA_NOITE;
}

const numero = (valor) => (Number.isFinite(valor) && valor > 0 ? valor : 0);

/**
 * Custo com as parcelas separadas.
 * uso: { entrada, cache, saida, raciocinio }. entrada é a entrada fora do cache.
 * saida é o total de saída que a API informa, já com os tokens de raciocínio.
 * quando: Date ou texto ISO do pedido. Sem quando, vale o preço cheio.
 * O desconto noturno incide só na entrada fora do cache e na saída.
 * Devolve { total, entrada, cache, saida, noturno }. Lança erro se o modelo não está na tabela.
 */
export function custoDetalhado({ modelo, uso, quando } = {}) {
  const preco = precoDe(modelo);
  if (!preco) throw new Error(`custo: modelo sem preço na tabela: "${modelo}".`);
  const noturno = quando === undefined || quando === null ? false : ehNoturno(quando);
  const fator = noturno ? 1 - DESCONTO_NOTURNO : 1;
  const entrada = (numero(uso?.entrada) * preco.entrada * fator) / MILHAO;
  const cache = (numero(uso?.cache) * preco.cache) / MILHAO;
  const saida = (numero(uso?.saida) * preco.saida * fator) / MILHAO;
  return { total: entrada + cache + saida, entrada, cache, saida, noturno };
}

/** Custo em reais de um uso de tokens. Ver custoDetalhado. */
export function custo(argumentos) {
  return custoDetalhado(argumentos).total;
}
