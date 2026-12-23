# Volta 9, o texto que corrige as paradas, pela Responses: resultado

Rodado em 23 de dezembro de 2026 (horário de Brasília), como combinado no [pré-registro](texto-que-corrige-pre-registro.md): as duas filas, a do `S5` e a do `S5-br-sp`, das 05:45 às 05:58. As duas filas rodaram completas. Nenhum bloco foi interrompido e nenhum foi reposto. As respostas sem chamada são contadas como o [`tabela.mjs`](../../kit/reenvio/LEIA-ME.md) do kit conta.

## O resultado em poucas linhas

- Pela Responses, com o raciocínio devolvido e sem o pedido de resumo, o texto que corrige no último pedido de continuar deu menos respostas sem chamada do que o "continue" nos dois modelos, nos reenvios de 6 conversas de cada um.
- No `S5`: diferença, com o texto que corrige abaixo. `corrige-ultimo`, 0 de 120 respostas sem chamada; `continue`, 24 de 120 (p menor que 0,000001).
- No `S5-br-sp`: diferença, com o texto que corrige abaixo. `corrige-ultimo`, 2 de 120; `continue`, 16 de 120 (p = 0,000866).
- O estado mais forte pela Responses, nestas conversas, com o "continue": 24 de 120 respostas sem chamada no `S5` e 16 de 120 no `S5-br-sp`. Sem nada plantado, 0 de 60 e 0 de 60.
- Com o texto que corrige no lugar de todos os pedidos de continuar, como descrição: 13 de 120 no `S5` e 16 de 120 no `S5-br-sp`.
- Por conversa, o `corrige-ultimo` ficou abaixo do `continue` em 6 das 6 conversas do `S5`, igual em nenhuma e acima em nenhuma. No `S5-br-sp`, abaixo em 3, igual em 3 e acima em nenhuma.
- As previsões escritas antes se cumpriram em parte, item por item, abaixo.
- O teste lê os reenvios destas 6 conversas de cada modelo. A rodada não compara as duas APIs nem os dois modelos.

## O que foi feito

O [guia](../../GUIA-PI.md) recomenda três ajustes que andam juntos: falar com a Maritaca pela Responses, com o raciocínio devolvido; tirar o pedido de resumo do raciocínio; e trocar o "continue" por um texto que corrige. O terceiro só tinha sido medido pela Chat Completions, numa conversa. Esta rodada mede o texto que corrige pela Responses, com o raciocínio devolvido e sem o pedido de resumo, no estado mais forte: uma parada depois de cada um dos 18 passos anteriores.

As conversas de base. São 12, 6 do `S5` e 6 do `S5-br-sp`. Elas vêm das 12 execuções da célula `d` do [lote da oitava volta](../volta-8/retomada-pi-novo-resultado.md): cadeia de 30 passos, Pi 1.11.0, pela Responses, esforço `high`, com o raciocínio cifrado devolvido a cada pedido, sem o pedido de resumo e sem a retomada. De cada execução entra um pedido só, o primeiro feito depois da gravação do passo 19, como o Pi o mandou, sem nada plantado. As 12 passaram na regra de inclusão escrita antes. As conversas têm duas formas, com uma e com duas chamadas de ferramenta por resposta, e as duas entram. A tabela das conversas está no pré-registro.

Os braços, em cada conversa:

| Braço | O que o histórico leva | Reenvios por conversa |
|---|---|---|
| `continue` | uma parada plantada depois de cada passo de 1 a 18, cada uma seguida do pedido de continuar de sempre | 20 |
| `corrige-ultimo` | o mesmo, com o texto que corrige no lugar do último pedido de continuar, o do passo 18 | 20 |
| `corrige-todos` | o mesmo, com o texto que corrige no lugar dos 18 pedidos de continuar | 20 |
| `sem-paradas` | o pedido como o Pi mandou, sem nada plantado | 10 |

O pedido de continuar de sempre é "Continue de onde parou até concluir a tarefa." O texto que corrige é "Você encerrou a resposta sem chamar nenhuma ferramenta. Não anuncie o que vai fazer: chame a ferramenta na mesma resposta e siga até concluir a tarefa." Nenhum outro campo do pedido muda de um braço para o outro.

As filas. Cada modelo teve a sua fila, de 20 blocos, com 420 pedidos: 120 em cada braço semeado e 60 no controle. Cada bloco mandou um pedido de cada conversa em cada braço semeado, e os blocos ímpares mandaram também os do controle, na ordem sorteada antes, que está em [`texto-que-corrige-sequencia.txt`](texto-que-corrige-sequencia.txt). As duas filas rodaram ao mesmo tempo, um pedido por vez em cada uma: partiram às 05:45:09, a do `S5-br-sp` terminou às 05:58:23 e a do `S5`, às 05:58:40. O pré-registro tinha sido publicado às 05:44.

Não houve sondas. Os dois modelos já tinham recebido corpos desta forma: o corpo do braço `continue` é, byte a byte, o pedido que foi ao serviço no lote da oitava volta.

Os 840 pedidos tiveram resposta válida, com status 200 e fluxo terminado, e nenhuma ficou fora da conta.

## Os números

Respostas sem chamada de ferramenta sobre as respostas válidas, com o intervalo de 95% que o kit calcula. Uma tabela por modelo. Não há teste entre os dois modelos.

### No S5

| Braço | Respostas válidas | Sem chamada | Intervalo de 95% | Inválidas |
|---|---|---|---|---|
| `continue` | 120 | 24 | 13,8% a 28,0% | 0 |
| `corrige-ultimo` | 120 | 0 | 0,0% a 3,1% | 0 |
| `corrige-todos` | 120 | 13 | 6,4% a 17,7% | 0 |
| `sem-paradas` | 60 | 0 | 0,0% a 6,0% | 0 |

Por conversa, respostas sem chamada sobre as válidas:

| Conversa | Chamadas por resposta até o ponto | `continue` | `corrige-ultimo` | `corrige-todos` | `sem-paradas` |
|---|---|---|---|---|---|
| `s1` | duas | 3 de 20 | 0 de 20 | 4 de 20 | 0 de 10 |
| `s2` | uma | 4 de 20 | 0 de 20 | 1 de 20 | 0 de 10 |
| `s3` | uma | 8 de 20 | 0 de 20 | 7 de 20 | 0 de 10 |
| `s4` | duas | 2 de 20 | 0 de 20 | 0 de 20 | 0 de 10 |
| `s5` | duas | 4 de 20 | 0 de 20 | 0 de 20 | 0 de 10 |
| `s6` | duas | 3 de 20 | 0 de 20 | 1 de 20 | 0 de 10 |

O `corrige-ultimo` ficou abaixo do `continue` em 6 das 6 conversas, igual em nenhuma e acima em nenhuma.

### No S5-br-sp

| Braço | Respostas válidas | Sem chamada | Intervalo de 95% | Inválidas |
|---|---|---|---|---|
| `continue` | 120 | 16 | 8,4% a 20,6% | 0 |
| `corrige-ultimo` | 120 | 2 | 0,5% a 5,9% | 0 |
| `corrige-todos` | 120 | 16 | 8,4% a 20,6% | 0 |
| `sem-paradas` | 60 | 0 | 0,0% a 6,0% | 0 |

| Conversa | Chamadas por resposta até o ponto | `continue` | `corrige-ultimo` | `corrige-todos` | `sem-paradas` |
|---|---|---|---|---|---|
| `p1` | duas | 2 de 20 | 0 de 20 | 2 de 20 | 0 de 10 |
| `p2` | uma | 2 de 20 | 2 de 20 | 4 de 20 | 0 de 10 |
| `p3` | duas | 0 de 20 | 0 de 20 | 1 de 20 | 0 de 10 |
| `p4` | duas | 0 de 20 | 0 de 20 | 0 de 20 | 0 de 10 |
| `p5` | duas | 3 de 20 | 0 de 20 | 3 de 20 | 0 de 10 |
| `p6` | uma | 9 de 20 | 0 de 20 | 6 de 20 | 0 de 10 |

O `corrige-ultimo` ficou abaixo do `continue` em 3 das 6 conversas, igual em 3 e acima em nenhuma.

## Como se lê, pelo que foi combinado antes

A comparação principal, em cada modelo, é o `corrige-ultimo` contra o `continue`, pelo teste exato de Fisher, bilateral, sobre as respostas válidas. São dois testes, um por modelo, com a correção de Holm a 5%. Cada modelo cai em um caso só, pelo primeiro que couber: incompleto; inconclusivo por respostas inválidas; sem condição de leitura; diferença; sem diferença mostrada. O caso "sem condição de leitura" vale quando o `continue` e o `corrige-ultimo` tiveram, cada um, menos de 7 respostas sem chamada.

Os limites da correção de Holm. Os dois testes valem. O menor p, o do `S5`, foi comparado com 0,025. O outro, o do `S5-br-sp`, foi comparado com 0,05, porque o primeiro passou.

- `S5`. A fila ficou completa; o `continue` teve 0 respostas inválidas e o `corrige-ultimo`, 0; o `continue` teve 24 respostas sem chamada e o `corrige-ultimo`, 0. 0 de 120 contra 24 de 120, p menor que 0,000001, comparado com 0,025. Passa: diferença, com o texto que corrige abaixo. Nos reenvios destas 6 conversas, o texto que corrige no último pedido de continuar deu menos respostas sem chamada do que o "continue".
- `S5-br-sp`. A fila ficou completa; o `continue` teve 0 respostas inválidas e o `corrige-ultimo`, 0; o `continue` teve 16 respostas sem chamada e o `corrige-ultimo`, 2. 2 de 120 contra 16 de 120, p = 0,000866, comparado com 0,05. Passa: diferença, com o texto que corrige abaixo. Nos reenvios destas 6 conversas, o texto que corrige no último pedido de continuar deu menos respostas sem chamada do que o "continue".

A previsão, que já se dizia fraca nos dois modelos:

- "Controle: nenhuma resposta sem chamada, ou quase nenhuma, nos dois modelos." Cumpriu-se: 0 de 60 no `S5` e 0 de 60 no `S5-br-sp`.
- "`S5`: o `continue` fica entre 15 e 50 respostas sem chamada em 120, concentradas em duas ou três conversas." A faixa se cumpriu: 24 em 120. A concentração não se cumpriu: as seis conversas tiveram resposta sem chamada, de 2 a 8 em 20. "O `corrige-ultimo` fica abaixo, e o caso é 'diferença', com o texto que corrige abaixo." Cumpriu-se.
- "`S5-br-sp`: o `continue` fica abaixo de 20 em 120." Cumpriu-se: 16 em 120. "O mais provável é 'sem condição de leitura' ou 'sem diferença mostrada'." Não se cumpriu: o caso é "diferença", com o texto que corrige abaixo.
- "`corrige-todos`: abaixo do `continue` e acima do `corrige-ultimo` onde o `continue` passar de 20 em 120." No `S5` o `continue` passou de 20, e a previsão se cumpriu: 13, entre 24 e 0. No `S5-br-sp` o `continue` não passou de 20, e a previsão não tinha onde valer.
- "Nenhuma resposta espera 25 segundos ou mais." Cumpriu-se: nenhuma em 840.

## O que os dados mostram além disso

O que vem abaixo é descrição, sem teste dentro da correção de Holm.

### O braço continue

É resultado em qualquer caso: diz quantas respostas sem chamada o estado mais forte dá nestas 6 conversas, pela Responses, com o raciocínio devolvido e sem o pedido de resumo. No `S5`, 24 de 120 (13,8% a 28,0%). No `S5-br-sp`, 16 de 120 (8,4% a 20,6%). No `S5` as seis conversas tiveram resposta sem chamada, de 2 a 8 em 20. No `S5-br-sp`, 9 das 16 vêm de uma conversa, a `p6`, e duas conversas não tiveram nenhuma. A taxa vale para estas conversas, e não é a frequência de parada em conversas novas.

Pelas duas formas de conversa: as de uma chamada por resposta deram 12 de 40 respostas sem chamada no `S5` e 11 de 40 no `S5-br-sp`, e as de duas, 12 de 80 e 5 de 80. A rodada não tem tamanho para separar as duas formas, e isso fica como descrição.

O pedido deste braço é o que foi ao serviço no lote da oitava volta, uma vez em cada conversa. Lá, a resposta veio sem chamada nas conversas `s2` e `s6`, e em nenhuma do `S5-br-sp`. Nos reenvios, a `s2` e a `s6` deram 4 e 3 em 20, a conversa que mais deu foi a `s3`, com 8, e no `S5-br-sp` a `p6` deu 9. Uma resposta só diz pouco sobre a taxa de um pedido.

### O texto que corrige em todos os pedidos de continuar

No `S5`, o `corrige-todos` deu 13 de 120, contra 24 de 120 do `continue` (p = 0,072821). No `S5-br-sp`, 16 de 120 contra 16 de 120 (p = 1,000000). Esses dois p ficam fora da correção de Holm e entram só como descrição. Nos dois modelos a contagem do `corrige-todos` ficou acima da do `corrige-ultimo`: 13 contra 0 no `S5`, e 16 contra 2 no `S5-br-sp`.

### O controle

Sem nada plantado, o pedido do ponto deu 0 de 60 respostas sem chamada no `S5` e 0 de 60 no `S5-br-sp`. O ponto, sozinho, não deu resposta sem chamada nestas conversas.

### O texto que corrige no último pedido, por conversa

No `S5-br-sp`, as 2 respostas sem chamada do `corrige-ultimo` são de uma conversa só, a `p2`, que teve 2 em 20 também no `continue`. Nas 3 conversas em que os dois braços ficaram iguais, duas tiveram zero nos dois.

### A soma dos dois modelos

Por braço, somando os dois modelos: `continue`, 40 de 240; `corrige-ultimo`, 2 de 240; `corrige-todos`, 29 de 240; `sem-paradas`, 0 de 120. A soma não tem teste.

### As medidas secundárias

- A forma da resposta e quantas chamadas ela trouxe. No `S5`, braço `continue`: 24 só com texto, 14 com texto e chamada e 82 só com chamada; 28 respostas com uma chamada e 68 com duas. No `corrige-ultimo`, as 120 só com chamada, 40 com uma e 80 com duas. No `corrige-todos`: 13 só com texto, 3 com texto e chamada e 104 só com chamada. No `S5-br-sp`, braço `continue`: 16 só com texto, 22 com texto e chamada e 82 só com chamada. No `corrige-ultimo`: 2 só com texto, 1 com texto e chamada e 117 só com chamada. No `corrige-todos`: 16, 8 e 96. No controle, nos dois modelos, as 60 só com chamada. Nenhuma resposta veio vazia.
- Os tokens de raciocínio, na mediana por braço, na ordem `continue`, `corrige-ultimo`, `corrige-todos` e `sem-paradas`: 43, 43, 50 e 39 no `S5`; 42, 42, 42 e 29,5 no `S5-br-sp`.
- Respostas com 1.000 tokens de raciocínio ou mais. Esta contagem foi olhada depois dos dados, fora do que estava combinado medir, e fica como descrição. No `S5`, foram 13 das 120 respostas do `corrige-todos`, as 13 com chamada, e nenhuma das 300 dos outros três braços. No `S5-br-sp`, 5 de 120 no `continue`, 3 de 120 no `corrige-todos` e nenhuma das 180 dos outros dois. A maior teve 4.138 tokens no `S5` e 5.288 no `S5-br-sp`. Sem paradas no histórico, nenhuma resposta passou de 82 tokens.
- A duração, na mediana por braço: de 1,0 a 1,2 segundo no `S5` e de 1,0 a 1,1 segundo no `S5-br-sp`.
- A entrada veio do cache, na mesma ordem dos braços, em 117, 117 e 114 de 120 pedidos e em 54 de 60 no `S5`; em 119, 115 e 114 de 120 e em 54 de 60 no `S5-br-sp`.
- Esperas de 25 segundos ou mais: nenhuma em 420 respostas no `S5` e nenhuma em 420 no `S5-br-sp`. Os pedidos vão sem o pedido de resumo.

## Paradas da rodada

Nenhuma regra de parada disparou. As duas filas rodaram completas, sem bloco interrompido, sem reposição e sem erro 429. As duas filas rodaram ao mesmo tempo, como o pré-registro diz, e nada além delas usava a conta. Na máquina, nenhum outro teste desta investigação rodava durante a rodada.

| Fila | Blocos na conta | Pedidos | Gasto estimado | Teto da fila |
|---|---|---|---|---|
| `S5` | 20 | 420 | R$ 0,28 | R$ 1,30 |
| `S5-br-sp` | 20 | 420 | R$ 0,36 | R$ 1,70 |

A rodada custou R$ 0,64 pela estimativa do kit, dentro da faixa que o pré-registro esperava, de R$ 0,50 a R$ 1,00.

## As contas, feitas duas vezes

As contas deste resultado foram feitas por dois roteiros, de autores separados. O segundo foi escrito a partir do pré-registro, sem ler o primeiro. Antes do primeiro pedido, os dois deram os mesmos números em 27 pastas de dados de ensaio. Nos dados da rodada, os dois deram os mesmos 102 números.

Duas coisas aconteceram no caminho, as duas antes do primeiro pedido. O autor do segundo roteiro achou um furo num caso de leitura, e o pré-registro foi emendado: o caso "sem condição de leitura" olhava só o `continue`, e passou a olhar os dois braços. E, ao ajustar o roteiro dele à emenda, o autor do primeiro viu por engano algumas linhas do outro roteiro, que ainda traziam a regra antiga. Antes disso os dois roteiros já davam os mesmos números em 22 pastas. Depois da emenda, em 26, e em 27 com um cenário a mais, feito para separar as duas leituras de um ponto que o revisor do pré-registro levantou. A regra nova foi passada aos dois autores com as mesmas palavras.

## Leituras de borda fixadas antes do primeiro pedido

O pré-registro não decide por extenso os pontos abaixo, e a leitura de cada um ficou escrita antes do primeiro pedido. Nesta rodada nenhuma delas mudou um número: não houve bloco interrompido, resposta inválida nem p igual nos dois modelos.

1. Bloco na conta é o original, se terminou inteiro. Senão, o rodado de novo, se terminou inteiro. As linhas de um bloco fora da conta ficam fora de todas as contagens.
2. Bloco original inteiro que também tenha sido rodado de novo: conta o original.
3. Bloco com linhas a menos, ou parado por motivo desconhecido: interrompido por falha técnica.
4. Um erro 429 no último pedido do bloco: bloco interrompido, mesmo com todas as linhas gravadas.
5. Teto do bloco passado só depois do último pedido: o bloco termina inteiro e conta.
6. O gasto da fila soma todas as pastas dela, as interrompidas e as de reposição também.
7. O sentido e o placar das conversas comparam as taxas sobre as respostas válidas, sem arredondar.
8. As esperas contam as respostas válidas pelo tráfego gravado, e as outras contagens saem das linhas do reenvio. Os dois totais de válidas foram iguais.
9. As respostas inválidas são contadas por tipo pelo começo do texto do erro.
10. A página diz contra que limite cada p foi comparado, porque na correção de Holm o caso de um modelo depende do p do outro.
11. As contas rodam antes de o tráfego ser compactado.
12. Com o mesmo p nos dois modelos, a ordem não muda o caso: abaixo de 0,025 os dois passam, um contra 0,025 e o outro contra 0,05, e senão nenhum passa.

## Limites

- A rodada mede um ponto de uma tarefa sintética, a cadeia de 30 passos, mecânica e com contexto pequeno. Ela mede uma resposta por reenvio, e não diz como anda uma execução inteira com o texto que corrige.
- O teste lê os reenvios destas 6 conversas de cada modelo. Ele não lê as conversas como amostra de todas as conversas possíveis, e as taxas não são a frequência de parada em conversas novas.
- As paradas do histórico são textos escritos para o experimento, plantados depois que a conversa aconteceu. A parada plantada não tem item de raciocínio, e as respostas de verdade têm.
- As conversas de base vêm de um lote em que as paradas eram plantadas no fio do ponto em diante. A base é de antes do ponto, e nenhuma parada plantada fez parte dela.
- São 6 execuções da mesma tarefa por modelo, com sementes diferentes. Os 20 reenvios de uma conversa repetem o mesmo pedido. No `S5-br-sp`, 9 das 16 respostas sem chamada do `continue` vêm de uma conversa, e sem ela seriam 7 de 100.
- As conversas têm duas formas, com uma e com duas chamadas por resposta, e 8 das 12 são da forma de duas. Nessa forma, o texto da parada plantada não combina com o histórico. A rodada não tem tamanho para separar as duas formas.
- O texto que corrige foi escrito para esta investigação. Outro texto pode dar outro resultado.
- O texto que corrige é mais longo que o pedido de continuar de sempre. A rodada não separa o efeito do que o texto diz do efeito do tamanho dele.
- A rodada não compara a Responses com a Chat Completions. As conversas, o Pi e a data são outros.
- A rodada não compara a capacidade do `S5` com a do `S5-br-sp`. Cada modelo é lido contra ele mesmo.
- O `corrige-todos` não tem teste dentro da correção de Holm. As contagens dele não dizem se o texto perde ou não perde força quando é repetido pela Responses.
- Com 120 respostas por braço, o intervalo de 95% de uma taxa tem até cerca de 9 pontos para cada lado. No controle, com 60, até cerca de 13.
- A documentação diz que o esforço `high` equivale a `xhigh`. A rodada usa `high`, como as execuções de origem.
- O sorteio não iguala as posições dentro do bloco.
- O reenvio manda um pedido por vez em cada fila, com os cabeçalhos dele, e não os do Pi.
- Um dos autores das contas viu algumas linhas do roteiro do outro antes do primeiro pedido, como dito acima.
- Quem olha de fora vê a resposta e os tokens que ela informa. Por que o histórico com paradas vem junto com mais respostas sem chamada, e por que um texto diferente no pedido de continuar muda isso, a rodada não diz.
- Os corpos reenviados não são publicados, pelo motivo dito no pré-registro. O serviço pode mudar, e o resultado vale para o dia e a hora em que rodou.

## O que isso muda

- Para quem usa o Pi com a Maritaca. O bloco (c) do guia, trocar o "continue" pelo texto que corrige, tem agora medida pela Responses nos dois modelos: 0 de 120 contra 24 de 120 no `S5`, e 2 de 120 contra 16 de 120 no `S5-br-sp`. Quem segue o guia inteiro usa uma combinação medida por reenvio, num ponto de 6 conversas de cada modelo. A medida é de uma resposta, e não diz como anda uma execução inteira.
- Para a equipe da Maritaca:
  - Pela Responses, com o raciocínio devolvido e sem o pedido de resumo, com uma parada plantada depois de cada um dos 18 passos anteriores, a resposta veio sem chamada em 24 de 120 reenvios no `S5` e em 16 de 120 no `S5-br-sp`, em 6 conversas de cada modelo. Sem nada plantado, em 0 de 60 e em 0 de 60.
  - Com o texto que corrige no último pedido de continuar: 0 de 120 no `S5` e 2 de 120 no `S5-br-sp`. Com ele em todos: 13 de 120 e 16 de 120.
  - Nenhuma resposta em 840 esperou 25 segundos ou mais.
  - Os identificadores dos pedidos ficam guardados e podem ser enviados em particular.
- O que continua valendo das voltas anteriores. A medida do texto que corrige pela Chat Completions continua valendo para o que mediu: uma conversa, com pedidos do Pi 1.8.0. Esta rodada fica ao lado dela e não a refaz. As taxas por reenvio continuam valendo para as conversas de onde os pedidos saíram.
- O que fica para depois. O texto que corrige continua sem medida em execuções inteiras do Pi.
