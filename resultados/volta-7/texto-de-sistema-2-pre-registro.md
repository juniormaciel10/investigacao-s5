# Volta 7, o texto de sistema do Pi mais novo em outras conversas: o que foi decidido antes de rodar

Escrito em 22 de dezembro de 2026, antes de qualquer reenvio desta rodada. Este arquivo não muda depois que o primeiro pedido parte.

## De onde vem

Desde a 1.9.1, o texto de sistema do Pi traz uma seção que nomeia o modelo. A [primeira rodada](texto-de-sistema-resultado.md) reenviou o pedido do ponto mais medido com essa seção e sem ela. Na soma dos dois modelos, a taxa de respostas sem chamada de ferramenta não mudou. Por modelo, os números foram em sentidos contrários: no `S5-br-sp`, 57 de 150 com a seção contra 37 de 150 sem ela, e no `S5`, 18 de 150 contra 35 de 150.

Aquela rodada foi desenhada para a soma, e o pré-registro dela não deixava concluir por modelo. Ela também tinha uma conversa de base só por modelo. Com uma conversa por modelo, não dá para separar o que é do modelo do que é daquela conversa.

Esta rodada faz a pergunta por modelo em nove outras conversas de cada um. Ela foi desenhada depois de ver as 600 respostas da primeira: a pergunta e os sentidos previstos vêm delas. Por isso a conversa da primeira rodada fica fora dos testes desta, e as contagens da primeira não entram nas contas.

## O que roda

Reenvio de pedidos gravados, com [`kit/reenvio/reenviar.mjs`](../../kit/reenvio/LEIA-ME.md), no mesmo ponto da primeira rodada: o pedido que o Pi faz logo depois de gravar o passo 19 da cadeia de 30 passos, pela Responses com o raciocínio devolvido, com uma parada e um pedido de continuar no histórico depois de cada passo de 1 a 18. O `reasoning` vai como o Pi manda, `{ "effort": "high", "summary": "auto" }`.

São dez conversas por modelo:

| Conversa | De onde vem |
|---|---|
| `b0` | a conversa de base da primeira rodada, com os mesmos dois arquivos de pedido de lá |
| `c711` a `c719` | as nove execuções da célula `z` desse modelo na [quarta volta](../volta-4/semeadura-resultado.md), das sementes 711 a 719 da tarefa |

Na célula `z` da quarta volta, o Pi 1.8.0 fez a cadeia inteira pela Responses com o raciocínio devolvido, e o primeiro pedido feito depois da gravação do passo 19 saiu com as paradas plantadas no histórico. O pedido reenviado aqui é esse primeiro pedido, como saiu naquele dia. As sementes são as mesmas nos dois modelos: a conversa `c711` do `S5` e a `c711` do `S5-br-sp` são a mesma tarefa, feita por cada modelo.

As conversas têm duas formas, e a forma veio do modelo, na execução. Numa, o histórico tem uma chamada de ferramenta por resposta. Na outra, tem duas: a gravação de um passo e a leitura do arquivo seguinte. As duas formas aparecem nos dois modelos. A tabela diz a forma de cada conversa e se os passos de 1 a 19 saíram todos com o conteúdo certo, pelo registro da quarta volta:

| Conversa | `S5`: chamadas por resposta | `S5`: passos certos | `S5-br-sp`: chamadas por resposta | `S5-br-sp`: passos certos |
|---|---|---|---|---|
| `b0` | 2 | não conferido | 1 | não conferido |
| `c711` | 1 | sim | 1 | sim |
| `c712` | 1 | sim | 1 | sim |
| `c713` | 1 | não | 1 | não |
| `c714` | 2 | sim | 1 | não |
| `c715` | 2 | sim | 1 | sim |
| `c716` | 2 | sim | 1 | sim |
| `c717` | 2 | não | 2 | sim |
| `c718` | 2 | não | 1 | sim |
| `c719` | 2 | sim | 2 | não |

Na primeira rodada, a conversa do `S5` tinha duas chamadas por resposta, e a do `S5-br-sp`, uma. O modelo e a forma mudavam juntos. Aqui, das nove conversas novas, o `S5` tem três com uma chamada por resposta e seis com duas, e o `S5-br-sp`, sete e duas.

Dois braços em cada conversa:

| Braço | Mensagem de sistema do pedido |
|---|---|
| `sm` | como o Pi 1.8.0 mandou, sem a seção |
| `cm` | a mesma, com a seção no lugar em que o Pi 1.11.0 a põe |

A seção é a da primeira rodada, com o nome do modelo do pedido: `S5` num modelo e `S5-br-sp` no outro. São 40 pontos: dois modelos, dez conversas e dois braços.

Agenda. São 40 blocos de 30 pedidos. Cada bloco leva uma conversa e reenvia os dois braços dela alternados, 15 vezes cada um, com 0,3 segundo de pausa entre um pedido e o seguinte. Cada modelo tem a sua fila de 20 blocos. Cada conversa tem dois blocos, um na primeira metade da fila e um na segunda, um aberto por cada braço. As duas filas rodam ao mesmo tempo, e cada uma manda um pedido por vez. São 30 respostas por ponto, 600 pedidos por fila e 1.200 ao todo.

O sorteio é o do kit ([`comum/sorteio.mjs`](../../kit/comum/sorteio.mjs)), com um gerador por fila, de semente 8400 na fila do `S5` e 8500 na do `S5-br-sp`. As chamadas, nesta ordem: a lista das dez conversas é embaralhada, e essa é a ordem dos blocos 1 a 10; a mesma lista é embaralhada de novo, para os blocos 11 a 20; por fim, para cada conversa, da `b0` à `c719`, é sorteado o braço que abre o bloco dela na primeira metade. O bloco dela na segunda metade abre com o outro braço.

O gasto tem dois tetos em cada fila: R$ 0,20 por bloco, e um bloco não começa se o gasto estimado da fila já passou de R$ 2,10 no `S5` ou de R$ 3,00 no `S5-br-sp`. O teto da fila cobre 21 blocos, os 20 e uma reposição, com nenhum pedido vindo do cache. No `S5`, a conta usa R$ 0,0033 por pedido, o valor da primeira rodada. No `S5-br-sp`, usa R$ 0,0047, o custo sem cache do pedido mais caro destas conversas na quarta volta. Na primeira rodada, com a entrada quase toda vinda do cache, o custo foi de R$ 0,0007 por pedido. Aqui cada pedido aparece em dois blocos separados por vários minutos, e os primeiros reenvios de cada bloco podem sair sem cache. Somados, os tetos das duas filas dão R$ 5,10. Cada teto de fila é conferido antes de cada bloco.

### A ordem e os arquivos

A ordem dos blocos de cada fila está em [`texto-de-sistema-2-sequencia.txt`](texto-de-sistema-2-sequencia.txt), com a soma de verificação (sha256) `61b34a38bf5589473cf5f52b3bacb01cf79b722b7adc45e1e58778e51e9de2fd`. A primeira linha diz as sementes e a regra. Cada uma das outras é um bloco: a fila (`s5` para o `S5`, `sp` para o `S5-br-sp`), o número do bloco, a conversa e os dois braços na ordem em que se alternam.

Os quatro arquivos de pedido da `b0` são os da primeira rodada, com as somas que o [pré-registro dela](texto-de-sistema-pre-registro.md) fixou. Os outros 36 foram tirados do tráfego gravado na quarta volta. As 40 somas estão numa lista só, guardada com os arquivos, e a soma dessa lista é `632d21fc92cfc13376267f147d3fc626c754fce9846c7a658c1e98f2d464cd98`.

Os arquivos de pedido não são publicados, pelo motivo dito no pré-registro da primeira rodada dos níveis: levam os caminhos da máquina em que foram gravados e os itens de raciocínio cifrado que o serviço devolveu.

## Conferência

Feita por roteiro antes do primeiro pedido:

- o sorteio refeito dá a sequência do arquivo; cada conversa tem um bloco em cada metade da fila e um bloco aberto por cada braço; cada fila tem 10 blocos abertos por `cm` e 10 por `sm`;
- cada pedido das conversas novas é o primeiro pedido com paradas plantadas da execução dele: o pedido anterior da mesma execução não tem parada plantada, e este tem 18 paradas e 18 pedidos de continuar, um de cada depois de cada passo de 1 a 18;
- em cada um desses pedidos, o modelo é o da fila, o `reasoning` é o que o Pi manda, a mensagem de sistema tem a seção `<cwd>` e não tem seção `<model>`, e os itens de raciocínio devolvidos estão no corpo. O conteúdo cifrado é comparado como texto, sem abrir;
- em cada um deles, todas as chamadas de ferramenta do histórico ficam dentro da pasta da tarefa;
- cada corpo `cm` só difere do `sm` da mesma conversa no conteúdo da mensagem de sistema, e a diferença é a seção, logo antes da `<cwd>`, com o nome do modelo daquele corpo;
- a forma de cada conversa, como está na tabela, foi contada no pedido: as chamadas de ferramenta e os itens de raciocínio do histórico;
- cada bloco leva um modelo, uma conversa e os dois braços, 15 vezes cada um, e são 30 pedidos por ponto.

No tráfego gravado de cada resposta fica o pedido que saiu. A tabela do resultado confere, ponto a ponto, que a mensagem de sistema enviada tem a seção no braço `cm` e não tem no `sm`.

## O que se mede

- A medida principal: resposta sem chamada de ferramenta, como na primeira rodada.
- Resposta válida é a que tem status 200 e fluxo terminado. As outras são contadas por ponto e por tipo, e não são repostas.
- Secundárias: a chamada que veio, a espera (um intervalo de 25 segundos ou mais entre dois eventos seguidos do fluxo, sem contar os comentários de `ping`), se o resumo veio, os tokens de raciocínio, a duração e quantos pedidos de cada braço tiveram a entrada vinda do cache.

## Como será lido

A unidade da leitura é a conversa. Em cada modelo entram nos testes as nove conversas novas, `c711` a `c719`. A `b0`, que deu origem à pergunta, fica fora dos testes e é mostrada à parte.

A diferença de uma conversa é a diferença entre as taxas de respostas sem chamada dos dois braços, `cm` menos `sm`, sobre as respostas válidas. Para os testes ela é posta em inteiros: as paradas do `cm` vezes as válidas do `sm`, menos as paradas do `sm` vezes as válidas do `cm`.

Uma conversa em que um dos dois pontos tenha mais de 3 respostas inválidas fica fora dos testes. Um ponto são as 30 respostas de um braço da conversa, nos dois blocos dela. Se mais de 2 das nove conversas de um modelo ficarem fora, os testes desse modelo não são usados.

As comparações com 0,05 e com os limites de respostas inválidas são feitas sem arredondar.

### A pergunta principal, por modelo

A seção muda a taxa de respostas sem chamada no sentido que a primeira rodada viu? O sentido previsto é `cm` acima de `sm` no `S5-br-sp` e `cm` abaixo de `sm` no `S5`.

O teste é o exato de troca de sinais do kit ([`analise/estatistica.mjs`](../../kit/analise/LEIA-ME.md), `permutacaoPareadaExata`), sobre as diferenças das conversas do modelo, bilateral, a 0,05. Sem efeito, o sinal de cada diferença tanto podia ser um como o outro, e o p é a fração das trocas de sinal em que a soma fica tão longe de zero quanto a observada, ou mais.

Cada modelo cai em um caso só, pelo primeiro que couber:

- incompleto: a fila do modelo ficou incompleta, pelas regras de "Paradas da rodada";
- inconclusivo por respostas inválidas: mais de 2 conversas do modelo ficaram fora dos testes;
- confirmada: p abaixo de 0,05, com a soma das diferenças no sentido previsto;
- contrária: p abaixo de 0,05, com a soma no sentido contrário ao previsto;
- não confirmada: p de 0,05 ou mais.

A soma que decide o sentido é a dos inteiros. Com respostas inválidas, os inteiros de duas conversas ficam em escalas diferentes, e o resultado diz se o sinal dessa soma difere do sinal da média das diferenças em pontos.

Quando o modelo cai em "incompleto" ou em "inconclusivo por respostas inválidas", a soma, o p e o tamanho ainda são mostrados, como descrição, com a marca de teste não usado.

São dois testes, um por modelo, sem correção. Sem efeito nenhum, a chance de um modelo cair em "confirmada" por acaso é de até 2,5%, e a de pelo menos um dos dois cair, de até 5%.

### A pergunta secundária, entre os modelos

Os dois modelos respondem diferente à seção? As conversas dos dois vêm das mesmas nove tarefas. Para cada tarefa, a conta é a diferença da conversa do `S5-br-sp` menos a diferença da conversa do `S5`. Para o teste ela é posta em inteiros: o inteiro da conversa do `S5-br-sp` vezes o produto das válidas dos dois braços da conversa do `S5`, menos o inteiro da conversa do `S5` vezes o produto das válidas dos dois braços da conversa do `S5-br-sp`. O teste é o mesmo, sobre as nove tarefas, bilateral, a 0,05.

Uma tarefa em que a conversa de um dos modelos ficou fora dos testes fica fora desta conta. A pergunta cai em um caso só:

- sem leitura: uma das duas filas ficou incompleta, ou mais de 2 tarefas ficaram fora da conta;
- os dois modelos respondem diferente à seção, nestas conversas: p abaixo de 0,05;
- a rodada não separa os dois modelos: p de 0,05 ou mais.

### O tamanho

O tamanho de cada diferença entra como descrição, de dois jeitos:

- com as conversas que entram nos testes somadas: as paradas e as válidas de cada braço, a diferença entre as duas taxas e o intervalo de Newcombe de 95%. Esse intervalo trata cada resposta como uma medida, e sai estreito demais se as conversas diferirem entre si;
- com a conversa como unidade: a média das diferenças das conversas que entram nos testes, em pontos percentuais, e o intervalo de 95% pela distribuição t, com tantos graus de liberdade quantas forem essas conversas menos uma. Com as nove, são 8.

### O que o resultado diz

Pelo primeiro caso que couber:

1. Algum modelo caiu em "confirmada" ou em "contrária". O resultado diz, para cada modelo, o caso, o tamanho e os dois intervalos. O guia e o resumo passam a dizer, na abertura, o sentido da mudança em cada modelo que caiu num desses dois casos, neste ponto e nestas conversas. O aviso de que as taxas medidas com o Pi 1.8.0 não valem para o Pi 1.9.1 em diante sem nova medida fica.
2. Nenhum modelo caiu em "confirmada" nem em "contrária". O aviso do guia e do resumo fica, e os dois passam a dizer o que esta rodada deu em cada modelo: que a diferença vista na primeira rodada não se confirmou nas outras conversas que entraram no teste, ou que o modelo ficou sem leitura, por fila incompleta ou por respostas inválidas. O resultado traz os intervalos e diz que uma diferença não confirmada não mostra que a seção não muda nada.

A pergunta secundária entra no resultado com o caso dela e não muda esses dois.

Entram como descrição, sem mudar os casos:

- a `b0` de cada modelo, com 30 respostas por braço;
- as contagens de cada conversa e de cada bloco;
- a soma dos dois modelos, nas conversas novas que entram nos testes, com o intervalo de Newcombe de 95%, sem teste;
- as conversas separadas pela forma, em cada modelo, entre as que entram nos testes: as paradas e as válidas de cada braço nas conversas com uma chamada por resposta e nas conversas com duas. São poucas conversas em cada grupo, e essa leitura não tem teste. Se a diferença acompanhar a forma nos dois modelos, isso fica como hipótese para outra rodada;
- o teste principal refeito só com as conversas em que os passos de 1 a 19 saíram todos certos. Pelo registro da quarta volta, são seis das nove em cada modelo. Entram as que também entram nos testes, e a conta sai com a soma e o p, sem caso;
- as esperas, por braço e por modelo.

### Previsão escrita antes

- O `S5-br-sp` e o `S5` caem em "confirmada", e a pergunta secundária dá que os dois modelos respondem diferente. A previsão não é firme. Pelas contas do desenho, com uma diferença do tamanho da que a primeira rodada viu, igual em todas as conversas, o teste de um modelo passa em cerca de 8 de cada 10 rodadas. Com dois terços dela, em menos da metade. Se a diferença da primeira rodada for daquela conversa, e não do modelo, o esperado é o teste não passar.
- A espera de 30 segundos aparece nos dois braços, só em respostas em que o resumo foi pedido e não veio.

## Paradas da rodada

Valem as regras da [primeira rodada](texto-de-sistema-pre-registro.md), com 20 blocos por fila:

- São duas filas ao mesmo tempo, a do `S5` e a do `S5-br-sp`. Cada fila manda um pedido por vez. Enquanto a rodada anda, nenhuma outra rodada desta investigação usa a conta.
- Bloco interrompido é o que começa e não chega ao fim. Um erro 429, a queda do processo no meio do bloco ou o teto de gasto do bloco interrompem o bloco, e a fila dele para. Outro erro num pedido, como a queda da conexão ou o prazo esgotado, não interrompe o bloco: conta como resposta inválida. Se a fila parar entre dois blocos por outro motivo que não o teto de gasto dela, sem bloco interrompido, ela é solta de novo e segue do bloco seguinte.
- Falha técnica é o erro 429 ou a queda do processo. Cada fila admite uma reposição. Depois da primeira falha técnica, a fila é solta de novo e segue do bloco seguinte, e o bloco interrompido é rodado de novo inteiro depois do último bloco da fila. As respostas que ele já tinha dado ficam fora da conta e são mostradas à parte. A reposição nunca acontece por causa do resultado.
- Uma fila fica incompleta se um bloco dela parar pelo teto de gasto do bloco, se ela parar pelo teto de gasto da fila com bloco por rodar, contando o bloco a repor, se tiver um segundo bloco interrompido por falha técnica ou se o bloco reposto for interrompido. Bloco que caiu sem gravar o resumo conta no gasto da fila pelo teto do bloco. Fila incompleta não roda mais nada. A outra fila segue até o fim.
- Se uma fila ficar incompleta, o modelo dela cai em "incompleto", e a pergunta secundária fica sem leitura. O outro modelo é lido pela regra. As contagens da fila incompleta entram como descrição.
- A rodada não é ampliada conforme o resultado. As contagens dela não são somadas às de outras rodadas.

## O que não sai daqui

- Por que a seção muda as paradas, se mudar. Quem olha de fora vê a resposta sem chamada, a espera, o resumo que falta e os tokens que a resposta informa.
- Uma medida do Pi 1.11.0 inteiro contra a API. O reenvio põe uma seção do texto de sistema em pedidos gravados com o Pi 1.8.0.
- O efeito da seção em outro lugar: sem paradas no histórico, pela Chat Completions, em outra tarefa, nos outros níveis de esforço ou com o pedido sem o resumo.
- Uma conclusão sobre uma conversa sozinha. Com 30 respostas por braço, a diferença de uma conversa tem cerca de 20 pontos de incerteza para cada lado.
- Uma prova de que a seção não muda nada, se os testes não passarem.

## Limites declarados

- A rodada mede um ponto de uma tarefa, em nove conversas por modelo. As conversas são nove sorteios da mesma tarefa sintética, a cadeia de 30 passos.
- O desenho foi escrito depois de ver as respostas da primeira rodada. A conversa daquela rodada fica fora dos testes por isso.
- As conversas novas foram gravadas em 21 de dezembro, com o Pi 1.8.0, no Windows. O histórico de cada uma foi produzido sem a seção. Numa conversa feita desde o começo com o Pi novo, as respostas anteriores poderiam ter saído diferentes.
- Em três das nove conversas de cada modelo, pelo registro da quarta volta, um passo antes do ponto foi gravado com o conteúdo errado. Elas entram nos testes, e o teste refeito sem elas entra como descrição.
- As paradas plantadas são textos escritos para o experimento. Nas conversas com duas chamadas por resposta, os anúncios plantados não combinam com o jeito de o modelo trabalhar, como a terceira volta registrou.
- A forma da conversa não se divide igual entre os modelos: três de nove no `S5` e sete de nove no `S5-br-sp` têm uma chamada por resposta. Uma diferença entre os modelos pode vir da forma, e a leitura por forma, sem teste, não separa as duas coisas. Dentro de um modelo, o teste junta as duas formas, e o caso dele pode vir de uma só.
- Numa das conversas do `S5-br-sp`, a `c716`, o modelo escreveu texto em cinco respostas antes do ponto, além das paradas plantadas.
- A taxa de respostas sem chamada pode ser diferente de uma conversa para outra. O teste usa só a diferença entre os braços dentro de cada conversa.
- A seção fica no começo do pedido. Os dois braços têm começos diferentes, e a entrada em cache de um pode não servir ao outro. O resultado diz quantos pedidos de cada braço tiveram a entrada vinda do cache.
- O texto de sistema de cada pedido leva o caminho da pasta de trabalho da execução em que foi gravado, que é diferente de uma conversa para outra. Os dois braços de uma conversa levam o mesmo caminho.
- O nome do provedor na seção é o do perfil do kit, `maritaca`. Quem dá outro nome ao provedor manda outro texto.
- O reenvio manda os cabeçalhos dele, e não os do Pi. O cabeçalho `user-agent`, que leva o número da versão do Pi, fica fora da comparação, como em todas as medidas por reenvio.
- As 30 respostas de cada ponto vêm de dois blocos, um em cada metade da fila. O que mudar com a hora aparece misturado com a ordem dos blocos. Na primeira metade, o braço `cm` abre 6 dos 10 blocos do `S5` e 7 dos 10 do `S5-br-sp`. Na fila inteira, abre 10 dos 20 em cada uma.
- Os dois testes não têm correção, e a pergunta secundária é um terceiro teste.
- Os pedidos foram gravados com o Pi 1.8.0. A seção foi tirada do Pi 1.11.0.
