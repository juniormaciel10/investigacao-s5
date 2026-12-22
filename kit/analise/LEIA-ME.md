# analise

Peças que leem o que a bancada produziu: a classificação de cada parada, o custo estimado, a estatística e o resumo por célula.

Não tem dependências. Precisa de Node 20 ou mais novo.

| Arquivo | O que faz |
|---|---|
| `classificar.mjs` | `classificarParada`: diz de que tipo foi uma parada |
| `custo.mjs` | `custo`: custo em reais de um uso de tokens |
| `estatistica.mjs` | `wilson`, `fisherExato`, `permutacaoExata`, `sinalExato`, `permutacaoPareadaExata`, `diferencaPareada`, `sobrevivencia`, `mediana` |
| `permutar.mjs` | linha de comando de `permutacaoExata`: `node analise/permutar.mjs --a 0,1,0,2 --b 3,1,4,2` |
| `diferenca.mjs` | `newcombe` e `compararTaxas`: a diferença entre duas taxas, com intervalo de 95% e leitura por margem. Tem linha de comando: `node analise/diferenca.mjs --a 36/150 --b 30/150` |
| `resumir.mjs` | lê uma pasta de execuções e escreve `resumo.json`, `resumo.csv` e `resumo.md` |
| `exposicao.mjs` | lê o tráfego de uma execução e conta as respostas com chamada de ferramenta, as chamadas por resposta e as gravações |
| `espera.mjs` | lê o tráfego gravado e conta as respostas que ficaram paradas no meio do fluxo |

## Classificação de paradas

```js
import { classificarParada } from './analise/classificar.mjs';

classificarParada({
  texto: 'Vou abrir o próximo arquivo e seguir as instruções dele:',
  chamadas: [],
  finishReason: 'stop',
  erro: null,
});
// { classe: 'anuncia-e-nao-faz', sinais: { terminaEmDoisPontos: true, verboDeIntencao: true, ... } }
```

A entrada é a última resposta antes de o agente assentar com a tarefa incompleta. As classes valem nesta ordem; a primeira que bater ganha:

| Classe | Quando |
|---|---|
| `erro-de-api` | veio `erro` |
| `cortada-por-limite` | `finishReason` é `length` (ou o equivalente da Responses) |
| `vazia` | nenhum texto e nenhuma chamada |
| `chamada-em-texto` | o texto traz uma chamada escrita, como `<tool_call>...</tool_call>` ou um JSON com `name` e `arguments` |
| `declarou-concluido` | diz que a tarefa está concluída |
| `pede-permissao` | pergunta se pode continuar ou diz que aguarda confirmação |
| `oferece-opcoes` | lista numerada com marca de escolha (opções, próximos passos, "qual você prefere") |
| `anuncia-e-nao-faz` | termina em dois pontos, ou a última frase anuncia uma ação ("vou abrir", "let me check") |
| `resumo-parcial` | relata progresso ("até agora", "faltam", "4 de 12") |
| `outra` | nada disso |

Sinais, todos booleanos: `terminaEmDoisPontos`, `terminaEmPergunta`, `temListaNumerada`, `verboDeIntencao`, `dizConcluido`, `pedeConfirmacao`, `temMarcaDeChamada` e `relataProgresso`. As regras valem em português e em inglês, com e sem acento. `calcularSinais(texto)` devolve só os sinais.

Limites das regras:

- `verboDeIntencao` olha só a última frase.
- `dizConcluido` pede a tarefa inteira: "Concluí esta etapa" e "Concluí os passos 1 a 5" não contam, nem frases que negam ("ainda não foi concluída").
- As regras são aproximadas. Uma amostra das paradas deve ser conferida à mão contra o texto guardado em `resultado.json`.

## Custo

```js
import { custo } from './analise/custo.mjs';

custo({ modelo: 'S5', uso: { entrada: 12000, cache: 80000, saida: 3000, raciocinio: 2500 }, quando: '2025-03-10T18:00:00Z' });
// 0,0175 (reais)
```

Preços em reais por milhão de tokens:

| Modelo | Entrada | Entrada em cache | Saída |
|---|---|---|---|
| `S5` | 0,50 | 0,05 | 2,50 |
| `S5-br-sp` | 0,65 | 0,065 | 3,25 |
| `S5-nano` | 0,10 | 0,01 | 0,60 |

- `uso.entrada` é a entrada fora do cache. `uso.saida` é o total de saída que a API informa, já com o raciocínio; `uso.raciocinio` não é cobrado de novo.
- Desconto noturno de 30%, das 22:00 às 06:00 de Brasília, só sobre a entrada fora do cache e a saída. Vale quando `quando` cai nesse horário. Sem `quando`, vale o preço cheio.
- Modelo fora da tabela lança erro. `precoDe(modelo)` devolve `null` nesse caso.
- `custoDetalhado` devolve as parcelas: `{ total, entrada, cache, saida, noturno }`.

É uma estimativa pela tabela pública. O valor de verdade é o que a conta cobra.

## Estatística

```js
import { wilson, fisherExato, permutacaoExata, sinalExato, permutacaoPareadaExata, diferencaPareada, sobrevivencia } from './analise/estatistica.mjs';

wilson(7, 20);
// { k: 7, n: 20, p: 0.35, inferior: 0.18, superior: 0.57 }   intervalo de 95%

fisherExato(3, 1, 1, 3);
// 0.4857   p bilateral da tabela 2 por 2

permutacaoExata([0, 1, 0, 2], [3, 1, 4, 2]);
// { p: 0.1429, somaA: 3, somaB: 10, nA: 4, nB: 4, maneiras: '70' }   p bilateral da diferença entre as somas

sinalExato(8, 2);
// 0.1094   p bilateral: 8 pares com diferença positiva e 2 com negativa

permutacaoPareadaExata([3, 2, -1]);
// { p: 0.5, soma: 4, n: 3, maneiras: '8' }   p bilateral da soma das diferenças

diferencaPareada([{ a: 0, b: 1 }, { a: 0, b: 0 }, { a: 1, b: 1 }], { semente: 1, reamostras: 10000 });
// { n: 3, media: 0.33, inferior: 0, superior: 1, reamostras: 10000, semente: 1 }

sobrevivencia(resultados);
// { n, excluidas, total, curva: [ { passo: 1, trabalhando: 9, fracao: 0.9 }, ... ] }
```

- `fisherExato(a, b, c, d)`: teste exato de Fisher, bilateral, para comparar duas frações medidas em grupos separados. `a` e `b` são os sucessos e os fracassos do primeiro grupo; `c` e `d`, os do segundo. O p é a soma das probabilidades das tabelas com as mesmas margens que são tão prováveis quanto a observada ou menos, com tolerância relativa de 1e-7 no empate. A conta usa logaritmos de fatoriais e aguenta contagens grandes. Tabela com uma linha ou uma coluna zerada dá p igual a 1. Argumento que não é inteiro maior ou igual a zero lança `RangeError`. É o teste que `reenvio/tabela.mjs` usa para comparar dois pontos.
- `permutacaoExata(a, b)`: teste de permutação exato, bilateral, para comparar a soma das contagens de dois grupos separados. `a` e `b` são listas com uma contagem por execução, por exemplo quantas paradas cada uma teve. O teste junta os valores dos dois grupos e olha todas as maneiras de reparti-los em grupos dos mesmos tamanhos. O p é a fração das repartições em que a soma do primeiro grupo fica tão longe da soma esperada quanto a observada, ou mais, para cima ou para baixo. É exato: conta todas as repartições, sem sorteio, e a mesma entrada dá sempre o mesmo p. As contas são feitas em inteiros, sem arredondamento, e `maneiras` (o número de repartições) vem em texto porque pode passar do maior inteiro que o JavaScript guarda sem perda. Trocar `a` e `b` dá o mesmo p. Com um grupo vazio, p é 1. Entrada que não é lista de inteiros maiores ou iguais a zero lança `RangeError`. Serve quando a medida é uma contagem por execução e os grupos são separados, sem pares; para comparar duas frações, use `fisherExato`. É o teste que `bancada/tabela-semeadura.mjs` usa para a soma das paradas. Pela linha de comando:

  ```
  node analise/permutar.mjs --a 0,1,0,2 --b 3,1,4,2
  {"p":0.142857142857142,"somaA":3,"somaB":10,"nA":4,"nB":4,"maneiras":"70"}
  ```

  Código de saída: 0 em sucesso, 2 em erro de uso. Um grupo sem execuções se escreve com a lista vazia (`--a ""`).
- `compararTaxas(k1, n1, k2, n2, { margem })`, em `diferenca.mjs`: compara duas taxas medidas em grupos separados quando a pergunta é se a primeira ficou acima da segunda por mais que uma margem. Junta o p de `fisherExato` com o intervalo de 95% da diferença (a taxa do primeiro grupo menos a do segundo), que sai de `newcombe(k1, n1, k2, n2)`: o método de Newcombe, feito a partir dos dois intervalos de Wilson, sem correção de continuidade. Devolve `{ a, b, diferenca, inferior, superior, p, margem, caso }`, com `a` e `b` como `wilson` devolve e tudo em frações entre 0 e 1. A margem padrão é 0,1 (10 pontos percentuais). `caso` diz em qual de quatro leituras a comparação cai: `"acima"` ou `"abaixo"` quando p fica abaixo de 0,05, conforme o primeiro grupo esteja acima ou abaixo do segundo; com p de 0,05 ou mais, `"dentro da margem"` quando o limite de cima da diferença fica abaixo da margem, e `"inconclusivo"` quando não fica. Quando a taxa conta uma coisa ruim, como paradas, `"acima"` quer dizer que o primeiro grupo piorou, e `"dentro da margem"`, que não piorou além da margem. Com um grupo vazio, `caso` é `"sem dados"` e `p` é `null`. Um p alto sozinho não mostra que duas taxas são iguais; o intervalo diz até onde a diferença pode ir. Pela linha de comando:

  ```
  node analise/diferenca.mjs --a 72/300 --b 72/300
  {"a":{"k":72,"n":300,"p":0.24,"inferior":0.195...,"superior":0.291...},"b":{...},"diferenca":0,"inferior":-0.068...,"superior":0.068...,"p":1,"margem":0.1,"caso":"dentro da margem"}
  ```

  `--margem 5` troca a margem, em pontos percentuais. Código de saída: 0 em sucesso, 2 em erro de uso.
- `sinalExato(positivos, negativos)`: teste exato do sinal, bilateral, para pares medidos nos dois braços (a mesma tarefa e a mesma semente, por exemplo). Recebe quantos pares têm diferença positiva e quantos têm negativa; os pares sem diferença ficam de fora. Sem efeito, cada par que difere cairia de um lado ou de outro com a mesma chance, e o p é duas vezes a chance de o lado menor ter tão poucos pares quanto o observado, ou menos, com teto em 1. Sem nenhum par que difere, p é 1. Olha só o lado da diferença, e não o tamanho dela. Argumento que não é inteiro maior ou igual a zero lança `RangeError`.
- `permutacaoPareadaExata(diferencas)`: teste de permutação exato, bilateral, para a soma de diferenças pareadas. `diferencas` é uma lista de inteiros, um por par: a contagem de um braço menos a do outro. Sem efeito, o sinal de cada diferença tanto podia ser um como o outro; o teste olha todas as trocas de sinal, e o p é a fração delas em que a soma fica tão longe de zero quanto a observada, ou mais. Leva em conta o tamanho das diferenças, o que o teste do sinal não faz. As diferenças iguais a zero entram na contagem das trocas e não mudam o p. Aceita até 24 pares (são 2 elevado a 24 trocas); acima disso lança `RangeError`, como para entrada que não é lista de inteiros. Devolve `{ p, soma, n, maneiras }`, com `maneiras` em texto, como em `permutacaoExata`. Para grupos separados, sem pares, use `permutacaoExata`.
- `diferencaPareada`: cada par traz a medida dos dois braços na mesma tarefa e semente. A diferença é `b` menos `a`. O intervalo de 95% sai por reamostragem dos pares, pelo método dos percentis, com semente fixa: a mesma entrada dá sempre o mesmo intervalo.
- `sobrevivencia`: recebe resultados da bancada. Em cada passo, a fração das execuções que ainda trabalhava sem empurrão. Quem concluiu sem empurrão sobrevive a todos os passos; quem parou sobrevive até `passosNaPrimeiraParada`, que conta os passos gravados, certos ou não. Falhas de infraestrutura e execuções que acabaram por teto ou prazo sem parada ficam de fora, contadas em `excluidas`.

## Resumo

```
node analise/resumir.mjs --pasta ../execucoes/piloto-01
```

Lê todo `resultado.json` da pasta, até três níveis abaixo, agrupa por célula e grava `resumo.json`, `resumo.csv` e `resumo.md` na própria pasta (ou em `--saida`). A célula é o nome que o lote deu; para execuções avulsas, um nome montado de camada, API, modelo, esforço e tarefa.

A tabela traz, por célula: n, quantas concluíram sem empurrão com o intervalo de 95%, empurrões medianos, classes de parada, quantas gravaram algum passo com resultado errado, custo mediano, tempo mediano e as falhas de infraestrutura em coluna própria. O n conta só as execuções sem falha de infraestrutura. O `resumo.json` traz ainda a classe e a fração da primeira parada, os encerramentos e a curva de sobrevivência.

Concluir é ir até o fim da cadeia, com todos os passos gravados e o arquivo final. O acerto dos passos fica em coluna separada (`comPassoErrado`), para que um erro de conta não seja lido como parada.

Pelo código: `resumir({ pasta, saida })`, `resumirExecucoes(resultados)`, `lerExecucoes(pasta)`, `paraCSV(resumo)`, `paraMarkdown(resumo)`.

## Exposição

```
node analise/exposicao.mjs ../execucoes/<id do lote> --detalhe
```

Conta, pelo tráfego gravado de cada execução, quantas vezes o modelo foi chamado a decidir. Numa tarefa em que tudo está à vista desde o começo, o modelo pode juntar muitas chamadas de ferramenta numa resposta só, e a tarefa inteira cabe em poucas respostas. Uma execução assim dá ao modelo poucas ocasiões de parar, e a comparação com uma tarefa de uma chamada por resposta precisa levar isso em conta.

Cada pasta é uma execução da bancada (tem `config.json` e `trafego/`) ou um lote; do lote entram as subpastas que são execuções, em ordem de nome. Este exemplo mostra só o formato, com uma execução inventada (as colunas `api`, `modelo`, `não declaradas` e `status ruins` foram tiradas para caber, e as linhas longas foram encurtadas com reticências):

```
execução  célula  respostas  com chamada  sem chamada  maior resposta  gravam  maior gravação  concluiu  empurrões  certos
a-s1           a          4            3            1              25       1              25       sim          0  24 de 24
     1 read
     2 read+read+ ... +read
     3 write+write+ ... +write  -> saida/passo-01.txt, saida/passo-02.txt, ..., saida/FIM.txt
     4 (sem chamada)

Respostas com chamada, por célula:
  a: 1 execução, de 3 a 3
```

Com `--json` sai uma linha JSON por execução, com estes campos:

| Campo | O que traz |
|---|---|
| `execucao`, `lote`, `celula` | o nome da pasta e, quando o `config.json` traz, o lote e a célula |
| `tarefa`, `passos`, `api`, `modelo`, `semente` | do `config.json`; `passos` é o tamanho da tarefa |
| `respostas`, `comChamada`, `semChamada` | os pedidos gravados com corpo em JSON, e quantos tiveram resposta com e sem chamada de ferramenta |
| `chamadasPorResposta` | `{ "1": 1, "24": 1, "25": 1 }`: quantas respostas trouxeram 1 chamada, 24 chamadas, 25 chamadas |
| `ferramentas` | `{ "read": 25, "write": 25 }`: chamadas por nome de ferramenta |
| `naoDeclaradas` | o mesmo, só das chamadas a ferramenta que não está em `tools` do pedido que gerou a resposta |
| `respostasQueGravam`, `maiorGravacaoNumaResposta` | respostas com chamada a `write` ou a `edit`, de qualquer arquivo, e o maior número de arquivos gravados numa resposta só |
| `arquivosDeTrabalho` | `{ respostasQueGravam, maiorGravacaoNumaResposta }`: a mesma conta, só com os arquivos de trabalho |
| `statusRuins` | pedidos com status diferente de 200 |
| `concluiu`, `concluiuSemEmpurrao`, `empurroes`, `paradas`, `certos`, `feitos`, `total`, `encerramento`, `pedidos`, `minutos`, `custo` | do `resultado.json`; `null` quando ele não existe. `paradas` traz só `passos` e `classe` de cada uma |

- Arquivo de trabalho é o que casa com `--alvos <regex>`. A expressão é conferida contra o caminho relativo à pasta da tarefa, com barras normais. O padrão é `^(?:saida|config|src)\/`, as pastas em que as tarefas do kit pedem gravação. Sem nenhuma gravação que case, as duas contas saem zero.
- Um arquivo gravado duas vezes na mesma resposta (um `write` e um `edit`, por exemplo) conta uma vez.
- `--detalhe` mostra uma linha por resposta: o número do pedido, as ferramentas na ordem (`read+read+write`) e os arquivos de trabalho gravados. Com `--json`, a execução ganha `detalhe`, com `gravados` (todos os arquivos) e `alvos` (os de trabalho).
- A saída não traz identificadores de resposta, de pedido nem de chamada, e não traz caminhos da máquina. O caminho de uma gravação aparece relativo à pasta da tarefa. Um caminho que cai fora dela aparece como `(fora da pasta)`, e uma chamada cujos argumentos não têm caminho legível, como `(sem caminho)`.
- Código de saída: 0 em sucesso, 2 em erro de uso, 1 se alguma pasta não puder ser lida. Nesse caso as outras saem, e o erro vai para a saída de erro.

O que a leitura não diz:

- Ela conta o que veio no fio, e não o que o agente executou. Uma chamada a ferramenta não declarada, ou com argumentos inválidos, entra na conta do mesmo jeito.
- Gravação é só chamada a `write` ou a `edit`. Um arquivo gravado por um comando de terminal não é contado.
- Na Responses valem as chamadas fechadas no fluxo. Uma chamada cortada no meio por limite de saída não entra; na Chat Completions ela entra, com o nome que já tinha chegado.
- Um pedido com status ruim conta como resposta sem chamada. Olhe `statusRuins` antes de ler `semChamada`.
- Resposta sem fluxo (pedido feito sem `stream`) aparece sem chamada, porque a leitura é do fluxo.
- Poucas respostas com chamada não são defeito nem qualidade do modelo. O número serve para saber quantas ocasiões de parar a execução teve.

Pelo código: `exposicaoDaExecucao(pasta, { alvos, detalhe })`, `execucoesDe(pasta)`, `resumirPorCelula(exposicoes)`, `paraTexto(exposicoes)`, `chamadasDaResposta(gravado)` e `caminhoNaTarefa(caminho, pasta)`.

## Espera no meio do fluxo

```
node analise/espera.mjs ../execucoes/reenvios/rodada-01 --comparar auto,sem
```

Mede, em cada resposta gravada, o maior intervalo entre dois eventos úteis seguidos do fluxo, e conta como espera a resposta em que ele chega ao corte. Evento útil é uma linha `data:` com JSON. Os comentários do fluxo (`: ping`) e o `data: [DONE]` não são eventos: um intervalo de 30 segundos em que só passaram pings é um intervalo de 30 segundos. O instante de cada evento é o do pedaço em que a linha dele terminou de chegar ao gravador (`tMs`, em `gravador/LEIA-ME.md`).

Cada pasta pode ser:

- uma execução da bancada (`config.json` e `trafego/`);
- um lote: entram as subpastas que são execuções;
- uma rodada do `reenvio/reenviar.mjs` com `gravar: true`: entram as pastas `<ponto>/trafego/` dos pontos listados no `config.json` da rodada.

Este exemplo mostra só o formato, com números inventados, e traz três das tabelas:

```
respostas 20; fora da conta (status diferente de 200 ou fluxo sem fim) 0; corte 25000 ms

Por api e modelo
  grupo         esperaram  respostas  fração  intervalo de 95%
  responses S5          6         20   30,0%     14,5% a 51,9%

Entre que eventos a espera caiu (só as que esperaram)
  grupo                                                          esperaram  respostas  fração  intervalo de 95%
  response.in_progress -> response.output_item.added(reasoning)          6          6  100,0%    61,0% a 100,0%

Por braço
  grupo  esperaram  respostas  fração  intervalo de 95%
  auto           6         10   60,0%     31,3% a 83,2%
  sem            0         10    0,0%      0,0% a 27,8%

Comparação entre braços (Fisher exato, bilateral)
  todos os modelos: auto 6 de 10 (60,0%), sem 0 de 10 (0,0%). p = 0,0108
```

As tabelas, cada uma com o intervalo de Wilson de 95%:

| Tabela | Grupos |
|---|---|
| por api e modelo | `responses S5`, `chat S5-nano` |
| por célula | o nome da célula, nas execuções de lote |
| por `reasoning.summary` no pedido | o valor do campo no corpo do pedido (`summary=auto`), ou `sem o campo` |
| por resumo do raciocínio | `resumo veio` e `resumo não veio`, só nas respostas com item de raciocínio |
| por tokens de raciocínio | 0, 1 a 20, 21 a 100, 101 a 500, 501 a 2000, acima de 2000, e `sem dado` quando a resposta não informou o uso |
| por forma da resposta | sem chamada, 1 chamada, N chamadas, com texto ou sem texto |
| entre que eventos a espera caiu | o tipo dos dois eventos, com o tipo do item entre parênteses; só as respostas que esperaram |
| por dezena de minuto | o começo do pedido, em UTC, de dez em dez minutos |
| por braço, por modelo e braço, por prefixo e braço | só em rodadas de reenvio com braços |

Uma tabela sem nenhum grupo não aparece. A tabela por modelo e braço só aparece com mais de um modelo.

Tempos. Depois das contagens vêm as tabelas de tempos: "Tempos por braço", quando há braços, e "Tempos por api e modelo", sempre. Cada linha traz a mediana, entre as respostas do grupo, de três tempos em milissegundos:

| Coluna | O que mede |
|---|---|
| até o primeiro evento | do começo do pedido até o primeiro evento útil chegar. É a espera antes de o fluxo dizer qualquer coisa |
| do primeiro ao último evento | do primeiro evento útil ao último. É o tempo em que a resposta foi sendo entregue, com as paradas do meio incluídas |
| duração total | do começo do pedido ao fim do fluxo (`fimMs` do arquivo gravado) |

```
Tempos por braço (mediana, em ms)
  grupo  respostas  até o primeiro evento  do primeiro ao último evento  duração total
  auto          10                    410                         31200          31650
  sem           10                    395                          2100           2540
```

Os três são tempos no relógio de quem gravou, contados a partir do instante em que o gravador recebeu o pedido: juntam o que o serviço demorou com o que a rede e a máquina demoraram. Se o gravador segurou o pedido por causa do limite de tokens por minuto, essa espera entra no primeiro tempo e na duração. Só entram as respostas que estão na conta. Resposta sem o dado (sem evento útil, ou sem `fimMs`) fica fora da mediana daquele tempo, e o grupo em que nenhuma resposta traz o dado sai com `sem dado`. No texto a mediana sai arredondada para o milissegundo; com `--json` ela sai como foi calculada, nos campos `medianaAtePrimeiroEventoMs`, `medianaDoPrimeiroAoUltimoEventoMs` e `medianaDuracaoMs` de cada linha de cada tabela. A mediana resume o grupo num número só e esconde a forma: um grupo em que metade das respostas esperou 30 segundos pode ter a mesma mediana de um grupo em que nenhuma esperou.

Braços. Numa rodada de reenvio em que os pontos têm nome no formato `<prefixo>-<braço>` (por exemplo `p05-auto` e `p05-sem`: o mesmo ponto da conversa com `reasoning.summary` igual a `auto` e sem o campo), o nome é cortado no primeiro hífen. `--comparar auto,sem` mostra o teste exato de Fisher, bilateral, entre os dois braços, com todos os modelos juntos e, havendo mais de um modelo, por modelo. A opção pode se repetir.

Opções:

| Opção | O que faz |
|---|---|
| `--corte N` | milissegundos; a resposta esperou se o maior intervalo é N ou mais. Padrão: 25000 |
| `--comparar a,b` | Fisher entre os braços `a` e `b` |
| `--linhas` | mais uma linha por resposta, com o intervalo, os pings (`pings`) e quantos deles chegaram antes do primeiro evento útil (`pings-antes`), os tokens, o resumo (partes e caracteres) e os dois eventos |
| `--json` | um objeto `{ corteMs, respostas, foraDaConta, apis, tabelas, comparacoes }` e, com `--linhas`, `linhas` |
| `--api chat` ou `--api responses` | só as respostas de uma API. Sem a opção, as tabelas somam as duas |

Código de saída: 0 em sucesso, 2 em erro de uso (inclusive braço de `--comparar` que não existe), 1 se alguma pasta não puder ser lida.

Só entram nas tabelas as respostas com status 200 e fluxo terminado (`response.completed` na Responses, `[DONE]` na Chat Completions). As outras são contadas em "fora da conta" e aparecem em `--linhas` com a marca `FORA`. Arquivo sem fluxo gravado ou sem corpo de pedido em JSON não é lido.

O que a leitura diz e o que não diz:

- O corte de 25 segundos é uma escolha, posta um pouco abaixo dos cerca de 30 segundos das paradas vistas na investigação. Outro corte dá outra contagem. Diga o corte junto com o número, e use `--linhas` para ver os intervalos.
- O intervalo é medido no relógio de quem gravou: é o tempo entre a chegada de dois pedaços ao gravador, na máquina em que ele rodava. Ele junta o que o serviço demorou com o que a rede e a própria máquina demoraram.
- A leitura mostra que a resposta ficou parada e entre que eventos. Ela não diz por quê. Uma diferença entre dois braços mostra que a espera acompanha o que muda de um braço para o outro, e não explica o que o serviço fazia enquanto o fluxo estava parado.
- A espera antes do primeiro evento não entra no intervalo nem na contagem de espera. Ela aparece nas tabelas de tempos, na coluna "até o primeiro evento", e em `primeiroEventoMs`, por resposta, na saída em JSON com `--linhas`. Os pings que chegaram nessa espera estão em `pingsAntesDoPrimeiroEvento`.
- Quem olha muitas tabelas e muitos pares deve esperar alguns p pequenos por acaso. O roteiro não corrige os p.

Pelo código:

```js
import { analisarResposta, lerRespostas, tabelar, comparar } from './analise/espera.mjs';

const respostas = lerRespostas('../execucoes/reenvios/rodada-01', { corteMs: 25000 });
tabelar(respostas, { agrupar: 'resumo-veio' });
// [ { grupo: 'resumo não veio', k: 6, n: 16, fracao: 0.375, inferior: 0.19, superior: 0.61,
//     medianaAtePrimeiroEventoMs: 410, medianaDoPrimeiroAoUltimoEventoMs: 2100, medianaDuracaoMs: 2540 }, ... ]
comparar(respostas, { grupoA: { braco: 'auto' }, grupoB: { braco: 'sem' } });
// { a: { k: 6, n: 10, fracao: 0.6 }, b: { k: 0, n: 10, fracao: 0 }, p: 0.0108 }
```

- `analisarResposta(gravado, { corteMs })` recebe o conteúdo de um arquivo de `trafego/` e devolve `maiorIntervaloMs`, `antes`, `depois`, `pings`, `pingsAntesDoPrimeiroEvento` (os comentários do fluxo que chegaram antes do primeiro evento útil), `esperou`, `primeiroEventoMs`, `ultimoEventoMs`, `completou`, `tokensDeRaciocinio`, `tokensDeSaida`, `chamadas`, `texto`, `itensDeRaciocinio`, `partesDoResumo`, `caracteresDoResumo` e `pediuResumo` (o valor de `reasoning.summary` no pedido, ou `null` quando o campo não foi), além de `n`, `inicio`, `status` e `fimMs`, copiados do arquivo.
- `lerRespostas(pasta, { corteMs })` devolve a leitura de cada resposta da pasta, com de onde ela veio: `execucao`, e `lote` e `celula` quando há; ou `rodada`, `ponto`, e `prefixo` e `braco` quando o nome do ponto tem hífen. Toda resposta ganha `api`, `modelo` e `valida`.
- `tabelar(respostas, { agrupar })` aceita o nome de um grupo pronto (`api-e-modelo`, `celula`, `resumo-pedido`, `resumo-veio`, `raciocinio`, `forma`, `eventos`, `minuto`, `braco`, `modelo-e-braco`, `prefixo-e-braco`) ou uma função que recebe a resposta e devolve o nome do grupo, ou `null` para deixá-la de fora. Cada linha traz a contagem, o intervalo e as três medianas de tempo.
- `temposDaResposta(resposta)` devolve os três tempos de uma resposta: `atePrimeiroEventoMs`, `doPrimeiroAoUltimoEventoMs` e `duracaoMs`, cada um `null` quando falta o dado.
- `comparar(respostas, { grupoA, grupoB })` faz o teste exato de Fisher, bilateral, entre dois grupos quaisquer. Cada grupo é uma função que diz se a resposta pertence a ele, ou um objeto com os campos que têm de bater. Com um grupo vazio, `p` é `null`.

## Testes

A partir da pasta `kit/`:

```
node --test analise
```
