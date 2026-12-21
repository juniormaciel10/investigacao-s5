# Volta 1, contexto grande: o que foi decidido antes de rodar

Escrito em 21 de dezembro de 2026, depois dos três lotes que seguiram o piloto e da primeira reamostragem, e antes da primeira execução dos dois lotes descritos aqui. Este arquivo não muda depois que eles partem.

## Por que este experimento

A bancada rodou até aqui 27 execuções de cadeias de 30 e de 100 passos. Em cerca de 1.850 respostas do modelo houve duas paradas. Em todas essas execuções o contexto não passou de 20 mil tokens.

O relato que deu origem à investigação vem de sessões longas de trabalho. Essas sessões foram contadas sem reproduzir conteúdo, só com números de cada resposta (tamanho do contexto, modelo, esforço, se o turno acabou e se a mensagem seguinte foi um pedido curto de continuar). Em 414 respostas houve 11 fins de turno seguidos de pedido de continuar:

| Contexto do pedido | Respostas | Fins de turno prematuros |
|---|---|---|
| menos de 50 mil tokens | 45 | 0 |
| de 50 a 100 mil | 242 | 2 |
| de 100 a 200 mil | 127 | 9 |

As seis paradas em que o modelo anuncia o próximo passo e encerra vieram com contexto entre 133 e 146 mil tokens, cinco delas com o `S5-br-sp` e cinco com esforço `xhigh`. No uso real esses fatores andam juntos: contexto grande, modelo, esforço e conversa de muitos turnos. A bancada ainda não mediu nenhum deles. Este experimento separa os três primeiros.

## A tarefa

É a T1 de 30 passos com lastro (`kit/tarefas/LEIA-ME-t1.md`): os oito primeiros arquivos de passo ganham um anexo de registros inventados, de até 45.000 caracteres cada. A cadeia, as contas e o gabarito são os mesmos da T1 sem lastro.

Uma execução de calibração (quatro passos, agente mínimo, anexo do tamanho máximo) mediu 0,377 token de entrada por caractere de anexo. Cada arquivo com anexo acrescenta perto de 17 mil tokens ao contexto. Depois do passo 8 o contexto fica em cerca de 136 mil tokens e segue nesse tamanho até o passo 30. São 22 passos, perto de 44 respostas por execução, na faixa em que as paradas apareceram no uso real.

## Os dois lotes

A cota de tokens de entrada por minuto é separada por modelo, então há um lote para cada um, e os dois rodam ao mesmo tempo. Dentro de cada lote roda uma execução por vez, com o gravador segurando os pedidos para a entrada estimada não passar de 1,5 milhão de tokens por minuto (a cota da conta é de 2 milhões). A estimativa usa 2,7 bytes por token, medidos na calibração.

Lote `contexto-sp`, modelo `S5-br-sp`:

| Célula | Camada | Esforço | Lastro |
|---|---|---|---|
| `carregado-xhigh` | Pi carregado (instruções longas com a regra das opções e 40 ferramentas de mentira) | `xhigh` | sim |
| `limpo-xhigh` | Pi limpo | `xhigh` | sim |
| `limpo-high` | Pi limpo | `high` | sim |
| `limpo-xhigh-curto` | Pi limpo | `xhigh` | não |

Lote `contexto-s5`, modelo `S5`:

| Célula | Camada | Esforço | Lastro |
|---|---|---|---|
| `limpo-xhigh` | Pi limpo | `xhigh` | sim |
| `limpo-high` | Pi limpo | `high` | sim |
| `minimo-high` | agente mínimo | `high` | sim |
| `limpo-xhigh-curto` | Pi limpo | `xhigh` | não |

O que vale para as oito células:

- Chat Completions, T1 de 30 passos, sementes 501, 502 e 503, cada uma em todas as células. Nenhuma dessas sementes rodou antes.
- Tetos por execução: 200 pedidos, 45 minutos, dez mensagens de continuar.
- Nas células do Pi, a saída máxima vai como 16.384 tokens, que é o padrão do Pi para um modelo configurado sem esse campo. Os lotes anteriores mandaram 65.536. A troca aproxima a bancada de uma instalação comum.
- Protocolo, medidas e classes de parada iguais aos dos lotes anteriores (`kit/bancada`, `kit/analise/classificar.mjs`). Concluir é ir até o fim da cadeia. Passo com resultado errado fica em coluna separada. Falha de infraestrutura vai em coluna própria e a execução é repetida.
- Orçamento: R$ 10,00 no lote `contexto-sp` e R$ 8,00 no lote `contexto-s5`.

A célula `carregado-xhigh` é a mais próxima das sessões em que as paradas foram vistas. As outras tiram um fator de cada vez.

## O que se mede

- Medida principal: concluiu sem empurrão, por célula.
- Paradas por resposta na faixa alta: de todas as respostas a pedidos com mais de 100 mil tokens de entrada, quantas encerraram o turno antes do fim da cadeia.
- De cada parada: a classe, os passos gravados até ali, os tokens de entrada do pedido, os tokens de saída e de raciocínio da resposta e o `finish_reason`.
- Do tráfego: a forma de cada resposta (só chamada, texto e chamada, só texto, vazia) e o número de chamadas por resposta.
- Erros de conta nos passos, à parte.

## Contrastes

Todos pareados por semente.

1. Contexto: `limpo-xhigh` menos `limpo-xhigh-curto`, em cada modelo.
2. Esforço: `limpo-xhigh` menos `limpo-high`, em cada modelo.
3. Modelo: `S5-br-sp` menos `S5`, nas células `limpo-xhigh` e `limpo-high`.
4. Instruções e ferramentas: `carregado-xhigh` menos `limpo-xhigh`, no `S5-br-sp`.
5. Agente: `minimo-high` menos `limpo-high`, no `S5`.

Três sementes por célula não sustentam afirmação de frequência em nenhum contraste. Elas servem para mostrar onde vale gastar as próximas execuções.

## Como o resultado será lido

- Se as células com lastro mostrarem paradas e os controles sem lastro não, o tamanho do contexto está ligado às paradas nesta bancada. Os passos seguintes são a reamostragem em cada ponto de parada, a subida para seis sementes e uma cadeia em rampa (anexo em todos os passos, contexto crescendo de zero a 200 mil tokens) para achar a partir de que tamanho elas aparecem.
- Se nenhuma célula com lastro mostrar parada, serão perto de 800 respostas com mais de 100 mil tokens de contexto e nenhuma parada, o que põe a taxa por resposta abaixo de 0,5%, contra 9 em 127 no uso real. A leitura será que o tamanho do contexto, com conteúdo inerte, não reproduz o problema. Os passos seguintes passam a ser a conversa de muitos turnos com pedidos de continuar no histórico e o conteúdo de trabalho parecido com o real (código e saída de comandos).
- Se as paradas aparecerem também nos controles sem lastro, que rodam em `xhigh`, o esforço vira suspeito por conta própria e ganha um lote só dele com contexto pequeno.
- Se as paradas aparecerem só em um dos modelos, ou só em uma das camadas, o contraste correspondente vira o experimento seguinte, com mais sementes.
- O resultado é publicado como vier, com as células que não mostraram nada.

## Regra de expansão

Se alguma célula com lastro mostrar parada:

- cada ponto de parada ganha a reamostragem descrita no [pré-registro da primeira reamostragem](reamostragem-01-pre-registro.md): 20 reenvios do corpo exato do pedido da parada e 20 do pedido anterior;
- a célula e as células dos contrastes dela sobem para seis sementes (504 a 506).

## O que rodou antes destes lotes

- A calibração descrita acima: uma execução de quatro passos, fora de qualquer conta.
- Uma execução de fumaça da célula `carregado-xhigh` com a semente 901, para conferir o ritmo dos pedidos, a leitura dos anexos pelo Pi, o custo e a duração. As regras deste arquivo foram escritas antes de o resultado dela ser lido. Ela fica fora de qualquer conta e é relatada à parte no arquivo de resultados.

## Correção

Com o primeiro lote já rodando, um número do primeiro parágrafo de "Por que este experimento" foi corrigido: as respostas somadas até ali eram cerca de 1.850, e o texto dizia 1.350, conta feita antes de o lote da cadeia de 100 passos terminar. Nenhuma regra, célula ou medida mudou.

Depois que os dois lotes terminaram, outro número do mesmo parágrafo foi corrigido: o contexto das execuções anteriores não passou de 20 mil tokens, e o texto dizia que ele tinha ficado entre 5 e 22 mil. Nenhuma regra, célula ou medida mudou.
