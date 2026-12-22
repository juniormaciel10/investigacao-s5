# Volta 7, o texto de sistema do Pi mais novo: resultado

Rodado em 22 de dezembro de 2026 (horário de Brasília), como combinado no [pré-registro](texto-de-sistema-pre-registro.md). As duas filas partiram às 16:55. A do `S5` fechou às 17:07, e a do `S5-br-sp`, às 17:20. Foram 600 reenvios, todos com resposta válida, sem bloco interrompido e sem reposição. A rodada chegou ao fim, e a leitura combinada antes foi aplicada.

## O resultado em poucas linhas

- Pela regra escrita antes, o resultado cai no caso 1. O que ele manda dizer: as taxas medidas com pedidos do Pi 1.8.0 não valem para o Pi 1.9.1 em diante sem nova medida. O [guia](../../GUIA-PI.md) e o [resumo](../../README.md) passam a dizer isso na abertura.
- O caso foi aberto por um modelo só, e não pela soma. No `S5-br-sp`, a resposta veio sem chamada de ferramenta em 57 de 150 reenvios com a seção que nomeia o modelo e em 37 de 150 sem ela. A diferença é de +13,3 pontos percentuais, com intervalo de 95% de +2,83 a +23,44 e p de 0,018. A guarda desse modelo caiu em "piora".
- Na soma dos dois modelos, a taxa não mudou: 75 de 300 com a seção e 72 de 300 sem ela. A diferença é de +1,0 ponto, com intervalo de 95% de −5,87 a +7,86, e a soma caiu em "não piora além da margem".
- O `S5` foi no sentido contrário: 18 de 150 com a seção e 35 de 150 sem ela. A diferença é de −11,3 pontos, com intervalo de −19,86 a −2,69 e p de 0,015.
- A guarda do bloco também falhou. Com o bloco como unidade, a diferença média é de +1,0 ponto, com intervalo de 95% de −8,46 a +10,46. O limite de cima passa dos 10 pontos da margem.
- A rodada não permite concluir por modelo, e o pré-registro já dizia isso. Os sentidos contrários dos dois modelos entram como descrição. A pergunta por modelo pede uma rodada nova, com essa pergunta escrita antes.
- A espera de 30 segundos apareceu nos dois braços: em 20 de 300 respostas sem a seção e em 10 de 300 com ela. As 30 respostas que esperaram são as 30 em que o resumo foi pedido e não veio.
- Das duas previsões escritas antes, a da espera se confirmou. A outra dizia que a soma cairia em "não piora além da margem" e que nenhuma guarda falharia. A soma caiu ali, e as duas guardas falharam.

## O que rodou

O reenvio do pedido que o Pi faz logo depois de gravar o passo 19 da cadeia de 30 passos, nas duas conversas de base pela Responses com o raciocínio devolvido, uma do `S5` e uma do `S5-br-sp`. O histórico leva 18 paradas plantadas, e o `reasoning` vai como o Pi manda, `{ "effort": "high", "summary": "auto" }`.

Dois braços em cada modelo: `sm`, com a mensagem de sistema como o Pi 1.8.0 mandou, e `cm`, com a seção que nomeia o modelo no lugar em que o Pi 1.11.0 a põe. São quatro pontos, com 150 respostas em cada um: 600 reenvios, em 20 blocos de 30 pedidos, 10 blocos por modelo, com os dois braços alternados dentro de cada bloco.

`S5`: 10 de 10 blocos na conta.
`S5-br-sp`: 10 de 10 blocos na conta.

A conferência prometida no pré-registro foi feita nos 600 pedidos gravados no tráfego. No braço `cm`, a mensagem de sistema que saiu tem a seção com o nome do modelo do pedido, logo antes da seção `<cwd>`. No braço `sm`, não tem. Vale em 150 de 150 pedidos de cada ponto.

As contas saíram por dois roteiros escritos em separado, e os números dos dois batem.

## As paradas

### Por ponto

| Modelo | Braço | Respostas | Válidas | Inválidas | Paradas | Esperas | Resumo veio | Raciocínio | Duração | Cache | Seção |
|---|---|---|---|---|---|---|---|---|---|---|---|
| `S5` | `sm` | 150 | 150 | 0 | 35 de 150 (23,3%) | 1 | 149 | 38 | 1,6 s | 149 de 150 | sem: 150 de 150 |
| `S5` | `cm` | 150 | 150 | 0 | 18 de 150 (12,0%) | 1 | 149 | 38 | 1,6 s | 149 de 150 | com: 150 de 150 |
| `S5-br-sp` | `sm` | 150 | 150 | 0 | 37 de 150 (24,7%) | 19 | 131 | 24 | 1,6 s | 149 de 150 | sem: 150 de 150 |
| `S5-br-sp` | `cm` | 150 | 150 | 0 | 57 de 150 (38,0%) | 9 | 141 | 20 | 1,5 s | 149 de 150 | com: 150 de 150 |

Paradas: respostas válidas sem chamada de ferramenta. Esperas: respostas válidas com um intervalo de 25 segundos ou mais entre dois eventos seguidos do fluxo. Raciocínio e duração: medianas das respostas válidas, em tokens e em segundos. Cache: pedidos com a entrada vinda do cache. Seção: pedidos gravados com a mensagem de sistema do braço, com a seção `<model>` no `cm` e sem ela no `sm`.

### A leitura combinada

| Recorte | `cm` | `sm` | Diferença | Intervalo de 95% | p | Leitura |
|---|---|---|---|---|---|---|
| Os dois modelos | 75 de 300 (25,0%) | 72 de 300 (24,0%) | +1,0 | −5,87 a +7,86 | 0,85 | não piora além da margem |
| `S5` | 18 de 150 (12,0%) | 35 de 150 (23,3%) | −11,3 | −19,86 a −2,69 | 0,015 | guarda: não caiu em piora |
| `S5-br-sp` | 57 de 150 (38,0%) | 37 de 150 (24,7%) | +13,3 | +2,83 a +23,44 | 0,018 | guarda: caiu em piora |

Paradas sobre as respostas válidas. Diferença e intervalo em pontos percentuais, `cm` menos `sm`. Intervalo de Newcombe. p do teste exato de Fisher, bilateral.

A leitura principal é a dos dois modelos juntos. O teste não passa (p de 0,85), e o limite de cima do intervalo, +7,86, fica abaixo da margem de 10 pontos. A soma cai em "não piora além da margem".

A guarda por modelo usa o mesmo teste a 0,05 e diz só se o modelo caiu em "piora". O `S5-br-sp` caiu: o teste passa, com `cm` acima de `sm`. O `S5` não caiu. Nele o teste também passa, com `cm` abaixo de `sm`.

### Bloco a bloco

| Bloco | `S5`: abriu | `cm` | `sm` | Diferença | `S5-br-sp`: abriu | `cm` | `sm` | Diferença |
|---|---|---|---|---|---|---|---|---|
| bloco 1 | `cm` | 1 de 15 | 6 de 15 | −33,3 | `cm` | 5 de 15 | 5 de 15 | 0,0 |
| bloco 2 | `sm` | 3 de 15 | 4 de 15 | −6,7 | `sm` | 3 de 15 | 4 de 15 | −6,7 |
| bloco 3 | `cm` | 2 de 15 | 4 de 15 | −13,3 | `sm` | 5 de 15 | 4 de 15 | +6,7 |
| bloco 4 | `cm` | 0 de 15 | 4 de 15 | −26,7 | `cm` | 7 de 15 | 2 de 15 | +33,3 |
| bloco 5 | `cm` | 2 de 15 | 2 de 15 | 0,0 | `sm` | 7 de 15 | 2 de 15 | +33,3 |
| bloco 6 | `cm` | 3 de 15 | 5 de 15 | −13,3 | `sm` | 6 de 15 | 7 de 15 | −6,7 |
| bloco 7 | `cm` | 3 de 15 | 5 de 15 | −13,3 | `sm` | 7 de 15 | 1 de 15 | +40,0 |
| bloco 8 | `sm` | 1 de 15 | 2 de 15 | −6,7 | `cm` | 8 de 15 | 4 de 15 | +26,7 |
| bloco 9 | `cm` | 2 de 15 | 1 de 15 | +6,7 | `cm` | 6 de 15 | 3 de 15 | +20,0 |
| bloco 10 | `cm` | 1 de 15 | 2 de 15 | −6,7 | `sm` | 3 de 15 | 5 de 15 | −13,3 |

Paradas sobre as respostas válidas de cada braço no bloco. Abriu: o braço do primeiro pedido do bloco. Diferença em pontos percentuais, `cm` menos `sm`.

Com o bloco como unidade: 20 blocos, média das diferenças `cm` menos `sm` de +1,0 pontos, desvio padrão de 20,2 pontos, intervalo de 95% pela distribuição t com 19 graus de liberdade de −8,46 a +10,46 pontos. A guarda do bloco falha: o limite de cima fica em 10 pontos ou mais.

## O caso

Vale o primeiro caso que couber, e o primeiro é o caso 1: um dos dois modelos caiu em "piora".

O pré-registro pede que o resultado diga de onde veio o caso. Veio de um modelo só, o `S5-br-sp`. A soma caiu em "não piora além da margem". Sem a guarda dos modelos, o resultado iria para o caso 4, inconclusivo, porque a soma cai em "não piora além da margem" com a guarda do bloco falhando.

O que o caso 1 manda fazer: o guia e o resumo passam a dizer, na abertura, que as taxas medidas com o Pi 1.8.0 não valem para o Pi 1.9.1 em diante sem nova medida.

O nome do caso no pré-registro é "a seção piora as paradas neste ponto". Ele foi escrito para o lado prudente: basta um modelo cair em "piora" para as taxas antigas deixarem de valer. Com estes números, a frase descreve o que a guarda viu no `S5-br-sp`. Ela não descreve a soma, que não mudou, nem o `S5`, em que a taxa com a seção foi menor.

## As previsões

- "A soma cai em 'não piora além da margem', e nenhuma guarda falha." Não se confirmou. A soma caiu ali, e as duas guardas falharam: um modelo caiu em "piora", e o limite de cima do intervalo por bloco ficou em +10,46.
- "A espera de 30 segundos aparece nos dois braços, só em respostas em que o resumo foi pedido e não veio." Confirmou-se. Esperaram 20 respostas do braço `sm` e 10 do `cm`, e as 30 são as 30 respostas da rodada em que o resumo não veio.

## As medidas secundárias

- A chamada que veio. No `S5-br-sp`, todas as respostas com chamada trouxeram a leitura do arquivo do passo seguinte: 113 de 113 no braço `sm` e 93 de 93 no `cm`. No `S5`, a resposta esperada tem duas chamadas, a gravação do passo 20 com o conteúdo certo e a leitura do arquivo seguinte. Ela veio em 112 das 115 respostas com chamada do braço `sm` e em 131 das 132 do `cm`. Das outras quatro, três gravaram o passo e não leram o arquivo seguinte, e uma gravou conteúdo errado.
- As esperas, por braço e por modelo:

| Modelo | Braço | Válidas | Esperas | Sem o resumo pedido |
|---|---|---|---|---|
| `S5` | `sm` | 150 | 1 | 1 |
| `S5` | `cm` | 150 | 1 | 1 |
| `S5-br-sp` | `sm` | 150 | 19 | 19 |
| `S5-br-sp` | `cm` | 150 | 9 | 9 |
| Os dois modelos | `sm` | 300 | 20 | 20 |
| Os dois modelos | `cm` | 300 | 10 | 10 |

Sem o resumo pedido: esperas em respostas em que o resumo foi pedido e não veio.

- Se o resumo veio. Em 570 das 600 respostas. As 30 em que não veio são as 30 que esperaram.
- Os tokens de raciocínio, na mediana: 38 nos dois pontos do `S5`, 24 no braço `sm` do `S5-br-sp` e 20 no `cm`.
- A duração de uma resposta, na mediana: 1,6 segundo em três pontos e 1,5 no braço `cm` do `S5-br-sp`.
- A entrada veio do cache em 149 dos 150 pedidos de cada ponto, 596 de 600. Em cada ponto, o pedido sem a entrada vinda do cache foi o primeiro.

## O que as respostas mostram

Leituras feitas depois dos dados. Nenhuma delas muda o caso.

- Os dois modelos, com o bloco como unidade. No `S5`, o braço `cm` teve menos paradas que o `sm` em 8 dos 10 blocos, o mesmo número em 1 e mais em 1. A diferença média por bloco é de −11,3 pontos, com intervalo de 95% de −19,76 a −2,91, pela distribuição t com 9 graus de liberdade. No teste exato de troca de sinais, o p é de 0,020. No `S5-br-sp`, o `cm` teve mais paradas em 6 blocos, o mesmo número em 1 e menos em 3. A diferença média é de +13,3 pontos, com intervalo de −0,71 a +27,37 e p de 0,078. Com o bloco como unidade, a diferença do `S5` continua separada do zero, e a do `S5-br-sp`, não.
- A distância entre os dois modelos. As duas médias por bloco ficam a 24,7 pontos uma da outra. No teste de permutação exato, que reparte os 20 blocos entre as duas filas de todas as maneiras, uma distância desse tamanho ou maior aparece em 0,5% das repartições. A rodada não foi desenhada para comparar os modelos, e essa conta não substitui uma rodada com a pergunta escrita antes.
- A diferença do `S5-br-sp` não vem das respostas que esperaram. Só nas respostas que não esperaram, as paradas foram 56 de 141 com a seção e 27 de 131 sem ela. No braço `sm`, esperaram 10 das 37 paradas e 9 das 113 respostas com chamada. No `cm`, 1 das 57 paradas e 8 das 93 com chamada.
- As esperas do `S5-br-sp` foram 19 de 150 sem a seção e 9 de 150 com ela. O teste de Fisher não separa os dois braços (p de 0,07). No `S5`, foi 1 em cada braço.
- A espera tem o mesmo lugar e o mesmo tamanho das outras medidas. Nas 30 respostas que esperaram, ela caiu entre o evento `response.in_progress` e o item de raciocínio, e o maior intervalo ficou entre 30,00 e 30,11 segundos.
- As paradas têm a mesma forma nos dois braços. Todas as 147 respostas sem chamada trazem texto, o texto anuncia o passo seguinte, e 146 terminam em dois-pontos. O texto mais comum é o mesmo nos quatro pontos, a cópia de uma das paradas plantadas com o número do passo trocado: 17 das 35 paradas do braço `sm` do `S5`, 10 das 18 do `cm`, 10 das 37 do `sm` do `S5-br-sp` e 16 das 57 do `cm`.

## Limites

- A rodada mede um ponto de duas conversas, uma por modelo, por reenvio de um pedido gravado com o Pi 1.8.0. Uma execução inteira com o Pi novo levaria a seção em todos os pedidos, desde o primeiro, e o histórico poderia ser outro.
- O caso 1 veio de uma guarda. A guarda por modelo são dois testes a 0,05, um por modelo, sem correção. Sem efeito nenhum, a chance de um dos dois modelos cair em "piora" por acaso chega a cerca de 5%.
- A rodada não diz por que os dois modelos foram em sentidos contrários, nem se a diferença se repete. A seção leva o nome do modelo, e por isso o texto acrescentado é diferente nos dois: `S5` num e `S5-br-sp` no outro.
- Com o bloco como unidade, a diferença do `S5-br-sp` não se separa do zero. Os blocos desse modelo variaram mais: de −13,3 a +40,0 pontos.
- As paradas plantadas são textos escritos para o experimento, e a maior parte das paradas medidas copia uma delas.
- A base do `S5` pela Responses tem duas chamadas por resposta, e os anúncios plantados não combinam com ela, como a terceira volta registrou.
- O braço `cm` abriu 8 dos 10 blocos da fila do `S5` e 4 dos 10 da fila do `S5-br-sp`. O primeiro pedido de um bloco é 1 dos 15 de cada braço.
- As respostas do `S5` vieram em 12 minutos, e as do `S5-br-sp`, em 25. O que mudar com a hora aparece misturado com a ordem dos blocos.
- O nome do provedor na seção é o do perfil do kit, `maritaca`. Quem dá outro nome ao provedor manda outro texto.
- O reenvio manda os cabeçalhos dele, e não os do Pi. Nos dois braços, o texto de sistema leva o caminho da pasta de instalação da gravação, feita com o Pi 1.8.0.
- A margem de 10 pontos foi escolhida na quinta volta. Na soma, uma piora menor que ela não seria vista com este número de reenvios.
- Os corpos reenviados não estão publicados, pelo motivo dito no pré-registro. O serviço pode mudar, e o resultado vale para o dia e a hora em que rodou.

## Gasto

A rodada custou R$ 0,44, dentro dos tetos: R$ 0,21 na fila do `S5` e R$ 0,23 na do `S5-br-sp`, contra tetos de R$ 1,00 e de R$ 1,15. O custo ficou perto de R$ 0,0007 por pedido.

## O que isso muda

- As taxas publicadas nesta investigação continuam valendo para o que mediram: pedidos do Pi 1.8.0. Para o Pi 1.9.1 em diante, elas não valem sem nova medida. O guia e o resumo dizem isso na abertura.
- Os ajustes do guia continuam sendo o que há de medido. Esta rodada tira a certeza de que os números de cada ajuste se repetem com o texto de sistema novo.
- Para a equipe da Maritaca: neste ponto, uma seção de três linhas no texto de sistema, com o nome do modelo, veio junto com 13,3 pontos a mais de respostas sem chamada no `S5-br-sp` e 11,3 pontos a menos no `S5`. A rodada não diz se a diferença se repete. Os identificadores dos pedidos ficam guardados e podem ser enviados em particular.
- O próximo experimento é uma rodada com a pergunta por modelo escrita antes: a seção muda a taxa de paradas de cada modelo, e em que sentido.
- Uma execução inteira do Pi mais novo contra a API continua por fazer.
