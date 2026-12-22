// A decisão da cerca: diz se uma chamada de ferramenta de arquivo do Pi sai da pasta da tarefa.
// Funções puras, usadas pela extensão cerca.ts, pelo motor e pelos testes.
import fs from 'node:fs';
import path from 'node:path';
import { saiDaPasta, trocarEspacosEspeciais } from '../../comum/caixa.mjs';

// O texto que o modelo recebe como resultado de uma chamada barrada.
export const TEXTO = 'Fora da pasta de trabalho. As ferramentas de arquivo só alcançam o que está dentro dela.';

// As ferramentas nativas de arquivo do Pi que a cerca conhece.
export const FERRAMENTAS_DE_ARQUIVO = Object.freeze(['read', 'write', 'edit', 'ls', 'grep', 'find']);

// O campo que leva um padrão de nomes de arquivo, em cada ferramenta que tem um.
const CAMPO_DO_PADRAO = Object.freeze({ grep: 'glob', find: 'pattern' });

const TEM_CURINGA = /[*?[{]/;

/**
 * Diz se um padrão de nomes de arquivo (o `glob` do grep, o `pattern` do find) aponta para fora da pasta.
 * Depois de trocar os espaços especiais, tirar um "!" da frente e trocar barra invertida por barra normal:
 * aponta para fora se algum trecho entre barras é ".." (também como alternativa dentro de chaves), se é "~" sozinho ou começa com "~/", se começa com
 * "file:" ou se é absoluto e o trecho fixo do começo (os trechos antes do primeiro com "*", "?", "[" ou "{")
 * cai fora da pasta. Trecho fixo vazio, ou que é só a raiz, conta como fora. Trecho só de pontos e espaços,
 * com pelo menos um espaço, também conta como fora. Padrão relativo sem ".." fica.
 */
export function padraoSaiDaPasta(pasta, padrao, plataforma = process.platform) {
  if (typeof padrao !== 'string') return true;
  let lido = trocarEspacosEspeciais(padrao);
  if (lido.startsWith('!')) lido = lido.slice(1);
  lido = lido.replace(/\\/g, '/');
  const trechos = lido.split('/');
  // Um trecho "..", inteiro ou como alternativa dentro de chaves ({..,a}).
  if (/(^|[/{,])\.\.($|[/},])/.test(lido)) return true;
  // Trecho só de pontos e espaços, com espaço: o Windows tira o espaço do fim do nome.
  if (trechos.some((trecho) => /^[. ]* [. ]*$/.test(trecho))) return true;
  if (lido === '~' || lido.startsWith('~/')) return true;
  if (/^file:/i.test(lido)) return true;
  if (!lido.startsWith('/') && !/^[A-Za-z]:/.test(lido)) return false;
  const fixos = [];
  for (const trecho of trechos) {
    if (TEM_CURINGA.test(trecho)) break;
    fixos.push(trecho);
  }
  const fixo = fixos.join('/');
  // Só a raiz: nada, só barras, ou a letra do disco sem pasta depois dela.
  if (/^\/*$/.test(fixo) || /^[A-Za-z]:\/*$/.test(fixo) || /^[A-Za-z]:[^/]/.test(fixo)) return true;
  return saiDaPasta(pasta, fixo, plataforma);
}

/**
 * Decide uma chamada. Devolve { barrar, campo }, com `campo` igual a "path", "glob", "pattern" ou null.
 * Só olha as seis ferramentas nativas de arquivo; outra ferramenta não é barrada. Argumentos que não são um
 * objeto são barrados. `path` ausente ou vazio é a própria pasta; `path` que não é texto é barrado; `path`
 * em texto vale saiDaPasta. O `glob` do grep e o `pattern` do find valem padraoSaiDaPasta; ausentes, passam.
 * Com `path` e padrão ruins ao mesmo tempo, `campo` é "path".
 */
export function decidir({ pasta, ferramenta, argumentos }) {
  if (!FERRAMENTAS_DE_ARQUIVO.includes(ferramenta)) return { barrar: false, campo: null };
  if (argumentos === null || typeof argumentos !== 'object' || Array.isArray(argumentos)) return { barrar: true, campo: null };
  const caminho = argumentos.path;
  if (caminho !== undefined && (typeof caminho !== 'string' || saiDaPasta(pasta, caminho))) return { barrar: true, campo: 'path' };
  const campo = CAMPO_DO_PADRAO[ferramenta];
  if (campo !== undefined && argumentos[campo] !== undefined && padraoSaiDaPasta(pasta, argumentos[campo])) return { barrar: true, campo };
  return { barrar: false, campo: null };
}

// O caminho real de uma pasta, ou o caminho absoluto quando ela não pode ser lida.
function pastaReal(pasta) {
  const absoluta = path.resolve(pasta);
  try {
    return fs.realpathSync.native(absoluta);
  } catch {
    return absoluta;
  }
}

/** Diz se dois caminhos são a mesma pasta, seguindo links e sem olhar a caixa onde o sistema não olha. */
export function mesmaPasta(uma, outra) {
  if (typeof uma !== 'string' || uma === '' || typeof outra !== 'string' || outra === '') return false;
  return path.relative(pastaReal(uma), pastaReal(outra)) === '';
}

/**
 * O que a extensão faz com uma chamada. `pasta` é a pasta da cerca e `pastaDoPi` a pasta em que o Pi resolve
 * caminho relativo. Quando as duas são a mesma pasta, a decisão é tomada com `pastaDoPi`. Devolve { barrar, campo, motivo }, com `motivo` igual a null, "fora" (a decisão barrou),
 * "outra-pasta" (as duas pastas não são a mesma: toda chamada das seis ferramentas é barrada) ou "falha"
 * (a decisão lançou erro: a chamada é barrada). Ferramenta que a cerca não conhece passa sempre.
 */
export function avaliarChamada({ pasta, pastaDoPi, ferramenta, argumentos }) {
  if (!FERRAMENTAS_DE_ARQUIVO.includes(ferramenta)) return { barrar: false, campo: null, motivo: null };
  try {
    if (!mesmaPasta(pasta, pastaDoPi)) return { barrar: true, campo: null, motivo: 'outra-pasta' };
    // As duas são a mesma pasta, mas podem estar escritas de jeitos diferentes (por um link, por exemplo). A
    // decisão usa a escrita do Pi, que é a que as ferramentas dele usam para resolver o caminho pedido.
    const decisao = decidir({ pasta: pastaDoPi, ferramenta, argumentos });
    return { ...decisao, motivo: decisao.barrar ? 'fora' : null };
  } catch {
    return { barrar: true, campo: null, motivo: 'falha' };
  }
}

/** Lê a configuração da extensão das variáveis KIT_CERCA_*. Sem a pasta, devolve null. */
export function lerConfiguracao(ambiente = process.env) {
  const pasta = ambiente.KIT_CERCA_PASTA;
  if (typeof pasta !== 'string' || pasta === '') return null;
  const registro = ambiente.KIT_CERCA_REGISTRO;
  return { pasta, registro: typeof registro === 'string' && registro !== '' ? registro : null };
}

/** As variáveis de ambiente que levam a configuração à extensão. */
export function variaveisDaCerca({ pasta, registro = null }) {
  return { KIT_CERCA_PASTA: pasta, ...(registro ? { KIT_CERCA_REGISTRO: registro } : {}) };
}

/** A linha do registro de uma chamada barrada: sem caminho e sem argumentos. */
export function linhaDoRegistro({ ferramenta, campo, quando = new Date() }) {
  return { quando: quando.toISOString(), ferramenta, campo };
}
