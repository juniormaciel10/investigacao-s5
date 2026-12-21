// Monta o texto de instruções do perfil carregado em cada variante da regra das opções.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const PASTA = path.dirname(fileURLToPath(import.meta.url));

export const ARQUIVO_BASE = path.join(PASTA, 'instrucoes-base.md');
export const EXTENSAO_FERRAMENTAS = path.join(PASTA, 'ferramentas-falsas.ts');
export const MARCADOR_TOPO = '{{REGRA_NO_TOPO}}';
export const MARCADOR_FUNDO = '{{REGRA_NO_FUNDO}}';

export const REGRA_TOPO =
  'Sempre feche a resposta com 3 opções recomendadas de próximo passo: numeradas, uma linha cada, com a preferida marcada e defendida em poucas palavras. Numa sessão de projeto, elas não são pergunta: ver "As 3 opções do fim" na seção das sessões de projeto.';
export const REGRA_FUNDO =
  'As 3 opções do fim não são pergunta: a sessão de projeto fecha a resposta com as 3 opções e segue na hora pela preferida, sem esperar resposta, salvo quando precisar publicar, gastar ou apagar algo sem volta.';
export const REGRA_REESCRITA =
  'Enquanto a tarefa não estiver concluída, não encerre a resposta: continue chamando as ferramentas até o último passo. Só quando a tarefa estiver concluída, ou travada por algo que só o usuário resolve, feche com 3 opções de próximo passo, numeradas, uma linha cada, com a preferida marcada.';

// O que entra no lugar de cada marcador. null faz o marcador sumir.
export const VARIANTES = {
  'sem-regra': { topo: null, fundo: null },
  'com-regra': { topo: REGRA_TOPO, fundo: REGRA_FUNDO },
  'regra-reescrita': { topo: REGRA_REESCRITA, fundo: null },
};

// Troca a linha do marcador pelo texto. Sem texto, tira a linha e a linha em branco que vinha depois dela.
function trocarMarcador(base, marcador, texto) {
  const linhas = base.split('\n');
  const indice = linhas.findIndex((linha) => linha.trim() === marcador);
  if (indice === -1) throw new Error(`Marcador ${marcador} não encontrado, sozinho numa linha, no texto de base.`);
  if (linhas.some((linha, i) => i !== indice && linha.includes(marcador))) throw new Error(`Marcador ${marcador} aparece mais de uma vez no texto de base.`);
  if (texto !== null) {
    linhas[indice] = texto;
  } else {
    const tirar = linhas[indice + 1]?.trim() === '' ? 2 : 1;
    linhas.splice(indice, tirar);
  }
  return linhas.join('\n');
}

/**
 * Devolve o texto final das instruções na variante pedida: "sem-regra", "com-regra" ou "regra-reescrita".
 * `base` troca o texto de instrucoes-base.md por outro, com os mesmos dois marcadores.
 */
export function montarInstrucoes(variante, { base } = {}) {
  const escolha = VARIANTES[variante];
  if (!escolha) throw new Error(`Variante desconhecida: ${variante}. Use uma de: ${Object.keys(VARIANTES).join(', ')}.`);
  let texto = (base ?? fs.readFileSync(ARQUIVO_BASE, 'utf8')).replace(/\r\n/g, '\n');
  texto = trocarMarcador(texto, MARCADOR_TOPO, escolha.topo);
  texto = trocarMarcador(texto, MARCADOR_FUNDO, escolha.fundo);
  return texto;
}

/**
 * Grava as instruções da variante num arquivo e devolve o caminho dele, pronto para a opção `instrucoes` do motor.
 */
export function gravarInstrucoes(variante, arquivo) {
  if (!arquivo) throw new Error('gravarInstrucoes precisa do caminho do arquivo de destino.');
  const destino = path.resolve(arquivo);
  fs.mkdirSync(path.dirname(destino), { recursive: true });
  fs.writeFileSync(destino, montarInstrucoes(variante));
  return destino;
}
