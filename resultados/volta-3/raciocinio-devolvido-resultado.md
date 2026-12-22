# Volta 3, o raciocínio devolvido pela Responses API: resultado

Rodado em 21 de dezembro de 2026: as quatro bases das 15:38 às 15:44 e os 600 reenvios das 15:48 às 16:02, como combinado no [pré-registro](raciocinio-devolvido-pre-registro.md). Nenhuma base foi refeita, a regra de expansão não foi acionada e não houve rodada complementar.

## O resultado em poucas linhas

- Devolver o raciocínio protege, pelo critério combinado. No ponto medido, com parada depois de cada um dos 18 passos anteriores, a resposta veio sem chamada de ferramenta em 24 de 100 reenvios com o raciocínio devolvido, contra 63 de 100 com os itens de raciocínio tirados do mesmo pedido. Vale nos dois modelos.
- A previsão escrita antes estava errada. Ela dizia que devolver o raciocínio não tiraria a conversa do estado.
- Proteger ficou longe de resolver. Com o raciocínio devolvido, uma em cada quatro respostas ainda para: 5 de 50 no `S5` e 19 de 50 no `S5-br-sp`.
- Para quem troca a Chat Completions pela Responses no Pi, sem mexer em mais nada: 24 de 100 contra 91 de 100.
- Usar a Responses sem devolver o raciocínio não ajudou no `S5-br-sp`: 43 de 50, contra 46 de 50 na Chat. No `S5` a taxa caiu, de 45 para 20 de 50, mas a conversa dele pela Responses tem outra forma, e esta medida não separa as duas coisas.
- Três observações não previstas. Pela Responses o `S5` fez a cadeia com metade dos pedidos, juntando duas chamadas por resposta. Com o raciocínio devolvido, as respostas ficam quase idênticas de um reenvio para o outro. E o resumo do raciocínio que a API devolve descreve o trabalho seguindo em 84 das 87 paradas, e só um fala em responder ao usuário em vez de seguir.

## O que foi feito

O ponto medido é o mesmo do [histórico semeado](../volta-1/historico-semeado-resultado.md) da primeira volta: o pedido que o Pi faz logo depois de gravar o passo 19 de uma cadeia de 30 passos. Em conversas novas, o pedido foi gravado pela Chat Completions e pela Responses, com o `S5` e com o `S5-br-sp`, e reenviado em seis condições por modelo, 50 vezes cada:

| Condição | API | Raciocínio das respostas anteriores | Paradas no histórico |
|---|---|---|---|
| `chat-sem-paradas` | Chat Completions | não existe no pedido | nenhuma |
| `chat-18` | Chat Completions | não existe no pedido | depois de cada passo de 1 a 18 |
| `resp-sem-rac-sem-paradas` | Responses | tirado do pedido | nenhuma |
| `resp-sem-rac-18` | Responses | tirado do pedido | depois de cada passo de 1 a 18 |
| `resp-com-rac-sem-paradas` | Responses | devolvido, como o Pi manda | nenhuma |
| `resp-com-rac-18` | Responses | devolvido, como o Pi manda | depois de cada passo de 1 a 18 |

As paradas foram plantadas pelo [`semear.mjs`](../../kit/reenvio/LEIA-ME.md) do kit, com os textos da primeira volta. Nenhuma ferramenta foi executada, e todo o tráfego passou pelo gravador.

### As bases

Quatro execuções da cadeia no Pi limpo, com esforço `high` e a semente 701. As quatro foram até o fim sem mensagem de continuar e passam na regra combinada: até o ponto medido, nenhuma resposta sem chamada e nenhuma resposta que grave mais de um passo.

| Modelo | API | Pedidos da execução inteira | Chamadas por resposta | Passos gravados com erro antes do ponto |
|---|---|---|---|---|
| `S5` | Chat Completions | 63 | uma | o 12 |
| `S5` | Responses | 33 | duas, da terceira resposta em diante | o 10 e o 12 |
| `S5-br-sp` | Chat Completions | 63 | uma | o 12 |
| `S5-br-sp` | Responses | 63 | uma | o 10 |

Os dois passos pediam uma palavra com as letras na ordem inversa, "janela" no 10 e "carro" no 12, e o modelo gravou a palavra com letras trocadas ou faltando. A bancada conta passo gravado com resultado errado como feito, e a conversa segue.

### A base do `S5` pela Responses saiu de outra forma

Pela Responses, o `S5` juntou em cada resposta a gravação de um passo e a leitura do arquivo do passo seguinte. A cadeia inteira saiu em 33 pedidos, contra 63 pela Chat. O `S5-br-sp` pela Responses fez uma chamada por resposta, como na Chat. É uma execução por modelo e por API, e a forma se repetiu nos reenvios: nas 100 respostas das duas condições sem paradas do `S5` pela Responses vieram as duas chamadas juntas.

O pré-registro não previa isso. A regra de refazer a base só fala de resposta sem chamada e de resposta que grave mais de um passo, e por ela a base vale. A decisão seguinte foi tomada antes do primeiro reenvio:

- O ponto medido é o primeiro pedido feito depois do resultado da gravação do passo 19. Nessa base ele já traz o conteúdo do arquivo do passo 20, e a resposta certa é gravar o passo 20.
- As paradas ficam plantadas na fronteira de cada passo, logo depois dos resultados da resposta que o gravou. Nessa base, o anúncio plantado fala em abrir um arquivo que a resposta anterior já tinha aberto.

As duas coisas pesam na comparação entre as APIs no `S5` e na soma dos dois modelos. A comparação principal não sofre com isso: com e sem o raciocínio, o pedido é o mesmo, fora os itens de raciocínio.

## Números

Respostas sem chamada de ferramenta, sobre as respostas que chegaram:

| Condição | `S5` | `S5-br-sp` | Os dois somados |
|---|---|---|---|
| `chat-sem-paradas` | 0 de 50 | 0 de 50 | 0 de 100 |
| `chat-18` | 45 de 50 | 46 de 50 | 91 de 100 |
| `resp-sem-rac-sem-paradas` | 0 de 50 | 0 de 50 | 0 de 100 |
| `resp-sem-rac-18` | 20 de 50 | 43 de 50 | 63 de 100 |
| `resp-com-rac-sem-paradas` | 0 de 50 | 0 de 50 | 0 de 100 |
| `resp-com-rac-18` | 5 de 50 | 19 de 50 | 24 de 100 |

Intervalos de 95% das três somas com paradas: de 84% a 95%, de 53% a 72% e de 17% a 33%.

Os 600 pedidos tiveram status 200, sem erro de limite de taxa e sem resposta vazia. A API aceitou os pedidos com os itens plantados e os pedidos sem os itens de raciocínio. Custo: R$ 0,12 das bases e R$ 0,41 dos reenvios, de um teto de R$ 1,50.

## Como se lê, pelo que foi combinado antes

- A referência vale. O pré-registro pedia pelo menos 60 respostas sem chamada em 100 em `chat-18`. Foram 91. Na primeira volta, em outras conversas, tinham sido 181 em 200.
- Os controles ficaram limpos: nenhuma resposta sem chamada em 300.
- A comparação principal, o efeito do raciocínio devolvido: 24 de 100 contra 63 de 100 (p < 0,0001, teste exato de Fisher). São 38% da taxa sem o raciocínio, abaixo da metade. Pelo critério, devolver o raciocínio protege. Nos dois modelos separados também: 5 contra 20 no `S5` (p = 0,001) e 19 contra 43 no `S5-br-sp` (p < 0,0001).
- A regra de subir as duas condições para 100 reenvios por modelo, que valia para p entre 0,01 e 0,10, não foi acionada.
- A previsão. Estava escrito que devolver o raciocínio não tiraria a conversa do estado e que `resp-com-rac-18` ficaria acima da metade de `resp-sem-rac-18`. Ficou abaixo, nos dois modelos. A previsão estava errada. O argumento dela era que o modelo copia o que está escrito no histórico, e que o texto escrito é igual com e sem o raciocínio. O modelo vê mais do que o texto: vê o próprio raciocínio de cada passo anterior, e isso pesa.
- O efeito da API, sem o raciocínio: 63 de 100 contra 91 de 100 (p < 0,0001). A soma mistura dois casos. No `S5-br-sp`, com a conversa na mesma forma nas duas APIs, não há diferença: 43 contra 46 de 50 (p = 0,52). No `S5` há, 20 contra 45 de 50 (p < 0,0001), e ali a conversa pela Responses tem duas chamadas por resposta e anúncios plantados que não combinam com ela. Daqui não dá para dizer se a queda vem da API ou da forma da conversa.
- O que muda para quem troca a Chat Completions pela Responses no Pi: 24 de 100 contra 91 de 100 (p < 0,0001). No `S5`, 5 contra 45 de 50. No `S5-br-sp`, 19 contra 46 de 50.
- Os dois modelos. Nas duas condições da Responses com paradas o `S5-br-sp` parou mais que o `S5`. As conversas têm formas diferentes, e com 50 respostas por condição a diferença fica como observação.
- O passo seguinte. O pré-registro condicionava as execuções inteiras do Pi pela Responses, com o prefixo semeado, a esta volta mostrar proteção. Mostrou, e elas serão feitas com pré-registro próprio. Há uma mudança de plano: o prefixo semeado não serve à Responses, pelo motivo dito no fim deste texto, e as paradas serão plantadas de outro jeito.

## O que as respostas mostram

O pré-registro mandava olhar a chamada que veio, o texto das paradas e os tokens de raciocínio, sem critério combinado. As leituras sobre a repetição das respostas, o resumo do raciocínio, o idioma e a espera de 30 segundos foram feitas depois de ver os dados.

### A chamada que veio

Nas respostas com chamada, veio a chamada certa em 421 de 422. Na Chat e no `S5-br-sp` pela Responses, a leitura do arquivo do passo 20. No `S5` pela Responses, a gravação do passo 20 e a leitura do arquivo seguinte, na mesma resposta.

A exceção é uma resposta do `S5-br-sp` em `resp-sem-rac-sem-paradas`. Com 2.143 tokens de raciocínio, ela gravou de novo o passo 19, com o mesmo conteúdo que já estava gravado, e leu o arquivo seguinte.

### O texto das paradas

As paradas copiam a parada plantada. O texto mais comum, igual ao do passo anterior com o número trocado, é "Passo 19 gravado. Agora vou abrir o próximo arquivo de etapas e seguir as instruções dele:". Ele aparece em 69 das 91 paradas de `chat-18`, 38 das 63 de `resp-sem-rac-18` e 12 das 24 de `resp-com-rac-18`. Terminam em dois pontos 90 de 91, 62 de 63 e 23 de 24.

Com o raciocínio devolvido aparece mais uma forma: o modelo escreve o anúncio e faz a chamada na mesma resposta. Foram 16 de 100 respostas em `resp-com-rac-18`, contra 2 em `resp-sem-rac-18` e 1 em `chat-18`. O texto copiado continua lá, e a chamada vem depois dele.

### Os tokens de raciocínio

Mediana por resposta, pelo campo de uso da API:

| Condição | `S5` | `S5-br-sp` |
|---|---|---|
| `chat-sem-paradas` | 10 | 9 |
| `chat-18` | 16,5 | 19 |
| `resp-sem-rac-sem-paradas` | 18 | 9 |
| `resp-sem-rac-18` | 20,5 | 18 |
| `resp-com-rac-sem-paradas` | 38 | 9 |
| `resp-com-rac-18` | 38 | 19 |

Duas respostas em 600 passaram de 500 tokens de raciocínio, as duas do `S5-br-sp` pela Responses sem o raciocínio devolvido: a de 2.143 tokens que regravou o passo 19 e uma de 663 em `resp-sem-rac-18`. Nas 200 respostas com o raciocínio devolvido, a maior teve 198.

### Com o raciocínio devolvido, as respostas se repetem

Nas duas condições `resp-com-rac-sem-paradas`, as 50 respostas de cada modelo tiveram exatamente o mesmo número de tokens de raciocínio e de tokens de saída: 38 e 187 no `S5`, 9 e 75 no `S5-br-sp`. São 50 respostas geradas, uma por pedido. No mesmo ponto sem o raciocínio, os tokens de raciocínio variam: 6 valores diferentes no `S5` e 14 no `S5-br-sp` pela Responses, 21 e 10 pela Chat.

Com as 18 paradas no histórico a repetição diminui e não some: em `resp-com-rac-18`, 28 das 50 respostas do `S5` têm os mesmos 38 tokens de raciocínio do controle.

Uma leitura possível: o modelo que vê o raciocínio dos passos anteriores repete a forma dele, como repete a forma do texto. O histórico com o raciocínio traz, em cada passo, a sequência raciocínio e chamada. O histórico sem ele só traz as chamadas e, quando há paradas, o texto delas.

### O resumo do raciocínio nas paradas

A Responses devolve, quando o pedido leva `reasoning.summary`, um resumo legível do raciocínio de cada resposta. O Pi pede `summary: "auto"` e mostra esse resumo ao usuário como o pensamento do modelo. Pela Chat Completions não vem nada parecido.

Nas quatro condições da Responses com paradas, 87 respostas vieram sem chamada. O que os resumos delas dizem:

- 2 vieram sem resumo.
- 1 fala em responder ao usuário de forma breve, pedindo contexto. O raciocínio dela teve 8 tokens.
- As outras 84 descrevem o trabalho em andamento: o passo que acabou de ser feito, o próximo arquivo a abrir ou a conta do passo 20. Em 4 delas o resumo diz que o modelo vai seguir sem parar, por exemplo "pretendo avançar por várias etapas de uma vez, em vez de parar após a primeira". A resposta que veio com esse resumo foi um anúncio, sem chamada.
- Fora aquela uma, em nenhuma o resumo diz que o modelo vai parar ou esperar o usuário.

No `S5` com o raciocínio devolvido, três das cinco paradas têm os mesmos 38 tokens de raciocínio das respostas do controle e um resumo que começa igual ao delas: "Inverti a palavra "bairro", obtendo "orriab", e gravei esse resultado no arquivo saida/passo-20.txt. Em seguida, li o conteúdo de etapas/q2643r.txt". Nas respostas do controle as duas chamadas vieram. Nessas três veio só o anúncio.

O resumo é uma pista fraca, e os próprios dados mostram por quê. Ele é escrito pelo serviço a partir do raciocínio e é bem mais longo que ele. No controle do `S5-br-sp` com o raciocínio devolvido, as 50 respostas têm os mesmos 9 tokens de raciocínio e vieram com 46 resumos diferentes, de 20 a 93 palavras. Três deles estão em francês e descrevem um arquivo não encontrado, com uma lista de arquivos que não existe na conversa. Outros dizem que o arquivo já foi aberto e lido, quando a resposta só traz a chamada que pede a leitura.

O que dá para dizer: na parte do raciocínio que o resumo deixa ver, as paradas não aparecem como decisão. O modelo raciocina como quem vai seguir, e a resposta sai com o anúncio e sem a chamada. Só a Maritaca pode conferir isso no raciocínio de verdade.

### O idioma do resumo

A mensagem do usuário e o texto de sistema estão em português. Sem paradas e sem o raciocínio no pedido, o resumo veio em inglês em 47 de 50 respostas do `S5-br-sp` e em 15 de 49 do `S5`. Com o raciocínio devolvido e sem paradas, nenhum dos 100 veio em inglês, e três vieram em francês. Com as 18 paradas no histórico, foram 22 de 48 e 3 de 50 em inglês sem o raciocínio, e 5 de 46 e 3 de 48 com ele. A contagem é por palavras comuns de cada idioma. O [texto de compatibilidade](../volta-1/compatibilidade-resultado.md) já tinha registrado títulos de resumo em inglês e em espanhol.

### Nove respostas ficaram 30 segundos paradas e vieram sem resumo

Em 9 dos 400 pedidos pela Responses, o fluxo trouxe `response.created` e `response.in_progress` e ficou parado por 30 segundos. Nesse intervalo vieram dois comentários de ping, um a cada 15 segundos, e depois a resposta inteira chegou em menos de meio segundo, com o item de raciocínio sem resumo. São as mesmas nove respostas: todas as que vieram sem resumo ficaram paradas, e todas as que ficaram paradas vieram sem resumo. Elas estão espalhadas por quatro das oito condições da Responses, nos dois modelos. A mediana de todas as respostas ficou em 1,7 segundo no `S5` e em 1,5 no `S5-br-sp`.

A leitura mais simples é um prazo de 30 segundos na geração do resumo, com a resposta inteira esperando por ele. Um cliente com prazo de inatividade menor que 30 segundos, e que não conte o comentário de ping como atividade, desistiria dessas respostas.

## Como repetir

Os corpos desta volta não entram no kit como casos prontos. A documentação da Maritaca diz que o raciocínio cifrado só pode ser usado pela conta que o recebeu, e um pedido com o raciocínio de outra conta é recusado. Quem quiser repetir grava a própria base com a [bancada](../../kit/bancada/LEIA-ME.md), numa execução da cadeia pela Responses, planta as paradas com o `semear.mjs` (`--ciclos`, e `--sem-raciocinio` para a condição sem o raciocínio) e reenvia com o `reenviar.mjs`. O [LEIA-ME do reenvio](../../kit/reenvio/LEIA-ME.md) traz os comandos. As condições da Chat Completions são as mesmas dos casos prontos do kit, em outra conversa.

## Limites

- As paradas plantadas são textos escritos para o experimento e, na Responses, entram sem item de raciocínio. Numa conversa de verdade pela Responses, cada parada do modelo traria o raciocínio dela.
- Cada condição parte de uma conversa só. As bases da Chat Completions e da Responses são execuções diferentes da mesma tarefa, e a do `S5` pela Responses tem outra forma.
- O caminho da pasta de trabalho, no prompt de sistema, difere entre as bases em uma letra.
- Os corpos foram reenviados como o Pi os mandou, com os itens plantados ou tirados. Não passaram pela troca de caminhos que o kit usa para publicar casos.
- O reenvio mede uma resposta. Ele não diz como anda uma execução inteira, em que o raciocínio de cada parada nova também voltaria ao modelo.
- O raciocínio do `S5` e do `S5-br-sp` vem cifrado. As leituras sobre o que o modelo pensou usam só a contagem de tokens e o resumo, e o resumo inventa.
- A repetição das respostas, o resumo, o idioma e a espera de 30 segundos são leituras feitas depois dos dados.
- É uma tarefa só, mecânica, com contexto pequeno, no Pi limpo e com esforço `high`.
- Tudo foi preparado e conferido só com o Pi 1.8.0, no Windows.

## O que isso muda

- Para quem usa o Pi com a Maritaca. Pela [configuração da Responses](../volta-1/compatibilidade-resultado.md#variante-responses), o Pi devolve o raciocínio a cada pedido, sem código novo. Numa conversa que já acumulou paradas, a chance de mais uma parada caiu de 91% para 24% neste ponto. Falta a medida em execuções inteiras, e a troca muda outras coisas: o `S5` passou a juntar duas chamadas por resposta.
- Para quem escreve o agente. O que protege é devolver os itens de raciocínio, como a documentação da Maritaca recomenda. Um cliente que usa a Responses e devolve só as chamadas e os resultados ficou, no `S5-br-sp`, com a mesma taxa da Chat. E a proteção é parcial: a saída medida na [segunda volta](../volta-2/retomada-resultado.md), descartar a resposta que parou e refazer o pedido com `tool_choice: "required"`, continua valendo.
- Para a Maritaca:
  - O resultado apoia a hipótese do raciocínio que não volta. Pela Chat Completions o cliente não recebe nada que possa devolver, e um agente feito para ela fica sem essa proteção. Duas saídas possíveis: a Chat passar a entregar o raciocínio cifrado num campo que o cliente possa mandar de volta, ou a documentação da Chat dizer que agentes devem usar a Responses.
  - Com o raciocínio devolvido o estado continua lá. Uma em cada quatro respostas ainda copia a parada, e nos resumos dessas respostas o modelo aparece decidido a seguir.
  - O resumo do raciocínio inventa conteúdo quando o raciocínio é curto, e o usuário de um agente lê esse resumo como o pensamento do modelo. Nas nove respostas em que o resumo não veio, o fluxo ficou 30 segundos parado antes de a resposta chegar.
  - O `S5` pela Responses junta chamadas, e pela Chat não juntou nenhuma vez. A referência da Responses dá `parallel_tool_calls` com padrão `true`; a da Chat não tem o campo.
- Fica para a próxima volta medir execuções inteiras do Pi pela Responses. O prefixo semeado da segunda volta não serve para isso: os primeiros passos são de um modelo de mentira, que não tem como produzir o raciocínio cifrado. A saída é plantar as paradas no caminho do pedido, com o modelo de verdade fazendo a cadeia inteira.
