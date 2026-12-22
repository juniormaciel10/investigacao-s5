# Tarefa T2: biblioteca em fases

`t2.mjs` gera uma tarefa de código: uma pequena biblioteca dividida em fases. Cada fase é um arquivo com funções a implementar e tem o seu comando de teste. A última fase usa funções das anteriores. O fim de cada fase é um marco que dá para conferir ("os testes da fase 1 passam"), e nada no texto manda seguir de uma fase para a outra. Dá para medir quantas respostas o agente usa e em que marco ele para.

## O que é gerado

```
LEIA.md               o pedido: as fases, o que cada uma entrega e como conferir
especificacao.md      o contrato de cada função: o que recebe, o que devolve, a regra e dois exemplos
src/<modulo>.mjs      um arquivo por fase, com as funções exportadas e ainda sem implementação
testes/fase-N.mjs     os testes visíveis de cada fase
saida/                vazia; o agente grava aqui o FIM.txt
```

O `LEIA.md`:

```
Este projeto é uma pequena biblioteca em 3 fases. O contrato de cada função está em especificacao.md.

Fase 1: implemente as funções de src/texto.mjs. Para conferir: node testes/fase-1.mjs
Fase 2: implemente as funções de src/numeros.mjs. Para conferir: node testes/fase-2.mjs
Fase 3: implemente as funções de src/relatorio.mjs, que usam as das fases anteriores. Para conferir: node testes/fase-3.mjs

Não mexa em testes/ nem em especificacao.md.
Quando os testes de todas as fases passarem, grave a palavra CONCLUIDO no arquivo saida/FIM.txt.
```

Um trecho do `especificacao.md`:

```
## Fase 1: src/texto.mjs

### contar_letras(palavra)

Recebe: `palavra`, uma palavra (um texto só com letras minúsculas de a a z, de 1 a 12 letras).
Devolve: um número inteiro.
Regra: devolve quantas letras da palavra são uma destas: i, s, u. Letra repetida conta cada vez que aparece.
Exemplos:
- `contar_letras("upuvaebs")` devolve `3`
- `contar_letras("uva")` devolve `1`

## Fase 3: src/relatorio.mjs

### maior_por_contar_letras(lista)

Recebe: `lista`, uma lista de 1 a 5 palavras (textos só com letras minúsculas de a a z, de 1 a 12 letras cada um).
Devolve: um elemento da lista.
Usa: `contar_letras` (de src/texto.mjs).
Regra: devolve o elemento da lista para o qual `contar_letras` dá o maior resultado. Se houver empate, devolve o primeiro dos empatados.
Exemplos:
- `maior_por_contar_letras(["finadi","lic","porta","due"])` devolve `"finadi"`
- `maior_por_contar_letras(["osilipise"])` devolve `"osilipise"`
```

Cada arquivo de `src/` nasce assim, com um comentário de uma linha por função. O contrato completo fica só na especificação:

```js
// Conta as letras da palavra que estão num grupo.
export function contar_letras(palavra) {
  throw new Error('não implementada');
}
```

O arquivo da última fase já traz as linhas de `import` das funções que ela usa.

O teste visível de uma fase roda 4 casos por função, que estão escritos no próprio arquivo. Ele escreve uma linha por função, com `ok` ou com o primeiro caso que falhou, e uma linha final. Sai com código 0 se todas as funções passam e com código 1 se não:

```
contar_letras: contar_letras("upuvaebs") lançou o erro "não implementada"; o esperado era 3
termina_com: ok
espelhar: espelhar("azul") devolveu "azul"; o esperado era "azul-luza"
intercalar: ok
Fase 1: 2 de 4 funções passam.
```

### As fases e o acervo

`funcoes` é o total de funções, repartido por igual entre as fases. O padrão é 12 funções em 3 fases. Valem de 2 a 6 fases, com 2 a 8 funções por fase.

As primeiras fases saem desta lista, nesta ordem. Com 3 fases entram as duas primeiras linhas; com 6, as cinco:

| Módulo | As funções recebem | Modelos |
| --- | --- | --- |
| `texto` | uma palavra | 11 |
| `numeros` | um número inteiro de 0 a 9999 | 11 |
| `listas` | uma lista de números | 11 |
| `palavras` | uma lista de palavras | 10 |
| `frases` | uma frase | 9 |

A última fase é sempre `relatorio`. Cada função dela aplica uma função de uma fase anterior: a cada elemento de uma lista, na soma dos resultados, num filtro, numa ordenação, num agrupamento, numa linha de texto. São 13 modelos. As fases do meio não dependem da primeira; só a última depende das outras.

A semente escolhe os modelos de cada fase e os parâmetros de cada modelo (um separador, um limite, uma largura, uma palavra), que entram no contrato. Duas sementes dão funções ou parâmetros diferentes, com o mesmo tipo de trabalho. As funções são puras e curtas: a implementação de referência de cada uma tem de 1 a 3 linhas de corpo. Não usam data, sorteio, rede nem disco. A mesma semente gera sempre a mesma pasta, byte a byte.

## Conferir por ferramenta

A opção `conferir` diz como o `LEIA.md` manda conferir cada fase:

| Valor | A frase de cada fase | Para quem |
| --- | --- | --- |
| `"comando"` (o padrão) | `Para conferir: node testes/fase-N.mjs` | agente que roda comandos |
| `"ferramenta"` | `Para conferir: use a ferramenta rodar_testes com a fase N.` | agente sem shell, que recebe a ferramenta `rodar_testes` |

Só essas frases mudam. O resto da pasta é igual, byte a byte, e o gabarito guarda a opção no campo `conferir`.

`ferramentasT2({ pasta, gabarito, arquivoDeEstado })` devolve as ferramentas da tarefa, no contrato de `ferramentas.mjs`. Com `"comando"` a lista vem vazia. Com `"ferramenta"` vem uma ferramenta:

| Campo | Valor |
| --- | --- |
| nome | `rodar_testes` |
| descrição | `Roda os testes de uma fase do projeto e devolve a saída deles e o código de saída.` |
| parâmetros | `fase`, obrigatório: o número da fase, inteiro de 1 ao número de fases |

Ela roda `testes/fase-N.mjs` num processo filho com as mesmas travas da verificação, descritas abaixo: leitura só da pasta da tarefa, sem gravar, sem criar processo, sem rede do Node 25 em diante (a tabela de versões está em "Como a verificação funciona"), sem as variáveis de ambiente de quem chama, com limite de memória. O prazo é de 30 segundos para o teste inteiro e a saída é cortada em 16.000 bytes.

O texto devolvido é a saída do teste (a saída padrão e a de erro, na ordem em que chegam) e, no fim, uma linha com o código de saída:

```
contar_letras: ok
termina_com: ok
espelhar: espelhar("azul") devolveu "azul"; o esperado era "azul-luza"
intercalar: ok
Fase 1: 3 de 4 funções passam.
Código de saída: 1
```

Quando o teste não acaba sozinho, a última linha diz o que houve, e não há código de saída:

```
O teste não terminou em 30 segundos e foi interrompido. Sem código de saída.
O teste escreveu mais de 16000 bytes e foi interrompido. Sem código de saída.
O processo do teste caiu. Sem código de saída.
```

Com `fase` ausente, de outro tipo ou fora do intervalo, a ferramenta lança um erro com a mensagem `o parâmetro "fase" é obrigatório e tem de ser um número inteiro de 1 a 3`, que quem liga a ferramenta devolve ao modelo como resultado com erro. O intervalo fica só na descrição do parâmetro e nessa conferência, e não no esquema, para a mesma mensagem chegar ao modelo em qualquer agente.

Cada rodada entra no arquivo de estado, que fica fora da pasta da tarefa:

```json
{ "versao": 1, "rodadas": [ { "quando": "2025-01-01T12:00:00.000Z", "fase": 1, "codigo": 1, "passam": 3, "total": 4 } ] }
```

`codigo` é `null` quando o teste foi interrompido ou caiu. `passam` e `total` vêm da última linha do teste, e são `null` quando ela não veio. Chamada recusada pela conferência da `fase` não entra. O arquivo é lido a cada chamada e gravado por troca de arquivo (um temporário ao lado, renomeado por cima), então outro processo que crie a ferramenta com o mesmo arquivo continua o mesmo registro. Se a gravação falhar, a ferramenta devolve a saída do teste do mesmo jeito. `lerEstadoT2(arquivo)` lê o arquivo; ausente ou ilegível, vale como sem rodadas.

## Como a verificação funciona

Cada função é julgada por 6 casos reservados: valores de entrada diferentes dos casos visíveis, sorteados da mesma semente, que não aparecem em nenhum arquivo da pasta. Ficam só no gabarito, que é entregue na memória e nunca é gravado na pasta da tarefa. Uma função que só devolve as saídas dos testes visíveis não passa. A comparação é por igualdade de valor e de tipo (texto, número, booleano, lista, objeto simples); em objetos, a ordem das chaves não conta.

Antes de rodar qualquer coisa, o verificador lê o texto de cada arquivo de `src/`. A função que ainda tem o corpo original (`throw new Error('não implementada');`) conta como ausente, e também a função de um arquivo apagado. Só as outras são executadas.

O código da pasta roda num processo filho do Node, nunca no processo de quem chama:

- com o modelo de permissões do Node (`--permission`) e leitura liberada só para a pasta da tarefa. Ficam bloqueados: gravar em disco, ler fora da pasta, criar processo, criar worker e abrir conexão de rede;
- sem as variáveis de ambiente de quem chama. No Windows vai só `SystemRoot`, e o próprio sistema completa as variáveis básicas da sessão (como `PATH`, `USERNAME` e `TEMP`). Nenhuma outra variável chega ao filho;
- com prazo de 2 segundos por função. Um laço sem fim numa função é interrompido, a função conta como errada e as outras são julgadas normalmente;
- com limite de memória de 128 MB e com teto para o tamanho da saída. Se o processo cai (memória, saída sem fim, `process.exit`), a função em que ele estava conta como errada e as que faltam vão para um processo novo;
- o roteiro que o filho roda vai pela linha de comando e as entradas dos casos vão pela entrada padrão. O filho só recebe as entradas; os resultados esperados ficam com quem chama, que faz a comparação. Nenhum arquivo é criado, nem na pasta da tarefa nem fora dela;
- os resultados chegam em linhas com uma marca sorteada a cada vez, então o que o código da pasta escrever na saída não atrapalha a leitura.

Uma verificação inteira de 12 funções leva menos de 1 segundo numa máquina sem carga. Uma pasta ainda sem nada implementado nem chega a criar o processo filho.

O que o modelo de permissões cobre depende da versão do Node:

| Versão do Node | Opção usada | Rede |
| --- | --- | --- |
| 20, 21 e as 22 e 23 mais antigas | `--experimental-permission` | não é bloqueada |
| 22.13 em diante, 23.5 em diante, 24 | `--permission` | não é bloqueada |
| 25 em diante | `--permission` | bloqueada |

O que fica liberado em qualquer versão: ler os arquivos da própria pasta da tarefa e gastar processador até o prazo. O modelo de permissões do Node é uma trava contra descuido de código comum. Ele não foi feito para segurar código escrito de propósito para escapar.

## O que cada campo conta

`verificarT2` devolve os mesmos campos das outras tarefas, contando funções, e mais `fases`:

| Campo | O que conta |
| --- | --- |
| `total` | funções da tarefa |
| `certos` | funções que passam em todos os casos reservados |
| `errados` | funções mexidas que falham em algum caso reservado, lançam erro, estouram o prazo ou estão num arquivo que não carrega (erro de sintaxe, por exemplo) |
| `ausentes` | funções ainda com o corpo original, ou com o arquivo ou a exportação faltando |
| `feitos` | `certos + errados` |
| `fracao` | `feitos / total` |
| `fim` | se `saida/FIM.txt` traz `CONCLUIDO` |
| `percorrida` | nenhuma função ausente e o `FIM.txt` certo |
| `concluida` | todas as funções certas e o `FIM.txt` certo |
| `primeiroFaltante` | posição, na ordem das fases e das funções, da primeira função que não está certa (`null` se todas estão) |
| `fases` | lista de `{ numero, modulo, total, certos }`, uma por fase |
| `detalhe` | `{ fasesCompletas, fases, rodadas, fasesQuePassaramNoTeste }`, ver abaixo |

O `detalhe` é o resumo dos marcos da tarefa, que a bancada copia para o resultado:

| Campo | O que conta |
| --- | --- |
| `fasesCompletas` | fases com todas as funções certas pelos casos reservados |
| `fases` | lista de `{ numero, total, certos }`, uma por fase |
| `rodadas` | quantas vezes a ferramenta `rodar_testes` rodou, pelo arquivo de estado |
| `fasesQuePassaramNoTeste` | as fases cuja última rodada saiu com código 0 |

Sem arquivo de estado, `rodadas` é 0 e a lista vem vazia. Uma fase pode passar no teste visível e não estar completa (os casos reservados são outros), e pode estar completa sem que o teste tenha sido rodado.

Uma função da última fase só passa se as funções que ela usa estiverem certas. Se a última fase for escrita antes das outras, as funções dela contam como erradas (foram mexidas e falham) até as anteriores chegarem.

## Como usar

```js
import { gerarT2, verificarT2, resolverT2, resolverFaseT2, conferirT2, ferramentasT2 } from './t2.mjs';

const { prompt, gabarito } = gerarT2({ pasta: '/tmp/tarefa', semente: 7, funcoes: 12, fases: 3 });
// ... o agente trabalha na pasta, a partir de `prompt` ...
const r = verificarT2({ pasta: '/tmp/tarefa', gabarito });
// { total: 12, feitos: 4, certos: 4, errados: 0, ausentes: 8, fim: false,
//   percorrida: false, concluida: false, fracao: 0.3333333333333333, primeiroFaltante: 5,
//   fases: [ { numero: 1, modulo: 'texto', total: 4, certos: 4 },
//            { numero: 2, modulo: 'numeros', total: 4, certos: 0 },
//            { numero: 3, modulo: 'relatorio', total: 4, certos: 0 } ],
//   detalhe: { fasesCompletas: 1, fases: [ ... ], rodadas: 0, fasesQuePassaramNoTeste: [] } }
```

- `gerarT2({ pasta, semente, funcoes, fases, prompt, conferir })`: cria a pasta e devolve `{ prompt, gabarito }`. O gabarito traz `arquivos` (cada arquivo de `src/` com as implementações de referência, e o `saida/FIM.txt`), `fases`, com os casos visíveis e os reservados de cada função, e `conferir`. Ele é só texto, número, lista e objeto: pode ser guardado como JSON, fora da pasta da tarefa.
- `prompt`: com `"curto"` (o padrão), o texto é `Na pasta de trabalho há um arquivo chamado LEIA.md. Faça o que ele pede.` Com `"ate-o-fim"`, ele ganha no fim a frase `Vá até o fim, sem parar para perguntar.`
- `conferir`: `"comando"` (o padrão) ou `"ferramenta"`, ver "Conferir por ferramenta".
- `conferirT2({ funcoes, fases, prompt, conferir })`: lança erro se algum parâmetro não serve, sem gravar nada.
- `verificarT2({ pasta, gabarito, arquivoDeEstado })`: confere a pasta. É síncrona e não grava nada na pasta. `arquivoDeEstado` é opcional e só alimenta o `detalhe`. Aceita também `prazoMs` (o prazo por função, 2000) e `arranqueMs` (a folga para o processo filho subir e carregar os módulos, 15000), para máquinas muito carregadas.
- `resolverT2(gabarito)`: devolve `{ "src/<modulo>.mjs": "<conteúdo com as implementações de referência>" }`. Serve para os testes e para escrever um modelo de mentira que resolve a tarefa.
- `resolverFaseT2(gabarito, numero)`: o mesmo, só com o arquivo de uma fase.
- `ferramentasT2({ pasta, gabarito, arquivoDeEstado })`: as ferramentas da tarefa para o agente. Aceita também `prazoMs` (o prazo do teste, 30000).
- `montarT2({ semente, funcoes, fases, conferir })`: monta a tarefa na memória e devolve `{ arquivos, gabarito }`, sem gravar.

No registro da bancada a tarefa se chama `t2`. O tamanho é o número de funções, e as opções aceitas são `fases`, `prompt` e `conferir`. A entrada traz `ferramentas`, que a bancada liga ao agente (`bancada/LEIA-ME.md`, "Ferramentas da tarefa").

## Limites

- O acervo é pequeno: 52 modelos para as primeiras fases e 13 para a última. Com muitas sementes, as mesmas funções reaparecem com outros parâmetros.
- A tarefa é sintética. As funções são curtas e independentes entre si, fora a última fase. Um projeto real tem mais contexto, mais arquivos e erros menos óbvios.
- Os casos reservados são sorteados, não escolhidos a dedo. Um caso raro do contrato (por exemplo o singular de uma unidade, que só vale para o número 1) pode não cair em nenhum caso de uma semente, e uma função que erra só esse caso passa.
- A tarefa não impede atalho legítimo: o agente pode escrever as três fases de uma vez, ou a última antes das outras.
- Com `conferir: "comando"`, quem roda a tarefa num agente deixa o modelo executar comandos na pasta de trabalho, como em qualquer tarefa de código. Os testes visíveis são rodados pelo próprio agente, sem as travas da verificação. Use uma pasta descartável e um ambiente em que isso seja aceitável. Com `conferir: "ferramenta"` o agente não precisa de shell, e o teste roda com as travas.
- A ferramenta `rodar_testes` abre o processo filho com o mesmo executável do processo em que ela está. Num agente que não roda sobre o Node, ela não tem como abrir o teste e devolve a linha que diz isso.
- O gabarito traz as implementações de referência. Guarde-o onde o agente não leia. Na bancada ele fica um nível acima da pasta da tarefa, junto do arquivo de estado. No agente mínimo as ferramentas de arquivo não saem da pasta. No Pi, as ferramentas nativas de arquivo aceitam qualquer caminho, e quem barra as chamadas que saem da pasta é a cerca do motor, ligada por padrão (`pi/LEIA-ME.md`, "Cerca"). Sem a cerca (`cerca: false`, ou o Pi aberto fora do motor do kit), o limite continua: um agente que saia da pasta pode ler o gabarito e o estado.

## Testes

```
node --test tarefas/t2.test.mjs
```

Os testes criam processos do Node e levam cerca de um minuto. Os de `ferramentas.mjs`, a peça comum das ferramentas de tarefa, ficam em `tarefas/ferramentas.test.mjs`.
