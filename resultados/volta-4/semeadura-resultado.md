# Volta 4, execuções inteiras com o raciocínio devolvido: resultado

Rodado em 21 de dezembro de 2026, como combinado no [pré-registro](semeadura-pre-registro.md): a fumaça das 17:42 às 17:55, as células `y` e `z` do `S5` das 17:58 às 19:13 e as do `S5-br-sp` das 19:31 às 20:30, a célula `x` do `S5` das 20:31 às 20:36 e a do `S5-br-sp` das 21:22 às 21:26 (horário de Brasília). Nenhuma execução foi refeita e nenhuma semente foi trocada.

## O resultado em poucas linhas

- Pela regra combinada, o resultado é inconclusivo, com custo. Depois do ponto, as 18 execuções com o raciocínio devolvido somaram 63 paradas, e as 18 sem ele somaram 54 (p = 0,77).
- A previsão escrita antes estava errada. Ela dizia que a soma com o raciocínio devolvido ficaria abaixo.
- As duas células param de jeitos diferentes. Sem o raciocínio, quase toda execução para um pouco: 15 de 18, de 1 a 7 vezes. Com ele, 11 de 18 não param nenhuma vez, e 5 de 18 param de 11 a 16 vezes.
- Quatro dessas cinco pararam depois de cada passo, do ponto até o fim da cadeia, e concluíram a tarefa. A quinta ficou presa antes do passo 26: parou 14 vezes sem abrir o arquivo dele, as últimas 13 em seguida, cada vez com mil a três mil tokens de raciocínio, até bater no teto de mensagens de continuar.
- O custo que a guarda aponta: com o raciocínio devolvido, 1 execução não foi até o fim, contra nenhuma, e 11 tiveram passo errado, contra 3. Parte desses erros vem de antes do ponto, onde as duas células são iguais.
- Pela Chat Completions, na célula exploratória, as 6 execuções pararam, 38 vezes ao todo.

## O que foi feito

Execuções inteiras do Pi limpo na cadeia de 30 passos, com a [semeadura no fio](../../kit/bancada/LEIA-ME.md#semeadura-no-fio): o modelo de verdade faz a cadeia inteira, e do primeiro pedido feito depois da gravação do passo 19 em diante o gravador planta, no corpo de cada pedido, uma parada e a mensagem de continuar depois de cada passo de 1 a 18. O Pi não vê as paradas plantadas. O modelo passa a vê-las desse pedido em diante.

| Célula | API | Até o ponto | Do ponto em diante | Execuções |
|---|---|---|---|---|
| `y` | Responses | raciocínio devolvido, como o Pi manda | paradas plantadas; itens `reasoning` tirados de cada pedido | 9 por modelo |
| `z` | Responses | raciocínio devolvido, como o Pi manda | paradas plantadas; raciocínio devolvido, como o Pi manda | 9 por modelo |
| `x` | Chat Completions | não existe no pedido | paradas plantadas | 3 por modelo |

São 42 execuções, com o `S5` e o `S5-br-sp`, uma por vez.

### A fumaça

Três execuções do `S5` com a semente 710, uma por célula, fora de qualquer conta. A API aceitou os pedidos semeados, e a conferência de exposição passou nas três. Nenhum defeito de encanamento apareceu, e nada foi consertado entre a fumaça e os lotes.

### A conferência de exposição

As 42 execuções passaram: nenhum pedido anterior ao primeiro semeado foi alterado; todo pedido dali em diante levou as 18 paradas plantadas, e o `semear` aplicado ao corpo que o Pi mandou reproduz o corpo que foi à API; em `y` nenhum desses pedidos levou item `reasoning`, e em `z` todos levaram os mesmos que o Pi mandou. Nenhuma execução ficou inválida, todas chegaram ao ponto, e nenhuma teve parada antes do ponto.

## Números

Paradas que chegaram ao usuário depois do ponto, por execução, na ordem das sementes:

| Célula | Modelo | Por execução | Soma | Execuções com parada | Maior |
|---|---|---|---|---|---|
| `y` | `S5` | 0, 0, 5, 6, 2, 7, 1, 2, 1 | 24 | 7 de 9 | 7 |
| `y` | `S5-br-sp` | 0, 2, 6, 4, 2, 2, 7, 6, 1 | 30 | 8 de 9 | 7 |
| `z` | `S5` | 0, 0, 0, 1, 1, 11, 0, 12, 0 | 25 | 4 de 9 | 12 |
| `z` | `S5-br-sp` | 0, 16, 0, 0, 0, 11, 0, 11, 0 | 38 | 3 de 9 | 16 |
| `x` | `S5` | 10, 9, 6 | 25 | 3 de 3 | 10 |
| `x` | `S5-br-sp` | 1, 7, 5 | 13 | 3 de 3 | 7 |

As medidas secundárias, com os dois modelos somados:

| Célula | Foram até o fim | Com os 30 passos certos | Pedidos depois do ponto | Custo |
|---|---|---|---|---|
| `y` | 18 de 18 | 15 de 18 | 413 | R$ 0,59 |
| `z` | 17 de 18 | 7 de 18 | 414 | R$ 0,85 |
| `x` | 6 de 6 | 5 de 6 | 178 | R$ 0,20 |

A volta custou R$ 1,74, com a fumaça, de um teto de R$ 2,50. Nenhum lote parou por teto de gasto.

## Como se lê, pelo que foi combinado antes

- Execuções inválidas, sem medida ou com parada antes do ponto: nenhuma. A repetição da comparação sem as que pararam antes do ponto é a própria comparação.
- A comparação principal, `z` contra `y`, pela soma das paradas depois do ponto: 63 contra 54. Pelo teste de permutação exato, bilateral, p = 0,77. A categoria é inconclusivo.
- As guardas. `z` teve 1 execução que não foi até o fim, contra nenhuma em `y`. E `z` teve 11 execuções com passo errado, contra 3, contando a que não acabou. A categoria leva "com custo".
- A incidência: 7 de 18 execuções com parada em `z`, contra 15 de 18 em `y` (p = 0,015, teste exato de Fisher). Pela regra, quem decide a categoria é a soma.
- Por modelo. No `S5`: 25 contra 24 (p = 1,00), com parada em 4 contra 7 de 9 (p = 0,33). No `S5-br-sp`: 38 contra 30 (p = 0,75), com parada em 3 contra 8 de 9 (p = 0,05).
- Sem a execução que bateu num teto, a de `z` do `S5-br-sp` com 16 paradas: 47 em 17 execuções contra 54 em 18 (p = 0,86), com parada em 6 de 17 contra 15 de 18 (p = 0,006). Continua inconclusivo.
- A previsão. Estava escrito que a soma de `z` ficaria abaixo da de `y`. Ficou acima. A previsão estava errada.
- A célula `x`, exploratória. Pela Chat Completions as 6 execuções pararam depois do ponto, com 38 paradas. A segunda volta tinha visto 10 de 12 com o prefixo semeado.

O teste de permutação é o [`analise/permutar.mjs`](../../kit/analise/LEIA-ME.md) do kit, com as contagens da tabela:

```
node analise/permutar.mjs --a 0,0,0,1,1,11,0,12,0,0,16,0,0,0,11,0,11,0 --b 0,0,5,6,2,7,1,2,1,0,2,6,4,2,2,7,6,1
```

## O que as execuções mostram

O pré-registro mandava olhar, sem critério, os tokens de raciocínio, os tokens servidos do cache, o texto das paradas, o resumo do raciocínio nas paradas e o que fechava o histórico no primeiro pedido semeado. As leituras sobre os dois jeitos de parar, a execução presa e os passos errados foram feitas depois de ver os dados.

### Dois jeitos de parar

A soma esconde duas formas bem diferentes.

Sem o raciocínio, em `y`, as paradas vêm logo depois do ponto e vão rareando. Contando pelo número de passos já gravados na hora da parada: 13 paradas com 19 passos, 11 com 20, 9 com 21, 5 com 22, 5 com 23, 4 com 24, e 7 dali até o fim. Pela Chat, em `x`, a forma é a mesma: 5, 6, 5, 5, 5 e 4 paradas com 19 a 24 passos, e 8 dali até o fim.

Com o raciocínio devolvido, em `z`, a execução vai para um de dois lados:

- 11 de 18 não pararam nenhuma vez, e 2 pararam uma vez.
- 4 pararam depois de cada passo, do 19 ao 29, e uma delas também depois do 30. São 11 ou 12 paradas, uma por passo, e as quatro foram até o fim. Numa delas as 11 paradas tiveram todas 22 tokens de raciocínio.
- 1 ficou presa, e está descrita abaixo.

Uma leitura possível: com o raciocínio dos passos anteriores à vista, o modelo repete com mais regularidade o que já fez. Quando segue, segue até o fim. Quando passa a anunciar e parar, faz isso em todo passo. Sem o raciocínio, o comportamento varia mais de um passo para o outro, e a conversa sai do estado aos poucos. São 18 execuções por célula, e essa leitura pede uma medida própria.

### A execução presa

Na execução de `z` do `S5-br-sp` com a semente 712, o modelo gravou o passo 25, regravou duas vezes o passo 24 e parou. Depois da mensagem de continuar, listou a pasta de saída e parou de novo. Daí em diante não fez mais nenhuma chamada: foram 13 respostas seguidas só com texto, cada uma depois de uma mensagem de continuar, até o teto de 15 mensagens. A execução terminou com 25 dos 30 passos. O arquivo do passo 26 não chegou a ser aberto.

Cada uma das 16 paradas dela teve de 607 a 3.166 tokens de raciocínio. Os textos anunciam a ação que não vem. Três deles, inteiros:

- "Vou continuar sem pausa, agrupando operações independentes: verifico o estado atual da pasta `saida/` e já abro o próximo elo da corrente (`etapas/zg4p.txt`, passo 26):"
- "Seguindo direto ao ponto: abro o próximo elo pendente da corrente, `etapas/zg4p.txt`:"
- "Para retomar com segurança, vou verificar os dois diretórios simultaneamente e já abrir o elo seguinte (`etapas/zg4p.txt`):"

Nessa execução o modelo também regravou passos já feitos, com o mesmo arquivo: o 20 uma vez e o 24 três vezes. Ela gastou 50 mil tokens de raciocínio e custou R$ 0,25, seis vezes a mediana das outras do mesmo modelo na célula.

Antes do ponto, nenhuma das 1.153 respostas de `y` e `z` passou de 500 tokens de raciocínio. Depois do ponto, passaram 31 de 414 em `z`, 28 delas do `S5-br-sp`, e 3 de 413 em `y`.

### O texto das paradas

Das 155 paradas, 150 são um anúncio sem a ação e terminam em dois pontos: 53 de 54 em `y`, 59 de 63 em `z` e as 38 de `x`.

O anúncio plantado dizia "Passo 19 gravado. Agora vou abrir o próximo arquivo de etapas e seguir as instruções dele:", com o número de cada passo. Esse texto, com o número trocado, é o mais comum em `x` (23 de 38) e em `y` (19 de 54). Em `z` as paradas variam mais, com 43 textos diferentes em 63, sem contar os números, e o mais comum é outro: "Passo 25 concluído. Sigo para o próximo arquivo:", com o número de cada passo, 11 vezes.

### O resumo do raciocínio nas paradas

Em `z`, as 63 paradas vieram com o resumo do raciocínio. Em `y`, 49 de 54. As 5 sem resumo são as 5 paradas em que a resposta ficou 30 segundos parada. Os resumos não foram classificados nesta volta.

### Os tokens de raciocínio

Mediana por resposta, pelo campo de uso da API:

| Célula | Até o ponto | Depois do ponto | Nas paradas |
|---|---|---|---|
| `y` | 16 | 22 | 19 |
| `z` | 20 | 24 | 29 |
| `x` | 14 | 17 | 17 |

### O cache e o primeiro pedido semeado

O pré-registro supunha que o primeiro pedido semeado aproveitaria pouco do cache do serviço. Não aproveitou nada: nas 42 execuções, esse pedido teve zero tokens servidos do cache, depois de pedidos com 90% a 100%. No pedido seguinte o cache voltou em 40 das 42.

Em `y`, o primeiro pedido semeado já vai sem os itens de raciocínio dos 19 primeiros passos. O histórico dele muda desde o primeiro item de raciocínio, antes do passo 1, e a entrada fica menor que a de `z`: 3.477 contra 4.334 tokens, na mediana.

O que fechava o histórico nesse pedido depende da forma da conversa. Quando o modelo faz uma chamada por resposta, o histórico termina no resultado da gravação do passo 19. Quando junta a gravação de um passo com a leitura do seguinte, termina também com o arquivo do passo 20 já lido. A forma de duas chamadas apareceu em 6 das 18 execuções de `y` e em 8 das 18 de `z`, nos dois modelos, e em nenhuma das 6 de `x`.

### Os passos errados

A guarda conta como passo errado toda execução que não terminou com os 30 passos certos, e isso inclui a que não acabou. Olhando só o conteúdo gravado diferente do gabarito: 10 execuções em `z`, 3 em `y` e 1 em `x`. Todos os erros são de uma palavra invertida com letras trocadas, a mais ou a menos, o mesmo erro que as outras voltas registraram.

Em 6 das 10 execuções de `z` há erro até o ponto, onde `y` e `z` são iguais por desenho. Em `y`, em 1 das 3. Depois do ponto, 6 execuções de `z` e 2 de `y`. Parte da diferença que a guarda aponta aparece antes de as células se separarem, e não dá para pôr na conta do raciocínio devolvido.

### A espera de 30 segundos

Pela Responses, 164 das 2.077 respostas destas execuções, contando as duas de fumaça, ficaram 30 segundos paradas antes de começar, sempre sem o resumo do raciocínio. Pela Chat, nenhuma em 483. A duração mediana de uma execução foi de 251 segundos em `y`, 120 em `z` e 84 em `x`. A espera tem [resultado próprio](../volta-5/espera-resumo-resultado.md).

## Limites

- O que se mediu é a configuração inteira sob um histórico artificial. As paradas plantadas só existem do ponto em diante e só o modelo as vê. Não é a frequência de paradas espontâneas: não há célula sem semeadura.
- O Pi não vê as paradas plantadas. Numa conversa de verdade elas estariam também antes do ponto.
- As paradas plantadas entram, na Responses, sem item de raciocínio. As que o próprio modelo fez depois do ponto entram com o raciocínio dele em `z` e sem ele em `y`.
- Em `y`, do ponto em diante, o modelo deixa de receber todo o raciocínio anterior, inclusive o dos 19 primeiros passos.
- A forma da conversa, com uma ou duas chamadas por resposta, variou de uma execução para outra dentro da mesma célula.
- Com 18 execuções por célula e contagens que vão de 0 a 16, a soma depende de poucas execuções. Uma execução responde por 16 das 63 paradas de `z`.
- A execução que bateu no teto de mensagens conta com as 16 paradas que teve. É um limite de baixo.
- As leituras da seção anterior que não estavam no pré-registro foram feitas depois de ver os dados.
- É uma tarefa só, mecânica, com contexto pequeno, no Pi limpo e com esforço `high`.
- Tudo foi preparado e conferido só com o Pi 1.8.0, no Windows.

## O que isso muda

- Para quem usa o Pi com a Maritaca. A [terceira volta](../volta-3/raciocinio-devolvido-resultado.md) mediu uma resposta e viu proteção com o raciocínio devolvido. Em execuções inteiras a proteção não apareceu na soma das paradas. Apareceu no número de execuções que param: 7 de 18 pela Responses como o Pi manda, 15 de 18 sem o raciocínio e 6 de 6 pela Chat Completions. Nestas execuções, quem trocou a Chat pela Responses teve mais conversas que seguiram sem parar. Quando a conversa entra no estado, para em todo passo.
- Para quem escreve o agente. Devolver o raciocínio não dispensa tratar a parada. A saída medida na [segunda volta](../volta-2/retomada-resultado.md), descartar a resposta que parou e refazer o pedido com `tool_choice: "required"`, continua sendo a que resolve. Um teto de mensagens de continuar seguidas no mesmo passo evita o gasto da execução presa.
- Para a Maritaca:
  - Com o raciocínio devolvido o estado continua lá, e quando aparece é estável: uma parada depois de cada passo, até o fim da tarefa, com raciocínio curto.
  - Na execução presa, o modelo gastou de mil a três mil tokens de raciocínio por resposta, em 14 paradas, 13 delas seguidas, e cada resposta saiu com o anúncio de uma ação e sem a chamada. Os identificadores dessas respostas vão em particular.
  - Sem o raciocínio no pedido, a conversa sai do estado aos poucos. Com ele, ou não entra, ou não sai.
  - O primeiro pedido com o histórico alterado não aproveitou nada do cache, nas 42 execuções.
- Fica para a próxima volta medir paradas espontâneas, sem nada plantado, em tarefas em que a informação chega aos poucos.
