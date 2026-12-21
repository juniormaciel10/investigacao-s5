# Investigação S5

Os modelos S5 da Maritaca param no meio de tarefas longas quando trabalham dentro de um agente de código? Esta investigação mede isso no [Pi](https://github.com/earendil-works/pi), procura a causa, testa correções e registra os outros defeitos que aparecerem. O material é feito para a equipe da Maritaca e para quem usa os modelos dela em agentes: cada achado vem com um roteiro que qualquer pessoa consegue rodar. É um trabalho independente, sem vínculo com a Maritaca AI.

## Estado em 21 de dezembro de 2026

| | |
|---|---|
| Fase | Preparação. A bancada de testes está em construção e é validada contra um servidor de mentira antes de qualquer gasto |
| Testes contra a API | Nenhum ainda |
| Achados confirmados | Nenhum ainda |
| Gasto na API | R$ 0,00 de um teto de R$ 35,00 |

O [plano](PLANO.md) está fechado. A [linha do tempo](LINHA-DO-TEMPO.md) registra cada passo, e este resumo muda a cada novidade.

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

## O que se sabe antes de testar

Os números abaixo ordenaram as hipóteses. Eles vêm de uma amostra pequena, de um dia de trabalho num só ambiente, e ainda não permitem concluir nada.

Em três sessões do Pi, com o raciocínio no nível alto, os modelos S5 e S5-br-sp deram 414 respostas e encerraram o turno 151 vezes. Não houve erro de API, corte por limite de saída nem resposta vazia. Na sessão de desenvolvimento de software, os 41 fins de turno foram classificados por regra. As marcas se sobrepõem, e a revisão manual ainda não foi feita.

| No fim do turno, o modelo | Vezes |
|---|---|
| Anunciou a próxima ação e encerrou sem chamar a ferramenta | 6 |
| Fechou com uma lista de opções pedida pelas instruções do ambiente e ficou esperando, embora as mesmas instruções mandem seguir | 28 |
| Pediu confirmação para continuar | 8 |
| Recebeu em seguida uma mensagem curta do usuário empurrando | 10 |

Três fatos públicos pesam na explicação:

- A documentação da Maritaca diz que, em fluxos com chamada de funções, o raciocínio do modelo deve ser devolvido na chamada seguinte: "Sem eles o modelo recomeça o raciocínio a cada etapa e gasta mais tokens" ([página de raciocínio](https://github.com/maritaca-ai/maritalk-api/blob/6aaf539e58c3ef3dc8ba740afb478817f839dbac/documentation/docs/pt/raciocinio.md)).
- Pela documentação, no S5 esse raciocínio vem cifrado e é entregue pela Responses API. A página de primeiros passos, na seção sobre o ajuste do raciocínio, cujos exemplos usam a Chat Completions, diz: "Só a resposta final é devolvida; o raciocínio fica interno" ([primeiros passos com o S5](https://github.com/maritaca-ai/maritalk-api/blob/6aaf539e58c3ef3dc8ba740afb478817f839dbac/documentation/docs/pt/primeiros-passos-s5.md)). O Pi estava configurado pela Chat Completions, um dos caminhos que ele oferece para um provedor compatível com a OpenAI.
- O cartão do [S5-nano](https://huggingface.co/maritaca-ai/S5-nano), o modelo de pesos abertos da família, afirma que ele "was trained with reasoning from previous turns retained in the conversation history".

## As hipóteses principais

1. O modelo, ou a camada que o serve, encerra a resposta depois do texto que anuncia a ação.
2. Sem o raciocínio dos passos anteriores no histórico, o modelo perde o fio da tarefa e para.
3. Instruções longas do ambiente, com uma regra de fechar a resposta com opções, levam o modelo a parar para oferecê-las.

As outras hipóteses, o que cada uma prevê e como é testada estão na [seção 4 do plano](PLANO.md#4-hipóteses).

## Como os testes são feitos

Os testes sobem por cinco camadas, da mais transparente à mais parecida com o uso real. Um defeito é atribuído à camada mais baixa em que aparece.

```mermaid
flowchart LR
    A["S5-nano local<br>texto bruto do modelo"] --> B["API direta<br>um pedido por pergunta"]
    B --> C["Agente mínimo<br>Chat Completions e Responses"]
    C --> D["Pi limpo<br>sem extensões"]
    D --> E["Pi carregado<br>instruções longas e muitas ferramentas"]
```

- As tarefas são geradas por semente e têm um verificador automático que diz quanto foi concluído. A principal é uma cadeia de passos em que cada arquivo traz a instrução do passo seguinte, o que mostra em que passo o modelo para.
- Um gravador guarda o que passou no fio em cada pedido. Assim, cada parada tem a prova do que a API devolveu.
- Antes de cada lote ficam escritos aqui a medida principal, a comparação e o número de repetições. Os resultados saem como contagens com intervalo de confiança.
- Um achado só é publicado com pelo menos três reproduções e um roteiro de um comando.

O trabalho anda em voltas: escolher as hipóteses de maior valor, rodar o experimento, conferir o resultado contra o tráfego gravado, publicar e decidir a volta seguinte.

## O que está neste repositório

| Arquivo | O que é |
|---|---|
| [PLANO.md](PLANO.md) | Perguntas, hipóteses, método, orçamento e o que mudou no debate do plano |
| [LINHA-DO-TEMPO.md](LINHA-DO-TEMPO.md) | Cada passo, com data e hora |

Entram conforme ficarem prontos: o kit de reprodução (`kit/`), um arquivo por achado (`achados/`), os dados de cada volta (`resultados/`), a configuração do Pi que funcionou (`guia-pi/`) e o resumo para a equipe da Maritaca (`para-maritaca/`).

## Limites

- A amostra de uso real é pequena e as tarefas da bancada são sintéticas. O que a bancada não reproduzir fica marcado como inconclusivo.
- No S5 e no S5-br-sp, quem olha de fora vê o mesmo fluxo quando o modelo encerra o turno e quando o serviço encerra a resposta. Só a Maritaca confirma qual dos dois aconteceu, pelos registros do servidor. No S5-nano, que roda local, dá para ver.
- O modelo pode mudar no servidor durante a investigação. Cada resultado leva data, e uma medida de referência se repete em todos os lotes.

## Para a equipe da Maritaca

Se algo aqui estiver errado ou sem contexto, abram uma [issue](https://github.com/juniormaciel10/investigacao-s5/issues). Os identificadores dos pedidos de cada achado ficam guardados e podem ser enviados em particular, para conferência nos registros do servidor.

## Como este trabalho é feito

A investigação é conduzida por um agente de IA (Claude Fable 5.2, rodando no próprio Pi) sob a direção do autor do repositório, que definiu o objetivo e acompanha as etapas. Antes de o trabalho começar, o plano foi contestado por três modelos, cada um num contexto novo: Claude Fable 5.2, GPT-6.1 Sol e GPT-6 Astra. Toda publicação passa por uma varredura automática e por um revisor independente. Ainda assim pode haver erro, e quem encontrar um pode abrir uma issue.
