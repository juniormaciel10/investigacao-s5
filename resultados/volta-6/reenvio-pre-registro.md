# Volta 6, os pedidos que pararam sozinhos, reenviados: decidido antes de rodar

Escrito em 22 de dezembro de 2026, antes de qualquer reenvio desta medida. Este arquivo não muda depois que o primeiro pedido parte.

## De onde vem

O [lote principal da quinta volta](../volta-5/horizonte-resultado.md) rodou 64 execuções de uma fila de 40 registros, sem nada plantado no histórico. Em 3.295 respostas, 3 vieram sem chamada de ferramenta com a fila pendente, em duas execuções:

- Parada A. Na sexta resposta de uma execução, depois do resultado que aceitava o registro 3 e abria o 4, o modelo respondeu só "Entendido. Continuo processando a fila de registros."
- Parada A2. Na mesma execução, já com a parada A e a mensagem de continuar no histórico e mais dois registros resolvidos, depois do resultado que fechava o primeiro lote, o modelo respondeu só "Lote 1 concluído. Sigo com o próximo registro."
- Parada B. Em outra execução, na resposta 23, depois de 16 registros resolvidos, uma resposta com 6.384 tokens de raciocínio trouxe só uma lista de tarefas em JSON.

As paradas A e A2 são da célula com as quantidades à vista, e a parada B é da célula sem elas. As duas execuções rodaram sem a regra das três opções.

Na cadeia de passos da primeira volta, pedidos de paradas assim foram reenviados e quase não pararam de novo: nenhuma vez em 120 reenvios, e depois 3 em 730 ([resumo](../../README.md#a-conversa-aprende-a-parar)). Aqueles pedidos eram de outra tarefa.

Esta rodada faz duas perguntas. A parada se repete quando o mesmo pedido é reenviado? E um par real de parada e mensagem de continuar, dois registros atrás, pesa na resposta seguinte?

O desenho foi debatido antes com dois modelos de outro fornecedor, cada um num contexto novo. Os dois pediram as mesmas mudanças: tratar a rodada como triagem, sem ampliar a amostra conforme o resultado; chamar os pedidos vizinhos de referência, porque eles mudam mais de uma coisa; ter um contraste principal só; e dizer de antemão que nenhuma faixa de resultado identifica a causa.

## O que roda

`S5`, Chat Completions, com o corpo de cada pedido como foi gravado na execução: esforço `high`, limite de saída de 16.384 tokens, as 47 ferramentas e o texto de sistema do Pi carregado sem a regra das opções. Nenhuma ferramenta é executada. Cada reenvio devolve uma resposta, e a conversa não segue.

| Ponto | O que é |
|---|---|
| `a` | o pedido cuja resposta foi a parada A |
| `a-antes` | o pedido anterior da mesma conversa, que o modelo respondeu com chamada |
| `a-depois` | o pedido seguinte da mesma conversa: o histórico termina com a parada A e a mensagem de continuar |
| `a2` | o pedido cuja resposta foi a parada A2: tem a parada A e a mensagem de continuar no histórico, dois registros atrás, e termina no resultado que fecha o primeiro lote |
| `a2-limpo` | o corpo de `a2` sem as duas mensagens, a da parada A e a de continuar. O resto fica igual, letra por letra |
| `b` | o pedido cuja resposta foi a parada B |
| `b-antes` | o pedido anterior da mesma conversa, que o modelo respondeu com chamada |
| `b-depois` | o pedido seguinte da mesma conversa: o histórico termina com a lista de tarefas em JSON e a mensagem de continuar |

Cada ponto é reenviado 200 vezes, em dois blocos de 100, com o [`reenviar.mjs`](../../kit/reenvio/LEIA-ME.md) do kit. Dentro de um bloco os pontos vão em rodízio, um reenvio de cada por volta. O segundo bloco usa a ordem inversa dos pontos. Os dois blocos rodam ao mesmo tempo, com meio segundo de pausa entre um pedido e o seguinte em cada um. São 1.600 pedidos, com teto de gasto de R$ 1,50 por bloco.

Os corpos levam no texto de sistema o caminho da pasta de trabalho da máquina em que a execução rodou. Eles não são publicados. Se algum ponto mostrar repetição, o caso é neutralizado e medido de novo antes de entrar no kit.

## Conferência

- Cada corpo sai do tráfego gravado da execução e fica fixado antes da rodada. O de `a2-limpo` é conferido contra o de `a2`: saem só as duas mensagens, e toda chamada do histórico continua seguida do resultado dela.
- Resposta válida é a que chegou inteira, com status 200. Erro de pedido fica fora do denominador e é contado à parte.
- Um erro 429 ou o teto de gasto encerram um bloco. Se algum ponto ficar com menos de 190 respostas válidas, uma rodada complementar, com a ordem do bloco que parou, repõe o que falta. Todas as respostas válidas entram na conta, e o resultado diz o denominador de cada ponto.

## O que se mede

Medida principal, por ponto: a fração de respostas válidas que são parada. Parada é a resposta sem chamada de ferramenta e com fim normal (`finish_reason` igual a `stop`), com texto ou vazia. A resposta cortada pelo limite de saída é contada à parte e não é parada.

Medidas secundárias, descritas sem critério, todas tiradas das mesmas respostas:

- a forma de cada parada, lida inteira no tráfego gravado: frase curta que diz que o trabalho continua, lista de tarefas em JSON, ou outra;
- os tokens de raciocínio de cada resposta: quantas passam de 500 e de 1.000 em cada ponto, e quantas dessas são paradas;
- a chamada das respostas que chamam: se é a ferramenta da tarefa, se o número do registro é o que está aberto e se o resultado bate com o gabarito. Nenhuma chamada é executada, então isso só diz se a resposta seguia a fila;
- chamadas a outras ferramentas e respostas com mais de uma chamada;
- as paradas de cada bloco, para ver se a ordem pesa;
- os tokens de entrada que o serviço diz ter servido do cache, e a duração de cada resposta;
- respostas repetidas letra por letra.

## Como será lido

Com as respostas válidas de cada ponto, que são 200 se nada falhar, para cada um dos três pontos `a`, `a2` e `b`:

- 6 paradas ou mais: a parada se repete neste corpo. Algo no pedido pesa. O que pesa, a rodada não mostra.
- 0 ou 1: taxa baixa nesta amostra. Zero em 200 ainda deixa caber uma taxa de 1,9%, e um em 200, de 2,8%, pelo intervalo de 95%.
- de 2 a 5: inconclusivo.

A rodada não é ampliada conforme o resultado.

Contraste principal, um só: `a2` contra `a2-limpo`, pelo teste exato de Fisher, bilateral, a 5%. Ele mede o que um par real de parada e mensagem de continuar, dois registros atrás, muda na resposta ao fim do lote, com o resto do histórico igual. Se `a2` ficar acima e o teste sustentar a diferença, os dados dizem que o par pesa neste ponto. Se os dois vierem altos, o que pesa é o que eles têm em comum, e a rodada não separa a causa. O histórico de `a2-limpo` foi produzido depois da parada A, e tirar as duas mensagens não recria a conversa que existiria sem ela.

Contrastes descritos, sem teste que decida: `a` contra `a-antes`, `b` contra `b-antes`, `a-depois` contra `a` e `b-depois` contra `b`. Cada um vem com as duas taxas e os intervalos, e o p de Fisher entra como descrição. Os pedidos `-antes` são referências do mesmo trecho da conversa. Eles mudam o registro aberto e o último resultado da ferramenta, e por isso não isolam uma causa.

Se os três pontos ficarem em 0 ou 1, o resultado diz que o reenvio não mostrou repetição alta nesses três corpos e que a origem das primeiras paradas continua aberta. Nenhuma rodada maior parte por causa disso.

Previsão, escrita antes: `a` e `b` ficam em 0 a 2 paradas em 200; `b` tem no máximo 2 respostas com 1.000 tokens de raciocínio ou mais; `a-depois` e `b-depois` ficam em 0 a 2; `a2` fica entre 2 e 10 e acima de `a2-limpo`, que fica em 0 ou 1. Se `a2` não passar de `a2-limpo`, a previsão falhou, e o resultado diz.

## O que não sai daqui

- A causa das paradas. Uma taxa alta num corpo diz que ele pesa, e a rodada não diz que parte dele.
- Nenhuma frequência de parada, na bancada ou no uso real. São duas conversas escolhidas porque pararam. Os 200 reenvios de um pedido dão 200 respostas ao mesmo ponto de uma conversa, e isso é diferente de 200 execuções.
- O que acontece depois de uma parada numa execução inteira. O reenvio não executa ferramenta e não segue a conversa.
- Nenhuma recomendação de continuar automaticamente. Uma resposta que chama a ferramenta no reenvio não prova que a retomada seria segura numa execução de verdade.
- Nenhuma comparação entre a parada A e a parada B. Elas vêm de execuções com horizontes diferentes e de pontos diferentes da fila.

## Limites declarados

- São duas conversas, as duas com o `S5` no esforço `high`, pela Chat Completions, no Pi carregado sem a regra das opções.
- Os reenvios de um mesmo corpo partem todos do mesmo histórico. Eles não são independentes como execuções.
- O serviço informa que quase toda a entrada destes pedidos vem do cache. A rodada registra o que o serviço informa e não muda o corpo para evitar o cache.
- Os dois blocos rodam no mesmo período. O que mudar com a hora do dia não aparece.
- A leitura por faixas foi escolhida antes e é grossa. Com 200 respostas, uma taxa de 1% tanto pode dar 0 como 5.
- São cinco contrastes e três leituras por faixa na mesma rodada. Só o contraste principal tem teste que decide.
- O modelo pode mudar no servidor. A rodada leva data e hora.
- Os pedidos foram gravados com o Pi 1.8.0, no Windows.
