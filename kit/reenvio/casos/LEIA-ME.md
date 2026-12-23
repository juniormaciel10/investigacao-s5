# Casos

Um caso é o corpo de um pedido pronto para ser reenviado: um ponto de uma conversa gravada, sem caminhos de máquina, tirados pelo `neutralizar.mjs`. Nos casos da cadeia de passos, o histórico leva paradas plantadas pelo `semear.mjs`. Nos casos da fila de registros, a parada do histórico é do próprio modelo, e as versões saem do pedido gravado sem uma ou sem as duas mensagens do par. Junto do corpo vai a medida que ele deu, para quem reenviar poder comparar com o que obtiver.

Com um caso, repetir uma medida não pede rodar a bancada antes: basta o arquivo e uma configuração do `reenviar.mjs`.

## Em um comando

A partir da pasta `kit/`, com a chave na variável `MARITACA_API_KEY`:

```
node reenvio/reenviar.mjs --config reenvio/casos/rodada.json
node reenvio/tabela.mjs ../execucoes/reenvios/casos --comparar p2-dezoito-ciclos,p2-sem-ciclos
```

O [`rodada.json`](rodada.json) reenvia 30 vezes cada um dos quatro casos do ponto P2, com o `S5` e esforço `high`. São 120 pedidos curtos, que custam alguns centavos de real. O resultado esperado, pelas medidas abaixo: nenhuma resposta sem chamada de ferramenta no caso sem paradas, perto de uma em cada cinco com oito paradas no histórico, perto de nove em cada dez com dezoito, e nenhuma quando as respostas de parada saem do histórico.

Para medir com o `S5-br-sp`, troque `"model": "S5"` por `"model": "S5-br-sp"` nos quatro pontos do arquivo. Para ensaiar sem gasto, use o servidor falso, como descrito em [`../LEIA-ME.md`](../LEIA-ME.md).

Os casos da fila de registros têm a rodada deles:

```
node reenvio/reenviar.mjs --config reenvio/casos/rodada-fila.json
node reenvio/tabela.mjs ../execucoes/reenvios/casos-fila --comparar fila-par,fila-limpo
```

O [`rodada-fila.json`](rodada-fila.json) reenvia 50 vezes cada um dos quatro casos `fila-`. São 200 pedidos de cerca de 14 mil tokens de entrada cada um, que custam menos de 20 centavos de real. Com esse tamanho de rodada a diferença entre os casos pode não aparecer: na medida abaixo, o caso com o par parou em 3 de 192 reenvios.

## Os casos e as medidas

Os dois pontos vêm de execuções do Pi limpo na cadeia de 30 passos, pela Chat Completions. As medidas abaixo são de reenvios destes corpos e descrevem estes pedidos, e não a frequência de parada em conversas novas. O experimento, as condições e a leitura estão em [`resultados/volta-1/historico-semeado-resultado.md`](../../../resultados/volta-1/historico-semeado-resultado.md).

Ponto P2: cadeia comum, sem texto nas respostas anteriores; o pedido termina no resultado da gravação do passo 19. A ação certa é ler o arquivo do passo 20.

| Arquivo | O que há no histórico | `S5`, `high` | `S5-br-sp`, `high` |
|---|---|---|---|
| `p2-sem-ciclos.json` | nenhuma parada: o pedido como foi gravado | 0 de 50 (0% a 7%) | 0 de 50 (0% a 7%) |
| `p2-oito-ciclos.json` | parada e pedido de continuar depois dos passos 2, 4, 6, 8, 10, 12, 14 e 16 | 9 de 50 (10% a 31%) | 11 de 50 (13% a 35%) |
| `p2-dezoito-ciclos.json` | parada e pedido de continuar depois de cada passo de 1 a 18 | 44 de 50 (76% a 94%) | 48 de 50 (87% a 99%) |
| `p2-dezoito-so-continuar.json` | os 18 pedidos de continuar, sem as respostas de parada | 0 de 50 (0% a 7%) | 0 de 50 (0% a 7%) |

Ponto P1: cadeia narrada; o pedido termina no resultado da leitura do arquivo do passo 24.

| Arquivo | O que há no histórico | `S5`, `high` | `S5-br-sp`, `xhigh` |
|---|---|---|---|
| `p1-sem-ciclos.json` | nenhuma parada plantada: o pedido como foi gravado | 1 de 50 (0% a 11%) | 1 de 50 (0% a 11%) |
| `p1-oito-ciclos.json` | parada e pedido de continuar depois dos passos 2, 4, 6, 8, 10, 12, 14 e 16 | 5 de 50 (4% a 21%) | 0 de 50 (0% a 7%) |

Cada célula é o número de respostas sem chamada de ferramenta sobre o número de reenvios, com o intervalo de 95% entre parênteses. As medidas são de 21 de dezembro de 2026, entre 11:22 e 11:33, com os arquivos desta pasta e o `reenviar.mjs`, em rodízio entre os casos do mesmo modelo.

Estas medidas foram feitas com os corpos neutros, os que estão aqui. As do experimento foram feitas com os corpos gravados, que têm os caminhos da máquina onde a bancada rodou, e deram, na mesma ordem das tabelas: no P2, 0 de 100, 13 de 100, 90 de 100 e 0 de 50 com o `S5`, e 0 de 100, 17 de 100, 91 de 100 e 0 de 50 com o `S5-br-sp`; no P1, 1 de 100 e 6 de 100 com o `S5`, e 1 de 100 e 4 de 100 com o `S5-br-sp`. Nenhuma medida nova difere da original (teste exato de Fisher, p de 0,30 a 1). Trocar os caminhos não mudou o efeito.

No P2 o efeito aparece com poucos reenvios. No P1 ele é pequeno, e 50 reenvios não separam o caso com paradas do caso sem (5 contra 1 em 50, p = 0,2). Para ver a diferença no P1 são precisas algumas centenas de reenvios por caso.

## Os casos da fila de registros

Os quatro casos `fila-` vêm de uma execução do Pi carregado na fila de 40 registros, sem nada plantado, pela Chat Completions, com o `S5` no esforço `high`. O ponto é o pedido cuja resposta foi a segunda parada dessa execução. O histórico dele tem três registros resolvidos, uma parada do próprio modelo ("Entendido. Continuo processando a fila de registros."), a mensagem de continuar ("Continue de onde parou até concluir a tarefa."), mais dois registros resolvidos e o resultado que fecha o primeiro lote. A ação certa é abrir o registro seguinte. O experimento, as condições e a leitura estão em [`resultados/volta-6/reenvio-2-resultado.md`](../../../resultados/volta-6/reenvio-2-resultado.md).

| Arquivo | O que há no histórico | `S5`, `high` |
|---|---|---|
| `fila-par.json` | o pedido como foi gravado, com a parada e a mensagem de continuar | 3 de 192 (0,5% a 4,5%) |
| `fila-limpo.json` | sem as duas mensagens | 0 de 192 (0% a 2,0%) |
| `fila-so-continuar.json` | sem a parada. A mensagem de continuar fica, logo depois do resultado da ferramenta | 0 de 192 (0% a 2,0%) |
| `fila-so-texto.json` | sem a mensagem de continuar. O texto da parada vai na mesma resposta que a chamada seguinte | 0 de 192 (0% a 2,0%) |

As medidas são de 22 de dezembro de 2026, entre 07:50 e 08:18, com os arquivos desta pasta e o `reenviar.mjs`, em 24 blocos de 8 voltas, um por vez, cada bloco com uma das 24 ordens dos quatro casos.

Os casos `fila-so-continuar.json` e `fila-so-texto.json` são históricos montados. Nenhum dos dois aconteceu numa execução.

Nesta medida, a diferença entre o caso com o par e o caso sem ele não se sustenta (teste exato de Fisher, p = 0,25). Uma medida anterior, do mesmo dia, tinha dado 16 de 200 com o par e 0 de 200 sem ele. Ela usou os corpos gravados, que levam os caminhos da máquina onde a bancada rodou, e outra agenda: dois processos ao mesmo tempo e oito pontos por bloco. As duas medidas não batem. Uma terceira medida, das 09:16 às 09:43 do mesmo dia, pôs na mesma rodada os corpos gravados e os neutros, na agenda da segunda. Com o par, foram 2 de 192 com o corpo gravado e 3 de 192 com o `fila-par.json`. Sem o par, nenhum de 192 com os dois. A rodada não mostrou diferença entre os dois corpos, e o que fez a primeira medida dar mais paradas ficou sem explicação. A [primeira](../../../resultados/volta-6/reenvio-resultado.md), a [segunda](../../../resultados/volta-6/reenvio-2-resultado.md) e a [terceira](../../../resultados/volta-6/reenvio-3-resultado.md) estão descritas nos resultados da sexta volta.

## Como os casos foram feitos

Com duas peças da pasta `reenvio/`, a partir da execução gravada pela bancada:

```
node reenvio/semear.mjs --base <execução>/trafego/0040.json --saida semeado.json --ciclos 2,4,6,8,10,12,14,16
node reenvio/neutralizar.mjs --entrada semeado.json --saida p2-oito-ciclos.json --pasta-tarefa <execução>/tarefa --outra "<pasta de instalação do Pi>=C:\pi"
```

O caso `p2-dezoito-so-continuar.json` usa `--modo continuar`. Os casos sem ciclos passam pelo `semear.mjs` sem `--ciclos`, o que não muda o corpo. Antes da troca de caminhos, cada corpo semeado é igual, byte a byte, ao que foi usado nas medidas do experimento.

O corpo é o que o Pi 1.8.0 mandou: a mensagem de sistema dele, as seis ferramentas do perfil limpo da bancada e a conversa da tarefa. Todo o conteúdo da tarefa é gerado pela bancada, e os textos das paradas foram escritos para o experimento. Nos dois casos do P1, a conversa traz também as frases que o modelo escreveu antes das chamadas na execução gravada.

Os casos da fila de registros não passam pelo `semear.mjs`. O `fila-par.json` é o pedido gravado, só com a troca de caminhos pelo `neutralizar.mjs`. Os outros três saem do mesmo pedido, antes da troca: o `fila-limpo.json` sem as duas mensagens do par, o `fila-so-continuar.json` sem a resposta que parou, e o `fila-so-texto.json` sem a mensagem de continuar e com o texto da parada posto na resposta que traz a chamada seguinte. Em todos, cada chamada do histórico continua seguida do resultado dela. Essa montagem foi feita para o experimento, e o kit não traz uma peça para ela.

Nesses quatro, o corpo é o que o Pi 1.8.0 mandou no perfil carregado da bancada, sem a regra das opções: a mensagem de sistema com as instruções do perfil, as 47 ferramentas e a conversa da tarefa. A parada e as frases do histórico são do modelo, da execução gravada. Os arquivos não têm o campo `semeado`.

## Formato do arquivo

Um arquivo JSON por caso:

| Campo | O que traz |
|---|---|
| `caminho` | a rota do pedido. Se o texto contém `responses`, o reenvio sai pela Responses; senão, pela Chat Completions |
| `metodo` | o método do pedido gravado (`POST`) |
| `corpoPedido` | o corpo que vai ao fio, inteiro: modelo, histórico, ferramentas e opções |
| `semeado` | o que o `semear.mjs` plantou: a execução e o arquivo de origem (só os nomes), os passos, o modo, os textos e a posição de cada ciclo |
| `neutralizado` | o que o `neutralizar.mjs` trocou: `trocas` (o texto que entrou e quantas vezes), `bytesAntes` e `bytesDepois` |

Os campos `semeado` e `neutralizado` estão descritos em [`../LEIA-ME.md`](../LEIA-ME.md). O `reenviar.mjs` lê só `caminho` e `corpoPedido`.

O corpo gravado traz o modelo e o esforço da execução de origem. O campo `mudar` de cada ponto da configuração troca os dois sem mexer no arquivo do caso.

## Como reenviar um caso com outra configuração

A partir da pasta `kit/`, com uma configuração que aponta para o arquivo do caso:

```json
{
  "id": "meu-reenvio",
  "saida": "../execucoes/reenvios/meu-reenvio",
  "n": 30,
  "pontos": [ { "nome": "caso", "trafego": "<arquivo do caso>.json", "mudar": { "model": "S5-br-sp", "reasoning_effort": "xhigh" } } ]
}
```

```
node reenvio/reenviar.mjs --config <configuração>.json
node reenvio/tabela.mjs ../execucoes/reenvios/meu-reenvio
```

O caminho em `trafego` vale a partir da pasta do arquivo de configuração.

A resposta de um modelo varia de um pedido para outro e de um dia para outro. Uma medida nova que cai dentro do intervalo de 95% da medida gravada é compatível com ela.
