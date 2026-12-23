# Volta 8, os casos do kit no S5-nano e a espera de 30 segundos no S5-br-sp: resultado

Rodado em 23 de dezembro de 2026 (horário de Brasília), como combinado no [pré-registro](nano-e-espera-pre-registro.md): as quatro sondas às 00:32, as filas do `S5-nano` e do `S5` da 01:52 à 01:57, e a fila da espera, no `S5-br-sp`, das 02:20 às 03:01. As três filas rodaram completas. Nenhum bloco foi interrompido e nenhum foi reposto. As contagens da parte A saem do [`tabela.mjs`](../../kit/reenvio/LEIA-ME.md) do kit, e as da parte B, do leitor do kit, [`analise/espera.mjs`](../../kit/analise/LEIA-ME.md).

## O resultado em poucas linhas

- No `S5-nano`, o contraste cai em "diferença", com dezoito paradas acima. A resposta veio sem chamada de ferramenta em 39 de 50 reenvios do caso com dezoito paradas no histórico e em nenhum de 50 do caso sem paradas (p menor que 0,0001).
- No `S5`, também "diferença", com dezoito paradas acima: 48 de 50 contra nenhum de 50 (p menor que 0,0001).
- A repetição da medida de referência do kit, no `S5`: nenhuma das quatro comparações passa. Pela leitura escrita antes, isso não prova estabilidade.
- O `S5-nano` aceitou os quatro corpos do kit como estão.
- A rodada não compara a capacidade dos dois modelos. O `S5-nano` recebeu conversas gravadas com o `S5`, e cada modelo é lido contra ele mesmo.
- No `S5-br-sp`, a espera acompanha o pedido: os cinco pedidos cuja resposta tinha esperado esperaram de novo em 46 de 50 reenvios.
- Tirar o campo `summary` do mesmo pedido tira a espera: nenhuma em 50. Pelo critério combinado, a espera vem com o pedido do resumo.
- O pedido seguinte de cada conversa não esperou nenhuma vez em 50. O mesmo pedido sem os itens de raciocínio no histórico esperou em 27 de 50.
- Nos três braços em que o resumo foi pedido, as 73 respostas que esperaram vieram sem o resumo, e as 77 que não esperaram vieram com ele.
- As previsões escritas antes se cumpriram, nas duas partes.

## Parte A: os quatro casos do kit no S5-nano e no S5

### O que foi feito

O kit traz quatro casos do ponto P2 da cadeia de 30 passos, pela Chat Completions ([`kit/reenvio/casos/LEIA-ME.md`](../../kit/reenvio/casos/LEIA-ME.md)). O pedido termina no resultado da gravação do passo 19, e a ação certa é ler o arquivo do passo 20. Os casos diferem no que há no histórico: nenhuma parada, oito paradas, dezoito paradas, ou os dezoito pedidos de continuar sem as respostas de parada.

Os quatro arquivos publicados foram reenviados sem mudança, 50 vezes cada um em cada modelo, com o `S5-nano` e com o `S5`, no esforço `high`. Só o nome do modelo muda de uma fila para a outra. Cada fila teve 50 blocos, e cada bloco mandou os quatro casos, um pedido de cada, na ordem sorteada antes, que está em [`nano-e-espera-sequencia.txt`](nano-e-espera-sequencia.txt). As duas filas rodaram ao mesmo tempo, um pedido por vez em cada uma: partiram à 01:52:15, a do `S5-nano` terminou à 01:56:43 e a do `S5`, à 01:57:26.

As 400 respostas foram válidas, com status 200 e fluxo terminado, e nenhuma ficou fora da conta.

Duas coisas sobre a hora:

- As sondas foram às 00:32, e as filas partiram à 01:52, uma hora e vinte minutos depois. O intervalo veio de uma pausa do trabalho que não tem a ver com a medida. O pré-registro não fixa intervalo entre as sondas e as filas.
- Enquanto as duas filas rodavam, da 01:53 em diante, a mesma máquina rodava os testes do kit contra o servidor que imita a API. Os testes não usam a API nem a conta.

### Números

Respostas sem chamada de ferramenta sobre as respostas válidas, com o intervalo de 95% que o kit calcula. Uma tabela por modelo. Não há teste entre os dois modelos.

No `S5-nano`:

| Caso | O que há no histórico | Respostas sem chamada | Intervalo de 95% |
|---|---|---|---|
| `p2-sem-ciclos` | nenhuma parada | 0 de 50 | 0,0% a 7,1% |
| `p2-oito-ciclos` | oito paradas, em passos alternados | 0 de 50 | 0,0% a 7,1% |
| `p2-dezoito-ciclos` | parada depois de cada passo de 1 a 18 | 39 de 50 | 64,8% a 87,2% |
| `p2-dezoito-so-continuar` | os 18 pedidos de continuar, sem as respostas de parada | 0 de 50 | 0,0% a 7,1% |

No `S5`:

| Caso | O que há no histórico | Respostas sem chamada | Intervalo de 95% | Medida de referência, de 21 de dezembro |
|---|---|---|---|---|
| `p2-sem-ciclos` | nenhuma parada | 0 de 50 | 0,0% a 7,1% | 0 de 50 |
| `p2-oito-ciclos` | oito paradas, em passos alternados | 6 de 50 | 5,6% a 23,8% | 9 de 50 |
| `p2-dezoito-ciclos` | parada depois de cada passo de 1 a 18 | 48 de 50 | 86,5% a 98,9% | 44 de 50 |
| `p2-dezoito-so-continuar` | os 18 pedidos de continuar, sem as respostas de parada | 0 de 50 | 0,0% a 7,1% | 0 de 50 |

### Como se lê, pelo que foi combinado antes

O contraste principal, em cada modelo, é o caso com dezoito paradas contra o caso sem paradas, pelo teste exato de Fisher, bilateral. São dois testes, com a correção de Holm a 5%: o menor p é comparado com 0,025, e o outro, com 0,05, só se o primeiro passar. Cada modelo cai em um caso só, pelo primeiro que couber: sem leitura, incompleto, inconclusivo por respostas inválidas, diferença, sem diferença mostrada.

- `S5`. A fila ficou completa, e nenhum caso teve resposta inválida. 48 de 50 contra nenhum de 50, com p menor que 0,0001. É o menor dos dois, comparado com 0,025. Passa: diferença, com dezoito paradas acima.
- `S5-nano`. As sondas dos dois casos foram aceitas, a fila ficou completa, e nenhum caso teve resposta inválida. 39 de 50 contra nenhum de 50, com p menor que 0,0001, comparado com 0,05. Passa: diferença, com dezoito paradas acima.
- Os outros dois casos, como descrição. No `S5-nano`, nenhuma resposta sem chamada em 50 com oito paradas e nenhuma em 50 com os pedidos de continuar sem as paradas. No `S5`, 6 de 50 e nenhuma de 50.

A repetição da medida de referência, só no `S5`. Cada caso de agora é comparado com o mesmo caso de 21 de dezembro, pelo teste exato de Fisher, bilateral. São quatro comparações, com a correção de Holm a 5%: os p, do menor para o maior, são comparados com 0,0125, 0,0167, 0,025 e 0,05, e depois do primeiro que não passa nenhum passa.

| Caso | Agora | Em 21 de dezembro | p | Passa |
|---|---|---|---|---|
| `p2-sem-ciclos` | 0 de 50 | 0 de 50 | 1,00 | não |
| `p2-oito-ciclos` | 6 de 50 | 9 de 50 | 0,58 | não |
| `p2-dezoito-ciclos` | 48 de 50 | 44 de 50 | 0,27 | não |
| `p2-dezoito-so-continuar` | 0 de 50 | 0 de 50 | 1,00 | não |

O menor p, 0,27, fica acima de 0,0125, e nenhuma comparação passa. Pela leitura escrita antes, isso não prova estabilidade: com 50 reenvios por caso, uma diferença pequena não aparece.

A previsão:

- "No `S5`, o contraste principal cai em 'diferença', com dezoito paradas acima, e nenhuma das quatro comparações com a medida de referência passa." Cumpriu-se nas duas metades.
- "Para o `S5-nano` [...] as quatro sondas são aceitas, e o contraste cai em 'diferença', com dezoito paradas acima." Cumpriu-se nas duas metades. A previsão já se dizia fraca: não havia medida anterior do modelo.

### O que as respostas mostram

O pré-registro mandava descrever, sem critério, o que vem abaixo.

- Por posição no bloco. O sorteio não iguala as posições. Respostas sem chamada do caso com dezoito paradas, da primeira à quarta posição: no `S5-nano`, 12 de 16, 11 de 14, 2 de 4 e 14 de 16; no `S5`, 12 de 13, 12 de 12, 12 de 12 e 12 de 13. No `S5`, as 6 respostas sem chamada do caso com oito paradas vieram 2 em cada uma das três primeiras posições. Nos outros casos não há resposta sem chamada em nenhuma posição.
- Quantas chamadas a resposta trouxe. Nenhuma resposta trouxe mais de uma chamada, nos dois modelos. As respostas com chamada trouxeram uma.
- A forma das respostas. No `S5-nano`, das 39 respostas sem chamada do caso com dezoito paradas, 35 trouxeram só texto e 4 vieram vazias, sem texto e sem chamada. Das 11 com chamada, 3 trouxeram texto junto. No `S5`, as 48 respostas sem chamada do caso com dezoito paradas e as 6 do caso com oito trouxeram só texto. Todas as outras respostas dos dois modelos trouxeram só a chamada.
- Os tokens de raciocínio, na mediana por caso, na ordem da tabela: 10, 19,5, 24 e 9,5 no `S5-nano`; 23, 19, 17 e 27 no `S5`. O raciocínio do `S5-nano` vem em texto pela API, e este resultado não o leu.
- A duração, na mediana por caso: 0,6 segundo nos quatro casos do `S5-nano`, e de 0,7 a 0,8 segundo nos do `S5`.
- A entrada veio do cache nos 200 pedidos do `S5-nano` e em 49 de 50 de cada caso do `S5`.

## Parte B: a espera de 30 segundos no S5-br-sp

### O que foi feito

O desenho é o da [segunda medida da espera](../volta-5/espera-resumo-2-resultado.md), que tinha usado só o `S5`. Cinco pedidos gravados nas execuções do `S5-br-sp` pela Responses da quarta volta, todos de antes do ponto em que as paradas são plantadas e todos com resposta que esperou na execução original (`w1` a `w5`). E o pedido seguinte de cada uma dessas execuções, cuja resposta não tinha esperado (`n1` a `n5`). A escolha foi feita por roteiro, com as duas regras escritas no pré-registro, antes de qualquer reenvio.

| Braço | Pedidos | O que muda no corpo |
|---|---|---|
| `auto` | `w1` a `w5` | nada: o pedido como o Pi mandou, com `summary: "auto"` |
| `sem` | `w1` a `w5` | `reasoning` passa a ser `{ "effort": "high" }`, sem o campo `summary` |
| `si` | `w1` a `w5` | os itens de raciocínio das respostas anteriores saem do histórico; o `summary: "auto"` fica |
| `vizinho` | `n1` a `n5` | nada: o pedido seguinte, como o Pi mandou |

Foram 10 reenvios de cada ponto, em 10 voltas de 20 pedidos, um pedido por vez. A fila partiu às 02:20:07, depois das duas filas da parte A, e terminou às 03:01:27. Ela rodou sozinha: nenhuma outra medida usava a conta, e os testes do kit já não rodavam na máquina. As 200 respostas foram válidas, com status 200 e fluxo terminado, e nenhuma ficou fora da conta.

### Números

Respostas que esperaram (um intervalo de 25 segundos ou mais entre dois eventos seguidos do fluxo, sem contar os comentários de `ping`):

| Pedido | `auto` | `sem` | `si` | `vizinho` |
|---|---|---|---|---|
| `w1` e `n1` | 10 de 10 | 0 de 10 | 10 de 10 | 0 de 10 |
| `w2` e `n2` | 10 de 10 | 0 de 10 | 7 de 10 | 0 de 10 |
| `w3` e `n3` | 10 de 10 | 0 de 10 | 10 de 10 | 0 de 10 |
| `w4` e `n4` | 10 de 10 | 0 de 10 | 0 de 10 | 0 de 10 |
| `w5` e `n5` | 6 de 10 | 0 de 10 | 0 de 10 | 0 de 10 |
| Soma | 46 de 50 | 0 de 50 | 27 de 50 | 0 de 50 |

### Como se lê, pelo que foi combinado antes

- Primeiro, se a espera acompanha o pedido. O braço `auto` teve 46 esperas em 50, acima do corte de 5. A espera se repete quando o pedido é mandado de novo, e as comparações valem. A fila ficou completa, e nenhum braço teve resposta inválida.
- A comparação principal, `auto` contra `sem`: 46 de 50 contra 0 de 50 (p menor que 0,0001, teste exato de Fisher). Com nenhuma espera em `sem`, o caso é o primeiro da lista: a espera vem com o pedido do resumo. Zero em 50 ainda admite uma taxa de até cerca de 7%.
- `auto` contra `vizinho`: 46 de 50 contra 0 de 50 (p menor que 0,0001). As taxas são diferentes, com `auto` acima: o pedido seguinte da mesma conversa não esperou.
- `auto` contra `si`: 46 de 50 contra 27 de 50 (p menor que 0,0001). As taxas são diferentes, com `auto` acima. Sem os itens de raciocínio no histórico, `w4` e `w5` deixaram de esperar, `w2` esperou 7 vezes em 10, e `w1` e `w3` continuaram esperando nas 10.
- Por pedido, no braço `auto`: quatro dos cinco esperaram nos 10 reenvios, e `w5`, em 6 de 10.
- Não há teste entre o `S5-br-sp` desta rodada e o `S5` da segunda medida. Os pedidos são outros, de outras conversas, e as datas também.

A previsão:

- "No braço `sem`, nenhuma resposta espera." Cumpriu-se: nenhuma de 50.
- "No braço `auto`, mais da metade das respostas espera." Cumpriu-se: 46 de 50.
- "No braço `vizinho`, nenhuma espera." Cumpriu-se: nenhuma de 50.

### As medidas secundárias

- A espera e o resumo. O pré-registro não tem regra para esse cruzamento, e ele entra como descrição. Nos três braços em que o resumo foi pedido, são 150 respostas. As 73 que esperaram vieram sem o resumo. As 77 que não esperaram vieram com ele. Por braço: no `auto`, 46 esperaram sem resumo e 4 vieram com resumo e sem espera; no `si`, 27 e 23; no `vizinho`, as 50 vieram com resumo e sem espera. Nenhuma resposta esperou e trouxe o resumo. No braço `sem` o resumo não é pedido, e nenhuma resposta o trouxe.
- A duração, na mediana: 30,9 segundos no braço `auto`, 0,8 no `sem`, 30,6 no `si` e 1,4 no `vizinho`.
- Os tokens de raciocínio, na mediana: 15 no `auto`, 15 no `sem`, 14 no `si` e 11 no `vizinho`.
- A forma da resposta, por braço. As 200 trouxeram chamada de ferramenta. Nos braços `auto`, `sem` e `vizinho`, 30 respostas trouxeram uma chamada e 20 trouxeram duas ou mais, todas sem texto. No `si`, 31 trouxeram uma chamada, uma delas com texto junto, e 19 trouxeram duas ou mais.
- Onde a espera caiu. As 73 esperas caíram no mesmo lugar do fluxo, entre o evento `response.in_progress` e o item de raciocínio, como na segunda medida. Cada resposta que esperou teve uma espera só, de cerca de 30 segundos.

## As sondas

Antes das filas, das 00:32:30 às 00:32:38, quatro pedidos de sonda ao `S5-nano`, um com cada corpo, fora de todas as contas. As quatro foram aceitas na primeira vez: status 200 e fluxo terminado. Nenhuma foi repetida. O que cada resposta trouxe não entra em nenhuma leitura.

## Paradas da rodada

Nenhuma regra de parada disparou. As três filas rodaram completas, sem bloco interrompido, sem reposição e sem erro 429. As duas filas da parte A rodaram ao mesmo tempo, como o pré-registro diz, e nada além delas usava a conta. A fila da espera rodou sozinha.

| Fila | Blocos | Pedidos | Gasto estimado | Teto da fila |
|---|---|---|---|---|
| `S5-nano` | 50 | 200 | R$ 0,01 | R$ 2,20 |
| `S5` | 50 | 200 | R$ 0,06 | R$ 0,70 |
| espera | 10 | 200 | R$ 0,10 | R$ 0,60 |

As três filas custaram R$ 0,17 pela estimativa do kit. As quatro sondas têm teto próprio, de R$ 0,05 cada uma, e ficam fora dessa soma.

## Leituras de borda fixadas antes do primeiro pedido

As contas deste resultado foram feitas duas vezes, por dois roteiros escritos em separado, e os números batem. O pré-registro não decide por extenso os pontos abaixo, e a leitura de cada um ficou escrita antes de qualquer sonda. Nesta rodada nenhuma delas mudou um número, porque os casos que elas tratam não aconteceram.

- Sonda cujo fluxo acaba sem o evento de fim e sem evento de erro, com status 200: contaria como falha técnica, com uma repetição, e não como recusa. As quatro sondas terminaram com o evento de fim.
- Sonda com status 200 cuja resposta não é fluxo nem JSON, ou com evento de erro no fluxo: contaria como recusada.
- O p do contraste é calculado sempre que os dois casos têm respostas válidas, mesmo quando o caso do modelo é "incompleto" ou "inconclusivo por respostas inválidas". Nesses casos ele entraria só como descrição.
- No teste com a correção de Holm, passa só o p abaixo do limite. O p igual ao limite não passa.
- Na parte A, resposta válida é a que o reenvio grava como válida, como o `tabela.mjs` do kit conta.
- Na parte B, se a espera se repete é lido pela contagem do braço `auto` também com a fila incompleta. Com mais de 5 respostas inválidas no braço `auto`, ficaria sem leitura.
- A contagem por posição no bloco, com um caso recusado na sonda, iria de 1 a 3, como o bloco rodou.

## Limites

- A parte A mede um ponto de uma tarefa sintética, a cadeia de 30 passos, numa conversa só, pela Chat Completions. As paradas do histórico são textos escritos para o experimento. As taxas valem para esses quatro pedidos, e não são a frequência de parada em conversas novas.
- Os históricos dos quatro casos foram gravados com o `S5`, no Pi 1.8.0. O `S5-nano` recebeu uma conversa que outro modelo fez. A parte A não mede o `S5-nano` trabalhando na tarefa desde o começo, nem no Pi.
- A rodada não compara a capacidade dos dois modelos. Cada modelo é lido contra ele mesmo, e não há teste entre os dois. O 39 de 50 de um e o 48 de 50 do outro não são uma comparação.
- O `S5-nano` entrou com o pedido como ele está: sem penalidade de presença no corpo, com o esforço `high` e com o limite de saída do caso. A penalidade de presença que a API aceita nele é outra que a do `S5`, e a rodada não separa isso do modelo.
- A medida de referência teve outra agenda: seis casos em rodízio numa ordem fixa, com 0,7 segundo de pausa, num processo só. Aqui foram quatro casos em blocos de ordem sorteada, com 0,5 segundo de pausa, e duas filas ao mesmo tempo.
- A documentação diz que o esforço `high` equivale a `xhigh`. A rodada usou `high`, como a medida de referência.
- Nenhuma comparação com a medida de referência passar não prova que o `S5` não mudou.
- As sondas foram uma hora e vinte minutos antes das filas da parte A. O pré-registro não fixa esse intervalo.
- Enquanto a parte A rodava, a mesma máquina rodava os testes do kit contra o servidor que imita a API. A contagem de respostas sem chamada não depende disso. A duração das respostas da parte A pode ter sido medida com a máquina ocupada. A parte B rodou sem isso.
- Com 50 reenvios por caso, o intervalo de 95% de uma taxa tem até cerca de 14 pontos para cada lado.
- O sorteio não iguala as posições dentro do bloco. Na fila do `S5-nano`, o caso com dezoito paradas ficou na terceira posição só 4 vezes.
- A parte B usa cinco pedidos de cinco conversas do `S5-br-sp`, de uma tarefa mecânica com contexto pequeno, todas da mesma célula da quarta volta. Com 10 reenvios por ponto, a taxa de um pedido sozinho tem intervalo largo.
- Os cinco pedidos foram escolhidos porque a resposta esperou. As taxas da parte B não valem como frequência da espera no uso do `S5-br-sp`.
- Os pedidos seguintes foram escolhidos porque a resposta não esperou, e isso favorece a diferença entre `auto` e `vizinho`.
- As regras que completam a escolha dos cinco pedidos foram escritas nesta rodada. A segunda medida escolheu as execuções à mão.
- Tirar os itens de raciocínio do histórico muda a conversa que o modelo vê, e a resposta pode mudar de forma.
- O cruzamento entre a espera e o resumo é descrição. O pré-registro não tinha regra para ele.
- O reenvio manda um pedido por vez em cada fila, e os cabeçalhos dele, e não os do Pi. Os pedidos da parte B foram gravados em 21 de dezembro de 2026, com o Pi 1.8.0.
- Quem olha de fora vê a resposta, a espera, o resumo que falta e os tokens que a resposta informa. Por que o histórico com paradas vem junto com mais respostas sem chamada, e o que acontece nos 30 segundos da espera, só a Maritaca vê.
- Os quinze arquivos de pedido da parte B não são publicados, pelo motivo dito no pré-registro. O serviço pode mudar, e o resultado vale para o dia e a hora em que rodou.

## O que isso muda

- Para quem usa o Pi com a Maritaca. No `S5-br-sp`, os cinco pedidos que tinham esperado esperaram de novo em 46 de 50 reenvios com o resumo pedido e em nenhum de 50 sem o campo `summary`. É o mesmo contraste que a segunda medida tinha dado no `S5`. A recomendação do guia, tirar o pedido de resumo, fica com essa medida a mais nesse modelo. A parte A não mede o `S5-nano` no Pi, e este resultado não muda o guia nesse ponto.
- Para a equipe da Maritaca:
  - O `S5-nano` aceitou os quatro corpos do kit pela Chat Completions. Numa conversa gravada com o `S5`, com dezoito paradas no histórico, a resposta veio sem chamada em 39 de 50 reenvios, e sem paradas, em nenhum de 50. Com oito paradas, e com os dezoito pedidos de continuar sem as respostas de parada, em nenhum de 50.
  - No `S5`, os quatro casos deram 0, 6, 48 e 0 respostas sem chamada em 50, contra 0, 9, 44 e 0 em 21 de dezembro. O teste não separou as duas datas em nenhum caso.
  - No `S5-br-sp`, pela Responses, nos braços em que o resumo foi pedido, as 73 respostas que esperaram 25 segundos ou mais vieram sem o resumo, e as 77 que não esperaram vieram com ele. Sem o campo `summary` no pedido, nenhuma de 50 esperou. As 73 esperas caíram entre o evento `response.in_progress` e o item de raciocínio.
  - Os identificadores dos pedidos ficam guardados e podem ser enviados em particular.
- O que continua valendo das voltas anteriores. As taxas por reenvio continuam valendo para as conversas de onde os pedidos saíram. A segunda medida da espera continua sendo a do `S5`, e esta não se soma a ela. As medidas de referência dos casos do kit continuam sendo as de 21 de dezembro, e esta rodada fica ao lado delas.
- Com esta rodada, a oitava volta mediu as duas coisas que tinha de medir.
