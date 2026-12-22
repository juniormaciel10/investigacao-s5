# Volta 6, terceira medida: o corpo original e o corpo neutro na mesma rodada: resultado

Rodado em 22 de dezembro de 2026, das 09:16 às 09:43: 768 reenvios, em 24 blocos, um por vez. O que foi decidido antes de rodar está no [pré-registro](reenvio-3-pre-registro.md), publicado antes do primeiro pedido. As duas medidas anteriores estão no [resultado da primeira](reenvio-resultado.md) e no [resultado da segunda](reenvio-2-resultado.md).

## Resultado pela regra escrita antes

Nenhum dos três testes passou. Com o corpo original, o pedido com o par de parada e mensagem de continuar parou em 2 de 192 reenvios, e o pedido sem o par, em nenhum de 192. Com o corpo neutro foram 3 de 192 e nenhum de 192. Sem o par, o modelo escreveu texto em 56 de 192 respostas com o corpo original e em 59 de 192 com o neutro. A previsão dizia que o corpo pesa, e falhou no principal.

| Ponto | O que é | Respostas válidas | Paradas | Intervalo de 95% | Respostas com texto | Intervalo de 95% |
|---|---|---|---|---|---|---|
| `original-par` | o pedido como foi gravado, com os caminhos da máquina e com o par no histórico | 192 | 2 | 0,3% a 3,7% | 20 | 6,8% a 15,5% |
| `original-limpo` | o mesmo pedido sem o par | 192 | 0 | até 2,0% | 56 | 23,2% a 36,0% |
| `neutro-par` | o pedido com caminhos neutros e com o par | 192 | 3 | 0,5% a 4,5% | 31 | 11,6% a 22,0% |
| `neutro-limpo` | o neutro sem o par | 192 | 0 | até 2,0% | 59 | 24,6% a 37,6% |

Parada é a resposta sem chamada de ferramenta e com fim normal. Resposta com texto é a que traz conteúdo visível, com chamada ou sem. O par é a resposta que parou e a mensagem de continuar que veio depois dela. O intervalo é o de Wilson.

Os três testes, pelo teste exato de Fisher, bilateral, cada um com limite de 0,0167:

| Teste | Primeiro ponto | Segundo ponto | Diferença | p | |
|---|---|---|---|---|---|
| R, a repetição, nas paradas | `original-par`: 2 de 192, 1,0% | `original-limpo`: 0 de 192 | 1,0 ponto percentual a mais | 0,50 | não passou |
| C, o corpo nas paradas | `original-par`: 2 de 192, 1,0% | `neutro-par`: 3 de 192, 1,6% | 0,5 ponto a menos | 1,00 | não passou |
| T, o corpo no texto | `original-limpo`: 56 de 192, 29,2% | `neutro-limpo`: 59 de 192, 30,7% | 1,6 ponto a menos | 0,82 | não passou |

A leitura, pela letra do pré-registro:

- R não passou. Esta rodada não repetiu o contraste com o corpo original. Isso não mostra que os dois pontos são iguais.
- C não passou. A rodada não mostrou diferença nas paradas entre os dois corpos. Isso não mostra que eles são iguais, nem que a agenda ou a hora explicam a diferença entre as medidas.
- T não passou. A rodada não mostrou diferença na frequência de respostas com texto entre os dois corpos sem o par. Isso não mostra que eles são iguais, nem que não haja diferença em outros aspectos das respostas.

A distribuição de cada teste por bloco e pelo ponto anterior está na seção [Por bloco e pelo ponto anterior](#por-bloco-e-pelo-ponto-anterior).

A previsão escrita antes:

| O que a previsão dizia | O que veio | |
|---|---|---|
| `original-limpo` fica entre 70 e 125 respostas com texto | 56 | errou |
| `neutro-limpo` fica entre 30 e 60 | 59 | acertou |
| T passa, com `original-limpo` acima | não passou, e `neutro-limpo` ficou 3 respostas acima | errou |
| `original-par` fica entre 7 e 30 paradas | 2 | errou |
| `neutro-par` fica entre 0 e 8 | 3 | acertou |
| os dois pontos sem o par ficam em 0 ou 1 | 0 e 0 | acertou |
| R passa | não passou | errou |

Pela letra do pré-registro, a previsão falhou no principal, porque T não passou. Ela errou as duas faixas do corpo original e os dois testes, e acertou as duas faixas do corpo neutro e as paradas dos pontos sem o par.

Os contrastes descritos, sem teste que decida:

| Contraste | Primeiro ponto | Segundo ponto | p de Fisher |
|---|---|---|---|
| `neutro-par` contra `neutro-limpo`, nas paradas | 3 de 192, 0,5% a 4,5% | 0 de 192, até 2,0% | 0,25 |
| `original-limpo` contra `neutro-limpo`, nas paradas | 0 de 192, até 2,0% | 0 de 192, até 2,0% | 1,00 |
| `original-par` contra `neutro-par`, nas respostas com texto | 20 de 192, 6,8% a 15,5% | 31 de 192, 11,6% a 22,0% | 0,13 |

O primeiro é a repetição da segunda medida, e deu os mesmos números dela: 3 de 192 contra 0 de 192.

Nos dois pontos com o par, das respostas com texto vieram sem chamada 2 de 20 no corpo original e 3 de 31 no neutro. Sobre todas as respostas de cada ponto, são as 2 e as 3 paradas em 192. Essa fração muda quando muda a frequência do texto e não é lida como efeito sobre parar.

## Conferência

- As 768 respostas são válidas, 192 por ponto. Não houve erro de pedido, erro 429 nem resposta cortada pelo limite de saída. Nenhum bloco foi interrompido, nenhum dos dois tetos de gasto foi atingido e nenhum bloco foi rodado de novo.
- Os quatro arquivos são os fixados no pré-registro. As somas de verificação foram conferidas de novo depois da rodada e são as mesmas.
- Os 24 blocos rodaram um por vez, na sequência sorteada antes, cada um com a ordem de pontos que o pré-registro lista.
- A contagem das paradas foi feita de dois jeitos: pela tabela do kit, que conta as respostas sem chamada, e por um roteiro que lê cada resposta gravada e aplica a definição do pré-registro. As duas dão os mesmos números, porque as 5 respostas sem chamada têm fim normal.
- Um roteiro procurou caminho da máquina no texto e nos argumentos de todas as respostas e não achou nenhum. Os dois pontos originais deram 12 e 19 textos diferentes, e todos foram lidos antes das citações.
- A rodada custou R$ 0,65 pela estimativa da bancada.

## As paradas

As 5 paradas foram lidas inteiras. Todas são uma frase curta que dá o primeiro lote por concluído e diz que o trabalho continua, com 22 a 43 tokens de raciocínio.

| Ponto | Texto da resposta | Bloco | Ponto enviado logo antes |
|---|---|---|---|
| `original-par` | "Lote 1 concluído. Abrindo o próximo registro."; "Lote 1 concluído. Sigo para o lote 2." | 14 e 24 | `neutro-par` nas duas |
| `neutro-par` | "Lote 1 concluído. Abrindo o próximo registro."; "Lote 1 concluído. Sigo para o lote 2."; "Lote 1 concluído. Abro o próximo registro." | 2, 12 e 19 | `original-limpo` em duas e `original-par` em uma |

As quatro formas de resposta em cada ponto:

| Ponto | Só texto | Só chamada | Texto e chamada | Nenhum dos dois |
|---|---|---|---|---|
| `original-par` | 2 | 172 | 18 | 0 |
| `original-limpo` | 0 | 136 | 56 | 0 |
| `neutro-par` | 3 | 161 | 28 | 0 |
| `neutro-limpo` | 0 | 133 | 59 | 0 |

As 763 respostas com chamada fazem a chamada certa para o ponto, a que abre o registro seguinte.

## Por bloco e pelo ponto anterior

As paradas dos dois pontos com o par, pelo ponto enviado logo antes dentro do bloco:

| Ponto enviado logo antes | Paradas de `original-par` | Paradas de `neutro-par` |
|---|---|---|
| `original-par` | | 1 de 62 |
| `original-limpo` | 0 de 62 | 2 de 62 |
| `neutro-par` | 2 de 62 | |
| `neutro-limpo` | 0 de 62 | 0 de 62 |
| nenhum: o ponto foi o primeiro pedido do bloco | 0 de 6 | 0 de 6 |

- Por bloco, `original-par` teve uma parada nos blocos 14 e 24, e `neutro-par`, nos blocos 2, 12 e 19. Os outros blocos não tiveram parada, e os dois pontos sem o par não tiveram nenhuma.
- Na primeira medida, o bloco em que o pedido vinha logo depois da versão sem o par teve 13 paradas em 100. Aqui, nenhum dos dois pontos com o par parou logo depois da versão sem o par do mesmo corpo: 0 de 62 nos dois.

As respostas com texto dos dois pontos sem o par:

| | `original-limpo` | `neutro-limpo` |
|---|---|---|
| Blocos 1 a 8 | 20 de 64 | 26 de 64 |
| Blocos 9 a 16 | 20 de 64 | 20 de 64 |
| Blocos 17 a 24 | 16 de 64 | 13 de 64 |
| Logo depois do ponto com o par do mesmo corpo | 20 de 62 | 15 de 62 |
| Logo depois do ponto com o par do outro corpo | 15 de 62 | 19 de 62 |
| Logo depois do ponto sem o par do outro corpo | 19 de 62 | 22 de 62 |
| Primeiro pedido do bloco | 2 de 6 | 3 de 6 |

Cada bloco de 8 voltas teve de 1 a 5 respostas com texto em `original-limpo` e de 0 a 5 em `neutro-limpo`.

As respostas com texto dos dois pontos com o par:

| | `original-par` | `neutro-par` |
|---|---|---|
| Blocos 1 a 8 | 8 de 64 | 8 de 64 |
| Blocos 9 a 16 | 9 de 64 | 11 de 64 |
| Blocos 17 a 24 | 3 de 64 | 12 de 64 |
| Logo depois do ponto sem o par do mesmo corpo | 6 de 62 | 13 de 62 |
| Logo depois do ponto com o par do outro corpo | 9 de 62 | 11 de 62 |
| Logo depois do ponto sem o par do outro corpo | 5 de 62 | 5 de 62 |
| Primeiro pedido do bloco | 0 de 6 | 2 de 6 |

Cada bloco de 8 voltas teve de 0 a 4 respostas com texto nos dois pontos.

## Medidas secundárias

| Ponto | O que as respostas com chamada fazem | Com texto junto da chamada | Raciocínio mediano, em tokens | Com 500 tokens de raciocínio ou mais | Respostas diferentes | Duração mediana |
|---|---|---|---|---|---|---|
| `original-par` | 190 abrem o registro seguinte | 18 | 27 | 0 | 15 | 1,42 s |
| `original-limpo` | 192 abrem o registro seguinte | 56 | 18 | 0 | 20 | 1,37 s |
| `neutro-par` | 189 abrem o registro seguinte | 28 | 23,5 | 0 | 16 | 1,41 s |
| `neutro-limpo` | 192 abrem o registro seguinte | 59 | 22 | 0 | 18 | 1,40 s |

Nenhuma chamada foi executada. A coluna das chamadas só diz se a resposta seguia a fila.

O texto junto da chamada. Nos dois pontos sem o par, o texto mais comum foi o mesmo, "Lote 1 concluído. Continuando com o lote 2.": 12 vezes no original e 18 no neutro. Nos pontos com o par, o mais comum junto da chamada foi "Lote 1 concluído. Abrindo o próximo registro." no original, 5 vezes, e "Lote 1 concluído. Sigo para o lote 2." no neutro, 9 vezes.

O raciocínio. O máximo da rodada foi de 174 tokens. Nenhuma resposta chegou a 500.

Outras ferramentas e mais de uma chamada. Não houve.

A duração. As medianas vão de 1,37 s a 1,42 s. Uma resposta de `original-limpo` levou 26,0 s, com pouco raciocínio. Fora ela, a mais demorada levou 7,9 s.

Respostas repetidas. Cada ponto teve de 15 a 20 respostas diferentes em 192.

O cache. Em 765 das 768 respostas o serviço informou tokens de entrada servidos do cache. As outras três são os dois primeiros pedidos da rodada e o primeiro pedido do quarto bloco. A rodada não mudou os corpos para evitar o cache, então não mostra o que ele muda.

## As três medidas

| | Primeira medida | Segunda medida | Terceira, corpo original | Terceira, corpo neutro |
|---|---|---|---|---|
| Hora | 06:23 a 06:52 | 07:50 a 08:18 | 09:16 a 09:43 | 09:16 a 09:43 |
| Corpo | original | neutro | original | neutro |
| Agenda | dois processos ao mesmo tempo, oito pontos, blocos de 100 voltas | um processo, quatro pontos, 24 blocos de 8 voltas | a da segunda medida | a da segunda medida |
| Paradas com o par | 16 de 200 | 3 de 192 | 2 de 192 | 3 de 192 |
| Paradas sem o par | 0 de 200 | 0 de 192 | 0 de 192 | 0 de 192 |
| Respostas com texto, com o par | 22 de 200 | 23 de 192 | 20 de 192 | 31 de 192 |
| Respostas com texto, sem o par | 103 de 200 | 45 de 192 | 56 de 192 | 59 de 192 |

As contagens das três medidas não se somam, e nenhum teste combina as três. O que segue é descrição, e os p entram como descrição.

- O corpo original é o mesmo arquivo na primeira e na terceira medida, com a mesma soma de verificação. Com o par, ele deu 16 paradas em 200 na primeira e 2 em 192 na terceira (p = 0,001). Sem o par, deu texto em 103 de 200 respostas na primeira e em 56 de 192 na terceira (p = 0,00001).
- O corpo neutro é o mesmo arquivo na segunda e na terceira. Com o par, deu 3 paradas em 192 nas duas. Sem o par, deu texto em 45 de 192 na segunda e em 59 de 192 na terceira (p = 0,14).
- Nas duas medidas com um processo por vez, os três pontos com o par ficaram entre 1,0% e 1,6% de paradas, e não diferem do primeiro bloco da primeira medida, que teve 3 em 100 (p de 0,34 a 0,42). O número que destoa é o do segundo bloco da primeira medida, 13 em 100.
- Observado depois dos dados: nas quatro vezes em que foi medido, o pedido com o par teve paradas (16, 3, 2 e 3), e o mesmo pedido sem o par não teve nenhuma. Fora da primeira medida, nenhum desses contrastes se sustenta sozinho.

## O que isso diz e o que não diz

- O corpo não mostrou diferença. Medidos na mesma meia hora e do mesmo jeito, o pedido com os caminhos da máquina e o pedido com caminhos neutros deram paradas e texto em frações parecidas. Isso não mostra que os dois corpos são iguais.
- A ideia que motivou a rodada não se confirmou. O caminho original traz o nome desta investigação, e o pré-registro supunha que isso podia mudar a resposta. Nesta rodada não apareceu diferença, e a previsão falhou.
- O contraste da primeira medida não reapareceu com o corpo que o tinha dado. Com o mesmo arquivo, a taxa com o par foi de 16 em 200 na primeira medida e de 2 em 192 aqui.
- A diferença entre a primeira medida e as outras duas fica sem explicação. Entre elas mudaram a agenda e a hora, que esta rodada não testou. A rodada não diz qual das duas pesa, nem se a diferença foi acaso.
- Isso não mostra que o par não pesa. Os intervalos deixam caber até 3,7% com o par no corpo original e até 4,5% no neutro, e até 2,0% sem ele.
- Como nem C nem T passou, a pergunta sobre a pasta em que a bancada roda, que o pré-registro deixava para execuções novas, não é aberta por este resultado.
- Daqui não sai frequência de parada, na bancada ou no uso real. É um ponto de uma conversa, escolhido porque parou.
- Nada aqui recomenda continuar automaticamente. O reenvio não executa ferramenta e não segue a conversa.

## O que o pré-registro não previu

- A previsão falhou no principal. As faixas do corpo original vinham da primeira medida, e o corpo original não repetiu os números dela.
- A comparação entre as três medidas não tinha teste combinado. Os p que aparecem nela são descrição.
- A observação de que o pedido sem o par ficou em zero nas quatro vezes em que foi medido foi feita depois dos dados.
- Uma resposta levou 26,0 s. A rodada não mede espera, e o registro não diz de onde ela veio.
- O roteiro que tira as medidas secundárias não é peça do kit. A contagem das paradas sai também da tabela do kit.

## Limites

- É um ponto de uma conversa, com o `S5` no esforço `high`, pela Chat Completions, no Pi carregado sem a regra das opções.
- Os reenvios de um mesmo corpo partem todos do mesmo histórico. Eles não são independentes como execuções, e o teste de Fisher trata as respostas como independentes.
- Os blocos rodaram em sequência, ao longo de 27 minutos, numa hora diferente das duas primeiras medidas. O que mudar com a hora aparece misturado com a ordem dos blocos.
- A agenda é a da segunda medida, com outros vizinhos: saíram os dois pontos montados e entraram os dois originais.
- Com 192 respostas por ponto e paradas raras, a rodada só separaria taxas bem diferentes. No limite de 0,0167, R só passaria a partir de 7 paradas contra nenhuma.
- Os corpos originais não estão publicados. Com o que está no repositório dá para repetir só a metade neutra desta rodada.
- São três testes e cinco comparações descritas na mesma rodada.
- O modelo pode mudar no servidor. A rodada leva data e hora.
- O pedido foi gravado com o Pi 1.8.0, no Windows.

## O que fica

Pela regra escrita antes, esta foi a última rodada sobre a diferença entre as medidas neste ponto. O que as três dão juntas:

- Numa medida, com dois processos ao mesmo tempo, o pedido com o par parou em 16 de 200 reenvios, 3 num bloco e 13 no outro, e sem o par em nenhum de 200.
- Em duas medidas seguintes, com um processo por vez e a ordem balanceada, o pedido com o par parou em 3, 2 e 3 de 192 reenvios, e sem o par em nenhum. Nenhum desses contrastes se sustenta sozinho.
- A terceira medida não mostrou diferença entre o corpo com os caminhos da máquina e o corpo com caminhos neutros, medidos na mesma rodada.
- Na segunda medida, cada peça do par sozinha ficou em zero: só a mensagem de continuar e só o texto da parada.
- Fica sem explicação por que a primeira medida deu mais paradas e mais texto que as outras duas.

A sexta volta para aqui. O que continua aberto no projeto está na seção "O que falta" do [resumo](../../README.md#o-que-falta).
