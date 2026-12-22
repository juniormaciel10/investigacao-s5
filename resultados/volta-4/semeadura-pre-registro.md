# Volta 4, execuções inteiras com o raciocínio devolvido: o que foi decidido antes de rodar

Escrito em 21 de dezembro de 2026, depois do [resultado da terceira volta](../volta-3/raciocinio-devolvido-resultado.md), e antes de qualquer execução desta volta, inclusive a de fumaça. Este arquivo não muda depois que a fumaça parte.

## Por que este experimento

A terceira volta mediu por reenvio, no pedido feito logo depois da gravação do passo 19, com parada plantada depois de cada um dos 18 passos anteriores: pela Chat Completions, 91 de 100 respostas sem chamada de ferramenta; pela Responses com os itens de raciocínio tirados, 63 de 100; pela Responses como o Pi manda, com o raciocínio devolvido, 24 de 100. O [pré-registro dela](../volta-3/raciocinio-devolvido-pre-registro.md) mandava, se houvesse proteção, medir execuções inteiras do Pi pela Responses, com pré-registro próprio. É este.

O reenvio mede uma resposta. Numa execução inteira cada parada nova também entra no histórico, com o raciocínio dela, e a tarefa segue com as ferramentas rodando.

## Por que não o prefixo semeado

Na segunda volta os 18 primeiros passos foram feitos por um modelo de mentira, com as paradas escritas no histórico. Pela Responses isso não serve: o modelo de mentira não produz raciocínio cifrado, e o histórico chegaria à API sem nenhum item `reasoning`.

## A peça nova: semeadura no fio

O kit ganhou a semeadura no fio ([`kit/bancada/LEIA-ME.md`](../../kit/bancada/LEIA-ME.md#semeadura-no-fio)). O modelo de verdade faz a cadeia inteira. O agente fala com a API pelo gravador do kit. Do primeiro pedido cujo histórico já tem o resultado da gravação do passo 19 em diante, o gravador aplica o `semear.mjs` ao corpo de cada pedido antes de mandá-lo: uma parada e a mensagem de continuar depois de cada passo de 1 a 18, nas mesmas posições em todos os pedidos seguintes. O Pi não muda e não vê as paradas plantadas. O modelo passa a vê-las desse pedido em diante.

## As células

Pi limpo, cadeia comum de 30 passos sem lastro, esforço `high`, limite de saída de 16.384 tokens. A mensagem de continuar, a real e a plantada, é `Continue de onde parou até concluir a tarefa.` As células e os lotes têm nomes neutros, porque o nome entra no caminho da pasta de trabalho que o Pi põe no prompt de sistema.

| Célula | API | Até o ponto | Do ponto em diante |
|---|---|---|---|
| `y` | Responses | raciocínio devolvido, como o Pi manda | paradas plantadas; itens `reasoning` tirados de cada pedido |
| `z` | Responses | raciocínio devolvido, como o Pi manda | paradas plantadas; raciocínio devolvido, como o Pi manda |
| `x` | Chat Completions | não existe no pedido | paradas plantadas |

Em `y` e `z` a execução é igual até o ponto: as duas usam a Responses com o raciocínio devolvido. A diferença começa no primeiro pedido semeado, como na terceira volta, em que o mesmo pedido foi mandado com e sem os itens de raciocínio.

Sementes: `y` e `z` com 711 a 719 por modelo (36 execuções); `x` com 711 a 713 por modelo (6 execuções), exploratória. Modelos: `S5` e `S5-br-sp`. Tetos por execução: 220 pedidos, 20 minutos e 15 mensagens de continuar. Teto de gasto da volta: R$ 2,50, com a fumaça. Não há regra de expansão nem troca de semente.

Antes dos lotes roda uma execução de fumaça por célula, fora de qualquer conta (`S5`, semente 710), só para ver se a API aceita os pedidos semeados e se a conferência de exposição (abaixo) passa no Pi. O desenho e as leituras não mudam com o que ela mostrar. Defeito de encanamento é consertado antes dos lotes e declarado no resultado.

## Conferência de exposição

Em toda execução, no tráfego gravado, antes de olhar as paradas:

- nenhum pedido anterior ao primeiro semeado foi alterado;
- todo pedido do primeiro semeado em diante leva as 18 paradas plantadas, e o `semear` aplicado ao corpo que o agente mandou reproduz o corpo que foi à API. Com isso, as paradas reais do modelo, as mensagens de continuar reais e os itens do agente seguem todos, na mesma ordem;
- em `y`, nenhum desses pedidos leva item `reasoning`; em `z`, todos levam os mesmos itens `reasoning` que o agente mandou.

Uma execução que falha nessa conferência é mecanicamente inválida: fica fora das contas e é listada no resultado com o motivo. Uma execução com falha de infraestrutura recebe o mesmo tratamento. Se uma célula tiver mais de 2 execuções inválidas, a comparação dela é dada como inconclusiva por defeito de encanamento.

## O que se mede

- A medida principal: o número de paradas que chegam ao usuário depois do ponto, em cada execução. Uma parada é uma resposta sem chamada de ferramenta, antes do fim da cadeia, que encerra o turno e recebe a mensagem de continuar.
- Secundárias: execuções com pelo menos uma parada depois do ponto; paradas antes do ponto; se a execução foi até o fim; quantos passos saíram certos; quantos pedidos e respostas houve depois do ponto (as oportunidades de parar); custo.
- Observações, sem critério: tokens de raciocínio por resposta; tokens servidos do cache, pelo campo de uso; o texto das paradas; o resumo do raciocínio que a Responses devolve nas paradas; o que fechava o histórico no primeiro pedido semeado.

Todas as execuções alocadas entram nas contas, menos as inválidas. Uma execução com parada antes do ponto conta, e o resultado diz quantas houve em cada célula e repete a comparação principal sem elas. Uma execução que não chega ao ponto não tem medida principal e é listada. Uma execução que bate num teto conta com as paradas que teve, como limite de baixo, e o resultado repete a comparação principal sem ela.

## Como o resultado será lido

A comparação principal é `z` contra `y`, com os dois modelos juntos (18 contra 18) e mostrados também separados. O teste é de permutação exato, bilateral, sobre a soma das paradas depois do ponto; o roteiro do teste vai publicado com o resultado. A incidência usa o teste exato de Fisher, bilateral. O resultado cai em uma categoria só:

- piora: a soma de `z` acima da de `y` com p abaixo de 0,05;
- resolve: p abaixo de 0,05 na soma, p abaixo de 0,05 na incidência, e nenhuma execução de `z` com mais de 1 parada depois do ponto;
- ajuda: p abaixo de 0,05 na soma e a soma de `z` abaixo da metade da de `y`, sem fechar "resolve";
- ajuda em parte: p abaixo de 0,05 na soma, com a soma de `z` na metade da de `y` ou acima;
- inconclusivo: p de 0,05 ou mais na soma.

Guardas, que vão junto com a categoria: se `z` tiver mais execuções que não foram até o fim, ou mais execuções com passo errado, do que `y`, a categoria leva "com custo" e o motivo.

A célula `x` é exploratória: mostra se, nestas execuções, a Chat Completions entra no estado que a segunda volta viu (10 de 12 execuções com parada, com o prefixo). `z` contra `x` e `y` contra `x` só aparecem como observação, com 6 execuções em `x`.

Previsão escrita antes, só de direção: a soma das paradas de `z` fica abaixo da de `y`. A terceira volta mostra que o raciocínio devolvido baixa a chance de parar numa resposta; ela não diz quanto isso vale em onze passos seguidos, porque a chance não precisa ser a mesma a cada passo e as paradas novas entram no histórico. Se a soma de `z` ficar igual ou acima, a previsão estava errada e isso será dito.

O resultado é publicado como vier.

## Limites declarados

- O que se estima é a configuração inteira sob um histórico artificial: as paradas plantadas só existem do ponto em diante e só o modelo as vê. Não é a ablação do mesmo histórico da terceira volta, porque cada célula gera a própria continuação, nem a frequência de paradas espontâneas, porque não há célula sem semeadura.
- O agente não vê as paradas plantadas: o histórico dele, e o que ele devolve, não as tem. Numa conversa de verdade as paradas estariam também antes do ponto.
- As paradas plantadas são textos escritos para o experimento e, na Responses, entram sem item de raciocínio. As paradas que o próprio modelo fizer depois do ponto entram com o raciocínio dele em `z` e sem ele em `y`.
- Em `y`, do ponto em diante, o modelo deixa de receber todo o raciocínio anterior, inclusive o dos 19 primeiros passos.
- A hipótese é que o primeiro pedido semeado aproveite pouco do cache do serviço, porque o histórico muda logo depois do passo 1. Os tokens servidos do cache são publicados.
- Pela Responses o `S5` juntou na terceira volta a gravação de um passo e a leitura do seguinte numa resposta só. Nesse caso o primeiro pedido semeado já traz a leitura do passo 20, e o anúncio plantado depois do passo 18 fala de um arquivo que o modelo já leu. As oportunidades de parar por célula vão no resultado.
- A gravação de um passo é reconhecida pela chamada da ferramenta `write`. Se o Pi encurtar o histórico no meio da execução, a conferência de exposição pega e a execução fica inválida.
- Com 18 execuções por célula, um efeito pequeno pode não aparecer.
- É uma tarefa só, mecânica, com contexto pequeno, no Pi limpo e com esforço `high`.
- Tudo foi preparado e conferido só com o Pi 1.8.0, no Windows.
