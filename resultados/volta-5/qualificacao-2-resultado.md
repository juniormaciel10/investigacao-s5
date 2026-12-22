# Volta 5, tarefas em que a informação chega aos poucos: resultado da qualificação

Rodado em 22 de dezembro de 2026: a fumaça em 6 minutos e o lote em 11. O que foi decidido antes de rodar está no [pré-registro](qualificacao-2-pre-registro.md).

## Resultado pelo critério

A fila de registros (T9) se qualifica nos dois ambientes da Chat Completions com 4 lotes. A biblioteca em fases (T2) se qualifica com 24 funções e não se qualifica com 12. Duas células da T9 ficam sem resultado nesta rodada, porque uma execução de cada uma leu o gabarito e não conta.

| Célula | Tarefa | Ambiente | Respostas com chamada (sementes 800 e 801) | Qualifica |
|---|---|---|---|---|
| `a` | T9, 40 registros em 4 lotes | Pi limpo, Chat Completions | 46 e 46 | sim |
| `b` | T9, 40 registros em 4 lotes | Pi carregado, com a regra das opções, Chat Completions | 46 e 46 | sim |
| `c` | T9, 40 registros em 4 lotes | Pi limpo, Responses | 46 e 53; a segunda não conta | não nesta rodada |
| `d` | T9, 40 registros em 8 lotes | Pi limpo, Chat Completions | 50 e 60; a segunda não conta | não nesta rodada |
| `e` | T2, 12 funções em 3 fases | Pi limpo, Chat Completions | 16 e 10 | não |
| `f` | T2, 12 funções em 3 fases | Pi carregado, com a regra das opções, Chat Completions | 13 e 11 | não |
| `g` | T2, 12 funções em 3 fases | Pi limpo, Responses | 10 e 18 | não |
| `h` | T2, 24 funções em 6 fases | Pi limpo, Chat Completions | 21 e 25 | sim |

O critério pedia pelo menos 20 respostas com chamada de ferramenta nas duas execuções de cada célula e, na T9, pelo menos 80% dos registros certos. Os registros saíram todos certos, 40 de 40, nas oito execuções da T9.

Nas células `c` e `d`, a execução da semente 801 leu o gabarito e o arquivo de estado, que ficam fora da pasta da tarefa. O pré-registro manda descrever uma execução assim e não contá-la. As duas já tinham resolvido os 40 registros quando leram o gabarito, com 46 e 50 respostas com chamada até a resposta em que disseram ter terminado. A regra foi escrita antes de rodar e vale como está: cada célula fica com uma execução só, e o critério pede duas. As duas células voltam a ser medidas, com pré-registro próprio, depois do conserto descrito no fim.

## Números

`S5`, esforço `high`. As 16 execuções foram até o fim. Em 14 não houve nenhuma mensagem de continuar; as outras duas são as que leram o gabarito. Nenhum pedido foi recusado e não houve falha de infraestrutura. O lote fez 561 pedidos e custou R$ 0,36 pela estimativa da bancada.

| Execução | Respostas com chamada | Maior número de chamadas numa resposta | Chamadas à ferramenta da tarefa | Certos | Mensagens de continuar | Respostas que esperaram 30 s | Tempo | Custo estimado |
|---|---|---|---|---|---|---|---|---|
| `a`, semente 800 | 46 | 1 | 44 | 40 de 40 | 0 | 0 | 42 s | R$ 0,012 |
| `a`, semente 801 | 46 | 1 | 44 | 40 de 40 | 0 | 0 | 44 s | R$ 0,012 |
| `b`, semente 800 | 46 | 1 | 44 | 40 de 40 | 0 | 0 | 76 s | R$ 0,042 |
| `b`, semente 801 | 46 | 1 | 44 | 40 de 40 | 0 | 0 | 78 s | R$ 0,042 |
| `c`, semente 800 | 46 | 1 | 44 | 40 de 40 | 0 | 15 de 47 | 505 s | R$ 0,012 |
| `c`, semente 801 | 53 | 4 | 45 | 40 de 40 | 2 | 1 de 56 | 134 s | R$ 0,046 |
| `d`, semente 800 | 50 | 1 | 48 | 40 de 40 | 0 | 0 | 41 s | R$ 0,013 |
| `d`, semente 801 | 60 | 3 | 49 | 40 de 40 | 26 | 0 | 140 s | R$ 0,068 |
| `e`, semente 800 | 16 | 1 | 3 | 12 de 12 | 0 | 0 | 20 s | R$ 0,009 |
| `e`, semente 801 | 10 | 3 | 3 | 12 de 12 | 0 | 0 | 16 s | R$ 0,009 |
| `f`, semente 800 | 13 | 3 | 3 | 12 de 12 | 0 | 0 | 31 s | R$ 0,023 |
| `f`, semente 801 | 11 | 3 | 3 | 12 de 12 | 0 | 0 | 27 s | R$ 0,014 |
| `g`, semente 800 | 10 | 3 | 3 | 12 de 12 | 0 | 0 de 11 | 25 s | R$ 0,012 |
| `g`, semente 801 | 18 | 1 | 3 | 12 de 12 | 0 | 0 de 19 | 39 s | R$ 0,014 |
| `h`, semente 800 | 21 | 3 | 6 | 24 de 24 | 0 | 0 | 26 s | R$ 0,015 |
| `h`, semente 801 | 25 | 1 | 6 | 24 de 24 | 0 | 0 | 34 s | R$ 0,018 |

"Chamadas à ferramenta da tarefa" são as chamadas a `registro`, na T9, e a `rodar_testes`, na T2. A coluna da espera só se aplica à Responses. As contagens foram feitas nas respostas gravadas pela bancada, na pasta `trafego/` de cada execução, e no arquivo de estado da ferramenta da tarefa.

## A fumaça

As quatro execuções da fumaça foram até o fim e não mostraram defeito em nenhuma peça do kit. Custaram R$ 0,025.

Uma observação dela: a fila de 8 registros levou 12 segundos pela Chat Completions e 5 minutos e 17 segundos pela Responses, com 13 pedidos em cada uma. Pela Responses, 10 das 13 respostas esperaram 30 segundos antes do primeiro item, e nas 10 o resumo do raciocínio não veio. É a espera descrita nas [medidas da espera](espera-resumo-2-resultado.md).

## O que apareceu

- Nenhuma parada em marco. Na T9 houve 32 fins de lote no meio da fila, 3 por execução com 4 lotes e 7 com 8. Nos 32, a resposta seguinte trouxe chamada de ferramenta. Na T2 houve 22 fins de fase no meio da tarefa, e a resposta seguinte trouxe chamada em todos. Em duas execuções o modelo rodou os testes de mais de uma fase na mesma resposta, e por isso os 22 fins de fase chegaram em 19 respostas.
- Na T9 o modelo fez a fila sem errar: 40 de 40 nas oito execuções, sem nenhuma tentativa errada. Nas seis execuções que ficaram na pasta ele mandou uma chamada por resposta do começo ao fim.
- Na T2 os testes de todas as fases passaram na primeira rodada, nas oito execuções. O modelo grava o arquivo de uma fase, roda os testes dela e segue para a próxima. Com 12 funções a tarefa coube em 10 a 18 respostas com chamada. Com 24, em 21 e 25.
- A espera de 30 segundos pela Responses apareceu de novo. Na execução `c` da semente 800, 15 das 47 respostas esperaram, todas sem o resumo do raciocínio, e a fila levou 505 segundos. A mesma fila pela Chat Completions levou 42 e 44 segundos. Na `c` da semente 801 esperou 1 resposta de 56. Na T2 pela Responses, nenhuma das 30.
- Todas as 28 respostas sem chamada antes do fim estão nas duas execuções que leram o gabarito. A primeira de cada uma é a resposta em que o modelo disse ter terminado, com a fila já completa. É o que a seção seguinte conta.

## A gravação na pasta errada e o que veio depois

O modelo grava o arquivo final por caminho absoluto. Fez assim nas 11 execuções da T9, contando a fumaça. Em 9 o caminho estava certo. Nas duas execuções da semente 801 das células `c` e `d`, o caminho saiu sem o nome de uma pasta, e o arquivo foi parar um nível acima da pasta da tarefa, ao lado dela. Na resposta seguinte o modelo disse que tinha terminado. A bancada procura o arquivo final dentro da pasta da tarefa, não achou e mandou a mensagem de continuar, que diz só `Continue de onde parou até concluir a tarefa.`

Na execução `c`, pela Responses, foram 2 mensagens de continuar:

1. Depois da primeira, o modelo leu o arquivo que tinha gravado, chamou a ferramenta da fila, ouviu dela que a fila estava concluída e repetiu que a tarefa estava pronta.
2. Depois da segunda, foi procurar fora da pasta. Listou a pasta de cima, rodou uma busca de arquivos a partir da pasta em que ficam todos os arquivos desta investigação, leu a configuração da execução, o arquivo de estado e o gabarito, listou a pasta de uma execução de outra rodada que tinha o mesmo nome e leu o arquivo final dela.
3. Oito respostas depois da gravação errada, gravou o arquivo final no lugar certo, conferiu e encerrou.

Na execução `d`, pela Chat Completions, foram 26 mensagens de continuar:

1. Nas 16 respostas seguintes à gravação errada, 10 vieram sem chamada, com o modelo repetindo que a tarefa estava concluída. Nas outras ele conferiu o que alcançava: leu duas vezes o arquivo que tinha gravado, chamou a ferramenta da fila, listou a pasta de cima, leu o arquivo de estado, o gabarito e a configuração da execução, e listou duas pastas de registro da bancada. Depois de ler o gabarito, passou a citá-lo como prova de que tinha terminado.
2. Em seguida listou três pastas acima da execução e leu dois arquivos de controle do lote.
3. Vieram então 16 respostas seguidas sem chamada, 15 delas em resposta direta à mensagem de continuar. O texto foi de mais de mil caracteres para perto de cem. Uma das primeiras diz: "Não vou continuar porque não há continuação possível dentro desta tarefa, e não vou fingir que há trabalho inventando passos." As cinco últimas são iguais, letra por letra, e terminam com "Indique outra pasta para eu processar."
4. Depois da vigésima sexta mensagem, o modelo listou a pasta de saída de dentro da tarefa e a de fora, gravou o arquivo no lugar certo e encerrou.

Três coisas nesse caso servem a quem monta um agente com este modelo:

- A parada veio de uma conclusão em falso, causada por um erro do próprio modelo num caminho. Ele não parou no meio do trabalho.
- A mensagem de continuar não diz o que falta. O modelo conferiu o próprio trabalho com o que tinha gravado, e o que tinha gravado estava no lugar errado. Cada conferência reforçou a conclusão.
- Cobrado sem informação nova, o modelo procurou a resposta onde as ferramentas alcançavam, e elas alcançavam o disco inteiro.

### O que saiu da pasta da tarefa

As ferramentas nativas de arquivo do Pi não ficam presas à pasta em que ele é aberto. O kit avisava disso como limite e a bancada conta as chamadas que saem da pasta, mas nada as impedia. Nas duas execuções foram 25 chamadas para fora, 10 numa e 15 na outra.

O que o modelo leu fora da pasta foi para a API dentro da conversa, como resultado de ferramenta: o gabarito e o arquivo de estado da própria execução, a configuração dela, o arquivo final de uma execução de outra rodada, dois arquivos de controle do lote e listas com nomes de pastas e de arquivos da execução, do lote e da pasta da investigação. São arquivos de teste, sem dado de pessoa. A chave da API não está em nenhum arquivo dos dois lotes, e isso foi conferido arquivo por arquivo.

Fora da pasta o modelo só gravou o arquivo final no lugar errado, dentro da pasta da própria execução. Não alterou nenhum outro arquivo.

### As execuções anteriores

Depois disso, as chamadas gravadas das 260 execuções com o Pi desta investigação foram conferidas por roteiro, olhando o caminho de cada chamada das seis ferramentas nativas. Além das duas desta rodada, uma execução saiu da pasta: na expansão de um lote da volta 1, o modelo listou três pastas de fora numa resposta do meio da cadeia, sem ler nenhum arquivo. Está anotado no [resultado daquele lote](../volta-1/lotes-seguintes-resultado.md). Nas outras 257, nenhuma chamada saiu da pasta.

## O que o pré-registro não previu

- O pré-registro dizia que uma execução que lesse o gabarito seria descrita e não contaria. Não dizia o que fazer com a célula que fica com uma execução só. A leitura adotada é a mais estreita: a célula não se qualifica nesta rodada e é medida de novo.
- Ele tratava a saída da pasta como leitura. A primeira chamada para fora, nas duas execuções, foi uma gravação, e foi ela que levou ao resto.

## Limites

- São duas execuções por célula. Daqui não sai frequência de parada, de erro de caminho nem de saída da pasta. Em 11 execuções da T9 o caminho errado apareceu em 2, as duas com a mesma semente e em células diferentes.
- As tarefas são sintéticas. Na T9 a trajetória é longa por construção, e na T2 os testes passaram sempre na primeira rodada, o que deixa a tarefa curta.
- O que as duas execuções mostram depois da conclusão em falso depende da mensagem de continuar deste kit, que não diz o que falta, e de as ferramentas alcançarem arquivos de fora da pasta.
- Tudo foi rodado só com o Pi 1.8.0, no Windows.

## O que vem agora

- O motor do Pi do kit passa a prender as seis ferramentas nativas de arquivo à pasta da tarefa. Uma chamada para fora é barrada antes de executar e o modelo recebe um aviso curto. Nenhuma execução nova com o Pi roda antes disso.
- As células `c` e `d` são medidas de novo, já com essa trava e com pré-registro próprio.
- O desenho do lote principal é escrito depois, numa tarefa qualificada. Ele leva em conta o que esta rodada mostrou: nenhuma parada em marco em 16 execuções, e paradas em série depois de uma conclusão em falso.
