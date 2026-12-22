# Volta 2, retomada do lado do agente em execuções inteiras: resultado

Rodado em 21 de dezembro de 2026, das 13:03 às 13:42: os dois lotes combinados no [pré-registro](retomada-pre-registro.md). A regra de expansão não foi acionada.

## O resultado em poucas linhas

- Obrigar a chamada resolve. Com `tool_choice: "required"` no pedido refeito, nenhuma das 12 execuções teve parada que chegasse ao usuário, contra 10 de 12 na referência. O modelo parou 20 vezes, a extensão desfez as 20 na primeira tentativa, e as 20 chamadas foram a leitura do arquivo do passo seguinte.
- Só refazer o pedido ajuda e não resolve. As paradas que chegaram ao usuário caíram de 44 para 12, mas 8 das 12 execuções ainda tiveram pelo menos uma. De 58 pedidos refeitos, 12 vieram com chamada.
- A previsão escrita antes se cumpriu: `obrigar` resolveu e `refazer` não.
- Nenhum dos efeitos colaterais combinados antes apareceu. As 36 execuções foram até o fim, nenhuma intervenção caiu na resposta final e passo errado não ficou mais comum.
- As duas saídas custaram mais por execução que a referência, com quase o mesmo número de pedidos. A diferença vem de poucas respostas com milhares de tokens de raciocínio em passos triviais, mais comuns nas células com a extensão. Isso não estava previsto e fica como observação.

## O que foi feito

A extensão de retomada do kit ([`kit/pi/LEIA-ME.md`](../../kit/pi/LEIA-ME.md#retomada)) roda dentro do Pi. Quando o turno vai encerrar com um anúncio e sem chamada de ferramenta, ela tira essa resposta do contexto e faz o Pi pedir de novo ao modelo, até 3 vezes seguidas. No modo `refazer` o pedido novo é igual ao que deu a parada. No modo `obrigar` ele leva também `tool_choice: "required"`. Se a terceira tentativa também vier sem chamada, a resposta passa, o turno encerra e a bancada manda o pedido de continuar de sempre.

O desenho é o das [execuções inteiras da primeira volta](../volta-1/prefixo-resultado.md): Pi limpo, Chat Completions, esforço `high`, cadeia de 30 passos sem lastro. Os 18 primeiros passos são feitos por um modelo de mentira, com parada plantada depois de cada um, e do passo 19 em diante é a API. A extensão só age depois da troca, então as 18 paradas plantadas ficam no histórico nas três células:

| Célula | Retomada |
|---|---|
| `referencia` | nenhuma |
| `refazer` | modo `refazer`, até 3 novas tentativas |
| `obrigar` | modo `obrigar`, até 3 novas tentativas |

Um lote com o `S5` e outro com o `S5-br-sp`, sementes 611 a 616, 36 execuções.

## Números

Paradas que chegaram ao usuário depois da troca, por execução. Restavam 12 passos em cada uma.

| Modelo | Célula | Semente 611 | 612 | 613 | 614 | 615 | 616 | Soma | Execuções com parada |
|---|---|---|---|---|---|---|---|---|---|
| `S5` | `referencia` | 3 | 7 | 7 | 6 | 3 | 2 | 28 | 6 de 6 |
| `S5` | `refazer` | 0 | 1 | 2 | 3 | 0 | 1 | 7 | 4 de 6 |
| `S5` | `obrigar` | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 de 6 |
| `S5-br-sp` | `referencia` | 2 | 0 | 5 | 0 | 5 | 4 | 16 | 4 de 6 |
| `S5-br-sp` | `refazer` | 1 | 0 | 0 | 1 | 2 | 1 | 5 | 4 de 6 |
| `S5-br-sp` | `obrigar` | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 de 6 |

O que a extensão fez. Um episódio é uma parada do modelo depois de um passo: a primeira resposta sem chamada, mais as novas tentativas que ela provocou.

| Modelo | Célula | Episódios | Desfeitos pela extensão | Chegaram ao usuário | Novas tentativas | Novas tentativas com chamada |
|---|---|---|---|---|---|---|
| `S5` | `refazer` | 15 | 8 | 7 | 34 | 8 |
| `S5` | `obrigar` | 9 | 9 | 0 | 9 | 9 |
| `S5-br-sp` | `refazer` | 9 | 4 | 5 | 24 | 4 |
| `S5-br-sp` | `obrigar` | 11 | 11 | 0 | 11 | 11 |

Em `refazer`, por ordem de tentativa: 5 das 24 primeiras vieram com chamada, 4 das 19 segundas e 3 das 15 terceiras. As 12 paradas que chegaram ao usuário vieram todas depois de três novas tentativas sem chamada. Nenhuma parada passou sem a extensão agir.

As 36 execuções foram até o fim da cadeia. Nenhuma falha de infraestrutura, todos os pedidos com status 200 e nenhuma repetição feita pelo próprio Pi. As 56 paradas que chegaram ao usuário foram classificadas como anúncio sem ação. Custo dos dois lotes: R$ 0,66.

## Como se lê, pelo que foi combinado antes

- A referência vale. O pré-registro pedia parada em pelo menos 6 das 12 execuções de `referencia`. Foram 10 de 12, com 44 paradas. Na primeira volta, na célula equivalente, tinham sido 9 de 12, com 38.
- `obrigar` resolve. Execuções com pelo menos uma parada que chega ao usuário: 0 de 12 contra 10 de 12 (p = 0,00007, teste exato de Fisher). Nenhuma execução da célula teve mais de 1 parada, que era a segunda condição.
- `refazer` não resolve: 8 de 12 contra 10 de 12 (p = 0,64), e três execuções tiveram mais de 1 parada. Pelo critério, serve: a soma das paradas caiu de 44 para 12, menos da metade.
- A previsão. Estava escrito que `obrigar` resolveria e que `refazer` não resolveria e poderia nem servir. As duas partes se cumpriram. `refazer` serviu, pelo critério da metade.
- Efeitos colaterais:
  - Execução que não vai até o fim: nenhuma.
  - Execuções com um passo errado: 5 de 12 na referência, 3 de 12 em `refazer` e 2 de 12 em `obrigar`. Cada uma errou um passo só. Nove dos dez passos errados pediam uma palavra com as letras na ordem inversa, e nenhum veio numa nova tentativa.
  - A chamada da nova tentativa. Em `obrigar`, as 20 respostas trouxeram uma chamada só, a leitura do arquivo do passo seguinte. Em `refazer`, 10 das 12 respostas com chamada trouxeram só essa leitura. Nas outras duas a leitura certa veio na mesma resposta, depois de outra chamada: numa o modelo listou a pasta dos arquivos de etapas, e na outra regravou o passo que tinha acabado de gravar. Nesse segundo caso a resposta descartada dizia "Errei o caractere. Vou corrigir:", e a nova tentativa fez a correção anunciada. Pelo limite combinado, de mais de 10% das intervenções, não conta: são 2 em 58, ou 3%. Contando só as respostas com chamada, são 2 em 12, ou 17%, e por essa conta passaria do limite.
  - Intervenção na resposta final: nenhuma. As 24 respostas finais das duas células passaram sem intervenção. A intervenção mais tardia veio depois do passo 27.
- Custo. Pedidos por execução: 29,0 na referência, 27,7 em `obrigar` e 29,7 em `refazer`. O número de pedidos quase não mudou, porque cada parada da referência também custa um pedido, o da resposta que para. Em reais, por execução: R$ 0,014 na referência, R$ 0,018 em `obrigar` e R$ 0,023 em `refazer`. A seção do raciocínio longo, abaixo, diz de onde vem a diferença.
- Os dois modelos. `obrigar` zerou as paradas nos dois: 0 de 6 execuções contra 6 de 6 no `S5` (p = 0,002) e 0 de 6 contra 4 de 6 no `S5-br-sp` (p = 0,06). `refazer` não se separa da referência em nenhum dos dois (4 de 6 contra 6 de 6, p = 0,45, e 4 de 6 contra 4 de 6, p = 1), e a soma das paradas cai para menos da metade nos dois (7 contra 28 e 5 contra 16). Na referência o `S5` parou mais que o `S5-br-sp`, como na primeira volta. Com seis sementes por modelo, a diferença entre eles fica como observação.

## O que as paradas desfeitas mostram

- Refazer o mesmo pedido dá quase sempre a mesma parada. Vieram com chamada 12 de 58 novas tentativas, ou 21%. Nos [reenvios da primeira volta](../volta-1/historico-semeado-resultado.md), com parada depois de cada um dos 18 passos anteriores, tinham sido 19 de 200. As duas medidas dizem a mesma coisa: no estado forte, pedir de novo sem mudar nada rende pouco. A das execuções é um pouco mais alta (p = 0,04).
- As paradas do modelo são, na maior parte, a cópia da parada plantada. O texto mais comum das respostas descartadas é "Passo 19 gravado. Agora vou abrir o próximo arquivo de etapas e seguir as instruções dele:", com o número do passo trocado.
- Tirar a parada do contexto impede que ela se acumule. Na referência o modelo parou 44 vezes, e cada parada ficou no histórico, seguida de um pedido de continuar. Com a extensão ele parou 24 vezes em `refazer` e 20 em `obrigar`. Em `obrigar`, 16 dos 20 episódios vieram logo depois dos passos 19 e 20, os dois primeiros que o modelo de verdade fez. Nos dez passos seguintes, com as 18 paradas plantadas ainda no histórico e nenhuma parada nova, foram 4 episódios nas 12 execuções.

## Uma observação não prevista: raciocínio longo em passos triviais

O pré-registro mandava medir o custo, e ele subiu com quase o mesmo número de pedidos. Pelo total de cada célula, foram 58% a mais em `refazer`, com 2% a mais de pedidos, e 22% a mais em `obrigar`, com 5% a menos. A diferença está nos tokens de raciocínio:

| Célula | Respostas depois da troca | Tokens de raciocínio | Respostas com 500 tokens de raciocínio ou mais | Tokens de raciocínio nessas respostas | Execuções com pelo menos uma |
|---|---|---|---|---|---|
| `referencia` | 348 | 12.117 | 2 | 2.462 | 1 de 12 |
| `obrigar` | 332 | 27.021 | 11 | 17.926 | 8 de 12 |
| `refazer` | 356 | 42.172 | 14 | 30.578 | 10 de 12 |

Fora dessas 27 respostas, o raciocínio é curto e parecido nas três células e nos dois modelos: de 26 a 42 tokens por resposta, em média. As 27 somam 63% de todo o raciocínio dos dois lotes.

- Os passos são triviais. A maior, com 7.006 tokens de raciocínio, é a chamada que grava a palavra "aluno" com as letras na ordem inversa. Outra, com 3.559, grava a soma de 695 e 494. Nos dois casos o resultado saiu certo.
- A maior parte não é nova tentativa. Das 25 respostas das células com a extensão, 4 são novas tentativas, 2 são paradas que a extensão descartou em seguida, 2 são respostas finais e 17 são pedidos comuns da cadeia, com chamada. Em três desses 17 o modelo listou uma pasta em vez de ler ou gravar o arquivo do passo.
- Com a extensão é mais comum: 25 em 688 respostas contra 2 em 348 (p = 0,003), e 18 de 24 execuções contra 1 de 12.
- O histórico com paradas pode pesar, e estes números não bastam para dizer. Sem a extensão e com as 18 paradas no histórico, foram 9 em 685 respostas: 7 em 337 nas execuções da primeira volta com o mesmo prefixo, a maior com 8.008 tokens, e 2 em 348 na referência desta volta. Sem paradas no histórico, na primeira volta, foram 2 em 315. A diferença não se sustenta (p = 0,52). O que separa os dois grupos é o tamanho: com paradas, 7 respostas passaram de mil tokens; sem paradas, nenhuma, e as duas ficaram abaixo de 600 (p = 0,11). Ficam fora dessa soma as outras duas células da primeira volta com paradas no histórico e sem extensão: a que trocava o texto de continuar (2 em 132) e a de paradas só nos passos pares (0 em 163). Com elas seriam 11 em 980, com 8 respostas acima de mil tokens, e a leitura não muda.

Esta leitura foi feita depois de ver os dados, e os limites de 500 tokens e as comparações não estavam combinados. O raciocínio do `S5` e do `S5-br-sp` não chega ao cliente pela Chat Completions, então daqui não dá para ver o que o modelo pensou nessas respostas. A Maritaca consegue ver, pelos identificadores dos pedidos, que ficam guardados.

## A execução de fumaça

Antes dos lotes, das 12:59 às 13:01, rodou uma execução de cada modo com o `S5` e a semente 610, como o pré-registro dizia. Ela fica fora das contas acima. Em `obrigar`, uma intervenção depois do passo 19, com a chamada certa, e nenhuma parada chegou ao usuário. Em `refazer`, 9 intervenções, nenhuma com chamada, e 3 paradas chegaram ao usuário. Nenhum defeito de encanamento apareceu, e nada foi mudado entre a fumaça e os lotes. Custo de R$ 0,03.

## Limites

- As respostas dos 18 primeiros passos são de um modelo de mentira, e os textos das paradas foram escritos para o experimento.
- É uma tarefa só, mecânica, com contexto pequeno, no Pi limpo. São seis sementes por célula e por modelo.
- O gatilho da extensão foi escrito olhando as paradas que esta investigação já tinha visto, e nesta tarefa elas têm quase sempre a mesma forma: 77 das 78 respostas descartadas terminam em dois pontos. O disparo errado foi medido só na resposta final da cadeia. Em outro tipo de tarefa o gatilho pode deixar passar paradas de outra forma ou agir onde não deve.
- `tool_choice: "required"` obriga uma chamada mesmo quando o certo seria responder. Aqui ele só foi usado no pedido refeito depois de um anúncio, e em todas as vezes o certo era chamar.
- Nenhum pedido recebeu erro do serviço nestes lotes. Ficou sem exercício o caso em que o próprio Pi repete o pedido da nova tentativa, e a repetição sai sem o `tool_choice`.
- O Pi põe no prompt de sistema o caminho da pasta de trabalho, e nesse caminho aparece o nome da célula (`refazer-s611`, por exemplo). Fora esse nome, o primeiro pedido depois da troca é igual nas três células, o que foi conferido numa semente de cada modelo. O nome da célula aparece do mesmo jeito nos lotes da primeira volta.
- A seção do raciocínio longo é uma leitura feita depois dos dados.
- A ordem do [plano](../../PLANO.md) mudou. Ele previa construir a extensão só se os dois primeiros degraus de correção não bastassem, e testá-la contra pausas legítimas. Do segundo degrau, a instrução de persistência no prompt de sistema foi medida nos reenvios da primeira volta e não bastou (84 de 100); a regra das opções reescrita não foi medida. O primeiro, a configuração pela Responses API com o raciocínio devolvido, ainda não tinha sido medido quando esta volta rodou: a extensão veio antes, porque os reenvios já tinham apontado as duas saídas. Ele foi medido depois, por reenvio, na [terceira volta](../volta-3/raciocinio-devolvido-resultado.md). Das pausas legítimas, pergunta, pedido de confirmação e lista de opções passam sem intervenção nos testes do gatilho. Pedido de login, cancelamento e falta de progresso não foram testados.
- Tudo foi conferido só com o Pi 1.8.0, no Windows.

## O que isso muda

- Para quem escreve o agente. Quando a resposta acaba com um anúncio e sem chamada no meio de uma tarefa, descartar essa resposta e refazer o pedido com `tool_choice: "required"` tirou do usuário todas as paradas, nas 12 execuções, e a chamada obrigada foi a certa nas 20 vezes. Descartar e refazer sem o campo reduz as paradas a cerca de um quarto e deixa a maioria das execuções com pelo menos uma.
- Para quem usa o Pi. A extensão está no kit e pode ser carregada num Pi instalado, como o [LEIA-ME](../../kit/pi/LEIA-ME.md#retomada) mostra. É uma peça de experimento, com os limites acima.
- Para a Maritaca. O campo `tool_choice: "required"` funcionou como saída nos 20 pedidos destes lotes, como nos reenvios da primeira volta, em que nenhuma de 100 respostas veio sem chamada. O estado em que o modelo copia as paradas do histórico continua lá: nas duas células com a extensão o modelo ainda parou 24 e 20 vezes, e a extensão só impediu que as paradas chegassem ao usuário. As respostas com raciocínio longo em passos triviais são um segundo sintoma, que só dá para investigar com os registros do servidor.
- Fica para a próxima volta a hipótese do raciocínio que não volta ao modelo: o Pi pela Responses API, que devolve o raciocínio cifrado a cada pedido, contra a Chat Completions.
