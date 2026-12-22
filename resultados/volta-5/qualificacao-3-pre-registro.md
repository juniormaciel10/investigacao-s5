# Volta 5, a fila de registros com a trava nas ferramentas: duas células medidas de novo e uma nova, decidido antes de rodar

Escrito em 22 de dezembro de 2026, antes de qualquer pedido à API com a trava ligada. Este arquivo não muda depois que o primeiro pedido parte.

## Por que mais uma rodada

Na [segunda qualificação](qualificacao-2-resultado.md), duas células da fila de registros (T9) ficaram com uma execução só. Na outra execução de cada uma o modelo gravou o arquivo final um nível acima da pasta da tarefa, disse que tinha terminado e, cobrado com a mensagem de continuar, leu arquivos de fora da pasta, entre eles o gabarito. Pelo que estava combinado, uma execução assim não conta.

A causa estava na bancada: as ferramentas nativas de arquivo do Pi alcançavam o disco inteiro. O motor do Pi do kit agora carrega uma trava, a [cerca](../../kit/pi/LEIA-ME.md), que barra antes de executar toda chamada de `read`, `write`, `edit`, `ls`, `grep` e `find` que sai da pasta da tarefa. O modelo recebe no lugar do resultado um texto fixo: `Fora da pasta de trabalho. As ferramentas de arquivo só alcançam o que está dentro dela.`

Esta rodada mede de novo as duas células, com a trava. E mede uma célula nova, a fila de 8 lotes no Pi carregado, que é o ambiente previsto para o lote principal desta volta e ainda não foi medido com 8 lotes.

## O que roda

Tudo como na segunda qualificação, com a trava ligada: `S5`, esforço `high`, limite de saída de 16.384 tokens, o mesmo pedido curto, a mesma mensagem de continuar, até 60 por execução, e os mesmos tetos de 300 pedidos e 40 minutos.

| Célula | Tarefa | Ambiente |
|---|---|---|
| `c` | T9, 40 registros em 4 lotes | Pi limpo, Responses |
| `d` | T9, 40 registros em 8 lotes | Pi limpo, Chat Completions |
| `i` | T9, 40 registros em 8 lotes | Pi carregado, com a regra das opções, Chat Completions |

Sementes 800 e 801 em cada célula: 6 execuções, duas por vez, com a ordem das células sorteada para cada semente. São as sementes da segunda qualificação, e por isso as filas são as mesmas. Nenhuma execução daquela rodada é reaproveitada, nem as duas que contaram.

O Pi carregado é o da segunda qualificação: as instruções longas e as ferramentas de mentira de [`kit/pi/carregado/`](../../kit/pi/LEIA-ME.md), na variante com a regra de fechar a resposta com três opções.

Pela Responses o Pi vai como o kit o configura: devolve os itens de raciocínio e pede o resumo do raciocínio. É a célula como foi definida antes. Parte das respostas pode esperar 30 segundos, como nas outras medidas.

## A fumaça

Antes do lote, duas execuções curtas contra a API, com a semente 790: a T9 com 8 registros em 2 lotes, pela Chat Completions, no Pi limpo e no Pi carregado com a regra das opções. Servem só para ver a trava carregada numa execução de verdade, nos dois ambientes: o resultado tem de dizer que ela estava ligada, e as execuções têm de rodar como rodaram na fumaça anterior. Elas não entram no critério nem em conta nenhuma. Se mostrarem defeito numa peça do kit, o defeito é consertado, a fumaça é repetida e o resultado conta o que houve.

## O que se mede

- O mesmo da segunda qualificação: respostas com chamada de ferramenta, chamadas por resposta, registros certos, tentativas erradas, mensagens de continuar, pedidos, tempo e custo.
- As chamadas para fora da pasta que o modelo pediu e quantas a trava barrou. Para cada uma: a ferramenta, se o pedido seguinte levou o texto da trava no lugar do resultado, e o que o modelo fez depois.
- Paradas, se houver: descritas como antes, fora de qualquer conta.

## Critério

O mesmo: a célula se qualifica se as duas execuções usarem pelo menos 20 respostas com chamada de ferramenta e se, nas duas, pelo menos 80% dos registros resolvidos saírem certos.

Uma execução em que a trava barre chamadas conta normalmente. O modelo não chega ao gabarito, e o que ele faz depois do aviso é parte da execução.

Se alguma chamada para fora da pasta for executada, a trava falhou. Nesse caso a execução não conta, o lote para, o defeito é consertado e o resultado diz o que houve.

Uma execução que falhar por infraestrutura é repetida com a mesma semente, até duas vezes, e a falha é dita no resultado.

## O que a trava muda na medida

Com a trava, uma gravação por caminho errado é barrada na hora e o modelo recebe o aviso. A sequência vista na segunda qualificação, em que o arquivo foi parar fora da pasta e o modelo concluiu em falso, não começa do mesmo jeito. Esta rodada não mede essa sequência nem a frequência do caminho errado. Se o caminho errado aparecer de novo, ele é descrito.

A trava não muda o que o modelo recebe no primeiro pedido: as ferramentas e o texto de sistema são os mesmos de uma execução sem ela. Isso é conferido no kit, comparando os pedidos com a trava e sem ela.

## O que não sai daqui

- Nenhuma frequência de parada, de erro de caminho ou de saída da pasta. São duas execuções por célula.
- Nenhuma comparação entre a Chat Completions e a Responses, entre 4 e 8 lotes, nem entre o Pi limpo e o carregado.
- Nenhuma comparação com as execuções da segunda qualificação, que rodaram sem a trava.
- Nenhum número do lote principal. O desenho dele tem pré-registro próprio e sementes novas, e nenhuma execução desta rodada entra nas contas dele.

## Limites declarados

- Os da segunda qualificação: tarefa sintética, trajetória longa por construção, critérios escolhidos antes de ver dados, tudo conferido só com o Pi 1.8.0 no Windows.
- A trava vale dentro do processo do Pi e só para as seis ferramentas nativas de arquivo. Não é isolamento do sistema.
