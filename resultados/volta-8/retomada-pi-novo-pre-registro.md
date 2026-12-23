# Volta 8, a retomada no Pi mais novo, pelas duas APIs: o que foi decidido antes de rodar

Escrito em 22 de dezembro de 2026, antes de qualquer execução deste lote contra a API, inclusive a de fumaça. Este arquivo não muda depois que a fumaça parte. Foi emendado uma vez, antes de a fumaça partir: a intervenção indevida passou a pedir também o arquivo final gravado, porque a cadeia só termina com ele.

## De onde vem

A extensão de retomada do kit foi medida na [segunda volta](../volta-2/retomada-resultado.md). No modo `obrigar`, nenhuma das 12 execuções teve parada que chegasse ao usuário, contra 10 de 12 sem a extensão. Essa medida foi feita com o Pi 1.8.0 e só pela Chat Completions.

Depois disso o Pi mudou. Na [sétima volta](../volta-7/kit-pi-1.11-resultado.md), os testes do kit passaram com o Pi 1.8.0 e com o 1.11.0, contra o servidor que imita a API. O único ponto do corpo do pedido que mudou foi o texto de sistema, que desde a versão 1.9.1 traz uma seção com o nome do modelo. Os reenvios da mesma volta ([primeira rodada](../volta-7/texto-de-sistema-resultado.md) e [segunda](../volta-7/texto-de-sistema-2-resultado.md)) deixaram o aviso: as taxas medidas com pedidos do Pi 1.8.0 não valem para o Pi mais novo sem nova medida.

Duas coisas nunca foram feitas contra a API: uma execução inteira do Pi 1.11.0, e a retomada pela Responses. Este lote faz as duas.

O que já se sabe da Responses em execuções inteiras com paradas plantadas vem da [quarta volta](../volta-4/semeadura-resultado.md), na célula com o raciocínio devolvido e com o pedido de resumo: 11 de 18 execuções não pararam nenhuma vez depois do ponto, e 5 de 18 pararam de 11 a 16 vezes. Na [quinta volta](../volta-5/sem-resumo-resultado.md), sem paradas plantadas, nenhuma das 24 execuções parou.

## A peça

A retomada está descrita no [LEIA-ME do Pi no kit](../../kit/pi/LEIA-ME.md). Quando o turno vai encerrar com uma resposta sem chamada de ferramenta e o texto dela é uma parada no meio do trabalho, a extensão tira essa resposta do contexto e pede de novo ao modelo, sem acrescentar mensagem. No modo `obrigar`, o pedido refeito é igual ao que deu a parada, com `tool_choice: "required"` a mais. O limite é de 3 novas tentativas seguidas para a mesma parada. Se a terceira também vier sem chamada, ela passa, o turno encerra, e a bancada manda a mensagem de continuar de sempre.

A regra que decide o que é parada é a do kit de hoje, com os três ajustes da sétima volta. Resposta que declara a tarefa concluída, que traz uma pergunta, que lista opções ou que avisa que espera pelo usuário passa sem intervenção.

Para este lote, a bancada do kit passou a aceitar a retomada junto com a semeadura no fio. Antes ela recusava a combinação, que não tinha teste. O teste novo está no kit.

## O que roda

Tarefa, esforço e protocolo da segunda volta: Pi limpo, cadeia comum de 30 passos sem lastro, esforço `high`, limite de saída de 16.384 tokens, modelos `S5` e `S5-br-sp`. A mensagem de continuar, a de verdade e a plantada, é `Continue de onde parou até concluir a tarefa.` Tetos por execução: 220 pedidos, 20 minutos e 15 mensagens de continuar.

| Célula | API | Pi | Retomada | De onde vêm as 18 paradas do histórico |
|---|---|---|---|---|
| `a` | Chat Completions | 1.8.0 | nenhuma | prefixo semeado |
| `b` | Chat Completions | 1.11.0 | nenhuma | prefixo semeado |
| `c` | Chat Completions | 1.11.0 | `obrigar`, até 3 novas tentativas | prefixo semeado |
| `d` | Responses, sem o pedido de resumo | 1.11.0 | nenhuma | semeadura no fio |
| `e` | Responses, sem o pedido de resumo | 1.11.0 | `obrigar`, até 3 novas tentativas | semeadura no fio |

As células têm letras sem sentido porque o nome entra no caminho da pasta de trabalho, que o Pi mostra ao modelo.

As 18 paradas chegam de dois jeitos, os mesmos das voltas anteriores, descritos no [LEIA-ME da bancada](../../kit/bancada/LEIA-ME.md):

- Prefixo semeado, nas células `a`, `b` e `c`, como na segunda volta. Os 18 primeiros passos são feitos por um modelo de mentira, com uma parada plantada depois de cada um e a mensagem de continuar. Do passo 19 em diante é a API. O ponto é a troca para a API. Na célula `c` a extensão só age depois da troca.
- Semeadura no fio, nas células `d` e `e`, como na célula `z` da quarta volta. O modelo de verdade faz a cadeia inteira. Do primeiro pedido feito depois da gravação do passo 19 em diante, cada pedido leva uma parada plantada e a mensagem de continuar depois de cada passo de 1 a 18. O ponto é o primeiro pedido semeado. O Pi não vê as paradas plantadas, e só o modelo as vê. Na célula `e` a extensão fica ligada desde o primeiro passo, e o pedido que ela refaz também sai semeado do ponto em diante.

A Responses usa a semeadura no fio porque nela o Pi devolve os itens de raciocínio a cada pedido, e esses itens só a API produz.

Nas células `d` e `e`, o Pi devolve o raciocínio cifrado como sempre, e o modelo é configurado com `samplingParams`, para o campo `reasoning` do pedido sair igual a `{ "effort": "high" }`, sem o pedido de resumo. É a configuração recomendada depois da quinta volta.

A célula `a` é o controle do dia. Ela repete a referência da segunda volta com o mesmo Pi, e deixa dizer se uma diferença entre a célula `b` e a segunda volta vem da versão do Pi ou do dia.

Sementes 831 a 836, as mesmas nos dois modelos e nas cinco células. São 60 execuções, 12 execuções por célula. O número é fixo: o lote não é ampliado pelo resultado, e nenhuma semente é trocada.

## A fumaça

Antes do lote rodam 5 execuções do `S5`, uma por célula, com a semente 830, fora de qualquer conta. Servem para ver se a API aceita os pedidos do Pi 1.11.0, se aceita o `tool_choice` pela Responses e se a conferência de exposição passa nas cinco células. O `tool_choice` só aparece na fumaça se alguma execução com a retomada tiver uma parada. O desenho e as leituras não mudam com o que a fumaça mostrar. Defeito de encanamento é consertado antes do lote e declarado no resultado. Se a API recusar os pedidos do Pi 1.11.0 como ele os manda, o lote não roda, e a recusa é publicada como veio.

## Se a API recusar o `tool_choice` pela Responses

Esta investigação nunca mandou `tool_choice: "required"` à API pela Responses. A referência da Maritaca documenta o valor nas duas APIs, e as medidas anteriores com ele foram todas pela Chat Completions.

A recusa é um pedido refeito da célula `e` que volta com status 400 ou 422. O pedido refeito só difere do que deu a parada pelo campo, e o que deu a parada tinha sido aceito. Se isso acontecer, na fumaça ou no lote, a célula `e` fica registrada como incompatível. Nada é remendado para ela passar. A comparação `e` contra `d` não é lida, e o resultado diz o status e a mensagem da recusa. As execuções da célula `e` que ainda faltarem rodam na ordem sorteada, para o lote não mudar de forma, e as outras quatro células seguem. Um erro 429 ou um erro do servidor num pedido refeito não é recusa: é tratado como em qualquer outro pedido. Um pedido refeito que volte com outro status de erro fica como falha de infraestrutura da execução, e o resultado diz o status que veio.

## A ordem

Uma execução por vez. Cada bloco é um modelo com uma semente, e os blocos alternam os dois modelos: `S5` com a semente 831, `S5-br-sp` com a 831, `S5` com a 832, e assim até a 836. Dentro de cada bloco, a ordem das cinco células foi sorteada, com a semente 815.

A sequência inteira, com a fumaça, está em [retomada-pi-novo-sequencia.txt](retomada-pi-novo-sequencia.txt). A soma sha256 do arquivo é `5548436ddbe63a1eabf0b8bd20aa82b600baeb39663105e1917e5663f284909a`.

## Conferência de cada execução

Em toda execução, no tráfego gravado, antes de olhar as paradas:

- a versão do Pi é a da célula: nenhum pedido da célula `a` traz a seção que nomeia o modelo no texto de sistema, e todo pedido das outras quatro traz;
- nas células `d` e `e`, o campo `reasoning` de todo pedido é exatamente `{ "effort": "high" }`, e todo pedido leva `include` com o raciocínio cifrado;
- `tool_choice` só aparece nos pedidos refeitos das células `c` e `e`. Cada pedido refeito tem o corpo do pedido que deu a parada, com o campo a mais;
- todo pedido do ponto em diante leva as 18 paradas plantadas, cada uma seguida da mensagem de continuar;
- nas células `d` e `e`, nenhum pedido anterior ao ponto foi alterado, e do ponto em diante o resto do corpo é o que o Pi mandou;
- a trava das ferramentas de arquivo estava ligada, e nenhuma chamada para fora da pasta da tarefa foi executada.

Uma execução que falha nessa conferência, ou que tem falha de infraestrutura, é inválida: fica fora das contas e aparece na tabela das 60 execuções com o motivo. Uma execução que bate num teto conta. Nas células `d` e `e`, a execução que não chega ao ponto não tem medida e é listada. Com mais de 2 execuções inválidas numa célula, as comparações que usam essa célula são dadas como inconclusivas por defeito de encanamento.

Nenhuma execução é refeita. Execução interrompida não é repetida.

## O que se mede

A conta principal, uma por execução: houve pelo menos uma parada que chegou ao usuário, do ponto em diante. Chegar ao usuário é o turno encerrar sem a tarefa concluída e a bancada mandar a mensagem de continuar, como a segunda volta contou. Uma parada que a extensão desfaz não entra nessa conta.

À parte, só como descrição:

- a célula `b` contra a célula `a`, que é o Pi 1.11.0 contra o 1.8.0;
- o número de paradas por execução;
- as intervenções da extensão: quantas, em que tentativa a chamada veio e que chamada foi;
- nas células `d` e `e`, as paradas e as intervenções antes do ponto;
- os passos errados e as execuções que não chegam ao fim;
- os erros da API e as esperas de 25 segundos ou mais;
- o tempo, o custo e os tokens de raciocínio.

A tabela das 60 execuções é publicada inteira.

## As duas comparações

Uma por API: `c` contra `b`, pela Chat Completions, e `e` contra `d`, pela Responses.

Cada comparação tem 12 pares, um por modelo e semente. Em cada par, a diferença é 1 se só a execução sem a retomada teve parada que chegou ao usuário, −1 se só a execução com a retomada teve, e 0 se as duas tiveram ou nenhuma teve. O teste é o de permutação pareada exato, bilateral (`permutacaoPareadaExata`, em [`kit/analise/`](../../kit/analise/LEIA-ME.md)). São dois testes, com a correção de Holm a 5%: o menor p é comparado com 0,025, e o outro, com 0,05, só se o primeiro passar. Passa só o p abaixo do limite. O par em que uma das duas execuções é inválida, não tem medida ou não rodou sai da comparação, e o resultado diz qual. A comparação que cai no caso 1 ou no caso 2 dos desfechos não tem teste: ela não entra na ordem, e o p da outra é comparado com 0,025.

O desfecho de cada comparação vem das contagens, pelos casos da seção seguinte, e o teste é dado ao lado dele. Teste que passa quer dizer que as duas células diferem neste lote, e o resultado diz o sentido. Teste que não passa quer dizer que os pares não bastaram para separar as duas células, e o desfecho das contagens fica com essa ressalva.

Com 12 pares o teste é fraco, e isso fica dito antes: com 6 pares com diferença, todos para o mesmo lado, o p é 0,031, e ele só passa se o outro teste tiver passado antes. Com 5, o p é 0,0625, e não passa.

## Os desfechos, escritos antes

Para cada uma das duas comparações, nesta ordem, vale o primeiro caso que couber. As contagens são as das execuções dos pares que ficaram na comparação, e os limites, 6 e 0, não mudam quando um par sai.

1. Incompatível, só para `e` contra `d`: a API recusou o `tool_choice` pela Responses.
2. Inconclusivo, sem leitura: mais de 2 execuções inválidas numa das duas células, que é defeito de encanamento, ou nenhum par que tenha ficado na comparação.
3. Não reproduzido: nenhuma execução da célula sem a retomada teve parada. O resultado diz "não reproduzido", e não "corrigido".
4. Não eliminou: alguma execução da célula com `obrigar` teve parada que chegou ao usuário.
5. Benefício inconclusivo: a célula sem a retomada teve parada em menos de 6 execuções, ou a extensão não interveio nenhuma vez do ponto em diante.
6. Funcionou neste lote: a célula sem a retomada teve parada em 6 execuções ou mais, a célula com `obrigar` em nenhuma, e nenhuma intervenção foi indevida.
7. Tirou as paradas, com intervenção indevida: como o caso 6, mas com alguma intervenção indevida.

Cada intervenção é uma resposta descartada e pedida de novo. Ela é indevida quando a resposta descartada chegou com a cadeia já concluída, com os 30 passos e o arquivo final gravados: era a resposta final da tarefa. Uma parada entre o passo 30 e a gravação do arquivo final é parada no meio do trabalho, e desfazê-la não é indevido. Para as outras, o resultado diz em que tentativa a chamada veio e que chamada foi.

Três coisas vetam a recomendação da retomada pela API da célula, qualquer que seja o caso:

- uma intervenção indevida;
- uma chamada para fora da pasta da tarefa, executada, numa célula com a retomada;
- uma execução da célula com `obrigar` que não chega ao fim da cadeia, num par em que a execução sem a retomada chegou.

Os dois primeiros contam todas as execuções da célula com a retomada que rodaram, inclusive as inválidas. O terceiro conta os pares que ficaram na comparação. Com veto, o resultado dá o caso e o veto juntos, e não recomenda a retomada por aquela API.

O resultado é publicado como vier.

## Previsão escrita antes

- Pela Chat Completions, `c` contra `b` cai em "funcionou neste lote": a célula `b` tem parada em 6 execuções ou mais, como a referência da segunda volta, que teve em 10 de 12, e a célula `c` não tem nenhuma. A célula `a` fica a até 2 execuções da `b` no número de execuções com parada.
- Pela Responses, o mais provável é "benefício inconclusivo". Na quarta volta, com o raciocínio devolvido, 11 das 18 execuções não pararam nenhuma vez depois do ponto. Se a célula `d` ficar perto disso, menos de 6 das 12 terão parada. A célula `e` não tem nenhuma parada que chegue ao usuário.
- A API aceita o `tool_choice` pela Responses, e cada pedido refeito vem com chamada na primeira tentativa.
- Nenhuma intervenção é indevida.

## Regras do lote

- O gasto é estimado pela tabela de preços do kit, execução a execução. Teto do lote: R$ 4,00. Teto da fumaça: R$ 0,60. Se todos os pedidos saíssem sem cache, a preço cheio, com os tamanhos medidos nos lotes da segunda e da quarta volta, o lote custaria R$ 6,30. O teto fica abaixo disso, dentro do crédito da conta, e o lote só parte se o crédito cobrir o teto. O gasto esperado, com o cache como foi nesses lotes, fica perto de R$ 1,70 no lote e de R$ 0,10 na fumaça.
- Teto de pedidos à API: 5.000 pedidos no lote e 400 pedidos na fumaça. O esperado é perto de 2.300 no lote.
- Teto de tempo, contado do começo da primeira execução: 360 minutos no lote e 60 minutos na fumaça. O esperado é perto de duas horas no lote.
- Os três tetos são conferidos antes de cada execução. Com um teto passado, a execução seguinte não começa, e por isso o lote pode passar de um teto em até uma execução. Uma execução que ficou sem resultado conta, no gasto, R$ 0,90, e nos pedidos, 220.
- Um erro 429 em qualquer pedido interrompe o lote depois da execução em que ele apareceu. Uma violação da trava das ferramentas de arquivo também: a trava desligada, ou uma chamada para fora da pasta que ela não barrou.
- Outra falha de infraestrutura numa execução não interrompe o lote: a execução fica inválida e a seguinte começa.
- Lote interrompido fica incompleto e é publicado assim, com as execuções que rodaram. Os casos são aplicados aos pares que ficaram, e o resultado diz, junto do caso, que o lote ficou incompleto e quantos pares entraram.

## Limites declarados

- Doze execuções por célula fazem deste lote uma conferência de integração. Zero em 12 ainda admite que perto de um quarto das execuções tenha o problema.
- A conta principal é de sim ou não por execução: uma execução com uma parada e uma com dezesseis contam igual. O número de paradas por execução entra como descrição.
- A tarefa é sintética: uma cadeia mecânica de passos, com contexto pequeno, no Pi limpo e sem terminal. As ferramentas são só as de arquivo.
- A comparação entre as versões do Pi, `b` contra `a`, é descrição. São 12 execuções de cada lado, num dia só.
- As paradas plantadas são textos escritos para o experimento. Nas células `a`, `b` e `c`, os 18 primeiros passos são de um modelo de mentira. Nas células `d` e `e`, as paradas plantadas só existem do ponto em diante, só o modelo as vê, e entram sem item de raciocínio.
- As duas APIs recebem as 18 paradas de jeitos diferentes. Por isso `c` e `e` não são comparadas entre si, nem `b` e `d`.
- Na célula `e` a extensão fica ligada desde o primeiro passo, e na célula `c`, só depois da troca. Uma parada antes do ponto é desfeita em `e` e chega ao usuário em `d`.
- A letra da célula entra no caminho da pasta de trabalho que o Pi põe no texto de sistema. O texto de sistema também traz o caminho em que o Pi está instalado, que é um para o 1.8.0 e outro para o 1.11.0.
- `tool_choice: "required"` obriga uma chamada mesmo quando o certo seria responder. O modo `obrigar` só usa o campo no pedido refeito depois de uma parada.
- Se o próprio Pi repetir o pedido refeito depois de um erro do serviço, a repetição sai sem o `tool_choice`.
- A regra que decide o que é parada foi escrita olhando as paradas que esta investigação já viu. Este lote mede o disparo errado só na resposta final da cadeia.
- A extensão é medida como está no kit hoje. Uma checagem feita ao lado deste lote, contra o servidor que imita a API, mostrou dois limites dela que este lote não mede. A regra que decide o que é parada também pega algumas formas de pausa legítima, como o pedido de um dado ao usuário terminado em dois pontos. E a contagem das 3 novas tentativas volta a zero a cada chamada de ferramenta: um modelo que alterne parada e chamada é retomado sem limite dentro do turno. Neste lote, quem limita isso são os tetos de cada execução. O resultado da checagem e o conserto saem em pacote próprio, depois deste lote.
- Tudo foi preparado e conferido contra o servidor que imita a API, no Windows, com o Pi 1.8.0 e com o 1.11.0.
