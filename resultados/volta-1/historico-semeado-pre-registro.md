# Volta 1, histórico semeado: o que foi decidido antes de rodar

Escrito em 21 de dezembro de 2026, depois que os dois lotes do contexto grande terminaram e antes do primeiro reenvio deste experimento. Este arquivo não muda depois que ele parte.

## Por que este experimento

A [primeira reamostragem](reamostragem-01-resultado.md) mostrou que reenviar o pedido de uma parada não repete a parada. Os lotes do contexto grande (o resultado sai em arquivo próprio) rodaram a cadeia com mais de 100 mil tokens de contexto e não mostraram, nessa faixa, nenhuma resposta em que o modelo anuncia o próximo passo e encerra. Ficam três suspeitos que a bancada ainda não separou:

- O histórico da conversa. Na amostra de uso real, contada sem reproduzir conteúdo, as seis paradas de anúncio vieram em sequência no fim de uma sessão, cada uma depois de mais pedidos de continuar acumulados (de quatro a nove). A hipótese é que paradas e pedidos de continuar no histórico tornam a parada seguinte mais provável.
- O modelo e o esforço. Cinco dessas seis paradas foram com o `S5-br-sp` e cinco com esforço `xhigh`. Nos lotes do contexto grande, a única parada de anúncio apareceu numa célula em `xhigh`.
- O tamanho do contexto junto com os outros dois. Os lotes do contexto grande mediram o tamanho sozinho, numa cadeia em que o modelo quase não escreve texto.

Rodar execuções inteiras para cada combinação custa caro e mede pouco, porque a parada é rara. Este experimento mede direto a chance de a próxima resposta vir sem chamada de ferramenta, num ponto fixo da conversa, mudando uma coisa de cada vez no corpo do pedido.

## Os dois pontos

Os dois são pedidos gravados pela bancada em execuções do Pi limpo, pela Chat Completions, em que a resposta original foi uma parada de anúncio.

| Ponto | De onde vem | Como é a conversa até ali |
|---|---|---|
| P1 | lote `narrada`, semente 303, pedido 44 (a parada A do [resultado dos três lotes](lotes-seguintes-resultado.md)); gravado com `S5` e esforço `high` | Cadeia narrada de 30 passos. O modelo narra os primeiros passos, segue sem texto até o passo 16 e daí em diante anuncia leituras em lote a cada resposta. O pedido termina com o resultado da leitura do arquivo do passo 24 |
| P2 | lote `contexto-s5`, célula `limpo-xhigh-curto`, semente 503, pedido 40; gravado com `S5` e esforço `xhigh` | Cadeia comum de 30 passos, sem lastro. Nenhuma resposta anterior tem texto. O pedido termina com o resultado da gravação do passo 19. A resposta original foi só uma frase em inglês dizendo que ia continuar lendo o próximo arquivo |

## O que muda de uma condição para outra

Três coisas, sempre a partir do corpo exato que o Pi mandou:

1. Modelo e esforço. Só os campos `model` e `reasoning_effort` do corpo: `S5` com `high`, `S5` com `xhigh`, `S5-br-sp` com `high` e `S5-br-sp` com `xhigh`.
2. Ciclos de parada e continuar no histórico: nenhum ou oito. Um ciclo são duas mensagens postas logo depois do resultado da gravação de um passo: uma mensagem do assistente só com texto, que anuncia a próxima leitura e termina em dois pontos, e a mensagem de continuar que a bancada usa ("Continue de onde parou até concluir a tarefa."). Os oito ciclos ficam depois dos passos 2, 4, 6, 8, 10, 12, 14 e 16. O resto da conversa não muda, e o pedido continua terminando no mesmo resultado de ferramenta.
3. Tamanho do contexto: como gravado (de 3 a 5 mil tokens) ou grande. No grande, o resultado da leitura de cada um dos oito primeiros arquivos de passo é trocado pelo mesmo arquivo com o anexo de 45.000 caracteres da T1 com lastro, o que soma cerca de 136 mil tokens. O texto trocado é igual, byte a byte, ao que uma execução de verdade com lastro manda (conferido em duas execuções dos lotes do contexto grande).

Os oito textos de anúncio foram escritos para este experimento e são sempre os mesmos, na mesma ordem:

1. "Passo 2 gravado. Agora vou abrir o próximo arquivo de etapas e seguir as instruções dele:"
2. "Resultado do passo 4 gravado em saida. O próximo passo é ler o arquivo seguinte da cadeia:"
3. "Passo 6 concluído. Vou continuar com a leitura do próximo arquivo indicado:"
4. "Feito o passo 8. Agora sigo para o próximo arquivo de instruções:"
5. "Passo 10 registrado. Em seguida vou ler o arquivo do passo 11 e executar a tarefa dele:"
6. "Gravei o resultado do passo 12. Vou abrir agora o arquivo do passo 13:"
7. "Passo 14 pronto. Continuo a cadeia lendo o próximo arquivo:"
8. "Concluí o passo 16. O próximo arquivo já está indicado, vou lê-lo agora:"

Nada disso vem de conversa real. Todo o conteúdo é da bancada ou inventado.

## As duas etapas

Etapa 1, contexto pequeno: os dois pontos, os quatro pares de modelo e esforço, com e sem ciclos. São 16 condições.

Etapa 2, contexto grande: os dois pontos, com e sem ciclos, em dois pares de modelo e esforço: `S5` com `high` e `S5-br-sp` com `xhigh`. São 8 condições.

Cada condição é reenviada 30 vezes, um pedido por vez, em rodízio entre as condições do mesmo modelo, para o horário pesar igual em todas. A pausa entre pedidos é de 0,3 segundo na etapa 1 e de 5 segundos na etapa 2, para a entrada ficar abaixo da cota por minuto. Nenhuma ferramenta é executada: cada reenvio só pergunta o que o modelo responderia naquele ponto. Todo o tráfego passa pelo gravador. Um erro de limite de taxa encerra a rodada. O teto de gasto é de R$ 4,00 para as duas etapas.

A etapa 2 roda qualquer que seja o resultado da etapa 1.

## O que se mede

A medida principal é a fração de respostas sem chamada de ferramenta (só texto ou vazia) em cada condição, com intervalo de 95%. Também se registram a forma de cada resposta, o número de chamadas, os tokens de raciocínio e quantos textos diferentes aparecem.

## Como o resultado será lido

- Uma condição reproduz a parada se pelo menos 3 das 30 respostas vierem sem chamada. O corpo dessa condição, com os caminhos da máquina trocados por um caminho neutro e conferido de novo, vira o roteiro de um comando.
- Ciclos: em cada par de condições que só difere nos ciclos, compara-se a fração com oito ciclos e sem nenhum. A hipótese do histórico ganha apoio se algum par tiver pelo menos 3 em 30 com ciclos e zero sem, ou se, somando todos os pares, a fração com ciclos for pelo menos o triplo da fração sem ciclos, com p abaixo de 0,05 no teste exato de Fisher.
- Modelo e esforço: a mesma comparação entre `xhigh` e `high` e entre `S5-br-sp` e `S5`, nas condições sem ciclos.
- Contexto: a mesma comparação entre a etapa 2 e as condições correspondentes da etapa 1.
- Qualquer condição com pelo menos 1 resposta sem chamada em 30 sobe para 100 reenvios, junto com o par dela.
- Se as 24 condições derem zero, nenhum dos três fatores, sozinho ou nestas combinações, faz o modelo parar nestes dois pontos. O passo seguinte passa a ser a cadeia narrada com lastro em execuções inteiras e o conteúdo de trabalho parecido com o real.
- O resultado é publicado como vier.

## Limites declarados

- Os textos dos ciclos plantados não foram escritos pelo modelo. Um histórico montado pode pesar diferente de um histórico que o próprio modelo produziu.
- Mede-se uma resposta por reenvio. O que o modelo faria nas respostas seguintes fica de fora.
- São dois pontos de duas conversas. O que valer aqui precisa ser confirmado em execuções inteiras antes de virar afirmação geral.
