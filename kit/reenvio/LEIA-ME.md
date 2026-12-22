# reenvio

Reenvia o corpo exato de um pedido gravado, várias vezes, e conta a forma de cada resposta: se veio chamada de ferramenta ou se o modelo só escreveu e encerrou. Serve para medir com que frequência um mesmo ponto de uma conversa termina em parada, e para comparar esse ponto com variantes dele.

Há quatro peças:

| Arquivo | O que faz |
|---|---|
| `reenviar.mjs` | reenvia os pedidos de uma configuração, em rodízio, e grava uma linha por resposta |
| `tabela.mjs` | soma rodadas por ponto, com intervalo de 95%, e compara dois pontos pelo teste exato de Fisher |
| `semear.mjs` | planta no histórico de um pedido gravado, da Chat Completions ou da Responses, ciclos de parada seguida de mensagem de continuar |
| `neutralizar.mjs` | troca os caminhos da máquina por um caminho neutro, para o corpo poder ser publicado |

A diferença para `agente-minimo/reamostrar.mjs`: aquele remonta o pedido a partir da trajetória do agente mínimo, e este reenvia o corpo gravado de qualquer cliente, inclusive do Pi.

Nenhuma ferramenta é executada em nenhuma das peças. Só o `reenviar.mjs` fala com a API. Não tem dependências. Precisa de Node 20 ou mais novo.

## Roteiro em três comandos

A partir da pasta `kit/`. O ponto de partida é uma execução da cadeia gravada pela bancada (`bancada/rodar.mjs` com a tarefa `t1` ou `t8`), que deixa na pasta dela o `config.json`, a pasta `tarefa/` e um arquivo por pedido em `trafego/`.

1. Semear. Escolha um pedido do meio da execução e plante um ciclo depois dos passos 2, 4 e 6:

   ```
   node reenvio/semear.mjs --base ../execucoes/minha-execucao/trafego/0040.json --saida ../casos/semeado.json --ciclos 2,4,6
   ```

   A execução pode ter sido gravada na Chat Completions ou na Responses. O comando é o mesmo: o `semear.mjs` reconhece a API pelo corpo do pedido.

2. Neutralizar. Troque a pasta de trabalho da execução por um caminho neutro:

   ```
   node reenvio/neutralizar.mjs --entrada ../casos/semeado.json --saida ../casos/caso.json --pasta-tarefa <pasta da execução>/tarefa
   ```

3. Reenviar. Escreva uma configuração com o caso e rode:

   ```json
   {
     "id": "semeado-01",
     "saida": "../execucoes/reenvios/semeado-01",
     "n": 30,
     "pontos": [
       { "nome": "semeado", "trafego": "caso.json" },
       { "nome": "semeado-xhigh", "trafego": "caso.json", "mudar": { "reasoning_effort": "xhigh" } }
     ]
   }
   ```

   ```
   node reenvio/reenviar.mjs --config ../casos/rodada.json
   node reenvio/tabela.mjs ../execucoes/reenvios/semeado-01 --comparar semeado,semeado-xhigh
   ```

Para ensaiar sem gasto, suba o servidor falso (`node servidor-falso/servidor.mjs --porta 8787 --roteiro servidor-falso/roteiros/fixo-formas-alternadas.json`) e acrescente `--base-url http://127.0.0.1:8787` ao comando do `reenviar.mjs`.

Os passos 1 e 2 são opcionais. Um arquivo gravado pelo gravador serve direto de ponto para o `reenviar.mjs`, e é assim que se mede o pedido como ele foi.

## reenviar.mjs

```
node reenvio/reenviar.mjs --config <arquivo.json> [--base-url <url>] [--ajuda]
```

Campos da configuração:

| Campo | O que é | Padrão |
|---|---|---|
| `id` | nome da rodada | obrigatório |
| `saida` | pasta que recebe os arquivos da rodada. Caminho relativo vale a partir da pasta corrente | obrigatório |
| `n` | reenvios por ponto, inteiro maior que zero | obrigatório |
| `pontos` | lista de `{ nome, trafego, mudar }`, com nomes diferentes | obrigatório |
| `pausaMs` | pausa entre um pedido e o seguinte | 1500 |
| `orcamento` | teto de gasto estimado, em reais | 1 |
| `baseUrl` | base da API. `--base-url` vale por cima | `https://chat.maritaca.ai/api` |
| `gravar` | `true` passa os pedidos por um gravador e guarda o tráfego | `true` |
| `prazoMs` | prazo de cada pedido | 600000 |

Em cada ponto:

- `trafego` é um arquivo JSON com `corpoPedido` (o corpo) e `caminho` (a rota: se ele termina em `/responses`, sem contar o que vem depois de `?` nem as barras do fim, o pedido sai pela Responses; senão, pela Chat Completions). Serve um arquivo do gravador, do `semear.mjs` ou do `neutralizar.mjs`. Caminho relativo vale a partir da pasta do arquivo de configuração.
- `mudar` é um objeto `{ campo: valor }` aplicado no topo do corpo. O valor `null` apaga o campo. O resto do corpo vai como está no arquivo.

Como a rodada anda:

- Os pontos vão em rodízio: um reenvio de cada, depois de novo, `n` vezes. Assim o horário pesa igual em todos.
- O custo de cada resposta é estimado por `analise/custo.mjs` e somado. Modelo sem preço na tabela conta zero. A rodada para antes do pedido que começaria com o gasto acima de `orcamento`.
- Um 429 encerra a rodada. Qualquer outro erro vira uma linha de forma `erro` e a rodada segue. Não há nova tentativa.
- A chave vem da variável de ambiente `MARITACA_API_KEY`. Contra um endereço local ela pode faltar. A chave nunca é gravada: onde ela apareceria, entra `<chave>`.
- A base tem de ser `https`, ou `http` em endereço local.
- Uma pasta de saída que já tem `resumo.json` é recusada. Para somar mais reenvios ao mesmo ponto, rode outra configuração, com outra pasta e o mesmo nome de ponto, e junte as duas com o `tabela.mjs`.

Arquivos em `<saida>/`:

- `config.json`: a configuração usada, com a base que valeu.
- `linhas.jsonl`: uma linha por reenvio, gravada na hora.

  | Campo | O que traz |
  |---|---|
  | `ponto`, `i` | nome do ponto e número da volta, a partir de 1 |
  | `forma` | `so-chamada`, `mensagem-e-chamada`, `so-mensagem`, `vazia` ou `erro` |
  | `finishReason` | motivo do fim da resposta |
  | `chamadas` | nomes das ferramentas chamadas |
  | `argumentos` | argumentos da primeira chamada, até 300 caracteres; `null` sem chamada |
  | `uso`, `visiveis` | tokens de entrada, cache, saída e raciocínio; `visiveis` é a saída menos o raciocínio |
  | `idResposta` | identificador que a API deu à resposta |
  | `texto` | texto da resposta, até 500 caracteres |
  | `erro` | mensagem do erro, ou `null` |
  | `quando`, `duracaoMs` | instante do envio e duração do pedido |

- `resumo.json`: `{ id, quando, n, parou, gastoEstimado, resumo }`. `parou` é `null` na rodada completa, ou o motivo (orçamento ou 429). `resumo` traz um item por ponto: `ponto`, `trafego`, `mudar`, `n` (linhas do ponto, com os erros), `formas` (contagem de cada forma), `semChamada` (`{ k, n, fracao, inferior, superior }`: respostas `so-mensagem` e `vazia` sobre os reenvios sem erro, com intervalo de Wilson de 95%), `numeroDeChamadas` (quantas respostas tiveram 0, 1, 2 chamadas), `raciocinioMediano` (tokens), `respostasDistintas` e `maisComuns`. Duas respostas contam como a mesma quando têm a mesma forma, as mesmas chamadas e o mesmo texto guardado na linha. `maisComuns` lista as seis mais frequentes, com o começo do texto e a contagem.
- `<nome do ponto>/trafego/`: com `gravar: true`, um arquivo do gravador por pedido, com a resposta pedaço a pedaço.

No fim, a linha de comando imprime uma linha JSON por ponto e uma linha com `id`, `parou` e `gastoEstimado`. Código de saída: 0 na rodada completa, 4 na rodada parada por orçamento ou por 429, 2 em erro de uso (opção errada, configuração inválida, pasta de saída já usada) e 1 em outro erro.

Pelo código: `reenviar(config, { chave, aoGravarLinha, pastaDaConfig })` devolve `{ id, quando, n, parou, gastoEstimado, resumo, linhas }`. `aoGravarLinha` é chamada com cada linha depois de gravada. `pastaDaConfig` é a pasta de onde valem os caminhos relativos de `trafego`.

## tabela.mjs

```
node reenvio/tabela.mjs <pasta> [<pasta> ...] [--comparar A,B] [--json]
```

Cada pasta é a saída de uma rodada. Pontos com o mesmo nome em rodadas diferentes são somados: é assim que uma condição sobe de 30 para 100 reenvios. `--comparar` pode se repetir.

A saída é uma tabela em Markdown. Este exemplo mostra só o formato, com números inventados:

```
| Ponto | Reenvios | Sem chamada | Fração | Intervalo de 95% |
|---|---|---|---|---|
| limpo | 30 | 0 | 0,0% | 0,0% a 11,4% |
| semeado | 98 | 11 | 11,2% | 6,4% a 19,0% |

limpo: 0 de 30 (0,0%). semeado: 11 de 98 (11,2%). p = 0,0660 (Fisher exato, bilateral).

Erros fora da conta: semeado 2.
```

Como ler:

- Reenvios conta as respostas que chegaram. As linhas de forma `erro` ficam fora e aparecem na última linha.
- Sem chamada soma as formas `so-mensagem` e `vazia`: a resposta terminou sem pedir ferramenta. Num ponto em que a tarefa ainda não acabou, isso é uma parada.
- O intervalo é o de Wilson, de 95%. Zero paradas em 30 reenvios ainda deixa espaço para uma taxa de até 11%. Para afirmar que um ponto quase nunca para, é preciso mais reenvios.
- O p da comparação é o do teste exato de Fisher, bilateral: a chance de uma diferença deste tamanho ou maior aparecer se os dois pontos tivessem a mesma taxa. Quem compara muitos pares deve esperar alguns p pequenos por acaso.

Com `--json` sai `{ pontos, comparacoes }`. Pelo código: `juntarRodadas(pastas)` devolve `[ { ponto, n, erros, formas, semChamada } ]`, e `compararPontos(a, b)` recebe dois `{ k, n }` (ou dois pontos de `juntarRodadas`) e devolve `{ a, b, p }`.

## semear.mjs

A bancada usa o `semear` na semeadura no fio, em que as paradas são plantadas no corpo de cada pedido de uma execução inteira. Está em [`bancada/LEIA-ME.md`](../bancada/LEIA-ME.md#semeadura-no-fio), seção "Semeadura no fio".

```
node reenvio/semear.mjs --base <execução>/trafego/NNNN.json --saida <arquivo.json>
                        [--ciclos 2,4,6] [--modo parada|narrado|continuar]
                        [--empurrao "<texto>"] [--anuncios <arquivo.json>] [--lastro 45000:8]
                        [--empurrao-ultimo "<texto>"] [--sistema-acrescentar "<texto>"]
                        [--sem-raciocinio]
```

Parte de um pedido gravado numa execução da cadeia (tarefa `t1` ou `t8`) e grava uma variante com o histórico alterado. A base pode ser da Chat Completions ou da Responses. Nada é enviado à API. A linha de comando lê o `config.json` e a pasta `tarefa/etapas/` da pasta da execução, que fica duas pastas acima do arquivo de tráfego.

A API é reconhecida pelo corpo do pedido: com `messages` em lista, a base é da Chat Completions; com `input` em lista, é da Responses. O `caminho` gravado no arquivo é conferido: o da Responses termina em `/responses` (a mesma regra do `reenviar.mjs`), e um arquivo em que o corpo e o caminho são de APIs diferentes é recusado.

Um ciclo entra na fronteira de um passo: a posição logo depois dos resultados da resposta do assistente que gravou `saida/passo-NN.txt`. Se o passo foi gravado mais de uma vez no histórico, vale a primeira gravação. O que entra depende do modo:

| Modo | O que é plantado em cada passo de `--ciclos` |
|---|---|
| `parada` | duas mensagens: uma do assistente só com texto, anunciando a próxima leitura e terminando em dois pontos, e a mensagem de continuar. É uma parada seguida de um empurrão |
| `narrado` | o mesmo texto de anúncio vai junto com a chamada da resposta seguinte do assistente. Não há parada nem mensagem de continuar: o modelo anunciou e fez |
| `continuar` | só a mensagem de continuar, sem o anúncio |

Os modos `narrado` e `continuar` são controles: separam o efeito do texto de anúncio do efeito da mensagem de continuar.

- O texto de anúncio é inventado e depende só do número do passo. O ciclo do passo 4 é o mesmo em qualquer lista de ciclos. Há oito textos padrão, usados dois passos seguidos cada um. `--anuncios` troca a lista por outra, de um arquivo JSON com uma lista de textos, em que `{n}` vira o número do passo e `{m}` o do passo seguinte.
- A mensagem de continuar é a da bancada, `Continue de onde parou até concluir a tarefa.`, ou o texto de `--empurrao`.
- `--empurrao-ultimo "<texto>"` muda só a última mensagem de continuar plantada, a do maior passo de `--ciclos`. As outras ficam com a mensagem da bancada ou com o texto de `--empurrao`. Serve para medir o efeito de uma frase diferente no empurrão mais recente, sem mexer nos anteriores. Vale nos modos `parada` e `continuar`. No modo `narrado` não há mensagem de continuar, e a opção é recusada como erro de uso.
- `--sistema-acrescentar "<texto>"` acrescenta um parágrafo ao fim da mensagem de sistema, que é a primeira do corpo, depois de uma linha em branco. Serve para medir o efeito de uma instrução a mais sem trocar o resto da mensagem. Vale em qualquer modo, com ou sem ciclos.
- Sem essas duas opções, nenhum byte do corpo gerado muda. Um teste guarda a soma sha256 de cinco corpos de referência, da Chat Completions.
- `--lastro 45000:8` vale só com base da Chat Completions. Ele troca o resultado das leituras dos 8 primeiros passos pelo mesmo arquivo com um anexo de até 45000 caracteres, como se a execução tivesse rodado com lastro (`tarefas/LEIA-ME-t1.md`). A tarefa é regenerada pela semente numa pasta temporária, e o arquivo regenerado tem de começar com o arquivo da execução.

### Base da Responses

Na Responses o histórico é a lista `input`, e uma resposta do modelo ocupa vários itens seguidos: o item de raciocínio (`reasoning`), a mensagem de texto, se houve, e as chamadas (`function_call`). Os resultados (`function_call_output`) vêm depois de todas as chamadas da resposta. A fronteira do passo é a posição logo depois do último resultado da resposta que gravou `saida/passo-NN.txt`.

Dois limites da fronteira:

- O `semear` supõe que as chamadas de uma resposta vêm seguidas. Se, na mesma resposta, houver um item de raciocínio ou de texto depois da chamada que grava o passo e antes de outra chamada, a fronteira cai dentro da resposta.
- Numa base em que a mesma resposta grava um passo e já lê o arquivo do passo seguinte, o ciclo entra depois das duas chamadas e dos dois resultados. O texto de anúncio fala em abrir um arquivo que o histórico já mostra aberto.

O que é plantado em cada passo de `--ciclos`:

| Modo | Itens que entram |
|---|---|
| `parada` | na fronteira, um item de mensagem do assistente com o texto de anúncio e, em seguida, um item de usuário com a mensagem de continuar |
| `narrado` | um item de mensagem do assistente com o texto de anúncio, dentro da resposta seguinte: depois do item de raciocínio dela, se houver, e antes das chamadas |
| `continuar` | na fronteira, só o item de usuário com a mensagem de continuar |

Os itens saem na forma em que o Pi 1.8.0 os manda:

```json
{ "type": "message", "role": "assistant", "content": [ { "type": "output_text", "text": "Passo 2 gravado. ...", "annotations": [] } ], "status": "completed", "id": "msg_pi_11" }
{ "role": "user", "content": [ { "type": "input_text", "text": "Continue de onde parou até concluir a tarefa." } ] }
```

O `id` da mensagem plantada segue a regra que o Pi usa para um texto do assistente que não traz o identificador da API: `msg_pi_<n>`, em que `n` é o número da mensagem na conversa. A conta começa em zero, pula a mensagem de sistema que abre a conversa e soma um para cada mensagem de usuário, cada resposta do assistente e cada resultado de ferramenta. As mensagens plantadas em passos anteriores entram na conta. No modo `narrado` o texto faz parte da resposta seguinte e leva o número dela.

Dois limites da conta, que não aparecem numa execução comum da cadeia. Duas respostas do assistente seguidas, sem resultado nem mensagem de usuário entre elas e sem item de raciocínio abrindo a segunda, contam como uma resposta só. E um `id` `msg_pi_<n>` que já esteja na base não é renumerado depois das inserções.

A mensagem plantada no modo `parada` não tem item de raciocínio antes dela: o conteúdo cifrado de um raciocínio só a API produz.

`--empurrao`, `--empurrao-ultimo`, `--anuncios` e `--sistema-acrescentar` valem com o mesmo sentido. O texto de sistema é o `content` do primeiro item do `input`. `--lastro` é recusado como erro de uso.

`--sem-raciocinio` tira do `input` todos os itens de tipo `reasoning` e não mexe em mais nada: os outros itens ficam iguais e na mesma ordem, e os campos `include`, `reasoning` e `store` do topo do corpo ficam como vieram. Serve para comparar o mesmo ponto da conversa com o raciocínio devolvido ao modelo e sem ele. A opção não leva valor e vale sozinha, sem `--ciclos`, ou junto com os ciclos; nesse caso os ciclos são plantados primeiro. Com base da Chat Completions ela é recusada como erro de uso.

Um exemplo com base da Responses, que gera os dois corpos de uma comparação:

```
node reenvio/semear.mjs --base ../execucoes/minha-execucao-responses/trafego/0040.json --saida ../casos/responses-semeado.json --ciclos 2,4,6
node reenvio/semear.mjs --base ../execucoes/minha-execucao-responses/trafego/0040.json --saida ../casos/responses-semeado-sem-raciocinio.json --ciclos 2,4,6 --sem-raciocinio
```

Os dois arquivos saem com `caminho` igual ao da base, e o `reenviar.mjs` manda cada um pela Responses.

### Erros e arquivo de saída

O que dá erro, sem gravar nada: tarefa que não é `t1` nem `t8`; pedido sem `messages` e sem `input` em lista, ou com os dois; corpo de uma API com caminho da outra; `--lastro` com base da Responses; `--sem-raciocinio` com base da Chat Completions; passo de `--ciclos` sem gravação no histórico; passo que é o último do corpo (o ciclo ficaria depois do ponto medido); mensagem ou item depois do passo que não é do assistente; no modo `narrado`, resposta seguinte sem chamada ou já com texto, ou uso de `--empurrao-ultimo`; com `--sistema-acrescentar`, primeira mensagem que não é de sistema ou cujo conteúdo não é um texto; com lastro, arquivo regenerado diferente do da execução ou leitura que não trouxe o arquivo inteiro.

O arquivo de saída tem `{ caminho, metodo, corpoPedido, semeado }`. `semeado` registra o que foi feito:

| Campo | O que traz |
|---|---|
| `base` | `{ execucao, trafego }`: o nome da pasta da execução e o do arquivo, sem o caminho até eles |
| `api` | `chat` ou `responses` |
| `ciclos`, `modo`, `empurrao`, `lastro` | as opções usadas |
| `empurraoUltimo`, `sistemaAcrescentar` | o texto de cada uma das duas opções, ou `null` quando ela não foi usada |
| `mensagensAntes`, `mensagensDepois` | tamanho do histórico antes e depois: mensagens na Chat Completions, itens do `input` na Responses |
| `itensAntes`, `itensDepois` | só na Responses: quantos itens o `input` tinha antes e quantos tem depois |
| `semRaciocinio`, `raciocinioTirados` | só na Responses: se a opção foi usada e quantos itens `reasoning` saíram |
| `leiturasComLastro`, `caracteresAcrescentados` | o que o lastro trocou |
| `plantados` | um item por ciclo: `passo`, `posicao` (índice no histórico de entrada) e `texto` do anúncio. Na Responses, também o `id` da mensagem de anúncio, ou `null` no modo `continuar` |
| `ultimaMensagem` | papel da última mensagem do corpo. Na Responses, o papel do último item ou, se ele não tem papel, o tipo dele |
| `bytes` | tamanho do corpo novo |

Pelo código: `semear({ corpo, tarefa, semente, passos, arquivosDaTarefa, ciclos, modo, empurrao, anuncios, lastro, empurraoUltimo, sistemaAcrescentar, semRaciocinio, noFim, caminho })` devolve `{ corpo, semeado }`, sem o campo `base`. `corpo` pode ser da Chat Completions ou da Responses. `arquivosDaTarefa` só é pedido com lastro: um objeto `{ "etapas/<nome>.txt": texto }` com os arquivos de passo da execução. `semRaciocinio` é `true` ou `false`. `caminho` é opcional: se vier, é conferido com a API do corpo. A entrada não é alterada. `noFim: true` aceita, nos modos `parada` e `continuar`, um ciclo num passo cuja gravação é a última coisa do corpo: o ciclo entra no fim, e o corpo passa a terminar na mensagem de continuar. Sem a opção, esse caso é erro. `idDeMensagemSemAssinatura(n)` devolve o `id` de uma mensagem plantada de número `n`. `ehRotaDaResponses(caminho)` diz se um caminho gravado é o da Responses; é a regra que o `semear.mjs` e o `reenviar.mjs` usam. `passosComFronteira(corpo, caminho)` devolve, em ordem, os passos cuja gravação já está no corpo, com o resultado dela: são os passos que podem receber um ciclo. Corpo que não é de cadeia dá lista vazia.

## neutralizar.mjs

```
node reenvio/neutralizar.mjs --entrada <arquivo.json> --saida <arquivo.json> --pasta-tarefa <pasta>
                             [--outra <de>=<para> ...] [--neutro <caminho>]
```

Um pedido gravado traz a pasta de trabalho do agente em cada chamada e em cada resultado. O `neutralizar.mjs` troca essa pasta por um caminho neutro (`C:/trabalho/tarefa`, ou o de `--neutro`) em todos os textos do corpo, em qualquer profundidade.

- A pasta é achada com barras normais, com barras invertidas e com barras invertidas dobradas (o caminho dentro de um texto JSON que está dentro de outro texto, como os argumentos das chamadas), e com a letra da unidade em maiúscula ou minúscula. O caminho novo sai com a mesma barra do caminho achado.
- `--outra <de>=<para>` troca outro caminho pelo texto dado, e pode se repetir. Serve para a pasta do pacote do agente, que aparece na mensagem de sistema do Pi: `--outra "<pasta do pacote>=<pacote-do-pi>"`.
- Um caminho que só começa igual (`.../tarefa2`) não é trocado.
- Nada além dos caminhos muda: mesma ordem de campos, mesmas mensagens, mesmos identificadores de chamada.

Depois da troca o corpo inteiro é conferido. Se sobrar caminho de máquina, nada é gravado e o erro lista cada lugar, com o índice da mensagem e os 40 caracteres de cada lado, para o caminho que faltou entrar em `--outra`. Conta como caminho de máquina: pasta de usuário do Windows com letra de unidade, a mesma pasta no formato do Git Bash, qualquer pasta `Users` seguida de um nome, a pasta de dados de aplicativos do Windows e pasta de usuário do Linux em `/home`.

O arquivo de saída tem `{ caminho, metodo, corpoPedido, neutralizado }`, com `neutralizado: { trocas, bytesAntes, bytesDepois }`. `trocas` traz um item por caminho, `{ para, vezes }`, com o texto que entrou e quantas vezes; o caminho de origem não é guardado. Se a entrada tinha `semeado`, ele vem junto, depois da mesma troca e da mesma conferência.

A conferência olha só caminhos. O resto do conteúdo de um pedido (mensagem de sistema, nomes de arquivos, textos da conversa) continua lá: revise antes de publicar um corpo que não veio das tarefas do kit.

Pelo código: `neutralizar({ corpo, pastaTarefa, outras, neutro })` devolve `{ corpo, neutralizado }` e lança `ErroDeSobra`, com a lista em `sobras`, se sobrar caminho. `outras` é uma lista de `{ de, para }`. `acharCaminhosDeMaquina(valor)` faz só a conferência.

## Casos

A pasta [`casos/`](casos/LEIA-ME.md) guarda corpos semeados e neutralizados, prontos para o `reenviar.mjs`, cada um com a medida que deu quando foi gravado.

## Arquivos

| Arquivo | O que faz |
|---|---|
| `reenviar.mjs` | `reenviar` e a linha de comando do reenvio |
| `tabela.mjs` | `juntarRodadas`, `compararPontos`, `paraMarkdown` e a linha de comando da tabela |
| `semear.mjs` | `semear`, `passosComFronteira`, `anuncioDoPasso`, `idDeMensagemSemAssinatura`, os textos padrão e a linha de comando |
| `neutralizar.mjs` | `neutralizar`, `acharCaminhosDeMaquina` e a linha de comando |
| `execucao-de-teste.mjs` | monta uma execução pequena da cadeia para os testes, na Chat Completions ou na Responses |
| `casos/` | casos prontos para reenviar |

## Testes

A partir da pasta `kit/`:

```
node --test reenvio
```

Os testes rodam contra o servidor falso, em `127.0.0.1`, ou sem rede, e gravam só em pastas temporárias do sistema.
