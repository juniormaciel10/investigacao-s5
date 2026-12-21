# pi

Roda o agente de código Pi de verdade na bancada, em perfil isolado, e mostra o que ele manda no fio.

Esta pasta tem quatro peças:

| Peça | O que faz |
|---|---|
| `perfil.mjs` | grava um diretório de configuração novo para o Pi, só com o provedor `maritaca` |
| `motor.mjs` | a interface de motor da bancada sobre `pi --mode json` |
| `capturar-corpo.mjs` | roda o Pi contra o servidor falso e guarda o corpo dos pedidos em `capturas/` |
| `carregado/` | perfil carregado sintético: instruções longas em três variantes e 40 ferramentas de mentira |

O resultado do levantamento sobre a variante `responses` (que base usar, que campos e cabeçalhos o Pi manda, o que cada campo `compat` muda) está em `capturas/LEIA-ME.md`.

## O que precisa

- O Pi instalado, com o comando `pi` no PATH, ou o caminho dele na opção `binario`. Esta pasta foi escrita e testada com o Pi 1.8.0.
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
| `binario` | `pi` | comando no PATH, caminho do atalho ou do arquivo JavaScript de entrada do Pi |
| `compat` | nenhum | campos por cima dos de partida do perfil |
| `modelos` | os três S5 | lista de modelos do perfil |
| `baseExata` | `false` | grava a base no perfil como veio, sem o `/v1` da variante `responses` |

`prazoMs` vale para cada `enviar`. `tetoPedidos` conta as respostas do modelo na vida do motor.

### O que o motor garante

- Isolamento. O Pi sobe com `--agent-dir` e `--session-dir` dentro de `pastaRegistro` (`pi-perfil/`, `pi-sessoes/`), com `--no-extensions --no-skills --no-context-files --no-mcp --no-prompt-templates --no-themes --offline --no-approve`. A pasta de usuário do processo aponta para `pastaRegistro/pi-casa/`.
- Ambiente mínimo. O processo recebe o PATH, as variáveis de sistema necessárias e `MARITACA_API_KEY`. Nenhuma variável `PI_*` do processo que chamou passa adiante, nem chave de outro serviço.
- Sem shell. O motor acha o arquivo JavaScript de entrada do Pi (dentro do atalho `.cmd` no Windows, do script ou do link nos outros sistemas) e o roda com o próprio `node`. A mensagem vai como argumento, depois de `--`, sem passar por aspas de shell. Mensagem que começa com `@` ou que passa de 8.000 caracteres vai pela entrada padrão, porque o Pi lê `@nome` como arquivo e a linha de comando tem limite de tamanho.
- Sem shell para o modelo. As ferramentas são `read`, `write`, `edit`, `ls`, `grep` e `find`. Com `extensoes`, uma lista de nomes em `--tools` deixaria de fora as ferramentas das extensões; nesse caso o motor usa `-bash,-powershell,+ls,+grep,+find`, que mantém as ferramentas das extensões e tira o shell.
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

## Captura do corpo

```
node pi/capturar-corpo.mjs              grava em pi/capturas/
node pi/capturar-corpo.mjs --ajuda
```

Roda o Pi contra `gravador -> servidor-falso` numa cadeia de 2 passos, nas variantes `chat` e `responses`, e grava o primeiro e o terceiro pedido de cada uma, com a pasta de trabalho trocada por `<pasta>` e a pasta do Pi por `<pacote-do-pi>`. Depois roda 32 execuções curtas, cada uma mudando um campo `compat` ou uma opção, e escreve o resultado em `capturas/LEIA-ME.md`. Leva perto de um minuto. A captura usa sempre a chave `chave-de-teste` e nunca fala com a API real.

## Testes

A partir da pasta `kit/`:

```
node --test --test-concurrency=1 pi
```

| Arquivo | O que cobre |
|---|---|
| `perfil.test.mjs` | os dois arquivos do perfil, nas duas variantes |
| `motor.test.mjs` | leitura do JSONL, argumentos, ambiente, descoberta do binário e controle do processo (prazo, teto, erro, fechamento), com um programa de mentira no lugar do Pi |
| `carregado/regras.test.mjs` | o texto de base, as três variantes e a lista das 40 ferramentas |
| `capturar-corpo.test.mjs` | a limpeza dos corpos, a linha de comando e as capturas guardadas |
| `integracao.test.mjs` | o Pi de verdade contra o servidor falso: cadeia de 12 passos nas duas variantes, parada e retomada, mensagem com acento e aspas, erros do servidor, perfil carregado e captura |

Os testes de `integracao.test.mjs` são pulados, com aviso, quando o Pi não está instalado. A variável `KIT_BINARIO_DO_PI` aponta para outro binário. `--test-concurrency=1` roda um arquivo por vez, para não abrir vários processos do Pi juntos.

## Limites

- O motor abre um processo do Pi por mensagem. A sessão continua pelo arquivo de sessão, com `--continue`.
- `tetoPedidos` e `prazoMs` encerram o processo no meio do trabalho. Uma ferramenta de gravação que estivesse rodando pode ficar pela metade.
- Os valores de `uso` são os que o Pi calcula a partir do que a API informa. O custo que o Pi mostra não é o da conta.
- O levantamento de `capturas/LEIA-ME.md` mostra o que o Pi envia. O que o serviço real aceita sai das sondas contra a API.
- Tudo foi conferido só com o Pi 1.8.0, no Windows.
