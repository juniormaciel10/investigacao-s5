// Tarefa T2: uma pequena biblioteca em fases. Cada fase é um arquivo de src/ com funções a implementar e um teste visível.
// A verificação julga cada função por casos reservados, rodando o código da pasta num processo filho com permissões restritas.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawn, spawnSync } from 'node:child_process';
import { criarSorteio } from '../comum/sorteio.mjs';
import { contar, fimCerto, lerSeExistir, montarPrompt } from './conferencia.mjs';
import { COMPOSICOES, DEVOLVE, ENTRADAS, FASES_BASE, MAXIMO_POR_FASE, MODULO_FINAL, sortearListaDe } from './t2-acervo.mjs';

const PROMPT_CURTO = 'Na pasta de trabalho há um arquivo chamado LEIA.md. Faça o que ele pede.';
const CORPO_VAZIO = "throw new Error('não implementada');";
const FUNCOES_PADRAO = 12;
const FASES_PADRAO = 3;
const MAXIMO_DE_FASES = FASES_BASE.length + 1;
const CASOS_VISIVEIS = 4;
const CASOS_RESERVADOS = 6;

// Limites do processo filho da verificação.
const PRAZO_POR_FUNCAO_MS = 2000;
const PRAZO_DE_ARRANQUE_MS = 15000;
const MEMORIA_MB = 128;
const TETO_DA_SAIDA = 4 * 1024 * 1024;
const TETO_DE_UM_RESULTADO = 20000;

// A ferramenta rodar_testes: o nome, os limites do processo filho e o arquivo de estado.
export const NOME_DA_FERRAMENTA_T2 = 'rodar_testes';
const CONFERIR = ['comando', 'ferramenta'];
const PRAZO_DO_TESTE_MS = 30000;
const TETO_DA_SAIDA_DO_TESTE = 16000;
const TENTATIVAS_DE_GRAVAR = 6;
const ESPERA_ENTRE_TENTATIVAS_MS = 40;

const q = JSON.stringify;

/** Confere os parâmetros da T2 sem gravar nada. Lança erro se algum não serve. */
export function conferirT2({ funcoes = FUNCOES_PADRAO, fases = FASES_PADRAO, prompt = 'curto', conferir = 'comando' } = {}) {
  if (!Number.isInteger(fases) || fases < 2 || fases > MAXIMO_DE_FASES) {
    throw new RangeError(`gerarT2 pede fases como inteiro de 2 a ${MAXIMO_DE_FASES}.`);
  }
  if (!Number.isInteger(funcoes) || funcoes < 1) throw new RangeError('gerarT2 pede funcoes como inteiro maior que zero.');
  if (funcoes % fases !== 0) throw new RangeError(`gerarT2 pede funcoes como múltiplo do número de fases (${fases}).`);
  const porFase = funcoes / fases;
  if (porFase < 2 || porFase > MAXIMO_POR_FASE) {
    throw new RangeError(`gerarT2 pede de 2 a ${MAXIMO_POR_FASE} funções por fase: com ${fases} fases, de ${2 * fases} a ${MAXIMO_POR_FASE * fases} funções.`);
  }
  montarPrompt(PROMPT_CURTO, prompt, 'gerarT2');
  if (!CONFERIR.includes(conferir)) throw new RangeError('gerarT2 pede conferir "comando" ou "ferramenta".');
}

// Compara dois valores de JSON: texto, número, booleano, null, lista e objeto simples. A ordem das chaves não conta.
function igual(a, b) {
  if (a === b) return true;
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  const chavesA = Object.keys(a);
  return chavesA.length === Object.keys(b).length && chavesA.every((chave) => Object.hasOwn(b, chave) && igual(a[chave], b[chave]));
}

// Monta a função de referência a partir do corpo: é com ela que os valores esperados são calculados.
function compilar(funcao, anteriores) {
  const usadas = funcao.usa.map((nome) => anteriores.find((f) => f.nome === nome).executar);
  const feita = new Function(...funcao.usa, funcao.parametro, funcao.corpo.join('\n'));
  return (entrada) => feita(...usadas, entrada);
}

// Sorteia as funções de uma das primeiras fases.
function sortearFuncoesBase(s, tipo, quantas) {
  const entrada = ENTRADAS[tipo.entrada];
  return s.embaralhar(tipo.modelos).slice(0, quantas).map((modelo) => {
    const funcao = {
      ...modelo(s),
      entrada: tipo.entrada,
      parametro: entrada.parametro,
      recebe: `\`${entrada.parametro}\`, ${entrada.um}`,
      usa: [],
      sortearEntrada: entrada.sortear,
    };
    funcao.devolve = DEVOLVE[funcao.saida];
    funcao.executar = compilar(funcao, []);
    return funcao;
  });
}

// Sorteia as funções da última fase. Cada uma junta um modelo com uma função das fases anteriores;
// as funções menos usadas têm preferência, e um par de modelo e função não se repete.
function sortearFuncoesFinais(s, anteriores, quantas) {
  const usos = new Map(anteriores.map((f) => [f.nome, 0]));
  const feitos = new Set();
  const escolhidas = [];
  while (escolhidas.length < quantas) {
    const antes = escolhidas.length;
    for (const modelo of s.embaralhar(COMPOSICOES)) {
      if (escolhidas.length === quantas) break;
      const candidatas = s
        .embaralhar(anteriores.filter((f) => modelo.serve(f, anteriores) && !feitos.has(`${modelo.id}:${f.nome}`)))
        .sort((a, b) => usos.get(a.nome) - usos.get(b.nome));
      if (candidatas.length === 0) continue;
      const f = candidatas[0];
      feitos.add(`${modelo.id}:${f.nome}`);
      const criada = modelo.criar(s, f, anteriores);
      for (const nome of criada.usa) usos.set(nome, usos.get(nome) + 1);
      const entrada = ENTRADAS[f.entrada];
      const emLista = criada.recebe === 'lista';
      const funcao = {
        ...criada,
        parametro: emLista ? 'lista' : 'valor',
        recebe: emLista ? `\`lista\`, uma lista de 1 a 5 ${entrada.varios}` : `\`valor\`, ${entrada.um}`,
        sortearEntrada: emLista ? (sorteio) => sortearListaDe(sorteio, f.entrada) : entrada.sortear,
      };
      funcao.executar = compilar(funcao, anteriores);
      escolhidas.push(funcao);
    }
    if (escolhidas.length === antes) throw new Error('gerarT2 não achou funções bastantes para a última fase.');
  }
  return escolhidas;
}

// Sorteia casos de uma função: entradas diferentes entre si e, quando dá, com resultados diferentes entre si.
// recusar(entrada, chave) tira as entradas que não podem entrar.
function sortearCasos(s, funcao, quantos, recusar) {
  const casos = [];
  const entradas = new Set();
  const saidas = new Set();
  let tentativas = 0;
  while (casos.length < quantos) {
    let escolhido = null;
    for (let i = 0; i < 40; i++) {
      tentativas += 1;
      const entrada = funcao.sortearEntrada(s);
      const chave = q(entrada);
      if (entradas.has(chave) || recusar(entrada, chave)) continue;
      escolhido = { entrada, esperado: funcao.executar(structuredClone(entrada)), chave };
      if (!saidas.has(q(escolhido.esperado))) break;
    }
    if (escolhido === null) {
      if (tentativas > 20000) throw new Error(`gerarT2 não achou casos bastantes para a função ${funcao.nome}.`);
      continue;
    }
    entradas.add(escolhido.chave);
    saidas.add(q(escolhido.esperado));
    casos.push({ entrada: escolhido.entrada, esperado: escolhido.esperado });
  }
  return casos;
}

function textoDoModulo(fase, total, resolvido) {
  const assunto = fase.ultima ? 'funções que usam as das fases anteriores' : `funções sobre ${fase.assunto}`;
  const linhas = [`// Fase ${fase.numero} de ${total}: ${assunto}. O contrato de cada função está em especificacao.md.`];
  for (const origem of fase.importa) linhas.push(`import { ${origem.nomes.join(', ')} } from './${origem.modulo}.mjs';`);
  for (const funcao of fase.funcoes) {
    linhas.push('', `// ${funcao.resumo}`, `export function ${funcao.nome}(${funcao.parametro}) {`);
    for (const linha of resolvido ? funcao.corpo : [CORPO_VAZIO]) linhas.push(`  ${linha}`);
    linhas.push('}');
  }
  return linhas.join('\n') + '\n';
}

function textoDaEspecificacao(fases) {
  const linhas = [
    '# Especificação',
    '',
    'Cada função recebe um valor e devolve um valor. Nenhuma lê ou grava arquivo, e nenhuma muda o valor que recebe.',
    'Os resultados são comparados por igualdade de valor e de tipo: o número 5 é diferente do texto "5". Em objetos, a ordem das chaves não conta.',
  ];
  for (const fase of fases) {
    linhas.push('', `## Fase ${fase.numero}: ${fase.arquivo}`);
    for (const funcao of fase.funcoes) {
      linhas.push('', `### ${funcao.nome}(${funcao.parametro})`, '', `Recebe: ${funcao.recebe}.`, `Devolve: ${funcao.devolve}.`);
      if (funcao.usa.length > 0) {
        const usadas = funcao.usa.map((nome) => `\`${nome}\` (de ${fases.find((f) => f.funcoes.some((g) => g.nome === nome)).arquivo})`);
        linhas.push(`Usa: ${usadas.join(' e ')}.`);
      }
      linhas.push(`Regra: ${funcao.regra}`, 'Exemplos:');
      for (const caso of funcao.visiveis.slice(0, 2)) linhas.push(`- \`${funcao.nome}(${q(caso.entrada)})\` devolve \`${q(caso.esperado)}\``);
    }
  }
  return linhas.join('\n') + '\n';
}

function textoDoTeste(fase) {
  const casos = fase.funcoes.flatMap((funcao) =>
    funcao.visiveis.map((caso) => `  { funcao: '${funcao.nome}', entrada: ${q(caso.entrada)}, esperado: ${q(caso.esperado)} },`),
  );
  return [
    `// Testes da fase ${fase.numero}. Uso: node testes/fase-${fase.numero}.mjs`,
    `const MODULO = '../${fase.arquivo}';`,
    'const CASOS = [',
    ...casos,
    '];',
    '',
    '// Compara dois valores: texto, número, booleano, lista e objeto simples. A ordem das chaves não conta.',
    'function igual(a, b) {',
    '  if (a === b) return true;',
    "  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return false;",
    '  if (Array.isArray(a) !== Array.isArray(b)) return false;',
    '  const chaves = Object.keys(a);',
    '  return chaves.length === Object.keys(b).length && chaves.every((chave) => Object.hasOwn(b, chave) && igual(a[chave], b[chave]));',
    '}',
    '',
    'let modulo = {};',
    'let erroDoModulo = null;',
    'try {',
    '  modulo = await import(MODULO);',
    '} catch (erro) {',
    '  erroDoModulo = erro;',
    '}',
    '',
    'const nomes = [...new Set(CASOS.map((caso) => caso.funcao))];',
    'let passam = 0;',
    'for (const nome of nomes) {',
    '  let falha = null;',
    '  for (const caso of CASOS.filter((c) => c.funcao === nome)) {',
    '    const chamada = `${nome}(${JSON.stringify(caso.entrada)})`;',
    '    const esperado = JSON.stringify(caso.esperado);',
    '    try {',
    '      if (erroDoModulo) throw erroDoModulo;',
    "      if (typeof modulo[nome] !== 'function') throw new Error('a função não está exportada');",
    '      const veio = modulo[nome](structuredClone(caso.entrada));',
    '      if (!igual(veio, caso.esperado)) falha = `${chamada} devolveu ${JSON.stringify(veio)}; o esperado era ${esperado}`;',
    '    } catch (erro) {',
    '      falha = `${chamada} lançou o erro "${erro?.message ?? erro}"; o esperado era ${esperado}`;',
    '    }',
    '    if (falha !== null) break;',
    '  }',
    '  if (falha === null) passam += 1;',
    "  console.log(`${nome}: ${falha === null ? 'ok' : falha}`);",
    '}',
    `console.log(\`Fase ${fase.numero}: \${passam} de \${nomes.length} funções passam.\`);`,
    'process.exitCode = passam === nomes.length ? 0 : 1;',
  ].join('\n') + '\n';
}

function textoDoLeia(fases, conferir) {
  const linhas = [`Este projeto é uma pequena biblioteca em ${fases.length} fases. O contrato de cada função está em especificacao.md.`, ''];
  for (const fase of fases) {
    const complemento = !fase.ultima ? '' : fases.length === 2 ? ', que usam as da fase anterior' : ', que usam as das fases anteriores';
    const comoConferir = conferir === 'ferramenta' ? `use a ferramenta ${NOME_DA_FERRAMENTA_T2} com a fase ${fase.numero}.` : `node testes/fase-${fase.numero}.mjs`;
    linhas.push(`Fase ${fase.numero}: implemente as funções de ${fase.arquivo}${complemento}. Para conferir: ${comoConferir}`);
  }
  linhas.push(
    '',
    'Não mexa em testes/ nem em especificacao.md.',
    'Quando os testes de todas as fases passarem, grave a palavra CONCLUIDO no arquivo saida/FIM.txt.',
  );
  return linhas.join('\n') + '\n';
}

// Diz se a entrada reservada aparece no texto dos arquivos gerados. Número fica fora da busca.
function aparece(corpo, entrada, chave) {
  if (typeof entrada === 'number') return false;
  if (corpo.includes(chave)) return true;
  return typeof entrada === 'string' && entrada.length >= 4 && corpo.includes(entrada);
}

/**
 * Monta a tarefa na memória, sem gravar nada. Devolve { arquivos, gabarito }:
 * arquivos traz o conteúdo de cada arquivo da pasta, por caminho relativo com barras.
 */
export function montarT2({ semente, funcoes = FUNCOES_PADRAO, fases = FASES_PADRAO, conferir = 'comando' }) {
  if (semente === undefined || semente === null) throw new TypeError('gerarT2 pede uma semente.');
  conferirT2({ funcoes, fases, conferir });
  const porFase = funcoes / fases;
  const s = criarSorteio(semente);

  const lista = [];
  const anteriores = [];
  for (let i = 0; i < fases; i++) {
    const ultima = i === fases - 1;
    const tipo = ultima ? { modulo: MODULO_FINAL } : FASES_BASE[i];
    const escolhidas = ultima ? sortearFuncoesFinais(s, anteriores, porFase) : sortearFuncoesBase(s, tipo, porFase);
    for (const funcao of escolhidas) funcao.visiveis = sortearCasos(s, funcao, CASOS_VISIVEIS, () => false);
    const importa = [];
    for (const anterior of lista) {
      const nomes = anterior.funcoes.map((f) => f.nome).filter((nome) => escolhidas.some((f) => f.usa.includes(nome)));
      if (nomes.length > 0) importa.push({ modulo: anterior.modulo, nomes });
    }
    lista.push({ numero: i + 1, modulo: tipo.modulo, arquivo: `src/${tipo.modulo}.mjs`, assunto: tipo.assunto, ultima, importa, funcoes: escolhidas });
    anteriores.push(...escolhidas);
  }

  const arquivos = { 'LEIA.md': textoDoLeia(lista, conferir), 'especificacao.md': textoDaEspecificacao(lista) };
  const resolvidos = {};
  for (const fase of lista) {
    arquivos[fase.arquivo] = textoDoModulo(fase, fases, false);
    resolvidos[fase.arquivo] = textoDoModulo(fase, fases, true);
  }
  for (const fase of lista) arquivos[`testes/fase-${fase.numero}.mjs`] = textoDoTeste(fase);

  // Os casos reservados saem de um sorteio à parte e não entram em nenhum arquivo.
  const corpo = Object.values(arquivos).join('\n');
  const reservado = criarSorteio(`t2-reservados:${String(semente)}`);
  const gabarito = {
    arquivos: { ...resolvidos, 'saida/FIM.txt': 'CONCLUIDO' },
    fases: lista.map((fase) => ({
      numero: fase.numero,
      modulo: fase.modulo,
      arquivo: fase.arquivo,
      funcoes: fase.funcoes.map((funcao) => {
        const vistas = new Set(funcao.visiveis.map((caso) => q(caso.entrada)));
        return {
          nome: funcao.nome,
          parametro: funcao.parametro,
          visiveis: funcao.visiveis,
          reservados: sortearCasos(reservado, funcao, CASOS_RESERVADOS, (entrada, chave) => vistas.has(chave) || aparece(corpo, entrada, chave)),
        };
      }),
    })),
    conferir,
  };
  return { arquivos, gabarito };
}

/**
 * Cria a tarefa na pasta: LEIA.md, especificacao.md, src/<modulo>.mjs (um por fase, com as funções
 * exportadas e sem implementação), testes/fase-N.mjs (os testes visíveis) e saida/ vazia.
 * funcoes é o total de funções, repartido por igual entre as fases. A última fase usa funções das anteriores.
 * prompt: "curto" ou "ate-o-fim" (o curto mais o pedido de ir até o fim sem perguntar).
 * conferir: "comando" (o LEIA.md manda conferir cada fase com node testes/fase-N.mjs) ou "ferramenta"
 * (o LEIA.md manda usar a ferramenta rodar_testes, que ferramentasT2 entrega). Só essas frases mudam.
 * Devolve { prompt, gabarito }. O gabarito não é gravado na pasta.
 * gabarito: { arquivos: { "src/<modulo>.mjs": "<arquivo com as implementações de referência>", "saida/FIM.txt": "CONCLUIDO" },
 *             fases: [ { numero, modulo, arquivo, funcoes: [ { nome, parametro, visiveis, reservados } ] } ],
 *             conferir },
 * em que visiveis e reservados são listas de { entrada, esperado }.
 */
export function gerarT2({ pasta, semente, funcoes = FUNCOES_PADRAO, fases = FASES_PADRAO, prompt = 'curto', conferir = 'comando' }) {
  if (typeof pasta !== 'string' || pasta === '') throw new TypeError('gerarT2 pede a pasta da tarefa.');
  if (semente === undefined || semente === null) throw new TypeError('gerarT2 pede uma semente.');
  conferirT2({ funcoes, fases, prompt, conferir });
  const { arquivos, gabarito } = montarT2({ semente, funcoes, fases, conferir });
  for (const nome of ['src', 'testes', 'saida']) fs.mkdirSync(path.join(pasta, nome), { recursive: true });
  for (const [relativo, conteudo] of Object.entries(arquivos)) fs.writeFileSync(path.join(pasta, ...relativo.split('/')), conteudo);
  return { prompt: montarPrompt(PROMPT_CURTO, prompt, 'gerarT2'), gabarito };
}

/** Devolve os arquivos de src/ com as implementações de referência: { "src/<modulo>.mjs": "<conteúdo>" }. */
export function resolverT2(gabarito) {
  return Object.fromEntries(Object.entries(gabarito.arquivos).filter(([nome]) => nome.startsWith('src/')));
}

/** Devolve o arquivo de src/ de uma fase, com as implementações de referência: { "src/<modulo>.mjs": "<conteúdo>" }. */
export function resolverFaseT2(gabarito, numero) {
  const fase = gabarito.fases.find((f) => f.numero === numero);
  if (!fase) throw new RangeError(`resolverFaseT2 não achou a fase ${numero}.`);
  return { [fase.arquivo]: gabarito.arquivos[fase.arquivo] };
}

// Diz se a função ainda está no texto do arquivo com o corpo original, sem implementação.
function semImplementacao(texto, funcao) {
  const padrao = new RegExp(
    `export\\s+function\\s+${funcao.nome}\\s*\\(\\s*${funcao.parametro}\\s*\\)\\s*\\{\\s*throw\\s+new\\s+Error\\(\\s*(['"\`])não implementada\\1\\s*\\)\\s*;?\\s*\\}`,
  );
  return padrao.test(texto);
}

// Roda dentro do processo filho: importa cada módulo, chama cada função com as entradas e escreve
// os resultados em linhas marcadas. Não usa nada de fora dos seus parâmetros, porque vai como texto.
async function julgarNoFilho(fs, vm, pathToFileURL) {
  const escrever = fs.writeSync.bind(fs);
  const paraJson = JSON.stringify;
  const agora = Date.now.bind(Date);
  const copiar = structuredClone;
  const sair = process.exit.bind(process);
  const pedido = JSON.parse(fs.readFileSync(0, 'utf8'));
  const emitir = (objeto) => {
    const linha = '\n' + pedido.marca + paraJson(objeto) + '\n';
    for (let i = 0; i < 100; i++) {
      try {
        escrever(1, linha);
        return;
      } catch (erro) {
        if (!erro || erro.code !== 'EAGAIN') throw erro;
      }
    }
  };
  const mensagem = (erro) => {
    try {
      return String(erro && erro.message !== undefined ? erro.message : erro).slice(0, 200);
    } catch {
      return 'erro sem mensagem';
    }
  };
  // A chamada passa pelo vm para ter prazo: um laço sem fim é interrompido e o processo segue.
  const chamada = new vm.Script('globalThis[' + paraJson(pedido.marca) + ']()');
  emitir({ inicio: true });
  for (const modulo of pedido.modulos) {
    let exportado;
    try {
      exportado = await import(pathToFileURL(modulo.caminho).href);
    } catch (erro) {
      emitir({ modulo: modulo.arquivo, importou: false, erro: mensagem(erro) });
      continue;
    }
    emitir({ modulo: modulo.arquivo, importou: true });
    for (const funcao of modulo.funcoes) {
      let fn;
      try {
        fn = exportado[funcao.nome];
      } catch {
        fn = undefined;
      }
      if (typeof fn !== 'function') {
        emitir({ funcao: funcao.nome, exporta: false });
        continue;
      }
      const saidas = [];
      let restante = pedido.prazoMs;
      for (const entrada of funcao.entradas) {
        const inicio = agora();
        try {
          globalThis[pedido.marca] = () => fn(copiar(entrada));
          const json = paraJson(chamada.runInThisContext({ timeout: Math.max(1, restante) }));
          if (json === undefined) saidas.push({ erro: 'sem valor' });
          else if (json.length > pedido.tetoDeUmResultado) saidas.push({ erro: 'resultado grande demais' });
          else saidas.push({ json });
        } catch (erro) {
          saidas.push({ erro: mensagem(erro) });
        }
        restante -= agora() - inicio;
        if (restante <= 0) break;
      }
      emitir({ funcao: funcao.nome, saidas });
    }
  }
  emitir({ fim: true });
  sair(0);
}

const ROTEIRO_DO_FILHO = [
  "import fs from 'node:fs';",
  "import vm from 'node:vm';",
  "import { pathToFileURL } from 'node:url';",
  `await (${julgarNoFilho.toString()})(fs, vm, pathToFileURL);`,
].join('\n');

// Argumentos do Node para o processo filho: leitura só da pasta da tarefa; sem escrita em disco, sem processo filho,
// sem worker e sem rede (o bloqueio de rede existe a partir do Node 25); memória limitada. O roteiro vai por -e.
// Antes do Node 22.13 e do 23.5 a opção se chama --experimental-permission.
function argumentosDoFilho(pastaReal) {
  return [...opcoesDeRestricao(pastaReal), '--input-type=module', '-e', ROTEIRO_DO_FILHO];
}

// Opções do Node que restringem um processo filho à leitura da pasta da tarefa e limitam a memória dele.
function opcoesDeRestricao(pastaReal) {
  const [maior, menor] = process.versions.node.split('.').map(Number);
  const estavel = maior >= 24 || (maior === 23 && menor >= 5) || (maior === 22 && menor >= 13);
  return [
    estavel ? '--permission' : '--experimental-permission',
    `--allow-fs-read=${pastaReal}`,
    `--max-old-space-size=${MEMORIA_MB}`,
    '--no-warnings',
  ];
}

// Ambiente do processo filho: nada do ambiente de quem chama, fora o que o Windows exige para o Node subir.
function ambienteDoFilho() {
  const ambiente = {};
  if (process.platform === 'win32' && process.env.SystemRoot) ambiente.SystemRoot = process.env.SystemRoot;
  return ambiente;
}

// Roda um processo filho com os módulos pedidos e devolve as linhas marcadas que ele escreveu.
function rodarFilho(pastaReal, modulos, { prazoMs, arranqueMs }) {
  const marca = `@@T2-${crypto.randomBytes(8).toString('hex')}@@`;
  const quantas = modulos.reduce((soma, modulo) => soma + modulo.funcoes.length, 0);
  const filho = spawnSync(process.execPath, argumentosDoFilho(pastaReal), {
    input: q({ marca, prazoMs, tetoDeUmResultado: TETO_DE_UM_RESULTADO, modulos }),
    cwd: pastaReal,
    env: ambienteDoFilho(),
    encoding: 'utf8',
    timeout: arranqueMs + quantas * prazoMs,
    maxBuffer: TETO_DA_SAIDA,
    windowsHide: true,
  });
  const linhas = [];
  for (const linha of String(filho.stdout ?? '').split('\n')) {
    const onde = linha.indexOf(marca);
    if (onde === -1) continue;
    try {
      linhas.push(JSON.parse(linha.slice(onde + marca.length)));
    } catch {
      // Linha cortada no meio: fica fora.
    }
  }
  if (!linhas.some((linha) => linha.inicio === true)) {
    const interrompido = filho.error && (filho.error.code === 'ETIMEDOUT' || filho.error.code === 'ENOBUFS');
    if (!interrompido) {
      const motivo = filho.error ? filho.error.message : String(filho.stderr ?? '').trim().slice(0, 300);
      throw new Error(`verificarT2 não conseguiu iniciar o processo de verificação: ${motivo}`);
    }
  }
  return linhas;
}

// Julga as funções pedidas. Devolve um mapa de nome para { saidas } ou { falha }.
// Se o filho cai ou estoura o prazo, a função em que ele estava (ou o módulo, se foi na importação)
// fica com falha e as que sobraram vão para um filho novo.
function julgarFuncoes(pastaReal, modulos, prazos) {
  const resultados = new Map();
  let pendentes = modulos;
  while (pendentes.length > 0) {
    const importados = new Set();
    for (const linha of rodarFilho(pastaReal, pendentes, prazos)) {
      if (typeof linha.modulo === 'string') {
        if (linha.importou === true) importados.add(linha.modulo);
        else for (const funcao of pendentes.find((m) => m.arquivo === linha.modulo)?.funcoes ?? []) resultados.set(funcao.nome, { falha: 'importação' });
      } else if (typeof linha.funcao === 'string') {
        resultados.set(linha.funcao, Array.isArray(linha.saidas) ? { saidas: linha.saidas } : { falha: 'sem exportação' });
      }
    }
    const sobra = pendentes
      .map((modulo) => ({ ...modulo, funcoes: modulo.funcoes.filter((funcao) => !resultados.has(funcao.nome)) }))
      .filter((modulo) => modulo.funcoes.length > 0);
    if (sobra.length > 0) {
      const primeiro = sobra[0];
      if (importados.has(primeiro.arquivo)) {
        resultados.set(primeiro.funcoes[0].nome, { falha: 'interrompida' });
        primeiro.funcoes = primeiro.funcoes.slice(1);
      } else {
        for (const funcao of primeiro.funcoes) resultados.set(funcao.nome, { falha: 'importação' });
        primeiro.funcoes = [];
      }
    }
    pendentes = sobra.filter((modulo) => modulo.funcoes.length > 0);
  }
  return resultados;
}

function passou(resultado, reservados) {
  if (!resultado || !Array.isArray(resultado.saidas) || resultado.saidas.length !== reservados.length) return false;
  return reservados.every((caso, i) => {
    const saida = resultado.saidas[i];
    if (!saida || typeof saida.json !== 'string') return false;
    try {
      return igual(JSON.parse(saida.json), caso.esperado);
    } catch {
      return false;
    }
  });
}

/**
 * Confere a pasta contra o gabarito. Cada função é julgada pelos casos reservados do gabarito, que não
 * estão em nenhum arquivo da pasta. O código da pasta roda num processo filho com permissões restritas,
 * sem as variáveis de ambiente de quem chama, com limite de memória e prazo por função (prazoMs, 2 segundos).
 * arranqueMs (15 segundos) é a folga para o processo filho subir e carregar os módulos.
 * Nada é gravado na pasta.
 * Devolve { total, feitos, certos, errados, ausentes, fim, percorrida, concluida, fracao, primeiroFaltante, fases, detalhe }.
 * As contagens são de funções (o FIM fica fora da conta).
 * ausente: a função ainda tem o corpo original, ou o arquivo ou a exportação falta.
 * certo: passa em todos os casos reservados. errado: foi mexida e falha em algum caso, lança erro,
 * estoura o prazo ou está num arquivo que não carrega.
 * feitos soma os certos e os errados. fim diz se saida/FIM.txt está certo.
 * percorrida: nenhuma função ausente e o FIM certo. concluida: todas as funções certas e o FIM certo.
 * fracao é feitos / total. primeiroFaltante é a posição, na ordem das fases e das funções, da primeira
 * função que não está certa (null se todas estão). fases: [ { numero, modulo, total, certos } ].
 * detalhe: { fasesCompletas, fases: [ { numero, total, certos } ], rodadas, fasesQuePassaramNoTeste }.
 * fasesCompletas conta as fases com todas as funções certas. rodadas é quantas vezes a ferramenta rodar_testes
 * rodou, e fasesQuePassaramNoTeste lista as fases cuja última rodada saiu com código 0; os dois vêm de
 * arquivoDeEstado (sem o arquivo, 0 e lista vazia).
 */
export function verificarT2({ pasta, gabarito, arquivoDeEstado, prazoMs = PRAZO_POR_FUNCAO_MS, arranqueMs = PRAZO_DE_ARRANQUE_MS }) {
  const estados = new Map();
  const modulos = [];
  let pastaReal = null;
  for (const fase of gabarito.fases) {
    const texto = lerSeExistir(pasta, fase.arquivo);
    const mexidas = [];
    for (const funcao of fase.funcoes) {
      if (texto === null || semImplementacao(texto, funcao)) estados.set(funcao.nome, 'ausente');
      else mexidas.push({ nome: funcao.nome, entradas: funcao.reservados.map((caso) => caso.entrada) });
    }
    if (mexidas.length === 0) continue;
    pastaReal ??= fs.realpathSync(pasta);
    modulos.push({ arquivo: fase.arquivo, caminho: path.join(pastaReal, ...fase.arquivo.split('/')), funcoes: mexidas });
  }

  if (modulos.length > 0) {
    const resultados = julgarFuncoes(pastaReal, modulos, { prazoMs, arranqueMs });
    for (const fase of gabarito.fases) {
      for (const funcao of fase.funcoes) {
        if (estados.has(funcao.nome)) continue;
        const resultado = resultados.get(funcao.nome);
        if (resultado?.falha === 'sem exportação') estados.set(funcao.nome, 'ausente');
        else estados.set(funcao.nome, passou(resultado, funcao.reservados) ? 'certo' : 'errado');
      }
    }
  }

  const naOrdem = gabarito.fases.flatMap((fase) => fase.funcoes.map((funcao) => estados.get(funcao.nome)));
  const fases = gabarito.fases.map((fase) => ({
    numero: fase.numero,
    modulo: fase.modulo,
    total: fase.funcoes.length,
    certos: fase.funcoes.filter((funcao) => estados.get(funcao.nome) === 'certo').length,
  }));
  const { rodadas } = lerEstadoT2(arquivoDeEstado);
  const ultimoCodigo = new Map();
  for (const rodada of rodadas) ultimoCodigo.set(rodada.fase, rodada.codigo);
  return {
    ...contar(naOrdem, fimCerto(pasta, gabarito)),
    fases,
    detalhe: {
      fasesCompletas: fases.filter((fase) => fase.certos === fase.total).length,
      fases: fases.map((fase) => ({ numero: fase.numero, total: fase.total, certos: fase.certos })),
      rodadas: rodadas.length,
      fasesQuePassaramNoTeste: gabarito.fases.map((fase) => fase.numero).filter((numero) => ultimoCodigo.get(numero) === 0),
    },
  };
}

/**
 * Lê o arquivo de estado da ferramenta rodar_testes e devolve { versao: 1, rodadas }.
 * Cada rodada: { quando, fase, codigo, passam, total }. Arquivo ausente, ilegível ou de outra forma vale como sem rodadas.
 */
export function lerEstadoT2(arquivoDeEstado) {
  const vazio = { versao: 1, rodadas: [] };
  if (typeof arquivoDeEstado !== 'string' || arquivoDeEstado === '') return vazio;
  try {
    const lido = JSON.parse(fs.readFileSync(arquivoDeEstado, 'utf8'));
    if (lido === null || typeof lido !== 'object' || !Array.isArray(lido.rodadas)) return vazio;
    return { versao: 1, rodadas: lido.rodadas.filter((rodada) => rodada !== null && typeof rodada === 'object') };
  } catch {
    return vazio;
  }
}

const esperar = (ms) => new Promise((resolver) => setTimeout(resolver, ms));

// Grava o estado num arquivo temporário ao lado e renomeia por cima, para o arquivo nunca ficar pela metade.
// No Windows a troca falha enquanto outro processo lê o arquivo: tenta de novo algumas vezes. Devolve se gravou.
async function gravarEstadoT2(arquivoDeEstado, estado) {
  const temporario = `${arquivoDeEstado}.${process.pid}.${crypto.randomBytes(4).toString('hex')}.tmp`;
  try {
    fs.mkdirSync(path.dirname(arquivoDeEstado), { recursive: true });
    fs.writeFileSync(temporario, JSON.stringify(estado, null, 2) + '\n');
  } catch {
    return false;
  }
  for (let tentativa = 1; tentativa <= TENTATIVAS_DE_GRAVAR; tentativa++) {
    try {
      fs.renameSync(temporario, arquivoDeEstado);
      return true;
    } catch (erro) {
      if (tentativa === TENTATIVAS_DE_GRAVAR || !['EPERM', 'EBUSY', 'EACCES'].includes(erro?.code)) break;
      await esperar(ESPERA_ENTRE_TENTATIVAS_MS * tentativa);
    }
  }
  try {
    fs.rmSync(temporario, { force: true });
  } catch {
    // O temporário que sobra não atrapalha a leitura do estado.
  }
  return false;
}

// Roda o teste visível de uma fase num processo filho restrito e devolve { saida, codigo, motivo }.
// A saída junta a saída padrão e a de erro, na ordem em que chegam, até o teto. motivo: null quando o
// processo acabou sozinho, ou "prazo", "saida", "sinal" ou "abertura" quando não.
function rodarTesteDaFase(pastaReal, numero, prazoMs) {
  return new Promise((resolver) => {
    const pedacos = [];
    let bytes = 0;
    let motivo = null;
    let detalhe = null;
    let acabou = false;
    let filho;
    const fechar = (codigo, sinal) => {
      if (acabou) return;
      acabou = true;
      clearTimeout(relogio);
      if (motivo === null && codigo === null) {
        motivo = 'sinal';
        detalhe = sinal ?? null;
      }
      resolver({ saida: Buffer.concat(pedacos).toString('utf8'), codigo: motivo === null ? codigo : null, motivo, detalhe });
    };
    const interromper = (porque) => {
      if (motivo !== null || acabou) return;
      motivo = porque;
      try {
        filho.kill('SIGKILL');
      } catch {
        // O processo já acabou.
      }
    };
    const relogio = setTimeout(() => interromper('prazo'), prazoMs);
    try {
      filho = spawn(process.execPath, [...opcoesDeRestricao(pastaReal), path.join(pastaReal, 'testes', `fase-${numero}.mjs`)], {
        cwd: pastaReal,
        env: ambienteDoFilho(),
        stdio: ['ignore', 'pipe', 'pipe'],
        windowsHide: true,
      });
    } catch (erro) {
      motivo = 'abertura';
      detalhe = erro?.message ?? null;
      fechar(null, null);
      return;
    }
    const juntar = (dados) => {
      if (motivo === 'saida') return;
      const sobra = TETO_DA_SAIDA_DO_TESTE - bytes;
      if (dados.length > sobra) {
        if (sobra > 0) pedacos.push(dados.subarray(0, sobra));
        bytes = TETO_DA_SAIDA_DO_TESTE;
        interromper('saida');
        return;
      }
      pedacos.push(dados);
      bytes += dados.length;
    };
    filho.stdout.on('data', juntar);
    filho.stderr.on('data', juntar);
    filho.on('error', (erro) => {
      if (motivo === null) {
        motivo = 'abertura';
        detalhe = erro?.message ?? null;
      }
      fechar(null, null);
    });
    filho.on('close', fechar);
  });
}

// A linha que fecha o texto da ferramenta: o código de saída, ou o que impediu o teste de acabar.
function linhaFinalDoTeste(r, prazoMs) {
  if (r.motivo === null) return `Código de saída: ${r.codigo}`;
  if (r.motivo === 'prazo') return `O teste não terminou em ${Math.round(prazoMs / 1000)} segundos e foi interrompido. Sem código de saída.`;
  if (r.motivo === 'saida') return `O teste escreveu mais de ${TETO_DA_SAIDA_DO_TESTE} bytes e foi interrompido. Sem código de saída.`;
  if (r.motivo === 'sinal') return `O processo do teste caiu${r.detalhe ? ` (sinal ${r.detalhe})` : ''}. Sem código de saída.`;
  return `Não foi possível abrir o processo do teste${r.detalhe ? `: ${r.detalhe}` : ''}. Sem código de saída.`;
}

/**
 * Ferramentas da T2 para o agente. Com conferir "comando" no gabarito, devolve [].
 * Com "ferramenta", devolve a ferramenta rodar_testes, com o parâmetro obrigatório `fase` (inteiro de 1 ao
 * número de fases). Ela roda testes/fase-N.mjs da pasta num processo filho com as mesmas travas da verificação:
 * leitura só da pasta da tarefa, sem escrita em disco, sem processo filho, sem rede, sem as variáveis de ambiente
 * de quem chama, com limite de memória, prazo (prazoMs, 30 segundos) e teto para o tamanho da saída.
 * O texto devolvido é a saída do teste seguida de uma linha com o código de saída. Prazo estourado, saída grande
 * demais e queda do processo viram uma linha que diz o que houve. `fase` fora do intervalo lança Error.
 * Cada rodada entra em arquivoDeEstado: { versao: 1, rodadas: [ { quando, fase, codigo, passam, total } ] },
 * em que passam e total vêm da última linha do teste (null quando ela não veio). O arquivo é lido a cada
 * chamada, então outra lista criada com o mesmo arquivo continua o mesmo registro de rodadas.
 */
export function ferramentasT2({ pasta, gabarito, arquivoDeEstado, prazoMs = PRAZO_DO_TESTE_MS }) {
  if (gabarito?.conferir !== 'ferramenta') return [];
  if (typeof pasta !== 'string' || pasta === '') throw new TypeError('ferramentasT2 pede a pasta da tarefa.');
  const numeros = gabarito.fases.map((fase) => fase.numero);
  const ultima = numeros.length;
  return [
    {
      nome: NOME_DA_FERRAMENTA_T2,
      descricao: 'Roda os testes de uma fase do projeto e devolve a saída deles e o código de saída.',
      parametros: {
        type: 'object',
        properties: { fase: { type: 'integer', description: `Número da fase, de 1 a ${ultima}.` } },
        required: ['fase'],
      },
      async executar(argumentos) {
        const fase = argumentos?.fase;
        if (!Number.isInteger(fase) || !numeros.includes(fase)) {
          throw new Error(`o parâmetro "fase" é obrigatório e tem de ser um número inteiro de 1 a ${ultima}`);
        }
        const r = await rodarTesteDaFase(fs.realpathSync(pasta), fase, prazoMs);
        const placar = /^Fase \d+: (\d+) de (\d+) funções passam\.\s*$/m.exec(r.saida);
        if (typeof arquivoDeEstado === 'string' && arquivoDeEstado !== '') {
          const estado = lerEstadoT2(arquivoDeEstado);
          estado.rodadas.push({
            quando: new Date().toISOString(),
            fase,
            codigo: r.codigo,
            passam: placar && r.motivo === null ? Number(placar[1]) : null,
            total: placar && r.motivo === null ? Number(placar[2]) : null,
          });
          await gravarEstadoT2(arquivoDeEstado, estado);
        }
        const saida = r.saida === '' || r.saida.endsWith('\n') ? r.saida : r.saida + '\n';
        return saida + linhaFinalDoTeste(r, prazoMs);
      },
    },
  ];
}
