# Investigação S5

Os modelos S5 da Maritaca param no meio de tarefas longas quando trabalham dentro de um agente de código? Esta investigação mede isso no [Pi](https://github.com/earendil-works/pi), procura a causa, testa correções e registra os outros defeitos que aparecerem. O material é feito para a equipe da Maritaca e para quem usa os modelos dela em agentes: cada achado vem com um roteiro que qualquer pessoa consegue rodar. É um trabalho independente, sem vínculo com a Maritaca AI.

## Estado em 21 de dezembro de 2026

| | |
|---|---|
| Fase | Primeira volta de experimentos concluída |
| Testes contra a API | 129 execuções de tarefa em lotes pré-registrados e mais de 5 mil reenvios de pedidos gravados, com `S5` e `S5-br-sp` |
| Achado principal | Paradas seguidas de "continue", acumuladas no histórico da conversa, fazem o modelo parar de novo. Reproduz com um pedido só |
| Gasto na API | R$ 24,98 de um teto de R$ 35,00 |

A [linha do tempo](LINHA-DO-TEMPO.md) registra cada passo, e este resumo muda a cada novidade. O [plano](PLANO.md) foi fechado antes do primeiro teste.

## O problema

Numa tarefa longa, o modelo encerra o turno antes de terminar e é preciso mandar continuar, às vezes várias vezes na mesma tarefa. Um dos padrões é este:

```text
usuário   Siga as instruções de INICIO.txt até concluir a tarefa.
modelo    lê o arquivo, faz o passo 1, lê o passo 2, faz o passo 2
modelo    Vou abrir o próximo arquivo e seguir as instruções dele:
          a resposta acaba aqui, sem a chamada de ferramenta
usuário   Continue.
```

O diálogo acima é uma ilustração. O padrão veio do uso real: o modelo anuncia a próxima ação e a resposta termina sem a chamada de ferramenta que executaria essa ação. A API devolve um fim de resposta normal, sem erro.

## O que foi achado

### A conversa aprende a parar

Uma parada isolada é rara e quase não se repete: na bancada foram 3 em cerca de 5 mil respostas. Nenhum dos 120 primeiros reenvios dos mesmos pedidos parou de novo, e nos reenvios seguintes de dois desses pedidos, sem paradas no histórico, foram 3 em 730. O que transforma paradas raras em sequência é o histórico que elas deixam.

O experimento pega um pedido gravado no meio de uma tarefa, planta no histórico dele paradas seguidas do pedido de continuar e reenvia o pedido muitas vezes. A medida é a fração de respostas que vêm sem chamada de ferramenta, ou seja, com mais uma parada.

| Histórico antes do ponto medido | Respostas sem chamada de ferramenta |
|---|---|
| nenhuma parada | 0 de 200 |
| uma parada | 0 de 100 |
| oito paradas, em passos alternados | 30 de 200 |
| parada depois de cada um dos 8 passos anteriores | 68 de 100 |
| parada depois de cada um dos 18 passos anteriores | 181 de 200 |

Com parada depois de todos os passos anteriores, o modelo para de novo em nove de cada dez vezes. Cada "continue" rende um passo e outra parada. É o que o relato de uso descreve.

- Vale para qualquer tipo de parada: anúncio da próxima ação, lista de opções, pedido de permissão ou um relato curto. O modelo copia a forma das paradas que estão no histórico, muitas vezes palavra por palavra.
- O que pesa é o par: a resposta que parou e o pedido de continuar depois dela. O texto de anúncio sozinho, junto com a chamada, não muda nada. O pedido de continuar sozinho também não.
- O que decide é a sequência de paradas nos passos imediatamente anteriores. Dois passos sem parada antes do ponto derrubam a fração para 1% a 15%.
- Entre os dois modelos e entre os dois níveis de esforço medidos (`high` e `xhigh`) não apareceu diferença que se sustente.

Detalhes, números por modelo e a leitura de cada critério: [resultado do histórico semeado](resultados/volta-1/historico-semeado-resultado.md).

### No Pi de verdade

O mesmo foi medido com o modelo executando a tarefa. Os 18 primeiros passos de uma cadeia de 30 são feitos por um modelo de mentira que para depois de cada um, e do passo 19 em diante é a API.

| Histórico dos 18 primeiros passos | Execuções | Execuções com parada depois | Paradas |
|---|---|---|---|
| sem paradas | 12 | 0 | 0 |
| parada depois de cada passo | 12 | 9 | 38 |

Numa das execuções o `S5` parou depois de cada um dos 11 passos seguintes, até a tarefa acabar. Em outras o modelo saiu do estado sozinho depois de alguns passos, e em três nem entrou. [Resultado das execuções inteiras](resultados/volta-1/prefixo-resultado.md).

### O que tira a conversa desse estado

Medido no estado mais forte, com parada depois de cada um dos 18 passos anteriores:

| O que muda | Respostas sem chamada de ferramenta |
|---|---|
| nada: o histórico guarda as paradas e os pedidos de continuar | 181 de 200 |
| uma instrução de persistência a mais no prompt de sistema | 84 de 100 |
| um texto que corrige no lugar de todos os pedidos de continuar | 34 de 100 |
| o texto que corrige só no último pedido de continuar | 17 de 100 |
| o pedido leva `tool_choice: "required"` | 0 de 100 |
| as respostas que pararam saem do histórico | 0 de 100 |

O texto que corrige é: "Você encerrou a resposta sem chamar nenhuma ferramenta. Não anuncie o que vai fazer: chame a ferramenta na mesma resposta e siga até concluir a tarefa."

- Para quem escreve o agente: quando a resposta acaba sem chamada no meio de uma tarefa, descartar essa resposta e refazer o pedido, ou refazê-lo com `tool_choice: "required"`, tirou a conversa do estado em todos os reenvios. Guardar a parada e acrescentar um "continue" alimenta o estado.
- Para quem usa: o texto que corrige funciona melhor que "continue", e perde força se for repetido muitas vezes. Instrução a mais no prompt de sistema não resolve.

### O que foi descartado

| Suspeito | O que foi medido | Resultado |
|---|---|---|
| Contexto grande | a mesma tarefa com cerca de 140 a 150 mil tokens de conteúdo inerte no contexto | 776 respostas e nenhuma parada. No uso real, nessa faixa, tinham sido 9 em 127 |
| Modelo e esforço | `S5` e `S5-br-sp`, `high` e `xhigh`, nos lotes e nos reenvios | nenhuma diferença que se sustente |
| Instruções longas e muitas ferramentas | o Pi com 47 mil caracteres de instruções e 40 ferramentas a mais, contra o Pi limpo | nenhuma diferença que passe de uma execução em seis |
| A regra de fechar a resposta com três opções | cadeia de 30 passos com a regra, com a regra reescrita e sem ela, dez sementes cada | 20 de 20 execuções com a regra foram até o fim sem mensagem de continuar |
| Chamada gerada e perdida no serviço | conta dos tokens de saída contra o que chegou no fio, em 1.854 respostas | a conta fecha: o modelo gerou só o que chegou |

Resultados: [contexto grande](resultados/volta-1/contexto-resultado.md), [três lotes depois do piloto](resultados/volta-1/lotes-seguintes-resultado.md), [primeira reamostragem](resultados/volta-1/reamostragem-01-resultado.md), [piloto](resultados/volta-1/piloto-resultado.md).

### Outros achados

- Atalho e conclusão falsa. Diante de arquivos grandes, os dois modelos trocaram a leitura por uma busca, com o mesmo padrão. A busca não pegou a última instrução da tarefa. O modelo declarou a tarefa concluída e manteve a declaração diante de quatro pedidos de continuar seguidos. [Resultado do contexto grande](resultados/volta-1/contexto-resultado.md).
- Campos de amostragem. A API só aceita `presence_penalty` no valor fixo de cada modelo (2 no `S5` e no `S5-br-sp`, 1.5 no `S5-nano`) e `top_p` em 0.95. Um cliente que manda os padrões da OpenAI, `presence_penalty: 0` ou `top_p: 1`, recebe 400. A documentação dá padrão 0 e intervalo de -2 a 2 para a penalidade. [Resultado](resultados/volta-1/amostragem-resultado.md).
- Chamada malformada. Com `tool_choice: "required"`, 2 de 200 respostas trouxeram o texto `<tool_call>` no conteúdo, e uma delas trouxe uma chamada com os argumentos `{"arguments": null}` antes da chamada certa.
- Limite de taxa. O erro 429 vem num terceiro formato (`detail` como texto), sem o cabeçalho `Retry-After`, e os tokens servidos do cache contam no limite por minuto. [Resultado dos três lotes](resultados/volta-1/lotes-seguintes-resultado.md).

## Reproduza em um comando

O kit traz os corpos dos pedidos prontos, sem nada da máquina onde foram gravados. Com Node 20 ou mais novo e a chave na variável `MARITACA_API_KEY`:

```
cd kit
node reenvio/reenviar.mjs --config reenvio/casos/rodada.json
node reenvio/tabela.mjs ../execucoes/reenvios/casos --comparar p2-dezoito-ciclos,p2-sem-ciclos
```

São 120 pedidos curtos, que custam alguns centavos de real. As medidas de referência e a explicação de cada caso estão em [`kit/reenvio/casos/`](kit/reenvio/casos/LEIA-ME.md).

## Como os testes são feitos

Os testes sobem por camadas, da mais transparente à mais parecida com o uso real. Um defeito é atribuído à camada mais baixa em que aparece.

```mermaid
flowchart LR
    A["S5-nano local<br>texto bruto do modelo"] --> B["API direta<br>um pedido por pergunta"]
    B --> C["Agente mínimo<br>Chat Completions e Responses"]
    C --> D["Pi limpo<br>sem extensões"]
    D --> E["Pi carregado<br>instruções longas e muitas ferramentas"]
```

- As tarefas são geradas por semente e têm um verificador automático que diz quanto foi concluído. A principal é uma cadeia de passos em que cada arquivo traz a instrução do passo seguinte, o que mostra em que passo o modelo para.
- Um gravador guarda o que passou no fio em cada pedido. Assim, cada parada tem a prova do que a API devolveu.
- Antes de cada lote ficam escritos a medida principal, a comparação, o número de repetições e como o resultado será lido. Os pré-registros estão ao lado dos resultados, e os desvios são declarados.
- Todo o conteúdo enviado à API é sintético. Das sessões de uso real saem só contagens.

A camada do `S5-nano` local ainda não rodou.

## O que está neste repositório

| Onde | O que é |
|---|---|
| [PLANO.md](PLANO.md) | Perguntas, hipóteses, método, orçamento, limites de conduta e o que mudou no debate do plano |
| [LINHA-DO-TEMPO.md](LINHA-DO-TEMPO.md) | Cada passo, com data e hora |
| [resultados/volta-1/](resultados/volta-1/) | Um pré-registro e um resultado por experimento: piloto, três lotes, primeira reamostragem, contexto grande, histórico semeado (cinco rodadas e uma correção), execuções inteiras com o prefixo semeado e campos de amostragem |
| [kit/](kit/LEIA-ME.md) | O kit de reprodução: servidor que imita a API, gravador de tráfego, tarefas com verificador, agente mínimo, bancada, perfis do Pi, sondas de compatibilidade, reenvio de pedidos gravados e análise. Não tem dependências além do Node |

## O que falta

- Medir no Pi, em execuções inteiras, as duas saídas do lado do agente: descartar a resposta que parou e refazer o pedido, e refazê-lo com `tool_choice: "required"`.
- Testar a hipótese do raciocínio que não volta ao modelo: o Pi pela Responses API, devolvendo o raciocínio cifrado, contra a Chat Completions.
- Rodar o `S5-nano` local, onde dá para ver o texto bruto gerado e mudar a penalidade de presença.
- Repetir as medidas em tarefas com marcos naturais, mais parecidas com trabalho de verdade.

## Limites

- As tarefas da bancada são sintéticas e mecânicas. O efeito do histórico foi medido em dois pontos de duas conversas e confirmado em execuções inteiras de uma tarefa.
- As paradas plantadas no histórico foram escritas para o experimento. Nas execuções inteiras, as paradas seguintes são do próprio modelo.
- A amostra de uso real que deu origem ao trabalho é pequena, de um dia num só ambiente.
- No `S5` e no `S5-br-sp`, quem olha de fora vê o mesmo fluxo quando o modelo encerra o turno e quando o serviço encerra a resposta. Só a Maritaca confirma qual dos dois aconteceu, pelos registros do servidor.
- O modelo pode mudar no servidor. Cada resultado leva data e hora.

## Para a equipe da Maritaca

Se algo aqui estiver errado ou sem contexto, abram uma [issue](https://github.com/juniormaciel10/investigacao-s5/issues). Os identificadores dos pedidos de cada achado ficam guardados e podem ser enviados em particular, para conferência nos registros do servidor. Algumas observações sobre contagem de tokens e uma resposta fora do comum foram separadas para serem enviadas só em particular.

## Como este trabalho é feito

A investigação é conduzida por um agente de IA (Claude Fable 5.2, rodando no próprio Pi) sob a direção do autor do repositório, que definiu o objetivo e acompanha as etapas. Antes de o trabalho começar, o plano foi contestado por três modelos, cada um num contexto novo: Claude Fable 5.2, GPT-6.1 Sol e GPT-6 Astra. Toda publicação passa por uma varredura automática e por um revisor independente. Ainda assim pode haver erro, e quem encontrar um pode abrir uma issue.
