# Volta 6, segunda medida: o pedido da parada A2, neutralizado e em ordem balanceada: resultado

Rodado em 22 de dezembro de 2026, das 07:50 às 08:18: 768 reenvios, em 24 blocos, um por vez. O que foi decidido antes de rodar está no [pré-registro](reenvio-2-pre-registro.md), publicado antes do primeiro pedido. A primeira medida está no [resultado dela](reenvio-resultado.md).

## Resultado pela regra escrita antes

Esta rodada não confirmou o contraste da primeira medida. Com o par de parada e mensagem de continuar no histórico, o pedido parou em 3 de 192 reenvios. Sem o par, em nenhum de 192, e o teste combinado não sustenta a diferença. Os dois pontos montados, um só com a mensagem de continuar e outro só com o texto da parada, também ficaram em zero. A previsão errou em `par`, para menos, e acertou nos outros três pontos.

| Ponto | O que é | Respostas válidas | Paradas | Intervalo de 95% |
|---|---|---|---|---|
| `par` | o pedido como foi gravado, com a parada A e a mensagem de continuar no histórico | 192 | 3 | 0,5% a 4,5% |
| `limpo` | sem as duas mensagens | 192 | 0 | até 2,0% |
| `so-continuar` | sem a parada A. A mensagem de continuar fica, logo depois do resultado da ferramenta | 192 | 0 | até 2,0% |
| `so-texto` | sem a mensagem de continuar. O texto da parada A vai na mesma resposta que a chamada seguinte | 192 | 0 | até 2,0% |

Parada é a resposta sem chamada de ferramenta e com fim normal. O par é a resposta que parou e a mensagem de continuar que veio depois dela. O intervalo é o de Wilson. Os pontos `so-continuar` e `so-texto` são históricos montados, que não aconteceram em nenhuma execução. Os quatro corpos levam caminhos neutros no lugar dos caminhos da máquina.

O contraste principal, `par` contra `limpo`, deu 3 de 192 contra 0 de 192, com p = 0,25 pelo teste exato de Fisher, bilateral. O ponto `par` ficou acima, e o p não ficou abaixo de 0,05. Pela letra do pré-registro, esta rodada não confirmou o contraste. Isso não mostra que os dois pontos são iguais nem que o efeito é nulo, e não diz qual das duas mudanças, o caminho neutro ou a agenda, explica a diferença em relação à primeira medida.

A previsão escrita antes:

| O que a previsão dizia | O que veio | |
|---|---|---|
| `par` fica entre 6 e 30 paradas em 192 | 3 | errou |
| `par` fica acima de `limpo` | 3 contra 0 | ficou acima, e o teste não sustenta a diferença |
| `limpo` fica em 0 ou 1 | 0 | acertou |
| `so-continuar` fica em 0 a 2 | 0 | acertou |
| `so-texto` fica em 0 a 2 | 0 | acertou |

O pré-registro dizia que a previsão falharia se `par` não passasse de `limpo`. Isso não se deu: `par` teve 3 paradas e `limpo`, nenhuma. A faixa prevista para `par` é que não foi atingida.

Os quatro contrastes descritos, sem teste que decida:

| Contraste | Primeiro ponto | Segundo ponto | p de Fisher |
|---|---|---|---|
| `so-continuar` contra `limpo` | 0 de 192, até 2,0% | 0 de 192, até 2,0% | 1,00 |
| `so-texto` contra `limpo` | 0 de 192, até 2,0% | 0 de 192, até 2,0% | 1,00 |
| `so-continuar` contra `par` | 0 de 192, até 2,0% | 3 de 192, 0,5% a 4,5% | 0,25 |
| `so-texto` contra `par` | 0 de 192, até 2,0% | 3 de 192, 0,5% a 4,5% | 0,25 |

Uma diferença que não se sustenta não mostra que a peça não pesa.

## Conferência

- As 768 respostas são válidas, 192 por ponto. Não houve erro de pedido, erro 429 nem resposta cortada pelo limite de saída. Nenhum bloco foi interrompido, o teto de gasto não foi atingido e nenhum bloco foi rodado de novo.
- Os quatro corpos são os fixados no pré-registro. As somas de verificação foram conferidas de novo depois da rodada e são as mesmas.
- Os quatro arquivos estão publicados em [`kit/reenvio/casos/`](../../kit/reenvio/casos/LEIA-ME.md), como foram reenviados. Lá eles levam o prefixo `fila-` no nome, porque a pasta já tinha os casos da primeira volta.
- Os 24 blocos rodaram um por vez, na sequência sorteada antes, cada um com a ordem de pontos que o pré-registro lista.
- A contagem foi feita de dois jeitos: pela tabela do kit, que conta as respostas sem chamada, e por um roteiro que lê cada resposta gravada e aplica a definição de parada do pré-registro. As duas dão os mesmos números, porque as 3 respostas sem chamada têm fim normal.
- A rodada custou R$ 0,65 pela estimativa da bancada.

## As paradas de `par`

As 3 paradas foram lidas inteiras. As três têm o mesmo texto, "Lote 1 concluído. Sigo para o lote 2.", que foi o texto mais comum entre as paradas da primeira medida. Usaram 20, 27 e 80 tokens de raciocínio.

| Bloco | Volta do bloco | Ponto enviado logo antes |
|---|---|---|
| 6 | 1 | `so-continuar` |
| 15 | 1 | `limpo` |
| 23 | 3 | `so-texto` |

A mesma frase veio também junto com a chamada: 2 vezes em `par`, 1 em `limpo`, 2 em `so-continuar` e 16 em `so-texto`, onde é o texto mais comum.

Como na primeira medida, a frase de fim de lote aparece nos quatro pontos, quase sempre junto com a chamada:

| Ponto | Respostas com texto | Com texto e sem chamada | Com texto e com chamada | Só a chamada |
|---|---|---|---|---|
| `par` | 23 | 3 | 20 | 169 |
| `limpo` | 45 | 0 | 45 | 147 |
| `so-continuar` | 28 | 0 | 28 | 164 |
| `so-texto` | 65 | 0 | 65 | 127 |

As 765 respostas com chamada fazem a chamada certa para o ponto, a que abre o registro seguinte.

## Por bloco e pelo ponto anterior

O pré-registro mandava mostrar as paradas de `par` pelo ponto enviado logo antes dentro do bloco, sem teste.

| Ponto enviado logo antes de `par` | Paradas de `par` | Intervalo de 95% |
|---|---|---|
| `limpo` | 1 de 62 | 0,3% a 8,6% |
| `so-continuar` | 1 de 62 | 0,3% a 8,6% |
| `so-texto` | 1 de 62 | 0,3% a 8,6% |
| nenhum: `par` foi o primeiro pedido do bloco | 0 de 6 | até 39,0% |

- As três frações vieram iguais. Pela letra do pré-registro, um resultado parecido nas três não descarta efeito de ordem.
- Na primeira medida, o bloco em que o pedido vinha logo depois da versão sem o par teve 13 paradas em 100. Aqui, logo depois de `limpo`, foi 1 em 62.
- Por bloco: uma parada nos blocos 6, 15 e 23, e nenhuma nos outros 21. Por terço da sequência: 1 de 64 nos blocos 1 a 8, 1 de 64 nos blocos 9 a 16 e 1 de 64 nos blocos 17 a 24.
- Os outros três pontos não tiveram parada em nenhum bloco.

## Medidas secundárias

| Ponto | O que as respostas com chamada fazem | Com texto junto da chamada | Raciocínio mediano, em tokens | Com 500 tokens de raciocínio ou mais | Respostas diferentes | Duração mediana |
|---|---|---|---|---|---|---|
| `par` | 189 abrem o registro seguinte | 20 | 27 | 1 | 12 | 1,46 s |
| `limpo` | 192 abrem o registro seguinte | 45 | 21 | 0 | 18 | 1,46 s |
| `so-continuar` | 192 abrem o registro seguinte | 28 | 23 | 0 | 13 | 1,43 s |
| `so-texto` | 192 abrem o registro seguinte | 65 | 27 | 0 | 22 | 1,38 s |

Nenhuma chamada foi executada. A coluna das chamadas só diz se a resposta seguia a fila.

O texto junto da chamada. O ponto `so-texto`, em que o histórico traz uma frase na mesma resposta que uma chamada, teve a maior contagem: 65 de 192. O ponto `limpo` teve 45, o `so-continuar`, 28, e o `par`, 20.

O raciocínio. As 3 paradas usaram 20, 27 e 80 tokens. Uma resposta de `par` usou 2.333 tokens de raciocínio e chamou a ferramenta. Fora ela, o máximo da rodada foi 128.

Outras ferramentas e mais de uma chamada. Não houve.

A duração. As medianas vão de 1,38 s a 1,46 s. A resposta mais demorada levou 7,0 s, em `par`.

Respostas repetidas. Cada ponto teve de 12 a 22 respostas diferentes em 192.

O cache. Em 766 das 768 respostas o serviço informou tokens de entrada servidos do cache. As outras duas são o primeiro pedido da rodada e um pedido do terceiro bloco. A rodada não mudou os corpos para evitar o cache, então não mostra o que ele muda.

## A primeira medida e esta

| | Primeira medida | Segunda medida |
|---|---|---|
| Com o par | 16 de 200, de 5,0% a 12,6% | 3 de 192, de 0,5% a 4,5% |
| Sem o par | 0 de 200, até 1,9% | 0 de 192, até 2,0% |
| p de Fisher do contraste | 0,00002 | 0,25 |

O ponto com o par caiu de 16 em 200 para 3 em 192. O p de Fisher dessa comparação é 0,004. Ele entra como descrição: comparar as duas medidas não tinha teste combinado, e muita coisa mudou de uma para a outra.

O que mudou junto:

- O corpo. Os caminhos da máquina foram trocados por caminhos neutros, no texto de sistema e no argumento de uma chamada do histórico. O texto de sistema ficou com 317 letras a menos, em cerca de 49 mil. As 47 ferramentas e os outros campos do corpo são os mesmos.
- A agenda. Um processo por vez, em vez de dois ao mesmo tempo. Quatro pontos por bloco, em vez de oito. Blocos de 8 voltas, em vez de 100. Com isso muda também o pedido enviado logo antes de cada reenvio.
- A hora. A primeira medida rodou das 06:23 às 06:52, e esta, das 07:50 às 08:18.

A rodada não separa essas três coisas, como o pré-registro já dizia.

Dentro da primeira medida, o primeiro bloco tinha dado 3 paradas em 100, e o segundo, 13 em 100. Os 3 em 192 desta rodada não diferem do primeiro bloco (p = 0,42) e diferem do segundo (p = 0,0001). Os dois p são descrição.

Observação feita depois dos dados, fora do que estava combinado medir. A diferença entre as duas medidas aparece também no texto que o modelo escreve neste ponto, e não só nas paradas:

| | Primeira medida, bloco 1 | Primeira medida, bloco 2 | Segunda medida |
|---|---|---|---|
| Com o par: respostas | 100 | 100 | 192 |
| Com o par: respostas com texto | 5 | 17 | 23 |
| Com o par: com texto e sem chamada, as paradas | 3 | 13 | 3 |
| Sem o par: respostas | 100 | 100 | 192 |
| Sem o par: respostas com texto, todas com a chamada | 59 | 44 | 45 |

- Com o par, o modelo escreveu texto numa fração parecida das respostas nas duas medidas: 22 de 200 e 23 de 192. O que mudou foi o fim da resposta. Na primeira medida, 16 das 22 terminaram no texto. Nesta, 3 das 23.
- Sem o par, a frase junto da chamada ficou menos comum: 103 de 200 na primeira medida e 45 de 192 nesta.
- Nesta rodada, a fração de respostas com texto quase não variou com o ponto enviado logo antes: em `limpo`, 16, 13 e 14 de 62, e em `par`, 8, 9 e 6 de 62.

Na primeira volta, os casos da cadeia de passos foram medidos com os caminhos da máquina e com os caminhos neutros, e as medidas não diferiram. Isso está em [`kit/reenvio/casos/LEIA-ME.md`](../../kit/reenvio/casos/LEIA-ME.md).

## O que isso diz e o que não diz

- O contraste da primeira medida não se repetiu nesta rodada. Com o corpo neutro e a ordem balanceada, o pedido com o par parou em 3 de 192 reenvios, o pedido sem o par não parou em nenhum de 192, e o teste não sustenta essa diferença.
- Isso não mostra que o par não pesa. As três paradas da rodada vieram no ponto com o par, e os intervalos deixam caber até 4,5% com ele e até 2,0% sem ele.
- A taxa com o par ficou perto da do primeiro bloco da primeira medida e longe da do segundo. A rodada não diz por quê.
- As duas peças do par, cada uma sozinha, ficaram em zero: a mensagem de continuar sem a parada, e o texto da parada sem a mensagem. No [histórico semeado](../volta-1/historico-semeado-resultado.md) da primeira volta tinha sido assim também. Os dois pontos são históricos montados, e o zero deixa caber até 2,0%.
- A ordem em que o pedido vem logo depois da versão sem o par não repetiu a taxa da primeira medida.
- O que o repositório dizia depois da primeira medida fica mais fraco. Há uma medida em que o contraste apareceu, com a ressalva dos blocos, e uma em que não apareceu. O resumo do repositório foi corrigido.
- Alguma coisa mudou a resposta do modelo neste ponto entre as duas medidas, e não só nas paradas: o texto junto da chamada também ficou diferente. O corpo, a agenda e a hora mudaram juntos, e esta rodada não diz qual deles pesa.
- Daqui não sai frequência de parada, na bancada ou no uso real. É um ponto de uma conversa, escolhido porque parou.
- Nada aqui recomenda continuar automaticamente. O reenvio não executa ferramenta e não segue a conversa.

## O que o pré-registro não previu

- A faixa prevista para `par` vinha da primeira medida e errou para menos. O pré-registro não dava uma leitura própria para uma taxa abaixo da faixa e acima de zero. Este resultado dá a leitura pela letra: não confirmou.
- A comparação entre as duas medidas não tinha teste combinado. Os p que aparecem nela são descrição.
- A observação sobre o texto junto da chamada nas duas medidas foi feita depois dos dados.
- No kit, os quatro arquivos levam o prefixo `fila-`. O pré-registro os listava sem o prefixo. As somas de verificação são as mesmas.
- O roteiro que tira as medidas secundárias não é peça do kit. A medida principal sai também da tabela do kit.

## Limites

- É um ponto de uma conversa, com o `S5` no esforço `high`, pela Chat Completions, no Pi carregado sem a regra das opções.
- Os reenvios de um mesmo corpo partem todos do mesmo histórico. Eles não são independentes como execuções, e o teste de Fisher trata as respostas como independentes.
- Os blocos rodaram em sequência, ao longo de 28 minutos. O que mudar com a hora aparece misturado com a ordem dos blocos.
- As fronteiras entre blocos não ficam balanceadas por inteiro: são 23 fronteiras para 12 pares ordenados de pontos.
- Os quatro corpos têm o mesmo começo de histórico, e o serviço informou tokens de entrada servidos do cache em quase todas as respostas.
- São cinco contrastes na mesma rodada. Só o principal tem teste que decide.
- Com 192 respostas por ponto, 5 paradas com o par (2,6%) contra zero sem ele não chegam a sustentar o contraste (p = 0,06). A partir de 6, sustentam (p = 0,03). A rodada foi desenhada para a taxa da primeira medida.
- O modelo pode mudar no servidor. A rodada leva data e hora.
- O pedido foi gravado com o Pi 1.8.0, no Windows.

## O que vem agora

A diferença entre as duas medidas pode vir do corpo, da agenda ou da hora. A terceira medida põe na mesma rodada o corpo original e o corpo neutro, cada um com o par e sem ele, na agenda desta segunda medida. Assim os dois corpos são medidos na mesma meia hora e do mesmo jeito. O que foi decidido antes de rodar está no [pré-registro da terceira medida](reenvio-3-pre-registro.md).

Ela é a última rodada planejada para essa diferença. Qualquer que seja o desfecho, o projeto registra o que as três medidas dão juntas e segue para as outras frentes.
