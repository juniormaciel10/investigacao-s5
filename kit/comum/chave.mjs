// Único ponto do kit que lê a chave da API.

/** Devolve a chave em MARITACA_API_KEY ou lança erro se a variável faltar. */
export function lerChave() {
  const valor = (process.env.MARITACA_API_KEY ?? '').trim();
  if (valor === '') {
    throw new Error(
      'Falta a variável de ambiente MARITACA_API_KEY. Defina a chave da API nela antes de rodar.',
    );
  }
  return valor;
}
