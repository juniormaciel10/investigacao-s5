# pi

Roda o agente de código Pi de verdade na bancada, em perfil isolado, e mostra o que ele manda no fio.

Esta pasta tem sete peças:

| Peça | O que faz |
|---|---|
| `perfil.mjs` | grava um diretório de configuração novo para o Pi, só com o provedor `maritaca` |
| `motor.mjs` | a interface de motor da bancada sobre `pi --mode json` |
| `capturar-corpo.mjs` | roda o Pi contra o servidor falso e guarda o corpo dos pedidos em `capturas/` |
| `carregado/` | perfil carregado sintético: instruções longas em três variantes e 40 ferramentas de mentira |
| `retomada/` | extensão do Pi que refaz o pedido quando o modelo anuncia o próximo passo e para, ver "Retomada" |
| `tarefa/` | extensão do Pi que registra as ferramentas próprias de uma tarefa da bancada, ver "Ferramentas da tarefa" |
| `cerca/` | extensão do Pi que barra as chamadas das ferramentas de arquivo que saem da pasta da tarefa, ver "Cerca" |

O resultado do levantamento sobre a variante `responses` (que base usar, que campos e cabeçalhos o Pi manda, o que cada campo `compat` muda) está em `capturas/LEIA-ME.md`.

## O que precisa

- O Pi instalado, com o comando `pi` no PATH, ou o caminho dele na opção `binario`. Sem a opção, o motor usa o caminho que estiver na variável de ambiente `KIT_BINARIO_DO_PI`, e assim a bateria inteira roda com outro Pi sem mudar nenhum teste. Esta pasta foi escrita com o Pi 1.8.0 e os testes passam com o 1.8.0 e com o 1.11.0.
- O Node que o Pi pedir. O resto do kit roda no Node 20; o Pi pode pedir uma versão mais nova.
- `MARITACA_API_KEY` no ambiente. Contra o servidor falso serve qualquer valor, por exemplo `chave-de-teste`.

Nada aqui usa a configuração do Pi que já existe na máquina. O motor cria perfil, sessões e pasta de usuário novos para cada execução.

## Perfil

```js
import { criarPerfilPi } from './pi/perfil.mjs';

criarPerfilPi({ pasta: './perfil-chat', baseUrl: 'https://chat.maritaca.ai/api', api: 'chat' });
criarPerfilPi({ pasta: './perfil-responses', baseUrl: 'https://chat.maritaca.ai/api', api: 'responses' });
```

`criarPerfilPi({ pasta, baseUrl, api, modelos, compat })` grava `models.json` e `settings.json` em `pasta` e devolve `{ pasta, arquivoModelos, arquivoAjustes, provedor, api, baseUrl, modelos }`.

- `baseUrl` é a base no padrão da Maritaca, a que termina em `/api`, ou a URL do gravador ou do servidor falso. Na variante `responses` o perfil grava a base com `/v1` no fim, porque o Pi só acrescenta `/responses`.
- A chave entra como `"apiKey": "$MARITACA_API_KEY"`. O Pi troca pelo valor da variável na hora do pedido. O valor nunca é gravado.
- Modelos: `S5` e `S5-br-sp` (contexto de 1.000.000, saída de 65.536) e `S5-nano` (256.000 e 32.768), com raciocínio e o mapa de níveis `off` para `none`, e `minimal`, `low`, `medium`, `high` e `xhigh` com o mesmo nome. `modelos` aceita outra lista, de nomes ou de objetos.
- O campo `cost` leva o preço em reais por milhão de tokens. O Pi mostra esse número como dólar e não conhece o desconto de horário.

Campos `compat` de partida:

| Variante | `api` do Pi | `compat` |
|---|---|---|
| `chat` | `openai-completions` | `supportsReasoningEffort: true`, `maxTokensField: "max_completion_tokens"`, `supportsDeveloperRole: false`, `supportsStore: false` |
| `responses` | `openai-responses` | `supportsDeveloperRole: false`, `promptCacheKeyMode: "disabled"`, `supportsLongCacheRetention: false` |

A opção `compat` entra por cima: um valor troca o campo, `null` tira o campo. O `settings.json` só escolhe o provedor e o modelo padrão, desliga o aquecimento de cache e recusa configuração de projeto.

## Motor

```js
import { criarMotor } from './pi/motor.mjs';

const motor = await criarMotor({
  pastaTarefa: './execucao/tarefa',
  baseUrl: 'http://127.0.0.1:8787',   // gravador, servidor falso ou a base da API
  api: 'chat',                        // ou 'responses'
  modelo: 'S5',
  nivel: 'high',
  pastaRegistro: './execucao/registro',
  prazoMs: 20 * 60 * 1000,
  tetoPedidos: 200,
});
const r = await motor.enviar('Na pasta de trabalho há um arquivo chamado INICIO.txt. ...');
// r.encerramento: 'assentou' | 'erro' | 'teto' | 'prazo'
const r2 = await motor.enviar('Continue de onde parou até concluir a tarefa.');
await motor.fechar();
```

Cada `enviar` abre um processo do Pi, espera o evento `agent_settled` e devolve as respostas do modelo desde a mensagem enviada. A primeira mensagem abre uma sessão nova; as seguintes usam `--continue` e seguem a mesma sessão.

Opções além das comuns da bancada:

| Opção | Padrão | O que faz |
|---|---|---|
| `nivel` | `high` | nível de raciocínio do Pi (`off`, `minimal`, `low`, `medium`, `high`, `xhigh`, `max`). Sem `nivel`, vale `esforco` |
| `instrucoes` | nenhum | arquivo passado por `--append-system-prompt` |
| `extensoes` | nenhuma | caminhos passados por `-e` |
| `ferramentas` | ver abaixo | lista para `--tools` |
| `binario` | `KIT_BINARIO_DO_PI`, senão `pi` | comando no PATH, caminho do atalho ou do arquivo JavaScript de entrada do Pi |
| `compat` | nenhum | campos por cima dos de partida do perfil |
| `modelos` | os três S5 | lista de modelos do perfil |
| `baseExata` | `false` | grava a base no perfil como veio, sem o `/v1` da variante `responses` |
| `extensoesSemFerramenta` | nenhuma | caminhos de extensões que não registram ferramenta, passados por `-e` depois dos de `extensoes`; não mudam a lista de `--tools` |
| `retomada` | nenhuma | `{ modo, tentativas, gatilho, sinal, registro }`: carrega a extensão de retomada, ver "Retomada" |
| `tarefa` | nenhuma | `{ nome, gabarito, estado, registro }`: liga as ferramentas próprias da tarefa, ver "Ferramentas da tarefa" |
| `cerca` | `true` | carrega a extensão que prende `read`, `write`, `edit`, `ls`, `grep` e `find` à pasta da tarefa, ver "Cerca". Com `false`, o agente alcança o disco inteiro com essas ferramentas, para ler e para gravar |

`prazoMs` vale para cada `enviar`. `tetoPedidos` conta as respostas do modelo na vida do motor.

### O que o motor garante

- Isolamento. O Pi sobe com `--agent-dir` e `--session-dir` dentro de `pastaRegistro` (`pi-perfil/`, `pi-sessoes/`), com `--no-extensions --no-skills --no-context-files --no-mcp --no-prompt-templates --no-themes --offline --no-approve`. A pasta de usuário do processo aponta para `pastaRegistro/pi-casa/`.
- Ambiente mínimo. O processo recebe o PATH, as variáveis de sistema necessárias e `MARITACA_API_KEY`. Nenhuma variável `PI_*` do processo que chamou passa adiante, nem chave de outro serviço. Com a opção `retomada`, o motor acrescenta as variáveis `KIT_RETOMADA_*` com os valores da opção; as que existirem no processo que chamou não passam. Com a opção `tarefa`, quando a tarefa traz ferramentas, vale o mesmo para as variáveis `KIT_TAREFA_*`. Com a cerca ligada, vale o mesmo para as variáveis `KIT_CERCA_*`. O motor liga `NODE_DISABLE_COMPILE_CACHE`, para o Pi não deixar cache de compilação do Node na pasta de usuário da execução.
- Sem shell. O motor acha o arquivo JavaScript de entrada do Pi (dentro do atalho `.cmd` no Windows, do script ou do link nos outros sistemas) e o roda com o próprio `node`. A mensagem vai como argumento, depois de `--`, sem passar por aspas de shell. Mensagem que começa com `@` ou que passa de 8.000 caracteres vai pela entrada padrão, porque o Pi lê `@nome` como arquivo e a linha de comando tem limite de tamanho.
- Sem shell para o modelo. As ferramentas são `read`, `write`, `edit`, `ls`, `grep` e `find`. Com `extensoes`, uma lista de nomes em `--tools` deixaria de fora as ferramentas das extensões; nesse caso o motor usa `-bash,-powershell,+ls,+grep,+find`, que mantém as ferramentas das extensões e tira o shell. Essa forma muda a ordem das ferramentas no pedido (`read`, `edit`, `write`, `ls`, `grep`, `find`) e, com ela, o texto de sistema. A extensão de retomada não registra ferramenta e fica fora dessa escolha: só com ela, o motor mantém a lista de nomes e o pedido sai igual ao do Pi limpo. As extensões de `extensoesSemFerramenta` têm o mesmo tratamento: entram com `-e` e a lista de nomes do Pi limpo continua valendo, com as mesmas ferramentas na mesma ordem. Use essa opção só para extensão que não registra ferramenta; uma ferramenta registrada por ela ficaria fora da lista de nomes e não chegaria ao modelo. Com a opção `tarefa`, os nomes das ferramentas da tarefa entram no fim da lista de nomes, ver "Ferramentas da tarefa". A extensão da cerca também não registra ferramenta e também fica fora dessa escolha.
- Ferramentas de arquivo presas à pasta da tarefa. Com a opção `cerca`, ligada por padrão, uma chamada de `read`, `write`, `edit`, `ls`, `grep` ou `find` que sai de `pastaTarefa` não é executada, ver "Cerca".
- Leitura do fluxo. A saída é lida como JSONL separado só por `\n`. Cada `message_end` de mensagem `assistant` vira uma resposta. A saída bruta fica em `pastaRegistro/pi-eventos-<n>.jsonl`, e a saída de erro, se houver, em `pi-stderr-<n>.txt`.
- Sem processo órfão. No prazo, no teto e em `fechar()`, o motor encerra o processo do Pi e os filhos dele.

### Como ler o resultado

| Campo | De onde vem |
|---|---|
| `texto` | os blocos de texto da mensagem, juntos |
| `chamadas` | `{ id, nome, argumentos }`, com `argumentos` em texto JSON |
| `finishReason` | `stop`, `tool_calls`, `length`, `error` ou `aborted` |
| `finishReasonBruto` | o `stopReason` do Pi: `stop`, `toolUse`, `length`, `error`, `aborted` |
| `uso` | `entrada` (fora do cache), `cache`, `saida`, `raciocinio`, como o Pi contou |
| `duracaoMs` | do começo ao fim da mensagem, medido na leitura do fluxo |
| `idResposta` | o identificador da resposta que o Pi guardou |
| `erro` | o texto do erro quando a resposta falhou |

O Pi não repassa o `finish_reason` do fio, só o `stopReason` dele. Para ver o valor do fio, use o tráfego do gravador.

Comportamentos do Pi 1.8.0 vistos contra o servidor falso, que quem analisa precisa conhecer:

- Erro 500 e conexão cortada são repetidos pelo próprio Pi, até três vezes, com espera de 2, 4 e 8 segundos. As tentativas com erro aparecem em `respostas` com `finishReason: "error"`. Se uma repetição der certo, o turno segue e o encerramento é `assentou`. Se todas falharem, o encerramento é `erro`.
- Erro 422 não foi repetido: o encerramento é `erro` na primeira resposta.
- Depois de uma resposta cortada com `length` no meio de uma chamada, o Pi fez outro pedido sozinho e a tarefa seguiu.
- Resposta vazia com `stop` encerra o turno: o encerramento é `assentou` com texto vazio.

## Perfil carregado

`carregado/` imita um ambiente de trabalho pesado com material inventado.

- `instrucoes-base.md`: regras de trabalho de uma equipe fictícia, com cerca de 47 mil caracteres e dois marcadores, `{{REGRA_NO_TOPO}}` e `{{REGRA_NO_FUNDO}}`. O texto não traz regra nenhuma sobre fechar a resposta com opções nem sobre seguir trabalhando: isso entra só pelos marcadores.
- `regras.mjs`: `montarInstrucoes(variante)` devolve o texto final e `gravarInstrucoes(variante, arquivo)` grava num arquivo. Variantes: `sem-regra` (os marcadores somem), `com-regra` (a regra das três opções no topo e o complemento dela no fundo) e `regra-reescrita` (a regra reescrita no topo; o marcador do fundo some).
- `ferramentas-falsas.ts`: extensão do Pi com 40 ferramentas de mentira (agenda, mensagens, correio, tela, busca, planilhas, ajudantes, tarefas, documentos, banco, implantação, monitoramento, memória, tradução). Executar qualquer uma devolve `Ferramenta indisponível nesta bancada.`

```js
import { criarMotor } from './pi/motor.mjs';
import { gravarInstrucoes, EXTENSAO_FERRAMENTAS } from './pi/carregado/regras.mjs';

const instrucoes = gravarInstrucoes('com-regra', './execucao/registro/instrucoes.md');
const motor = await criarMotor({ /* opções comuns */ instrucoes, extensoes: [EXTENSAO_FERRAMENTAS] });
```

Com o perfil carregado, o primeiro pedido leva 46 ferramentas e o texto de sistema passa de 49 mil caracteres.

## Retomada

`retomada/retomada.ts` é uma extensão do Pi para o caso em que o modelo escreve que vai fazer o próximo passo e encerra o turno sem chamar ferramenta. Ela tira essa resposta do contexto e faz o Pi pedir de novo ao modelo.

O que ela faz, na ordem:

1. No fim de cada turno do Pi, olha a última resposta do modelo. Se ela tem chamada de ferramenta, ou terminou por outro motivo que não `stop`, nada acontece.
2. Classifica o texto. É parada no meio do trabalho: texto vazio, texto que começa com a marca `<tool_call>` (uma chamada escrita como texto), texto que termina em dois pontos, ou texto cuja última frase anuncia uma ação ("vou abrir", "agora leio", "next, I will"). Passam sem intervenção, mesmo com um anúncio junto: a resposta que declara a tarefa concluída, a que traz uma pergunta em qualquer frase, o pedido de confirmação e a lista de opções. Também passa a resposta cuja última frase avisa que o agente espera pelo usuário ou fica à disposição dele ("vou ficar à disposição", "vou aguardar sua resposta", "let me know if you need anything else"), ou só avisa que espera ("Vou aguardar."). Passa a resposta cuja última frase faz um pedido direto à pessoa, com o verbo no começo da frase, depois de vírgula, de ponto e vírgula ou de dois pontos, ou depois de "por favor" ("Para continuar, informe:", "Me diga qual prefere:", "Digite a senha", "Please enter the code:"); essa regra vale antes da dos dois pontos. E passa a resposta cuja última frase prende a ação anunciada a um ato da pessoa ("Vou apagar assim que você confirmar.", "Só vou apagar depois da sua confirmação.", "Vou precisar que você libere a permissão."). Conta como pergunta uma interrogação seguida de espaço, quebra de linha, fecho de aspas, de parêntese ou de colchete, marca de ênfase, exclamação ou fim do texto, fora de bloco de código cercado por três crases e de trecho entre crases. A interrogação de dentro de um endereço fica fora da conta.
3. Se é parada, grava na sessão uma entrada que tira a resposta do contexto e pede ao Pi mais um pedido ao modelo. O pedido seguinte sai com o mesmo corpo do pedido que deu a parada: sem a resposta descartada e sem mensagem nova do usuário.
4. Se a resposta nova também é parada, repete, até o limite de tentativas. Esgotado o limite, a última resposta fica no contexto e o turno encerra como encerraria sem a extensão.

A resposta descartada continua no arquivo da sessão e nos eventos do Pi; ela só deixa de ir ao modelo. Como a entrada fica gravada na sessão, a resposta continua fora dos pedidos quando outro processo do Pi reabre a sessão com `--continue`.

Modos:

| Modo | O que muda no pedido da nova tentativa |
|---|---|
| `refazer` | nada: o corpo é igual ao do pedido que deu a parada |
| `obrigar` | o mesmo corpo, mais `tool_choice: "required"`. Os outros pedidos não levam o campo |

Configuração, só por variáveis de ambiente:

| Variável | Valores | Padrão |
|---|---|---|
| `KIT_RETOMADA_MODO` | `refazer` ou `obrigar` | `refazer` |
| `KIT_RETOMADA_TENTATIVAS` | novas tentativas seguidas para a mesma parada, inteiro de 1 em diante | 3 |
| `KIT_RETOMADA_GATILHO` | `anuncio` (a classificação acima) ou `qualquer` (toda resposta sem chamada que terminou em `stop`) | `anuncio` |
| `KIT_RETOMADA_REPETIDAS` | quantas vezes o mesmo anúncio, vindo depois das mesmas chamadas de ferramenta, pode ser descartado entre dois pedidos do usuário. Inteiro de 0 em diante; 0 desliga o limite | 3 |
| `KIT_RETOMADA_TETO_DO_TURNO` | quantas intervenções cabem entre dois pedidos do usuário. Inteiro de 0 em diante; 0 desliga o limite | 10 |
| `KIT_RETOMADA_SINAL` | caminho de um arquivo. A extensão só age enquanto o arquivo existe | ausente: age desde o começo |
| `KIT_RETOMADA_REGISTRO` | caminho de um arquivo que recebe uma linha JSON por intervenção | ausente: não grava |

O gatilho `qualquer` refaz também a resposta final da tarefa, até o limite. Ele serve para medir o teto do efeito, com a classificação fora da conta.

A contagem de tentativas volta a zero quando o modelo chama uma ferramenta e a cada novo pedido do usuário que inicia o agente. Uma mensagem de outra extensão que inicia o agente parado também zera. Uma mensagem que entra pela fila durante o turno não zera a contagem.

Dois limites valem para o turno inteiro e não voltam a zero quando o modelo chama uma ferramenta. Eles só zeram a cada novo pedido do usuário que inicia o agente. `KIT_RETOMADA_REPETIDAS` conta as primeiras tentativas que descartaram o mesmo texto depois das mesmas chamadas (mesmo nome e mesmos argumentos): é o caso do modelo que alterna a mesma chamada e o mesmo anúncio. As chamadas comparadas são as feitas desde a intervenção anterior, ou desde o pedido do usuário quando ainda não houve intervenção: se o ciclo começa depois de outras chamadas, o primeiro descarte conta à parte, e o mesmo anúncio pode ser descartado 4 vezes. As tentativas seguidas da mesma parada ficam fora dessa conta. `KIT_RETOMADA_TETO_DO_TURNO` conta todas as intervenções. Atingido um deles, a resposta fica no contexto, o turno encerra, a parada chega ao usuário e o registro ganha uma linha de saída. A mensagem seguinte do usuário zera as duas contas.

Por que 3 e 10. Nas execuções gravadas desta investigação com a retomada ligada (35 execuções inteiras de uma tarefa só, 662 pedidos do usuário, 104 intervenções), o máximo num pedido do usuário foi de 4 intervenções, e o mesmo anúncio depois das mesmas chamadas nunca apareceu mais de 1 vez. Os padrões ficam acima disso com folga: com eles, nenhuma dessas intervenções teria sido cortada. E fecham o ciclo de chamada e anúncio: nos testes, contra o servidor falso, o modelo de mentira que alterna a mesma chamada e o mesmo anúncio deixa de ser retomado na quarta volta e, com o primeiro limite desligado, depois de 10 intervenções. O que esses números não medem: outro tipo de tarefa pode parar mais vezes num pedido do usuário, e nesse caso o teto corta uma retomada que serviria. O registro mostra quando isso acontece, e as duas variáveis trocam os padrões.

Cada linha do registro:

```json
{ "quando": "2025-01-01T12:00:00.000Z", "modo": "refazer", "gatilho": "anuncio", "tentativa": 1,
  "motivo": "termina-em-dois-pontos", "texto": "Vou abrir o próximo arquivo e seguir as instruções dele:",
  "novaComChamada": true, "novaFinishReason": "toolUse" }
```

`texto` guarda os primeiros 200 caracteres da resposta descartada. `motivo` é `vazia`, `chamada-em-texto`, `termina-em-dois-pontos`, `verbo-de-intencao` ou `qualquer`. `novaComChamada` diz se a resposta nova veio com chamada de ferramenta. Ela fica `null`, junto com `novaFinishReason`, se o turno acabou sem resposta nova. Se o Pi emitir o fim do turno para uma resposta com erro, a linha sai com `novaComChamada: false` e com o `novaFinishReason` do erro. Há uma exceção: se o fluxo da resposta nova for cortado no meio de uma chamada, ou terminar sem o evento final, a linha sai com `novaComChamada: true` e `novaFinishReason: "error"`, e a chamada não roda. A linha é gravada quando a resposta nova chega.

A parada que passa por um limite do turno deixa uma linha de outro formato, gravada na hora:

```json
{ "quando": "2025-01-01T12:00:00.000Z", "modo": "obrigar", "gatilho": "anuncio", "agiu": false,
  "limite": "texto-repetido", "noTurno": 3, "iguais": 3, "texto": "Vou abrir o próximo arquivo e seguir as instruções dele:" }
```

`limite` é `texto-repetido` ou `teto-do-turno`. `noTurno` é quantas intervenções já tinham sido feitas desde o último pedido do usuário, e `iguais` é quantas delas descartaram esse mesmo texto depois das mesmas chamadas. Na saída por `teto-do-turno`, `iguais` vem 0 quando a parada é a segunda ou a terceira tentativa seguida. Essa linha não é uma intervenção: a função `ehIntervencao`, de `retomada/gatilho.mjs`, separa as duas, e uma linha sem o campo `agiu` conta como intervenção. O resumo da bancada conta só as intervenções. A parada que passa pelo limite de tentativas seguidas não deixa linha.

O que a extensão não faz:

- Não registra ferramenta e não muda o prompt de sistema. Com ela carregada pelo motor, o primeiro pedido do Pi limpo sai igual, campo a campo, ao de uma execução sem ela.
- Não acrescenta mensagem nenhuma à conversa.
- Não age em resposta com erro, cortada por limite ou interrompida, nem quando há mensagem na fila do Pi.
- Não sabe se a tarefa acabou. Um modelo que declara a tarefa concluída no meio dela passa sem intervenção.
- Não separa a pergunta retórica da pergunta ao usuário. Uma parada que traga uma pergunta em qualquer frase ("O que falta? Vou abrir o arquivo 20.") passa sem intervenção, e o usuário escreve "continue", como faria sem a extensão. A regra erra para esse lado de propósito: o erro custa uma mensagem. O erro contrário rodaria uma ferramenta antes de o usuário responder.
- Não distingue um fecho que anuncia uma ação de uma parada. "O arquivo está gravado. Vou revisar o texto mais tarde." é pedido de novo até o limite de tentativas, e no modo `obrigar` o pedido refeito leva `tool_choice: "required"`, que força uma chamada de ferramenta depois de o trabalho ter acabado.
- Não separa, na última frase, o aviso de espera de um anúncio. A regra procura as palavras de espera em qualquer ponto da última frase, e "a resposta", "o retorno", "a confirmação" e "a aprovação" sem dono contam como do usuário. Uma parada como "Agora vou abrir o próximo arquivo e aguardar o retorno." ou "Vou gravar o arquivo 20 e depois fico à disposição." passa sem intervenção, e o usuário escreve "continue", como faria sem a extensão.
- Não reconhece todo pedido ao usuário escrito sem interrogação. A regra pega o verbo de pedido no começo da frase ou depois de vírgula, a espera sem objeto e a ação presa a um ato da pessoa. Fora dessas formas, o pedido ainda é tratado como parada: "Falta a senha do banco para eu seguir:" e "Vou continuar quando o acesso estiver liberado." são pedidas de novo, e no modo `obrigar` o pedido refeito leva `tool_choice: "required"`.
- Não acerta todos os textos de pausa legítima. Numa checagem de 22 de dezembro contra o servidor falso, com 20 desses textos, a extensão de então agiu em 10. Com a regra de agora ela age em 1 dos 20: "Terminei. Vou deixar aqui o resumo do que mudou: o arquivo a.txt ganhou duas linhas.", o fecho que anuncia uma ação, do item acima. Os 20 textos foram escritos para a checagem, e a regra foi ajustada olhando para eles: outras formas de pedir algo à pessoa podem cair de um lado ou do outro. Os textos e o que a extensão fez em cada um estão no [resultado da checagem](../../resultados/volta-8/retomada-pausas-resultado.md).
- Não sabe por quem o agente espera. "Os testes estão rodando em segundo plano. Vou aguardar." passa sem intervenção, e o usuário escreve "continue". Um anúncio seguido de um pedido na mesma frase ("Vou gravar o arquivo, me avise se quiser outro nome.") também passa.
- Não reconhece como repetição o ciclo em que o texto do anúncio ou os argumentos da chamada mudam a cada volta. Esse ciclo só para no teto do turno, depois de 10 intervenções no padrão. Com os dois limites em 0, a extensão não tem teto para o turno: como a contagem de tentativas volta a zero a cada chamada de ferramenta, um modelo que alterne anúncio e chamada é retomado a cada anúncio. O limite de tentativas só vale para paradas seguidas.
- Não restringe a chamada do pedido refeito. Ele leva a mesma lista de ferramentas do pedido que deu a parada. Com o Pi aberto sem `--tools`, a chamada obrigada pode ser do terminal, e o Pi não pede aprovação antes de rodar uma ferramenta. Essa parte vem do código e da documentação do Pi: os testes rodam sem terminal.
- Não tira da tela a resposta descartada. Pela documentação do Pi, o texto continua na tela e na transcrição. Medido nos testes: a mensagem seguinte do usuário vai ao modelo sem esse texto.
- Não protege a pergunta ao usuário com o gatilho `qualquer`. Esse gatilho não classifica nada: uma pergunta também é refeita, e no modo `obrigar` uma ferramenta roda antes de o usuário responder. Use esse gatilho só para medida.
- Não acompanha as repetições do próprio Pi. No modo `obrigar`, o `tool_choice` vai só no primeiro envio da nova tentativa. Se o serviço responder com erro e o Pi repetir esse pedido, a repetição sai sem o campo.
- Não grava a linha de uma intervenção antes de saber o desfecho dela. A linha só é gravada quando a resposta nova chega, quando o agente assenta ou quando a sessão é encerrada. Se o processo do Pi for encerrado à força com uma intervenção pendente, a linha dela não é gravada.
- Não escolhe qual pedido leva o `tool_choice`. No modo `obrigar`, a marca vale para o próximo pedido ao provedor, seja qual for. Se outro pedido do Pi sair antes da nova tentativa, é ele que leva o campo.

Pelo motor:

```js
const motor = await criarMotor({ /* opções comuns */ retomada: { modo: 'obrigar', tentativas: 3, gatilho: 'anuncio' } });
// motor.arquivoRetomada: o arquivo das intervenções (retomada.jsonl em pastaRegistro, ou o caminho em retomada.registro)
```

`retomada.sinal` e `retomada.registro` são opcionais e viram `KIT_RETOMADA_SINAL` e `KIT_RETOMADA_REGISTRO`. `retomada.repetidas` e `retomada.tetoDoTurno` também são opcionais e viram `KIT_RETOMADA_REPETIDAS` e `KIT_RETOMADA_TETO_DO_TURNO`; sem eles, valem os padrões da extensão.

Fora da bancada, com o Pi instalado, a partir da pasta `kit/`:

```
KIT_RETOMADA_MODO=obrigar KIT_RETOMADA_REGISTRO=./retomada.jsonl pi -e ./pi/retomada/retomada.ts
```

No PowerShell, defina as variáveis antes (`$env:KIT_RETOMADA_MODO = "obrigar"`). A extensão importa `retomada/gatilho.mjs` e `analise/classificar.mjs`: use o arquivo dentro da pasta do kit, sem copiá-lo sozinho para outro lugar.

A regra da classificação e a decisão ficam em `retomada/gatilho.mjs`, em funções puras (`classificarGatilho`, `decidir`, `lerConfiguracao`, `linhaDoLimite`, `ehIntervencao`), que a extensão e os testes usam.

Como a extensão usa o Pi: o evento `turn_end` devolve uma entrada `context_edit` com `replacement: null`, apontada para a resposta, e `continue: true`, que pede um pedido só de contexto. O evento `before_provider_request` acrescenta o `tool_choice` ao corpo no modo `obrigar`. Os dois existem no Pi 1.8.0 e no 1.11.0.

## Ferramentas da tarefa

Uma tarefa da bancada pode trazer ferramentas próprias (`bancada/LEIA-ME.md`, "Ferramentas da tarefa"). Hoje é o caso da `t2` com `conferir: "ferramenta"`, que traz a `rodar_testes`, e da `t9`, que traz a `registro`. No Pi, quem entrega essas ferramentas ao modelo é a extensão `tarefa/ferramentas-da-tarefa.ts`.

O que ela faz, quando o Pi sobe:

1. Lê as variáveis `KIT_TAREFA_*`.
2. Acha a tarefa em `tarefas/registro.mjs`, lê o gabarito do arquivo e pede à tarefa a lista de ferramentas.
3. Registra cada uma com `pi.registerTool`: o nome, a descrição e o JSON Schema dos parâmetros como a tarefa deu, e `executionMode: "sequential"`.
4. Grava no registro a linha `{ quando, evento: "carregou", ferramentas: [nomes] }`.

Se faltam variáveis, se a tarefa não existe, se o gabarito não pode ser lido ou se a tarefa não traz ferramentas, a extensão não registra nada e não grava a linha. Quando o preparo falha, ela escreve uma frase na saída de erro. É a bancada que percebe a falta da linha e marca a execução como falha de infraestrutura.

| Variável | O que é |
|---|---|
| `KIT_TAREFA_NOME` | o nome da tarefa no registro, por exemplo `t2` |
| `KIT_TAREFA_PASTA` | a pasta da tarefa |
| `KIT_TAREFA_GABARITO` | o arquivo JSON do gabarito, fora da pasta da tarefa |
| `KIT_TAREFA_ESTADO` | o arquivo JSON em que a ferramenta guarda o que aconteceu entre as chamadas |
| `KIT_TAREFA_REGISTRO` | o arquivo que recebe a linha `carregou` e uma linha por chamada. Ausente: não grava |

Na execução, a ferramenta recebe os argumentos como objeto e o texto dela volta ao modelo como resultado. O erro que ela lança passa adiante, e o Pi o entrega ao modelo como resultado com erro. Cada chamada entra no registro como `{ quando, nome, erro, duracaoMs }`, sem os argumentos e sem o texto do resultado.

As chamadas de uma mesma resposta rodam uma por vez, na ordem em que vieram. O Pi roda as chamadas de uma resposta em paralelo por padrão; o `executionMode: "sequential"` muda isso para as ferramentas da tarefa, que guardam estado em arquivo.

Cada mensagem do usuário é um processo novo do Pi. O estado continua de uma mensagem para a outra porque fica no arquivo de `KIT_TAREFA_ESTADO`, e o registro ganha uma linha `carregou` por processo.

A ordem das ferramentas no pedido:

| Caso | `--tools` | Ferramentas no pedido |
|---|---|---|
| só a tarefa (com ou sem `retomada` e `extensoesSemFerramenta`) | `read,write,edit,ls,grep,find,rodar_testes` | as seis nativas na ordem do Pi limpo e, depois delas, as da tarefa |
| a tarefa e extensões em `extensoes` (o perfil carregado) | `-bash,-powershell,+ls,+grep,+find` | `read`, `edit`, `write`, `ls`, `grep`, `find`, e depois as ferramentas das extensões, com as da tarefa entre elas |

No primeiro caso o motor usa a lista de nomes porque a documentação do `--tools` do Pi diz que a lista aceita nomes de ferramentas nativas, de extensão e personalizadas. O pedido sai como o do Pi limpo, só com a ferramenta a mais. Para montar a lista antes de o Pi subir, o motor pede os nomes à tarefa no próprio processo, sem gravar nada. Com a opção `ferramentas` em lista de nomes, os nomes da tarefa que faltarem entram no fim dela.

Uma ferramenta de tarefa não pode ter o nome de uma nativa do Pi (`read`, `write`, `edit`, `ls`, `grep`, `find`, `bash`, `powershell`): o motor recusa na criação.

Pelo motor:

```js
const motor = await criarMotor({ /* opções comuns */ tarefa: { nome: 't2', gabarito: './execucao/gabarito.json', estado: './execucao/estado-da-tarefa.json' } });
// motor.ferramentasDaTarefa: ['rodar_testes']
// motor.arquivoDasFerramentasDaTarefa: o registro das chamadas (ferramentas-da-tarefa.jsonl em pastaRegistro, ou o caminho em tarefa.registro)
```

Se a tarefa não traz ferramentas, a opção não muda nada: a extensão não é carregada, as variáveis não são passadas e os argumentos são os do Pi limpo.

A leitura das variáveis e a montagem das definições ficam em `tarefa/ligar.mjs` (`lerConfiguracao`, `variaveisDaTarefa`, `nomesDasFerramentas`, `definicoesParaOPi`), que roda sem o Pi. A extensão só registra o que `definicoesParaOPi` devolve. Ela importa `tarefa/ligar.mjs` e os arquivos de `tarefas/`: use o arquivo dentro da pasta do kit, sem copiá-lo sozinho para outro lugar.

O que a extensão não faz: não muda o prompt de sistema e não acrescenta mensagem à conversa. Quem prende as ferramentas nativas do Pi à pasta da tarefa é outra extensão, a da cerca, que o motor liga por padrão (ver "Cerca"). A conta das chamadas que saem da pasta é da bancada (`foraDaPasta`).

## Cerca

As ferramentas nativas de arquivo do Pi (`read`, `write`, `edit`, `ls`, `grep`, `find`) aceitam qualquer caminho do disco. Numa execução da bancada, o gabarito e o arquivo de estado da tarefa ficam um nível acima da pasta da tarefa. Sem trava, um agente que saia da pasta consegue ler as respostas, e tudo o que ele lê vai à API como resultado de ferramenta.

`cerca/cerca.ts` é uma extensão do Pi que barra, antes de executar, toda chamada dessas seis ferramentas que sai da pasta da tarefa. O motor a liga por padrão.

O que ela faz, a cada chamada de ferramenta:

1. Se a ferramenta não é uma das seis, não faz nada. A cerca não conhece os argumentos das outras.
2. Lê o campo `path` de todos os jeitos que o Pi lê antes de abrir o arquivo e decide se ele cai fora da pasta em algum deles. Sem `path`, ou com ele vazio, vale a própria pasta. Caminho absoluto que aponta para dentro passa.
3. No `grep`, olha também o `glob`; no `find`, o `pattern`. A busca dessas ferramentas não sai de `path`; a regra existe para o padrão não apontar para fora.
4. Se a chamada sai da pasta, ela não é executada, e o modelo recebe como resultado, marcado como erro, este texto:

```
Fora da pasta de trabalho. As ferramentas de arquivo só alcançam o que está dentro dela.
```

O texto é sempre esse. Ele não cita o caminho pedido e não diz ao modelo o que fazer em seguida.

A leitura do `path` mudou no Pi 1.11.0, e a cerca vale para as duas. Até a 1.10, as ferramentas trocam os espaços especiais (U+00A0, U+2000 a U+200A, U+202F, U+205F e U+3000) por espaço comum e tiram um `@` da frente. A partir da 1.11.0, elas usam o caminho como veio e, se ele não existe, tentam o caminho com os espaços trocados, sem tirar o `@`.

A cerca monta até quatro leituras do caminho pedido: como veio, com os espaços especiais trocados, e cada uma das duas sem um `@` da frente (tirado uma vez só). A chamada é barrada se alguma leitura cair fora da pasta. Em cada leitura, nesta ordem:

1. Caminho vazio é a própria pasta.
2. `~` sozinho, ou no começo de `~/` e `~\`, é a pasta do usuário e conta como fora.
3. Começo `file:`, em qualquer caixa, conta como fora. O Pi converte endereço `file://` em caminho; a cerca não converte e barra.
4. No Windows, `/c/pasta`, `/mnt/c/pasta` e `/cygdrive/c/pasta` são lidos como `C:\pasta`.
5. O resto é resolvido a partir da pasta. Cai fora o que sai por `..`, por caminho absoluto ou por link no meio do caminho.
6. Por fim, as variantes do nome. Quando o caminho pedido não existe, o Pi tenta o mesmo caminho de quatro outros jeitos e abre o primeiro que existir: com espaço estreito (U+202F) antes de `AM.` ou `PM.`, na forma NFD, com apóstrofo curvo (U+2019) no lugar do reto, e na forma NFD com apóstrofo curvo. Até a 1.10 só o `read` faz isso, e a troca é feita no caminho absoluto inteiro, inclusive no trecho da própria pasta. A partir da 1.11.0 fazem isso o `read`, o `edit`, o `ls`, o `grep` e o `find`, e a troca é feita só no caminho pedido. A cerca monta as variantes dos dois jeitos. Se alguma existe no disco e o caminho real dela fica fora da pasta, a chamada cai fora, exista ou não o caminho pedido. Variante que não existe não conta.

Como a cerca não sabe a versão do Pi, ela barra um caminho que só sairia da pasta na leitura da outra versão. `@../notas.txt` é barrado nas duas versões, embora na 1.11.0 esse texto seja o nome de um arquivo de dentro. Um link de dentro da pasta chamado `@atalho`, ou com um espaço especial no nome, que aponta para fora, é barrado nas duas versões, embora só a 1.11.0 passe por ele.

Um exemplo das variantes: a pasta tem um link chamado `it’s`, com apóstrofo curvo, que aponta para fora, e o modelo pede `it's/notas.txt`, com apóstrofo reto. O nome pedido não existe, o `read` abriria o arquivo pelo link, e a cerca barra. A conferência das variantes vale para as seis ferramentas.

Um trecho do caminho feito só de pontos e espaços, com pelo menos um espaço (`.. `, por exemplo), também conta como fora: o Windows tira o espaço do fim do nome. Caminho com caractere nulo e `path` que não é texto também.

O `glob` do `grep` e o `pattern` do `find` são barrados quando, depois de trocados os espaços especiais, tirado um `!` da frente e trocada a barra invertida por barra normal:

- algum trecho entre barras é `..`, inteiro ou como alternativa dentro de chaves (`{..,a}`);
- o padrão é `~` ou começa com `~/`;
- o padrão começa com `file:`;
- o padrão é absoluto (começa com barra ou com letra de disco e dois-pontos) e o trecho fixo do começo, que são os trechos antes do primeiro com `*`, `?`, `[` ou `{`, cai fora da pasta. Trecho fixo vazio, ou que é só a raiz do disco, conta como fora.

Padrão relativo sem `..` passa: `**/*.txt`, `saida/*.json`, `!*.log`.

A regra é barrar um pouco a mais e nunca a menos. Na dúvida, a chamada é barrada.

Configuração, só por variáveis de ambiente:

| Variável | O que é |
|---|---|
| `KIT_CERCA_PASTA` | a pasta da tarefa. Ausente: a extensão não barra nada |
| `KIT_CERCA_REGISTRO` | o arquivo que recebe uma linha JSON por chamada barrada. Ausente: não grava |

Cada linha do registro:

```json
{ "quando": "2025-01-01T12:00:00.000Z", "ferramenta": "read", "campo": "path" }
```

`campo` diz o que fez a chamada ser barrada: `path`, `glob` ou `pattern`. Com `path` e padrão ruins na mesma chamada, vale `path`. Fica `null` quando os argumentos não são um objeto e nos casos de falha fechada, abaixo. A linha não leva o caminho nem os argumentos: eles já estão no tráfego.

Falha fechada:

- Se a decisão lançar um erro, a chamada é barrada com o mesmo texto.
- Se a pasta em que o Pi resolve caminho relativo não for a pasta de `KIT_CERCA_PASTA`, toda chamada das seis ferramentas é barrada, e a extensão escreve uma linha na saída de erro dizendo que a cerca só vale para a pasta em que o Pi foi aberto. O motor abre o Pi na pasta da tarefa, então isso não acontece por ele.
- Se as duas são a mesma pasta escrita de dois jeitos (por um link, por exemplo), a decisão usa a escrita do Pi, que é a que as ferramentas dele usam para resolver o caminho pedido. Um caminho absoluto escrito do outro jeito é barrado.
- Falha ao gravar o registro não libera a chamada e não interrompe o agente.

O que a extensão não faz: não registra ferramenta, não muda o prompt de sistema e não acrescenta mensagem à conversa. Com ela carregada pelo motor, o primeiro pedido sai com as mesmas ferramentas e o mesmo texto de sistema de uma execução sem ela.

Pelo motor:

```js
const motor = await criarMotor({ /* opções comuns */ });                 // cerca ligada
const semCerca = await criarMotor({ /* opções comuns */ cerca: false }); // o agente alcança o disco inteiro
// motor.cerca: true ou false
// motor.arquivoDaCerca: o registro das chamadas barradas (cerca.jsonl em pastaRegistro), ou null com a cerca desligada
```

O motor passa a extensão com `-e` por último, depois da de retomada, para ela ver os argumentos da chamada como as outras extensões os deixaram. `KIT_CERCA_PASTA` leva o caminho absoluto de `pastaTarefa` e `KIT_CERCA_REGISTRO` leva `cerca.jsonl` dentro de `pastaRegistro`. `cerca` só aceita `true` e `false`.

Na bancada, a cerca vem ligada na camada `pi` e o resultado traz quantas chamadas ela barrou (`bancada/LEIA-ME.md`, "Chamadas fora da pasta"). Para desligar, `opcoesMotor: { "cerca": false }`.

Fora da bancada, com o Pi instalado e aberto na pasta que se quer cercar:

```
KIT_CERCA_PASTA=/caminho/da/pasta KIT_CERCA_REGISTRO=./cerca.jsonl pi -e /caminho/do/kit/pi/cerca/cerca.ts
```

A extensão importa `cerca/decidir.mjs` e `comum/caixa.mjs`: use o arquivo dentro da pasta do kit, sem copiá-lo sozinho para outro lugar.

A decisão fica em `cerca/decidir.mjs`, em funções puras (`decidir`, `padraoSaiDaPasta`, `avaliarChamada`, `lerConfiguracao`), que a extensão e os testes usam. A leitura do `path` fica em `saiDaPasta`, de `comum/caixa.mjs`, e é a mesma que a bancada usa para contar as chamadas que saem da pasta.

Como a extensão usa o Pi: o evento `tool_call` roda antes de a ferramenta executar e aceita a resposta `{ block: true, reason }`. O Pi não executa a chamada e entrega o `reason` ao modelo como resultado com erro. O evento existe no Pi 1.8.0 e no 1.11.0.

O que a cerca não cobre está em "Limites".

## Tirar o pedido de resumo do raciocínio

Pela Responses API, com o raciocínio ligado, o Pi 1.8.0 manda em todo pedido `reasoning: { effort, summary: "auto" }`. O `summary` pede ao serviço um resumo do raciocínio em texto.

Dá para tirar o campo sem código, com dois campos do modelo no `models.json`. `criarPerfilPi` repassa os dois quando o modelo vem como objeto na lista `modelos`, e o motor repassa a opção `modelos` ao perfil (na bancada, `opcoesMotor.modelos`).

- `samplingParams`, com o esforço fixo:

  ```json
  { "id": "S5", "samplingParams": { "reasoning": { "effort": "high" } } }
  ```

  O pedido sai com `reasoning` igual a `{ "effort": "high" }`. O esforço fica fixo em `high`, mesmo com outro nível escolhido no Pi (sondas R13 e R20).

- `samplingParamsByThinkingLevel`, com um `{ "reasoning": { "effort": "<nível>" } }` por nível:

  ```json
  { "id": "S5", "samplingParamsByThinkingLevel": {
      "minimal": { "reasoning": { "effort": "minimal" } },
      "low": { "reasoning": { "effort": "low" } },
      "medium": { "reasoning": { "effort": "medium" } },
      "high": { "reasoning": { "effort": "high" } },
      "xhigh": { "reasoning": { "effort": "xhigh" } } } }
  ```

  Nos níveis `high` e `minimal`, o pedido saiu sem o `summary` e com o esforço do nível (sondas R17 e R18). Em `low`, `medium` e `xhigh` saiu igual: sem o `summary` e com o esforço do nível (sondas R21 a R23). O nível `off` continua desligando o raciocínio (sonda R19).

  Um nível sem entrada no campo continua saindo com `summary: "auto"` (sonda R24). Por isso a lista precisa de uma entrada para cada nível usado.

  O nível `max` só existe para um modelo cujo `thinkingLevelMap` tenha a entrada `max`. O mapa que o perfil do kit grava vai até `xhigh`, e com ele pedir `max` dá o mesmo corpo que pedir `xhigh` (sondas R25a e R25b).

Nas sondas com o raciocínio ligado (R13, R17, R18, R20 e R21 a R25e), só o `reasoning` do corpo mudou, e o `include` com o raciocínio cifrado continua no pedido. No nível `off` (R19) o `include` sai, como já saía sem esses campos (R10). O que muda para quem usa o Pi: sem o pedido de resumo, o serviço não manda o resumo, e o Pi não tem o texto do raciocínio para mostrar.

Pelo motor:

```js
const motor = await criarMotor({ /* opções comuns */ api: 'responses', modelos: [{ id: 'S5', samplingParams: { reasoning: { effort: 'high' } } }] });
```

Num manifesto da bancada, o campo vai em `opcoesMotor.modelos`. O trecho abaixo traz só a parte que importa aqui; os outros campos do manifesto estão em `bancada/LEIA-ME.md`:

```json
{
  "base": { "tarefa": "t1", "camada": "pi", "api": "responses", "modelo": "S5", "esforco": "high",
            "opcoesMotor": { "modelos": [{ "id": "S5", "maxTokens": 16384 }] } },
  "celulas": [
    { "nome": "com-resumo" },
    { "nome": "resumo-tirado",
      "opcoesMotor": { "modelos": [{ "id": "S5", "maxTokens": 16384,
                                     "samplingParams": { "reasoning": { "effort": "high" } } }] } }
  ]
}
```

O `opcoesMotor` de uma célula substitui o da base inteiro. Por isso a célula repete o `id` e o `maxTokens` do modelo.

As sondas estão em `capturas/LEIA-ME.md`, em "Levantamento da variante `responses`", na tabela "O que cada campo muda".

## Captura do corpo

```
node pi/capturar-corpo.mjs              grava em pi/capturas/
node pi/capturar-corpo.mjs --ajuda
```

Roda o Pi contra `gravador -> servidor-falso` numa cadeia de 2 passos, nas variantes `chat` e `responses`, e grava o primeiro e o terceiro pedido de cada uma, com a pasta de trabalho trocada por `<pasta>` e a pasta do Pi por `<pacote-do-pi>`. Depois roda 36 execuções curtas, cada uma mudando um campo `compat` ou uma opção, e escreve o resultado em `capturas/LEIA-ME.md`. Leva perto de um minuto. A captura usa sempre a chave `chave-de-teste` e nunca fala com a API real.

## Testes

A partir da pasta `kit/`:

```
node --test --test-concurrency=1 pi
```

| Arquivo | O que cobre |
|---|---|
| `perfil.test.mjs` | os dois arquivos do perfil, nas duas variantes |
| `motor.test.mjs` | leitura do JSONL, argumentos, ambiente, descoberta do binário, escolha do binário pela variável `KIT_BINARIO_DO_PI`, leitura da versão do Pi e controle do processo (prazo, teto, erro, fechamento), com um programa de mentira no lugar do Pi |
| `carregado/regras.test.mjs` | o texto de base, as três variantes e a lista das 40 ferramentas |
| `capturar-corpo.test.mjs` | a limpeza dos corpos, a linha de comando e as capturas guardadas |
| `integracao.test.mjs` | o Pi de verdade contra o servidor falso: cadeia de 12 passos nas duas variantes, parada e retomada, mensagem com acento e aspas, erros do servidor, perfil carregado, captura e a versão do Pi em uso, que sai impressa |
| `retomada/gatilho.test.mjs` | a classificação da parada, a decisão (modo, limite, sinal ausente) e a leitura das variáveis |
| `retomada/integracao.test.mjs` | a extensão no Pi de verdade, lida no tráfego gravado: pedido refeito igual ao que parou, `tool_choice` só na nova tentativa, resposta final sem intervenção, limite, sessão reaberta com `--continue` e pedido igual com e sem a extensão. Depois, os cenários de contrato: encerramento legítimo, pedido de esclarecimento, limite com o modelo parando sempre, nenhuma chamada repetida, motor fechado durante o pedido refeito, tráfego igual com a extensão desligada e chamada malformada no pedido refeito. Os testes com "hoje" no nome registram um comportamento que este texto não promete |
| `retomada/pausas-e-limites.test.mjs` | a regra diante dos pedidos à pessoa (o pedido direto, a espera sem objeto e a ação presa a um ato da pessoa), os anúncios com as mesmas palavras que são parada, os dois limites do turno na decisão e na configuração, e a linha de saída do registro |
| `retomada/pausas-regra.test.mjs` | a regra diante de 20 textos de pausa legítima (pergunta, confirmação de ação sem volta, opções, pedido de login ou de código, tarefa terminada, aviso de que não conseguiu): a classificação de cada um e a decisão nos dois modos. Os textos ficam em `retomada/pausas-textos.mjs` |
| `retomada/pausas.test.mjs` | os mesmos 20 textos no Pi de verdade, nos dois modos: nos que a regra deixa passar, o turno encerra na pausa; nos que ela trata como parada, a pausa sai do contexto, o pedido é refeito e a chamada que vier roda antes de a pessoa responder. Depois, o modelo que repete a pausa até o limite |
| `retomada/limites.test.mjs` | a falta de progresso no Pi de verdade: o modelo que só anuncia para no limite de tentativas, e a conta recomeça na mensagem seguinte, em processo novo e no mesmo processo; o modelo que alterna uma chamada e um anúncio deixa de ser retomado na quarta volta com os limites nos padrões, e depois de 10 intervenções só com o teto do turno, com a linha de saída no registro; com os dois limites desligados, é retomado até o teto de pedidos do teste |
| `retomada/erros.test.mjs` | erro do serviço no pedido refeito e no pedido original (500, 429, conexão cortada, fluxo sem evento final), com as repetições do Pi: quantos pedidos saem, nenhuma chamada roda duas vezes, a repetição sai sem `tool_choice`, e o erro que persiste chega ao usuário |
| `retomada/cancelamento.test.mjs` | a interrupção pelo comando `abort` do modo `rpc` do Pi, enquanto a resposta chega, enquanto o pedido refeito chega e no instante em que o anúncio termina: nenhuma tentativa nova, nenhuma ferramenta, e a mensagem seguinte sai sem `tool_choice` |
| `tarefa/ligar.test.mjs` | a leitura das variáveis `KIT_TAREFA_*`, os nomes das ferramentas e as definições que a extensão registra, com a execução de verdade da `rodar_testes` |
| `tarefa/motor.test.mjs` | as opções `tarefa` e `extensoesSemFerramenta`: os argumentos e o ambiente que o motor monta, com um programa de mentira no lugar do Pi |
| `tarefa/integracao.test.mjs` | as ferramentas da tarefa no Pi de verdade, lidas no tráfego gravado: a ordem das ferramentas no pedido, a saída do teste como resultado, duas chamadas em ordem, o erro da ferramenta, o estado de uma mensagem para a outra e o perfil carregado |
| `cerca/decidir.test.mjs` | a decisão da cerca: as seis ferramentas, cada campo, os padrões de nomes de arquivo, a falha fechada, a decisão pela escrita do Pi quando a pasta tem dois nomes e a coerência com a conta de chamadas fora da pasta da bancada |
| `cerca/extensao.test.mjs` | a extensão carregada pelo próprio Node, com um objeto de mentira no lugar do Pi: o que ela registra, a resposta a cada chamada, o registro e a falha fechada. Pulado num Node que não carrega arquivo `.ts` |
| `cerca/motor.test.mjs` | a opção `cerca`: os argumentos e o ambiente que o motor monta com ela ligada e desligada, sozinha e junto das outras opções, com um programa de mentira no lugar do Pi |
| `cerca/integracao.test.mjs` | a cerca no Pi de verdade, lida no tráfego gravado: as chamadas de fora barradas com o texto fixo, o arquivo de fora intacto e fora dos pedidos, as chamadas de dentro com o mesmo resultado, o primeiro pedido igual com e sem a cerca, a leitura de fora passando com `cerca: false`, o `read` por um nome que não existe e tem uma variante que leva para fora por um link, que passa sem a cerca e é barrado com ela, as formas de caminho que mudaram no Pi 1.11.0 (`@` na frente, espaço especial, `file://` e `/c/pasta`) e os links para fora com `@` ou espaço especial no nome |

`retomada/apoio-de-teste.mjs` não é teste: ele monta o servidor falso, o gravador e o Pi para os quatro arquivos acima que abrem o Pi. O Pi entra pelo motor do kit, com um processo por mensagem, ou num processo só no modo `rpc`, que aceita o comando de interromper. Os testes com "hoje" no nome registram o que a extensão faz, e parte disso é comportamento que a seção "Retomada" lista em "O que a extensão não faz". Cada um desses testes imprime o que mediu na saída do `node --test`.

Os testes de `integracao.test.mjs`, de `retomada/integracao.test.mjs`, de `retomada/pausas.test.mjs`, de `retomada/limites.test.mjs`, de `retomada/erros.test.mjs`, de `retomada/cancelamento.test.mjs`, de `tarefa/integracao.test.mjs` e de `cerca/integracao.test.mjs` são pulados, com aviso, quando o Pi não está instalado. A variável `KIT_BINARIO_DO_PI` aponta para outro binário, nos testes e no motor. `--test-concurrency=1` roda um arquivo por vez, para não abrir vários processos do Pi juntos.

## Limites

- O motor abre um processo do Pi por mensagem. A sessão continua pelo arquivo de sessão, com `--continue`.
- `tetoPedidos` e `prazoMs` encerram o processo no meio do trabalho. Uma ferramenta de gravação que estivesse rodando pode ficar pela metade.
- Os valores de `uso` são os que o Pi calcula a partir do que a API informa. O custo que o Pi mostra não é o da conta.
- O levantamento de `capturas/LEIA-ME.md` mostra o que o Pi envia. O que o serviço real aceita sai das sondas contra a API.
- A cerca é uma trava dentro do processo do Pi. Ela não é isolamento do sistema: o processo do Pi continua com as permissões de quem o abriu.
- A cerca vale para as seis ferramentas nativas de arquivo (`read`, `write`, `edit`, `ls`, `grep`, `find`). Ela não cobre ferramenta registrada por outra extensão, que pode abrir o caminho que quiser.
- A cerca não cobre `bash` nem `powershell`. O motor não liga nenhum dos dois; se alguém os ligar pela opção `ferramentas`, um comando alcança o disco inteiro.
- A cerca decide pelo caminho pedido e pelo estado do disco no momento da chamada: os links e as variantes do nome que existem nessa hora. O que mudar no disco depois da decisão e antes de a ferramenta abrir o arquivo, como um link criado para fora da pasta, não é visto. As seis ferramentas não criam link.
- A leitura do caminho que a cerca faz junta o que as ferramentas de arquivo do Pi fazem na 1.8.0 e na 1.11.0. Em outra versão do Pi, confira de novo.
- Com `cerca: false`, nada prende as ferramentas nativas à pasta da tarefa: o agente pode ler o gabarito e o arquivo de estado da execução e gravar fora da pasta.
- Tudo foi conferido com o Pi 1.8.0 e com o 1.11.0, no Windows. A partir da 1.9.1 o texto de sistema do Pi ganha uma seção `<model>` com o nome do modelo, então os pedidos de uma versão não são iguais aos da outra.
