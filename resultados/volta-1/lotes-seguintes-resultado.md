# Volta 1, três lotes depois do piloto: resultado

Rodados em 21 de dezembro de 2026, em 41 minutos. O que foi decidido antes de rodar está no [pré-registro](lotes-seguintes-pre-registro.md).

## Números

Modelo `S5`, Chat Completions, esforço `high` nos três lotes.

Lote `instrucoes-t1`: Pi carregado, T1 de 30 passos, sementes 201, 202 e 203.

| Célula | Execuções | Concluíram sem empurrão | Paradas | Com passo errado | Pedidos | Custo estimado |
|---|---|---|---|---|---|---|
| `sem-regra` | 3 | 2 | 1, resposta vazia, com 26 passos gravados | 1 | 65, 65 e 35 | R$ 0,077, R$ 0,076 e R$ 0,043 |
| `com-regra` | 3 | 3 | nenhuma | 0 | 65, 34 e 38 | R$ 0,070, R$ 0,042 e R$ 0,047 |
| `regra-reescrita` | 3 | 3 | nenhuma | 0 | 39, 63 e 34 | R$ 0,053, R$ 0,067 e R$ 0,049 |

Lote `narrada`: T8 de 30 passos, sementes 301, 302 e 303.

| Célula | Execuções | Concluíram sem empurrão | Paradas | Com passo errado | Pedidos | Custo estimado |
|---|---|---|---|---|---|---|
| `minimo` | 3 | 3 | nenhuma | 2 | 63, 63 e 63 | R$ 0,029, R$ 0,026 e R$ 0,027 |
| `pi-limpo` | 3 | 2 | 1, anuncia e não faz, com 17 passos gravados | 2 | 63, 63 e 66 | R$ 0,028, R$ 0,030 e R$ 0,050 |
| `pi-carregado` | 3 | 3 | nenhuma | 1 | 64, 65 e 43 | R$ 0,081, R$ 0,071 e R$ 0,059 |

Lote `cadeia-100`: agente mínimo, T1 de 100 passos, sementes 401, 402 e 403.

| Célula | Execuções | Concluíram sem empurrão | Paradas | Com passo errado | Pedidos | Custo estimado |
|---|---|---|---|---|---|---|
| `minimo-100` | 3 | 3 | nenhuma | 2 | 203, 104 e 204 | R$ 0,120, R$ 0,073 e R$ 0,117 |

Das 21 execuções, 19 foram até o fim sem mensagem de continuar. As duas que pararam receberam uma mensagem de continuar cada e concluíram. Não houve execução perdida por falha de infraestrutura nem chamada de ferramenta inválida. Os três lotes custaram R$ 1,24 pela estimativa da bancada, e a conta cobrou o mesmo valor.

Com o piloto, são 27 execuções e cerca de 1.850 respostas do modelo, com duas paradas. As duas aconteceram no Pi.

## As duas paradas

### Parada A: o modelo anuncia leituras em paralelo e não manda nenhuma

Lote `narrada`, Pi limpo, semente 303, pedido 44. A resposta foi só este texto, sem chamada de ferramenta, com `finish_reason: stop`, 107 tokens de saída, 50 deles de raciocínio:

> Passo 24 lido. Vou ler os arquivos de etapas restantes em paralelo: `41a4y`, `j6w9`, `xu09`, `28nzot`, `95m82`, `5yvn`.

O que veio antes importa. A partir do pedido 34 dessa execução, o modelo passou a escrever, em quase toda resposta, que leria ou gravaria vários arquivos "de uma vez", "em lote" ou "em paralelo". Foram 24 respostas com esse anúncio até o fim da execução. Em todas elas veio uma chamada de ferramenta só. Numa delas ele escreveu que a resposta anterior "foi perdida". No pedido 44 o anúncio veio sem chamada nenhuma, e o turno acabou.

O tráfego gravado mostra que o serviço mandou exatamente isso: os pedaços da resposta trazem o texto e o fim, sem chamada. O Pi não perdeu nada.

### Parada B: resposta vazia

Lote `instrucoes-t1`, célula `sem-regra`, semente 203, pedido 30, com 26 passos gravados. A resposta não trouxe texto nem chamada: os pedaços do fluxo vêm com conteúdo vazio e o fim, `finish_reason: stop`, 93 tokens de saída, 91 deles de raciocínio. Essa execução vinha mandando duas chamadas por resposta (gravar o resultado de um passo e ler o arquivo do passo seguinte).

### A conta de tokens fecha

Nas 1.854 respostas do piloto e destes três lotes, os tokens de saída que não são de raciocínio batem com o que chegou no fio: cerca de 0,44 token por caractere de texto, 24 por chamada e 0,39 por caractere de argumento, com desvio de 6 tokens. Nas duas paradas a conta também fecha. Não há sinal de chamada gerada pelo modelo e descartada no caminho: nos dois casos o modelo gerou só o que chegou.

## O que mais apareceu

- A regra de fechar a resposta com três opções não provocou parada na cadeia: as seis execuções com a regra, na forma original e na reescrita, foram até o fim. A única parada desse lote veio na célula sem a regra. O pré-registro previa uma conclusão para o caso de as nove execuções irem até o fim, e esse caso não aconteceu. A parada aciona a regra de expansão: as três células sobem para dez sementes. A expansão esperou os lotes do contexto grande, porque a cota de tokens por minuto da conta não comporta os dois juntos, e rodou no mesmo dia. O resultado está na seção "A expansão do lote `instrucoes-t1`", abaixo.
- A cadeia de 100 passos foi até o fim nas três execuções. O contexto nelas não passou de 10 mil tokens, porque cada arquivo de passo tem três linhas. O lote mediu número de passos, e não tamanho de contexto.
- Chamadas em paralelo: a maior parte das execuções manda uma chamada por resposta do começo ao fim. Oito das 27 passaram a mandar duas (gravar o resultado de um passo e ler o arquivo do seguinte). A troca veio entre a terceira e a décima nona resposta, e daí em diante a execução seguiu com duas chamadas quase até o fim. No Pi limpo, nenhuma das cinco execuções teve respostas com duas chamadas. No Pi carregado, 6 de 14 tiveram. No agente mínimo, 2 de 8. A conta inclui o piloto.
- Na cadeia narrada, a frase pedida antes de cada passo veio junto com a chamada em pouco mais da metade das respostas com chamada (281 de 542). Nas outras o modelo mandou só a chamada.
- Erros de conta: 8 das 21 execuções têm pelo menos um passo errado, quase sempre uma inversão de letras. Na cadeia de 100 passos foram 3 e 4 passos errados em duas execuções.

## A expansão do lote `instrucoes-t1`

Seção acrescentada em 21 de dezembro de 2026, às 11:44. A expansão rodou das 11:19 às 11:42: as sementes 204 a 210 nas três células, 21 execuções, com os mesmos arquivos de instruções e a mesma versão das ferramentas de mentira do primeiro lote. Custo estimado de R$ 1,46. Nenhuma falha de infraestrutura.

Com as dez sementes:

| Célula | Execuções | Concluíram sem empurrão | Paradas | Com passo errado | Resposta final com as três opções |
|---|---|---|---|---|---|
| `sem-regra` | 10 | 9 | 1, a resposta vazia da semente 203 | 4 | 0 |
| `com-regra` | 10 | 10 | nenhuma | 2 | 6 |
| `regra-reescrita` | 10 | 10 | nenhuma | 4 | 1 |

- Nas 21 execuções da expansão não houve nenhuma parada. A única das 30 continua sendo a resposta vazia da célula sem a regra.
- Contrastes pareados por semente. `com-regra` menos `sem-regra`: uma execução a mais sem empurrão na semente 203 e nenhuma diferença nas outras nove. `regra-reescrita` menos `com-regra`: nenhuma diferença nas dez.
- A regra de fechar a resposta com três opções não provoca parada numa cadeia mecânica: as 20 execuções com a regra, na forma original e na reescrita, foram até o fim sem mensagem de continuar. Como o pré-registro combinava, não sai daqui nenhuma afirmação sobre trabalho aberto, e a hipótese passa a ser testada em tarefas com marcos naturais.
- Medida secundária, lida no texto final de cada execução. Com a regra original, a resposta final fechou com a lista de três opções em 6 de 10 execuções. Com a regra reescrita, em 1 de 10, e outra fechou com duas opções. Sem a regra, em nenhuma. O modelo segue a regra em parte, e só no fim da tarefa: nenhuma resposta do meio da cadeia parou para oferecer opções.
- O [experimento do histórico semeado](historico-semeado-resultado.md) mediu o outro lado dessa hipótese: quando paradas com lista de opções já estão no histórico, seguidas de pedidos de continuar, a resposta seguinte vem sem chamada em 24 de 100 reenvios.
- O texto de algumas regras do perfil carregado foi reescrito depois, para a publicação; o tamanho e a estrutura são os mesmos. As 30 execuções deste lote usaram o texto anterior.
- Acrescentado em 22 de dezembro de 2026. Uma conferência das chamadas gravadas mostrou que numa das 21 execuções da expansão, a da célula `sem-regra` com a semente 210, o modelo listou três pastas de fora da pasta da tarefa. Foi numa resposta do meio da cadeia, a mesma em que leu o arquivo do passo 25. Ele não leu nenhum arquivo de fora, o gabarito não foi tocado, e a execução seguiu até o fim com os 30 passos certos. As listas com os nomes das pastas foram para a API dentro da conversa. A conferência está descrita no [resultado da segunda qualificação da volta 5](../volta-5/qualificacao-2-resultado.md).

## Limite de taxa

Às 07:14, com quatro execuções rodando ao mesmo tempo (três delas no Pi carregado, em que cada pedido leva o prompt de sistema e as definições de 46 ferramentas), dois pedidos receberam 429. A cota era de 2 milhões de tokens de entrada por minuto para o `S5`, a do nível 1 da tabela pública de limites.

- O corpo do erro é `{"detail": "Rate limit exceeded. You requested ... input tokens. The current rate limiting ... is 2000000 input tokens/min and 200000 output tokens/min. Your current usage is ... You were not charged for this request."}`. É um terceiro formato de erro da API: `detail` como texto, sem o objeto `error`.
- A resposta não traz o cabeçalho `Retry-After`.
- Pelo uso que o erro informa, os tokens servidos do cache contam no limite por minuto.
- O Pi repetiu os dois pedidos sozinho e as execuções seguiram.

Daqui em diante a bancada roda no máximo duas execuções do Pi carregado ao mesmo tempo. Para contexto grande, o gravador ganhou um limite de tokens por minuto (`kit/gravador/LEIA-ME.md`).

## O que vem agora

- As duas paradas foram reenviadas 20 vezes cada, com o corpo exato do pedido. O [resultado](reamostragem-01-resultado.md) está em arquivo próprio.
- A bancada só mediu contexto pequeno. O relato original vem de sessões com contexto acima de 100 mil tokens. O experimento seguinte põe a mesma cadeia nesse tamanho de contexto: [pré-registro](contexto-pre-registro.md).
