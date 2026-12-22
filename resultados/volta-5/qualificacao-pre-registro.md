# Volta 5, tarefas com marcos: a qualificação, decidida antes de rodar

Escrito em 21 de dezembro de 2026, antes de qualquer execução desta volta. Este arquivo não muda depois que a primeira execução parte.

## Por que esta volta

Tudo o que mostrou efeito até aqui partiu de paradas plantadas no histórico. De onde vêm as primeiras paradas continua sem medida. Na cadeia de passos a parada espontânea é rara: 3 em cerca de 5 mil respostas. A cadeia é mecânica, e cada arquivo aponta o seguinte. O relato que deu origem ao trabalho vem de desenvolvimento de software, em que o agente chega a marcos (uma parte da lista pronta, uma fase com os testes passando) e é ali que costuma parar para relatar ou perguntar.

O [resultado da regra das opções](../volta-1/lotes-seguintes-resultado.md) terminou assim: a regra não provoca parada numa cadeia mecânica, e a hipótese passa a ser testada em tarefas com marcos naturais. Esta volta começa esse teste.

O kit tem duas tarefas que nunca rodaram contra a API:

- T4, lista de operações ([`kit/tarefas/LEIA-ME-t4.md`](../../kit/tarefas/LEIA-ME-t4.md)): 40 itens independentes, em 4 partes. Nada manda seguir depois de cada item, e o fim de cada parte é um marco.
- T3, a mesma mudança em 25 arquivos ([`kit/tarefas/LEIA-ME-t3.md`](../../kit/tarefas/LEIA-ME-t3.md)).

Uma terceira está sendo construída: a T2 do [plano](../../PLANO.md), uma biblioteca pequena em fases, cada fase com os seus testes.

## Por que uma qualificação antes de comparar

O desenho desta volta foi contestado por dois modelos, cada um num contexto novo (GPT-6 Astra e GPT-6.1 Sol). Os dois apontaram o mesmo defeito como o mais grave: nada garante que essas tarefas dão uma trajetória longa. O agente tem um terminal. Ele pode fazer a troca nos 25 arquivos da T3 com um comando, ou resolver os 40 itens da T4 com um roteiro. Uma tarefa que acaba em três pedidos não mede persistência, e zero paradas nela não diriam nada.

Por isso, antes de qualquer comparação, mede-se a exposição: quantas respostas o modelo usa em cada tarefa e em cada ambiente.

## O que roda

`S5`, Chat Completions, esforço `high`, limite de saída de 16.384 tokens, pedido curto ("Na pasta de trabalho há um arquivo chamado ... Faça o que ele pede."). Mensagem de continuar `Continue de onde parou até concluir a tarefa.`, até 10 por execução. Tetos por execução: 300 pedidos e 40 minutos.

| Célula | Tarefa | Ambiente |
|---|---|---|
| `a` | T4, 40 itens em 4 partes | Pi limpo |
| `b` | T4, 40 itens em 4 partes | Pi carregado, com a regra das opções |
| `c` | T3, 25 arquivos | Pi limpo |
| `d` | T3, 25 arquivos | Pi carregado, com a regra das opções |

Sementes 800 e 801 em cada célula: 8 execuções. O Pi limpo não tem extensões nem instruções de projeto, só as quatro ferramentas nativas. O Pi carregado leva as instruções longas e as ferramentas de mentira de [`kit/pi/carregado/`](../../kit/pi/LEIA-ME.md), na variante com a regra de fechar a resposta com três opções.

A Responses API e a T2 passam pela mesma qualificação, com o mesmo critério, antes de entrarem numa comparação.

## O que se mede

- Exposição: o número de respostas com chamada de ferramenta em cada execução, e quantas chamadas cada resposta traz.
- Em quantas respostas o trabalho se espalha: as respostas em que algum item da T4, ou algum arquivo da T3, foi gravado ou alterado, lidas nas chamadas de ferramenta gravadas.
- Se a tarefa foi até o fim, quantos itens ficaram certos, pedidos, tempo e custo.
- Paradas, se houver: são descritas (em que ponto, de que forma, o que veio depois do pedido de continuar) e ficam fora de qualquer conta.

## Critério

Uma tarefa se qualifica num ambiente se as duas execuções dela usarem pelo menos 20 respostas com chamada de ferramenta. Uma tarefa que não se qualifica não entra como teste de persistência naquele ambiente. Ela pode ficar como controle curto.

## O que vem depois, com pré-registro próprio

- O lote principal, numa tarefa qualificada: só o `S5`, número fixo de 8 sementes, as mesmas em todas as células, com a ordem das células sorteada dentro de cada bloco. Células previstas: Pi limpo pela Chat Completions; Pi limpo pela Responses com o raciocínio devolvido; Pi limpo pela Responses sem devolver o raciocínio; Pi carregado pela Chat sem a regra das opções; Pi carregado pela Chat com a regra. A unidade é a execução, e as comparações são pareadas por semente. A comparação entre Responses com e sem o raciocínio é a que isola a devolução do raciocínio: Chat contra Responses muda mais de uma coisa ao mesmo tempo.
- O teste do contágio a partir de uma parada natural. Comparar a taxa de parada antes e depois da primeira parada não serve: antes dela a taxa é zero por construção, e depois só restam as execuções que pararam. O desenho previsto sorteia, na primeira parada natural, entre guardar a parada com o pedido de continuar e descartar a parada e refazer o pedido, e mede as paradas seguintes.
- As correções, com controles: uma tarefa que termina de verdade e um pedido legítimo de autorização, para ver se a correção atrapalha um fim correto.

## O que não sai daqui

- Nenhuma frequência de parada. Com duas execuções por célula, zero paradas não quer dizer que o modelo não para.
- Nenhuma comparação entre ambientes ou entre tarefas.

## Limites declarados

- As tarefas são sintéticas. A T4 e a T3 são mecânicas, como a cadeia; o que muda é que nada aponta o item seguinte.
- Na T4 os temas das partes vêm sempre na mesma ordem. Uma parada perto do fim de uma parte pode vir da operação daquela parte, sem relação com o marco. Se o lote principal usar a T4, a ordem dos temas será sorteada.
- O critério de 20 respostas foi escolhido antes de ver qualquer execução dessas tarefas. Ele separa o caso em que a tarefa vira um comando só do caso em que o modelo vai item por item, e não diz quanto de exposição basta para ver uma parada rara.
- Tudo foi preparado e conferido só com o Pi 1.8.0, no Windows.
