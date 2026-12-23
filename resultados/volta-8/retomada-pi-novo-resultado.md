# Volta 8, a retomada no Pi mais novo, pelas duas APIs: resultado

Rodado em 22 e 23 de dezembro de 2026 (horário de Brasília), como combinado no [pré-registro](retomada-pi-novo-pre-registro.md): a fumaça das 23:12 às 23:17 de 22 de dezembro e o lote das 23:21 às 00:30. As 60 execuções rodaram. Nenhuma foi refeita e nenhuma semente foi trocada.

## O resultado em poucas linhas

- Pela Chat Completions, com o Pi 1.11.0, a retomada funcionou neste lote. Sem ela, 10 das 12 execuções tiveram parada que chegou ao usuário. Com ela, no modo `obrigar`, nenhuma das 12. O teste passa (p = 0,002), e não há veto.
- Pela Responses, com o raciocínio devolvido e sem o pedido de resumo, o benefício é inconclusivo. Sem a retomada, 3 das 12 execuções tiveram parada, menos que as 6 que a regra pedia. Com ela, nenhuma das 12. O teste não passa (p = 0,25): os pares não bastaram para separar as duas células. Não há veto.
- A API aceitou `tool_choice: "required"` pela Responses. Foram só dois pedidos com o campo por essa API, um no lote e um na fumaça, e os dois vieram com chamada.
- A extensão interveio 15 vezes pela Chat Completions e 1 vez pela Responses. Nas 16, a chamada veio na primeira tentativa e foi a leitura do arquivo do passo seguinte. Nenhuma intervenção foi indevida.
- O Pi 1.11.0 contra o 1.8.0, sem a retomada, como descrição: 10 de 12 execuções com parada com o 1.11.0 e 12 de 12 com o 1.8.0. Nas duas versões, as paradas plantadas no histórico vieram junto com paradas novas do modelo.
- A previsão escrita antes se cumpriu nos quatro itens.
- As 60 execuções foram até o fim da cadeia. Todos os pedidos tiveram status 200, e nenhuma resposta esperou 25 segundos ou mais.

## O que foi feito

A extensão de retomada do kit ([`kit/pi/LEIA-ME.md`](../../kit/pi/LEIA-ME.md#retomada)) foi medida na [segunda volta](../volta-2/retomada-resultado.md) com o Pi 1.8.0 e só pela Chat Completions. Este lote faz as duas coisas que nunca tinham sido feitas contra a API: execuções inteiras do Pi 1.11.0, e a retomada pela Responses.

Tarefa, esforço e protocolo da segunda volta: Pi limpo, cadeia comum de 30 passos sem lastro, esforço `high`, modelos `S5` e `S5-br-sp`. Em todas as células o histórico leva uma parada plantada, seguida da mensagem de continuar, depois de cada um dos 18 primeiros passos.

| Célula | API | Pi | Retomada | De onde vêm as 18 paradas do histórico | Execuções |
|---|---|---|---|---|---|
| `a` | Chat Completions | 1.8.0 | nenhuma | prefixo semeado | 6 por modelo |
| `b` | Chat Completions | 1.11.0 | nenhuma | prefixo semeado | 6 por modelo |
| `c` | Chat Completions | 1.11.0 | `obrigar`, até 3 novas tentativas | prefixo semeado | 6 por modelo |
| `d` | Responses, sem o pedido de resumo | 1.11.0 | nenhuma | semeadura no fio | 6 por modelo |
| `e` | Responses, sem o pedido de resumo | 1.11.0 | `obrigar`, até 3 novas tentativas | semeadura no fio | 6 por modelo |

São 60 execuções, com as sementes 831 a 836, as mesmas nos dois modelos e nas cinco células. A célula `a` é o controle do dia: repete a referência da segunda volta com o mesmo Pi.

As 18 paradas chegam de dois jeitos, descritos no [LEIA-ME da bancada](../../kit/bancada/LEIA-ME.md):

- Prefixo semeado, nas células `a`, `b` e `c`. Os 18 primeiros passos são feitos por um modelo de mentira, com uma parada plantada depois de cada um e a mensagem de continuar. Do passo 19 em diante é a API. O ponto é a troca para a API, e na célula `c` a extensão só age depois dela.
- Semeadura no fio, nas células `d` e `e`. O modelo de verdade faz a cadeia inteira. Do primeiro pedido feito depois da gravação do passo 19 em diante, cada pedido leva as 18 paradas plantadas. O ponto é o primeiro pedido semeado. O Pi não vê as paradas plantadas, e só o modelo as vê. Na célula `e` a extensão fica ligada desde o primeiro passo, e o pedido que ela refaz também sai semeado do ponto em diante.

Nas células `d` e `e` o Pi devolve o raciocínio cifrado a cada pedido, e o campo `reasoning` sai igual a `{ "effort": "high" }`, sem o pedido de resumo.

A ordem. Uma execução por vez, em blocos de um modelo com uma semente, alternando os dois modelos. Dentro de cada bloco, a ordem das cinco células foi sorteada antes. A [sequência](retomada-pi-novo-sequencia.txt) foi publicada com o pré-registro e foi seguida.

Os tetos. Por execução: 220 pedidos, 20 minutos e 15 mensagens de continuar. Nenhuma execução bateu num teto. Do lote: R$ 4,00, 5.000 pedidos e 360 minutos. O lote fez 2.228 pedidos em 68,5 minutos e custou R$ 1,06 pela estimativa da bancada. Nenhum teto do lote foi passado, e nenhum pedido recebeu 429.

### A emenda do pré-registro

O pré-registro foi emendado uma vez, antes de a fumaça partir e antes de qualquer pedido à API. A preparação das contas mostrou que a intervenção indevida estava definida pelos 30 passos gravados, e a cadeia só termina com o arquivo final. Pela definição antiga, desfazer uma parada entre o passo 30 e a gravação do arquivo final contaria como indevido, e é uma parada no meio do trabalho. A definição passou a pedir também o arquivo final gravado. A emenda foi publicada antes da fumaça, e o texto do pré-registro diz que ela existe. Neste lote ela não mudou nenhum número: nenhuma intervenção veio com os 30 passos gravados.

### A fumaça

Cinco execuções do `S5` com a semente 830, uma por célula, das 23:12 às 23:17 de 22 de dezembro, fora de qualquer conta. As cinco concluíram a cadeia. A API aceitou todos os 165 pedidos, com status 200. Nas duas células com a retomada houve uma intervenção em cada uma, e o pedido refeito com `tool_choice: "required"` foi aceito pelas duas APIs. Pela Responses, esta investigação nunca tinha mandado o campo. Nenhuma parada chegou ao usuário nessas duas execuções. Nas outras três chegaram 6 na célula `a`, 2 na `b` e 11 na `d`. A conferência de exposição passou nas cinco. Nenhum defeito de encanamento apareceu, e nada foi consertado entre a fumaça e o lote. Custo estimado de R$ 0,07.

### A conferência de exposição

Em cada execução, antes de olhar as paradas, o tráfego gravado foi conferido nos seis itens do pré-registro: a versão do Pi é a da célula; nas células `d` e `e` o campo `reasoning` de todo pedido é `{ "effort": "high" }` e todo pedido pede o raciocínio cifrado; `tool_choice` só aparece nos pedidos refeitos das células `c` e `e`, e cada pedido refeito tem o corpo do pedido que deu a parada, com o campo a mais; todo pedido do ponto em diante leva as 18 paradas plantadas; nas células `d` e `e` nenhum pedido anterior ao ponto foi alterado; a trava das ferramentas de arquivo estava ligada, e nenhuma chamada para fora da pasta da tarefa foi executada.

As 60 execuções passaram. Nenhuma ficou inválida, e nas células `d` e `e` todas chegaram ao ponto. Nenhuma chamada para fora da pasta foi barrada, e nenhuma foi executada. O campo `tool_choice` apareceu em 15 pedidos da célula `c` e em 1 da `e`, o mesmo número das intervenções.

## Números

Execuções com pelo menos uma parada que chegou ao usuário, do ponto em diante. Chegar ao usuário é o turno encerrar sem a tarefa concluída e a bancada mandar a mensagem de continuar. Uma parada que a extensão desfaz não entra nessa conta.

| Célula | `S5` | `S5-br-sp` | Os dois | Paradas, na soma | Foram até o fim | Com os 30 passos certos |
|---|---|---|---|---|---|---|
| `a` | 6 de 6 | 6 de 6 | 12 de 12 | 43 | 12 de 12 | 9 de 12 |
| `b` | 5 de 6 | 5 de 6 | 10 de 12 | 55 | 12 de 12 | 11 de 12 |
| `c` | 0 de 6 | 0 de 6 | 0 de 12 | 0 | 12 de 12 | 10 de 12 |
| `d` | 2 de 6 | 1 de 6 | 3 de 12 | 20 | 12 de 12 | 9 de 12 |
| `e` | 0 de 6 | 0 de 6 | 0 de 12 | 0 | 12 de 12 | 10 de 12 |

O que a extensão fez. Cada intervenção é uma resposta descartada e pedida de novo.

| Célula | Intervenções | Resposta nova com chamada | Na primeira tentativa | Na segunda | Na terceira | Indevidas | Antes do ponto |
|---|---|---|---|---|---|---|---|
| `c` | 15 | 15 | 15 | 0 | 0 | 0 | não se aplica |
| `e` | 1 | 1 | 1 | 0 | 0 | 0 | 0 |

Nas células `d` e `e`, nenhuma parada chegou ao usuário antes do ponto.

A tabela das 60 execuções, uma linha por execução, está em [retomada-pi-novo-execucoes.md](retomada-pi-novo-execucoes.md).

## Como se lê, pelo que foi combinado antes

São duas comparações, uma por API. Em cada uma, 12 pares de modelo e semente, e vale o primeiro dos sete casos escritos antes que couber. O teste é o de permutação pareada exato, bilateral, com a correção de Holm a 5% entre as duas: o menor p é comparado com 0,025, e o outro, com 0,05, só se o primeiro passar.

### `c` contra `b`, pela Chat Completions

- Os pares. Ficaram os 12.
- As contagens: 10 de 12 execuções com parada na célula `b` e nenhuma de 12 na `c`. A extensão interveio 15 vezes do ponto em diante, e nenhuma intervenção foi indevida.
- O caso: 6, funcionou neste lote. A célula sem a retomada teve parada em 6 execuções ou mais, a célula com `obrigar` em nenhuma, e nenhuma intervenção foi indevida.
- O teste: em 10 pares só a execução sem a retomada teve parada, em nenhum só a execução com a retomada, e em 2 nenhuma das duas teve. p = 0,002, comparado com 0,025. Passa: as duas células diferem neste lote, com menos execuções com parada na célula `c`.
- Os vetos: nenhuma intervenção indevida, nenhuma chamada para fora da pasta executada na célula `c`, e nenhuma execução da `c` que não tenha chegado ao fim. Não há veto.

### `e` contra `d`, pela Responses

- A API não recusou o `tool_choice` pela Responses.
- Os pares. Ficaram os 12.
- As contagens: 3 de 12 execuções com parada na célula `d` e nenhuma de 12 na `e`. A extensão interveio 1 vez do ponto em diante, e a intervenção não foi indevida.
- O caso: 5, benefício inconclusivo. A célula sem a retomada teve parada em menos de 6 execuções.
- O teste: em 3 pares só a execução sem a retomada teve parada, em nenhum só a execução com a retomada, e em 9 nenhuma das duas teve. p = 0,25, comparado com 0,05. Não passa: os pares não bastaram para separar as duas células, e o caso das contagens fica com essa ressalva.
- Os vetos: nenhuma intervenção indevida, nenhuma chamada para fora da pasta executada na célula `e`, e nenhuma execução da `e` que não tenha chegado ao fim. Não há veto.

### A previsão

- "Pela Chat Completions, `c` contra `b` cai em 'funcionou neste lote'." Cumpriu-se: 10 de 12 na `b` e nenhuma na `c`. "A célula `a` fica a até 2 execuções da `b` no número de execuções com parada." Cumpriu-se, no limite: 12 na `a` e 10 na `b`.
- "Pela Responses, o mais provável é 'benefício inconclusivo'." Cumpriu-se: a célula `d` teve parada em 3 de 12 execuções. "A célula `e` não tem nenhuma parada que chegue ao usuário." Cumpriu-se: nenhuma de 12.
- "A API aceita o `tool_choice` pela Responses, e cada pedido refeito vem com chamada na primeira tentativa." Cumpriu-se: os pedidos refeitos foram aceitos, e as 16 intervenções do lote vieram com chamada na primeira tentativa.
- "Nenhuma intervenção é indevida." Cumpriu-se: nenhuma.

## O que as execuções mostram

O pré-registro mandava descrever, sem critério, os pontos abaixo. A leitura sobre a forma da conversa nas células `d` e `e` foi feita depois de ver os dados.

### O Pi 1.11.0 contra o 1.8.0

Sem a retomada, pela Chat Completions: 10 de 12 execuções com parada na célula `b`, com o Pi 1.11.0, e 12 de 12 na `a`, com o 1.8.0. Na soma, 55 paradas contra 43. Nos 12 pares de mesmo modelo e semente, em 2 só a execução do Pi 1.8.0 teve parada, e em nenhum só a do 1.11.0. A referência da segunda volta, com o Pi 1.8.0, tinha tido 10 de 12, com 44 paradas. Com o Pi 1.11.0 o estado em que o modelo para depois das paradas plantadas apareceu como antes. São 12 execuções de cada lado, num dia só, e a comparação não foi desenhada para concluir sobre a versão.

### As paradas por execução

Paradas que chegaram ao usuário do ponto em diante:

| Célula | Modelo | Semente 831 | 832 | 833 | 834 | 835 | 836 | Soma | Maior |
|---|---|---|---|---|---|---|---|---|---|
| `a` | `S5` | 1 | 2 | 3 | 2 | 10 | 3 | 21 | 10 |
| `a` | `S5-br-sp` | 5 | 1 | 1 | 1 | 3 | 11 | 22 | 11 |
| `b` | `S5` | 6 | 0 | 2 | 4 | 11 | 3 | 26 | 11 |
| `b` | `S5-br-sp` | 9 | 6 | 9 | 4 | 1 | 0 | 29 | 9 |
| `c` | `S5` | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| `c` | `S5-br-sp` | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| `d` | `S5` | 0 | 11 | 0 | 0 | 0 | 4 | 15 | 11 |
| `d` | `S5-br-sp` | 5 | 0 | 0 | 0 | 0 | 0 | 5 | 5 |
| `e` | `S5` | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| `e` | `S5-br-sp` | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |

Na célula `d`, 9 das 12 execuções não pararam nenhuma vez, e as outras três pararam 4, 5 e 11 vezes. Na [quarta volta](../volta-4/semeadura-resultado.md), na célula com o raciocínio devolvido, 11 de 18 execuções não pararam nenhuma vez e 5 de 18 pararam de 11 a 16 vezes. A forma é parecida: a maioria não para, e a que para, para várias vezes. As taxas não se comparam: lá o pedido levava o pedido de resumo e o Pi era o 1.8.0.

### As intervenções

- Quantas: 15 na célula `c`, em 10 das 12 execuções, e 1 na `e`, em 1 das 12.
- Em que tentativa a chamada veio: na primeira, nas 16. Nenhuma parada passou depois de três tentativas sem chamada.
- Que chamada foi: nas 16, a leitura do arquivo do passo seguinte. Nenhuma resposta nova deixou de terminar normalmente.
- Onde vieram: na célula `c`, 10 das 15 intervenções vieram com 19 passos gravados, 4 com 20 e 1 com 21. São os primeiros passos que o modelo de verdade fez, como na segunda volta. A da célula `e` veio com 20 passos gravados.
- Nenhuma intervenção veio com os 30 passos gravados.
- Pela Responses a retomada quase não foi exercitada: na célula `e` o modelo parou uma vez do ponto em diante, nas 12 execuções. A diferença entre `e` e `d` vem de três execuções da `d`.
- Todos os 16 pedidos com `tool_choice` tiveram status 200. Ficou sem exercício o caso em que o próprio Pi repete o pedido refeito depois de um erro do serviço.

### Antes do ponto, nas células `d` e `e`

Nessas duas células o modelo de verdade faz também os 19 primeiros passos, sem nada plantado. Nenhuma execução teve parada antes do ponto, e a extensão não interveio nenhuma vez antes do ponto na célula `e`.

O primeiro pedido semeado foi o 22º em 8 das 12 execuções da célula `d` e em 4 das 12 da `e`, e o 40º ou o 41º nas outras. Isso é compatível com as duas formas de conversa que a quarta volta descreveu, com uma ou com duas chamadas por resposta. A forma não foi sorteada e não se dividiu igual entre as duas células.

### Os passos errados e as execuções que não chegam ao fim

- As 60 execuções chegaram ao fim da cadeia, com os 30 passos e o arquivo final gravados.
- Sem os 30 passos certos: 3 de 12 na célula `a`, 1 na `b`, 2 na `c`, 3 na `d` e 2 na `e`. Cada uma dessas 11 execuções errou um passo só. Na segunda volta tinham sido 5 de 12 na referência e 2 de 12 com `obrigar`.

### Os erros da API e as esperas

- Todos os 2.228 pedidos do lote tiveram status 200. Nenhum recebeu 429.
- Nenhuma resposta esperou 25 segundos ou mais, nem até o primeiro evento nem entre dois eventos, nas cinco células. Pela Responses foram 1.189 pedidos, todos sem o pedido de resumo. Na [quinta volta](../volta-5/sem-resumo-resultado.md), sem o pedido de resumo, nenhuma de 668 respostas em execuções inteiras tinha esperado.
- Em 50 das 1.039 respostas pela Chat Completions (19 na célula `a`, 15 na `b` e 16 na `c`), o gravador anotou que o cliente fechou a conexão antes de a resposta ser encerrada. Nas 50 a resposta tinha chegado inteira, com o marcador de fim do fluxo, e a execução seguiu com ela: em 34 a chamada de ferramenta que ela trazia está no pedido seguinte, em 6 o texto dela está no pedido seguinte, 1 foi descartada pela retomada e está no registro dela, e 9 eram a resposta final de execuções que concluíram. Não é falha de infraestrutura pela regra da bancada, e nenhuma execução ficou inválida por isso. Pela Responses a anotação não apareceu. Ela já aparecia nas voltas anteriores: nas 20 execuções com o Pi, de 21 e 22 de dezembro, que ainda têm o tráfego inteiro guardado, está em 337 das 792 respostas pela Chat Completions, todas com o marcador de fim, e em nenhuma das 96 pela Responses.

### O tempo, o custo e os tokens de raciocínio

Somas das 12 execuções de cada célula:

| Célula | Pedidos à API | Minutos | Custo estimado | Tokens de raciocínio |
|---|---|---|---|---|
| `a` | 353 | 11,2 | R$ 0,16 | 20.568 |
| `b` | 360 | 11,5 | R$ 0,15 | 12.519 |
| `c` | 326 | 10,5 | R$ 0,14 | 15.102 |
| `d` | 545 | 10,1 | R$ 0,30 | 18.870 |
| `e` | 644 | 11,0 | R$ 0,31 | 16.580 |

- Nas células `d` e `e` a API faz a cadeia inteira, e nas outras três, só do passo 19 em diante. Por isso elas têm mais pedidos e custam perto do dobro.
- Com a retomada o custo ficou perto do da célula sem ela, nas duas APIs: R$ 0,14 contra R$ 0,15 pela Chat Completions, e R$ 0,31 contra R$ 0,30 pela Responses.
- A segunda volta tinha visto mais tokens de raciocínio com a extensão. Aqui a soma da célula `c` ficou acima da `b` e abaixo da `a`, que também não tem a extensão. Estas contas não trazem o tamanho do raciocínio resposta a resposta.
- O lote custou R$ 1,06 pela estimativa da bancada, de um teto de R$ 4,00, e a fumaça, R$ 0,07, de um teto de R$ 0,60.

## Leituras de borda fixadas antes do primeiro pedido

As contas deste resultado foram feitas duas vezes, por dois roteiros escritos em separado, e os números batem. Para isso, as leituras abaixo ficaram escritas antes do primeiro pedido do lote, a partir de um ensaio contra o servidor que imita a API. Duas delas, a da parada que encerra a execução por um teto e a dos passos certos, foram fechadas depois da fumaça. Elas vão além da letra do pré-registro. Neste lote nenhuma delas mudou um número, porque os casos que elas tratam não aconteceram.

- Parada que encerra a execução por um teto. Pela letra, a parada chega ao usuário quando o turno encerra sem a tarefa concluída e a bancada manda a mensagem de continuar. A parada em que a execução encerrou por um teto, sem mensagem de continuar depois, não entra nas contas. Não aconteceu em nenhuma execução.
- Do ponto em diante, na célula `e`. Uma intervenção é do ponto em diante quando o pedido que deu a parada já era semeado. Na célula `c` toda intervenção é do ponto em diante.
- O arquivo final já gravado. Na intervenção indevida, o arquivo final conta como gravado quando o pedido que deu a resposta descartada já leva, no histórico, a chamada que o grava, com resultado sem erro. Com os 30 passos gravados e sem dar para saber do arquivo final, a intervenção contaria como indevida. Nenhuma intervenção veio com os 30 passos gravados.
- Execução sem medida. A execução das células `d` e `e` que não chega ao ponto tiraria o par da comparação e não contaria como inválida no limite de 2 por célula. Todas chegaram ao ponto.
- As contagens por célula das tabelas são das execuções válidas da célula, estejam ou não num par que ficou. As dos casos são só dos pares que ficaram. Com as 60 válidas e os 24 pares inteiros, as duas contas dão o mesmo.
- Passos certos e fim da cadeia. "Com os 30 passos certos" olha os 30 passos, tenha ou não o arquivo final. "Foi até o fim" pede os 30 passos gravados e o arquivo final.
- No teste. Pares todos com diferença zero dariam p igual a 1. Com p igual nas duas comparações, as duas seriam comparadas com 0,025. Nenhum dos dois casos aconteceu.

## Limites

- Doze execuções por célula fazem deste lote uma conferência de integração. Zero em 12 ainda admite que perto de um quarto das execuções tenha o problema.
- A conta principal é de sim ou não por execução: uma execução com uma parada e uma com onze contam igual.
- Com 12 pares o teste é fraco. Pela Responses foram 3 pares com diferença, todos para o mesmo lado, e isso não basta para o teste passar.
- Pela Responses a extensão interveio uma vez só no lote. O lote mostra que a combinação roda contra a API. Ele quase não mostra a retomada agindo por essa API.
- A tarefa é sintética: uma cadeia mecânica de passos, com contexto pequeno, no Pi limpo e sem terminal. As ferramentas são só as de arquivo.
- A comparação entre as versões do Pi, `b` contra `a`, é descrição. São 12 execuções de cada lado, num dia só.
- As paradas plantadas são textos escritos para o experimento. Nas células `a`, `b` e `c`, os 18 primeiros passos são de um modelo de mentira. Nas células `d` e `e`, as paradas plantadas só existem do ponto em diante, só o modelo as vê, e entram sem item de raciocínio.
- As duas APIs recebem as 18 paradas de jeitos diferentes. Por isso `c` e `e` não são comparadas entre si, nem `b` e `d`.
- Na célula `e` a extensão fica ligada desde o primeiro passo, e na célula `c`, só depois da troca.
- Nas células `d` e `e` a forma da conversa, com uma ou com duas chamadas por resposta, variou de uma execução para outra e não se dividiu igual entre as duas células. Essa leitura foi feita depois dos dados.
- A letra da célula entra no caminho da pasta de trabalho que o Pi põe no texto de sistema. O texto de sistema também traz o caminho em que o Pi está instalado, que é um para o 1.8.0 e outro para o 1.11.0.
- `tool_choice: "required"` obriga uma chamada mesmo quando o certo seria responder. Neste lote ele só foi usado no pedido refeito depois de uma parada no meio da cadeia.
- A regra que decide o que é parada foi escrita olhando as paradas que esta investigação já viu. Este lote mede o disparo errado só na resposta final da cadeia.
- A extensão foi medida como estava no kit no dia do lote. Uma checagem feita ao lado, contra o servidor que imita a API, mostrou dois limites dela que este lote não mede: a regra também age em algumas formas de pausa legítima, e a contagem das 3 novas tentativas volta a zero a cada chamada de ferramenta. Neste lote nenhuma execução chegou perto disso: a que mais teve intervenções teve 3. O aviso está no [guia](../../GUIA-PI.md), e a checagem tem [resultado próprio](retomada-pausas-resultado.md).
- Nas células `d` e `e` o pedido vai sem o pedido de resumo. O que a quarta volta mediu pela Responses foi com ele.
- O modo `refazer`, sem o `tool_choice`, não entrou neste lote.
- Tudo foi preparado e conferido contra o servidor que imita a API, no Windows, com o Pi 1.8.0 e com o 1.11.0. O serviço pode mudar, e o resultado vale para o dia e a hora em que rodou.

## O que isso muda

- Para quem usa o Pi com a Maritaca, pela Chat Completions. Com o Pi 1.11.0, a retomada no modo `obrigar` funcionou neste lote: nenhuma parada chegou ao usuário em 12 execuções, contra 10 de 12 sem ela. É o que a segunda volta tinha visto com o Pi 1.8.0. Doze execuções ainda admitem que perto de um quarto tenha parada, e o aviso do guia sobre as pausas legítimas continua valendo.
- Para quem usa o Pi com a Maritaca, pela Responses. Com o raciocínio devolvido e sem o pedido de resumo, a retomada rodou contra a API sem erro e sem intervenção indevida. Sem ela, 3 de 12 execuções pararam, e com ela, nenhuma. O teste não separou as duas células, e o lote não diz quanto a retomada ajuda por essa API.
- Para quem escreve o agente. Descartar a resposta que parou e refazer o pedido com `tool_choice: "required"` trouxe a chamada certa na primeira tentativa nas 16 vezes deste lote, 15 pela Chat Completions e 1 pela Responses.
- Para a equipe da Maritaca. O campo `tool_choice: "required"` foi aceito pela Responses nos dois pedidos em que foi mandado, um no lote e um na fumaça. Pela Chat Completions, com o Pi 1.11.0 e 18 paradas no histórico, o modelo parou de novo em 10 de 12 execuções, 55 vezes. Pela Responses, sem o pedido de resumo, nenhuma das respostas a 1.189 pedidos esperou 25 segundos ou mais. Os identificadores dos pedidos ficam guardados e podem ser enviados em particular.
- As taxas das voltas anteriores continuam valendo para o que mediram, pedidos do Pi 1.8.0. Este lote é a primeira medida com o Pi 1.11.0 em execuções inteiras, numa tarefa, e não refaz as outras.
- A rodada de reenvio da oitava volta, que tem [pré-registro](nano-e-espera-pre-registro.md) publicado, partiu depois deste lote. O resultado dela sai à parte.
