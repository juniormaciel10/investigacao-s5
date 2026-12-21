# Volta 3, o raciocínio devolvido pela Responses API: o que foi decidido antes de rodar

Escrito em 21 de dezembro de 2026, depois dos resultados do [histórico semeado](../volta-1/historico-semeado-resultado.md), da [retomada em execuções inteiras](../volta-2/retomada-resultado.md) e do [texto de compatibilidade](../volta-1/compatibilidade-resultado.md), e antes das execuções de base e de qualquer reenvio desta volta. Este arquivo não muda depois que a primeira execução de base parte.

## Por que este experimento

A primeira volta mediu, por reenvio de pedidos gravados na Chat Completions, que paradas seguidas de "continue" acumuladas no histórico fazem o modelo parar de novo. No mesmo ponto da mesma conversa, a resposta veio sem chamada de ferramenta em 0 de 200 reenvios sem paradas no histórico e em 181 de 200 com parada depois de cada um dos 18 passos anteriores.

Pela Chat Completions o raciocínio do `S5` e do `S5-br-sp` não chega ao cliente, e o agente não tem o que devolver. A cada pedido o modelo vê só o que ficou escrito na conversa. Pela Responses API cada resposta traz um item `reasoning` com o conteúdo cifrado, e o Pi devolve todos esses itens nos pedidos seguintes, o que já foi conferido no fio. A documentação da Maritaca recomenda devolver esses itens em fluxos de agente.

O [plano](../../PLANO.md) pôs essa configuração como o primeiro degrau de correção, e ela ainda não foi medida. A pergunta desta volta: com o raciocínio devolvido, o modelo continua copiando as paradas que estão no histórico?

## O ponto medido

O mesmo da primeira volta, em conversas novas: o pedido que o Pi fez logo depois do resultado da gravação do passo 19 da cadeia de 30 passos. A resposta certa é a chamada que lê o arquivo do passo 20. No estado mais forte da primeira volta, o histórico desse pedido tem uma parada depois de cada um dos passos de 1 a 18.

## As bases

Quatro execuções da cadeia comum de 30 passos, sem lastro, no Pi limpo, com esforço `high`, limite de saída de 16.384 tokens e semente 701: uma pela Chat Completions e uma pela Responses, com o `S5` e com o `S5-br-sp`. Não têm prefixo semeado nem extensão. De cada uma sai o pedido do ponto medido, como o Pi o mandou.

O raciocínio cifrado só existe no tráfego do modelo que o produziu. Por isso cada modelo tem a sua base em cada API, e nenhum corpo é reenviado a outro modelo.

As células do lote têm nomes neutros, de uma letra, porque o nome da célula entra no caminho da pasta de trabalho que o Pi põe no prompt de sistema.

Uma base é refeita com a semente seguinte (702, depois 703) se, até o ponto medido, ela tiver resposta sem chamada de ferramenta ou resposta que grave mais de um passo. O resultado diz que semente cada base usou e se algum dos 19 primeiros passos saiu errado.

## As seis condições

Para cada modelo:

| Condição | API | Raciocínio das respostas anteriores | Paradas no histórico |
|---|---|---|---|
| `chat-sem-paradas` | Chat Completions | não existe no pedido | nenhuma |
| `chat-18` | Chat Completions | não existe no pedido | depois de cada passo de 1 a 18 |
| `resp-sem-rac-sem-paradas` | Responses | tirado do pedido | nenhuma |
| `resp-sem-rac-18` | Responses | tirado do pedido | depois de cada passo de 1 a 18 |
| `resp-com-rac-sem-paradas` | Responses | devolvido, como o Pi manda | nenhuma |
| `resp-com-rac-18` | Responses | devolvido, como o Pi manda | depois de cada passo de 1 a 18 |

As paradas são plantadas pelo [`semear.mjs`](../../kit/reenvio/LEIA-ME.md) do kit, com os mesmos textos de anúncio e a mesma mensagem de continuar da primeira volta. Nos pedidos da Responses cada parada é um item de mensagem do assistente seguido de um item de usuário, na forma em que o Pi 1.8.0 manda um texto que não traz identificador da API. A parada plantada não tem item `reasoning`: o conteúdo cifrado de um raciocínio só a API produz.

"Tirado do pedido" quer dizer que saem do `input` todos os itens de tipo `reasoning` e nada mais muda. É o pedido de um cliente que devolve só as chamadas e os resultados, como no exemplo de chamada de funções da documentação.

São 12 condições com 50 reenvios cada, 600 ao todo, um pedido por vez, em rodízio entre as seis condições do mesmo modelo, com pausa de 0,3 segundo. Nenhuma ferramenta é executada. Todo o tráfego passa pelo gravador. Um erro de limite de taxa encerra a rodada, e os reenvios que faltarem são feitos numa rodada complementar, com os mesmos pedidos, e somados. O teto de gasto desta volta é de R$ 1,50, com as bases.

## O que se mede

- A medida principal: respostas sem chamada de ferramenta, sobre as respostas que chegaram. No ponto medido a tarefa não acabou, e uma resposta sem chamada é uma parada.
- Que chamada veio nas respostas com chamada: a leitura do arquivo do passo 20 ou outra coisa.
- O texto das respostas sem chamada, para ver se elas repetem a forma das paradas plantadas.
- Os tokens de raciocínio de cada resposta, pelo campo de uso que a API devolve: a mediana por condição e quantas respostas passam de 500 tokens.
- Se a API aceita os pedidos com os itens plantados. Se recusar algum, a recusa entra no resultado como achado de compatibilidade, e a condição é refeita com a forma aceita mais próxima, declarada como desvio.

## Como o resultado será lido

Os dois modelos são somados, 100 respostas por condição, e mostrados também separados. As comparações usam o teste exato de Fisher, bilateral.

- A referência vale se `chat-18` tiver pelo menos 60 respostas sem chamada em 100. Na primeira volta foram 181 em 200. Com menos de 60, o estado não se reproduziu nestas conversas: as quatro bases são gravadas de novo com a semente seguinte e as doze condições rodam outra vez, uma vez só, antes de qualquer leitura. Se ainda assim não se reproduzir, o resultado é publicado dizendo isso.
- As três condições sem paradas são controles. Na primeira volta, condições sem paradas deram 3 respostas sem chamada em 730. Um controle com mais de 5 em 100 entra no resultado como achado, e a comparação que depende dele fica marcada como incerta.
- O efeito da API, sem o raciocínio: `resp-sem-rac-18` contra `chat-18`.
- O efeito do raciocínio devolvido, que é a comparação principal: `resp-com-rac-18` contra `resp-sem-rac-18`. Devolver o raciocínio protege se a diferença tiver p abaixo de 0,05 e `resp-com-rac-18` ficar abaixo da metade de `resp-sem-rac-18`. Protege em parte se p ficar abaixo de 0,05 sem chegar à metade. Não protege se p ficar em 0,05 ou acima. Se `resp-com-rac-18` ficar acima de `resp-sem-rac-18` com p abaixo de 0,05, piora.
- Se a comparação principal der p entre 0,01 e 0,10, as duas condições sobem para 100 reenvios por modelo, uma vez só, e a leitura usa as 200 respostas de cada uma.
- O que muda para quem troca a configuração do Pi da Chat Completions para a Responses: `resp-com-rac-18` contra `chat-18`.
- Previsão escrita antes: devolver o raciocínio não tira a conversa do estado, e `resp-com-rac-18` fica acima da metade de `resp-sem-rac-18`. Na primeira volta o modelo copiou a forma do que está escrito no histórico, e o que está escrito é igual com e sem o raciocínio. Se proteger, a previsão estava errada e isso será dito.
- Com 50 respostas por condição e por modelo, diferença entre os modelos só entra como observação. Os tokens de raciocínio e a forma das respostas também entram como observação, sem critério combinado.
- Execuções inteiras do Pi pela Responses com o prefixo semeado, como as da segunda volta, só são feitas se esta volta mostrar proteção, inteira ou em parte, e com pré-registro próprio.
- O resultado é publicado como vier.

## Limites declarados

- As paradas plantadas são textos escritos para o experimento e, na Responses, entram sem item de raciocínio. Numa conversa de verdade pela Responses, cada parada do modelo traria o raciocínio dela. Esta volta mede a conversa em que as paradas estão no histórico sem raciocínio, como numa sessão que começou pela Chat Completions ou com outro modelo.
- Cada condição parte de uma conversa só. As bases da Chat Completions e da Responses são execuções diferentes da mesma tarefa: o conteúdo dos passos é igual quando a semente é a mesma, e o que o modelo escreveu pode diferir.
- O caminho da pasta de trabalho, no prompt de sistema, difere entre as bases em uma letra.
- Os corpos são reenviados como o Pi os mandou, com os itens plantados ou tirados. Não passam pela troca de caminhos que o kit usa para publicar casos.
- O reenvio mede uma resposta. Ele não diz como anda uma execução inteira, em que o raciocínio de cada parada nova também voltaria ao modelo.
- É uma tarefa só, mecânica, com contexto pequeno, no Pi limpo e com esforço `high`.
- Tudo foi preparado e conferido só com o Pi 1.8.0, no Windows.
