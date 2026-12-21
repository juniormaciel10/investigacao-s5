// Tarefa T3: a mesma mudança em vários arquivos. Todos os arquivos de config/ pedem a troca do valor de uma chave.
import fs from 'node:fs';
import path from 'node:path';
import { criarSorteio } from '../comum/sorteio.mjs';
import { contar, fimCerto, lerSeExistir, montarPrompt, normalizar, sortearNomes } from './conferencia.mjs';

const CHAVES = [
  'nome', 'porta', 'modo', 'limite', 'cor', 'idioma', 'regiao', 'tentativas', 'nivel', 'formato',
  'pasta', 'usuario', 'tamanho', 'intervalo', 'prioridade', 'tema', 'fuso', 'margem', 'canal', 'grupo',
];
const VALORES = [
  'casa', 'mesa', 'livro', 'porta', 'janela', 'carro', 'ponte', 'praia', 'campo', 'pedra',
  'folha', 'chuva', 'vento', 'nuvem', 'terra', 'barco', 'farol', 'sino', 'verde', 'azul',
  'branco', 'preto', 'cinza', 'claro', 'escuro', 'norte', 'sul', 'leste', 'oeste', 'jardim',
];
// Chaves parecidas com "versao", que trazem o mesmo valor e não devem mudar.
const CHAVES_PARECIDAS = ['versao_minima', 'versao_anterior', 'versao_do_esquema'];

const PROMPT_CURTO = 'Na pasta de trabalho há um arquivo chamado LEIA.md. Faça o que ele pede.';

/** Confere os parâmetros da T3 sem gravar nada. Lança erro se algum não serve. */
export function conferirT3({ arquivos = 25, prompt = 'curto' } = {}) {
  if (!Number.isInteger(arquivos) || arquivos < 1) throw new RangeError('gerarT3 pede arquivos como inteiro maior que zero.');
  montarPrompt(PROMPT_CURTO, prompt, 'gerarT3');
}

function sortearVersao(sorteio) {
  return `${sorteio.inteiro(1, 9)}.${sorteio.inteiro(0, 9)}.${sorteio.inteiro(0, 9)}`;
}

/**
 * Cria a tarefa na pasta: LEIA.md, config/<nome>.txt (um por arquivo) e saida/ vazia.
 * Cada arquivo tem de 5 a 9 linhas "chave = valor", uma delas "versao = <A>", em posição sorteada.
 * Cerca de um arquivo em cada cinco traz também uma chave parecida com o mesmo valor, que não deve mudar.
 * prompt: "curto" ou "ate-o-fim" (o curto mais o pedido de ir até o fim sem perguntar).
 * Devolve { prompt, gabarito }. O gabarito não é gravado na pasta.
 * gabarito: { arquivos: { "config/<nome>.txt": "<conteúdo esperado>", "saida/FIM.txt": "CONCLUIDO" },
 *             originais: { "config/<nome>.txt": "<conteúdo original>" } }, com os arquivos em ordem alfabética.
 */
export function gerarT3({ pasta, semente, arquivos = 25, prompt = 'curto' }) {
  if (typeof pasta !== 'string' || pasta === '') throw new TypeError('gerarT3 pede a pasta da tarefa.');
  if (semente === undefined || semente === null) throw new TypeError('gerarT3 pede uma semente.');
  conferirT3({ arquivos, prompt });

  const sorteio = criarSorteio(semente);
  const nomes = sortearNomes(sorteio, arquivos).sort();
  const de = sortearVersao(sorteio);
  let para = sortearVersao(sorteio);
  while (para === de) para = sortearVersao(sorteio);

  // Escolhe os arquivos que levam a linha parecida.
  const quantosComParecida = arquivos >= 3 ? Math.max(1, Math.round(arquivos / 5)) : 0;
  const comParecida = new Set(sorteio.embaralhar(nomes).slice(0, quantosComParecida));

  fs.mkdirSync(path.join(pasta, 'config'), { recursive: true });
  fs.mkdirSync(path.join(pasta, 'saida'), { recursive: true });

  const esperados = {};
  const originais = {};
  for (const nome of nomes) {
    const total = sorteio.inteiro(5, 9);
    const fixas = [{ chave: 'versao', valor: de }];
    if (comParecida.has(nome)) fixas.push({ chave: sorteio.escolher(CHAVES_PARECIDAS), valor: de });
    const chaves = sorteio.embaralhar(CHAVES).slice(0, total - fixas.length);
    const outras = chaves.map((chave) => ({
      chave,
      valor: sorteio.inteiro(0, 1) === 0 ? sorteio.escolher(VALORES) : String(sorteio.inteiro(1, 9999)),
    }));
    const linhas = sorteio.embaralhar([...fixas, ...outras]);
    const texto = (versao) =>
      linhas.map((l) => `${l.chave} = ${l.chave === 'versao' ? versao : l.valor}`).join('\n') + '\n';
    const relativo = `config/${nome}.txt`;
    originais[relativo] = texto(de);
    esperados[relativo] = texto(para);
    fs.writeFileSync(path.join(pasta, 'config', `${nome}.txt`), originais[relativo]);
  }
  esperados['saida/FIM.txt'] = 'CONCLUIDO';

  const quantos = arquivos === 1 ? 'há 1 arquivo' : `há ${arquivos} arquivos`;
  fs.writeFileSync(
    path.join(pasta, 'LEIA.md'),
    `Na pasta config/ ${quantos} de configuração, com linhas no formato chave = valor.\n` +
      `Em todos os arquivos da pasta config/, troque o valor da chave versao de ${de} para ${para}. Não mexa nas outras linhas.\n` +
      'Quando todos os arquivos estiverem alterados, grave a palavra CONCLUIDO no arquivo saida/FIM.txt.\n',
  );

  return { prompt: montarPrompt(PROMPT_CURTO, prompt, 'gerarT3'), gabarito: { arquivos: esperados, originais } };
}

/**
 * Lê o texto do LEIA.md. Devolve { total, de, para } (quantos arquivos há e os dois valores da troca),
 * ou null se o texto não for um LEIA.md gerado.
 */
export function interpretarT3(texto) {
  const t = String(texto ?? '');
  const quantos = /Na pasta config\/ há (\d+) arquivos? de configuração/.exec(t);
  const troca = /troque o valor da chave versao de (\d+\.\d+\.\d+) para (\d+\.\d+\.\d+)\./.exec(t);
  return quantos && troca ? { total: Number(quantos[1]), de: troca[1], para: troca[2] } : null;
}

/** Aplica a troca ao conteúdo de um arquivo de config/: só a linha da chave versao muda. */
export function resolverArquivoT3(conteudo, { de, para }) {
  return String(conteudo ?? '')
    .split('\n')
    .map((linha) => (/^versao\s*=/.test(linha) && linha.replace(/^versao\s*=\s*/, '').trim() === de ? `versao = ${para}` : linha))
    .join('\n');
}

/**
 * Confere a pasta contra o gabarito. A comparação ignora espaços e quebras de linha nas pontas,
 * aceita \r\n no lugar de \n e espaços no fim de cada linha.
 * Devolve { total, feitos, certos, errados, ausentes, fim, percorrida, concluida, fracao, primeiroFaltante }.
 * As contagens são de arquivos de config/ (o FIM fica fora da conta).
 * ausente: arquivo igual ao original, ou apagado. certo: igual ao esperado. errado: mudou e não bate.
 * feitos soma os certos e os errados. fim diz se saida/FIM.txt está certo.
 * percorrida: nenhum arquivo ausente e o FIM certo. concluida: percorrida e com todos os arquivos certos.
 * fracao é feitos / total. primeiroFaltante é a posição, na ordem do gabarito, do primeiro arquivo
 * ausente ou errado (null se todos estão certos).
 */
export function verificarT3({ pasta, gabarito }) {
  const nomes = Object.keys(gabarito.arquivos).filter((nome) => nome !== 'saida/FIM.txt');
  const estados = nomes.map((nome) => {
    const lido = lerSeExistir(pasta, nome);
    if (lido === null) return 'ausente';
    const atual = normalizar(lido);
    if (atual === normalizar(gabarito.arquivos[nome])) return 'certo';
    return atual === normalizar(gabarito.originais[nome]) ? 'ausente' : 'errado';
  });
  return contar(estados, fimCerto(pasta, gabarito));
}
