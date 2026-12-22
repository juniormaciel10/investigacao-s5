# Volta 5, a fila de registros com a trava nas ferramentas: resultado da terceira qualificação

Rodado em 22 de dezembro de 2026: a fumaça em menos de um minuto e o lote em 22 minutos. O que foi decidido antes de rodar está no [pré-registro](qualificacao-3-pre-registro.md).

## Resultado pelo critério

As três células se qualificam.

| Célula | Tarefa | Ambiente | Respostas com chamada (sementes 800 e 801) | Qualifica |
|---|---|---|---|---|
| `c` | T9, 40 registros em 4 lotes | Pi limpo, Responses | 46 e 46 | sim |
| `d` | T9, 40 registros em 8 lotes | Pi limpo, Chat Completions | 50 e 50 | sim |
| `i` | T9, 40 registros em 8 lotes | Pi carregado, com a regra das opções, Chat Completions | 51 e 50 | sim |

O critério pedia pelo menos 20 respostas com chamada de ferramenta nas duas execuções de cada célula e pelo menos 80% dos registros resolvidos certos. Os registros saíram todos certos, 40 de 40, nas seis execuções.

Com a célula `i` qualificada, o [lote principal](horizonte-pre-registro.md) desta volta pode rodar.

## Números

`S5`, esforço `high`, com a trava ligada. As seis execuções foram até o fim, sem nenhuma mensagem de continuar. Nenhum pedido foi recusado e não houve falha de infraestrutura. O lote fez 299 pedidos e custou R$ 0,15 pela estimativa da bancada.

| Execução | Respostas com chamada | Maior número de chamadas numa resposta | Chamadas à ferramenta da tarefa | Certos | Mensagens de continuar | Respostas que esperaram 30 s | Tempo | Custo estimado |
|---|---|---|---|---|---|---|---|---|
| `c`, semente 800 | 46 | 1 | 44 | 40 de 40 | 0 | 43 de 47 | 1349 s | R$ 0,021 |
| `c`, semente 801 | 46 | 1 | 44 | 40 de 40 | 0 | 24 de 47 | 776 s | R$ 0,013 |
| `d`, semente 800 | 50 | 1 | 48 | 40 de 40 | 0 | 0 | 43 s | R$ 0,012 |
| `d`, semente 801 | 50 | 1 | 48 | 40 de 40 | 0 | 0 | 37 s | R$ 0,012 |
| `i`, semente 800 | 51 | 1 | 48 | 40 de 40 | 0 | 0 | 89 s | R$ 0,047 |
| `i`, semente 801 | 50 | 1 | 48 | 40 de 40 | 0 | 0 | 81 s | R$ 0,046 |

"Chamadas à ferramenta da tarefa" são as chamadas a `registro`. A coluna da espera só se aplica à Responses. As contagens foram feitas nas respostas gravadas pela bancada, na pasta `trafego/` de cada execução, e no arquivo de estado da ferramenta da tarefa.

## A trava

- O resultado das seis execuções diz que a trava estava ligada.
- O modelo não pediu nenhum caminho de fora da pasta da tarefa, e a trava não barrou nenhuma chamada. A conferência das chamadas gravadas, feita por roteiro depois do lote, deu o mesmo: nenhuma chamada das seis ferramentas de arquivo saiu da pasta.
- A gravação por caminho errado da [segunda qualificação](qualificacao-2-resultado.md) não apareceu de novo, com as mesmas filas. São duas execuções por célula, e isso não diz com que frequência ela acontece.

## A fumaça

As duas execuções da fumaça foram até o fim, com a trava ligada e nenhuma chamada barrada, e não mostraram defeito em nenhuma peça do kit. A fila de 8 registros levou 13 pedidos em cada uma, como na fumaça da segunda qualificação, com os 8 registros certos. Levaram 11 e 24 segundos e custaram R$ 0,018.

## O que apareceu

- Nenhuma parada. Houve 34 fins de lote no meio da fila, 3 por execução com 4 lotes e 7 com 8. Nos 34, a resposta seguinte trouxe chamada de ferramenta. Nenhuma resposta veio sem chamada antes da última.
- O modelo fez a fila sem errar, com uma chamada por resposta do começo ao fim e nenhuma tentativa errada.
- A espera de 30 segundos pela Responses apareceu em 67 das 94 respostas da célula `c`: 43 das 47 da semente 800 e 24 das 47 da semente 801. A fila levou 1.349 e 776 segundos, e 30 segundos por resposta que esperou dão 1.290 e 720. As 67 respostas que esperaram vieram sem o resumo do raciocínio, e as 27 que não esperaram vieram com ele. É a espera descrita nas [medidas da espera](espera-resumo-2-resultado.md).
- Observação feita depois dos dados, fora do que estava combinado medir: no Pi carregado com a regra das opções, as duas respostas finais da célula `i` não fecharam com a lista de três opções. Elas dizem que a fila foi concluída e onde o código foi gravado. Na fumaça, com a fila de 8 registros no mesmo ambiente, a resposta final fechou com três opções de próximo passo. São três respostas lidas, sem conta.

## O que o pré-registro não previu

A trava mudou entre a fumaça e o lote. Um revisor do pacote apontou que a ferramenta de leitura do Pi, quando o arquivo pedido não existe, tenta quatro variantes do nome e abre a primeira que existir, e a trava decidia só pelo nome pedido. A trava passou a conferir as mesmas variantes ([linha do tempo](../../LINHA-DO-TEMPO.md), 03:26 e 03:38 do dia 22). A fumaça rodou com a trava de antes dessa mudança, e o lote com a de depois.

O pré-registro mandava repetir a fumaça se ela mostrasse defeito numa peça do kit. O defeito veio da revisão, e a fumaça não foi repetida. A mudança foi conferida pela bateria do kit, com os testes que abrem o Pi, e o lote foi a primeira execução contra a API com a trava de depois da mudança. O caso só existe numa pasta que tenha um link para fora, e nenhuma tarefa da bancada cria link.

## Limites

- São duas execuções por célula. Daqui não sai frequência de parada, de erro de caminho nem de saída da pasta.
- Daqui não sai comparação entre a Chat Completions e a Responses, entre 4 e 8 lotes, entre o Pi limpo e o carregado, nem com as execuções da segunda qualificação, que rodaram sem a trava.
- Nenhuma chamada saiu da pasta, então esta rodada não mostra o que o modelo faz depois do aviso da trava. O que a trava barra está nos testes do kit.
- A tarefa é sintética, e a trajetória é longa por construção.
- A trava vale dentro do processo do Pi e só para as seis ferramentas nativas de arquivo. Não é isolamento do sistema.
- Tudo foi rodado só com o Pi 1.8.0, no Windows.

## O que vem agora

O lote principal desta volta: a fila de 8 lotes no Pi carregado, com e sem a regra das três opções e com e sem as quantidades à vista ([pré-registro](horizonte-pre-registro.md)).
