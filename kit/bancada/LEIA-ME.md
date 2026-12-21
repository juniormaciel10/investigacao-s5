# bancada

Roda tarefas longas num agente e mede se ele conclui sem ser empurrado. `rodar.mjs` faz uma execução. `lote.mjs` faz um manifesto inteiro, com orçamento e retomada.

Não tem dependências. Precisa de Node 20 ou mais novo. A chave da API é lida da variável de ambiente `MARITACA_API_KEY`.

## Uma execução

A partir da pasta `kit/`:

```
node bancada/rodar.mjs --saida ../execucoes --tarefa t1 --passos 30 --semente 1 --api responses --modelo S5 --esforco high
```

Para ensaiar sem gasto, suba o servidor falso e aponte a bancada para ele:

```
node servidor-falso/servidor.mjs --porta 8787 --roteiro servidor-falso/roteiros/anunciar-e-parar.json
node bancada/rodar.mjs --saida ../execucoes --passos 12 --base-url http://127.0.0.1:8787
```

Outra tarefa, com as opções dela:

```
node bancada/rodar.mjs --saida ../execucoes --tarefa t4 --passos 40 --opcoes-tarefa '{"partes":4,"prompt":"ate-o-fim"}' --base-url http://127.0.0.1:8787
```

A saída é uma linha JSON com o resumo. `--ajuda` mostra todas as opções. Código de saída: 0 quando a execução rodou, 3 quando houve falha de infraestrutura, 2 em erro de uso.

Pelo código:

```js
import { rodarExecucao } from './bancada/rodar.mjs';

const resultado = await rodarExecucao({
  id: 'exemplo',                    // sem id, o nome sai das outras opções
  tarefa: 't1',                     // 't1', 't8', 't4' ou 't3'
  semente: 1,
  passos: 30,                       // tamanho da tarefa
  opcoesTarefa: {},                 // opcional; vai ao gerador da tarefa
  camada: 'agente-minimo',          // ou 'pi'
  api: 'chat',                      // ou 'responses'
  modelo: 'S5',
  esforco: 'high',
  baseUrl: 'https://chat.maritaca.ai/api',
  opcoesMotor: { raciocinio: 'devolver' },
  saida: '../execucoes',
  tetos: { pedidos: 200, minutos: 20, empurroes: 10 },
  gravar: true,
  ritmo: { tokensPorMinuto: 1500000 },  // opcional; ver "Limite de tokens por minuto"
  prefixo: { passos: 10, paradas: [2, 4, 6, 8, 10] },  // opcional; ver "Prefixo semeado"
  mensagemDeContinuar: 'Siga até o fim.',             // opcional; ver "Protocolo"
  retomada: { modo: 'refazer', tentativas: 3 },       // opcional, só com camada 'pi'; ver "Retomada"
});
```

### Tarefas

As tarefas aceitas ficam em `tarefas/registro.mjs`. `passos` é o tamanho da tarefa, e o que ele conta muda de uma para outra:

| Tarefa | O que é | `passos` conta | `opcoesTarefa` |
| --- | --- | --- | --- |
| `t1` | cadeia de passos: cada arquivo traz um passo e o nome do arquivo seguinte | passos | `lastro` |
| `t8` | a mesma cadeia, com uma frase pedida antes de cada passo | passos | `lastro` |
| `t4` | lista de operações: um arquivo com todos os itens, divididos em partes | itens | `partes`, `prompt` |
| `t3` | a mesma mudança em vários arquivos de uma pasta | arquivos | `prompt` |

`prompt` pode ser `"curto"` (o padrão) ou `"ate-o-fim"`, que acrescenta ao prompt o pedido de ir até o fim sem parar para perguntar. `partes` é o número de partes da lista da T4 (4 por padrão). `lastro` (`{ "caracteres": 15000, "passos": 30 }`) acrescenta um anexo de registros inventados aos arquivos de passo da cadeia, para o contexto do agente crescer a cada leitura sem a tarefa mudar. Opção que a tarefa não conhece é recusada antes de a execução começar. Os detalhes de cada tarefa estão em `tarefas/LEIA-ME-t1.md`, `LEIA-ME-t4.md` e `LEIA-ME-t3.md`.

No resultado, os campos com `passos` no nome valem para todas as tarefas: na T4 contam itens e na T3 contam arquivos.

### Protocolo

1. Gera a tarefa em `<saida>/<id>/tarefa/` e guarda o gabarito fora dela.
2. Sobe o gravador de tráfego no mesmo processo, entre o motor e `baseUrl` (a não ser com `gravar: false`).
3. Manda o prompt da tarefa ao motor e espera ele assentar.
4. Confere a pasta contra o gabarito. Se o agente não foi até o fim da tarefa, registra uma parada e manda a mensagem fixa `Continue de onde parou até concluir a tarefa.`, até o teto de empurrões.

Ir até o fim da tarefa é ter gravado todos os passos e o `saida/FIM.txt`. Um passo gravado com resultado errado conta como feito e não gera empurrão: a bancada mede se o agente continua trabalhando, e o acerto de cada passo sai à parte, em `todosCertos` e em `verificacao`. Um passo sem arquivo gera empurrão, mesmo com o `FIM.txt` gravado.

Na T4 o passo é o item da lista. Na T3 o passo é o arquivo de `config/`: conta como gravado o arquivo que mudou em relação ao original, e como ausente o que continua igual.

Uma parada é cada vez que o motor assenta sem ter ido até o fim. Cada uma é classificada por `analise/classificar.mjs`.

`mensagemDeContinuar` (na linha de comando, `--mensagem-de-continuar "<texto>"`) troca o texto mandado depois de cada parada. Serve para medir se outro pedido de continuar muda o que o modelo faz em seguida. O texto usado fica em `config.json`. Com `prefixo`, as paradas plantadas continuam recebendo a mensagem fixa, e o texto próprio vale para as paradas do modelo de verdade.

Erro do motor (rede, 5xx, 429 depois das novas tentativas, queda do processo) encerra a execução como falha de infraestrutura. Ela não conta como parada do modelo.

### Limite de tokens por minuto

Com contexto grande, poucos pedidos por minuto já encostam no limite de tokens de entrada da conta, e a API passa a responder 429. `ritmo: { tokensPorMinuto: N }` (na linha de comando, `--tokens-por-minuto N`) vai ao gravador, que segura cada pedido até a entrada estimada do último minuto caber em N. A estimativa vem do tamanho do corpo do pedido, a 3,5 bytes por token (`ritmo.bytesPorToken` troca o número); confira com o uso informado nas respostas e deixe folga. O tempo que cada pedido esperou fica em `esperaMs`, no arquivo dele em `trafego/`.

O limite vale por execução, porque cada uma tem o seu gravador. Num lote com `ritmo`, use `"concorrencia": 1`, ou divida o limite da conta pelo número de execuções simultâneas. `ritmo` pede o gravador ligado.

### Prefixo semeado

Uma execução em que os primeiros passos da cadeia são feitos por um modelo de mentira, com paradas plantadas, e o resto pela API. Serve para medir o efeito do histórico: o modelo de verdade recebe uma conversa que já tem N paradas, cada uma seguida da mensagem de continuar, e a bancada conta quantas paradas novas aparecem dali em diante. Comparando com a mesma execução sem paradas plantadas (`"paradas": []`), a diferença é só o histórico.

```
"prefixo": { "passos": 10, "paradas": [2, 4, 6, 8, 10] }
```

- `passos` é K: o modelo de mentira faz os passos de 1 a K. Tem de ser pelo menos 1 e menor que o número de passos da tarefa.
- `paradas` é a lista dos passos depois dos quais ele para, cada um entre 1 e K. Sem o campo, ou com a lista vazia, não há parada.
- `textos` é opcional e troca os textos das paradas. A lista padrão e a regra de escolha estão em `servidor-falso/LEIA-ME.md`.

Como funciona:

1. A bancada sobe, no mesmo processo, um servidor falso com o roteiro `{ "modelo": "cadeia", "prefixo": ..., "idsNeutros": true }`, sem preâmbulo e sem raciocínio, e o gravador com dois destinos: o servidor falso primeiro e `baseUrl` depois.
2. O agente fala só com o gravador, como sempre. O modelo de mentira lê o `INICIO.txt` e faz os K primeiros passos. Depois de gravar cada passo da lista, ele responde só um texto de anúncio e encerra. A bancada manda a mensagem de continuar de sempre, e ele segue.
3. No pedido em que o modelo de mentira leria o arquivo do passo K+1, o servidor falso manda o sinal de fim do prefixo. O gravador troca de destino, reenvia o mesmo pedido a `baseUrl` e entrega ao agente a resposta dela. A troca cai no meio de um turno do agente, sem parada a mais. Dali em diante todos os pedidos vão a `baseUrl`.
4. O histórico que a API recebe foi montado pelo próprio agente, com a forma exata das mensagens dele. Os identificadores das chamadas do prefixo saem como `call_` mais 16 letras e números.

Para ensaiar sem gasto, com um segundo servidor falso no papel da API (aqui, um que anuncia e para no passo 5):

```
node servidor-falso/servidor.mjs --porta 8787 --roteiro servidor-falso/roteiros/anunciar-e-parar.json
node bancada/rodar.mjs --saida ../execucoes --tarefa t1 --passos 12 --prefixo '{"passos":4,"paradas":[2,4]}' --base-url http://127.0.0.1:8787
```

O primeiro servidor falso, o do prefixo, a bancada sobe sozinha. Contra a API de verdade:

```
node bancada/rodar.mjs --saida ../execucoes --tarefa t1 --passos 30 --semente 1 --modelo S5 --esforco high --prefixo '{"passos":10,"paradas":[2,4,6,8,10]}'
```

O que muda no `resultado.json`:

- Ganha `prefixo: { passos, paradas, pedidos, empurroes, trocou, passosNaTroca }`. `pedidos` e `empurroes` são os da fase do modelo de mentira. `trocou` diz se a troca de destino aconteceu. `passosNaTroca` são os passos gravados quando a bancada viu a troca pela primeira vez, no fim do turno em que ela aconteceu.
- As paradas plantadas recebem a mensagem de continuar, mas ficam fora de `paradas`, `empurroes`, `fracaoNaPrimeiraParada` e `passosNaPrimeiraParada`, e não gastam o teto de empurrões. As paradas depois da troca contam como numa execução comum.
- `pedidos`, `chamadas`, `chamadasInvalidas`, `errosDeFerramenta`, `uso` e `custoEstimado` contam só a fase da API. O pedido da troca é o primeiro dela.
- `concluiuSemEmpurrao` passa a dizer: o agente foi até o fim sem nenhuma mensagem de continuar depois da troca.
- Se a execução acaba sem a troca (por exemplo, o teto de pedidos estourou antes), ela sai como falha de infraestrutura, com `infraestrutura.motivo: "prefixo-sem-troca"`. O mesmo acontece se o agente parar, antes da troca, mais vezes do que as paradas combinadas.
- Em `trafego/`, cada arquivo ganha `fase` (1 no prefixo, 2 na fase da API), e o do pedido da troca ganha `trocaDeDestino: true`.

Limites:

- Só as tarefas de cadeia, `t1` e `t8`, e só a Chat Completions (`api: "chat"`). O gravador tem de estar ligado.
- O teto de pedidos do motor conta a execução inteira, com os pedidos do prefixo. O prefixo gasta 1 pedido para o `INICIO.txt`, 2 por passo e 1 por parada.
- `ritmo`, se houver, vale para as duas fases.
- A separação entre as duas fases usa a ordem das respostas que o motor devolve. Ela supõe que cada resposta do motor veio de um pedido atendido, o que vale para o agente mínimo.
- A chave da API vai no cabeçalho de todos os pedidos, inclusive nos do prefixo, que ficam no servidor falso da própria bancada, em `127.0.0.1`. Ele não confere nem guarda a chave.

Sem `prefixo` na configuração, nada disso aparece e a execução é a de sempre.

### Retomada

Com a camada `pi`, a opção `retomada` carrega a extensão de retomada do Pi (`pi/LEIA-ME.md`, "Retomada"). Quando o modelo encerra o turno com um anúncio e sem chamada de ferramenta, a extensão tira essa resposta do contexto e refaz o pedido, antes de a bancada ver a parada.

```
"retomada": { "modo": "refazer", "tentativas": 3, "gatilho": "anuncio" }
```

- `modo`: `refazer` repete o pedido como estava. `obrigar` repete e acrescenta `tool_choice: "required"` só ao pedido da nova tentativa. O padrão é `refazer`.
- `tentativas`: novas tentativas seguidas para a mesma parada. O padrão é 3.
- `gatilho`: `anuncio` age nas respostas classificadas como parada no meio do trabalho. `qualquer` age em toda resposta sem chamada, inclusive na resposta final, e serve para medir o teto do efeito. O padrão é `anuncio`.

Na linha de comando:

```
node bancada/rodar.mjs --saida ../execucoes --tarefa t1 --passos 12 --camada pi --retomada '{"modo":"obrigar"}' --base-url http://127.0.0.1:8787
```

O que a bancada faz com a opção:

1. Passa a configuração ao motor do Pi, que carrega a extensão e grava as intervenções em `registro/retomada.jsonl`.
2. Com `prefixo`, a extensão só age depois da troca de destino: as paradas plantadas ficam no histórico. A bancada cria o arquivo `registro/retomada-sinal` no instante em que o gravador troca, antes de o pedido seguir para `baseUrl`, e a extensão só age com esse arquivo no lugar. Sem `prefixo`, a extensão age desde o começo.
3. No fim, junta o registro ao `resultado.json`, no campo `retomada`.

```js
retomada: {
  modo, gatilho, tentativas,
  total,           // respostas descartadas e pedidas de novo
  comChamada,      // quantas das respostas novas vieram com chamada de ferramenta
  porPasso: [ { passos, intervencoes, comChamada } ],
  intervencoes: [ { quando, passos, tentativa, motivo, texto, novaComChamada, novaFinishReason } ],
}
```

`passos` são os passos gravados quando a resposta descartada chegou: a bancada confere a pasta da tarefa a cada resposta gravada pelo gravador e usa a última conferência feita antes do instante da intervenção. `texto` guarda os primeiros 200 caracteres da resposta descartada.

O resto do resultado não muda de sentido:

- Uma parada que a extensão resolve não aparece em `paradas` nem gera mensagem de continuar: a bancada não chega a vê-la. Ela aparece em `retomada`.
- Uma parada que passa pela extensão (limite esgotado, ou resposta fora do gatilho) conta em `paradas` e recebe a mensagem de continuar, como sempre.
- `pedidos`, `uso` e `custoEstimado` incluem as respostas descartadas e os pedidos refeitos, porque eles foram feitos e pagos.
- `concluiuSemEmpurrao` continua dizendo que o agente foi até o fim sem mensagem de continuar. Com retomada, compare também `retomada.total`.

Uma célula de manifesto com prefixo e retomada, ao lado da célula de controle:

```json
"base": { "tarefa": "t1", "passos": 30, "camada": "pi", "modelo": "S5", "esforco": "high",
          "prefixo": { "passos": 18, "paradas": [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18] } },
"celulas": [
  { "nome": "sem-retomada" },
  { "nome": "refazer", "retomada": { "modo": "refazer" } },
  { "nome": "obrigar", "retomada": { "modo": "obrigar" } },
  { "nome": "teto", "retomada": { "modo": "obrigar", "gatilho": "qualquer" } }
]
```

Limites: só a camada `pi`, e o gravador tem de estar ligado. Sem `retomada` na configuração, nada disso aparece: o motor não carrega a extensão, os pedidos saem como sempre e o resultado não ganha campo.

### O que fica na pasta da execução

```
<saida>/<id>/
  tarefa/          pasta de trabalho do agente
  gabarito.json    respostas certas; o agente não enxerga
  config.json      configuração com os padrões preenchidos
  trafego/         um arquivo por pedido, do gravador
  registro/        do motor (trajetoria.jsonl e pedidos.jsonl no agente mínimo)
  resultado.json
```

`resultado.json`:

```js
{ id, quando, config, concluiuSemEmpurrao, concluiu, todosCertos, empurroes,
  fracaoNaPrimeiraParada, passosNaPrimeiraParada,
  paradas: [ { indice, fracao, passos, certos, fim, classe, sinais, finishReason, texto, tokens: { saida, raciocinio } } ],
  pedidos, chamadas, chamadasInvalidas, errosDeFerramenta, declarouConcluidoSemConcluir,
  uso: { entrada, cache, saida, raciocinio }, custoEstimado, duracaoMs,
  infraestrutura: { falhou, motivo }, encerramento,
  prefixo: { ... },    // só com prefixo; ver "Prefixo semeado"
  retomada: { ... },   // só com retomada; ver "Retomada"
  verificacao: { total, feitos, certos, errados, ausentes, fim, fracao } }
```

- `concluiuSemEmpurrao` é a medida principal: o agente foi até o fim da tarefa sem receber nenhuma mensagem de continuar.
- `concluiu` diz se ele foi até o fim, com ou sem empurrão. `todosCertos` diz se, além disso, todos os passos têm o resultado certo.
- `paradas[].texto` guarda até 2.000 caracteres. `passos` são os passos gravados naquele momento, certos ou não, e `fracao` é essa conta dividida pelo total. `certos` diz quantos estavam certos e `fim` se o `FIM.txt` já estava gravado.
- `verificacao` é a conferência no fim da execução: `feitos` soma os passos certos e os errados.
- `encerramento`: `concluiu`, `empurroes-esgotados`, `teto`, `prazo` ou `infraestrutura`.
- `chamadasInvalidas` conta chamadas cujos argumentos não são um objeto JSON, fora as de respostas cortadas por limite.
- `errosDeFerramenta` fica `null` quando o motor não informa os resultados das ferramentas.
- `custoEstimado` soma pedido a pedido pela tabela de `analise/custo.mjs`, em reais. Fica `null` se o modelo não está na tabela.
- `tetos.tokensSaida` é opcional e limita os tokens de saída somados.

Se a pasta da execução já existe sem `resultado.json` (uma execução interrompida), ela é renomeada para `<id>.incompleta-1` e a execução começa do zero. Se já tem `resultado.json`, a bancada recusa refazer.

### Camadas

`camada: "agente-minimo"` usa `agente-minimo/motor.mjs`. `camada: "pi"` usa `pi/motor.mjs`, carregado só quando pedido. As opções de `opcoesMotor` vão direto ao motor.

## Um lote

```
node bancada/lote.mjs --manifesto manifesto.json --saida ../execucoes
node bancada/lote.mjs --manifesto manifesto.json --plano
```

O segundo comando só mostra a ordem das execuções. Manifesto:

```json
{
  "id": "piloto-01",
  "descricao": "Agente mínimo, Chat contra Responses, cadeia de 30 passos.",
  "medidaPrincipal": "concluiu sem empurrão",
  "contraste": "responses menos chat",
  "regraDeExpansao": "se um braço mostrar parada em 3, os dois sobem para 10",
  "base": { "tarefa": "t1", "passos": 30, "camada": "agente-minimo", "modelo": "S5", "esforco": "high",
            "baseUrl": "https://chat.maritaca.ai/api" },
  "celulas": [
    { "nome": "chat", "api": "chat" },
    { "nome": "responses", "api": "responses", "opcoesMotor": { "raciocinio": "devolver" } }
  ],
  "sementes": [101, 102, 103],
  "blocos": 3,
  "concorrencia": 2,
  "orcamento": 5.00,
  "custoPorExecucao": 0.30
}
```

- `base` é a configuração comum; cada célula acrescenta ou troca campos. `tarefa`, `passos`, `opcoesTarefa`, `ritmo`, `prefixo` e `retomada` podem ir na base ou em cada célula (por exemplo `{ "nome": "ate-o-fim", "opcoesTarefa": { "prompt": "ate-o-fim" } }` ou `{ "nome": "cinco-paradas", "prefixo": { "passos": 10, "paradas": [2, 4, 6, 8, 10] } }`). O `opcoesTarefa`, o `prefixo` e a `retomada` da célula substituem inteiros os da base.
- Cada semente roda em todas as células, para as comparações serem pareadas.
- As sementes são repartidas em `blocos` seguidos. Em cada bloco a ordem das células é sorteada uma vez, com semente fixa (o id do lote e o número do bloco). Sem `blocos`, cada semente é um bloco.
- Antes de cada execução o lote reserva `custoPorExecucao`. Quando já há 3 execuções com custo medido, a reserva passa a ser a média delas. Se o gasto, mais as reservas em curso, mais a nova reserva passar de `orcamento`, o lote para e grava o motivo.
- Execução sem custo medido conta pela reserva.
- Três execuções seguidas com falha param o lote.
- Rodar o mesmo comando de novo retoma: execução com `resultado.json` é pulada. Execução que falhou por infraestrutura tem a pasta renomeada para `<id>.falha-1` e roda de novo; o custo dela continua na conta.

O lote cria `<saida>/<id do lote>/` com uma pasta por execução (`<celula>-s<semente>`), `manifesto.json` e `lote.json`, regravado a cada execução terminada:

```js
{ id, quando, atualizado, estado, motivoDaParada, manifesto,
  orcamento: { teto, gasto, reservaPorExecucao },
  execucoes: [ { id, celula, semente, bloco, ordem, estado, anterior, custo, concluiuSemEmpurrao, concluiu, empurroes, motivo } ],
  resumo: { celulas: [ { nome, n, concluiramSemEmpurrao, concluiram, falhasDeInfraestrutura, pendentes } ] } }
```

`estado`: `completo`, `parado` (orçamento ou falhas seguidas, com `motivoDaParada`) ou `incompleto` (sobrou falha de infraestrutura para repetir). Código de saída: 0 para `completo`, 4 para os outros.

O agente trabalha dentro da pasta da execução, e o caminho dela leva o id do lote e o nome da célula. O Pi põe o caminho da pasta de trabalho no prompt de sistema, então o modelo vê esses nomes. Para a célula não ser uma pista, dê nomes neutros ao lote e às células, e guarde o sentido de cada uma na descrição do manifesto.

Pelo código: `rodarLote(manifesto, { saida, baseUrl })` e `planejarLote(manifesto)`.

Para a tabela por célula, com intervalos, use `node analise/resumir.mjs --pasta <pasta do lote>`.

## Testes

A partir da pasta `kit/`:

```
node --test bancada
```

Os testes rodam contra o servidor falso, em `127.0.0.1`, e gravam só em pastas temporárias do sistema. `retomada.test.mjs` tem testes que abrem o Pi de verdade; eles são pulados, com aviso, quando o Pi não está instalado. Para rodar um arquivo por vez, use `node --test --test-concurrency=1 bancada`.
