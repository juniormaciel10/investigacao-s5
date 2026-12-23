# O Pi com a Maritaca

Para quem usa o agente de código [Pi](https://github.com/earendil-works/pi) com os modelos `S5` e `S5-br-sp` da Maritaca.
Esta página diz o que configurar hoje e o que esperar de cada ajuste.
A história inteira, com os números de cada experimento, está no [resumo da investigação](README.md).

Onde foi medido: `S5` e `S5-br-sp`, no Windows, de 21 a 23 de dezembro de 2026, quase tudo com pedidos do Pi 1.8.0. Com o Pi 1.11.0 foram medidos a retomada, no bloco (d), e o texto que corrige pela Responses, no bloco (c). Para o Pi 1.9.1 ou mais novo, as taxas dos outros blocos não valem sem nova medida. O motivo e a data de cada medida estão em [O que este guia não garante](#o-que-este-guia-não-garante).

O problema que deu origem a tudo: numa tarefa longa, a resposta do modelo termina com o anúncio da próxima ação e sem a chamada de ferramenta que faria essa ação. Este guia chama isso de parada. Chamada de ferramenta é o pedido que o modelo faz ao agente para ler um arquivo, gravar ou buscar.

## Em uma tela

| Ajuste | O que resolve | Medida que sustenta | O que se perde ou o cuidado |
|---|---|---|---|
| (a) Usar a Responses, com o raciocínio devolvido | Menos paradas numa conversa que já acumulou paradas | Resposta sem chamada em 24 de 100 reenvios com parada depois de cada um dos 18 passos anteriores, contra 91 de 100 pela Chat Completions | Protege em parte. Em execuções inteiras, 7 de 18 pararam, contra 15 de 18 sem o raciocínio, e a soma das paradas não caiu |
| (b) Tirar o pedido de resumo do raciocínio | A espera de 30 segundos antes de a resposta começar | Nenhuma espera em 668 respostas sem o resumo, contra 6 em 553 com ele, em 24 execuções inteiras no esforço `high`. Nos outros quatro níveis, por reenvio, nenhuma em 680 sem o resumo | O Pi deixa de mostrar o texto do pensamento do modelo. A configuração precisa de uma entrada para cada nível de esforço usado |
| (c) Trocar o "continue" por um texto que corrige | Paradas seguidas, uma depois de cada "continue" | Pela Chat Completions, resposta sem chamada em 17 de 100 reenvios com o texto no último pedido de continuar, contra 181 de 200 com o "continue". Pela Responses, em 6 conversas de cada modelo, 0 de 120 contra 24 de 120 no `S5` e 2 de 120 contra 16 de 120 no `S5-br-sp` | Pela Chat Completions perde força se for repetido: 34 de 100 com o texto em todos os pedidos de continuar. Medido por reenvio, uma resposta por vez. Não foi medido em execuções inteiras do Pi |
| (d) Retomada do kit, no modo `obrigar` | A parada deixa de chegar a quem usa | Pela Chat Completions, nenhuma parada chegou ao usuário em 12 execuções, contra 10 de 12 sem a retomada, com o Pi 1.8.0 e de novo com o 1.11.0. Pela Responses, nenhuma em 12, contra 3 de 12: benefício inconclusivo | Medida no esforço `high`, com paradas plantadas e sem terminal, em 12 execuções por célula. É peça de experimento e é opcional. Ela ainda pode agir numa pausa legítima, e o conserto de 23 de dezembro só foi conferido contra o servidor que imita a API: leia o aviso do bloco (d) antes de ligar |
| (e) Não mandar `presence_penalty` nem `top_p` com os padrões da OpenAI | Pedido recusado com erro 400 | `presence_penalty: 0` e `top_p: 1` deram 400 no `S5`, no `S5-br-sp` e no `S5-nano` | O Pi não manda nenhum dos dois. O cuidado é não acrescentar |
| (f) Manter o nível `off` no mapa de níveis | O nível desligado do Pi passa a mandar `none` | Com `none`, 0 tokens de raciocínio no `S5` e no `S5-nano` | Entre `high` e `xhigh` não apareceu diferença que se sustente nas paradas. O nível `max` do Pi só vale num modelo que tenha `max` no mapa |
| (g) Cerca do kit | Chamadas das ferramentas de arquivo que saem da pasta de trabalho | Antes da trava, em 3 das 260 execuções com o Pi o modelo saiu da pasta da tarefa | Não cobre `bash` nem `powershell`, e não isola o sistema. Com o Pi 1.11.0, use o kit de 22 de dezembro em diante |

As frações por reenvio desta tabela descrevem reenvios de pedidos gravados e valem para as conversas de onde esses pedidos saíram. Elas não dizem qual é a frequência de parada em conversas novas. No ponto mais medido, cada modelo parte de uma conversa de base só em cada condição. Nesse mesmo ponto, em nove outras conversas de cada modelo, a taxa de respostas sem chamada foi de 0 de 30 a 15 de 30 no `S5` e de 4 de 30 a 14 de 30 no `S5-br-sp` ([segunda rodada do texto de sistema](resultados/volta-7/texto-de-sistema-2-resultado.md)).

## (a) Falar com a Maritaca pela Responses

O Pi fala com a Maritaca por uma de duas APIs: a Chat Completions e a Responses. Pela Chat Completions o raciocínio do `S5` não chega ao cliente. Pela Responses cada resposta traz um item de raciocínio cifrado, e o Pi devolve todos eles nos pedidos seguintes, sem código novo.

A configuração do Pi para a Responses, no `models.json`:

| Campo | Valor |
|---|---|
| `api` | `openai-responses` |
| `baseUrl` | `https://chat.maritaca.ai/api/v1` |
| `compat.supportsDeveloperRole` | `false` |
| `compat.promptCacheKeyMode` | `disabled` |
| `compat.supportsLongCacheRetention` | `false` |

A chave entra como `"apiKey": "$MARITACA_API_KEY"`, e o Pi troca pelo valor da variável de ambiente na hora do pedido. O kit grava esse perfil numa pasta nova, com a função `criarPerfilPi` de `kit/pi/perfil.mjs`:

```js
criarPerfilPi({ pasta: './perfil-responses', baseUrl: 'https://chat.maritaca.ai/api', api: 'responses' });
```

A função acrescenta o `/v1` à base quando a API é a Responses.

O que foi observado, com parada plantada depois de cada um dos 18 passos anteriores da conversa:

- Por reenvio do mesmo pedido, a resposta veio sem chamada de ferramenta em 24 de 100 pela Responses com o raciocínio devolvido, em 63 de 100 pela Responses sem os itens de raciocínio e em 91 de 100 pela Chat Completions. Com o raciocínio devolvido, uma em cada quatro respostas ainda parou: 5 de 50 no `S5` e 19 de 50 no `S5-br-sp`.
- Em execuções inteiras, 7 de 18 tiveram parada com o raciocínio devolvido, contra 15 de 18 sem ele. A soma das paradas não caiu: 63 contra 54. Das que pararam com o raciocínio devolvido, 4 pararam depois de cada passo até o fim da tarefa.
- Pela Responses o `S5` juntou duas chamadas por resposta e fez a mesma cadeia com metade dos pedidos.

Para quem fica na Chat Completions: o perfil precisa de `compat.supportsStore: false`. Sem ele o Pi manda `store`, e a API recusou o pedido com 422. Resultados: [compatibilidade](resultados/volta-1/compatibilidade-resultado.md#a-configuração-do-pi-que-funciona), [raciocínio devolvido](resultados/volta-3/raciocinio-devolvido-resultado.md) e [execuções inteiras pela Responses](resultados/volta-4/semeadura-resultado.md).

## (b) Tirar o pedido de resumo do raciocínio

Pela Responses, com o raciocínio ligado, o Pi 1.8.0 manda em todo pedido `reasoning: { effort, summary: "auto" }`. O `summary` pede ao serviço um resumo do raciocínio em texto, e o Pi mostra esse resumo como o pensamento do modelo. Nas execuções da quarta volta, 164 de 2.077 respostas pela Responses ficaram 30 segundos paradas antes de começar, e as 164 vieram sem o resumo.

Para tirar o campo, no `models.json`, dentro do modelo:

```json
{ "id": "S5", "samplingParams": { "reasoning": { "effort": "high" } } }
```

O pedido passa a sair com `reasoning` igual a `{ "effort": "high" }`, sem o `summary`. O raciocínio cifrado continua sendo pedido e devolvido.

- O que se ganha. Nenhuma espera em 668 respostas nas execuções inteiras e nenhuma em 900 nos reenvios, contra 6 em 553 e 13 em 600 com o resumo. Cada resposta chega cerca de meio segundo antes.
- O que se perde. O texto que o Pi mostra como pensamento do modelo.
- O que ficou igual. No ponto medido, a resposta veio sem chamada em 54 de 300 reenvios sem o resumo e em 53 de 300 com ele, na soma dos dois modelos. A diferença ficou abaixo da margem de 10 pontos combinada antes.
- A ressalva. No `S5-br-sp` sozinho a medida das paradas não fechou: admite de uma melhora de 7,5 pontos a uma piora de 11,5.
- A espera no `S5-br-sp`. Cinco pedidos desse modelo cuja resposta tinha esperado foram reenviados em 23 de dezembro: esperaram em 46 de 50 reenvios com o `summary` e em nenhum de 50 sem ele. No `S5` tinham sido 50 de 50 e nenhum de 50. Os pedidos são de outras conversas, e os dois números não se comparam.
- O esforço fica fixo. Com essa linha o esforço sai como `high` mesmo com outro nível escolhido no Pi.

Para o esforço seguir o nível escolhido no Pi, o campo é outro, com uma entrada por nível:

```json
{ "id": "S5", "samplingParamsByThinkingLevel": {
    "minimal": { "reasoning": { "effort": "minimal" } },
    "low": { "reasoning": { "effort": "low" } },
    "medium": { "reasoning": { "effort": "medium" } },
    "high": { "reasoning": { "effort": "high" } },
    "xhigh": { "reasoning": { "effort": "xhigh" } } } }
```

- Cada nível precisa da sua entrada. Isso foi conferido no corpo do pedido que o Pi manda, contra o servidor que imita a API, com o Pi 1.8.0 e com o 1.11.0. Com a entrada do nível, o pedido sai sem o `summary` e com o esforço do nível. Um nível sem entrada continua saindo com `summary: "auto"`.
- Nos outros níveis, a medida contra a API foi por reenvio. Em `minimal`, `low`, `medium` e `xhigh`, na soma dos quatro níveis e dos dois modelos, a resposta veio sem chamada em 139 de 600 reenvios sem o resumo e em 141 de 600 com ele, abaixo da margem de 10 pontos. Sem o resumo, nenhuma resposta esperou: 0 de 600 no ponto medido e 0 de 80 nos reenvios de cinco pedidos do `S5` que já tinham esperado. Com o resumo, esperaram 27 de 600 e 80 de 80.
- As ressalvas dos outros níveis. A leitura das paradas é a dos quatro níveis juntos, e um nível sozinho ainda admite uma piora de 8,6 a 15,2 pontos. Em `minimal` e `low`, o teste da espera só passou nos cinco pedidos do `S5`. Os pedidos reenviados foram gravados no esforço `high`, e nenhuma execução inteira do Pi rodou nesses níveis contra a API.

Resultados: [o Pi sem o resumo](resultados/volta-5/sem-resumo-resultado.md#a-recomendação), [segunda medida da espera](resultados/volta-5/espera-resumo-2-resultado.md), [a espera no `S5-br-sp`](resultados/volta-8/nano-e-espera-resultado.md) e [os outros níveis de esforço](resultados/volta-7/niveis-2-resultado.md#a-recomendação).

## (c) Quando a conversa já acumulou paradas seguidas de "continue"

O que foi observado por reenvio: com parada e pedido de continuar depois de cada um dos 18 passos anteriores, a resposta veio sem chamada de ferramenta em 181 de 200 reenvios. Sem nenhuma parada no histórico, em 0 de 200. Cada "continue" rendeu um passo e outra parada. Essas medidas são pela Chat Completions. Pela Responses, o texto que corrige foi medido em 23 de dezembro, e os números estão abaixo. Resultados: [histórico semeado](resultados/volta-1/historico-semeado-resultado.md) e [o texto que corrige pela Responses](resultados/volta-9/texto-que-corrige-resultado.md).

Para quem usa, no lugar do "continue", o texto medido foi este:

```text
Você encerrou a resposta sem chamar nenhuma ferramenta. Não anuncie o que vai fazer: chame a ferramenta na mesma resposta e siga até concluir a tarefa.
```

- Com esse texto só no último pedido de continuar: 17 de 100 respostas sem chamada. Com ele no lugar de todos os pedidos de continuar: 34 de 100. Ele perde força se for repetido muitas vezes.
- Pela Responses, com o raciocínio devolvido e sem o pedido de resumo, em 6 conversas de cada modelo, com pedidos do Pi 1.11.0. Com o "continue" depois de cada uma das 18 paradas: 24 de 120 respostas sem chamada no `S5` e 16 de 120 no `S5-br-sp`. Com esse texto só no último pedido de continuar: 0 de 120 e 2 de 120. Pela regra escrita antes, é diferença nos dois modelos, com o texto abaixo. Com ele em todos os pedidos de continuar, como descrição: 13 de 120 e 16 de 120. Sem nenhuma parada no histórico: 0 de 60 nos dois. Esses números não se comparam com os da Chat Completions.
- Uma instrução de persistência a mais no prompt de sistema não resolveu: 84 de 100.
- Dois passos sem parada antes do ponto medido derrubaram a fração para 1% a 15%.

## (d) A retomada do kit

A retomada é uma extensão do Pi que está no kit. Quando o modelo escreve que vai fazer o próximo passo e encerra o turno sem chamar ferramenta, ela tira essa resposta do contexto e faz o Pi pedir de novo, até 3 vezes seguidas. No modo `obrigar`, o pedido refeito leva `tool_choice: "required"`, um campo que obriga a resposta a trazer uma chamada de ferramenta. Os outros pedidos não levam o campo.

Com o Pi instalado, a partir da pasta `kit/`:

```
KIT_RETOMADA_MODO=obrigar KIT_RETOMADA_REGISTRO=./retomada.jsonl pi -e ./pi/retomada/retomada.ts
```

No PowerShell, defina as variáveis antes (`$env:KIT_RETOMADA_MODO = "obrigar"`). Use o arquivo dentro da pasta do kit, sem copiá-lo sozinho para outro lugar. A retomada é opcional. Ela só é carregada pelo `-e` do comando acima: para desligar, abra o Pi sem ele. Com a variável `KIT_RETOMADA_SINAL` apontando para um arquivo, ela só age enquanto esse arquivo existe.

O que a extensão trata como parada: texto vazio, texto que termina em dois pontos, uma chamada escrita como texto, ou uma última frase que anuncia uma ação ("vou abrir", "agora leio"). Ela não age quando a resposta declara a tarefa concluída, traz uma pergunta em qualquer frase, pede confirmação, lista opções ou avisa na última frase que espera pelo usuário. Desde 23 de dezembro, também não age quando a última frase faz um pedido direto à pessoa ("Para continuar, informe:"), só avisa que espera ("Vou aguardar.") ou prende a ação anunciada a um ato da pessoa ("Só vou apagar a pasta dados/ depois da sua confirmação."). Os cuidados:

- Ela não sabe se a tarefa acabou. Um fecho que anuncia uma ação para depois ("Vou revisar o texto mais tarde.") é pedido de novo, e no modo `obrigar` uma ferramenta roda depois de o trabalho ter acabado.
- Um pedido ao usuário escrito sem interrogação, fora das formas acima, ainda é tratado como parada ("Falta a senha do banco para eu seguir:"). No modo `obrigar`, o pedido refeito obriga uma chamada de ferramenta antes de o usuário responder.
- A regra não sabe por quem o agente espera. "Os testes estão rodando em segundo plano. Vou aguardar." passa sem intervenção, e o usuário escreve "continue".
- Uma parada que traga uma pergunta, ou que junte na última frase um anúncio e um aviso de espera, passa sem intervenção. O usuário escreve "continue", como faria sem a extensão.
- No modo `obrigar`, o `tool_choice` vai só no primeiro envio do pedido refeito. Se o serviço responder com erro e o Pi repetir esse pedido, a repetição sai sem o campo.

A regra e os limites descritos neste bloco são os do kit de 23 de dezembro em diante. O que a versão anterior fazia está no [resultado da checagem](resultados/volta-8/retomada-pausas-resultado.md).

Aviso de 22 de dezembro, e o conserto de 23 de dezembro. Uma checagem da extensão contra o servidor que imita a API, com 20 textos de pausa legítima, mostrou que a lista de cuidados estava incompleta. A extensão de então agiu em 10 dos 20, nas duas versões do Pi e nos dois modos. Além das duas formas já avisadas, ela tratou como parada:

- um pedido de login ou de código que termina em dois pontos ou em "Vou aguardar.";
- uma confirmação de ação sem volta escrita como aviso ("Isto não tem volta. Só vou apagar a pasta dados/ depois da sua confirmação.");
- um pedido de escolha terminado em dois pontos;
- um aviso de que não conseguiu, seguido de um pedido ao usuário ("Vou precisar que você libere a permissão.").

A checagem mostrou também que o limite de 3 valia só para paradas seguidas. A contagem volta a zero a cada chamada de ferramenta, e um modelo que alternasse anúncio e chamada era retomado a cada anúncio. O teste mediu isso até o teto de 30 pedidos dele.

O conserto tem duas partes. A regra passou a deixar sem intervenção o pedido direto à pessoa, a espera sem objeto e a ação presa a um ato da pessoa: dos 20 textos, a extensão age agora em 1, o fecho que anuncia uma ação ("Terminei. Vou deixar aqui o resumo do que mudou: o arquivo a.txt ganhou duas linhas."), que já estava nos cuidados acima. E a extensão ganhou dois limites para o turno, que não voltam a zero com a chamada de ferramenta: o mesmo anúncio depois das mesmas chamadas é descartado no máximo 3 vezes, ou 4 se o ciclo começar depois de outras chamadas, e cabem no máximo 10 intervenções por pedido da pessoa. Quando um limite corta, a parada chega à pessoa, e o pedido seguinte dela zera a conta. Uma mensagem mandada no meio do turno não zera. As variáveis `KIT_RETOMADA_REPETIDAS` e `KIT_RETOMADA_TETO_DO_TURNO` trocam esses números, e 0 desliga cada limite.

O que o conserto não cobre:

- Os 20 textos foram escritos para a checagem, e a regra foi ajustada olhando para eles. Outra forma de pedir algo à pessoa ainda pode ser tratada como parada, como "Preciso da sua senha:" ou uma ação presa a um ato da pessoa escrita de outro jeito ("Vou apagar a pasta dados/ depois que tiver sua permissão."). Nesse caso a resposta sai do contexto e o pedido é refeito. No modo `obrigar`, o pedido refeito obriga uma chamada de ferramenta: com um modelo que obedece ao campo, uma ferramenta roda antes de a pessoa responder.
- O pedido refeito leva todas as ferramentas que o Pi carregou. Pelo código e pela documentação do Pi, com o comando acima isso inclui o terminal, e o Pi não pede aprovação antes de rodar uma ferramenta; a checagem rodou sem terminal. Também pela documentação do Pi, o texto descartado continua na tela. A checagem mediu o outro lado: a mensagem seguinte da pessoa vai ao modelo sem esse texto.
- Um ciclo em que o texto do anúncio ou os argumentos da chamada mudam a cada volta não é reconhecido como repetição. Ele só para no teto de 10 intervenções.
- Os números 3 e 10 saíram das execuções gravadas desta investigação, de uma tarefa só: em 35 execuções, o máximo num pedido do usuário foi de 4 intervenções, e o mesmo anúncio depois das mesmas chamadas nunca apareceu mais de 1 vez. Outro tipo de tarefa pode parar mais vezes num pedido, e aí o teto corta uma retomada que serviria.
- O conserto foi conferido contra o servidor que imita a API, com um modelo de mentira, e nos textos gravados das execuções. Ele não foi medido contra a API.

Ligue a retomada só onde nenhuma ferramenta possa fazer algo sem volta, e com alguém acompanhando a sessão. O [resultado da checagem](resultados/volta-8/retomada-pausas-resultado.md) traz os 20 textos e o que mudou com o conserto, e os testes estão no kit.

O que foi medido, em execuções inteiras de uma cadeia de 30 passos, com parada plantada depois de cada um dos 18 primeiros:

- Modo `obrigar`, pela Chat Completions, com o Pi 1.8.0: nenhuma das 12 execuções teve parada que chegasse ao usuário, contra 10 de 12 sem a retomada. O modelo parou 20 vezes, e a extensão desfez as 20 na primeira tentativa.
- Modo `obrigar`, pela Chat Completions, com o Pi 1.11.0: nenhuma das 12 execuções teve parada que chegasse ao usuário, contra 10 de 12 sem a retomada. O modelo parou 15 vezes, e a extensão desfez as 15 na primeira tentativa. Pela regra escrita antes, funcionou neste lote.
- Modo `obrigar`, pela Responses, com o Pi 1.11.0, com o raciocínio devolvido e sem o pedido de resumo: nenhuma das 12 execuções teve parada que chegasse ao usuário, contra 3 de 12 sem a retomada. A extensão interveio uma vez. Pela regra escrita antes, o benefício é inconclusivo: o teste não separou as duas células.
- Modo `refazer`, sem o `tool_choice`, pela Chat Completions, com o Pi 1.8.0: 8 das 12 execuções ainda tiveram pelo menos uma parada, e de 58 pedidos refeitos, 12 vieram com chamada. Esse modo não foi medido de novo.

Em que condições: as paradas dos 18 primeiros passos foram plantadas, escritas para o experimento. Foi uma tarefa só, mecânica, com contexto pequeno. As execuções foram no esforço `high`, com 12 por célula: zero em 12 ainda admite que perto de um quarto das execuções tenha parada. Pela Responses, a medida é a soma dos blocos (a), (b) e (d), com o Pi 1.11.0. Nela as paradas são plantadas no pedido, do passo 19 em diante, e as duas APIs não foram comparadas entre si. Por essa API a extensão interveio uma vez só, e a medida não diz quanto a retomada ajuda. Na bancada o modelo não tem terminal, e no uso real o agente costuma ter um. A retomada desde o começo da conversa, sem paradas plantadas, não foi medida. O resultado apresenta a extensão como peça de experimento, e este guia também.

A regra que decide o que é parada mudou em três pontos em 22 de dezembro, depois dessa medida. Passada pelas 295 paradas gravadas nas execuções da investigação, a regra nova decide igual à antiga em todas. A regra mudou de novo em 23 de dezembro, com o conserto do aviso acima: passada pelas 432 paradas gravadas até então, ela decide igual à anterior em todas. A extensão funciona igual no Pi 1.8.0 e no 1.11.0: os testes do kit passam nas duas versões, contra o servidor que imita a API. Resultados: [retomada em execuções inteiras](resultados/volta-2/retomada-resultado.md), [a retomada no Pi mais novo, pelas duas APIs](resultados/volta-8/retomada-pi-novo-resultado.md) e [o kit com o Pi 1.11.0](resultados/volta-7/kit-pi-1.11-resultado.md). Detalhes da extensão: [LEIA-ME do kit](kit/pi/LEIA-ME.md#retomada).

## (e) Campos de amostragem

A API só aceitou `presence_penalty` no valor fixo de cada modelo (2 no `S5` e no `S5-br-sp`) e `top_p` em 0.95. Com `presence_penalty: 0` ou `top_p: 1`, que são os padrões da OpenAI, a resposta foi 400. O Pi não manda nenhum dos dois campos e por isso não é afetado. O cuidado vale para quem acrescenta campos de amostragem ao modelo ou usa outro cliente: não mande esses dois. `temperature` e `frequency_penalty` foram aceitos nos valores sondados. Só a Chat Completions foi sondada.

Resultado: [campos de amostragem](resultados/volta-1/amostragem-resultado.md).

## (f) Níveis de esforço e o nível `off`

O perfil do kit declara os modelos com raciocínio e com o mapa de níveis (`thinkingLevelMap`): `off` para `none`, e `minimal`, `low`, `medium`, `high` e `xhigh` com o mesmo nome.

- Na Chat Completions, os seis valores de `reasoning_effort` foram aceitos, e `none` deu 0 tokens de raciocínio no `S5` e no `S5-nano`.
- Sem `off` no mapa, o Pi não manda `reasoning_effort` no nível `off`, e a referência da Maritaca diz que, omitido, o campo vale `xhigh`. Isso vem da leitura do código do Pi e da documentação e não foi medido.
- Entre `high` e `xhigh`, os dois níveis medidos nas paradas dos lotes, não apareceu diferença que se sustente. A recomendação do bloco (b) vale nos cinco níveis com raciocínio, com as ressalvas ditas lá.
- O Pi aceita também o nível `max`, mas só o usa num modelo cujo mapa tenha a entrada `max`. Com o mapa do kit, pedir `max` dá o mesmo pedido que `xhigh`. Isso foi conferido no corpo do pedido, contra o servidor que imita a API. Nenhum nível acima de `xhigh` foi medido contra a API.

Resultado: [compatibilidade](resultados/volta-1/compatibilidade-resultado.md#variante-chat-completions).

## (g) A cerca do kit

As ferramentas de arquivo do Pi (`read`, `write`, `edit`, `ls`, `grep`, `find`) aceitam qualquer caminho do disco. A cerca é uma extensão do kit que barra, antes de executar, a chamada dessas seis ferramentas que sai da pasta. Com o Pi aberto na pasta que se quer cercar:

```
KIT_CERCA_PASTA=/caminho/da/pasta KIT_CERCA_REGISTRO=./cerca.jsonl pi -e /caminho/do/kit/pi/cerca/cerca.ts
```

No PowerShell, defina as variáveis antes, como no bloco (d). Ela vale dentro do processo do Pi e não isola o sistema. Não cobre `bash` nem `powershell`, nem ferramenta registrada por outra extensão.

A cerca tinha um furo que só aparece com o Pi 1.11.0: um link que já exista dentro da pasta, com `@` no começo do nome ou com um espaço especial no nome, e que aponte para fora, deixava a leitura passar. Foi consertado em 22 de dezembro, e o teste que mostra o furo está no kit. Quem baixou o kit antes disso e usa o Pi 1.11.0 deve baixar de novo. Detalhes: [LEIA-ME do kit](kit/pi/LEIA-ME.md#cerca) e [o kit com o Pi 1.11.0](resultados/volta-7/kit-pi-1.11-resultado.md).

## O que este guia não garante

- As tarefas da bancada são sintéticas e mecânicas. A retomada e o raciocínio devolvido foram medidos numa tarefa só, com contexto pequeno, no Pi limpo.
- As paradas plantadas no histórico foram escritas para o experimento. Na bancada o modelo não tem terminal. O Pi roda com seis ferramentas de arquivo.
- O reenvio mede uma resposta. Ele não diz como anda uma execução inteira. Cada taxa por reenvio vale para a conversa de onde o pedido saiu. No ponto mais medido, é uma conversa de base só por modelo em cada condição.
- O texto que corrige foi medido pelas duas APIs, por reenvio: numa conversa pela Chat Completions e em 6 conversas de cada modelo pela Responses. Ele nunca foi medido em execuções inteiras do Pi, e o reenvio não diz como anda uma execução inteira. A retomada foi medida pela Responses em 12 execuções por célula, e o benefício ficou inconclusivo: sem ela só 3 de 12 pararam.
- O gatilho da retomada foi escrito olhando as paradas que a investigação já tinha visto. Em outro tipo de tarefa ele pode deixar passar paradas de outra forma ou agir onde não deve. `tool_choice: "required"` obriga uma chamada mesmo quando o certo seria responder. A checagem de 22 de dezembro achou formas de pausa legítima em que ele agia. O conserto de 23 de dezembro cobre essas formas, menos uma, e foi conferido só contra o servidor que imita a API. O que ele não cobre está no aviso do bloco (d).
- Na medida do Pi sem o resumo, as execuções inteiras são um teste de integração: nenhum problema em 12 ainda admite que até cerca de um quarto das execuções tenha problema.
- As taxas da segunda medida da espera não valem como frequência da espera no uso: os pedidos foram escolhidos porque a resposta tinha esperado. O mesmo vale para a medida da oitava volta no `S5-br-sp`.
- A sonda dos campos de amostragem foi um pedido por valor e por modelo, num horário só.
- Quem olha de fora vê o mesmo fluxo quando o modelo encerra o turno e quando o serviço encerra a resposta. Só a Maritaca confirma qual dos dois aconteceu. O que o serviço faz nos 30 segundos da espera também só a Maritaca vê.
- Nos níveis de esforço fora do `high`, a medida foi por reenvio de pedidos gravados no `high`. Ela não diz como anda uma execução inteira nesses níveis.
- O modelo pode mudar no servidor. As medidas contra a API são de pedidos do Pi 1.8.0, no Windows, menos duas, feitas com o Pi 1.11.0: a da retomada, na oitava volta, e a do texto que corrige pela Responses, na nona. As taxas medidas com o Pi 1.8.0 não valem para o Pi 1.9.1 em diante sem nova medida. Com o Pi 1.11.0, o kit foi conferido contra o servidor que imita a API, a seção nova do texto de sistema foi conferida num ponto, por reenvio, em duas rodadas, a retomada foi medida em 48 execuções inteiras de uma tarefa, e o texto que corrige, por reenvio, pela Responses, em 6 conversas de cada modelo. Os outros ajustes não foram medidos com ele.
- As datas e as versões. As medidas de configuração, retomada, raciocínio devolvido e resumo rodaram em 21 de dezembro de 2026, com o Pi 1.8.0, e cada resultado leva a sua data. O serviço da Maritaca e o Pi mudam, e um ajuste que vale hoje pode deixar de valer. A medida dos outros níveis de esforço rodou em 22 de dezembro. A versão 1.11.0 do Pi saiu em 21 de dezembro. O kit foi conferido com ela em 22 de dezembro, contra o servidor que imita a API, e os testes passam nas duas versões. A retomada com o Pi 1.11.0, no bloco (d), foi medida em execuções inteiras na noite de 22 para 23 de dezembro, e o texto que corrige pela Responses, no bloco (c), por reenvio, em 23 de dezembro.
- Para quem usa o Pi 1.9.1 ou mais novo: as taxas deste guia foram medidas com pedidos do Pi 1.8.0 e não valem para as versões seguintes sem nova medida. Desde a 1.9.1 o texto de sistema do Pi leva uma seção com o nome do modelo. Em 22 de dezembro, uma [conferência por reenvio](resultados/volta-7/texto-de-sistema-resultado.md) pôs essa seção no pedido do ponto mais medido. Na soma dos dois modelos, a taxa de respostas sem chamada de ferramenta não mudou: 75 de 300 com a seção e 72 de 300 sem ela. Por modelo, os números foram em sentidos contrários: 57 de 150 contra 37 de 150 no `S5-br-sp`, e 18 de 150 contra 35 de 150 no `S5`. Pela regra escrita antes da rodada, a piora num dos modelos basta para as taxas antigas deixarem de valer. Uma [segunda rodada](resultados/volta-7/texto-de-sistema-2-resultado.md), no mesmo dia, fez a pergunta por modelo em nove outras conversas de cada um, e a diferença da primeira não se confirmou em nenhum dos dois: 70 de 270 com a seção contra 59 de 270 sem ela no `S5`, e 72 de 270 contra 73 de 270 no `S5-br-sp`. O teste não passar não mostra que a seção não muda nada, e o aviso fica. Nenhuma das duas rodadas mediu os ajustes deste guia com a seção. Depois delas, a retomada, no bloco (d), foi medida com o Pi 1.11.0, em execuções inteiras, e o texto que corrige, no bloco (c), por reenvio de pedidos do Pi 1.11.0 pela Responses. Os outros ajustes continuam sendo o que há de medido.

## De onde vem cada número

- Resumo, com todas as tabelas: [README](README.md).
- Configuração e compatibilidade: [compatibilidade](resultados/volta-1/compatibilidade-resultado.md) e [campos de amostragem](resultados/volta-1/amostragem-resultado.md). Paradas no histórico e o texto que corrige: [histórico semeado](resultados/volta-1/historico-semeado-resultado.md) e, pela Responses, [resultado da nona volta](resultados/volta-9/texto-que-corrige-resultado.md).
- Retomada: [retomada em execuções inteiras](resultados/volta-2/retomada-resultado.md) e [a retomada no Pi mais novo, pelas duas APIs](resultados/volta-8/retomada-pi-novo-resultado.md). O aviso do bloco (d): [a retomada diante de pausas legítimas](resultados/volta-8/retomada-pausas-resultado.md). Raciocínio devolvido: [por reenvio](resultados/volta-3/raciocinio-devolvido-resultado.md) e [em execuções inteiras](resultados/volta-4/semeadura-resultado.md).
- Resumo do raciocínio e espera: [o Pi sem o resumo](resultados/volta-5/sem-resumo-resultado.md), [segunda medida da espera](resultados/volta-5/espera-resumo-2-resultado.md), [a espera no `S5-br-sp`](resultados/volta-8/nano-e-espera-resultado.md) e [os outros níveis de esforço](resultados/volta-7/niveis-2-resultado.md).
- O kit com o Pi 1.11.0: [conferência](resultados/volta-7/kit-pi-1.11-resultado.md). O texto de sistema do Pi mais novo: [conferência por reenvio](resultados/volta-7/texto-de-sistema-resultado.md) e [segunda rodada, em outras conversas](resultados/volta-7/texto-de-sistema-2-resultado.md).
- Trechos de configuração e extensões: [LEIA-ME do kit](kit/pi/LEIA-ME.md).
