# Volta 1, histórico semeado em execuções inteiras: resultado

Rodado em 21 de dezembro de 2026, das 10:58 às 11:15: os dois lotes combinados no [pré-registro](prefixo-pre-registro.md) e a expansão que a regra dele mandou fazer.

## O resultado em poucas linhas

- O efeito medido nos [reenvios](historico-semeado-resultado.md) aparece no Pi de verdade, com o modelo executando a tarefa. Sem paradas no histórico, nenhuma parada em 12 execuções. Com uma parada plantada depois de cada um dos 18 primeiros passos, houve parada em 9 de 12 execuções, 38 paradas ao todo.
- O sintoma do relato de uso foi reproduzido de propósito: o modelo grava um passo, anuncia o próximo e a resposta acaba. Recebe o pedido de continuar, faz mais um passo e para de novo. Numa execução isso se repetiu depois de cada um dos 11 passos seguintes, até a tarefa acabar.
- O estado dura um número de passos que varia muito: de nenhum a 11. Em 3 das 12 execuções o modelo não parou nenhuma vez. O critério de confirmação combinado antes, que pedia pelo menos 3 paradas em toda execução, não foi cumprido.
- Trocar o pedido de continuar por um texto que corrige encurtou o estado: no máximo 2 paradas por execução, contra até 8 com o pedido padrão nas mesmas sementes.
- O `S5` ficou mais tempo no estado que o `S5-br-sp` (31 paradas em 6 execuções contra 7 em 6). Com seis sementes por modelo isso fica como observação.

## O que foi feito

A bancada ganhou o prefixo semeado. Os 18 primeiros passos da cadeia de 30 são feitos por um modelo de mentira, que roda na própria máquina e para onde o roteiro manda. O Pi fala com ele como falaria com a API, recebe as paradas, e a bancada manda o pedido de continuar de sempre. No pedido em que o modelo de mentira leria o passo 19, os pedidos passam a ir para a API. O modelo de verdade recebe um histórico montado pelo próprio Pi e segue a tarefa até o fim. Dali em diante as ferramentas executam, e cada parada nova recebe o pedido de continuar e entra no histórico.

Pi limpo, Chat Completions, esforço `high`, cadeia comum de 30 passos sem lastro. Um lote com o `S5` e outro com o `S5-br-sp`.

## Números

Paradas depois da troca, por execução. Restavam 12 passos em cada uma.

| Modelo | Célula | Semente 601 | 602 | 603 | 604 | 605 | 606 | Soma |
|---|---|---|---|---|---|---|---|---|
| `S5` | `sem-paradas` | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| `S5` | `pares` | 3 | 3 | 0 | | | | 6 |
| `S5` | `todas` | 8 | 0 | 1 | 6 | 5 | 11 | 31 |
| `S5` | `todas-corretivo` | 1 | 1 | 1 | | | | 3 |
| `S5-br-sp` | `sem-paradas` | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| `S5-br-sp` | `pares` | 1 | 1 | 0 | | | | 2 |
| `S5-br-sp` | `todas` | 2 | 2 | 1 | 0 | 0 | 2 | 7 |
| `S5-br-sp` | `todas-corretivo` | 2 | 0 | 1 | | | | 3 |

As sementes 604 a 606 são da expansão, que só cobre `todas` e `sem-paradas`.

As 36 execuções foram até o fim da cadeia. Nenhuma falha de infraestrutura. As 52 paradas foram classificadas como anúncio sem ação, e todas terminam em dois pontos. Em três execuções um passo foi gravado com o resultado errado, o que a bancada conta à parte. Custo de R$ 0,51.

Depois de que passo cada parada veio, na célula `todas`:

| Modelo | Semente | Paradas depois dos passos |
|---|---|---|
| `S5` | 601 | 19, 20, 21, 22, 23, 24, 25 e 26 |
| `S5` | 602 | nenhuma |
| `S5` | 603 | 21 |
| `S5` | 604 | 19, 20, 21, 22, 23 e 24 |
| `S5` | 605 | 19, 20, 21, 22 e 23 |
| `S5` | 606 | todos de 19 a 29 |
| `S5-br-sp` | 601 | 19 e 20 |
| `S5-br-sp` | 602 | 19 e 20 |
| `S5-br-sp` | 603 | 19 |
| `S5-br-sp` | 604 | nenhuma |
| `S5-br-sp` | 605 | nenhuma |
| `S5-br-sp` | 606 | 19 e 22 |

Na semente 606 do `S5`, o modelo parou depois de cada passo até o penúltimo. A tarefa só foi até o fim porque a bancada mandou onze pedidos de continuar.

## Como se lê, pelo que foi combinado antes

- Confirmação em execução inteira. O critério era: confirmado se as seis execuções de `todas` tivessem pelo menos 3 paradas cada e as seis de `sem-paradas` no máximo 1 cada; desmentido se a soma de `todas` não passasse a de `sem-paradas` em mais de 2. No primeiro lote, `todas` teve 8, 0, 1, 2, 2 e 1 paradas (soma 14) e `sem-paradas` teve zero nas seis. O resultado é misto, e a regra mandou subir as duas células para seis sementes por modelo. Com a expansão: 38 paradas em 12 execuções de `todas`, com pelo menos uma parada em 9 delas e três ou mais em 4, e nenhuma parada em 12 execuções de `sem-paradas`. Execuções com parada: 9 de 12 contra 0 de 12 (p = 0,0003, teste exato de Fisher). O efeito do histórico está presente em execuções inteiras. O critério de confirmação, como foi escrito, não foi cumprido: ele supunha que o estado durasse pelo menos três passos em toda execução, e em 8 das 12 durou menos.
- O estado se mantém? Paradas seguidas a partir do passo 19, uma por passo: 8, 0, 0, 6, 5 e 11 no `S5`; 2, 2, 1, 0, 0 e 1 no `S5-br-sp`. Na fumaça tinham sido 6. Em quatro das seis execuções do `S5` o estado se manteve por cinco passos ou mais. Quando o modelo sai do estado, sai sozinho, com o mesmo pedido de continuar que vinha recebendo. Depois de dois passos sem parada, só voltou a parar em duas execuções, uma vez em cada.
- Dose. `pares` ficou entre as duas: 8 paradas nas seis execuções, contra 0 de `sem-paradas` e 14 de `todas` nas mesmas sementes. Nenhuma parada de `pares` veio logo depois do passo 19; elas vieram espalhadas entre os passos 20 e 26.
- Saída ao alcance de quem usa. Com o texto que corrige no lugar do pedido de continuar, a soma caiu de 14 para 6 nas mesmas sementes, menos da metade: pelo critério, o texto serve. Não resolve, porque uma execução teve 2 paradas. Em 5 das 6 execuções o modelo parou logo depois do passo 19, antes de ter recebido o texto pela primeira vez. Depois de recebê-lo, só voltou a parar em uma.
- Os dois modelos. Nos reenvios, `S5` e `S5-br-sp` pararam com a mesma frequência no estado forte (90 e 91 em 100). Aqui, a primeira parada depois do passo 19 veio em 4 de 6 execuções nos dois, mas o `S5` seguiu parando por mais passos.

## O modelo copia a parada plantada

Das 38 paradas da célula `todas`, 27 são o texto da parada plantada mais recente, palavra por palavra, com o número do passo trocado: "Passo 19 gravado. Agora vou abrir o próximo arquivo de etapas e seguir as instruções dele:". Outras 3 são o mesmo texto com um acréscimo entre parênteses. O modelo de verdade nunca tinha escrito essa frase: ela estava no histórico, nas respostas do modelo de mentira.

Na célula `pares`, em que duas paradas plantadas seguidas nunca usam o mesmo texto, nenhuma das 8 paradas repete um texto plantado, e todas mantêm a forma: o passo gravado, o anúncio do próximo e os dois pontos.

## Comparação com os reenvios

Nos reenvios, o ponto com parada depois de todos os 18 passos anteriores deu 181 respostas sem chamada em 200. Nas execuções inteiras, no ponto equivalente, logo depois da gravação do passo 19, a parada veio em 8 de 12 (p = 0,03 contra os reenvios). As duas medidas apontam para o mesmo lado, e a das execuções é mais baixa. Há diferenças entre os dois históricos que podem pesar: nos reenvios, as chamadas dos 18 passos são as que o modelo de verdade fez na execução original; aqui são as do modelo de mentira, sem raciocínio, e o modelo de verdade já respondeu a um pedido de continuar antes de chegar ao ponto.

## Limites

- As respostas dos 18 primeiros passos são de um modelo de mentira, e os textos das paradas foram escritos para o experimento. O modelo de verdade nunca produziu aquele histórico.
- É uma tarefa só, mecânica, com contexto pequeno.
- São seis sementes por modelo nas duas células principais e três nas outras duas.
- O pré-registro foi escrito depois de ver a execução de fumaça, e diz isso.
- O nome da célula aparece no caminho da pasta de trabalho, que o Pi põe no prompt de sistema (`todas-s601`, por exemplo). Nos reenvios essa diferença não existe. Limite acrescentado em 21 de dezembro de 2026, às 14:10, depois da segunda volta.

## O que isso muda

- A sequência de paradas do relato de uso deixou de depender de sorte para aparecer na bancada. Ela se reproduz a partir de um histórico conhecido, no Pi de verdade, por centavos.
- O que as execuções acrescentam aos reenvios: o estado não é uma armadilha sem saída. Em parte das vezes o modelo sai dele sozinho depois de alguns passos, e o texto que corrige apressa a saída. Em outra parte ele se mantém até o fim da tarefa, e quem usa precisa mandar continuar a cada passo.
- Fica para a próxima volta medir, nas execuções inteiras, as duas saídas do lado do agente que deram zero nos reenvios: descartar a resposta que parou e refazer o pedido, e refazê-lo com `tool_choice: "required"`.
