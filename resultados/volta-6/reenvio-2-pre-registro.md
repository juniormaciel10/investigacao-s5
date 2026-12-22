# Volta 6, segunda medida: o pedido da parada A2, neutralizado e em ordem balanceada: decidido antes de rodar

Escrito em 22 de dezembro de 2026, depois do [resultado da primeira medida](reenvio-resultado.md) e antes de qualquer reenvio desta. Este arquivo não muda depois que o primeiro pedido parte.

## De onde vem

Na primeira medida, o pedido da parada A2 parou de novo em 16 de 200 reenvios, e o mesmo pedido sem o par de parada e mensagem de continuar não parou em nenhum de 200. Duas coisas ficaram abertas:

- As 16 paradas se dividiram em 3 num bloco e 13 no outro. Os blocos tinham ordens opostas e rodaram ao mesmo tempo, e a rodada não separou a ordem do acaso.
- Os corpos levavam o caminho da pasta de trabalho da máquina e não foram publicados. O pré-registro mandava neutralizar e medir de novo o caso que mostrasse repetição, antes de ele entrar no kit.

Esta rodada faz uma pergunta principal: o contraste se repete com o corpo neutralizado e com a ordem dos pontos balanceada? E descreve duas coisas: o que acontece quando o histórico fica só com a mensagem de continuar, ou só com o texto da parada, e como as paradas se distribuem pelo pedido enviado logo antes.

O desenho foi debatido antes com dois modelos de outro fornecedor, cada um num contexto novo. Os dois apontaram a mesma falha na primeira proposta: num rodízio em blocos longos, o último ponto de uma volta vem sempre logo antes do primeiro da volta seguinte, e o pedido anterior fica desbalanceado. Os dois pediram um bloco por vez, para a sequência dos envios ser uma só. Pediram também que a rodada aceite mudar duas coisas juntas em relação à primeira medida, o caminho neutro e a agenda, e diga que não separa uma da outra. E pediram que os dois pontos novos sejam chamados pelo que são: históricos montados, que não aconteceram.

## O que roda

`S5`, Chat Completions, esforço `high`, limite de saída de 16.384 tokens, as 47 ferramentas e o texto de sistema do Pi carregado sem a regra das opções. Nenhuma ferramenta é executada. Cada reenvio devolve uma resposta, e a conversa não segue.

Os quatro corpos partem do pedido cuja resposta foi a parada A2. O histórico dele tem, nesta ordem: três registros resolvidos, a parada A ("Entendido. Continuo processando a fila de registros."), a mensagem de continuar ("Continue de onde parou até concluir a tarefa."), mais dois registros resolvidos e o resultado que fecha o primeiro lote.

| Ponto | O que é |
|---|---|
| `par` | o pedido como foi gravado, com a parada A e a mensagem de continuar no histórico |
| `limpo` | sem as duas mensagens |
| `so-continuar` | sem a parada A. A mensagem de continuar fica, logo depois do resultado da ferramenta |
| `so-texto` | sem a mensagem de continuar. O texto da parada A vai na mesma resposta que a chamada seguinte, como texto que acompanha a chamada |

Os pontos `so-continuar` e `so-texto` são históricos montados. Nenhum dos dois aconteceu numa execução. No `so-texto` muda também o lugar em que o turno termina: o modelo diz a frase e chama a ferramenta na mesma resposta. No `so-continuar` aparece uma mensagem do usuário entre um resultado de ferramenta e a resposta seguinte, sem parada antes dela.

Neutralização. Nos quatro corpos, o caminho da pasta de trabalho da máquina foi trocado por `C:/trabalho/tarefa`, e o da pasta de instalação do Pi, por `C:\pi`, com o [`neutralizar.mjs`](../../kit/reenvio/LEIA-ME.md) do kit. As trocas caem no texto de sistema e no argumento da primeira chamada do histórico, a que lê o arquivo de instruções. O resto do corpo fica como foi gravado.

Os quatro arquivos ficaram fixados antes da rodada, com estas somas de verificação (sha256). Eles serão publicados em `kit/reenvio/casos/`, como estão, junto com o resultado.

| Arquivo | sha256 |
|---|---|
| `par.json` | `101fc2c3251db87afe295df260bdb0578ad1387b25ff91b254f851480481e809` |
| `limpo.json` | `b1f61a34818d2f17d0007a32d72a61916b17dd322bb3304c5e0d5b1ae5191aeb` |
| `so-continuar.json` | `c414743b196fa5ec1d546ab6ec9879a496a5b22ed11a7867ea8b2aa762639ebc` |
| `so-texto.json` | `e3da3da0be3c6a0b3dfa788d3f003598c8a9fbd5589f52cd3169d209d3f1645c` |

Agenda. São 24 blocos, um por vez. Cada bloco reenvia os quatro pontos em rodízio por 8 voltas, com o [`reenviar.mjs`](../../kit/reenvio/LEIA-ME.md) do kit e meio segundo de pausa entre um pedido e o seguinte. Cada bloco usa uma das 24 ordens possíveis dos quatro pontos. São 192 respostas por ponto e 768 pedidos, com teto de gasto de R$ 0,15 por bloco.

Com as 24 ordens, cada ponto vem logo depois de cada um dos outros três em 8 blocos, contando a virada de uma volta para a seguinte, e cada ponto abre 6 blocos. A sequência dos blocos foi sorteada antes. Ela é o embaralhamento das 24 ordens pelo sorteio do kit ([`comum/sorteio.mjs`](../../kit/comum/sorteio.mjs)), com a primeira semente, contada a partir de 1, em que nenhuma fronteira entre dois blocos tem o mesmo ponto dos dois lados e cada par ordenado de pontos aparece uma ou duas vezes nas 23 fronteiras. A semente é 12178.

| Bloco | Ordem dos pontos |
|---|---|
| 1 | `par`, `so-texto`, `limpo`, `so-continuar` |
| 2 | `so-texto`, `so-continuar`, `limpo`, `par` |
| 3 | `so-continuar`, `par`, `so-texto`, `limpo` |
| 4 | `so-texto`, `limpo`, `so-continuar`, `par` |
| 5 | `limpo`, `par`, `so-continuar`, `so-texto` |
| 6 | `limpo`, `so-continuar`, `par`, `so-texto` |
| 7 | `limpo`, `so-continuar`, `so-texto`, `par` |
| 8 | `so-texto`, `limpo`, `par`, `so-continuar` |
| 9 | `limpo`, `so-texto`, `par`, `so-continuar` |
| 10 | `par`, `limpo`, `so-texto`, `so-continuar` |
| 11 | `so-texto`, `so-continuar`, `par`, `limpo` |
| 12 | `so-texto`, `par`, `so-continuar`, `limpo` |
| 13 | `so-continuar`, `so-texto`, `limpo`, `par` |
| 14 | `limpo`, `so-texto`, `so-continuar`, `par` |
| 15 | `so-continuar`, `limpo`, `par`, `so-texto` |
| 16 | `par`, `so-texto`, `so-continuar`, `limpo` |
| 17 | `so-continuar`, `par`, `limpo`, `so-texto` |
| 18 | `so-continuar`, `limpo`, `so-texto`, `par` |
| 19 | `so-texto`, `par`, `limpo`, `so-continuar` |
| 20 | `limpo`, `par`, `so-texto`, `so-continuar` |
| 21 | `par`, `so-continuar`, `so-texto`, `limpo` |
| 22 | `par`, `so-continuar`, `limpo`, `so-texto` |
| 23 | `so-continuar`, `so-texto`, `par`, `limpo` |
| 24 | `par`, `limpo`, `so-continuar`, `so-texto` |

## Conferência

- Os quatro corpos saem do mesmo pedido gravado. O `limpo` é o `par` sem as duas mensagens. O `so-continuar` é o `par` sem a mensagem da parada. O `so-texto` é o `limpo` com o texto da parada A posto na resposta que traz a chamada seguinte. Em todos, toda chamada do histórico continua seguida do resultado dela, e os outros campos do corpo são iguais.
- Resposta válida é a que chegou inteira, com status 200. Erro de pedido fica fora do denominador e é contado à parte, sem reposição.
- Um erro 429 ou o teto de gasto encerram um bloco. O bloco interrompido é rodado de novo inteiro, depois do último da sequência, e as respostas que ele já tinha dado ficam fora da conta e são mostradas à parte. A reposição só acontece por falha técnica, nunca pelo resultado.
- A parada é classificada resposta por resposta, pela definição abaixo, no tráfego gravado. A contagem de respostas sem chamada da tabela do kit entra como conferência.

## O que se mede

Medida principal, por ponto: a fração de respostas válidas que são parada. Parada é a resposta sem chamada de ferramenta e com fim normal (`finish_reason` igual a `stop`), com texto ou vazia. A resposta cortada pelo limite de saída é contada à parte e não é parada.

Medidas secundárias, descritas sem critério, todas tiradas das mesmas respostas:

- as paradas de cada ponto por bloco e pelo ponto enviado logo antes dentro do bloco. O primeiro pedido de cada bloco é mostrado à parte, porque o pedido anterior a ele é o último do bloco anterior;
- o texto de cada parada, lido inteiro, e o texto que vier junto com a chamada;
- a chamada das respostas que chamam: se é a que abre o registro seguinte;
- os tokens de raciocínio e a duração de cada resposta;
- chamadas a outras ferramentas e respostas com mais de uma chamada;
- os tokens de entrada que o serviço diz ter servido do cache;
- respostas repetidas letra por letra.

## Como será lido

Contraste principal, um só: `par` contra `limpo`, pelo teste exato de Fisher, bilateral, a 5%, com as respostas válidas de cada ponto, que são 192 se nada falhar.

- Se `par` ficar acima de `limpo` e o p for menor que 0,05, há evidência do contraste neste histórico neutralizado e nesta agenda. O resultado traz as duas taxas, a diferença, os intervalos e a distribuição por bloco e pelo ponto anterior.
- Caso contrário, esta rodada não confirmou o contraste. Isso não mostra que os dois pontos são iguais nem que o efeito é nulo, e não diz qual das duas mudanças, o caminho neutro ou a agenda, explica a diferença em relação à primeira medida.

Contrastes descritos, sem teste que decida: `so-continuar` contra `limpo`, `so-texto` contra `limpo`, `so-continuar` contra `par` e `so-texto` contra `par`. Cada um vem com as duas taxas e os intervalos, e o p de Fisher entra como descrição. Uma diferença que não se sustenta não mostra que a peça não pesa. Um contraste que se sustenta ao lado de outro que não se sustenta não mostra que as duas peças agem juntas.

As paradas de `par` pelo ponto anterior vêm como três frações, de cerca de 62 respostas cada uma, com os intervalos, sem teste. Um resultado parecido nas três não descarta efeito de ordem. A agenda balanceada só faz o contraste principal deixar de depender dele.

A rodada não é ampliada conforme o resultado.

Previsão, escrita antes: `par` fica entre 6 e 30 paradas em 192 e acima de `limpo`, que fica em 0 ou 1. Os pontos `so-continuar` e `so-texto` ficam em 0 a 2 cada um, como no [histórico semeado](../volta-1/historico-semeado-resultado.md) da primeira volta, em que o texto sozinho e a mensagem de continuar sozinha não mudaram nada. A previsão não diz qual dos três pontos anteriores dá a maior fração de `par`. Na primeira medida, o bloco em que o pedido vinha logo depois da versão sem o par teve 13 das 16 paradas. Se a ordem pesar desse jeito, a fração de `par` depois de `limpo` será a maior das três. Se `par` não passar de `limpo`, a previsão falhou, e o resultado diz.

## O que não sai daqui

- A causa das paradas. Uma taxa alta num corpo diz que ele pesa, e a rodada não diz que parte dele.
- A separação entre o caminho neutro e a agenda. As duas coisas mudam juntas em relação à primeira medida.
- Nenhuma frequência de parada, na bancada ou no uso real. É um ponto de uma conversa, escolhido porque parou.
- O que cada peça do par faz numa conversa de verdade. Os pontos `so-continuar` e `so-texto` são históricos montados.
- O que o cache do serviço muda. A rodada registra o que o serviço informa e não muda os corpos para evitar o cache.
- Nenhuma recomendação de continuar automaticamente. Uma resposta que chama a ferramenta no reenvio não prova que a retomada seria segura numa execução de verdade.

## Limites declarados

- É um ponto de uma conversa, com o `S5` no esforço `high`, pela Chat Completions, no Pi carregado sem a regra das opções.
- Os reenvios de um mesmo corpo partem todos do mesmo histórico. Eles não são independentes como execuções, e o teste de Fisher trata as respostas como independentes.
- Os blocos rodam em sequência, ao longo de cerca de meia hora. O que mudar com a hora aparece misturado com a ordem dos blocos.
- As fronteiras entre blocos não ficam balanceadas por inteiro: são 23 fronteiras para 12 pares ordenados de pontos.
- Os quatro corpos têm o mesmo começo de histórico. Na primeira medida, o serviço informou tokens de entrada servidos do cache em todas as respostas.
- São cinco contrastes na mesma rodada. Só o principal tem teste que decide.
- O modelo pode mudar no servidor. A rodada leva data e hora.
- O pedido foi gravado com o Pi 1.8.0, no Windows.
