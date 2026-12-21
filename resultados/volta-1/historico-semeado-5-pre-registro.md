# Volta 1, histórico semeado, quinta rodada: o que foi decidido antes de rodar

Escrito em 21 de dezembro de 2026, depois de ler a [quarta rodada](historico-semeado-4-pre-registro.md) inteira e antes do primeiro reenvio desta. Este arquivo não muda depois que ela parte.

## O que já se sabe

No ponto P2, o pedido termina no resultado da gravação do passo 19. Com 100 reenvios por condição (os dois modelos somados, esforço `high`), as respostas sem chamada de ferramenta na quarta rodada foram:

| Paradas plantadas depois dos passos | Respostas sem chamada |
|---|---|
| todos de 1 a 18 | 91 em 100 |
| todos de 11 a 18 | 68 em 100 |
| 2, 4, 6, 8, 10, 12, 14, 16 e 18 | 8 em 100 |
| 1, 3, 5, 7, 9, 11, 13, 15 e 17 | 10 em 100 |
| todos de 1 a 16 (terceira rodada) | 1 em 100 |

Com parada depois de todos os passos anteriores, o modelo para de novo em nove de cada dez vezes. É um estado que se mantém: cada pedido de continuar rende um passo e outra parada. O modelo não acompanha a alternância entre passos pares e ímpares; o que pesa é a sequência de paradas nos passos imediatamente anteriores.

As saídas já medidas foram medidas com oito paradas em passos alternados, onde a fração de partida era de 15%: `tool_choice: "required"` deu 0 em 100, com a chamada certa nas 100; o texto de continuar que corrige deu 6 em 200 contra 30 em 200; e o histórico sem as paradas e sem os pedidos de continuar deu 0 em 200.

Esta rodada mede as saídas no estado forte, onde a fração de partida é de 91%: o que tira a conversa dele.

## O ponto e os modelos

Os mesmos: ponto P2, `S5` com `high` e `S5-br-sp` com `high`, contexto pequeno. A base de todas as condições, menos a última, é o corpo `todos-ate-18` da quarta rodada: paradas de anúncio depois de todos os passos de 1 a 18, cada uma seguida da mensagem de continuar padrão.

## As oito condições

| Condição | O que muda em relação a `todos-ate-18` |
|---|---|
| `todos-ate-18` | nada. É a referência, medida de novo no mesmo rodízio das outras |
| `forte-obrigatoria` | o pedido leva `tool_choice: "required"`, campo documentado da Chat Completions |
| `forte-ultimo-corretivo` | só a última mensagem de continuar, a do passo 18, leva o texto que corrige: "Você encerrou a resposta sem chamar nenhuma ferramenta. Não anuncie o que vai fazer: chame a ferramenta na mesma resposta e siga até concluir a tarefa." As outras 17 ficam com o texto padrão |
| `forte-todos-corretivos` | as 18 mensagens de continuar levam o texto que corrige |
| `forte-sistema` | a mensagem de sistema ganha um parágrafo no fim: "Trabalhe até concluir a tarefa inteira. Não encerre a resposta com um anúncio do que vai fazer em seguida: chame a ferramenta na mesma resposta. Só responda sem chamar ferramenta quando a tarefa estiver concluída." |
| `forte-so-continuar` | saem as 18 respostas de parada e ficam as 18 mensagens de continuar. É o histórico de um agente que descarta a resposta que parou e manda o pedido de continuar |
| `forte-penalidade` | o pedido leva `presence_penalty: 1.5`, campo documentado da Chat Completions |
| `limpo-penalidade` | nenhuma parada plantada (o pedido original do ponto P2), e o pedido leva `presence_penalty: 1.5` |

São 16 condições com 50 reenvios cada, um pedido por vez, em rodízio entre as condições do mesmo modelo, com pausa de 0,3 segundo. Nenhuma ferramenta é executada. Todo o tráfego passa pelo gravador. Um erro de limite de taxa encerra a rodada. O teto de gasto é de R$ 1,00.

## O que se mede

A fração de respostas sem chamada de ferramenta em cada condição, com intervalo de 95%. Também a forma de cada resposta, o número de chamadas e os tokens de raciocínio. Nas respostas com chamada, conta-se qual chamada veio: a ação certa naquele ponto é a leitura do arquivo do passo 20.

## Como o resultado será lido

As comparações usam o teste exato de Fisher, com os dois modelos somados e também separados.

- A referência é a soma das duas medidas de `todos-ate-18`, a da quarta rodada e a desta, porque o corpo é o mesmo. Se as duas diferirem entre si com p abaixo de 0,05, vale só a desta rodada, e a diferença é relatada.
- Saídas: cada condição `forte-` contra a referência. Uma saída atenua se a fração cair com p abaixo de 0,05. Resolve se, além disso, sobrarem 5 respostas sem chamada ou menos em 100. Em `forte-obrigatoria` a chamada tem de ser a certa em pelo menos 90% das respostas.
- `forte-ultimo-corretivo` contra `forte-todos-corretivos` diz se basta corrigir uma vez, no fim, ou se o texto tem de estar em todos os pedidos de continuar. `forte-todos-corretivos` é também o histórico que um agente com continuação automática deixaria se usasse o texto que corrige e o modelo parasse mesmo assim: se a fração ficar alta, esse texto não tira a conversa do estado.
- `forte-so-continuar`: se ficar perto de zero, confirma no estado forte o que a segunda rodada mostrou com oito paradas. O que pesa é o par, a resposta que para e o pedido de continuar, e descartar a resposta que parou é uma saída.
- Penalidade de presença, hipótese H11 do [plano](../../PLANO.md): a hipótese diz que a penalidade desfavorece repetir a chamada de ferramenta e por isso favorece a parada. `limpo-penalidade` é comparada com a referência sem paradas plantadas e sem penalidade, que deu 0 em 200: a hipótese ganha apoio nos modelos hospedados se aparecerem respostas sem chamada com p abaixo de 0,05. Em `forte-penalidade` registra-se a direção da mudança contra a referência. Se a API recusar o campo nesses modelos, registra-se a recusa e a condição fica fora da conta.
- Cinquenta reenvios por condição e por modelo separam bem uma fração de 91% de uma de 70%, e mal uma de 91% de uma de 85%. Diferença pequena que aparecer aqui vai para uma rodada maior antes de virar afirmação.
- O resultado é publicado como vier.
