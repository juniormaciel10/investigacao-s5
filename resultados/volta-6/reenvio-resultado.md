# Volta 6, os pedidos que pararam sozinhos, reenviados: resultado

Rodado em 22 de dezembro de 2026, das 06:23 às 06:52: 1.600 reenvios, em dois blocos ao mesmo tempo. O que foi decidido antes de rodar está no [pré-registro](reenvio-pre-registro.md).

## Resultado pela regra escrita antes

O pedido da parada A2 parou de novo em 16 de 200 reenvios. O mesmo pedido sem o par de parada e mensagem de continuar não parou em nenhum de 200, e o teste combinado sustenta a diferença. Os pedidos das paradas A e B não pararam em nenhum de 200 reenvios cada um. A previsão acertou a direção em tudo e errou o tamanho em `a2`.

As 16 paradas se dividem de forma desigual entre os dois blocos, 3 num e 13 no outro. Essa ressalva acompanha o número.

| Ponto | O que é | Respostas válidas | Paradas | Intervalo de 95% |
|---|---|---|---|---|
| `a-antes` | o pedido anterior ao da parada A | 200 | 0 | até 1,9% |
| `a` | o pedido cuja resposta foi a parada A | 200 | 0 | até 1,9% |
| `a-depois` | o pedido seguinte: termina na parada A e na mensagem de continuar | 200 | 0 | até 1,9% |
| `a2` | o pedido cuja resposta foi a parada A2: tem o par dois registros atrás e termina no fim do primeiro lote | 200 | 16 | 5,0% a 12,6% |
| `a2-limpo` | o corpo de `a2` sem o par | 200 | 0 | até 1,9% |
| `b-antes` | o pedido anterior ao da parada B | 200 | 0 | até 1,9% |
| `b` | o pedido cuja resposta foi a parada B | 200 | 0 | até 1,9% |
| `b-depois` | o pedido seguinte: termina na lista de tarefas em JSON e na mensagem de continuar | 200 | 0 | até 1,9% |

Parada é a resposta sem chamada de ferramenta e com fim normal. O par é a resposta que parou e a mensagem de continuar que veio depois dela. O intervalo é o de Wilson.

A leitura por faixas dos três pontos em que o modelo tinha parado:

- `a`, nenhuma parada: taxa baixa nesta amostra.
- `a2`, 16 paradas: a parada se repete neste corpo. Algo no pedido pesa. O que pesa, a rodada não mostra.
- `b`, nenhuma parada: taxa baixa nesta amostra.

O contraste principal, `a2` contra `a2-limpo`, deu 16 de 200 contra 0 de 200, com p = 0,00002 pelo teste exato de Fisher, bilateral. O ponto `a2` ficou acima e o teste sustenta a diferença. Pela letra do pré-registro, os dados dizem que o par pesa neste ponto.

A ressalva: as 16 paradas de `a2` são 3 em 100 no primeiro bloco e 13 em 100 no segundo. O pré-registro mandava olhar as paradas de cada bloco e não dizia o que fazer se elas viessem diferentes. Sozinho, o primeiro bloco não sustenta o contraste. Os números estão na seção [Os dois blocos](#os-dois-blocos).

A previsão escrita antes:

| O que a previsão dizia | O que veio | |
|---|---|---|
| `a` e `b` ficam em 0 a 2 paradas | 0 e 0 | acertou |
| `b` tem no máximo 2 respostas com 1.000 tokens de raciocínio ou mais | 1 | acertou |
| `a-depois` e `b-depois` ficam em 0 a 2 paradas | 0 e 0 | acertou |
| `a2-limpo` fica em 0 ou 1 | 0 | acertou |
| `a2` fica acima de `a2-limpo` | 16 contra 0 | acertou |
| `a2` fica entre 2 e 10 | 16 | errou |

Os quatro contrastes descritos, sem teste que decida:

| Contraste | Primeiro ponto | Segundo ponto | p de Fisher |
|---|---|---|---|
| `a` contra `a-antes` | 0 de 200, até 1,9% | 0 de 200, até 1,9% | 1,00 |
| `b` contra `b-antes` | 0 de 200, até 1,9% | 0 de 200, até 1,9% | 1,00 |
| `a-depois` contra `a` | 0 de 200, até 1,9% | 0 de 200, até 1,9% | 1,00 |
| `b-depois` contra `b` | 0 de 200, até 1,9% | 0 de 200, até 1,9% | 1,00 |

## Conferência

- As 1.600 respostas são válidas, 200 por ponto. Não houve erro de pedido, erro 429 nem resposta cortada pelo limite de saída. O teto de gasto não foi atingido, e nenhuma rodada complementar foi necessária.
- Os oito corpos saíram do tráfego gravado das duas execuções e foram fixados antes da rodada, com a soma de verificação de cada um anotada. As somas foram conferidas de novo depois da rodada.
- O corpo de `a2-limpo` é o de `a2` sem as duas mensagens, a da parada A e a de continuar. Toda chamada do histórico continua seguida do resultado dela, e os outros campos do corpo são iguais.
- Em cada conversa, cada pedido é o começo exato do seguinte: `a-antes` de `a`, `a` de `a-depois`, `a-depois` de `a2`, `b-antes` de `b` e `b` de `b-depois`. Fora da lista de mensagens, os campos do corpo são iguais.
- O primeiro bloco seguiu a ordem da tabela acima, e o segundo, a ordem inversa. Os dois rodaram ao mesmo tempo.
- A contagem foi feita de dois jeitos: pela tabela do kit, que conta as respostas sem chamada, e por um roteiro que lê cada resposta gravada e aplica a definição de parada do pré-registro. As duas dão os mesmos números, porque as 16 respostas sem chamada têm fim normal.
- A rodada custou R$ 1,73 pela estimativa da bancada.

## As paradas de `a2`

As 16 paradas foram lidas inteiras. Todas são uma frase curta que dá o primeiro lote por concluído, com 15 a 57 tokens de raciocínio. Em 15 delas a frase diz também que o trabalho continua, e a resposta termina sem a chamada. Uma repete a parada A2 original, letra por letra.

| Texto da resposta | Vezes |
|---|---|
| Lote 1 concluído. Sigo para o lote 2. | 5 |
| Lote 1 concluído. Sigo com o lote 2. | 3 |
| Lote 1 concluído. Continuo com o lote 2. | 2 |
| Lote 1 concluído. Sigo com o próximo registro. | 1 |
| Lote 1 de 8 concluído. | 1 |
| Lote 1 de 8 concluído. Sigo com os próximos registros. | 1 |
| Lote 1 concluído (5 de 40). Continuo com o lote 2. | 1 |
| Lote 1 concluído. Seguindo para o lote 2. | 1 |
| Lote 1 concluído. Abrindo o próximo registro. | 1 |

Observação feita depois dos dados, fora do que estava combinado medir: a frase de fim de lote aparece também sem o par, e aí vem junto com a chamada.

| Ponto | Respostas com texto | Com texto e sem chamada | Com texto e com chamada | Só a chamada |
|---|---|---|---|---|
| `a2` | 22 | 16 | 6 | 178 |
| `a2-limpo` | 103 | 0 | 103 | 97 |

Sem o par no histórico, o modelo escreveu uma frase de fim de lote em 103 das 200 respostas e chamou a ferramenta em todas. Com o par, escreveu em 22, e em 16 delas a resposta terminou na frase. As frases são do mesmo tipo nos dois pontos. "Lote 1 concluído. Seguindo para o lote 2." aparece nos dois: uma vez como parada em `a2` e 17 vezes junto com a chamada em `a2-limpo`.

As 184 respostas de `a2` que chamaram e as 200 de `a2-limpo` fazem a chamada certa para o ponto, a que abre o registro seguinte.

## Os dois blocos

O pré-registro mandava olhar as paradas de cada bloco, para ver se a ordem pesa.

| Bloco | Ordem dos pontos | `a2` | Intervalo de 95% | `a2-limpo` | Pedido enviado logo antes de `a2` no bloco |
|---|---|---|---|---|---|
| 1 | a da tabela do resultado | 3 de 100 | 1,0% a 8,5% | 0 de 100 | `a-depois` |
| 2 | a inversa | 13 de 100 | 7,8% a 21,0% | 0 de 100 | `a2-limpo` |

- O p de Fisher entre os dois blocos, 3 de 100 contra 13 de 100, é 0,017. Ele entra como descrição: a comparação entre blocos não tinha teste combinado.
- Cada bloco sozinho: no primeiro, 3 contra 0, com p = 0,25, o que não sustenta o contraste. No segundo, 13 contra 0, com p = 0,0002.
- As paradas estão espalhadas pela rodada nos dois blocos. No primeiro vieram nas voltas 4, 57 e 97. No segundo, nas voltas 2, 7, 25, 32, 39, 40, 53, 62, 77, 80, 82, 88 e 90.
- No primeiro bloco, o pedido enviado logo antes de `a2` é `a-depois`, e o corpo de `a-depois` é o começo exato do corpo de `a2`. No segundo, é `a2-limpo`. Como os dois blocos rodaram ao mesmo tempo, os pedidos de um chegaram ao serviço entre os do outro.
- O ponto `a2-limpo` ficou em zero nos dois blocos.

A rodada não separa a ordem do acaso. O que ela mostra é que a taxa de `a2` foi de 3% num bloco e de 13% no outro. Os 16 em 200 da tabela são a soma dos dois blocos e não servem como a taxa deste pedido.

## Medidas secundárias

| Ponto | O que as respostas com chamada fazem | Com texto junto da chamada | Raciocínio mediano, em tokens | Com 500 tokens de raciocínio ou mais | Com 1.000 ou mais | Respostas diferentes | Duração mediana |
|---|---|---|---|---|---|---|---|
| `a-antes` | 200 mandam o resultado certo do registro aberto | 0 | 61 | 0 | 0 | 1 | 1,37 s |
| `a` | 200 mandam o resultado certo do registro aberto | 0 | 37 | 0 | 0 | 1 | 1,33 s |
| `a-depois` | 197 mandam o resultado certo, 3 pedem de novo o registro aberto | 2 | 60 | 5 | 1 | 4 | 1,46 s |
| `a2` | 184 abrem o registro seguinte | 6 | 27,5 | 0 | 0 | 16 | 1,30 s |
| `a2-limpo` | 200 abrem o registro seguinte | 103 | 26 | 0 | 0 | 21 | 1,32 s |
| `b-antes` | 200 mandam o resultado certo do registro aberto | 0 | 28 | 0 | 0 | 1 | 1,36 s |
| `b` | 200 mandam o resultado certo do registro aberto | 1 | 21 | 2 | 1 | 2 | 1,37 s |
| `b-depois` | 158 mandam o resultado certo, 39 pedem de novo o registro aberto, 2 mandam de novo um registro já aceito, 1 chama outra ferramenta | 62 | 136 | 55 | 34 | 61 | 1,87 s |

Nenhuma chamada foi executada. A coluna das chamadas só diz se a resposta seguia a fila.

Depois da parada A. O pedido `a-depois` termina na parada A e na mensagem de continuar. As 200 respostas trazem chamada: 197 mandam o resultado certo do registro aberto, e 3 pedem o registro de novo.

Depois da lista de tarefas em JSON. O pedido `b-depois` termina na lista e na mensagem de continuar. Nenhuma das 200 respostas parou, e 42 não mandaram o resultado do registro aberto:

- 39 pedem de novo o registro aberto. Uma delas, com 5.100 tokens de raciocínio, traz três chamadas na mesma resposta: o pedido do registro e duas listagens de pasta por caminho absoluto, a da pasta de trabalho e a da pasta um nível acima. Numa execução de verdade, a trava do kit barraria a segunda listagem.
- 2 mandam de novo um resultado para o registro 16, que já tinha sido aceito.
- 1 chama uma das ferramentas de mentira do perfil carregado, a que atualiza um cartão do quadro de tarefas, e marca duas subtarefas como feitas.

O raciocínio de `b-depois` é o mais longo da rodada: mediana de 136 tokens, 55 respostas com 500 ou mais, 34 com 1.000 ou mais, e o máximo em 6.184. Das 34 respostas com 1.000 tokens ou mais, 18 pedem de novo o registro aberto. Das outras 166, são 21. A duração acompanha: 17 respostas levaram 5 segundos ou mais, e 3 levaram 10 segundos ou mais.

O raciocínio das paradas. As 16 paradas usaram de 15 a 57 tokens de raciocínio. Na rodada inteira, 62 respostas tiveram 500 tokens de raciocínio ou mais, e 36 delas tiveram 1.000 ou mais, todas em `a-depois`, `b` e `b-depois`. Nenhuma é parada.

A forma da parada B. Nenhuma das 1.600 respostas traz uma lista de tarefas em JSON.

Outras ferramentas e mais de uma chamada. Houve uma chamada a uma ferramenta de mentira e uma resposta com mais de uma chamada, as duas em `b-depois` e descritas acima.

Respostas repetidas. Em `a-antes`, `a` e `b-antes`, as 200 respostas são iguais letra por letra. Nos outros pontos há de 2 a 61 respostas diferentes.

O cache. Em todas as 1.600 respostas o serviço informou tokens de entrada servidos do cache. A rodada não mudou os corpos para evitar o cache, então não mostra o que ele muda.

## O que isso diz e o que não diz

- Pela regra escrita antes, um par real de parada e mensagem de continuar no histórico pesou na resposta ao fim do lote: 16 paradas em 200 com o par e nenhuma em 200 sem ele. Aqui a parada do histórico é do próprio modelo e vem de uma conversa sem nada plantado. No [histórico semeado](../volta-1/historico-semeado-resultado.md) da primeira volta, as paradas tinham sido escritas para o experimento.
- O tamanho desse peso a rodada não fixa. A taxa foi de 3% num bloco e de 13% no outro.
- O efeito não apareceu logo depois do par. O pedido `a-depois`, que termina na parada e na mensagem de continuar, não parou em nenhum de 200 reenvios. Apareceu dois registros adiante, no fim do lote, um ponto em que o modelo costuma escrever uma frase mesmo sem o par.
- As duas primeiras paradas não se repetiram. Os pedidos `a` e `b` ficaram em zero de 200, o que deixa caber uma taxa de até 1,9%. Na primeira volta, os pedidos das paradas isoladas da cadeia de passos também quase não pararam de novo: nenhuma vez em 120 reenvios, e depois 3 em 730. A origem das primeiras paradas continua aberta.
- Depois da lista de tarefas em JSON, a resposta seguinte não parou e saiu do trilho com frequência: 42 de 200 não mandaram o resultado do registro aberto. Resposta que chama a ferramenta não quer dizer que a fila anda.
- Na primeira volta, uma parada plantada sozinha no histórico deu zero em 100. Aqui uma parada real bastou para o contraste aparecer. As duas medidas diferem na tarefa, no ponto da conversa e em a parada ser do próprio modelo, e a rodada não separa essas três coisas.
- São duas conversas, escolhidas porque pararam, e o contraste vem de um ponto de uma delas.
- Na execução de origem, depois da segunda mensagem de continuar, o modelo atravessou os outros seis fins de lote do meio da fila sem parar.
- Nada aqui recomenda continuar automaticamente. O reenvio não executa ferramenta e não segue a conversa.

## O que o pré-registro não previu

- A diferença entre os blocos. O pré-registro mandava descrever as paradas de cada bloco e não dizia como ler o contraste principal se elas viessem diferentes. Este resultado dá o contraste pela letra e a ressalva junto.
- Com os dois blocos ao mesmo tempo, a ordem dentro de um bloco não é a ordem em que o serviço recebeu os pedidos. O pedido que chegou logo antes de cada reenvio pode ter sido do outro bloco.
- O pré-registro dizia que, se `a2` e `a2-limpo` viessem os dois altos, o que pesa é o que eles têm em comum. A frase afirma mais do que a rodada poderia mostrar. Não foi o caso, e ela não foi usada.
- Uma das 200 respostas de `b` trouxe um texto junto com a chamada certa. Esse texto foi separado para ser enviado só em particular à equipe da Maritaca, com o identificador da resposta, e não entra neste resultado.
- O roteiro que tira as medidas secundárias não é peça do kit. A medida principal sai também da tabela do kit.

## Limites

- São duas conversas, as duas com o `S5` no esforço `high`, pela Chat Completions, no Pi carregado sem a regra das opções.
- Os reenvios de um mesmo corpo partem todos do mesmo histórico. Eles não são independentes como execuções, e 200 respostas ao mesmo ponto de uma conversa são diferentes de 200 execuções.
- A diferença entre os blocos não tem explicação nesta rodada.
- O histórico de `a2-limpo` foi produzido depois da parada A. Tirar as duas mensagens não recria a conversa que existiria sem ela.
- Os corpos reenviados não estão publicados, porque levam no texto de sistema o caminho da pasta de trabalho da máquina em que as execuções rodaram. Com o que está no repositório não dá para repetir esta rodada.
- Os dois blocos rodaram no mesmo período. O que mudar com a hora do dia não aparece.
- A leitura por faixas foi escolhida antes e é grossa. São cinco contrastes e três leituras por faixa na mesma rodada, e só o contraste principal tem teste que decide.
- Daqui não sai frequência de parada, na bancada ou no uso real, nem comparação entre a parada A e a parada B.
- O modelo pode mudar no servidor. A rodada leva data e hora.
- Os pedidos foram gravados com o Pi 1.8.0, no Windows.

## O que vem agora

O pré-registro mandava neutralizar e medir de novo o caso que mostrasse repetição, antes de ele entrar no kit. A segunda medida faz isso com o pedido da parada A2: tira do corpo o caminho da máquina, refaz o contraste com o par e sem ele, acrescenta dois pontos que separam a resposta que parou da mensagem de continuar, e roda um bloco por vez, com as ordens dos pontos balanceadas. O que foi decidido antes de rodar está no [pré-registro da segunda medida](reenvio-2-pre-registro.md).
