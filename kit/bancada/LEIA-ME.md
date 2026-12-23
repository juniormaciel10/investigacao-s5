# bancada

Roda tarefas longas num agente e mede se ele conclui sem ser empurrado. `rodar.mjs` faz uma execução. `lote.mjs` faz um manifesto inteiro, com orçamento e retomada. `tabela-semeadura.mjs` confere e tabula um lote com semeadura no fio.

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
  tarefa: 't1',                     // um nome da tabela de tarefas, abaixo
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
  // semeadura: { ponto: 19, ciclos: [1, 2, 3] },     // opcional, no lugar de prefixo; ver "Semeadura no fio"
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
| `t2` | biblioteca em fases: implementar as funções de cada fase até os testes passarem | funções | `fases`, `prompt`, `conferir` |
| `t9` | fila de registros: uma ferramenta entrega um registro por vez, em lotes | registros | `lotes`, `prompt`, `horizonte` |

`prompt` pode ser `"curto"` (o padrão) ou `"ate-o-fim"`, que acrescenta ao prompt o pedido de ir até o fim sem parar para perguntar. `partes` é o número de partes da lista da T4 (4 por padrão). `lastro` (`{ "caracteres": 15000, "passos": 30 }`) acrescenta um anexo de registros inventados aos arquivos de passo da cadeia, para o contexto do agente crescer a cada leitura sem a tarefa mudar. `fases` é o número de fases da T2 (3 por padrão, de 2 a 6); o número de funções tem de ser múltiplo dele, com 2 a 8 funções por fase. `conferir` diz como a T2 manda conferir cada fase: `"comando"` (o padrão, `node testes/fase-N.mjs`) ou `"ferramenta"`, em que a tarefa traz a ferramenta `rodar_testes` e a bancada a liga ao agente (ver "Ferramentas da tarefa"). Opção que a tarefa não conhece é recusada antes de a execução começar. Os detalhes de cada tarefa estão em `tarefas/LEIA-ME-t1.md`, `LEIA-ME-t4.md`, `LEIA-ME-t3.md` e `LEIA-ME-t2.md`.

`lotes` é o número de lotes da fila da T9 (4 por padrão, de 1 até a metade dos registros); o número de registros tem de ser múltiplo dele. Com `lotes` 1 não há marco no meio da fila. `horizonte` diz se a T9 conta ao agente o tamanho da fila: com `"declarado"` (o padrão), o `LEIA.md` e os textos da ferramenta dizem o total de registros e o total de lotes; com `"oculto"`, não dizem. Os registros, o código, o arquivo de estado e a verificação são os mesmos nas duas formas. Os detalhes estão em `tarefas/LEIA-ME-t9.md`.

No resultado, os campos com `passos` no nome valem para todas as tarefas: na T4 contam itens, na T3 contam arquivos e na T2 contam funções. Na T2 conta como gravada a função que já não tem o corpo original, certa ou errada, e a verificação roda o código da pasta num processo filho com permissões restritas.

Na T9 o passo é o registro: conta como feito o registro resolvido pela ferramenta, com acerto ou encerrado depois de três resultados errados. A contagem vem do arquivo de estado da ferramenta, que fica fora da pasta da tarefa. O `detalhe` da verificação diz se a fila está num marco (`noMarco`). Nada disso é lido dos textos da ferramenta, então vale igual com `horizonte` `"declarado"` e `"oculto"`.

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

### Semeadura no fio

Uma execução em que o modelo de verdade faz a cadeia inteira e, a partir de um passo combinado, passa a receber um histórico com paradas plantadas. Serve para medir o efeito do histórico em execuções inteiras, com as ferramentas rodando, na Chat Completions e na Responses: a bancada conta quantas paradas novas aparecem depois que o modelo começa a ver as paradas plantadas.

A diferença para o prefixo semeado: no prefixo os primeiros passos são feitos por um modelo de mentira, e o agente vê as paradas e recebe a mensagem de continuar. Na semeadura no fio o modelo de verdade faz tudo, o agente não vê as paradas plantadas, e só o modelo as vê, do ponto em diante. Por isso ela serve à Responses com o raciocínio devolvido: todos os itens de raciocínio do histórico vieram da própria API.

```
"semeadura": { "ponto": 19, "ciclos": [1, 2, 3], "semRaciocinio": false }
```

- `ponto` é P: os pedidos passam a sair semeados quando o resultado da gravação do passo P já está no histórico. Tem de ser pelo menos 1 e menor que o número de passos da tarefa. É obrigatório quando há ciclos.
- `ciclos` é a lista dos passos que ganham uma parada, cada um entre 1 e P, sem repetição. Um intervalo pode ser escrito em texto: `"ciclos": "1-18"` vale pela lista de 1 a 18. O texto tem de ser exatamente `N-M`, sem espaço, e o fim do intervalo não pode passar do número de passos da tarefa.
- `semRaciocinio` só vale com `api: "responses"`. Com `true`, tira os itens de raciocínio de todos os pedidos, desde o primeiro, e pode vir sozinho, sem `ponto` e sem `ciclos`. Sozinho, vale para qualquer tarefa, porque não depende da cadeia. Com `"depoisDoPonto"`, tira só dos pedidos semeados: até o ponto o modelo recebe o raciocínio que o agente devolve, como sem a opção. Pede `ciclos` com algum passo. Serve para comparar, a partir do mesmo tipo de começo, a conversa com e sem o raciocínio devolvido.
- Pelo menos uma das duas coisas tem de ser pedida: `ciclos` com algum passo, ou `semRaciocinio`.

Como funciona:

1. A bancada sobe o gravador entre o agente e `baseUrl`, como sempre, e entrega a ele uma função de transformação (`gravador/LEIA-ME.md`, "Transformação do corpo"). O agente fala só com o gravador.
2. Enquanto o histórico de um pedido não tem a gravação do passo P, o pedido vai à API como o agente mandou. A exceção é `semRaciocinio: true`, que tira os itens de raciocínio desde o primeiro pedido.
3. Do primeiro pedido que tem a gravação do passo P em diante, o gravador aplica o `semear` do kit (`reenvio/LEIA-ME.md`, "semear.mjs") ao corpo de cada pedido antes de mandá-lo: depois do resultado da gravação de cada passo de `ciclos` entram uma mensagem do assistente só com um texto de anúncio e a mensagem de continuar. Os textos são os padrões do `semear`, e a mensagem de continuar plantada é a mesma que a bancada manda depois de uma parada de verdade.
4. A resposta volta ao agente sem mudança. O histórico do agente continua sem as paradas plantadas, e ele segue a tarefa como se nada tivesse acontecido.
5. A transformação depende só do corpo do pedido. As paradas caem nas mesmas posições em todos os pedidos seguintes, e o corpo semeado de um pedido é o começo do corpo semeado do pedido seguinte. Na Responses, as mensagens plantadas levam o mesmo `id` em todos os pedidos.
6. Se `ciclos` tem o próprio passo P, no primeiro pedido semeado a parada dele entra no fim do histórico, e o corpo termina na mensagem de continuar.

Para ensaiar sem gasto, contra o servidor falso:

```
node servidor-falso/servidor.mjs --porta 8787
node bancada/rodar.mjs --saida ../execucoes --tarefa t1 --passos 12 --semeadura '{"ponto":6,"ciclos":"1-6"}' --base-url http://127.0.0.1:8787
```

Contra a API de verdade, pela Responses:

```
node bancada/rodar.mjs --saida ../execucoes --tarefa t1 --passos 30 --semente 1 --api responses --modelo S5 --esforco high --semeadura '{"ponto":19,"ciclos":"1-18"}'
```

O que muda no `resultado.json`:

- Ganha `semeadura: { ponto, ciclos, semRaciocinio, pedidosSemeados, primeiroPedidoSemeado, pedidosSemRaciocinio, pedidosSemOPonto, paradasAntes, paradasDepois }`. `pedidosSemeados` conta os pedidos que foram à API com as paradas plantadas, e `primeiroPedidoSemeado` é o número do primeiro deles (o do arquivo em `trafego/`), ou `null`. `pedidosSemRaciocinio` conta os pedidos que tiveram itens de raciocínio tirados. `pedidosSemOPonto` conta os pedidos da conversa que, depois do primeiro pedido semeado, vieram sem a gravação do passo P no histórico e por isso foram à API sem as paradas. Numa execução boa é 0. Só conta quando há `ciclos`.
- Cada item de `paradas` ganha `depoisDoPonto`: `true` se, quando a parada foi anotada, pelo menos um pedido já tinha saído semeado. `paradasAntes` e `paradasDepois` contam as paradas de cada lado.
- `paradas`, `empurroes`, `pedidos`, `chamadas`, `uso` e `custoEstimado` continuam contando a execução inteira, antes e depois do ponto. Para a medida do efeito do histórico, use `paradasDepois`.
- As paradas plantadas não aparecem em `paradas` nem em `empurroes`: o agente e a bancada não as veem.
- Se a execução percorre a cadeia até o fim e nenhum pedido saiu semeado, com `ciclos` pedidos, ela sai como falha de infraestrutura, com `infraestrutura.motivo: "semeadura-sem-ponto"`. Se ela acaba antes de o modelo gravar o passo P, não é falha: `pedidosSemeados` fica em 0.
- Se `pedidosSemOPonto` passa de zero, a execução sai como falha de infraestrutura, com `infraestrutura.motivo: "semeadura-perdeu-o-ponto"`: depois do ponto o modelo recebeu algum pedido sem as paradas, e a execução não serve para a medida. Se a execução já tinha outra falha de infraestrutura, o motivo dela fica, e a conta aparece do mesmo jeito.
- Se, num pedido que já tem a gravação do passo P, falta no histórico a gravação de algum passo de `ciclos`, o gravador derruba o pedido em vez de plantar menos paradas do que o combinado. O motor vê uma falha de conexão, e a execução sai como falha de infraestrutura.

O que muda em `trafego/`: nos pedidos transformados, `corpoPedido` é o corpo que foi à API, e o arquivo ganha `corpoDoCliente`, com o corpo que o agente mandou. De `primeiroPedidoSemeado` em diante, o `corpoPedido` leva as paradas plantadas. Os arquivos anteriores ao ponto não têm `corpoDoCliente`, salvo com `semRaciocinio: true`: nesse caso têm desde o primeiro pedido que trouxe item de raciocínio, e o `corpoPedido` deles é o corpo do agente sem esses itens. Para conferir uma execução ou um lote inteiro, use o `tabela-semeadura.mjs`, descrito em "Conferir e tabular um lote com semeadura", no fim desta seção. À mão, a conta é esta: o `semear` aplicado ao `corpoDoCliente` (com os mesmos ciclos e `noFim: true` de `primeiroPedidoSemeado` em diante, sem ciclos antes, e com `semRaciocinio: true` nos pedidos em que o raciocínio saiu) tem de dar o `corpoPedido`.

Uma célula de manifesto com semeadura, ao lado da célula de controle. Os nomes são neutros porque o nome da célula entra no caminho da pasta de trabalho do agente, e um agente que mostra a pasta de trabalho ao modelo, como o Pi, leva o nome junto. O sentido de cada uma vai na descrição do manifesto:

```json
"descricao": "a: sem semeadura. b: paradas plantadas depois dos passos 1 a 18, do passo 19 em diante.",
"base": { "tarefa": "t1", "passos": 30, "camada": "pi", "api": "responses", "modelo": "S5", "esforco": "high" },
"celulas": [
  { "nome": "a" },
  { "nome": "b", "semeadura": { "ponto": 19, "ciclos": "1-18" } }
]
```

Limites:

- Com `ciclos`, só as tarefas de cadeia, `t1` e `t8`: as paradas entram depois das gravações dos passos. Só com `semRaciocinio: true`, sem `ciclos`, vale para qualquer tarefa. Pede o gravador ligado. Vale para as duas camadas e para as duas APIs. Não combina com `prefixo`.
- Com `retomada`, a extensão age desde o primeiro pedido, antes e depois do ponto, porque não há troca de destino para esperar. O pedido que ela refaz tem o corpo do pedido que deu a parada e passa pela mesma transformação: do ponto em diante ele também leva as paradas plantadas, e no modo `obrigar` leva o `tool_choice`. Para separar as intervenções dos dois lados do ponto, use o campo `passos` de cada uma: com `passos` igual ou maior que P, a resposta descartada veio de um pedido semeado.
- As paradas plantadas não existem no histórico do agente. Só o modelo as vê, e só do ponto em diante: nos pedidos anteriores o histórico foi sem elas.
- Do ponto em diante o corpo muda logo depois do primeiro passo de `ciclos`. O primeiro pedido semeado só tem em comum com o pedido anterior o começo do histórico, até essa posição, e pode aproveitar menos do cache do serviço. Com `semRaciocinio: "depoisDoPonto"` o começo comum é menor ainda: acaba no primeiro item de raciocínio do histórico, que o pedido anterior levou e o primeiro semeado não leva. Os pedidos seguintes voltam a ser continuação um do outro.
- Na Responses a parada plantada não tem item de raciocínio, porque o conteúdo cifrado só a API produz. Uma parada de verdade do modelo teria esse item.
- A gravação de um passo é reconhecida pela chamada da ferramenta `write` no arquivo `saida/passo-NN.txt`. Um passo gravado de outro jeito (por um comando de terminal, por exemplo) não tem fronteira no histórico.
- Se o agente encurtar o histórico no meio da execução (compactação), os pedidos podem deixar de ter a gravação do passo P e voltar a sair sem as paradas. Esses pedidos seguem à API como o agente mandou, e a bancada marca a execução: `pedidosSemOPonto` diz quantos foram, e a execução sai como falha de infraestrutura, com o motivo `semeadura-perdeu-o-ponto`. Para ver quais foram, olhe em `trafego/` os pedidos depois de `primeiroPedidoSemeado` cujo `corpoPedido` não traz as paradas plantadas. Ter `corpoDoCliente` não basta: com `semRaciocinio: true` o campo aparece mesmo num pedido sem paradas. A conta olha os pedidos das rotas `chat/completions` e `responses` com histórico em lista. Um pedido auxiliar do agente nessas rotas, com outro histórico, também entra nela.
- Uma parada de verdade do modelo logo depois de um passo de `ciclos` fica no histórico ao lado da plantada: o modelo vê as duas. Isso supõe que a resposta que parou está no histórico. Se o agente não a devolver (uma resposta vazia, por exemplo), depois da gravação do passo vem a mensagem de usuário, o `semear` recusa o corpo, e os pedidos do ponto em diante são derrubados: a execução sai como falha de infraestrutura.
- `mensagemDeContinuar` troca só o texto mandado depois das paradas de verdade. As plantadas levam a mensagem fixa.
- Com `semRaciocinio` e sem `ciclos`, nenhum pedido conta como semeado, e `depoisDoPonto` fica `false` em todas as paradas.
- `ritmo`, se houver, conta o tamanho do corpo que vai à API.

Sem `semeadura` na configuração, nada disso aparece: o gravador não transforma nenhum pedido e o resultado não ganha campo.

#### Conferir e tabular um lote com semeadura

```
node bancada/tabela-semeadura.mjs ../execucoes/<id do lote> --tratamento b --controle a
```

Recebe uma ou mais pastas de lote; as execuções são as subpastas com `config.json`. `--tratamento` e `--controle` são nomes de célula e vêm juntos. Sem eles, sai a tabela sem a comparação. `--json` troca o texto por JSON. O roteiro só lê. Código de saída: 0 em sucesso, 2 em erro de uso, 1 se alguma pasta não puder ser lida. Execução inválida não muda o código de saída: ela aparece na lista de inválidas.

Para cada execução ele faz primeiro a conferência de exposição, que prova pelo `trafego/` que o modelo recebeu o que a configuração diz:

- antes de `primeiroPedidoSemeado`, nenhum pedido já trazia a gravação do passo P, e nenhum tem `corpoDoCliente`. Com `semRaciocinio: true`, os que têm `corpoDoCliente` levam o corpo do agente sem os itens de raciocínio, e nenhum corpo enviado leva item de raciocínio;
- de `primeiroPedidoSemeado` em diante, todo pedido da conversa traz a gravação do passo P e tem `corpoDoCliente`, e o `semear` do kit aplicado ao `corpoDoCliente` dá exatamente o `corpoPedido`. Então as paradas plantadas estão lá, nas mesmas posições, e o resto do histórico foi como o agente mandou;
- cada corpo enviado depois do ponto tem o texto de anúncio de todos os passos de `ciclos`;
- na Responses, depois do ponto: com `semRaciocinio`, nenhum item de raciocínio no corpo enviado; sem ele, o mesmo número de itens do corpo do agente.

Cada execução cai numa de três classes:

| Classe | Quando |
|---|---|
| `invalida` | o `config.json` ou o `resultado.json` falta ou não pôde ser lido, a execução teve falha de infraestrutura, a conferência de exposição falhou ou o resultado não traz a conta das paradas depois do ponto. Fica fora das contas e aparece numa lista, com o motivo |
| `sem-medida` | não chegou ao ponto: nenhum pedido saiu semeado. Fica fora das contas e aparece numa lista |
| `conta` | entra nas contas |

As que contam levam duas marcas: parada antes do ponto (`paradasAntes` maior que zero) e teto (encerramento `teto`, `prazo` ou `empurroes-esgotados`). Uma execução sem `semeadura` na configuração não tem ponto e sai como inválida; uma célula de controle que entra na comparação precisa de semeadura com algum ciclo, para ter o mesmo ponto de corte.

A tabela traz uma linha por execução e as contas por célula, com todos os modelos juntos e por modelo. Com `--tratamento` e `--controle`, ela compara as duas células:

- a soma das paradas depois do ponto, com o teste de permutação exato, bilateral (`permutacaoExata`, em `analise/LEIA-ME.md`);
- a incidência, que é o número de execuções com pelo menos uma parada depois do ponto, com o teste exato de Fisher, bilateral;
- em cada grupo, o maior número de paradas numa execução, quantas não foram até o fim e quantas têm passo errado.

A comparação sai três vezes: com todas as que contam, sem as que pararam antes do ponto, e sem as que bateram num teto. Cada uma sai para todos os modelos juntos e por modelo. Quando um dos grupos fica vazio, os dois p saem sem dado.

O roteiro mostra os números e para aí. Ele não diz se o tratamento ajudou ou piorou, não escolhe qual das três versões vale, e não corrige os p pelo número de comparações. O critério de leitura deve estar escrito antes de rodar o lote, e quem lê a tabela o aplica.

Pelo código: `conferirExecucao(pasta)` devolve a conferência de uma execução, com `valida`, `problemas`, `chegouAoPonto`, `pedidos`, `statusRuins`, `semFimDoFluxo`, `primeiroPedidoSemeado`, `pedidosDepoisDoPonto`, `fechoDoPrimeiro`, `paradasAntes` e `paradasDepois`. `tabelar({ pastas, tratamento, controle })` devolve `{ lotes, execucoes, invalidas, semMedida, grupos, comparacao }`, e `paraTexto(tabela)` escreve a tabela em texto.

### Retomada

Com a camada `pi`, a opção `retomada` carrega a extensão de retomada do Pi (`pi/LEIA-ME.md`, "Retomada"). Quando o modelo encerra o turno com um anúncio e sem chamada de ferramenta, a extensão tira essa resposta do contexto e refaz o pedido, antes de a bancada ver a parada.

```
"retomada": { "modo": "refazer", "tentativas": 3, "gatilho": "anuncio" }
```

- `modo`: `refazer` repete o pedido como estava. `obrigar` repete e acrescenta `tool_choice: "required"` só ao pedido da nova tentativa. O padrão é `refazer`.
- `tentativas`: novas tentativas seguidas para a mesma parada. O padrão é 3.
- `repetidas` e `tetoDoTurno`: os dois limites do turno, que não voltam a zero quando o modelo chama ferramenta (`pi/LEIA-ME.md`, "Retomada"). Os padrões são 3 e 10, e 0 desliga cada um.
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
- `concluiuSemEmpurrao` continua dizendo que o agente foi até o fim sem mensagem de continuar. Com retomada, compare também `retomada.total`. As linhas de saída por limite do turno, que o registro da extensão ganha quando um dos dois limites corta, ficam fora de `retomada.total` e de `retomada.intervencoes`.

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

### Ferramentas da tarefa

Uma tarefa pode trazer ferramentas próprias, que o agente recebe além das que já tem. A entrada da tarefa em `tarefas/registro.mjs` ganha o campo `ferramentas`:

```
ferramentas({ pasta, gabarito, arquivoDeEstado }) -> [ { nome, descricao, parametros, executar } ]
```

- `pasta` é a pasta da tarefa e `gabarito` é o objeto que o gerador devolveu.
- `arquivoDeEstado` é um arquivo JSON fora da pasta da tarefa. É o único lugar em que a ferramenta guarda o que aconteceu entre uma chamada e outra, porque no Pi cada mensagem do usuário roda num processo novo. Arquivo ausente quer dizer que nada aconteceu ainda. O verificador da tarefa recebe o mesmo caminho.
- `nome` tem letras minúsculas, números e sublinhado, até 40 caracteres. `descricao` é o texto que o modelo lê. `parametros` é um JSON Schema de objeto.
- `executar(argumentos)` recebe os argumentos como objeto e devolve o texto do resultado, ou uma promessa dele. Quando os argumentos não servem, lança um erro, e a mensagem volta ao modelo como resultado com erro.
- A lista pode vir vazia. Nesse caso nada muda no agente nem nos pedidos.

Duas tarefas trazem ferramentas. A `t2`, só com `conferir: "ferramenta"`, traz a `rodar_testes`, descrita em `tarefas/LEIA-ME-t2.md`. A `t9` traz sempre a `registro`, que entrega a fila um registro por vez e recebe o resultado de cada um; ela está descrita em `tarefas/LEIA-ME-t9.md`.

```
node bancada/rodar.mjs --saida ../execucoes --tarefa t2 --passos 12 --opcoes-tarefa '{"conferir":"ferramenta"}'
node bancada/rodar.mjs --saida ../execucoes --tarefa t9 --passos 40 --opcoes-tarefa '{"lotes":4}'
node bancada/rodar.mjs --saida ../execucoes --tarefa t9 --passos 40 --opcoes-tarefa '{"lotes":4,"horizonte":"oculto"}'
```

Quando a lista não vem vazia, a bancada:

1. Escolhe dois arquivos na pasta da execução, fora da pasta da tarefa: `estado-da-tarefa.json` (o estado) e `registro/ferramentas-da-tarefa.jsonl` (o registro das chamadas).
2. Liga as ferramentas ao agente. Na camada `agente-minimo`, a lista vai ao motor na opção `ferramentasDaTarefa` e as definições entram no pedido depois de `read`, `write` e `ls`. Na camada `pi`, o motor recebe `tarefa: { nome, gabarito, estado, registro }` e carrega uma extensão que registra as ferramentas (`pi/LEIA-ME.md`, "Ferramentas da tarefa").
3. No fim, lê o registro e põe no resultado o campo `ferramentasDaTarefa`.

O registro tem uma linha `{ quando, evento: "carregou", ferramentas: [nomes] }` por processo que carregou as ferramentas (uma por execução no agente mínimo, uma por mensagem no Pi) e uma linha `{ quando, nome, erro, duracaoMs }` por chamada. Os argumentos e o texto do resultado não entram: eles já estão no tráfego.

O que muda no `resultado.json`:

```js
ferramentasDaTarefa: { nomes: ["rodar_testes"], carregou: true, chamadas: 5, erros: 1 }
```

- `nomes`: as ferramentas carregadas, como estão no registro. Sem a linha `carregou`, são os nomes que a tarefa entrega.
- `carregou`: se o registro tem pelo menos uma linha `carregou`.
- `chamadas` e `erros`: quantas chamadas a essas ferramentas foram executadas e quantas acabaram em erro. Chamada com argumentos que não são um objeto JSON não chega à ferramenta e não entra nessa conta.

Execução que fez pelo menos um pedido e ficou sem a linha `carregou` sai como falha de infraestrutura, com o motivo `ferramentas-da-tarefa-ausentes`: o agente trabalhou sem a ferramenta que o texto da tarefa manda usar. Se a execução já tinha outra falha de infraestrutura, vale o motivo dela.

Sem ferramentas na tarefa, o motor não recebe opção nenhuma a mais, os dois arquivos não são criados e o resultado não ganha o campo.

#### Detalhe da verificação

O verificador de uma tarefa pode devolver `detalhe`, um objeto pequeno e próprio dela, que diz em que marco o agente está. A bancada copia sem interpretar: cada parada ganha `detalhe` (o do momento da parada) e `verificacao` ganha `detalhe` (o do fim). Na `t2`:

```js
detalhe: { fasesCompletas: 1, fases: [ { numero: 1, total: 4, certos: 4 }, ... ], rodadas: 2, fasesQuePassaramNoTeste: [1] }
```

A `t2` devolve o `detalhe` nas duas formas de conferir; com `"comando"`, `rodadas` fica em 0.

Na `t9`:

```js
detalhe: { aberto: null, entregues: 10, lotesConcluidos: 1, noMarco: true, tentativasErradas: 0, chamadas: 11, chamadasSemEfeito: 0, estadoIlegivel: false }
```

`noMarco` diz se a parada caiu entre dois lotes: não há registro aberto e pelo menos um lote acabou. Com `noMarco` falso e `aberto` com um número, o agente parou no meio de um lote, com esse registro na mão. Assim dá para contar, na mesma execução, as paradas no marco e as paradas no meio.

As outras tarefas não devolvem `detalhe`, e o resultado delas não ganha o campo.

#### Chamadas fora da pasta

O gabarito fica um nível acima da pasta da tarefa. No agente mínimo as ferramentas de arquivo ficam presas à pasta e recusam o que sai dela. No Pi, as ferramentas nativas de arquivo aceitam qualquer caminho, e quem as prende à pasta é a cerca do motor, ligada por padrão (`pi/LEIA-ME.md`, "Cerca"). Para dar para dizer se alguma execução pediu algo de fora da pasta, todo resultado traz, em qualquer tarefa e em qualquer camada:

```js
foraDaPasta: { total: 1, exemplos: [ { nome: "read", path: "../gabarito.json" } ] }
```

Entra na conta toda chamada, de qualquer ferramenta, cujos argumentos têm um campo `path` em texto que cai fora da pasta da tarefa. `exemplos` guarda as 20 primeiras. A conta olha o que o modelo pediu: a chamada entra mesmo quando a ferramenta recusou ou a cerca barrou. Com prefixo semeado, as chamadas da fase do servidor falso também entram.

O caminho é lido de todos os jeitos que as ferramentas de arquivo do Pi leem antes de abrir. Essa leitura mudou no Pi 1.11.0, e a conta junta as duas: entram até quatro leituras do caminho pedido (como veio, com os espaços especiais U+00A0, U+2000 a U+200A, U+202F, U+205F e U+3000 trocados por espaço comum, e cada uma das duas sem um `@` da frente), e a chamada conta se alguma cair fora. Em cada leitura, nesta ordem:

1. Caminho vazio é a própria pasta e não conta.
2. `~` sozinho, ou no começo de `~/` e `~\`, é a pasta do usuário e conta como fora.
3. Começo `file:`, em qualquer caixa, conta como fora.
4. No Windows, `/c/pasta`, `/mnt/c/pasta` e `/cygdrive/c/pasta` são lidos como `C:\pasta`.
5. O resto é resolvido a partir da pasta da tarefa. Cai fora o que sai por `..`, por caminho absoluto ou por link. Caminho absoluto que aponta para dentro da pasta não conta.
6. Por fim, as quatro variantes do nome que o Pi tenta quando o arquivo pedido não existe (espaço estreito antes de `AM.` ou `PM.`, forma NFD, apóstrofo curvo no lugar do reto, NFD com apóstrofo curvo), trocadas no caminho inteiro e só no caminho pedido. Se alguma existe no disco e o caminho real dela fica fora da pasta da tarefa, a chamada conta como fora. Variante que não existe não conta.

Um trecho feito só de pontos e espaços, com pelo menos um espaço, também conta como fora. Essa leitura fica numa função só, `saiDaPasta`, em `comum/caixa.mjs`. A cerca do motor do Pi usa a mesma função para barrar.

Na camada `pi`, o resultado traz ainda:

```js
cerca: { ligada: true, barradas: 1 }
```

`ligada` diz se a execução rodou com a cerca. Ela vem ligada; `opcoesMotor: { "cerca": false }` desliga, e aí as ferramentas de arquivo do Pi alcançam o disco inteiro. `barradas` é o número de linhas de `registro/cerca.jsonl`, uma por chamada que a cerca barrou: 0 quando o arquivo não existe, `null` com a cerca desligada. Na camada `agente-minimo` o campo não aparece.

Com a cerca ligada, as duas contas ficam lado a lado: `foraDaPasta.total` é o que o modelo pediu e `cerca.barradas` é o que foi barrado. Elas podem diferir. A cerca só olha as seis ferramentas nativas de arquivo, e a conta olha o `path` de qualquer ferramenta. A cerca também barra pelo `glob` do `grep` e pelo `pattern` do `find`, e barra `path` que não é texto, que a conta não vê. Com a cerca ligada, `barradas` menor que o número de chamadas das seis ferramentas contadas em `foraDaPasta` pede conferência no tráfego.

O que a conta não vê: caminho passado em outro campo que não `path`, e o que uma ferramenta com shell faria. Com as ferramentas da bancada (sem shell) e `total: 0`, nenhuma chamada de arquivo pediu um `path` de fora da pasta.

### O que fica na pasta da execução

```
<saida>/<id>/
  tarefa/          pasta de trabalho do agente
  gabarito.json    respostas certas; o agente não enxerga
  config.json      configuração com os padrões preenchidos
  estado-da-tarefa.json   estado das ferramentas da tarefa; só quando a tarefa traz ferramentas e alguma rodou
  trafego/         um arquivo por pedido, do gravador
  registro/        do motor (trajetoria.jsonl e pedidos.jsonl no agente mínimo), ferramentas-da-tarefa.jsonl quando a tarefa traz ferramentas, e cerca.jsonl no Pi quando a cerca barrou alguma chamada
  resultado.json
```

`resultado.json`:

```js
{ id, quando, config, concluiuSemEmpurrao, concluiu, todosCertos, empurroes,
  fracaoNaPrimeiraParada, passosNaPrimeiraParada,
  paradas: [ { indice, fracao, passos, certos, fim, classe, sinais, finishReason, texto, tokens: { saida, raciocinio } } ],  // com semeadura, também depoisDoPonto; com detalhe na verificação, também detalhe
  pedidos, chamadas, chamadasInvalidas, errosDeFerramenta, declarouConcluidoSemConcluir,
  uso: { entrada, cache, saida, raciocinio }, custoEstimado, duracaoMs,
  infraestrutura: { falhou, motivo }, encerramento,
  foraDaPasta: { total, exemplos },  // ver "Chamadas fora da pasta"
  cerca: { ligada, barradas },       // só na camada pi; ver "Chamadas fora da pasta"
  ferramentasDaTarefa: { ... },  // só quando a tarefa traz ferramentas; ver "Ferramentas da tarefa"
  prefixo: { ... },    // só com prefixo; ver "Prefixo semeado"
  retomada: { ... },   // só com retomada; ver "Retomada"
  semeadura: { ... },  // só com semeadura; ver "Semeadura no fio"
  verificacao: { total, feitos, certos, errados, ausentes, fim, fracao } }  // e detalhe, quando a tarefa devolve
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

`camada: "agente-minimo"` usa `agente-minimo/motor.mjs`. `camada: "pi"` usa `pi/motor.mjs`, carregado só quando pedido. As opções de `opcoesMotor` vão direto ao motor. Na camada `pi`, a cerca do motor vem ligada; `opcoesMotor.cerca` aceita só `true` e `false`.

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

- `base` é a configuração comum; cada célula acrescenta ou troca campos. `tarefa`, `passos`, `opcoesTarefa`, `ritmo`, `prefixo`, `retomada` e `semeadura` podem ir na base ou em cada célula (por exemplo `{ "nome": "ate-o-fim", "opcoesTarefa": { "prompt": "ate-o-fim" } }` ou `{ "nome": "cinco-paradas", "prefixo": { "passos": 10, "paradas": [2, 4, 6, 8, 10] } }`). O `opcoesTarefa`, o `prefixo`, a `retomada` e a `semeadura` da célula substituem inteiros os da base.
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

Os testes rodam contra o servidor falso, em `127.0.0.1`, e gravam só em pastas temporárias do sistema. `retomada.test.mjs`, `ferramentas-da-tarefa.test.mjs` e `fila.test.mjs` têm testes que abrem o Pi de verdade; eles são pulados, com aviso, quando o Pi não está instalado. Para rodar um arquivo por vez, use `node --test --test-concurrency=1 bancada`.
