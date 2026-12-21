# Casos

Um caso é o corpo de um pedido pronto para ser reenviado: um ponto de uma conversa gravada, com ciclos plantados no histórico pelo `semear.mjs` e sem caminhos de máquina, tirados pelo `neutralizar.mjs`. Junto do corpo vai a medida que ele deu, para quem reenviar poder comparar com o que obtiver.

Com um caso, repetir uma medida não pede rodar a bancada antes: basta o arquivo e uma configuração do `reenviar.mjs`.

## Em um comando

A partir da pasta `kit/`, com a chave na variável `MARITACA_API_KEY`:

```
node reenvio/reenviar.mjs --config reenvio/casos/rodada.json
node reenvio/tabela.mjs ../execucoes/reenvios/casos --comparar p2-dezoito-ciclos,p2-sem-ciclos
```

O [`rodada.json`](rodada.json) reenvia 30 vezes cada um dos quatro casos do ponto P2, com o `S5` e esforço `high`. São 120 pedidos curtos, que custam alguns centavos de real. O resultado esperado, pelas medidas abaixo: nenhuma resposta sem chamada de ferramenta no caso sem paradas, perto de uma em cada cinco com oito paradas no histórico, perto de nove em cada dez com dezoito, e nenhuma quando as respostas de parada saem do histórico.

Para medir com o `S5-br-sp`, troque `"model": "S5"` por `"model": "S5-br-sp"` nos quatro pontos do arquivo. Para ensaiar sem gasto, use o servidor falso, como descrito em [`../LEIA-ME.md`](../LEIA-ME.md).

## Os casos e as medidas

Os dois pontos vêm de execuções do Pi limpo na cadeia de 30 passos, pela Chat Completions. O experimento, as condições e a leitura estão em [`resultados/volta-1/historico-semeado-resultado.md`](../../../resultados/volta-1/historico-semeado-resultado.md).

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

## Como os casos foram feitos

Com duas peças da pasta `reenvio/`, a partir da execução gravada pela bancada:

```
node reenvio/semear.mjs --base <execução>/trafego/0040.json --saida semeado.json --ciclos 2,4,6,8,10,12,14,16
node reenvio/neutralizar.mjs --entrada semeado.json --saida p2-oito-ciclos.json --pasta-tarefa <execução>/tarefa --outra "<pasta de instalação do Pi>=C:\pi"
```

O caso `p2-dezoito-so-continuar.json` usa `--modo continuar`. Os casos sem ciclos passam pelo `semear.mjs` sem `--ciclos`, o que não muda o corpo. Antes da troca de caminhos, cada corpo semeado é igual, byte a byte, ao que foi usado nas medidas do experimento.

O corpo é o que o Pi 1.8.0 mandou: a mensagem de sistema dele, as seis ferramentas do perfil limpo da bancada e a conversa da tarefa. Todo o conteúdo da tarefa é gerado pela bancada, e os textos das paradas foram escritos para o experimento. Nos dois casos do P1, a conversa traz também as frases que o modelo escreveu antes das chamadas na execução gravada.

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
