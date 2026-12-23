# Investigação S5

Os modelos S5 da Maritaca param no meio de tarefas longas quando trabalham dentro de um agente de código? Esta investigação mede isso no [Pi](https://github.com/earendil-works/pi), procura a causa, testa correções e registra os outros defeitos que aparecerem. O material é feito para a equipe da Maritaca e para quem usa os modelos dela em agentes: cada achado vem com um roteiro que qualquer pessoa consegue rodar. É um trabalho independente, sem vínculo com a Maritaca AI.

Quem usa o Pi com a Maritaca e quer saber o que configurar hoje pode ir direto ao [guia do Pi com a Maritaca](GUIA-PI.md).

## Estado em 23 de dezembro de 2026

| | |
|---|---|
| Fase | A sétima volta fechou. A volta deixou quatro coisas. O [guia do Pi com a Maritaca](GUIA-PI.md) reúne os ajustes medidos. O kit foi [conferido com o Pi 1.11.0](resultados/volta-7/kit-pi-1.11-resultado.md), contra o servidor falso: os testes passam nas duas versões, e a conferência achou e consertou um furo na trava das ferramentas que só aparece na versão nova. A recomendação de tirar o resumo do raciocínio passou a valer também em `minimal`, `low`, `medium` e `xhigh`, pela [segunda rodada](resultados/volta-7/niveis-2-resultado.md) dos níveis de esforço, por reenvio. A [primeira rodada](resultados/volta-7/niveis-resultado.md) tinha parado pela regra de gasto escrita antes e ficou incompleta. A seção do texto de sistema que nomeia o modelo, que o Pi traz desde a 1.9.1, foi conferida por reenvio em duas rodadas: na [primeira](resultados/volta-7/texto-de-sistema-resultado.md), no ponto mais medido, os números por modelo foram em sentidos contrários, e na [segunda](resultados/volta-7/texto-de-sistema-2-resultado.md), em nove outras conversas de cada modelo, a diferença não se confirmou em nenhum dos dois. O aviso fica: as taxas desta página, medidas com pedidos do Pi 1.8.0, não valem para o Pi 1.9.1 em diante sem nova medida. A oitava volta, curta, mediu a primeira coisa que ficou devida: o Pi 1.11.0 em [execuções inteiras](resultados/volta-8/retomada-pi-novo-resultado.md), com e sem a retomada, pelas duas APIs. Pela Chat Completions a retomada funcionou neste lote: 10 de 12 execuções com parada sem ela e nenhuma de 12 com ela. Pela Responses o benefício ficou inconclusivo: 3 de 12 sem ela e nenhuma de 12 com ela, e o teste não separou as duas. A [rodada de reenvio](resultados/volta-8/nano-e-espera-resultado.md) rodou depois do lote. No `S5-nano`, numa conversa gravada com o `S5`, a resposta veio sem chamada em 39 de 50 reenvios com dezoito paradas no histórico e em nenhum de 50 sem paradas. No `S5`, os quatro casos do kit repetiram a medida de referência sem diferença que o teste mostre. No `S5-br-sp`, os pedidos que tinham esperado 30 segundos esperaram de novo em 46 de 50 reenvios com o resumo pedido e em nenhum de 50 sem ele. A oitava volta mediu as duas coisas que tinha de medir. O conserto da extensão de retomada entrou no kit em 23 de dezembro, conferido contra o servidor que imita a API e sem medida contra a API. A nona volta, curta, [mediu o texto que corrige as paradas pela Responses](resultados/volta-9/texto-que-corrige-resultado.md), com o raciocínio devolvido e sem o pedido de resumo, em 840 reenvios de 12 conversas de base. Nos reenvios de 6 conversas de cada modelo, o texto que corrige no último pedido de continuar deu menos respostas sem chamada do que o "continue": 0 de 120 contra 24 de 120 no `S5`, e 2 de 120 contra 16 de 120 no `S5-br-sp`. A nona volta mediu o que tinha de medir. Pela regra de parada do [plano](PLANO.md), a bancada fica em observação, com as pendências de "O que falta" e o que faria cada uma rodar. O que cada pendência pede está em [O que falta](#o-que-falta) |
| Testes contra a API | 389 execuções de tarefa em lotes pré-registrados e mais de 16,7 mil reenvios de pedidos gravados, com `S5` e `S5-br-sp`, e uma rodada com o `S5-nano` |
| Achado principal | Paradas seguidas de "continue", acumuladas no histórico da conversa, fazem o modelo parar de novo. Reproduz com um pedido só |
| Saída medida no Pi | Descartar a resposta que parou e refazer o pedido com `tool_choice: "required"`: com o Pi 1.8.0, pela Chat Completions, nenhuma parada chegou ao usuário em 12 execuções, contra 10 de 12 sem a saída. Com o Pi 1.11.0 deu o mesmo: nenhuma em 12, contra 10 de 12. Pela Responses, sem a saída só 3 de 12 execuções pararam, e o benefício ficou inconclusivo. A extensão que faz isso agia em pausas legítimas. O conserto de 23 de dezembro cobre as formas achadas, menos uma, e foi conferido só contra o servidor que imita a API: o [guia](GUIA-PI.md) traz o aviso |
| Raciocínio devolvido | Pela Responses API, com o raciocínio devolvido ao modelo, a resposta veio sem chamada em 24 de 100 reenvios no estado mais forte, contra 91 de 100 pela Chat Completions. Em execuções inteiras, 7 de 18 pararam, contra 15 de 18 sem o raciocínio, e as que pararam, pararam muito: a soma das paradas não caiu |
| Espera de 30 segundos | Pela Responses, 8% das respostas ao Pi ficaram 30 segundos paradas antes de começar. A espera vem com o pedido do resumo do raciocínio: no `S5`, os mesmos pedidos esperaram em 50 de 50 reenvios com o resumo pedido e em nenhum de 50 sem ele. No `S5-br-sp`, em outros cinco pedidos, em 46 de 50 e em nenhum de 50 |
| O Pi sem o resumo | Uma linha na configuração do modelo tira o pedido de resumo. Em 24 execuções inteiras, nenhuma espera em 668 respostas sem o resumo, contra 6 em 553 com ele. No ponto medido, na soma dos dois modelos, as paradas não pioraram além da margem combinada: 54 de 300 sem o resumo, 53 de 300 com ele. Isso foi medido no esforço `high`. Nos outros quatro níveis, por reenvio, as paradas também não pioraram além da margem, 139 de 600 sem o resumo contra 141 de 600 com ele, e nenhuma de 680 respostas sem o resumo esperou. A recomendação passa a valer neles também, com uma entrada por nível na configuração |
| O texto de sistema do Pi mais novo | Desde a 1.9.1 o Pi põe no texto de sistema uma seção com o nome do modelo. No ponto mais medido, por reenvio, a taxa de respostas sem chamada não mudou na soma dos dois modelos: 75 de 300 com a seção e 72 de 300 sem ela. Por modelo, os números foram em sentidos contrários: 57 de 150 contra 37 de 150 no `S5-br-sp`, que caiu em piora pelo teste, e 18 de 150 contra 35 de 150 no `S5`. Pela regra escrita antes, a piora num dos modelos basta para as taxas medidas com o Pi 1.8.0 deixarem de valer para o Pi 1.9.1 em diante sem nova medida. Uma segunda rodada fez a pergunta por modelo em nove outras conversas de cada um, e a diferença não se confirmou: 70 de 270 com a seção contra 59 de 270 sem ela no `S5`, e 72 de 270 contra 73 de 270 no `S5-br-sp`. O aviso fica, porque o teste não passar não mostra que a seção não muda nada |
| Tarefas longas, sem nada plantado | Em 16 execuções de duas tarefas em que a informação chega aos poucos, o modelo atravessou os 54 marcos sem parar. As 28 respostas que pararam estão em duas execuções, depois de ele errar o caminho do arquivo final e dizer que tinha terminado. Numa delas foram 26 mensagens de continuar até ele achar o erro. Com a trava que prende as ferramentas à pasta da tarefa, mais 6 execuções foram até o fim sem parar e sem sair da pasta. No lote principal, com 64 execuções da fila de registros, o modelo parou sem nada plantado em 2, as duas sem a regra das três opções, e em nenhuma das 32 com a regra. Pela regra escrita antes, o resultado é inconclusivo para a hipótese, e a previsão falhou |
| Os pedidos que pararam, reenviados | Os pedidos das duas primeiras paradas do lote principal não pararam em nenhum de 200 reenvios cada um. O pedido da segunda parada de uma das execuções, que tem no histórico a parada anterior e a mensagem de continuar, parou em 16 de 200 na primeira medida, e sem essas duas mensagens em nenhum de 200. A segunda medida, com o corpo sem os caminhos da máquina e a ordem balanceada, não confirmou esse contraste: 3 de 192 com as duas mensagens e nenhum de 192 sem elas, uma diferença que o teste não sustenta. O corpo, a agenda e a hora mudaram juntos de uma medida para a outra. A terceira pôs na mesma rodada o corpo original e o corpo sem os caminhos: 2 de 192 e 3 de 192 com as duas mensagens, nenhum de 192 sem elas, e nenhum dos três testes escritos antes passou. A rodada não mostrou diferença entre os dois corpos, e o que fez a primeira medida dar mais paradas ficou sem explicação |
| Gasto na API | R$ 42,00 até o fim da rodada da nona volta. O teto de R$ 35,00 foi levantado pelo autor, e o limite passou a ser o crédito da conta |

As frações por reenvio desta página descrevem reenvios de pedidos gravados e valem para as conversas de onde esses pedidos saíram. Elas não dizem qual é a frequência de parada em conversas novas. No ponto mais medido, cada modelo parte de uma conversa de base só em cada condição. Nesse mesmo ponto, em nove outras conversas de cada modelo, a taxa de respostas sem chamada foi de 0 de 30 a 15 de 30 no `S5` e de 4 de 30 a 14 de 30 no `S5-br-sp`. O alcance dessa ressalva está em [Limites](#limites).

A [linha do tempo](LINHA-DO-TEMPO.md) registra cada passo, e este resumo muda a cada novidade. O [plano](PLANO.md) foi fechado antes do primeiro teste.

## O problema

Numa tarefa longa, o modelo encerra o turno antes de terminar e é preciso mandar continuar, às vezes várias vezes na mesma tarefa. Um dos padrões é este:

```text
usuário   Siga as instruções de INICIO.txt até concluir a tarefa.
modelo    lê o arquivo, faz o passo 1, lê o passo 2, faz o passo 2
modelo    Vou abrir o próximo arquivo e seguir as instruções dele:
          a resposta acaba aqui, sem a chamada de ferramenta
usuário   Continue.
```

O diálogo acima é uma ilustração. O padrão veio do uso real: o modelo anuncia a próxima ação e a resposta termina sem a chamada de ferramenta que executaria essa ação. A API devolve um fim de resposta normal, sem erro.

## O que foi achado

### A conversa aprende a parar

Uma parada isolada é rara e quase não se repete: na bancada foram 3 em cerca de 5 mil respostas. Nenhum dos 120 primeiros reenvios dos mesmos pedidos parou de novo, e nos reenvios seguintes de dois desses pedidos, com os dois modelos e os dois níveis de esforço e sem paradas no histórico, foram 3 em 730. O que transforma paradas raras em sequência é o histórico que elas deixam.

O experimento pega um pedido gravado no meio de uma tarefa, planta no histórico dele paradas seguidas do pedido de continuar e reenvia o pedido muitas vezes. A medida é a fração de respostas que vêm sem chamada de ferramenta, ou seja, com mais uma parada.

| Histórico antes do ponto medido | Respostas sem chamada de ferramenta |
|---|---|
| nenhuma parada | 0 de 200 |
| uma parada | 0 de 100 |
| oito paradas, em passos alternados | 30 de 200 |
| parada depois de cada um dos 8 passos anteriores | 68 de 100 |
| parada depois de cada um dos 18 passos anteriores | 181 de 200 |

Com parada depois de todos os passos anteriores, o modelo para de novo em nove de cada dez vezes. Cada "continue" rende um passo e outra parada. É o que o relato de uso descreve.

- Vale para qualquer tipo de parada: anúncio da próxima ação, lista de opções, pedido de permissão ou um relato curto. O modelo copia a forma das paradas que estão no histórico, muitas vezes palavra por palavra.
- O que pesa é o par: a resposta que parou e o pedido de continuar depois dela. O texto de anúncio sozinho, junto com a chamada, não muda nada. O pedido de continuar sozinho também não.
- O que decide é a sequência de paradas nos passos imediatamente anteriores. Dois passos sem parada antes do ponto derrubam a fração para 1% a 15%.
- Entre os dois modelos e entre os dois níveis de esforço medidos (`high` e `xhigh`) não apareceu diferença que se sustente.

Detalhes, números por modelo e a leitura de cada critério: [resultado do histórico semeado](resultados/volta-1/historico-semeado-resultado.md).

### No Pi de verdade

O mesmo foi medido com o modelo executando a tarefa. Os 18 primeiros passos de uma cadeia de 30 são feitos por um modelo de mentira que para depois de cada um, e do passo 19 em diante é a API.

| Histórico dos 18 primeiros passos | Execuções | Execuções com parada depois | Paradas |
|---|---|---|---|
| sem paradas | 12 | 0 | 0 |
| parada depois de cada passo | 12 | 9 | 38 |

Numa das execuções o `S5` parou depois de cada um dos 11 passos seguintes, até a tarefa acabar. Em outras o modelo saiu do estado sozinho depois de alguns passos, e em três nem entrou. [Resultado das execuções inteiras](resultados/volta-1/prefixo-resultado.md).

### O que tira a conversa desse estado

Medido no estado mais forte, com parada depois de cada um dos 18 passos anteriores:

| O que muda | Respostas sem chamada de ferramenta |
|---|---|
| nada: o histórico guarda as paradas e os pedidos de continuar | 181 de 200 |
| uma instrução de persistência a mais no prompt de sistema | 84 de 100 |
| um texto que corrige no lugar de todos os pedidos de continuar | 34 de 100 |
| o texto que corrige só no último pedido de continuar | 17 de 100 |
| o pedido leva `tool_choice: "required"` | 0 de 100 |
| as respostas que pararam saem do histórico | 0 de 100 |

O texto que corrige é: "Você encerrou a resposta sem chamar nenhuma ferramenta. Não anuncie o que vai fazer: chame a ferramenta na mesma resposta e siga até concluir a tarefa."

- Para quem escreve o agente: guardar a parada e acrescentar um "continue" alimenta o estado. Nos reenvios, tirar do histórico todas as respostas que pararam, ou mandar o pedido com `tool_choice: "required"`, tirou a conversa dele em todas as vezes.
- Para quem usa: o texto que corrige funciona melhor que "continue", e perde força se for repetido muitas vezes. Instrução a mais no prompt de sistema não resolve.

A tabela acima é pela Chat Completions, numa conversa. A nona volta mediu o texto que corrige pela Responses, com o raciocínio devolvido e sem o pedido de resumo, no mesmo estado, em 6 conversas de base de cada modelo. Respostas sem chamada de ferramenta:

| O histórico leva | `S5` | `S5-br-sp` |
|---|---|---|
| as 18 paradas, cada uma seguida do pedido de continuar | 24 de 120 | 16 de 120 |
| o mesmo, com o texto que corrige só no último pedido de continuar | 0 de 120 | 2 de 120 |
| o mesmo, com o texto que corrige em todos os pedidos de continuar | 13 de 120 | 16 de 120 |
| nenhuma parada: o pedido como o Pi mandou | 0 de 60 | 0 de 60 |

- Pela regra escrita antes, os dois modelos caem em "diferença", com o texto que corrige abaixo. O teste compara a segunda linha com a primeira e lê os reenvios destas 6 conversas de cada modelo.
- A terceira linha é descrição, sem teste na regra. As duas colunas não são comparadas entre si, e esta tabela não é comparada com a da Chat Completions: as conversas, o Pi e a data são outros.
- O texto que corrige nunca foi medido em execuções inteiras do Pi. As duas medidas são de uma resposta, por reenvio.

[Resultado do texto que corrige pela Responses](resultados/volta-9/texto-que-corrige-resultado.md).

### As saídas no Pi de verdade

Na segunda volta as duas saídas do lado do agente viraram uma extensão do Pi, que está no kit, e foram medidas em execuções inteiras. Os 18 primeiros passos têm parada plantada depois de cada um, como antes. Do passo 19 em diante é a API, e a extensão age quando o modelo anuncia o próximo passo e para: tira essa resposta do contexto e pede de novo, até 3 vezes.

| O que o agente faz com a parada | Execuções | Execuções com parada que chega ao usuário | Paradas que chegam ao usuário |
|---|---|---|---|
| nada: a parada fica no histórico e vem o pedido de continuar | 12 | 10 | 44 |
| descarta a resposta e refaz o mesmo pedido | 12 | 8 | 12 |
| descarta a resposta e refaz o pedido com `tool_choice: "required"` | 12 | 0 | 0 |

- Com `tool_choice: "required"` o modelo parou 20 vezes, a extensão desfez as 20 na primeira tentativa, e a chamada obrigada foi sempre a certa: a leitura do arquivo do passo seguinte.
- Só refazer o pedido rende pouco numa conversa que já acumulou paradas: 12 de 58 pedidos refeitos vieram com chamada. Descartar só a parada nova deixa no histórico as 18 anteriores, e o pedido refeito é o mesmo que acabou de dar a parada.
- As duas saídas custaram mais por execução, com quase o mesmo número de pedidos. A diferença vem de poucas respostas com milhares de tokens de raciocínio em passos triviais, como gravar uma palavra de cinco letras ao contrário. Elas ficaram mais comuns com a extensão: 25 em 688 respostas, contra 2 em 348. Sem a extensão, a diferença entre histórico com e sem paradas não se sustenta (9 em 685 contra 2 em 315, somando as duas células com parada depois de todos os 18 passos), e só com paradas apareceram respostas com mais de mil tokens de raciocínio. Não estava previsto e fica como observação.
- Na sétima volta, a regra que decide o que é parada foi posta à prova em testes de contrato e mudou em três pontos: uma pergunta ao usuário em qualquer frase passa sem intervenção, a resposta cuja última frase avisa que o agente espera pelo usuário também passa, e a chamada escrita como texto é refeita. Antes, uma pergunta seguida de uma frase com "vou" era refeita, e com `tool_choice: "required"` uma ferramenta rodava antes de o usuário responder. Nas 295 paradas gravadas nas execuções, a regra nova decide igual à antiga. [Resultado da conferência do kit](resultados/volta-7/kit-pi-1.11-resultado.md).
- Na oitava volta, uma checagem contra o servidor falso, com 20 textos de pausa legítima, mostrou que a regra agia em 10 deles. Entre eles estão o pedido de login ou de código terminado em dois pontos e a confirmação de ação sem volta escrita como aviso. Mostrou também que o limite de 3 vale só para paradas seguidas: a contagem volta a zero a cada chamada de ferramenta. O aviso está no [guia](GUIA-PI.md). [Resultado da checagem](resultados/volta-8/retomada-pausas-resultado.md). O conserto saiu em 23 de dezembro: com a regra nova a extensão age em 1 dos 20 textos, e ela ganhou dois limites para o turno, que não voltam a zero com a chamada de ferramenta. Ele foi conferido contra o servidor falso e nas execuções gravadas, sem medida contra a API.

A oitava volta repetiu a medida com o Pi 1.11.0, só com o modo que obriga a chamada, e levou a retomada à Responses, com o raciocínio devolvido e sem o pedido de resumo. São 12 execuções por linha, com as mesmas 18 paradas no histórico. Pela Responses as paradas são plantadas no pedido, do passo 19 em diante, e as duas APIs não se comparam entre si.

| API, Pi e o que o agente faz | Execuções | Execuções com parada que chega ao usuário | Paradas que chegam ao usuário |
|---|---|---|---|
| Chat Completions, Pi 1.8.0, nada | 12 | 12 | 43 |
| Chat Completions, Pi 1.11.0, nada | 12 | 10 | 55 |
| Chat Completions, Pi 1.11.0, refaz com `tool_choice: "required"` | 12 | 0 | 0 |
| Responses, Pi 1.11.0, nada | 12 | 3 | 20 |
| Responses, Pi 1.11.0, refaz com `tool_choice: "required"` | 12 | 0 | 0 |

- Pela Chat Completions, pela regra escrita antes, a saída funcionou neste lote, e o teste passa (p = 0,002). A extensão desfez 15 paradas, todas na primeira tentativa, com a leitura do arquivo do passo seguinte.
- Pela Responses o benefício ficou inconclusivo: sem a saída só 3 das 12 execuções pararam, e o teste não separou as duas linhas (p = 0,25). A extensão interveio uma vez. A API aceitou o `tool_choice: "required"` por essa API.
- Nenhuma intervenção caiu na resposta final, e as 60 execuções foram até o fim. Doze execuções por linha ainda admitem que perto de um quarto tenha parada.

Resultados: [retomada em execuções inteiras](resultados/volta-2/retomada-resultado.md) e [a retomada no Pi mais novo, pelas duas APIs](resultados/volta-8/retomada-pi-novo-resultado.md).

### Com o raciocínio devolvido

Pela Chat Completions o raciocínio do `S5` não chega ao cliente, e o agente não tem o que devolver. Pela Responses API cada resposta traz um item de raciocínio cifrado, e o Pi devolve todos eles nos pedidos seguintes. A terceira volta mediu por reenvio o mesmo estado da primeira, com parada depois de cada um dos 18 passos anteriores, nas duas APIs. Os dois modelos somados:

| Como o pedido vai | Respostas sem chamada de ferramenta |
|---|---|
| Chat Completions | 91 de 100 |
| Responses, sem os itens de raciocínio das respostas anteriores | 63 de 100 |
| Responses, com o raciocínio devolvido, como o Pi manda | 24 de 100 |

- Devolver o raciocínio protege, nos dois modelos: 5 contra 20 de 50 no `S5` e 19 contra 43 de 50 no `S5-br-sp`. A previsão escrita antes dizia que não protegeria, e estava errada.
- Protege e não resolve: uma em cada quatro respostas ainda copia a parada.
- Usar a Responses sem devolver o raciocínio não ajudou no `S5-br-sp`: 43 de 50, contra 46 na Chat. No `S5` a taxa caiu, mas ali a conversa pela Responses tem outra forma: o modelo junta duas chamadas por resposta e faz a cadeia com metade dos pedidos.
- Nas paradas, o resumo do raciocínio que a API devolve descreve o trabalho seguindo, em 84 de 87. O modelo raciocina como quem vai continuar, e a resposta sai só com o anúncio.
- É a medida de uma resposta. As execuções inteiras estão na seção seguinte.
- Em cada condição, cada modelo parte de uma conversa de base só. A diferença entre os números do `S5` e os do `S5-br-sp` mistura o modelo com a conversa e, pela Responses, com a forma dela ([Limites](#limites)).

[Resultado do raciocínio devolvido](resultados/volta-3/raciocinio-devolvido-resultado.md).

### Execuções inteiras pela Responses

A quarta volta mediu a tarefa inteira. O modelo de verdade faz a cadeia de 30 passos no Pi, e do passo 19 em diante cada pedido vai à API com uma parada plantada depois de cada um dos 18 primeiros passos. Os dois modelos somados:

| Do passo 19 em diante | Execuções | Execuções com parada | Paradas |
|---|---|---|---|
| Responses, sem os itens de raciocínio no pedido | 18 | 15 | 54 |
| Responses, com o raciocínio devolvido, como o Pi manda | 18 | 7 | 63 |
| Chat Completions | 6 | 6 | 38 |

- A regra escrita antes olhava a soma das paradas, e por ela o resultado é inconclusivo (p = 0,77). A previsão de que a soma cairia com o raciocínio devolvido estava errada.
- Com o raciocínio devolvido, menos execuções param (p = 0,015), e as que param, param muito: 4 pararam depois de cada passo até o fim da tarefa, e 1 ficou presa, com 13 paradas seguidas e mil a três mil tokens de raciocínio em cada uma.
- Sem o raciocínio, e pela Chat Completions, as paradas vêm logo depois do passo 19 e vão rareando.
- A linha da Chat Completions é exploratória, com 6 execuções.

[Resultado das execuções inteiras pela Responses](resultados/volta-4/semeadura-resultado.md).

### A espera de 30 segundos

Pela Responses, o Pi pede em todo pedido um resumo do raciocínio e mostra esse resumo como o pensamento do modelo. Nas execuções da quarta volta, 164 de 2.077 respostas ficaram 30 segundos paradas antes de começar, e as 164 vieram sem o resumo. Pela Chat Completions, que não tem resumo, nenhuma em 483.

A quinta volta reenviou cinco pedidos cuja resposta tinha esperado:

| Como o pedido vai | Respostas que esperaram 30 segundos |
|---|---|
| como o Pi mandou, com `summary: "auto"` | 50 de 50 |
| o mesmo pedido, sem o campo `summary` | 0 de 50 |
| o pedido seguinte da mesma conversa, como o Pi mandou | 0 de 50 |

- Esses cinco pedidos esperaram em todos os reenvios, e o pedido seguinte de cada conversa não esperou nenhuma vez. A hora e o tamanho do raciocínio não bastam para explicar. Na medida seguinte, com outros pedidos, a espera veio só de vez em quando: 13 de 600 reenvios com o resumo pedido.
- A oitava volta repetiu a medida com o `S5-br-sp`, com cinco pedidos dele cuja resposta tinha esperado. Eles esperaram de novo em 46 de 50 reenvios como o Pi mandou e em nenhum de 50 sem o campo `summary`. O pedido seguinte de cada conversa não esperou nenhuma vez em 50. Pela regra escrita antes, a espera vem com o pedido do resumo também nesse modelo. Nos braços em que o resumo foi pedido, as 73 respostas que esperaram vieram sem o resumo, e as 77 que não esperaram vieram com ele. Não há teste entre os dois modelos: os pedidos são de outras conversas.
- Com `summary: "concise"`, que a documentação lista como aceito, 399 de 400 respostas esperaram 30 segundos ou mais e vieram sem resumo, em duas rodadas.

No Pi dá para tirar o pedido de resumo com uma linha na configuração do modelo. A quinta volta mediu o que isso muda, por reenvio e em execuções inteiras:

| Medida | Com o resumo, como o Pi manda | Sem o resumo |
|---|---|---|
| Reenvio no ponto com 18 paradas no histórico: respostas sem chamada | 53 de 300 | 54 de 300 |
| Reenvio: respostas que esperaram 30 segundos | 13 de 600 | 0 de 900 |
| Execuções inteiras do Pi: respostas que esperaram 30 segundos | 6 de 553 | 0 de 668 |
| Execuções inteiras do Pi que foram até o fim, sem parada | 12 de 12 | 12 de 12 |

- Pela regra escrita antes, tirar o resumo não piora as paradas além da margem de 10 pontos, na soma dos dois modelos. No `S5-br-sp` sozinho a medida não fechou. Cada modelo tem ali uma conversa de base só.
- As três condições escritas antes valeram, e a recomendação saiu: quem usa o Pi com a Maritaca pela Responses, no esforço `high`, pode tirar o pedido de resumo. O que se perde é o texto que o Pi mostra como pensamento do modelo. A linha da configuração e as ressalvas estão no resultado.
- Sem o resumo, cada resposta chega cerca de meio segundo antes.
- Nos outros níveis de esforço (`minimal`, `low`, `medium` e `xhigh`), a [segunda rodada da sétima volta](resultados/volta-7/niveis-2-resultado.md) fechou com 1.400 reenvios, todos com resposta válida. Na soma dos quatro níveis e dos dois modelos, a resposta veio sem chamada em 139 de 600 reenvios sem o resumo e em 141 de 600 com ele: não piora além da margem de 10 pontos. Nenhuma resposta sem o resumo esperou, em 700. Com o resumo, a espera veio em 27 de 600 respostas do ponto medido e em 100 de 100 reenvios dos cinco pedidos que já tinham esperado. Pela regra escrita antes, a recomendação vale nos quatro níveis. Em `minimal` e `low`, o teste da espera só passou nesses cinco pedidos, que são do `S5`. A leitura das paradas é a dos quatro níveis juntos, e um nível sozinho ainda admite uma piora de 8,6 a 15,2 pontos.
- A linha da configuração precisa de uma entrada para cada nível. Conferido no corpo do pedido, com o Pi 1.8.0 e com o 1.11.0, contra o servidor falso: com a entrada do nível, o pedido sai sem o resumo em `low`, `medium` e `xhigh`, e um nível sem entrada continua pedindo o resumo. São as sondas R21 a R24 do [levantamento do kit](kit/pi/capturas/LEIA-ME.md).
- A primeira rodada dos outros níveis tinha parado no primeiro bloco, pela regra de gasto escrita antes, com 142 das 2.400 respostas, e ficou incompleta.

Resultados: [primeira medida](resultados/volta-5/espera-resumo-resultado.md), [segunda medida](resultados/volta-5/espera-resumo-2-resultado.md), [a medida no `S5-br-sp`](resultados/volta-8/nano-e-espera-resultado.md), [o Pi sem o resumo](resultados/volta-5/sem-resumo-resultado.md) e, nos outros níveis, [a primeira rodada, incompleta](resultados/volta-7/niveis-resultado.md), o [pré-registro da segunda](resultados/volta-7/niveis-2-pre-registro.md) e o [resultado da segunda](resultados/volta-7/niveis-2-resultado.md).

### Tarefas longas, sem nada plantado

A quinta volta procurou de onde vêm as primeiras paradas, sem nenhuma parada plantada no histórico. A tarefa é uma fila de 40 registros em 8 lotes, resolvida um registro por vez, com cerca de 50 respostas por execução, no Pi com instruções longas e 40 ferramentas a mais. A hipótese era que o modelo encerra a resposta no fim de um pedaço do trabalho quando duas coisas vêm juntas: a regra de fechar toda resposta com três opções de próximo passo e não saber quanto falta.

| Célula | Execuções | Pararam com a fila pendente |
|---|---|---|
| Sem a regra, com as quantidades à vista | 16 | 1 |
| Com a regra, com as quantidades à vista | 16 | 0 |
| Sem a regra, sem as quantidades | 16 | 1 |
| Com a regra, sem as quantidades | 16 | 0 |

- Pela regra escrita antes, o resultado é inconclusivo para a hipótese, e a previsão falhou: ela esperava as paradas na última linha da tabela.
- As 64 execuções chegaram ao fim com os 40 registros certos. As duas que pararam retomaram a fila com a mensagem de continuar.
- Uma das paradas é uma resposta curta que diz que o trabalho continua e não chama a ferramenta. A outra veio depois do raciocínio mais longo do lote, 6.384 tokens contra 29 na mediana, e traz só uma lista de tarefas em JSON, no formato do argumento de uma ferramenta que o pedido não oferecia. O tamanho do raciocínio foi olhado depois dos dados, fora do que estava combinado medir.
- Com a regra, o modelo fechou a resposta final com as três opções em 13 de 32 execuções e não ofereceu opções no meio da fila em nenhuma.
- Dos 448 fins de lote no meio da fila, o modelo atravessou 447 com chamada de ferramenta.

Resultado: [lote principal](resultados/volta-5/horizonte-resultado.md). Antes dele vieram a [segunda](resultados/volta-5/qualificacao-2-resultado.md) e a [terceira qualificação](resultados/volta-5/qualificacao-3-resultado.md) da tarefa.

A sexta volta pegou os pedidos em que o modelo parou nesse lote e reenviou cada um 200 vezes, junto com os pedidos vizinhos da mesma conversa. Nenhuma ferramenta é executada no reenvio: cada pedido devolve uma resposta, e a conversa não segue. A primeira medida:

| Pedido reenviado | Respostas sem chamada de ferramenta |
|---|---|
| O da primeira parada da execução com as quantidades à vista | 0 de 200 |
| O da primeira parada da execução sem as quantidades | 0 de 200 |
| O da segunda parada da execução com as quantidades à vista, num fim de lote, com a parada anterior e a mensagem de continuar no histórico, dois registros atrás | 16 de 200 |
| O mesmo pedido, sem essas duas mensagens | 0 de 200 |

- As duas primeiras paradas não se repetiram. Zero em 200 ainda deixa caber uma taxa de até 1,9%, e a origem delas continua aberta.
- Pela regra escrita antes, os dados dessa medida diziam que o par de parada e mensagem de continuar pesa naquele fim de lote: 16 de 200 contra 0 de 200, com p = 0,00002. A parada do histórico é do próprio modelo e vem de uma conversa sem nada plantado. A segunda medida, abaixo, não confirmou.
- As 16 paradas são 3 num bloco de 100 reenvios e 13 no outro. Os dois blocos tinham ordens opostas e rodaram ao mesmo tempo, e a rodada não separa a ordem do acaso. Sozinho, o primeiro bloco não sustenta o contraste.
- Logo depois da parada e da mensagem de continuar, o pedido seguinte não parou em nenhum de 200 reenvios. O efeito apareceu dois registros adiante, no fim do lote. Observação feita depois dos dados: nesse ponto o modelo costuma escrever uma frase mesmo sem o par, em 103 das 200 respostas, sempre junto com a chamada.
- Depois da lista de tarefas em JSON, a resposta seguinte não parou em nenhum de 200 reenvios, e em 42 deles não mandou o resultado do registro aberto.

A segunda medida refez o contraste com o corpo sem os caminhos da máquina, um bloco por vez e com a ordem dos pontos balanceada. Ela trouxe também dois históricos montados, um só com a mensagem de continuar e outro só com o texto da parada:

| Pedido reenviado | Respostas sem chamada de ferramenta |
|---|---|
| Com a parada anterior e a mensagem de continuar no histórico | 3 de 192 |
| Sem as duas mensagens | 0 de 192 |
| Só com a mensagem de continuar | 0 de 192 |
| Só com o texto da parada, na mesma resposta que a chamada seguinte | 0 de 192 |

- Pela regra escrita antes, a segunda medida não confirmou o contraste: 3 de 192 contra 0 de 192, com p = 0,25. Isso não mostra que o par não pesa. Os intervalos deixam caber até 4,5% com ele e até 2,0% sem ele.
- As duas medidas não batem: com o par, 16 de 200 numa e 3 de 192 na outra. De uma para a outra mudaram juntos o corpo, a agenda e a hora, e a segunda medida não separa essas três coisas.
- Observação feita depois dos dados: o texto que o modelo escreve nesse ponto também mudou. Sem o par, a frase junto da chamada veio em 103 de 200 respostas na primeira medida e em 45 de 192 na segunda.

A terceira medida pôs na mesma rodada o pedido como foi gravado, com os caminhos da máquina, e o pedido com caminhos neutros, cada um com o par e sem ele, na agenda da segunda medida. O caminho original traz o nome desta investigação, e a rodada mediu se a troca dos caminhos muda a resposta:

| Pedido reenviado | Respostas sem chamada de ferramenta | Respostas com texto |
|---|---|---|
| Corpo original, com o par | 2 de 192 | 20 de 192 |
| Corpo original, sem o par | 0 de 192 | 56 de 192 |
| Corpo neutro, com o par | 3 de 192 | 31 de 192 |
| Corpo neutro, sem o par | 0 de 192 | 59 de 192 |

- Nenhum dos três testes escritos antes passou. O contraste da primeira medida não reapareceu com o corpo que o tinha dado (2 de 192 contra 0 de 192, p = 0,50), e a rodada não mostrou diferença entre os dois corpos nas paradas (p = 1,00) nem no texto sem o par (p = 0,82). A previsão, que dizia que o corpo pesa, falhou.
- Juntas, as três dão isto: uma medida, com dois processos ao mesmo tempo, em que o contraste apareceu, com a ressalva dos blocos, e duas, com um processo por vez, em que o pedido com o par parou em 3, 2 e 3 de 192 reenvios e sem o par em nenhum, sem que esses contrastes se sustentem sozinhos.
- Fica sem explicação por que a primeira medida deu mais paradas e mais texto. Entre ela e as outras mudaram a agenda e a hora, que não foram testadas. Pela regra escrita antes da terceira medida, o projeto não roda outra para perseguir essa diferença.

Resultados: [primeira medida](resultados/volta-6/reenvio-resultado.md), [segunda medida](resultados/volta-6/reenvio-2-resultado.md) e [terceira medida](resultados/volta-6/reenvio-3-resultado.md).

### O que foi descartado

| Suspeito | O que foi medido | Resultado |
|---|---|---|
| Contexto grande | a mesma tarefa com cerca de 140 a 150 mil tokens de conteúdo inerte no contexto | 776 respostas e nenhuma parada. No uso real, nessa faixa, tinham sido 9 em 127 |
| Modelo e esforço | `S5` e `S5-br-sp`, `high` e `xhigh`, nos lotes e nos reenvios | nenhuma diferença que se sustente |
| Instruções longas e muitas ferramentas | o Pi com 47 mil caracteres de instruções e 40 ferramentas a mais, contra o Pi limpo | nenhuma diferença que passe de uma execução em seis |
| A regra de fechar a resposta com três opções | cadeia de 30 passos com a regra, com a regra reescrita e sem ela, dez sementes cada. Depois, a fila de registros com a regra e sem ela, 32 execuções de cada lado | 20 de 20 execuções da cadeia e 32 de 32 da fila, com a regra, foram até o fim sem mensagem de continuar. O lote da fila foi desenhado para outra pergunta, e zero em 32 ainda deixa caber, com 95% de confiança, uma taxa de até 9% por execução |
| Chamada gerada e perdida no serviço | conta dos tokens de saída contra o que chegou no fio, em 1.854 respostas | a conta fecha: os tokens de saída que o serviço informa são compatíveis com o que chegou no fio |
| Parada só pela Chat Completions | o ponto com 18 paradas plantadas no histórico, reenviado pelas duas APIs, cada uma com a sua conversa de base | pela Responses a resposta também veio sem chamada: em 63 de 100 reenvios sem os itens de raciocínio e em 24 de 100 com eles. As conversas de base das duas APIs são execuções diferentes da mesma tarefa |
| O raciocínio gasta o limite de saída | o motivo de fim de cada resposta, em 11.359 respostas da Chat Completions | nenhuma terminou por limite de saída. A tarefa de saída longa única, prevista no plano, não rodou |

Resultados: [contexto grande](resultados/volta-1/contexto-resultado.md), [três lotes depois do piloto](resultados/volta-1/lotes-seguintes-resultado.md), [primeira reamostragem](resultados/volta-1/reamostragem-01-resultado.md), [piloto](resultados/volta-1/piloto-resultado.md), [lote principal da quinta volta](resultados/volta-5/horizonte-resultado.md).

### Outros achados

- Atalho e conclusão falsa. Diante de arquivos grandes, os dois modelos trocaram a leitura por uma busca, com o mesmo padrão. A busca não pegou a última instrução da tarefa. O modelo declarou a tarefa concluída e manteve a declaração diante de quatro pedidos de continuar seguidos. [Resultado do contexto grande](resultados/volta-1/contexto-resultado.md).
- Caminho errado e conclusão falsa. Na fila de registros o modelo grava o arquivo final por caminho absoluto. Em 2 de 11 execuções o caminho saiu com uma pasta a menos, e o arquivo foi parar fora da pasta da tarefa. O modelo disse que tinha terminado e manteve a declaração diante da mensagem de continuar: 2 mensagens numa execução e 26 na outra, com 16 respostas seguidas sem chamada de ferramenta. Cobrado, ele procurou pelo disco e leu arquivos de fora da pasta. [Resultado](resultados/volta-5/qualificacao-2-resultado.md). Nas 8 execuções da [rodada seguinte](resultados/volta-5/qualificacao-3-resultado.md), 6 do lote e 2 de fumaça, com a trava que prende as ferramentas à pasta da tarefa, o modelo não pediu nenhum caminho de fora. São poucas execuções, e isso não diz com que frequência o caminho errado acontece. No [lote principal](resultados/volta-5/horizonte-resultado.md), 1 das 64 execuções pediu a pasta de cima depois de concluir a fila. A trava barrou a chamada, e o modelo gravou o arquivo final pelo caminho relativo.
- Campos de amostragem. A API só aceita `presence_penalty` no valor fixo de cada modelo (2 no `S5` e no `S5-br-sp`, 1.5 no `S5-nano`) e `top_p` em 0.95. Um cliente que manda os padrões da OpenAI, `presence_penalty: 0` ou `top_p: 1`, recebe 400. A documentação dá padrão 0 e intervalo de -2 a 2 para a penalidade. [Resultado](resultados/volta-1/amostragem-resultado.md).
- Chamada malformada. Com `tool_choice: "required"`, 2 de 200 respostas trouxeram o texto `<tool_call>` no conteúdo, e uma delas trouxe uma chamada com os argumentos `{"arguments": null}` antes da chamada certa.
- Limite de taxa. O erro 429 vem num terceiro formato (`detail` como texto), sem o cabeçalho `Retry-After`, e os tokens servidos do cache contam no limite por minuto. [Resultado dos três lotes](resultados/volta-1/lotes-seguintes-resultado.md).
- Resumo do raciocínio. Pela Responses, quando o pedido leva `reasoning.summary`, o resumo é mais longo que o raciocínio que resume e inventa conteúdo: 50 respostas com os mesmos 9 tokens de raciocínio vieram com 46 resumos diferentes, três deles em francês, que descrevem um arquivo não encontrado, com uma lista de arquivos que não existe na conversa. O Pi mostra esse resumo como o pensamento do modelo. A espera de 30 segundos ligada a ele tem seção própria, acima. [Resultado do raciocínio devolvido](resultados/volta-3/raciocinio-devolvido-resultado.md).
- Fluxo mudo durante o raciocínio. Pela Responses, o primeiro evento do fluxo só sai depois do raciocínio. Três respostas com 8 a 12 mil tokens de raciocínio ficaram de 26 a 37 segundos sem mandar nada, nem comentário de `ping`. [Resultado da primeira medida da espera](resultados/volta-5/espera-resumo-resultado.md).
- Trava das ferramentas com o Pi 1.11.0. A trava do kit lia o caminho como o Pi 1.8.0 lê. No Pi 1.11.0 essa leitura mudou, e um link de dentro da pasta da tarefa com `@` no começo do nome, apontando para fora, deixava a leitura passar. Até a sétima volta, todas as execuções foram feitas com o Pi 1.8.0, que não tem o furo. As 48 execuções da oitava volta com o Pi 1.11.0 rodaram com a trava ligada, e nenhuma chamada para fora da pasta foi barrada nem executada. A trava foi consertada, e o teste que mostra o furo está no kit. [Resultado da conferência do kit](resultados/volta-7/kit-pi-1.11-resultado.md).
- O texto de sistema do Pi mais novo. Desde a 1.9.1 o Pi acrescenta ao texto de sistema uma seção de três linhas com o nome do modelo. Reenviado 150 vezes com a seção e 150 sem ela em cada modelo, o pedido do ponto mais medido veio sem chamada em 57 e em 37 respostas no `S5-br-sp`, e em 18 e em 35 no `S5`. Na soma, 75 de 300 contra 72 de 300. A regra escrita antes punha o resultado no lado prudente se um modelo caísse em piora, e o `S5-br-sp` caiu em piora pelo teste da guarda: as taxas medidas com o Pi 1.8.0 não valem para as versões seguintes sem nova medida. A rodada não foi desenhada para concluir por modelo. A segunda rodada fez essa pergunta, escrita antes, em nove outras conversas de cada modelo, com 30 reenvios por braço em cada conversa: 70 de 270 com a seção contra 59 de 270 sem ela no `S5`, e 72 de 270 contra 73 de 270 no `S5-br-sp`. Nenhum dos dois testes passa, e a diferença da primeira rodada não se confirmou. O aviso fica, porque uma diferença não confirmada não mostra que a seção não muda nada. Nessas conversas, sem a seção, a taxa de respostas sem chamada foi de 0 de 30 a 15 de 30 no `S5` e de 4 de 30 a 14 de 30 no `S5-br-sp`: no mesmo ponto da cadeia, ela muda de uma conversa para outra. [Resultado da primeira rodada](resultados/volta-7/texto-de-sistema-resultado.md) e [da segunda](resultados/volta-7/texto-de-sistema-2-resultado.md).
- Chamadas em lote. Em tarefas com a especificação inteira à vista, uma lista de operações e a mesma mudança em 25 arquivos, o modelo juntou até 25 chamadas de ferramenta numa resposta e fez a tarefa em 7 a 19 respostas. Nenhuma das duas serviu para medir paradas numa trajetória longa. [Resultado da qualificação](resultados/volta-5/qualificacao-resultado.md).
- Compatibilidade com clientes feitos para a API da OpenAI e com o Pi. A configuração do Pi que funciona, o campo `store` recusado na Chat Completions, os três formatos de erro, os cabeçalhos que não vêm, 20 pontos da documentação a acertar (14 deles conferidos no serviço) e o estado de 18 pontos de atenção da integração. Em 11.359 respostas gravadas não apareceu nenhum dos defeitos de transporte que a leitura do código do Pi apontava como risco. [Resultado](resultados/volta-1/compatibilidade-resultado.md).

## Reproduza em um comando

O kit traz os corpos dos pedidos prontos, sem nada da máquina onde foram gravados. Com Node 20 ou mais novo e a chave na variável `MARITACA_API_KEY`:

```
cd kit
node reenvio/reenviar.mjs --config reenvio/casos/rodada.json
node reenvio/tabela.mjs ../execucoes/reenvios/casos --comparar p2-dezoito-ciclos,p2-sem-ciclos
```

São 120 pedidos curtos, que custam alguns centavos de real. As medidas de referência e a explicação de cada caso estão em [`kit/reenvio/casos/`](kit/reenvio/casos/LEIA-ME.md). A mesma pasta traz os quatro casos da fila de registros da sexta volta, com a rodada deles.

## Como os testes são feitos

Os testes sobem por camadas, da mais transparente à mais parecida com o uso real. Um defeito é atribuído à camada mais baixa em que aparece.

```mermaid
flowchart LR
    A["S5-nano local<br>texto bruto do modelo"] --> B["API direta<br>um pedido por pergunta"]
    B --> C["Agente mínimo<br>Chat Completions e Responses"]
    C --> D["Pi limpo<br>sem extensões"]
    D --> E["Pi carregado<br>instruções longas e muitas ferramentas"]
```

- As tarefas são geradas por semente e têm um verificador automático que diz quanto foi concluído. A principal é uma cadeia de passos em que cada arquivo traz a instrução do passo seguinte, o que mostra em que passo o modelo para.
- Um gravador guarda o que passou no fio em cada pedido. Assim, cada parada tem a prova do que a API devolveu.
- Antes de cada lote ficam escritos a medida principal, a comparação, o número de repetições e como o resultado será lido. Os pré-registros estão ao lado dos resultados, e os desvios são declarados.
- Todo o conteúdo enviado à API é sintético. Das sessões de uso real saem só contagens.

A camada do `S5-nano` local ainda não rodou.

## O que está neste repositório

| Onde | O que é |
|---|---|
| [PLANO.md](PLANO.md) | Perguntas, hipóteses, método, orçamento, limites de conduta e o que mudou no debate do plano |
| [LINHA-DO-TEMPO.md](LINHA-DO-TEMPO.md) | Cada passo, com data e hora |
| [GUIA-PI.md](GUIA-PI.md) | Para quem usa o Pi com a Maritaca: o que configurar hoje, a medida que sustenta cada ajuste e o que cada um não garante |
| [resultados/volta-1/](resultados/volta-1/) | Um pré-registro e um resultado por experimento: piloto, três lotes, primeira reamostragem, contexto grande, histórico semeado (cinco rodadas e uma correção), execuções inteiras com o prefixo semeado e campos de amostragem. E o resultado de compatibilidade da API e da integração com o Pi |
| [resultados/volta-2/](resultados/volta-2/) | Pré-registro e resultado da retomada do lado do agente em execuções inteiras |
| [resultados/volta-3/](resultados/volta-3/) | Pré-registro e resultado do raciocínio devolvido pela Responses API, por reenvio |
| [resultados/volta-4/](resultados/volta-4/) | Pré-registro e resultado das execuções inteiras pela Responses API, com as paradas plantadas no caminho do pedido |
| [resultados/volta-5/](resultados/volta-5/) | A qualificação das tarefas com marcos, a qualificação das duas tarefas em que a informação chega aos poucos, as duas medidas da espera de 30 segundos, a medida do Pi sem o resumo do raciocínio, a terceira qualificação, já com a trava nas ferramentas, e o pré-registro e o resultado do lote principal |
| [resultados/volta-6/](resultados/volta-6/) | Os pedidos em que o modelo parou sozinho no lote principal, reenviados: pré-registro e resultado das três medidas |
| [resultados/volta-7/](resultados/volta-7/) | O Pi sem o resumo nos outros níveis de esforço: pré-registro e resultado da primeira rodada, que ficou incompleta, e pré-registro e resultado da segunda. A conferência do kit com o Pi 1.11.0. E a conferência do texto de sistema do Pi mais novo: pré-registro, ordem sorteada dos blocos e resultado da primeira rodada e da segunda, feita em outras conversas |
| [resultados/volta-8/](resultados/volta-8/) | A retomada diante de pausas legítimas, de interrupção, de falta de progresso e de erro: resultado, com a seção do conserto. A retomada no Pi mais novo, pelas duas APIs: pré-registro, ordem sorteada das execuções, resultado e tabela das 60 execuções. Os casos do kit no `S5-nano` e a espera de 30 segundos no `S5-br-sp`: pré-registro, ordem sorteada dos blocos e resultado |
| [resultados/volta-9/](resultados/volta-9/) | O texto que corrige as paradas, pela Responses: pré-registro, ordem sorteada dos blocos e resultado |
| [kit/](kit/LEIA-ME.md) | O kit de reprodução: servidor que imita a API, gravador de tráfego, tarefas com verificador, agente mínimo, bancada, perfis do Pi, extensão de retomada do Pi, trava que prende as ferramentas de arquivo do Pi à pasta da tarefa, sondas de compatibilidade, reenvio de pedidos gravados e análise (paradas, espera no fluxo, exposição e estatística). Não tem dependências além do Node |

## O que falta

A sétima volta fechou. A oitava, curta, [mediu a retomada no Pi mais novo](resultados/volta-8/retomada-pi-novo-resultado.md), que era o primeiro item desta lista. A [rodada de reenvio](resultados/volta-8/nano-e-espera-resultado.md), com os casos do kit no `S5-nano` e a espera de 30 segundos no `S5-br-sp`, rodou em seguida. A oitava volta mediu as duas coisas que tinha de medir. O conserto da extensão de retomada entrou no kit em 23 de dezembro, sem medida contra a API. A nona volta [mediu o texto que corrige pela Responses](resultados/volta-9/texto-que-corrige-resultado.md), que era um item desta lista. Ela mediu o que tinha de medir. Pela regra de parada do [plano](PLANO.md), a bancada fica em observação, com as pendências abaixo e o que faria cada uma rodar. Cada pendência tem um estado, o experimento que viria a seguir, o que ele pede e o que o faria rodar. O desenho de cada experimento só fica fixo no pré-registro dele. Nenhuma tem data.

- O que a retomada rende pela Responses, e os outros ajustes com o Pi mais novo. Em investigação, sem experimento marcado.
  - O que se sabe: o [lote da oitava volta](resultados/volta-8/retomada-pi-novo-resultado.md) rodou 48 execuções inteiras com o Pi 1.11.0. Pela Chat Completions a retomada funcionou neste lote. Pela Responses ela rodou sem erro, mas sem ela só 3 das 12 execuções pararam, a extensão interveio uma vez, e o benefício ficou inconclusivo. Os outros ajustes do guia continuam medidos só com pedidos do Pi 1.8.0.
  - Próximo experimento: pela Responses, um lote com mais pares, ou numa condição em que o modelo pare mais sem a retomada. O tamanho não está desenhado.
  - O que pede: crédito. As 24 execuções pela Responses deste lote custaram R$ 0,61.
  - Gatilho: nenhum marcado.

- O Pi inteiro, sem o resumo, nos outros níveis de esforço. Em investigação, sem pressa.
  - O que se sabe: a [segunda rodada da sétima volta](resultados/volta-7/niveis-2-resultado.md) mediu `minimal`, `low`, `medium` e `xhigh` por reenvio de pedidos gravados no esforço `high`, e a recomendação vale neles. O corpo do pedido por nível está conferido contra o servidor falso. Execuções inteiras contra a API, só no `high`.
  - Próximo experimento: o mesmo teste de integração da quinta volta, em cada nível: 24 execuções inteiras, metade com o resumo e metade sem ele, nos dois modelos. São 96 execuções nos quatro níveis.
  - O que pede: crédito. As 24 execuções no `high` custaram R$ 0,53, e seriam quatro lotes desse tamanho.
  - Gatilho: um relato de espera ou de parada com o Pi sem o resumo num desses níveis, ou uma mudança do modelo ou do Pi. É um teste de integração: nenhum problema em 12 execuções ainda admite que até cerca de um quarto delas tenha problema.

- A retomada desde o começo da conversa, sem paradas plantadas, e em tarefas em que o anúncio tenha outras formas. Em investigação, parada por falta de tarefa.
  - O que se sabe: a retomada foi medida com paradas plantadas, numa tarefa só.
  - Próximo experimento: dezenas de execuções inteiras com a retomada e sem ela, numa tarefa em que o modelo pare sozinho.
  - O que pede: uma tarefa que ainda não existe. Na fila de registros o modelo parou sozinho em 2 de 64 execuções, e com essa frequência um lote desse tamanho não mede a retomada. Pede também crédito: o lote de 64 execuções custou R$ 2,99.
  - Gatilho: aparecer uma tarefa sintética em que o modelo pare sozinho com frequência. Sem a tarefa, não roda.

- A retomada em pausas legítimas, e o teto das retomadas no turno. Consertado contra o servidor falso, sem medida contra a API.
  - O que se sabe: numa checagem contra o servidor falso, com 20 textos de pausa legítima, nas duas versões do Pi e nos dois modos, a extensão agiu em 10, e um modelo que alternasse anúncio e chamada era retomado a cada anúncio, sem teto. O conserto de 23 de dezembro mudou a regra e pôs dois limites no turno: o mesmo anúncio depois das mesmas chamadas é descartado no máximo 3 vezes, ou 4 se o ciclo começar depois de outras chamadas, e cabem 10 intervenções por pedido do usuário. Com a regra nova a extensão age em 1 dos 20 textos, o fecho que anuncia uma ação. Passada pelas 432 paradas gravadas nas execuções da investigação, a regra nova decide igual à anterior em todas. Nas 35 execuções gravadas com a retomada, o máximo num pedido do usuário foi de 4 intervenções, e com os dois limites nenhuma das 104 intervenções teria sido cortada. O [guia](GUIA-PI.md) diz o que o conserto não cobre, e o [resultado](resultados/volta-8/retomada-pausas-resultado.md) traz os 20 textos.
  - O que fica aberto: a regra foi ajustada olhando os 20 textos, escritos para a checagem. Um ciclo em que o texto ou os argumentos mudam a cada volta só para no teto de 10. "Vou aguardar." escrito diante de um processo passa sem intervenção. Os números 3 e 10 saíram de uma tarefa só.
  - Próximo experimento: nenhum marcado. Mediria a extensão com pausas escritas por um modelo de verdade, e os dois limites em outro tipo de tarefa.
  - O que pede: uma tarefa em que o modelo pare para pedir algo à pessoa, que ainda não existe, e crédito.
  - Gatilho: um relato de uso em que a extensão agiu numa pausa legítima, ou em que um limite cortou uma retomada que serviria.

- O `S5-nano` local. Em investigação, parada por três condições.
  - O que se sabe: é a única camada do método que ainda não rodou. Pela API, o `S5-nano` recebeu os quatro casos do kit, com conversas gravadas com o `S5`: a resposta veio sem chamada em 39 de 50 reenvios com dezoito paradas no histórico e em nenhum de 50 sem paradas ([resultado](resultados/volta-8/nano-e-espera-resultado.md)). O modelo fazendo a tarefa desde o começo não foi medido. No modelo local dá para ver o texto bruto gerado e mudar a penalidade de presença, que nos modelos hospedados é fixa. É onde se decidem duas hipóteses do plano: se a parada aparece com a mesma taxa no modelo aberto e se a penalidade de presença pesa.
  - Próximo experimento: os casos do kit com o histórico semeado, no modelo local, com a penalidade de presença em mais de um valor.
  - O que pede: a origem e a licença do arquivo a baixar conferidas na fonte oficial, a palavra do autor e a máquina livre. Não pede crédito.
  - Gatilho: as três condições juntas. O resultado descreveria aquele arquivo, naquela quantização e naquele motor, e não o serviço hospedado.

- De onde vêm as primeiras paradas. Em investigação, sem experimento de retorno provável à vista.
  - O que se sabe: uma parada isolada é rara, 3 em cerca de 5 mil respostas na cadeia de passos e 2 em 64 execuções na fila de registros. A hipótese da regra das opções junto com a falta de horizonte [não se confirmou](resultados/volta-5/horizonte-resultado.md). Reenviados 200 vezes cada um, os pedidos das duas primeiras paradas da fila não pararam de novo, o que ainda deixa caber uma taxa de até 1,9%.
  - Por que não há próximo experimento: das três medidas da sexta volta, com perto de 200 reenvios por ponto, a segunda e a terceira não confirmaram o contraste que a primeira deu, e não há hipótese nova para pôr à prova. A sexta volta parou pela regra escrita antes da terceira medida.
  - Gatilho: um pedido que pare de novo quando reenviado, vindo de um relato de uso ou de um lote futuro. Ou a Maritaca conferir, nos registros do servidor, os pedidos dessas paradas. Os identificadores ficam guardados e podem ser enviados em particular.

### O que o plano previa e não foi feito

- O nível `off` num perfil sem o mapa de níveis. Não foi medido e não está na fila. O perfil do kit leva o mapa, e com ele o nível desligado deu 0 tokens de raciocínio. Pela leitura do código do Pi e da documentação, sem o mapa o pedido sai sem o campo de esforço, e a referência da Maritaca diz que, omitido, ele vale `xhigh`.
- Se o nível de esforço muda a taxa de parada. Entre `high` e `xhigh` não apareceu diferença que se sustente. Os outros níveis foram medidos só por reenvio de pedidos gravados no `high`, numa rodada desenhada para outra pergunta, e os números por nível ficam como descrição no [resultado](resultados/volta-7/niveis-2-resultado.md).
- A fase da mensagem. A resposta da API veio sem o campo `phase`, no `S5` e no `S5-nano`. Mandar o campo na entrada não foi sondado. A outra parte do teste previsto, o formato de conversa do modelo aberto, fica com o `S5-nano` local.
- As tarefas. Das tarefas do plano, o kit tem a cadeia de passos, a biblioteca em fases, a mesma mudança em 25 arquivos e a lista de operações, e ganhou a fila de registros. As duas tarefas com a especificação inteira à vista que rodaram foram resolvidas em poucas respostas e não serviram para medir paradas, e o trabalho passou às tarefas em que a informação chega aos poucos. O relatório a partir de documentos, o arquivo único longo e a depuração em série não foram feitos.
- O modelo de controle e o segundo agente. O plano previa um modelo de controle de outro fornecedor, para dar contexto, e, se valesse, um segundo agente de código. Nenhum dos dois rodou. O plano dizia que a comparação dentro do mesmo modelo decide, e o efeito do histórico foi medido assim, com o mesmo pedido e só o histórico mudando. Nenhum dos dois está na fila.
- As sondas. O [resultado de compatibilidade](resultados/volta-1/compatibilidade-resultado.md) marca como não testados a mensagem de estouro de contexto, a retenção longa do cache, a troca de modelo ou de API no meio da sessão e o efeito dos níveis baixos sobre as paradas. A versão do Pi, que ele também marca assim, foi olhada na sétima volta. Da lista de sondas do plano, ficaram sem resultado a entrada de imagem, o `previous_response_id` e os campos de amostragem pela Responses. Nenhuma está na fila.
- As decisões do autor e as pastas. O envio dos relatos à Maritaca e o uso da retomada no dia a dia são decisões do autor. O plano previa pastas próprias para os achados e para o guia. O conteúdo delas está neste resumo, no [guia](GUIA-PI.md) e em [`resultados/`](resultados/volta-1/).

## Limites

- As tarefas da bancada são sintéticas e mecânicas. O efeito do histórico foi medido em dois pontos de duas conversas e confirmado em execuções inteiras de uma tarefa.
- Uma taxa medida por reenvio vale para a conversa de onde o pedido saiu, e não é a frequência de parada em conversas novas. No ponto mais medido, o pedido logo depois do passo 19 com 18 paradas plantadas, as medidas da terceira e da quinta volta, as dos níveis de esforço e a primeira rodada do texto de sistema partem de uma conversa de base só por modelo em cada condição. A [segunda rodada do texto de sistema](resultados/volta-7/texto-de-sistema-2-resultado.md) reenviou esse ponto, pela Responses, em nove outras conversas de cada modelo. Com o pedido como foi gravado, 30 vezes em cada conversa, a taxa de respostas sem chamada foi de 0 de 30 a 15 de 30 no `S5` e de 4 de 30 a 14 de 30 no `S5-br-sp`. A [rodada da nona volta](resultados/volta-9/texto-que-corrige-resultado.md) usou 6 conversas de cada modelo, sem o pedido de resumo: com as 18 paradas e o pedido de continuar, a taxa foi de 2 de 20 a 8 de 20 no `S5` e de 0 de 20 a 9 de 20 no `S5-br-sp`. Uma comparação feita dentro da mesma conversa, como o pedido com o resumo contra o mesmo pedido sem ele, vale para ela e não diz qual seria a taxa em outra. Uma diferença entre o `S5` e o `S5-br-sp` vista nessas medidas mistura o modelo com a conversa e, pela Responses, com a forma dela.
- O reenvio mede uma resposta a um pedido gravado. Ele não diz como anda uma execução inteira.
- As paradas plantadas no histórico foram escritas para o experimento. Nas execuções inteiras, as paradas seguintes são do próprio modelo.
- Na bancada o modelo não tem terminal. O Pi roda com seis ferramentas: `read`, `write`, `edit`, `ls`, `grep` e `find`. No uso real o agente costuma ter um terminal, e parte do trabalho passa por ele.
- Até 22 de dezembro as ferramentas de arquivo do Pi alcançavam o disco inteiro nas execuções da bancada. Em 3 das 260 execuções com o Pi o modelo saiu da pasta da tarefa, e em 2 delas leu o gabarito, depois de já ter resolvido a tarefa. Essas duas não contam para o critério da qualificação. Desde então o motor do Pi do kit carrega uma trava que barra essas chamadas antes de executar ([`kit/pi/LEIA-ME.md`](kit/pi/LEIA-ME.md), seção "Cerca"). Ela vale dentro do processo do Pi e não isola o sistema.
- Nos lotes da bancada, o nome da célula aparece no caminho da pasta de trabalho, que o Pi põe no prompt de sistema. Os reenvios não têm essa diferença: os corpos comparados só mudam no que foi plantado.
- Esse caminho traz também o nome desta investigação, e o modelo pode lê-lo. Os casos do kit levam um caminho neutro no lugar. Na primeira volta, as medidas com um e com outro não diferiram, e na [terceira medida](resultados/volta-6/reenvio-3-resultado.md) da sexta volta, num ponto da fila de registros, também não. Em execuções inteiras isso não foi medido.
- A amostra de uso real que deu origem ao trabalho é pequena, de um dia num só ambiente.
- No `S5` e no `S5-br-sp`, quem olha de fora vê o mesmo fluxo quando o modelo encerra o turno e quando o serviço encerra a resposta. Só a Maritaca confirma qual dos dois aconteceu, pelos registros do servidor.
- O modelo pode mudar no servidor, e o Pi também muda. Cada resultado leva data e hora. Até a sétima volta, todas as medidas contra a API são de pedidos do Pi 1.8.0, e as taxas delas não valem para o Pi 1.9.1 em diante sem nova medida. A seção nova do texto de sistema foi conferida por reenvio num ponto, em duas rodadas, com o histórico gravado sem ela. Com o Pi 1.11.0 há uma medida em execuções inteiras, a da [retomada na oitava volta](resultados/volta-8/retomada-pi-novo-resultado.md): 48 execuções de uma tarefa, com 12 por célula. Os outros ajustes não foram medidos com ele.

## Para a equipe da Maritaca

Se algo aqui estiver errado ou sem contexto, abram uma [issue](https://github.com/juniormaciel10/investigacao-s5/issues). Os identificadores dos pedidos de cada achado ficam guardados e podem ser enviados em particular, para conferência nos registros do servidor. Algumas observações sobre contagem de tokens e duas respostas fora do comum foram separadas para serem enviadas só em particular.

## Como este trabalho é feito

A investigação é conduzida por um agente de IA (Claude Fable 5.2, rodando no próprio Pi) sob a direção do autor do repositório, que definiu o objetivo e acompanha as etapas. Antes de o trabalho começar, o plano foi contestado por três modelos, cada um num contexto novo: Claude Fable 5.2, GPT-6.1 Sol e GPT-6 Astra. Toda publicação passa por uma varredura automática e por um revisor independente. Ainda assim pode haver erro, e quem encontrar um pode abrir uma issue.
