// Escada: quando um pedido é recusado, descobre qual campo retirado faz o pedido passar.

function partes(caminho) {
  return String(caminho).split('.');
}

/** Diz se o corpo tem o campo do caminho com ponto (por exemplo "reasoning.summary"). */
export function tem(corpo, caminho) {
  let atual = corpo;
  for (const parte of partes(caminho)) {
    if (atual === null || typeof atual !== 'object' || !Object.hasOwn(atual, parte)) return false;
    atual = atual[parte];
  }
  return true;
}

/** Devolve uma cópia do corpo sem o campo do caminho com ponto. O corpo original não muda. */
export function retirar(corpo, caminho) {
  const copia = structuredClone(corpo);
  const lista = partes(caminho);
  let atual = copia;
  for (let i = 0; i < lista.length - 1; i++) {
    atual = atual?.[lista[i]];
    if (atual === null || typeof atual !== 'object') return copia;
  }
  delete atual[lista.at(-1)];
  return copia;
}

// Campos que o corpo do erro aponta, nos formatos { detail: [{ loc }] } e { error: { param } }.
function camposDoErro(resposta) {
  let json = resposta.json ?? null;
  if (json === null && typeof resposta.texto === 'string') {
    try {
      json = JSON.parse(resposta.texto);
    } catch {
      json = null;
    }
  }
  const campos = [];
  if (Array.isArray(json?.detail)) {
    for (const item of json.detail) {
      if (Array.isArray(item?.loc)) campos.push(item.loc.filter((p) => p !== 'body').join('.'));
    }
  }
  if (typeof json?.error?.param === 'string') campos.push(json.error.param);
  return campos.filter((c) => c !== '');
}

function acharPista(resposta, candidatos) {
  const campos = camposDoErro(resposta);
  const exato = candidatos.find((c) => campos.includes(c));
  if (exato) return exato;
  return candidatos.find((c) => campos.some((campo) => campo.startsWith(c + '.') || c.startsWith(campo + '.'))) ?? null;
}

const recusado = (status) => typeof status === 'number' && status >= 400 && status < 500;
const aceito = (status) => typeof status === 'number' && status >= 200 && status < 300;

/**
 * Manda o corpo. Se a resposta for 4xx, reenvia tirando um candidato por vez
 * (sempre a partir do corpo original) até um pedido passar.
 * Se o corpo do erro apontar um dos candidatos, ele é o primeiro a sair.
 * Faz no máximo 1 pedido mais um por candidato presente no corpo.
 *
 * enviar(corpo, retirado) faz o pedido e devolve a resposta ({ status, json, texto, ... });
 * retirado é null no primeiro pedido.
 *
 * Devolve { status, passouDireto, pista, tentativas: [{ retirado, status }],
 *           retiradaQuePassou, corpoQuePassou, respostaQuePassou, resposta }.
 */
export async function escada({ corpo, candidatos, enviar }) {
  if (typeof enviar !== 'function') throw new Error('escada: falta a função enviar.');
  const resposta = await enviar(corpo, null);
  const resultado = {
    status: resposta.status,
    passouDireto: aceito(resposta.status),
    pista: null,
    tentativas: [],
    retiradaQuePassou: null,
    corpoQuePassou: null,
    respostaQuePassou: null,
    resposta,
  };
  if (!recusado(resposta.status)) return resultado;

  const presentes = [...new Set(candidatos ?? [])].filter((c) => tem(corpo, c));
  resultado.pista = acharPista(resposta, presentes);
  const ordem = resultado.pista ? [resultado.pista, ...presentes.filter((c) => c !== resultado.pista)] : presentes;

  for (const candidato of ordem) {
    const menor = retirar(corpo, candidato);
    const tentativa = await enviar(menor, candidato);
    resultado.tentativas.push({ retirado: candidato, status: tentativa.status });
    if (aceito(tentativa.status)) {
      resultado.retiradaQuePassou = candidato;
      resultado.corpoQuePassou = menor;
      resultado.respostaQuePassou = tentativa;
      break;
    }
  }
  return resultado;
}
