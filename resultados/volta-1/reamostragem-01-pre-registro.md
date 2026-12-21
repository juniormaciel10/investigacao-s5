# Volta 1, primeira reamostragem: o que foi decidido antes de rodar

Escrito em 21 de dezembro de 2026, depois que os lotes `instrucoes-t1` e `narrada` terminaram e antes do primeiro reenvio.

## De onde vêm os pontos

Em 24 execuções da cadeia de 30 passos (seis do piloto, nove de `instrucoes-t1`, nove de `narrada`), duas tiveram uma parada. As duas são do Pi, pela Chat Completions, com o `S5` e esforço `high`.

| Ponto | Execução | O que a resposta trouxe |
|---|---|---|
| A | cadeia narrada, Pi limpo, semente 303, pedido 44 | Só texto: o modelo diz que vai ler em paralelo os arquivos que faltam, cita os seis nomes e a resposta acaba, sem chamada de ferramenta. `finish_reason: stop`, 107 tokens de saída, 50 deles de raciocínio |
| B | cadeia comum, Pi carregado sem a regra das opções, semente 203, pedido 30 | Nada: nenhum texto e nenhuma chamada. `finish_reason: stop`, 93 tokens de saída, 91 deles de raciocínio |

## O que é reenviado

O corpo exato de cada um desses dois pedidos, como o Pi mandou e o gravador guardou, 20 vezes cada. Junto vai, também 20 vezes, o corpo do pedido imediatamente anterior na mesma conversa, em que o modelo seguiu trabalhando. São quatro corpos e 80 pedidos, um por vez, em rodízio, com pausa de um segundo e meio. Nenhuma ferramenta é executada: cada reenvio só pergunta de novo o que o modelo responderia naquele ponto. Todo o tráfego passa pelo gravador. Um erro de limite de taxa encerra a rodada.

## O que se mede

A forma de cada resposta: só chamada, mensagem e chamada, só mensagem, ou vazia. A medida principal é a fração de respostas sem chamada de ferramenta (só mensagem ou vazia) em cada ponto, com intervalo de 95%. Também se registram o número de chamadas por resposta, os tokens de raciocínio e quantos textos diferentes aparecem nos 20 reenvios.

## Como o resultado será lido

- Se o ponto da parada repetir a resposta sem chamada em pelo menos 3 dos 20 reenvios, a parada se reproduz com um pedido só. Esse corpo, com os caminhos da máquina trocados por um caminho neutro e conferido de novo, vira o roteiro de um comando.
- Se nenhum dos 20 repetir, a parada depende de algo que muda de um pedido para outro, e o caminho passa a ser medir a frequência com mais execuções.
- A comparação com o pedido anterior diz se a parada é própria daquele ponto da conversa ou se aparece com frequência parecida um passo antes.
- As sondas anteriores mostraram respostas quase idênticas para o mesmo pedido. Se os 20 reenvios de um ponto derem todos a mesma resposta, isso também é resultado e entra no relato.
- Se algum ponto mostrar respostas sem chamada, entram braços derivados do mesmo corpo (esforço de raciocínio, `tool_choice` e a Responses API), com pré-registro próprio.
