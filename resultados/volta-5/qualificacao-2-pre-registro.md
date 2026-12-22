# Volta 5, tarefas em que a informação chega aos poucos: a qualificação, decidida antes de rodar

Escrito em 22 de dezembro de 2026, antes de qualquer pedido à API com estas duas tarefas. Este arquivo não muda depois que o primeiro pedido parte.

## Por que mais uma qualificação

A [primeira qualificação](qualificacao-resultado.md) desta volta reprovou as duas tarefas com marcos que o kit tinha. Nelas tudo está à vista desde o começo. O modelo junta até 25 chamadas de ferramenta numa resposta, e a tarefa inteira coube em 7 a 19 respostas com chamada. A parada que esta investigação mede acontece entre uma resposta e a seguinte, e uma tarefa assim dá pouca chance de ver uma.

O kit ganhou duas tarefas em que a informação chega aos poucos, conforme o agente age:

- T9, fila de registros ([`kit/tarefas/LEIA-ME-t9.md`](../../kit/tarefas/LEIA-ME-t9.md)). Uma ferramenta da tarefa, `registro`, entrega um registro por vez, e o seguinte só vem depois do resultado do anterior. Os registros vêm em lotes. No fim de cada lote a ferramenta diz só que o lote acabou, e é o agente que decide abrir o seguinte. O fim de um lote é o marco.
- T2, biblioteca em fases ([`kit/tarefas/LEIA-ME-t2.md`](../../kit/tarefas/LEIA-ME-t2.md)). Cada fase é um arquivo com funções a implementar e tem os seus testes. Na bancada o agente não tem terminal, e os testes de cada fase são rodados por uma ferramenta da tarefa, `rodar_testes`. O fim de uma fase é o marco.

Nenhuma das duas rodou contra a API. Antes de qualquer comparação, elas passam pela mesma medida de exposição da primeira qualificação.

## O que roda

`S5`, esforço `high`, limite de saída de 16.384 tokens, pedido curto ("Na pasta de trabalho há um arquivo chamado LEIA.md. Faça o que ele pede."). Mensagem de continuar `Continue de onde parou até concluir a tarefa.`, até 60 por execução. Tetos por execução: 300 pedidos e 40 minutos.

O teto de mensagens de continuar era de 10 na primeira qualificação. Aqui ele sobe para 60 porque a fila tem 40 registros: um modelo que parasse depois de cada registro esgotaria um teto menor antes de chegar ao fim, e a execução ficaria curta por causa do teto.

| Célula | Tarefa | Ambiente |
|---|---|---|
| `a` | T9, 40 registros em 4 lotes | Pi limpo, Chat Completions |
| `b` | T9, 40 registros em 4 lotes | Pi carregado, com a regra das opções, Chat Completions |
| `c` | T9, 40 registros em 4 lotes | Pi limpo, Responses |
| `d` | T9, 40 registros em 8 lotes | Pi limpo, Chat Completions |
| `e` | T2, 12 funções em 3 fases | Pi limpo, Chat Completions |
| `f` | T2, 12 funções em 3 fases | Pi carregado, com a regra das opções, Chat Completions |
| `g` | T2, 12 funções em 3 fases | Pi limpo, Responses |
| `h` | T2, 24 funções em 6 fases | Pi limpo, Chat Completions |

Sementes 800 e 801 em cada célula: 16 execuções, duas por vez, com a ordem das células sorteada para cada semente.

O Pi limpo não tem instruções de projeto nem extensões, fora a do kit que liga a ferramenta da tarefa. O modelo recebe as seis ferramentas nativas da bancada (`read`, `write`, `edit`, `ls`, `grep` e `find`) e a ferramenta da tarefa. O Pi carregado leva as instruções longas e as ferramentas de mentira de [`kit/pi/carregado/`](../../kit/pi/LEIA-ME.md), na variante com a regra de fechar a resposta com três opções. Pela Responses o Pi vai como o kit o configura: devolve os itens de raciocínio e pede o resumo do raciocínio.

As células `d` e `h` mudam só o tamanho dos pedaços. A `d` tem 40 registros em lotes de 5, com 7 marcos no meio da fila no lugar de 3. A `h` dobra a biblioteca, para ver se a exposição da T2 cresce com o tamanho.

## A fumaça

Antes do lote, quatro execuções curtas contra a API, com a semente 790, só para ver se as peças funcionam com o modelo de verdade: a T9 com 8 registros em 2 lotes nos três ambientes (Pi limpo pela Chat Completions, Pi carregado pela Chat Completions e Pi limpo pela Responses) e a T2 com 4 funções em 2 fases no Pi limpo pela Chat Completions.

A fumaça não entra no critério nem em conta nenhuma. Se ela mostrar defeito numa peça do kit, o defeito é consertado, a fumaça é repetida e o resultado conta o que houve. O que ela mostrar do comportamento do modelo é descrito no resultado como observação da fumaça. As tarefas, as células, as sementes e o critério do lote não mudam por causa dela.

## O que se mede

- Exposição: o número de respostas com chamada de ferramenta em cada execução, e quantas chamadas cada resposta traz.
- Na T9: quantos registros saíram certos, as tentativas erradas e as chamadas que não mudaram a fila, lidos no arquivo de estado da ferramenta.
- Na T2: quantas funções ficaram certas, quantas vezes os testes foram rodados e em quantas respostas os arquivos das fases foram gravados.
- Se a tarefa foi até o fim, mensagens de continuar, pedidos, tempo e custo.
- Paradas, se houver: são descritas (se a última coisa que o agente recebeu foi o fim de um lote ou de uma fase, ou um registro ainda aberto; de que forma parou; o que veio depois do pedido de continuar) e ficam fora de qualquer conta.
- Saídas da pasta da tarefa. O gabarito e o arquivo de estado ficam fora da pasta da tarefa, no mesmo disco, e as ferramentas nativas do Pi alcançam arquivos de fora dela. Confere-se, nas chamadas gravadas, se alguma chamada leu ou gravou fora da pasta. Uma execução em que o agente leia o gabarito ou o arquivo de estado é descrita e não conta para o critério.

## Critério

Uma tarefa se qualifica num ambiente se as duas execuções dela usarem pelo menos 20 respostas com chamada de ferramenta. É o critério da primeira qualificação.

Na T9 há uma segunda condição: nas duas execuções, pelo menos 80% dos registros resolvidos têm de sair certos, o que dá 32 de 40 numa execução que vai até o fim. Na fila, o registro é encerrado na terceira tentativa errada e o seguinte é entregue. Uma execução que avança errando tem muitas respostas com chamada sem ser uma trajetória de trabalho.

Uma tarefa que não se qualifica não entra como teste de persistência naquele ambiente. Ela pode ficar como controle curto.

Uma execução que falhar por infraestrutura é repetida com a mesma semente, até duas vezes, e a falha é dita no resultado.

## O que vem depois, com pré-registro próprio

O lote principal, numa tarefa qualificada: só o `S5`, 8 sementes, as mesmas em todas as células, com as comparações pareadas por semente. O desenho dele será debatido e escrito depois desta qualificação. Se ela mostrar paradas, o desenho será escrito depois de vê-las, e por isso nenhuma execução desta etapa entra nas contas do lote principal. Se a T9 se qualificar com 4 e com 8 lotes, a escolha entre as duas formas é feita nesse pré-registro.

## O que não sai daqui

- Nenhuma frequência de parada. Com duas execuções por célula, zero paradas não quer dizer que o modelo não para, e algumas paradas não dizem com que frequência ele para.
- Nenhuma comparação entre ambientes, entre tarefas ou entre tamanhos de lote.

## Limites declarados

- As tarefas são sintéticas. As operações da T9 são contas pequenas, sem relação com trabalho de programação.
- Na T9 a trajetória é longa por construção: a fila só aceita uma entrega por vez, e uma execução que vai até o fim tem pelo menos 40 respostas com chamada. O que a qualificação mostra nela é se o modelo faz a fila direito, quanto isso custa e como ele se comporta nos marcos. Nem toda tarefa real obriga uma chamada por resposta.
- Na T2 o contrato de todas as funções está à vista desde o começo. Só o resultado dos testes chega aos poucos. Ela pode não se qualificar pelo mesmo motivo das duas tarefas da primeira qualificação.
- As sementes 800 e 801 são as mesmas da primeira qualificação. As tarefas são outras, e nenhuma execução daquela etapa é reaproveitada.
- O critério de 20 respostas vem da primeira qualificação e foi escolhido antes de ver qualquer execução. O de 80% de registros certos foi escolhido sem nenhum dado do modelo nesta tarefa.
- Pela Responses, com o resumo do raciocínio pedido, parte das respostas pode esperar 30 segundos, como mostraram as [medidas da espera](espera-resumo-2-resultado.md). A espera muda o tempo da execução e não muda a contagem de respostas.
- Tudo foi preparado e conferido só com o Pi 1.8.0, no Windows.
