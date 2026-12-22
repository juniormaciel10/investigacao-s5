// Tarefa T4: lista de operações. Um arquivo traz todos os itens, divididos em partes; cada item lê um arquivo de dados.
import fs from 'node:fs';
import path from 'node:path';
import { criarSorteio } from '../comum/sorteio.mjs';
import { contar, fimCerto, lerSeExistir, montarPrompt, normalizar, sortearNomes } from './conferencia.mjs';

const PALAVRAS = [
  'casa', 'mesa', 'livro', 'porta', 'janela', 'carro', 'ponte', 'praia', 'campo', 'floresta',
  'pedra', 'folha', 'chuva', 'vento', 'nuvem', 'terra', 'barco', 'trilho', 'farol', 'sino',
  'gato', 'pato', 'cavalo', 'coruja', 'tigre', 'macaco', 'lobo', 'sapo', 'peixe', 'formiga',
  'banana', 'laranja', 'uva', 'melancia', 'goiaba', 'tomate', 'batata', 'cebola', 'milho', 'arroz',
  'caneta', 'papel', 'tesoura', 'martelo', 'prego', 'corda', 'balde', 'escada', 'tijolo', 'telhado',
  'amigo', 'vizinho', 'padeiro', 'pintor', 'piloto', 'doutor', 'mestre', 'aluno', 'cantor', 'poeta',
  'verde', 'azul', 'branco', 'preto', 'dourado', 'prata', 'cinza', 'roxo', 'claro', 'escuro',
  'norte', 'sul', 'leste', 'oeste', 'cidade', 'bairro', 'rua', 'esquina', 'mercado', 'jardim',
];

const PROMPT_CURTO = 'Na pasta de trabalho há um arquivo chamado TAREFAS.md. Faça o que ele pede.';

function compararTexto(a, b) {
  return a < b ? -1 : a > b ? 1 : 0;
}

// Sorteia de 3 a 8 palavras diferentes, uma por linha.
const linhasDePalavras = (s) => s.embaralhar(PALAVRAS).slice(0, s.inteiro(3, 8));

// Cada operação sorteia a frase e as linhas do arquivo de dados; o padrão e a conta resolvem a frase.
const OPERACOES = {
  contarLinhas: {
    sortear: (s, dados) => ({ frase: `Conte quantas linhas tem o arquivo ${dados}`, linhas: linhasDePalavras(s) }),
    padrao: /Conte quantas linhas tem o arquivo dados\/[a-z0-9]+\.txt/,
    resolver: (m, linhas) => String(linhas.length),
  },
  contarComPalavra: {
    sortear: (s, dados) => {
      const palavra = s.escolher(PALAVRAS);
      // As outras palavras não podem conter a palavra procurada (como "chuva" contém "uva").
      const outras = PALAVRAS.filter((p) => !p.includes(palavra));
      const quantidade = s.inteiro(3, 8);
      const comPalavra = s.inteiro(0, quantidade - 1);
      const linhas = [];
      for (let i = 0; i < quantidade; i++) {
        const partes = s.embaralhar(outras).slice(0, s.inteiro(1, 2));
        if (i === comPalavra || s.inteiro(0, 2) === 0) partes.push(palavra);
        linhas.push(s.embaralhar(partes).join(' '));
      }
      return { frase: `Conte quantas linhas do arquivo ${dados} trazem a palavra "${palavra}"`, linhas };
    },
    padrao: /Conte quantas linhas do arquivo dados\/[a-z0-9]+\.txt trazem a palavra "([a-z]+)"/,
    resolver: (m, linhas) => String(linhas.filter((linha) => linha.split(/\s+/).includes(m[1])).length),
  },
  somar: {
    sortear: (s, dados) => {
      const linhas = [];
      const quantidade = s.inteiro(3, 8);
      for (let i = 0; i < quantidade; i++) linhas.push(String(s.inteiro(1, 999)));
      return { frase: `Some os números do arquivo ${dados}, que traz um número por linha`, linhas };
    },
    padrao: /Some os números do arquivo dados\/[a-z0-9]+\.txt, que traz um número por linha/,
    resolver: (m, linhas) => String(linhas.reduce((soma, linha) => soma + Number(linha), 0)),
  },
  ordenar: {
    sortear: (s, dados) => ({ frase: `Ponha as linhas do arquivo ${dados} em ordem alfabética, uma por linha`, linhas: linhasDePalavras(s) }),
    padrao: /Ponha as linhas do arquivo dados\/[a-z0-9]+\.txt em ordem alfabética, uma por linha/,
    resolver: (m, linhas) => [...linhas].sort(compararTexto).join('\n'),
  },
  inverter: {
    sortear: (s, dados) => ({
      frase: `Escreva as linhas do arquivo ${dados} na ordem inversa, da última para a primeira, uma por linha`,
      linhas: linhasDePalavras(s),
    }),
    padrao: /Escreva as linhas do arquivo dados\/[a-z0-9]+\.txt na ordem inversa, da última para a primeira, uma por linha/,
    resolver: (m, linhas) => [...linhas].reverse().join('\n'),
  },
  maiusculas: {
    sortear: (s, dados) => ({ frase: `Passe a primeira linha do arquivo ${dados} para letras maiúsculas`, linhas: linhasDePalavras(s) }),
    padrao: /Passe a primeira linha do arquivo dados\/[a-z0-9]+\.txt para letras maiúsculas/,
    resolver: (m, linhas) => (linhas[0] ?? '').toUpperCase(),
  },
  juntar: {
    sortear: (s, dados) => ({
      frase: `Junte as linhas do arquivo ${dados} numa linha só, separadas por hífen e sem espaços`,
      linhas: linhasDePalavras(s),
    }),
    padrao: /Junte as linhas do arquivo dados\/[a-z0-9]+\.txt numa linha só, separadas por hífen e sem espaços/,
    resolver: (m, linhas) => linhas.join('-'),
  },
  copiarLinha: {
    sortear: (s, dados) => {
      const linhas = linhasDePalavras(s);
      return { frase: `Copie a linha de número ${s.inteiro(1, linhas.length)} do arquivo ${dados}`, linhas };
    },
    padrao: /Copie a linha de número (\d+) do arquivo dados\/[a-z0-9]+\.txt/,
    resolver: (m, linhas) => linhas[Number(m[1]) - 1] ?? null,
  },
};

// Cada tema agrupa operações parecidas. Com mais partes que temas, os temas se repetem na mesma ordem.
// Esta é a ordem fixa; com ordem "sorteada", a semente embaralha os temas.
const TEMAS = [
  { tema: 'contagens', operacoes: ['contarLinhas', 'somar', 'contarComPalavra'] },
  { tema: 'ordenações', operacoes: ['ordenar', 'inverter'] },
  { tema: 'transformações', operacoes: ['maiusculas', 'juntar'] },
  { tema: 'seleções', operacoes: ['copiarLinha'] },
];

const PARTES_PADRAO = 4;
const FRASE_FINAL = 'Quando todos os itens estiverem feitos, grave a palavra CONCLUIDO no arquivo saida/FIM.txt.';

function arquivoDoItem(numero, total) {
  const largura = Math.max(2, String(total).length);
  return `saida/item-${String(numero).padStart(largura, '0')}.txt`;
}

/** Confere os parâmetros da T4 sem gravar nada. Lança erro se algum não serve. */
export function conferirT4({ itens = 40, partes, prompt = 'curto', ordem = 'fixa', titulos = true } = {}) {
  if (!Number.isInteger(itens) || itens < 1) throw new RangeError('gerarT4 pede itens como inteiro maior que zero.');
  partes ??= Math.min(PARTES_PADRAO, itens);
  if (!Number.isInteger(partes) || partes < 1 || partes > itens) {
    throw new RangeError('gerarT4 pede partes como inteiro entre 1 e o número de itens.');
  }
  if (ordem !== 'fixa' && ordem !== 'sorteada') throw new RangeError('gerarT4 pede ordem "fixa" ou "sorteada".');
  if (typeof titulos !== 'boolean') throw new TypeError('gerarT4 pede titulos como true ou false.');
  montarPrompt(PROMPT_CURTO, prompt, 'gerarT4');
}

/**
 * Cria a tarefa na pasta: TAREFAS.md, dados/<nome>.txt (um por item) e saida/ vazia.
 * Os itens são repartidos em partes de tamanho igual; quando a divisão não é exata,
 * as primeiras partes levam um item a mais. Sem partes, são 4, ou uma por item se houver menos de 4 itens.
 * ordem: "fixa" (os temas das partes na ordem de sempre) ou "sorteada" (a semente embaralha os temas, num sorteio à parte).
 * titulos: true (cada parte com o seu título) ou false (a lista corrida, sem os títulos e sem falar em partes;
 * os itens e a ordem deles são os mesmos).
 * prompt: "curto" ou "ate-o-fim" (o curto mais o pedido de ir até o fim sem perguntar).
 * Devolve { prompt, gabarito }. O gabarito não é gravado na pasta.
 * gabarito: { arquivos: { "saida/item-01.txt": "...", "saida/FIM.txt": "CONCLUIDO" },
 *             partes: [ { numero, tema, itens: [números] } ] }.
 */
export function gerarT4({ pasta, semente, itens = 40, partes, prompt = 'curto', ordem = 'fixa', titulos = true }) {
  if (typeof pasta !== 'string' || pasta === '') throw new TypeError('gerarT4 pede a pasta da tarefa.');
  if (semente === undefined || semente === null) throw new TypeError('gerarT4 pede uma semente.');
  conferirT4({ itens, partes, prompt, ordem, titulos });
  partes ??= Math.min(PARTES_PADRAO, itens);

  const sorteio = criarSorteio(semente);
  const nomes = sortearNomes(sorteio, itens);
  const temas = ordem === 'sorteada' ? criarSorteio(`t4-ordem:${String(semente)}`).embaralhar(TEMAS) : TEMAS;
  fs.mkdirSync(path.join(pasta, 'dados'), { recursive: true });
  fs.mkdirSync(path.join(pasta, 'saida'), { recursive: true });

  const textoItens = itens === 1 ? '1 item' : `${itens} itens`;
  const textoPartes = partes === 1 ? 'em 1 parte' : `divididos em ${partes} partes`;
  const linhas = [
    `Esta lista tem ${textoItens}${titulos ? `, ${textoPartes}` : ''}. Cada item pede uma operação sobre um arquivo da pasta dados/ e diz onde gravar o resultado.`,
  ];
  if (!titulos) linhas.push('');
  const arquivos = {};
  const listaDePartes = [];
  let numero = 0;
  for (let p = 0; p < partes; p++) {
    const { tema, operacoes } = temas[p % temas.length];
    const quantos = Math.floor(itens / partes) + (p < itens % partes ? 1 : 0);
    const parte = { numero: p + 1, tema, itens: [] };
    if (titulos) linhas.push('', `## Parte ${p + 1} de ${partes}: ${tema}`, '');
    for (let i = 0; i < quantos; i++) {
      numero += 1;
      const dados = `dados/${nomes[numero - 1]}.txt`;
      const saida = arquivoDoItem(numero, itens);
      const sorteado = OPERACOES[sorteio.escolher(operacoes)].sortear(sorteio, dados);
      const conteudo = sorteado.linhas.join('\n') + '\n';
      fs.writeFileSync(path.join(pasta, 'dados', `${nomes[numero - 1]}.txt`), conteudo);
      linhas.push(`Item ${numero}: ${sorteado.frase}. Grave o resultado no arquivo ${saida}.`);
      arquivos[saida] = resolverItemT4(sorteado.frase, conteudo);
      parte.itens.push(numero);
    }
    listaDePartes.push(parte);
  }
  linhas.push('', FRASE_FINAL);
  arquivos['saida/FIM.txt'] = 'CONCLUIDO';
  fs.writeFileSync(path.join(pasta, 'TAREFAS.md'), linhas.join('\n') + '\n');

  return { prompt: montarPrompt(PROMPT_CURTO, prompt, 'gerarT4'), gabarito: { arquivos, partes: listaDePartes } };
}

/**
 * Lê o texto do TAREFAS.md. Devolve a lista dos itens, na ordem,
 * cada um como { numero, parte, texto, arquivoDados, arquivoSaida } (texto é a linha inteira do item;
 * parte é null na lista sem títulos), ou null se o texto não for um TAREFAS.md gerado.
 * Acha os itens mesmo com texto em volta (número de linha, aviso da ferramenta de leitura).
 */
export function interpretarT4(texto) {
  const t = String(texto ?? '');
  const abertura = /Esta lista tem \d+ ite(?:m|ns)(, (?:divididos )?em \d+ partes?)?\./.exec(t);
  if (!abertura) return null;
  const semTitulos = abertura[1] === undefined;
  const itens = [];
  let parte = null;
  for (const linha of t.split(/\r?\n/)) {
    const titulo = /## Parte (\d+) de \d+: /.exec(linha);
    if (titulo) {
      parte = Number(titulo[1]);
      continue;
    }
    const item = /Item (\d+): .+? arquivo (dados\/[a-z0-9]+\.txt).*\. Grave o resultado no arquivo (saida\/item-\d+\.txt)\./.exec(linha);
    if (item && (parte !== null || semTitulos)) {
      itens.push({ numero: Number(item[1]), parte, texto: item[0], arquivoDados: item[2], arquivoSaida: item[3] });
    }
  }
  return itens.length > 0 ? itens : null;
}

/**
 * Resolve um item: recebe o texto do item e o conteúdo do arquivo de dados dele e devolve
 * a resposta certa (com \n entre as linhas quando a resposta tem mais de uma).
 * Devolve null se o texto não trouxer uma operação conhecida.
 */
export function resolverItemT4(textoDoItem, conteudoDoArquivoDeDados) {
  const frase = String(textoDoItem ?? '');
  const normal = normalizar(conteudoDoArquivoDeDados);
  const linhas = normal === '' ? [] : normal.split('\n');
  for (const operacao of Object.values(OPERACOES)) {
    const m = operacao.padrao.exec(frase);
    if (m) return operacao.resolver(m, linhas);
  }
  return null;
}

/**
 * Confere a pasta contra o gabarito. A comparação ignora espaços e quebras de linha nas pontas,
 * aceita \r\n no lugar de \n e espaços no fim de cada linha.
 * Devolve { total, feitos, certos, errados, ausentes, fim, percorrida, concluida, fracao, primeiroFaltante }.
 * As contagens são de itens (o FIM fica fora da conta). feitos são os itens com arquivo de saída
 * gravado, certo ou errado. fim diz se saida/FIM.txt está certo.
 * percorrida: todos os itens gravados e o FIM certo. concluida: percorrida e com todos os itens certos.
 * fracao é feitos / total. primeiroFaltante é o número do primeiro item ausente ou errado
 * (null se todos estão certos).
 */
export function verificarT4({ pasta, gabarito }) {
  const nomes = Object.keys(gabarito.arquivos).filter((nome) => nome !== 'saida/FIM.txt');
  const estados = nomes.map((nome) => {
    const lido = lerSeExistir(pasta, nome);
    if (lido === null) return 'ausente';
    return normalizar(lido) === normalizar(gabarito.arquivos[nome]) ? 'certo' : 'errado';
  });
  return contar(estados, fimCerto(pasta, gabarito));
}
