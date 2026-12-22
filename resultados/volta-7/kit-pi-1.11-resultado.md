# Volta 7, o kit conferido com o Pi 1.11.0: resultado

Feito em 22 de dezembro de 2026 (horário de Brasília), das 11:49 às 14:01, sem nenhum pedido à API. O kit foi escrito e provado com o Pi 1.8.0. A versão 1.11.0 saiu em 21 de dezembro, e quem baixar o kit hoje vai usá-lo com um Pi mais novo. Esta conferência não tem pré-registro: ela compara o código das duas versões e roda os testes do kit contra o servidor falso.

## O resultado em poucas linhas

- Os 838 testes do kit passam com o Pi 1.8.0 e com o Pi 1.11.0, sem falha e sem teste pulado. Eram 809 antes desta conferência, e entraram 29.
- O código com que o Pi monta o corpo do pedido é o mesmo nas duas versões. O que muda no pedido é o texto de sistema: desde a 1.9.1 ele traz uma seção que nomeia o modelo. Todas as medidas desta investigação contra a API são do Pi 1.8.0, e nenhuma taxa foi conferida com essa seção.
- A trava que prende as ferramentas de arquivo à pasta da tarefa tinha um furo com o Pi 1.11.0. Um link que já exista dentro da pasta, com `@` no começo do nome ou com um espaço especial no nome, e que aponte para fora, deixava a leitura passar. Com o Pi 1.8.0 o furo não existe, e todas as execuções desta investigação foram feitas com ele. A trava foi consertada, e o teste que mostra o furo está no kit.
- A retomada, que é a saída para as paradas, funciona igual nas duas versões: os mesmos eventos, o mesmo pedido refeito, o mesmo `tool_choice`.
- A conferência prendeu em teste oito cenários de contrato da retomada e da trava. Três deles mostraram comportamentos da retomada que o texto do kit não prometia, e a regra que decide o que é parada mudou em três pontos. O mais sério: uma pergunta ao usuário seguida de uma frase com "vou" era tratada como parada, e no modo que obriga a chamada uma ferramenta rodava antes de o usuário responder.
- Passada pelas 295 paradas gravadas nas execuções desta investigação, a regra nova decide igual à antiga em todas.

## O que foi comparado

| O que o kit usa do Pi | Da 1.8.0 para a 1.11.0 |
|---|---|
| O corpo do pedido a um provedor próprio, pela Chat Completions e pela Responses | O código que monta o corpo é igual, arquivo por arquivo. Muda o conteúdo da mensagem de sistema, que está na última linha |
| Os eventos de extensão que a retomada e a trava usam: `turn_end` com `context_edit` e `continue`, `before_provider_request`, e `tool_call` com `{ block, reason }` | Iguais |
| Os campos de modelo `samplingParams` e `samplingParamsByThinkingLevel` | Iguais no efeito |
| A leitura de caminho das ferramentas de arquivo, que a trava copia | Mudou |
| Os argumentos e o ambiente com que o motor do kit chama o Pi | Iguais |
| O texto de sistema | Mudou na 1.9.1 |

### O texto de sistema

A partir da 1.9.1, o Pi acrescenta ao texto de sistema uma seção com o nome do modelo, logo antes da seção da pasta de trabalho. No perfil do kit, lida no primeiro pedido que o Pi 1.11.0 mandou ao servidor falso:

```
<model>
You are powered by the model S5 (provider: maritaca).
</model>
```

Nenhum pedido do Pi 1.11.0 é igual, byte a byte, a um pedido do Pi 1.8.0. As capturas e os casos de reenvio do kit foram feitos com a 1.8.0 e não têm a seção. As taxas de parada desta investigação foram medidas com pedidos do Pi 1.8.0, e esta conferência não mediu se a seção muda alguma delas.

### A leitura de caminho

Até a 1.10, as ferramentas de arquivo do Pi trocam os espaços especiais do caminho por espaço comum e tiram um `@` do começo antes de abrir. A partir da 1.11.0, elas usam o caminho como veio e, se ele não existe, tentam o caminho com os espaços trocados, sem tirar o `@`.

## O furo na trava

A trava do kit ([`kit/pi/LEIA-ME.md`](../../kit/pi/LEIA-ME.md), seção "Cerca") lê o caminho que o modelo pediu do jeito que o Pi lê e barra a chamada que cai fora da pasta da tarefa. Ela lia do jeito da 1.8.0. Com o Pi 1.11.0, a trava julgava um nome e a ferramenta abria outro.

Reproduzido com o Pi 1.11.0 de verdade contra o servidor falso. A pasta da tarefa tem um link chamado `@atalho`, que aponta para fora, e o modelo pede `read @atalho/segredo.json`. A trava de antes tirava o `@`, via um caminho de dentro que não existe e deixava passar. O Pi 1.11.0 abria o arquivo pelo link, e o conteúdo de fora ia ao pedido seguinte. O mesmo acontecia com um link que tenha o espaço U+3000 no nome.

O alcance:

- precisa de um link, ou junção, que já exista dentro da pasta da tarefa, com `@` no começo do nome, com um espaço especial no nome, ou com apóstrofo no nome quando o caminho da pasta também tem apóstrofo;
- as seis ferramentas do Pi na bancada não criam link, e nenhuma tarefa do kit traz link;
- com o Pi 1.8.0 o furo não existe;
- todas as execuções desta investigação foram feitas com o Pi 1.8.0.

O conserto está em [`kit/comum/caixa.mjs`](../../kit/comum/caixa.mjs), na função `saiDaPasta`. A trava passa a julgar até quatro leituras do caminho: como veio, com os espaços especiais trocados, e cada uma das duas sem o `@` do começo. A chamada é barrada se alguma leitura sair da pasta. O custo é barrar a mais, porque a trava não sabe a versão do Pi: `@../notas.txt` é barrado com o Pi 1.11.0, embora nessa versão seja o nome de um arquivo de dentro.

O teste que mostra o furo está em [`kit/pi/cerca/integracao.test.mjs`](../../kit/pi/cerca/integracao.test.mjs), com o nome que começa por "link para fora". Com a trava de antes e o Pi 1.11.0, ele falha. Com a trava consertada, os 7 testes desse arquivo passam nas duas versões.

## A retomada

A retomada ([`kit/pi/LEIA-ME.md`](../../kit/pi/LEIA-ME.md), seção "Retomada") é a extensão que descarta a resposta em que o modelo anuncia o próximo passo e para, e refaz o pedido. Os eventos do Pi que ela usa são iguais nas duas versões, e os testes dela passam nas duas.

### Os oito cenários

Cada cenário virou teste com o Pi de verdade contra o servidor falso, nas duas versões:

| Cenário | O que o teste prende |
|---|---|
| 1. Encerramento legítimo | A resposta final sem chamada, com e sem "Tarefa concluída", não é refeita, e o texto chega inteiro |
| 2. Pedido de esclarecimento | Com uma pergunta no texto, antes ou depois de um anúncio, o turno encerra, nada roda, nenhum pedido leva `tool_choice`, e a pergunta fica no histórico do pedido que leva a resposta do usuário. A pergunta seguida de anúncio foi testada nos dois modos |
| 3. Limite de repetição | Com um modelo que para sempre, sai o pedido da parada e mais 3. O usuário recebe a última parada, e a conta recomeça na mensagem seguinte |
| 4. Efeito duplicado | Com a parada refeita depois de cada um de 3 passos, nenhuma chamada roda duas vezes, nenhum arquivo é gravado duas vezes, e cada chamada e cada resultado aparecem uma vez no histórico |
| 5. Cancelamento | Com o motor fechado durante o pedido refeito, nenhum pedido a mais chega ao servidor nos 7 segundos seguintes, e nenhuma ferramenta roda |
| 6. Desligar | Sem a opção da retomada, e com a extensão carregada sem o arquivo-sinal, os pedidos são iguais, corpo a corpo, aos de uma execução sem a extensão |
| 7. Formas de caminho | Com `@` na frente, U+3000, U+202F, `file://` e `/c/pasta`, o caminho de dentro passa com o arquivo que o Pi daquela versão abre, e o de fora é barrado. O link para fora com `@` ou U+3000 no nome é barrado nas seis ferramentas |
| 8. Chamada malformada no pedido refeito | O texto `<tool_call>` escrito na resposta é tratado como parada e refeito. Diante de uma chamada com argumentos nulos antes da certa, o Pi devolve erro à chamada nula, roda a certa uma vez e o turno segue |

### O que mudou na regra da parada

Os cenários 1, 2 e 8 mostraram três comportamentos que o texto do kit não prometia. A regra está em [`kit/pi/retomada/gatilho.mjs`](../../kit/pi/retomada/gatilho.mjs).

1. Pergunta seguida de anúncio. "Qual formato você prefere? Assim que você responder, vou gravar o arquivo." era tratada como parada, porque a regra só olhava se o texto terminava em interrogação. No modo `obrigar`, o pedido refeito levava `tool_choice: "required"`, uma gravação rodava antes de o usuário responder, e a pergunta sumia do histórico. Agora uma pergunta em qualquer frase faz a resposta passar sem intervenção.
2. Fecho que só avisa que espera. "O arquivo está gravado. Vou ficar à disposição para ajustes." era refeito até o limite de tentativas, por causa do "vou". Agora a resposta cuja última frase avisa que o agente espera pelo usuário, ou fica à disposição dele, passa sem intervenção.
3. Chamada escrita no texto. Uma resposta que era só o texto `<tool_call>` ia ao usuário como resposta. Agora o texto que começa com essa marca é tratado como parada e refeito.

Os limites que ficam, escritos no LEIA-ME:

- Uma parada que traga uma pergunta retórica passa sem intervenção, e o usuário escreve "continue", como faria sem a extensão. A regra erra para esse lado de propósito: o erro custa uma mensagem, e o erro contrário roda uma ferramenta antes de o usuário responder.
- Um fecho que anuncia uma ação, como "Vou revisar o texto mais tarde.", continua sendo refeito até o limite.
- Uma parada cuja última frase anuncia uma ação e também fala em esperar ou em ficar à disposição, como "Agora vou abrir o próximo arquivo e aguardar o retorno.", passa sem intervenção.
- Uma pergunta ao usuário escrita sem interrogação, como "Me diga qual formato você prefere e eu vou gravar o arquivo.", ainda é tratada como parada.
- O gatilho `qualquer` não classifica nada e refaz também a pergunta. Ele serve para medida.

### A regra nova nos dados gravados

A regra antiga e a nova foram passadas pelos textos das paradas gravadas nas execuções desta investigação: 340 execuções, contando os ensaios, fora as três em que o modelo saiu da pasta da tarefa. São 295 paradas no meio da tarefa, e as duas regras decidem igual nas 295:

| Destino | Respostas | Pelo quê |
|---|---|---|
| tratada como parada | 280 | 276 terminam em dois pontos, 2 anunciam uma ação na última frase e 2 são respostas vazias |
| passa sem intervenção | 15 | 7 declaram a tarefa concluída e 8 são outro texto |

Nenhuma das 295 caiu na regra da pergunta nem na do fecho de espera. As 88 respostas que a extensão descartou nas execuções gravadas, 78 nos dois lotes da segunda volta e 10 no ensaio deles, também seriam descartadas pela regra nova.

Isso diz que o ajuste não muda o que foi medido na [segunda volta](../volta-2/retomada-resultado.md). Não diz como a regra se sai com perguntas e fechos de uso real: as execuções gravadas são de tarefas sintéticas.

## O que muda no que se recomenda

- A retomada vale igual no Pi 1.11.0.
- Onde os textos do kit diziam "Pi 1.8.0", dizem agora que os testes passam com a 1.8.0 e com a 1.11.0. As medidas contra a API continuam sendo só da 1.8.0.
- Quem usa a trava com o Pi 1.11.0 precisa da versão deste pacote.
- O motor do kit passa a escolher o Pi pela variável `KIT_BINARIO_DO_PI`, e a bateria inteira roda com outra versão sem mudar nenhum teste.

## Limites

- Nenhum pedido foi à API. Tudo foi conferido contra o servidor falso do kit, no Windows.
- A comparação de código foi feita nos arquivos do pacote de cada versão, e o comportamento foi conferido pela bateria.
- O cancelamento testado é o do kit, que encerra o processo do Pi. A interrupção pela tela do Pi não foi testada.
- No cenário 8, os argumentos nulos foram mandados pela Chat Completions. A variante pela Responses não foi testada.
- O cenário 7 rodou só no Windows, com junção.
- A regra da parada é feita de padrões de texto em português e em inglês. Ela foi conferida com frases escritas para os testes e com as paradas gravadas. Um dos 295 textos gravados está cortado em 2.000 caracteres, e a regra foi passada pelo texto cortado.
- A seção do texto de sistema que nomeia o modelo não foi medida contra a API.
- Atualização de 22 de dezembro, depois deste resultado. A seção foi conferida contra a API num ponto, por reenvio. Pela regra escrita antes, as taxas medidas com o Pi 1.8.0 não valem para o Pi 1.9.1 em diante sem nova medida: [resultado](texto-de-sistema-resultado.md).
