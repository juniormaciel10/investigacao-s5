# Volta 7, os outros níveis de esforço, segunda rodada: o que foi decidido antes de rodar

Escrito em 22 de dezembro de 2026, antes de qualquer reenvio desta rodada. Este arquivo não muda depois que o primeiro pedido parte.

## De onde vem

A [primeira rodada](niveis-resultado.md) dos outros níveis parou no primeiro bloco, pela regra de gasto do [pré-registro dela](niveis-pre-registro.md), e ficou incompleta. O bloco passou do teto de R$ 0,20 depois de 142 dos 160 pedidos. A estimativa de custo contava com a entrada quase toda vinda do cache, como na quinta volta, e nesse bloco ela veio do cache em 98 dos 142 pedidos.

A pergunta continua a mesma. A [quinta volta](../volta-5/sem-resumo-resultado.md) mediu, no esforço `high`, o que muda quando o Pi deixa de pedir o resumo do raciocínio: a espera de 30 segundos deixou de aparecer, e as paradas não pioraram além da margem combinada. Falta saber se isso vale em `minimal`, `low`, `medium` e `xhigh`.

Esta rodada foi desenhada depois de ver as 142 respostas da primeira. Nelas, pararam 28 de 72 respostas sem o resumo e 20 de 70 com ele, e as nove respostas que esperaram tinham o resumo pedido. Essas respostas não entram na conta desta rodada.

O que muda em relação à primeira:

- O tamanho da parte A: 75 respostas por ponto, no lugar de 150.
- A leitura das paradas. A leitura principal junta os quatro níveis, 600 respostas contra 600. Na primeira rodada as paradas ficaram perto de 34% na soma dos dois modelos. Com essa taxa, a leitura nível por nível que estava combinada, com 300 contra 300, teria um intervalo de cerca de 10 pontos para cada lado, do tamanho da margem. Cada nível sozinho entra agora como descrição e como guarda.
- A ordem dos pedidos. Cada bloco leva um modelo e um nível, com os dois braços alternados, e o mesmo corpo volta a cada dois pedidos.
- Os tetos de gasto. Passam a ser o custo de todos os pedidos saírem sem cache.
- A parte W deixa de depender de a parte A chegar ao fim.
- O limite de respostas inválidas por ponto acompanha o tamanho: mais de 4 em 75, no lugar de mais de 7 em 150.

O que fica igual: os pedidos, os braços, o que se mede, a margem de 10 pontos e a leitura da parte W.

## O que roda

### Parte A: paradas e esperas no ponto com 18 paradas no histórico

Reenvio de pedidos gravados, com [`kit/reenvio/reenviar.mjs`](../../kit/reenvio/LEIA-ME.md), no mesmo ponto da terceira e da quinta volta: o pedido que o Pi faz logo depois de gravar o passo 19 da cadeia de 30 passos, nas duas conversas de base pela Responses com o raciocínio devolvido, uma do `S5` e uma do `S5-br-sp`. O histórico leva uma parada e um pedido de continuar depois de cada passo de 1 a 18.

Dois braços em cada nível:

| Braço | Itens de raciocínio do histórico | `reasoning` do pedido |
|---|---|---|
| `cr` | como o Pi mandou, com o texto do resumo | `{ "effort": "<nível>", "summary": "auto" }` |
| `sr` | com a lista de resumo vazia | `{ "effort": "<nível>" }` |

Os corpos são o `p18-cr` e o `p18-sr` da quinta volta. Muda só o `effort` do pedido. O braço `sr` é o que sai de um Pi configurado sem o resumo. São dois modelos, quatro níveis (`minimal`, `low`, `medium`, `xhigh`) e dois braços: 16 pontos, os mesmos da primeira rodada.

As 16 sondas de compatibilidade da primeira rodada, um pedido de cada ponto, voltaram com resposta válida. Esta rodada não tem sondas.

Agenda. São 40 blocos de 30 pedidos. Cada bloco leva um modelo e um nível e reenvia os dois braços alternados, 15 vezes cada um, com 0,3 segundo de pausa entre um pedido e o seguinte. Cada modelo tem a sua fila de 20 blocos: cinco passagens pelos quatro níveis, com a ordem dos níveis sorteada em cada passagem. O braço que abre cada bloco também é sorteado. As duas filas rodam ao mesmo tempo, e cada uma manda um pedido por vez. São 75 respostas por ponto e 1.200 pedidos.

O sorteio é o do kit ([`comum/sorteio.mjs`](../../kit/comum/sorteio.mjs)). A ordem dos níveis de cada passagem usa a semente 7900 mais o número da passagem na fila do `S5`, e 7950 mais o número da passagem na fila do `S5-br-sp`. O braço que abre usa a semente 8000 mais o número do bloco na fila do `S5`, e 8100 mais o número do bloco na fila do `S5-br-sp`.

O gasto tem dois tetos em cada fila: R$ 0,20 por bloco, e um bloco não começa se o gasto estimado da fila já passou de R$ 2,00 no `S5` ou de R$ 2,30 no `S5-br-sp`. O teto da fila é o custo de os 600 pedidos dela saírem sem cache, a preço cheio: R$ 0,0033 por pedido no `S5` e R$ 0,0038 no `S5-br-sp`. O teto do bloco fica entre 1,7 e 2 vezes o custo de um bloco sem cache. No bloco da primeira rodada, o custo foi de R$ 0,0014 por pedido.

### Parte W: os cinco pedidos que esperaram, em cada nível

A [segunda medida da espera](../volta-5/espera-resumo-2-resultado.md) reenviou cinco pedidos do `S5` cuja resposta tinha esperado na execução original. No esforço `high`, a resposta esperou em 50 de 50 reenvios com o resumo pedido e em nenhum de 50 sem o campo.

Os mesmos cinco pedidos (`w1` a `w5`) vão em cinco níveis: `minimal`, `low`, `medium`, `high` e `xhigh`. O `high` entra como referência do dia. Em cada nível, dois braços: `auto`, com `{ "effort": "<nível>", "summary": "auto" }`, e `sem`, com `{ "effort": "<nível>" }`. O histórico de cada pedido fica como o Pi mandou. São 50 pontos. Esta parte é a mesma do pré-registro da primeira rodada, que não chegou a rodá-la.

Agenda. São 4 blocos, numa terceira fila, ao mesmo tempo que as duas da parte A. Cada bloco manda os 50 pontos uma vez, com 0,3 segundo de pausa, numa ordem sorteada pelo mesmo sorteio, com a semente 7800 mais o número do bloco. São 4 respostas por ponto, 20 por nível e braço, e 200 pedidos.

Tetos: R$ 0,15 por bloco, e um bloco não começa se o gasto estimado da fila já passou de R$ 0,45. Na segunda medida da espera, estes pedidos custaram perto de R$ 0,0005 cada um. Sem cache custariam perto de R$ 0,0014.

Somados, os tetos das três filas dão R$ 4,75. Cada teto de fila é conferido antes de cada bloco, e por isso o gasto de uma fila pode passar do teto dela em até um bloco. No pior caso, a rodada gasta perto de R$ 5,30.

### As ordens e os arquivos

A ordem dos blocos de cada fila está em [`niveis-2-sequencia.txt`](niveis-2-sequencia.txt), com a soma de verificação (sha256) `fdddfa998bc19e67385f1a1497bf8015b303a84a13703eba42ab08d7bc1a0083`. Na parte A, cada linha é um bloco: a fila (`s5` para o `S5`, `sp` para o `S5-br-sp`), o número do bloco, o nível e os dois braços na ordem em que se alternam. Na parte W, cada linha é um bloco, com os 50 pontos na ordem em que vão: o pedido, o nível e o braço.

Os nove arquivos de pedido são os da primeira rodada, com as somas que o [pré-registro dela](niveis-pre-registro.md) fixou. Eles não são publicados, pelo motivo dito lá.

## Conferência

Feita por roteiro antes do primeiro pedido:

- o sorteio refeito dá a sequência do arquivo;
- os nove arquivos de pedido têm as somas fixadas no pré-registro da primeira rodada;
- cada pedido que sai só difere do arquivo de base no campo `reasoning`;
- cada corpo `sr` só difere do `cr` do mesmo modelo nas listas de resumo dos itens de raciocínio do histórico e no `reasoning` do pedido. O conteúdo cifrado dos itens é comparado como texto, sem abrir;
- cada um dos cinco pedidos da parte W é um pedido do `S5` pela Responses com `reasoning` igual a `{ "effort": "high", "summary": "auto" }`;
- cada bloco da parte A leva um modelo, um nível e os dois braços, 15 vezes cada um;
- são 75 pedidos por ponto na parte A e 4 por ponto na parte W.

No tráfego gravado de cada resposta fica o pedido que saiu. A tabela do resultado confere, ponto a ponto, que o `reasoning` enviado é o do desenho.

## O que se mede

- A medida principal: resposta sem chamada de ferramenta, como na terceira e na quinta volta.
- A espera: um intervalo de 25 segundos ou mais entre dois eventos seguidos do fluxo, sem contar os comentários de `ping`. É a mesma definição da quinta volta.
- Resposta válida é a que tem status 200 e fluxo terminado. As outras são contadas por ponto e por tipo, e não são repostas. Na parte A, se um ponto tiver mais de 4 respostas inválidas, os contrastes de paradas e de esperas que usam esse ponto saem como inconclusivos por respostas inválidas, e o teste deles não é usado. Na parte W, as taxas são sobre as respostas válidas de cada braço, e o resultado diz quantas foram.
- Secundárias: a chamada que veio, os tokens de raciocínio, se o resumo veio, a duração e quantos pedidos tiveram a entrada vinda do cache.

## Como será lido

### Parte A, as paradas

A leitura principal junta os quatro níveis e os dois modelos: `sr` contra `cr`, 600 respostas contra 600. As taxas são sobre as respostas válidas. O teste é o exato de Fisher, bilateral, a 0,05. O intervalo da diferença entre as duas taxas é o de Newcombe, a partir dos intervalos de Wilson, de 95%. O contraste cai em um caso só:

- piora: p abaixo de 0,05, com `sr` acima de `cr`;
- melhora: p abaixo de 0,05, com `sr` abaixo de `cr`;
- não piora além da margem: p de 0,05 ou mais, e o limite de cima do intervalo da diferença abaixo de 10 pontos percentuais;
- inconclusivo: p de 0,05 ou mais, e o limite de cima em 10 pontos ou mais.

A margem de 10 pontos é a da quinta volta. Com 600 contra 600 e taxas perto de 34%, o intervalo tem cerca de 5 pontos para cada lado.

Duas guardas, que só podem tirar a recomendação:

- Por modelo, com os quatro níveis juntos, 300 contra 300, pelo mesmo teste a 0,05, com o intervalo de 95%. Um modelo cai em "piora" se o teste passar com `sr` acima de `cr`.
- Por nível, com os dois modelos juntos, 150 contra 150, pelo teste de Fisher, bilateral, a 0,05 dividido por quatro, que dá 0,0125, com o intervalo de 98,75%. Um nível cai em "piora" se o teste passar com `sr` acima de `cr`.

Uma guarda que cair em "piora" vai na primeira linha do resultado.

As contagens por modelo, por nível e por ponto são publicadas com os intervalos, como descrição. Com 150 contra 150, o intervalo de um nível tem cerca de 14 pontos para cada lado, mais que a margem. A rodada não mostra, para um nível sozinho, que tirar o resumo deixa as paradas dentro da margem.

### Parte A, as esperas

Nível por nível, `cr` contra `sr`, com os dois modelos juntos, 150 contra 150. As contagens e o teste de Fisher, bilateral, a 0,0125. A espera veio com o resumo pelo teste, naquele nível, se o teste passar com `cr` acima de `sr`. Por modelo, as contagens entram como descrição.

### Parte W, nível por nível

Em cada um dos cinco níveis, as respostas que esperaram no braço `auto` contra as do braço `sem`, 20 contra 20, pelo teste de Fisher, bilateral, a 0,05 dividido por cinco, que dá 0,01.

A referência do dia vale se, no `high`, pelo menos 15 das 20 respostas do braço `auto` esperarem e nenhuma do braço `sem`. Para ela contam as respostas válidas. Se ela não valer, os testes da parte W não são usados, as contagens dela entram como descrição, e o resultado diz que os pedidos deixaram de esperar como esperavam na quinta volta.

Com a referência valendo, em cada nível a espera veio com o resumo pelo teste se o teste passar com `auto` acima de `sem`.

### O que cada nível recebe

Para cada um dos quatro níveis novos, vale o primeiro caso que couber. As contagens de espera da parte W entram nos casos 2, 4 e 5 mesmo que a referência do dia não valha. Nesses três casos conta também a espera vista numa resposta inválida, e o resultado diz quantas foram.

1. Não recomendamos tirar o resumo nesse nível: as paradas caem em "piora" na soma dos quatro níveis, em um dos dois modelos ou nesse nível. O resultado diz o custo.
2. Tirar o resumo não basta nesse nível: alguma resposta sem o resumo esperou nesse nível, no braço `sr` da parte A ou no braço `sem` da parte W. O resultado diz quantas.
3. A recomendação vale nesse nível: as paradas caem em "não piora além da margem" ou em "melhora" na soma dos quatro níveis, e a espera veio com o resumo pelo teste nesse nível, na parte A ou na parte W. Se o teste só passar na parte W, o texto diz que o ganho foi visto no `S5`, em pedidos escolhidos porque a resposta tinha esperado.
4. Tirar o resumo não piorou as paradas além da margem, e a espera não apareceu nesse nível: as paradas caem em "não piora além da margem" ou em "melhora" na soma dos quatro níveis, e nenhuma resposta esperou nesse nível, em nenhum braço das duas partes. Quem tira o resumo não perde nas paradas, e esta rodada não mostra ganho nesse nível.
5. Tirar o resumo não piorou as paradas além da margem, e a espera apareceu nesse nível só com o resumo, sem teste que a confirme: as paradas caem em "não piora além da margem" ou em "melhora" na soma dos quatro níveis, alguma resposta esperou nesse nível no braço `cr` da parte A ou no braço `auto` da parte W, e a espera não veio com o resumo pelo teste em nenhuma das duas partes. O resultado diz quantas respostas esperaram em cada braço de cada parte e diz que a rodada não basta para afirmar que a espera vem com o resumo nesse nível. A recomendação não é estendida a ele.
6. Inconclusivo: o resto. As paradas caem em "inconclusivo" na soma dos quatro níveis, pelo intervalo ou por respostas inválidas. O resultado traz o intervalo.

Em qualquer caso, o texto diz que as paradas foram lidas com os quatro níveis juntos, traz as contagens e o intervalo do nível, diz quantas respostas válidas cada parte teve nele e onde foi medido: a parte A, nestes dois modelos, neste ponto de duas conversas; a parte W, em cinco pedidos do `S5`; tudo com pedidos gravados com o Pi 1.8.0.

### Previsões escritas antes

- Paradas: a soma dos quatro níveis cai em "não piora além da margem". A previsão é menos firme que a da primeira rodada. Nas 142 respostas dela, a taxa do braço sem o resumo ficou 10 pontos acima da do braço com o resumo, com cerca de 70 respostas de cada lado.
- Nenhuma resposta sem o resumo espera, em nenhuma das duas partes.
- Na parte A, a espera vem com o resumo pelo teste nos quatro níveis. Na primeira rodada, as nove respostas que esperaram eram do braço `cr`, e havia pelo menos duas em cada nível.
- Na parte W, a referência do dia vale, e no `xhigh` a espera vem com o resumo pelo teste, como no `high`.

## Paradas da rodada

- São três filas ao mesmo tempo: a do `S5` e a do `S5-br-sp`, da parte A, e a da parte W. Cada fila manda um pedido por vez. Enquanto a rodada anda, nenhuma outra rodada desta investigação usa a conta.
- Bloco interrompido é o que começa e não chega ao fim. Um erro 429, a queda do processo no meio do bloco ou o teto de gasto do bloco interrompem o bloco, e a fila dele para. Outro erro num pedido, como a queda da conexão ou o prazo esgotado, não interrompe o bloco: conta como resposta inválida. Se a fila parar entre dois blocos por outro motivo que não o teto de gasto dela, sem bloco interrompido, ela é solta de novo e segue do bloco seguinte.
- Falha técnica é o erro 429 ou a queda do processo. Cada fila admite uma reposição. Depois da primeira falha técnica, a fila é solta de novo e segue do bloco seguinte, e o bloco interrompido é rodado de novo inteiro depois do último bloco da fila. As respostas que ele já tinha dado ficam fora da conta, com as esperas que tiverem, e são mostradas à parte. A reposição nunca acontece por causa do resultado.
- Uma fila fica incompleta se um bloco dela parar pelo teto de gasto do bloco, se ela parar pelo teto de gasto da fila com bloco por rodar, contando o bloco a repor, se tiver um segundo bloco interrompido por falha técnica ou se o bloco reposto for interrompido. Bloco que caiu sem gravar o resumo conta no gasto da fila pelo teto do bloco. Fila incompleta não roda mais nada. As outras filas seguem até o fim.
- A parte A fica incompleta se uma das duas filas dela ficar incompleta. Nesse caso os seis casos não são aplicados, e as contagens, os testes e os intervalos da parte A entram como descrição. A parte W, se chegar ao fim com a referência do dia valendo, é lida pelos testes dela, e o resultado diz em que níveis a espera veio com o resumo. Se não, as contagens dela entram como descrição.
- Com só a parte W incompleta, os testes dela não são usados, e as contagens que ela tiver entram nos casos 2, 4 e 5.
- A rodada não é ampliada conforme o resultado. As contagens dela não são somadas às da primeira rodada nem às da quinta volta.

## O que não sai daqui

- Uma conclusão sobre as paradas em cada nível sozinho. A leitura principal é a dos quatro níveis juntos. A guarda de um nível só tem boa chance, de 80%, de acusar uma piora de 18 pontos ou mais.
- A frequência da espera no uso. Os pedidos da parte W foram escolhidos porque a resposta esperou.
- Uma comparação entre níveis. O desenho compara os dois braços dentro de cada nível. As taxas de cada nível são publicadas como vierem, sem teste entre elas.
- O que o serviço faz com cada nível de esforço, com o resumo ou com o cache. Quem olha de fora vê a resposta sem chamada, a espera, o resumo que falta e os tokens que a resposta informa.

## Limites declarados

- O desenho foi escrito depois de ver as 142 respostas da primeira rodada. Elas ficam fora da conta, mas a escolha de juntar os níveis foi feita conhecendo as taxas delas.
- A parte A mede um ponto de duas conversas, uma por modelo. Cada taxa vem de reenvios de um pedido só, e a conclusão vale para essas duas bases.
- As duas conversas foram gravadas no esforço `high`. O reenvio muda o esforço do pedido, e o histórico continua sendo o que o `high` produziu. Numa conversa feita desde o começo em outro nível, o raciocínio de cada passo poderia ter saído diferente.
- As paradas plantadas são textos escritos para o experimento. Os corpos `sr` foram montados tirando o resumo de um histórico gravado com resumo.
- A base do `S5` pela Responses tem duas chamadas por resposta, e os anúncios plantados não combinam com ela, como a terceira volta registrou.
- Dentro de um bloco, os mesmos dois pedidos se alternam por alguns minutos. Se respostas vizinhas não forem independentes, os intervalos saem mais estreitos do que deveriam. O resultado mostra as paradas bloco a bloco.
- As respostas de um modelo num nível vêm de cinco blocos, espalhados ao longo de cerca de uma hora. O que mudar com a hora aparece misturado com a ordem dos blocos.
- A parte W usa cinco pedidos de cinco conversas do `S5`, de uma tarefa mecânica com contexto pequeno.
- As três filas rodam ao mesmo tempo, como as duas da quinta volta. A primeira rodada mandava um pedido por vez.
- Os pedidos foram gravados com o Pi 1.8.0, no Windows.
