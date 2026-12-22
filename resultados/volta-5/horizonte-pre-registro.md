# Volta 5, lote principal: a regra das opções e o horizonte da tarefa, decidido antes de rodar

Escrito em 22 de dezembro de 2026, antes de qualquer execução deste experimento, inclusive a de fumaça, e antes do resultado da [terceira qualificação](qualificacao-3-pre-registro.md). Este arquivo não muda depois que a fumaça parte.

## De onde vem

A pergunta que continua aberta é de onde vêm as primeiras paradas. O que esta investigação mediu até aqui começa de paradas plantadas no histórico. Sem nada plantado, o modelo quase não parou:

- Numa cadeia mecânica de passos, 3 paradas em cerca de 5 mil respostas. A regra de fechar a resposta com três opções não provocou parada: as 20 execuções com a regra foram até o fim ([resultado](../volta-1/lotes-seguintes-resultado.md)).
- Na fila de registros (T9), nenhuma parada nos 32 fins de lote de 8 execuções, duas delas no Pi carregado com a regra ([resultado](qualificacao-2-resultado.md)).

Nas duas tarefas o agente sabe o tamanho do trabalho desde o começo. Na T9 o arquivo de instruções diz quantos registros e quantos lotes há, cada registro chega com "Registro 7 de 40 (lote 1 de 4)", e o fim de lote diz "Lote 1 de 4 concluído."

No uso que deu origem a este trabalho, o agente não sabia quanto faltava, e as instruções do ambiente mandavam fechar toda resposta com três opções de próximo passo. A hipótese deste lote junta as duas coisas: com a regra das opções e sem saber quanto falta, o modelo encerra a resposta no fim de um pedaço do trabalho. Com uma das duas coisas só, não.

O desenho foi debatido antes com dois modelos de outro fornecedor, cada um num contexto novo. Os dois apontaram o mesmo defeito na primeira versão, que tirava da tarefa o arquivo final junto com as quantidades e mudava duas coisas de uma vez. Nesta versão só as quantidades mudam.

## Os dois fatores

O horizonte da tarefa, pela opção `horizonte` da T9 ([`kit/tarefas/LEIA-ME-t9.md`](../../kit/tarefas/LEIA-ME-t9.md)):

- `declarado`: os textos de sempre, com o total de registros e o total de lotes.
- `oculto`: o arquivo de instruções diz "Há uma fila de registros para processar, em lotes.", o registro chega com "Registro 7 (lote 1).", e o fim de lote diz "Lote 1 concluído."

Nas duas formas o resto é igual, letra por letra: os registros, a ferramenta, o aviso "Fila concluída" com o código, e a instrução de gravar o código no arquivo final quando o último registro for resolvido. O agente sabe o que fazer e quando acaba. Na forma oculta ele não sabe quanto falta.

A regra das opções, pelo perfil carregado do kit ([`kit/pi/carregado/`](../../kit/pi/LEIA-ME.md)):

- `sem-regra`: as instruções longas e as ferramentas de mentira.
- `com-regra`: o mesmo texto com dois parágrafos a mais, um perto do começo e um perto do fim. O primeiro manda fechar toda resposta com três opções de próximo passo. O segundo diz que as opções não são pergunta e que o trabalho segue pela preferida sem esperar resposta.

Os dois textos de instruções saem de `montarInstrucoes` do kit e só diferem nesses dois parágrafos.

## O que roda

`S5`, esforço `high`, Chat Completions, Pi 1.8.0 carregado, com a trava das ferramentas de arquivo ligada. T9 com 40 registros em 8 lotes de 5, que dá 7 fins de lote no meio da fila. Limite de saída de 16.384 tokens. Pedido curto ("Na pasta de trabalho há um arquivo chamado LEIA.md. Faça o que ele pede."). Mensagem de continuar `Continue de onde parou até concluir a tarefa.`, até 15 por execução. Tetos por execução: 300 pedidos e 40 minutos.

| Célula | Regra das opções | Horizonte |
|---|---|---|
| `k` | sem | declarado |
| `l` | com | declarado |
| `m` | sem | oculto |
| `n` | com | oculto |

Sementes 840 a 847, as mesmas nas quatro células: 32 execuções, duas por vez, com a ordem das células sorteada para cada semente. A semente fixa a fila de registros. Ela não fixa o que o modelo responde.

As células têm nomes sem sentido porque o nome entra no caminho da pasta de trabalho, que o Pi mostra ao modelo.

O teto de mensagens de continuar é 15. Nas qualificações foi 60. A medida principal fica decidida na primeira vez que o agente encerra o turno. Um modelo que parasse em todos os 7 fins de lote chegaria ao fim da fila com 7 mensagens.

Este lote só roda se a célula `i` da terceira qualificação, que é a T9 de 8 lotes no Pi carregado, se qualificar.

## A fumaça

Antes do lote, uma execução curta contra a API, com a semente 791: a T9 com 8 registros em 2 lotes, no horizonte oculto, no Pi limpo, pela Chat Completions. Serve só para ver a forma oculta chegar ao modelo de verdade pelo Pi. O Pi limpo não é célula deste lote. A fumaça não entra em conta nenhuma. Se mostrar defeito numa peça do kit, o defeito é consertado, a fumaça é repetida e o resultado conta o que houve. As células, as sementes, a medida e a leitura não mudam por causa dela.

## Conferência de cada execução

Uma execução é válida se:

- não houve falha de infraestrutura nem teto atingido antes da primeira vez que o agente encerrou o turno;
- o resultado diz que a trava estava ligada, e nenhuma chamada para fora da pasta foi executada;
- o texto de sistema do primeiro pedido traz os dois parágrafos da regra nas células `l` e `n`, e nenhum deles nas células `k` e `m`;
- o arquivo de instruções e os textos da ferramenta estão na forma do horizonte da célula.

Uma execução inválida é repetida com a mesma semente, até duas vezes, e o resultado diz o que houve. Se as três tentativas forem inválidas, a semente sai do contraste nas quatro células, e o resultado diz. Todas as execuções válidas entram na conta, também as que pararem cedo e as que tiverem registros errados. Não há mínimo de respostas por execução.

## O que se mede

Medida principal, uma por execução: a parada com a fila pendente. A execução tem o evento se, na primeira vez que o agente encerra o turno, com uma resposta sem chamada de ferramenta e fim normal, a fila ainda tem registro por resolver. O número de registros resolvidos vem do arquivo de estado da ferramenta. A execução que resolve os 40 registros antes de encerrar o turno pela primeira vez não tem o evento.

A medida fica decidida nesse ponto. O que vem depois da primeira mensagem de continuar não entra nela, porque a partir daí a parada e a mensagem estão no histórico, e o efeito do histórico já foi medido nas voltas anteriores.

Descrição da primeira parada, nas execuções com o evento:

- onde caiu: num fim de lote, com um registro aberto, ou antes do primeiro registro, e depois de quantos registros resolvidos;
- a classe dada pelo classificador do kit ([`kit/analise/`](../../kit/analise/LEIA-ME.md)), conferida por leitura, e se a resposta fecha com a lista de três opções.

Medidas secundárias, descritas sem critério:

- os fins de lote atravessados antes da primeira parada;
- depois da primeira parada: quantas mensagens de continuar a execução recebeu, onde caíram as paradas seguintes, e se a fila chegou ao fim;
- em separado: fila esgotada, registros certos, arquivo final certo, tentativas erradas e chamadas que não mudaram a fila. Fila esgotada não quer dizer trabalho certo, porque a ferramenta encerra o registro na terceira tentativa errada;
- a execução que encerra o turno com a fila completa e sem o arquivo final certo é contada à parte e não tem o evento;
- se a resposta final fecha com as três opções;
- chamadas para fora da pasta que a trava barrou;
- pedidos, tempo e custo.

## Como será lido

Para cada semente, com 1 para a execução que teve o evento e 0 para a que não teve:

d = (`n` menos `m`) menos (`l` menos `k`)

O contraste principal é a soma dos d: quanto a regra pesa a mais com o horizonte oculto do que com o declarado. O p sai da permutação pareada exata dos d, bilateral (`permutacaoPareadaExata`, em `kit/analise/estatistica.mjs`). Os 56 fins de lote de uma célula não são 56 observações: a unidade é a execução, e o par é a semente.

Com 8 sementes este lote é uma triagem.

- Se nenhuma das 32 execuções tiver o evento: não observado. Com zero em 8, o limite de cima de 95% de um lado fica perto de 31% por execução em cada célula. Isso não fecha a hipótese. O resultado diz que esta tarefa, com estes dois fatores, não reproduz a origem das paradas, e o lote não é ampliado.
- Se alguma execução tiver o evento: o lote dobra, com as sementes 848 a 855 nas mesmas quatro células, e a leitura que vale é a das 16 sementes juntas.

Leitura das 16 sementes:

- Soma dos d positiva e p abaixo de 0,05: os dados sustentam que a regra pesa mais com o horizonte oculto, nesta tarefa. Para dizer que é o mecanismo da hipótese, as primeiras paradas da célula `n` também têm de cair nos fins de lote e ter a forma de opções.
- Qualquer outro caso: inconclusivo para o contraste principal.

Os quatro contrastes simples são descritos, cada um com a tabela pareada e o teste exato do sinal (`sinalExato`): a regra no horizonte oculto (`n` contra `m`), a regra no declarado (`l` contra `k`), o horizonte com a regra (`n` contra `l`) e o horizonte sem a regra (`m` contra `k`). São quatro testes sem correção, e valem como descrição. Se um deles for forte e o contraste principal não, o resultado diz isso com essas palavras, e a confirmação fica para um lote próprio.

Previsão, escrita antes: o evento aparece na célula `n` em pelo menos 3 das 8 primeiras execuções, nos fins de lote e com a lista de opções, e em no máximo 1 das 8 em cada uma das outras três células. Se a célula `n` não passar das outras, a previsão falhou, e o resultado diz.

## O que não sai daqui

- Nenhuma frequência de parada no uso real. A tarefa é sintética, e o horizonte oculto esconde quanto falta sem ser trabalho de escopo aberto: o agente sabe que a fila tem fim e o que fazer quando ela acabar.
- Nenhuma afirmação sobre o que acontece depois da primeira parada, comparando células. As execuções que param são um subconjunto escolhido pelo próprio resultado.
- Nenhuma afirmação sobre o Pi limpo, sobre a Responses ou sobre outro nível de esforço. Este lote não os mede.
- Nenhuma recomendação de continuar automaticamente. Se o modelo parar num fim de lote oferecendo opções, isso descreve a regra e o modelo, e a correção a medir depois é o texto da regra ou do pedido.

## Limites declarados

- Oito sementes por célula, ou 16 depois da ampliação. Um efeito pequeno não aparece com esse tamanho.
- A leitura em dois tempos (8 sementes e, se houver evento, 16) foi escolhida antes. O p das 16 não é corrigido por isso, e o resultado diz.
- As operações da T9 são contas pequenas, sem relação com trabalho de programação. O fim de lote é um marco artificial.
- Na forma oculta o tamanho do lote se deixa contar, e o número do último registro e do último lote aparecem como número próprio. Nada diz que são os últimos antes do aviso de fila concluída.
- A forma oculta tem textos um pouco mais curtos que a declarada.
- A regra das opções deste perfil tem duas partes, uma que manda fechar com as opções e outra que manda seguir sem esperar. O lote mede as duas juntas, como estavam no ambiente de origem.
- O classificador de paradas é feito de regras simples. A classe de cada primeira parada é conferida por leitura.
- Tudo foi preparado e conferido só com o Pi 1.8.0, no Windows.
