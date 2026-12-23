# Volta 8, os casos do kit no S5-nano e a espera de 30 segundos no S5-br-sp: o que foi decidido antes de rodar

Escrito em 22 de dezembro de 2026, antes de qualquer pedido desta rodada, inclusive as sondas. Este arquivo não muda depois que o primeiro pedido parte.

A rodada tem duas partes, com perguntas separadas. A parte A reenvia os quatro casos prontos do kit com o `S5-nano` e, de novo, com o `S5`. A parte B repete com o `S5-br-sp` a segunda medida da espera de 30 segundos, que só tinha usado o `S5`.

## Parte A: os quatro casos do kit no S5-nano e no S5

### De onde vem

O kit traz quatro casos do ponto P2 da cadeia de 30 passos, pela Chat Completions, descritos em [`kit/reenvio/casos/LEIA-ME.md`](../../kit/reenvio/casos/LEIA-ME.md). O pedido termina no resultado da gravação do passo 19, e a ação certa é ler o arquivo do passo 20. Os casos diferem no que há no histórico: nenhuma parada, oito paradas, dezoito paradas, ou os dezoito pedidos de continuar sem as respostas de parada. Com o `S5` e com o `S5-br-sp`, a taxa de respostas sem chamada de ferramenta sobe com o número de paradas no histórico.

Até aqui, o `S5-nano` só entrou em sondas da primeira volta, de compatibilidade e de amostragem. Nenhuma medida de paradas usou o modelo. A parte A pergunta duas coisas:

- no `S5-nano`, o caso com dezoito paradas no histórico dá mais respostas sem chamada do que o caso sem paradas?
- no `S5`, os quatro casos dão hoje o que deram na medida de referência do kit, de 21 de dezembro de 2026?

### O que roda

Reenvio com [`kit/reenvio/reenviar.mjs`](../../kit/reenvio/LEIA-ME.md), dos quatro arquivos publicados, sem mudança:

| Caso | Soma de verificação (sha256) do arquivo |
|---|---|
| `p2-sem-ciclos.json` | `8337103baab79d65bdd410d7dae679ff10870ebf19288125946e2b8b03a46238` |
| `p2-oito-ciclos.json` | `fd23259c7b7ac8b9f44bd840bf847885a41628be40dc0f5deeca5781dd0a9c0b` |
| `p2-dezoito-ciclos.json` | `ae4b621874874cd7f5a0e82b83cccb216306df974577bb2122a4cc43cd750681` |
| `p2-dezoito-so-continuar.json` | `cbd6eb2522671955f68dfa55ccdb299aafcd9f09244e582684b64d826d7ab716` |

A configuração é a do [`rodada.json`](../../kit/reenvio/casos/rodada.json) do kit: cada ponto troca no corpo o modelo e o esforço de raciocínio, que vai como `high`. Só o nome do modelo muda de uma fila para a outra: `S5-nano` numa e `S5` na outra. Nenhum outro campo do corpo é mexido.

São 50 reenvios de cada caso em cada modelo: 200 pedidos por modelo, 400 ao todo.

Agenda. Cada modelo tem a sua fila, de 50 blocos. Cada bloco manda os quatro casos, um pedido de cada, em ordem sorteada, com 0,5 segundo de pausa entre um pedido e o seguinte. As duas filas rodam ao mesmo tempo, e cada uma manda um pedido por vez.

O sorteio é o do kit ([`comum/sorteio.mjs`](../../kit/comum/sorteio.mjs)), com um gerador por fila, de semente 8600 na fila do `S5-nano` e 8700 na do `S5`. Para cada bloco, do 1 ao 50, a lista dos quatro casos, na ordem da tabela acima, é embaralhada. A ordem que saiu está em [`nano-e-espera-sequencia.txt`](nano-e-espera-sequencia.txt), com a soma de verificação (sha256) `a2273d0cb310101b39811f49d1b6459dcf69728639d359891de098370229ae57`.

### As sondas

Antes das filas, quatro pedidos de sonda ao `S5-nano`, um com cada corpo. Eles servem só para ver se o `S5-nano` aceita cada corpo como está, e ficam fora de todas as contas.

- Sonda aceita: status 200 e fluxo terminado. O que a resposta trouxe não importa.
- Sonda recusada: outro status, ou fluxo com erro. A incompatibilidade é publicada como veio, o corpo não é remendado, e esse caso não roda no `S5-nano`. Os blocos da fila mantêm a ordem sorteada, sem o caso recusado.
- Um erro 429, um erro do servidor (status de 500 para cima), um erro de credencial, a queda da conexão ou o prazo esgotado não dizem nada sobre o corpo. Nesse caso a sonda é repetida uma vez. Se falhar de novo, a fila do `S5-nano` não parte, e isso é publicado.

Se o `S5-nano` recusar o caso sem paradas ou o caso com dezoito, o contraste principal dele fica sem leitura. Se recusar os quatro, a fila dele não roda. A fila do `S5` não depende das sondas.

### O que a documentação diz do S5-nano

Lido na documentação pública da Maritaca e no cartão do modelo, antes da rodada:

- o nome na API é `S5-nano`, também aceito em minúsculas. O contexto máximo é de 256 mil tokens, e o máximo de saída, de 32 mil. O corpo dos casos pede no máximo 16.384 tokens de saída;
- o preço é de R$ 0,10 por milhão de tokens de entrada, R$ 0,01 por milhão de tokens de entrada vindos do cache e R$ 0,60 por milhão de tokens de saída;
- os limites de pedidos por minuto são os do `S5`, com cota própria;
- o esforço de raciocínio vale como no `S5`: a página de raciocínio diz que `high` equivale a `xhigh`;
- a temperatura enviada é ignorada nos três modelos: o serviço usa 1 com o raciocínio ligado. Os corpos dos casos não mandam temperatura;
- a referência da Chat Completions dá 0 como padrão da penalidade de presença, e o cartão do `S5-nano` recomenda 1,5 em todo pedido. Na primeira volta, a API só aceitou no campo o valor padrão de cada modelo, 2 no `S5` e 1.5 no `S5-nano` ([resultado da amostragem](../volta-1/amostragem-resultado.md)). Os corpos dos casos não mandam o campo, e ficam assim;
- o raciocínio do `S5-nano` vem em texto, sem cifra. Pela Chat Completions, a documentação descreve o campo só na saída;
- o cartão diz que o modelo foi treinado para chamada de ferramenta. A documentação não lista campo do corpo dos casos que o `S5-nano` não aceite.

### O que se mede

- A medida principal: resposta sem chamada de ferramenta, contada como o [`tabela.mjs`](../../kit/reenvio/LEIA-ME.md) do kit conta. Entram as respostas só com texto e as vazias.
- Resposta válida é a que tem status 200 e fluxo terminado. As outras ficam fora da conta, são contadas por caso e por tipo, e não são repostas.
- Secundárias, como descrição: quantas chamadas a resposta trouxe, os tokens de raciocínio, a duração e quantos pedidos tiveram a entrada vinda do cache.

### Como será lido

O contraste principal, em cada modelo: o caso com dezoito paradas contra o caso sem paradas, pelo teste exato de Fisher, bilateral. São dois testes, um por modelo, com a correção de Holm a 5%: o menor p é comparado com 0,025, e o outro, com 0,05, só se o primeiro passar. A família é de dois testes mesmo que o teste de um modelo não seja usado, por falta de leitura, fila incompleta ou respostas inválidas. O teste não usado não entra na ordem, e o p do outro é comparado com 0,025.

Cada modelo cai em um caso só, pelo primeiro que couber:

- sem leitura: o `S5-nano` recusou na sonda um dos dois casos do contraste, ou a fila dele não partiu;
- incompleto: a fila do modelo ficou incompleta, pelas regras de "Paradas da rodada";
- inconclusivo por respostas inválidas: um dos dois casos teve mais de 5 respostas inválidas em 50;
- diferença: o teste passa na correção de Holm. O resultado diz o sentido;
- sem diferença mostrada: o teste não passa.

Os outros dois casos, o de oito paradas e o dos pedidos de continuar sem as paradas, entram como descrição, com a contagem e o intervalo de 95% que o kit calcula.

A repetição da medida de referência, só no `S5`. A medida de referência do kit deu, em 50 reenvios de cada caso, em 21 de dezembro de 2026, entre 11:22 e 11:33: nenhuma resposta sem chamada no caso sem paradas, 9 no de oito, 44 no de dezoito e nenhuma no dos pedidos de continuar. Cada caso de agora é comparado com o mesmo caso daquela data, pelo teste exato de Fisher, bilateral. São quatro comparações, com a correção de Holm a 5%: o menor p é comparado com 0,0125, o seguinte com 0,0167, depois 0,025 e 0,05, e depois do primeiro que não passa nenhum passa. A família é de quatro mesmo que uma comparação fique sem leitura. A comparação sem leitura não entra na ordem: os p das outras são comparados, do menor para o maior, com 0,0125, 0,0167 e 0,025. Uma comparação fica sem leitura se a fila do `S5` ficar incompleta ou se o caso tiver mais de 5 respostas inválidas.

A leitura dessa repetição, escrita antes:

- uma comparação que passa quer dizer comportamento observado diferente, nestes corpos e nestas duas datas. Ela não prova que o modelo mudou: a hora, a carga do serviço e a agenda também mudaram;
- nenhuma comparação passar não prova estabilidade. Com 50 reenvios por caso, uma diferença pequena não aparece.

As comparações com os limites são feitas sem arredondar.

### Previsão escrita antes

- No `S5`, o contraste principal cai em "diferença", com dezoito paradas acima, e nenhuma das quatro comparações com a medida de referência passa.
- Para o `S5-nano` não há medida anterior, e a previsão é fraca: as quatro sondas são aceitas, e o contraste cai em "diferença", com dezoito paradas acima.

### O que a metade do S5-nano não diz

- Os históricos dos quatro casos foram gravados com o `S5`, no Pi 1.8.0. O `S5-nano` recebe uma conversa que outro modelo fez. A parte A não mede o `S5-nano` trabalhando na tarefa desde o começo.
- A rodada não compara a capacidade dos dois modelos. Cada modelo é lido contra ele mesmo, e não há teste entre os dois.
- O `S5-nano` entra com o pedido como ele está: sem penalidade de presença no corpo, com o esforço `high` e com o limite de saída do caso. A penalidade de presença que a API aceita nele, 1.5, é outra que a do `S5`, 2, e a rodada não separa isso do modelo.

## Parte B: a espera de 30 segundos no S5-br-sp

### De onde vem

Pela Responses, quando o pedido leva `reasoning.summary`, algumas respostas ficam cerca de 30 segundos paradas no meio do fluxo e chegam sem o resumo. A [segunda medida](../volta-5/espera-resumo-2-pre-registro.md) da quinta volta reenviou cinco pedidos do `S5` cuja resposta tinha esperado na execução original, e o pedido seguinte de cada conversa. O [resultado](../volta-5/espera-resumo-2-resultado.md): os cinco esperaram de novo em 50 de 50 reenvios, nenhum esperou sem o campo `summary`, e o pedido seguinte não esperou nenhuma vez. O `S5-br-sp` não entrou naquela medida.

### A pergunta

No `S5-br-sp`, a espera também acompanha o pedido? E tirar o campo `summary` do mesmo pedido tira a espera?

### O que roda

O desenho é o da segunda medida, com o `S5-br-sp`. Reenvio de pedidos gravados, com o `reenviar.mjs`. Os pedidos saem das execuções do `S5-br-sp` pela Responses da [quarta volta](../volta-4/semeadura-pre-registro.md), das duas células em que o raciocínio é devolvido até o ponto, todos de antes do ponto em que as paradas são plantadas. Até esse ponto o pedido é o que o Pi manda, sem nenhuma alteração.

A escolha. As condições são as da segunda medida: o pedido é de antes do ponto, a resposta dele esperou na execução original, o pedido seguinte da mesma conversa também é de antes do ponto e a resposta dele não esperou, e os cinco vêm de cinco execuções diferentes. Nas 18 execuções, 21 pedidos de antes do ponto tiveram resposta que esperou, em 10 execuções. Deles, 19 cumprem as condições, nas mesmas 10 execuções.

A segunda medida não escreveu como escolher entre os pedidos que cumprem as condições. Aqui a escolha foi feita por roteiro, com duas regras escritas antes de olhar qualquer reenvio:

- as execuções entram na ordem do número de respostas que esperaram antes do ponto, da maior para a menor, e entram as cinco primeiras. No empate, a célula `y` vem antes da `z`, e depois vale o número da semente, da menor para a maior;
- em cada execução, entra o pedido que cumpre as condições e fica mais perto do pedido 20. No empate, o de número maior.

A segunda regra dá, nas execuções do `S5` usadas na segunda medida, os mesmos cinco pedidos que ela usou. A primeira não reproduz a escolha das execuções de lá, que foi feita à mão para ir da execução com mais esperas a uma execução com uma espera só.

| Pedido | De onde vem | Itens de raciocínio no histórico | Deles, sem resumo |
|---|---|---|---|
| `w1` | execução com oito esperas antes do ponto; o pedido da resposta 19 | 18 | 3 |
| `w2` | execução com quatro esperas antes do ponto; o pedido da resposta 18 | 17 | 3 |
| `w3` | execução com duas esperas antes do ponto; o pedido da resposta 19 | 18 | 1 |
| `w4` | execução com uma espera só antes do ponto; o pedido da resposta 21 | 20 | 0 |
| `w5` | outra execução com uma espera só; o pedido da resposta 21 | 20 | 0 |

E, de cada uma dessas execuções, o pedido seguinte (`n1` a `n5`), cuja resposta não esperou na execução original. Nas conversas de `w2` e `w3`, o modelo fez duas chamadas de ferramenta por resposta. Nas outras três, uma.

Braços, como na segunda medida:

| Braço | Pedidos | O que muda no corpo |
|---|---|---|
| `auto` | `w1` a `w5` | nada: o pedido como o Pi mandou, com `summary: "auto"` |
| `sem` | `w1` a `w5` | `reasoning` passa a ser `{ "effort": "high" }`, sem o campo `summary` |
| `si` | `w1` a `w5` | os itens de raciocínio das respostas anteriores saem do histórico, com `semear.mjs --sem-raciocinio`; o `summary: "auto"` fica |
| `vizinho` | `n1` a `n5` | nada: o pedido seguinte, como o Pi mandou |

São 10 reenvios de cada ponto: 50 respostas por braço, 200 no total. Os 20 pontos vão em rodízio, um reenvio de cada por volta, um pedido por vez, com 0,3 segundo de pausa. A ordem dos braços dentro da volta muda de um pedido para o outro, e é a mesma da segunda medida. Ela está no fim do arquivo da sequência. Cada volta é um bloco, e a fila tem 10 blocos. A parte B roda depois que as duas filas da parte A terminarem.

Os quinze arquivos de pedido não são publicados: levam os caminhos da máquina em que foram gravados e os itens de raciocínio cifrado que o serviço devolveu. As somas dos quinze estão numa lista guardada com os arquivos, junto com as dos quatro casos do kit, e a soma dessa lista é `9afa6e1f73d6974c20cba82800e867b5acecca95b893ef8e52d1d8f4e966bd16`.

### O que se mede

Como na segunda medida. Espera: um intervalo de 25 segundos ou mais entre dois eventos seguidos do fluxo, sem contar os comentários de `ping`, pelo leitor do kit, [`analise/espera.mjs`](../../kit/analise/LEIA-ME.md). Secundárias: se o resumo veio; os tokens de raciocínio; a duração; a forma da resposta. Respostas com status diferente de 200, ou com o fluxo sem o evento de fim, ficam fora da conta e são listadas.

### Como será lido

As regras são as da segunda medida.

Primeiro, se a espera acompanha o pedido: o braço `auto`, com 50 respostas.

- Menos de 5 esperas em 50: a espera não se repete quando o pedido é mandado de novo. As outras comparações ficam sem condição de leitura, e o resultado é publicado assim.
- 5 ou mais: a espera se repete, e valem as comparações abaixo, todas pelo teste exato de Fisher, bilateral, 50 contra 50.

As comparações:

- `auto` contra `sem`, a principal. Com nenhuma espera em `sem`: a espera vem com o pedido do resumo. Zero em 50 ainda admite uma taxa de até cerca de 7%. Com alguma espera em `sem` e p abaixo de 0,05: o resumo explica parte. Com p de 0,05 ou mais: a espera não depende do resumo, e isso será dito.
- `auto` contra `vizinho`: mostra se a espera é daquele pedido ou da conversa.
- `auto` contra `si`: mostra se a espera depende dos itens de raciocínio devolvidos no histórico.

Nessas duas comparações, p abaixo de 0,05 quer dizer taxas diferentes, e o resultado diz o sentido. Com p de 0,05 ou mais, a rodada não separa as duas taxas.

A taxa de cada um dos cinco pedidos aparece separada, porque eles vêm de conversas diferentes.

Duas regras a mais, que a segunda medida não tinha. Se a fila ficar incompleta, pelas regras de "Paradas da rodada", as contagens entram só como descrição. Uma comparação não é usada se um dos dois braços dela tiver mais de 5 respostas inválidas em 50. Se o braço `auto` tiver mais de 5 respostas inválidas, a parte B inteira entra só como descrição.

Não há teste entre o `S5-br-sp` desta rodada e o `S5` da segunda medida. Os pedidos são outros, de outras conversas, e as datas também.

### Previsão escrita antes

As mesmas da segunda medida, agora com o que ela mostrou no `S5`: no braço `sem`, nenhuma resposta espera; no braço `auto`, mais da metade das respostas espera; no braço `vizinho`, nenhuma espera.

## Paradas da rodada

Valem as regras da [rodada do texto de sistema](../volta-7/texto-de-sistema-2-pre-registro.md), com três filas: a do `S5-nano` e a do `S5`, de 50 blocos de 4 pedidos, e a da espera, de 10 blocos de 20 pedidos.

- As filas do `S5-nano` e do `S5` rodam ao mesmo tempo. A da espera roda sozinha, depois das duas. Cada fila manda um pedido por vez. Enquanto uma fila anda, nenhuma outra medida desta investigação usa a conta. Entre a parte A e a parte B pode rodar o lote da bancada desta volta, que tem pré-registro próprio.
- Bloco interrompido é o que começa e não chega ao fim. Um erro 429, a queda do processo no meio do bloco ou o teto de gasto do bloco interrompem o bloco, e a fila dele para. Outro erro num pedido, como a queda da conexão ou o prazo esgotado, não interrompe o bloco: conta como resposta inválida. Se a fila parar entre dois blocos por outro motivo que não o teto de gasto dela, sem bloco interrompido, ela é solta de novo e segue do bloco seguinte.
- Falha técnica é o erro 429 ou a queda do processo. Cada fila admite uma reposição. Depois da primeira falha técnica, a fila é solta de novo e segue do bloco seguinte, e o bloco interrompido é rodado de novo inteiro depois do último bloco da fila. As respostas que ele já tinha dado ficam fora da conta e são mostradas à parte. A reposição nunca acontece por causa do resultado.
- Uma fila fica incompleta se um bloco dela parar pelo teto de gasto do bloco, se ela parar pelo teto de gasto da fila com bloco por rodar, contando o bloco a repor, se tiver um segundo bloco interrompido por falha técnica ou se o bloco reposto for interrompido. Bloco que caiu sem gravar o resumo conta no gasto da fila pelo teto do bloco. Fila incompleta não roda mais nada. As outras seguem.
- A rodada não é ampliada conforme o resultado. As contagens dela não são somadas às de outras rodadas.

Os tetos de gasto, conferidos antes de cada bloco:

| Fila | Teto do bloco | Teto da fila | Como o teto da fila foi calculado |
|---|---|---|---|
| sondas | R$ 0,05 por sonda | R$ 0,20 | quatro sondas pelo teto de cada uma |
| `S5-nano` | R$ 0,05 | R$ 2,20 | 51 blocos, os 50 e uma reposição, com todo pedido no pior caso: nenhuma entrada vinda do cache, o dobro dos tokens de entrada que o `S5` contou no maior caso, e a saída no limite de 16.384 tokens do pedido |
| `S5` | R$ 0,05 | R$ 0,70 | 51 blocos, com nenhuma entrada vinda do cache e, em todo pedido, a maior entrada e a maior saída vistas nestes casos na medida de referência |
| espera | R$ 0,10 | R$ 0,60 | 11 blocos, as 10 voltas e uma reposição, pelo custo sem cache do pedido mais caro dos dez na execução original |

Somados, os tetos dão R$ 3,70. Para o `S5-nano` não há medida anterior, e por isso o teto dele cobre o limite de saída inteiro em todos os pedidos. O gasto esperado da rodada é bem menor: na medida de referência, os 200 pedidos destes casos com o `S5` custaram cerca de R$ 0,07, com a entrada quase toda vinda do cache, e a segunda medida da espera custou R$ 0,12.

## Conferência

Feita por roteiro antes do primeiro pedido:

- os quatro arquivos de caso têm as somas da tabela, e são os publicados no kit;
- o sorteio refeito dá a sequência do arquivo; cada bloco das duas filas leva os quatro casos, uma vez cada um; cada caso tem 50 pedidos em cada modelo;
- cada ponto das duas filas troca só o modelo e o esforço, e nenhum corpo pede probabilidade por token;
- a escolha dos cinco pedidos da parte B, refeita a partir do tráfego gravado, dá os mesmos cinco;
- em cada um dos dez pedidos da parte B: a execução é do `S5-br-sp` pela Responses, o pedido é de antes do ponto e não foi alterado, o `reasoning` é `{ "effort": "high", "summary": "auto" }`, e todas as chamadas de ferramenta do histórico ficam dentro da pasta da tarefa;
- em cada um deles, os itens de raciocínio do histórico são, como texto e na ordem, os que as respostas anteriores da mesma execução devolveram. O conteúdo cifrado é comparado sem abrir;
- a entrada de cada pedido seguinte começa pela entrada do pedido dele;
- cada corpo do braço `si` é o do pedido sem os itens de raciocínio, e nada mais muda;
- os blocos, os pedidos por ponto e os tetos são os deste texto.

## O que não sai daqui

- Por que o histórico com paradas leva a mais respostas sem chamada, e por que a espera acontece. Quem olha de fora vê a resposta, a espera, o resumo que falta e os tokens que a resposta informa.
- Uma medida do `S5-nano` no Pi. A parte A reenvia pedidos gravados com outro modelo.
- Uma comparação de capacidade entre o `S5-nano` e o `S5`.
- A frequência da espera no uso do `S5-br-sp`. Os cinco pedidos foram escolhidos porque a resposta esperou.
- Uma prova de que o `S5` não mudou, se as quatro comparações não passarem, nem de que mudou, se alguma passar.

## Limites declarados

- A parte A mede um ponto de uma tarefa sintética, a cadeia de 30 passos, numa conversa só, pela Chat Completions. As paradas do histórico são textos escritos para o experimento.
- A medida de referência teve outra agenda: seis casos em rodízio numa ordem fixa, os quatro daqui e dois de outro ponto, com 0,7 segundo de pausa, num processo só. Aqui são quatro casos em blocos de ordem sorteada, com 0,5 segundo de pausa. Uma diferença entre as duas datas pode vir da agenda.
- A documentação diz que o esforço `high` equivale a `xhigh`. A rodada usa `high`, como a medida de referência.
- Com 50 reenvios por caso, o intervalo de 95% de uma taxa tem até cerca de 14 pontos para cada lado.
- O sorteio não iguala as posições dentro do bloco. Na fila do `S5-nano`, o caso com dezoito paradas abre 16 dos 50 blocos e fica na terceira posição em 4. Na do `S5`, ele ocupa cada posição 12 ou 13 vezes. O resultado mostra a contagem de cada caso por posição no bloco, como descrição.
- A parte B usa cinco pedidos de cinco conversas do `S5-br-sp`, de uma tarefa mecânica com contexto pequeno. Com 10 reenvios por ponto, a taxa de um pedido sozinho tem intervalo largo.
- As cinco conversas da parte B são cinco execuções da mesma tarefa, com sementes diferentes, todas da mesma célula da quarta volta.
- As regras que completam a escolha dos cinco pedidos foram escritas nesta rodada. A segunda medida escolheu as execuções à mão.
- Os pedidos seguintes foram escolhidos porque a resposta não esperou, e isso favorece a diferença entre `auto` e `vizinho`.
- Tirar os itens de raciocínio do histórico muda a conversa que o modelo vê, e a resposta pode mudar de forma. A forma das respostas é publicada por braço.
- O reenvio manda um pedido por vez em cada fila, e os cabeçalhos dele, e não os do Pi.
- Os pedidos da parte B foram gravados em 21 de dezembro de 2026, com o Pi 1.8.0.
