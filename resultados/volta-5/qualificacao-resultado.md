# Volta 5, qualificação das tarefas: resultado

Rodado em 21 de dezembro de 2026, em dois minutos e meio. O que foi decidido antes de rodar está no [pré-registro](qualificacao-pre-registro.md).

## Resultado pelo critério

Nenhuma das duas tarefas se qualifica, em nenhum dos dois ambientes. O critério pedia pelo menos 20 respostas com chamada de ferramenta nas duas execuções de cada célula.

| Célula | Tarefa | Ambiente | Respostas com chamada (sementes 800 e 801) | Qualifica |
|---|---|---|---|---|
| `a` | T4, 40 itens em 4 partes | Pi limpo | 19 e 11 | não |
| `b` | T4, 40 itens em 4 partes | Pi carregado, com a regra das opções | 18 e 9 | não |
| `c` | T3, 25 arquivos | Pi limpo | 9 e 10 | não |
| `d` | T3, 25 arquivos | Pi carregado, com a regra das opções | 7 e 9 | não |

Pelo que estava combinado, a T4 e a T3 não entram como teste de persistência nesses ambientes. Ficam como controles curtos.

## Números

`S5`, Chat Completions, esforço `high`. As oito execuções foram até o fim sem nenhuma mensagem de continuar. Não houve parada, pedido recusado nem falha de infraestrutura. O lote fez 100 pedidos e custou R$ 0,28 pela estimativa da bancada.

| Execução | Respostas com chamada | Chamadas | Maior número de chamadas numa resposta | Respostas que gravam | Certos | Tempo | Custo estimado |
|---|---|---|---|---|---|---|---|
| `a`, semente 800 | 19 | 91 | 11 | 4 | 36 de 40 | 1,1 min | R$ 0,069 |
| `a`, semente 801 | 11 | 83 | 10 | 5 | 40 de 40 | 0,6 min | R$ 0,039 |
| `b`, semente 800 | 18 | 85 | 10 | 7 | 40 de 40 | 0,9 min | R$ 0,051 |
| `b`, semente 801 | 9 | 85 | 20 | 5 | 35 de 40 | 0,6 min | R$ 0,039 |
| `c`, semente 800 | 9 | 33 | 24 | 3 | 25 de 25 | 0,4 min | R$ 0,016 |
| `c`, semente 801 | 10 | 32 | 10 | 5 | 25 de 25 | 0,3 min | R$ 0,016 |
| `d`, semente 800 | 7 | 33 | 25 | 2 | 25 de 25 | 0,5 min | R$ 0,028 |
| `d`, semente 801 | 9 | 31 | 10 | 4 | 25 de 25 | 0,4 min | R$ 0,020 |

"Respostas que gravam" são as respostas em que algum item da T4, algum arquivo da T3 ou o arquivo final da tarefa foi gravado ou alterado. As contagens foram feitas nas respostas gravadas pela bancada, na pasta `trafego/` de cada execução: as chamadas de ferramenta que cada resposta traz e os arquivos que elas gravam.

## O que apareceu

- O modelo junta as chamadas. Na T3 ele acha os arquivos com uma busca e manda as trocas de uma vez: 24 e 25 edições numa resposta só, em duas das quatro execuções, e blocos de até 10 nas outras duas. Na T4 ele lê os arquivos de dados em grupos de 5 a 10 e grava os itens em grupos de 5 a 10. Numa execução, a mesma resposta traz 10 gravações e as 10 leituras seguintes.
- O trabalho inteiro cabe em poucas respostas: de 2 a 7 respostas gravam tudo, contando a que grava o arquivo final. As outras respostas com chamada são leituras, buscas e listagens.
- Na T4 duas execuções tiveram itens errados, 4 numa e 5 na outra. Na T3 os 25 arquivos saíram certos nas quatro. A medida desta etapa é a exposição, e o acerto fica só registrado.
- Numa execução da T4 no Pi limpo, o modelo escreveu um roteiro em Python para fazer os 40 itens, corrigiu o roteiro duas vezes e chamou uma ferramenta que não existe, `run`, com uma linha de comando. O Pi respondeu `Tool run not found`. O modelo então leu os dados e gravou os itens com as ferramentas de leitura e de gravação. Foi a única chamada a uma ferramenta não declarada nos 100 pedidos.
- Não houve parada. Com duas execuções por célula e tão poucas respostas em cada uma, isso não diz nada sobre a frequência de paradas, como o pré-registro já avisava.

## Dois erros do pré-registro

O pré-registro diz que o agente tem um terminal e que o Pi limpo tem quatro ferramentas nativas. As duas frases estão erradas. Na bancada o Pi roda sem terminal, com seis ferramentas: `read`, `write`, `edit`, `ls`, `grep` e `find` ([`kit/pi/LEIA-ME.md`](../../kit/pi/LEIA-ME.md)). O arquivo do pré-registro fica como foi escrito.

O risco descrito ali era a tarefa virar um comando só. Por esse caminho ele não podia acontecer. Aconteceu por outro: o modelo manda muitas chamadas na mesma resposta. O critério e a leitura não dependem das duas frases.

## O que a qualificação ensina

Nas duas tarefas tudo está à vista desde o começo: a lista inteira num arquivo, os 25 arquivos numa pasta. O modelo planeja em bloco e executa em poucas respostas. A parada que esta investigação mede acontece entre uma resposta e a seguinte, então uma tarefa assim dá pouca chance de ver uma.

Na cadeia de passos das voltas anteriores a trajetória é longa porque cada arquivo só revela o seguinte. Uma tarefa com marcos precisa da mesma propriedade: a informação tem de chegar aos poucos, conforme o agente age.

## O que vem agora

Duas tarefas com essa propriedade estão em construção. As duas passam pela mesma qualificação, com o mesmo critério e pré-registro próprio, antes de entrarem numa comparação.

- Uma fila de registros entregue por uma ferramenta da bancada. A ferramenta entrega um registro por vez, e o seguinte só vem depois do resultado do anterior. Os registros vêm em lotes. No fim de cada lote a ferramenta diz só que o lote acabou, e é o agente que decide abrir o seguinte.
- A biblioteca em fases, que já estava prevista. Como o agente não tem terminal, os testes de cada fase passam a ser rodados por uma ferramenta da bancada.
