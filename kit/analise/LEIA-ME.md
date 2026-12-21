# analise

Peças que leem o que a bancada produziu: a classificação de cada parada, o custo estimado, a estatística e o resumo por célula.

Não tem dependências. Precisa de Node 20 ou mais novo.

| Arquivo | O que faz |
|---|---|
| `classificar.mjs` | `classificarParada`: diz de que tipo foi uma parada |
| `custo.mjs` | `custo`: custo em reais de um uso de tokens |
| `estatistica.mjs` | `wilson`, `fisherExato`, `diferencaPareada`, `sobrevivencia`, `mediana` |
| `resumir.mjs` | lê uma pasta de execuções e escreve `resumo.json`, `resumo.csv` e `resumo.md` |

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
import { wilson, fisherExato, diferencaPareada, sobrevivencia } from './analise/estatistica.mjs';

wilson(7, 20);
// { k: 7, n: 20, p: 0.35, inferior: 0.18, superior: 0.57 }   intervalo de 95%

fisherExato(3, 1, 1, 3);
// 0.4857   p bilateral da tabela 2 por 2

diferencaPareada([{ a: 0, b: 1 }, { a: 0, b: 0 }, { a: 1, b: 1 }], { semente: 1, reamostras: 10000 });
// { n: 3, media: 0.33, inferior: 0, superior: 1, reamostras: 10000, semente: 1 }

sobrevivencia(resultados);
// { n, excluidas, total, curva: [ { passo: 1, trabalhando: 9, fracao: 0.9 }, ... ] }
```

- `fisherExato(a, b, c, d)`: teste exato de Fisher, bilateral, para comparar duas frações medidas em grupos separados. `a` e `b` são os sucessos e os fracassos do primeiro grupo; `c` e `d`, os do segundo. O p é a soma das probabilidades das tabelas com as mesmas margens que são tão prováveis quanto a observada ou menos, com tolerância relativa de 1e-7 no empate. A conta usa logaritmos de fatoriais e aguenta contagens grandes. Tabela com uma linha ou uma coluna zerada dá p igual a 1. Argumento que não é inteiro maior ou igual a zero lança `RangeError`. É o teste que `reenvio/tabela.mjs` usa para comparar dois pontos.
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

## Testes

A partir da pasta `kit/`:

```
node --test analise
```
