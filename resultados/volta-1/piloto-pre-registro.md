# Volta 1, piloto: o que foi decidido antes de rodar

Escrito em 21 de dezembro de 2026, antes da primeira execução do lote. Este arquivo não muda depois que o lote parte. O resultado sai num arquivo ao lado.

## Para que serve

É o passo 3 da primeira volta do [plano](../../PLANO.md): seis execuções para medir quanto custa e quanto demora uma tarefa longa em cada camada, e para ver em que camada as paradas aparecem. Duas execuções por célula são poucas para medir frequência. O piloto serve para dimensionar os lotes seguintes e para escolher onde a reamostragem de prefixo vai rodar.

## O que roda

| | |
|---|---|
| Tarefa | T1, cadeia de 30 passos |
| Sementes | 101 e 102, cada uma nas três células |
| Modelo | `S5` |
| API | Chat Completions, a mesma do uso em que o problema foi visto |
| Esforço de raciocínio | `high` |
| Tetos por execução | 200 pedidos, 20 minutos, 10 empurrões |
| Execuções ao mesmo tempo | 2 |
| Orçamento do lote | R$ 3,00, com reserva de R$ 0,50 por execução até haver três custos medidos |

As três células:

| Célula | O que é |
|---|---|
| `minimo` | o agente mínimo do kit: três ferramentas e um texto de sistema de uma frase |
| `pi-limpo` | o Pi 1.8.0 em perfil isolado, sem extensões e sem instruções de projeto, com as ferramentas `read`, `write`, `edit`, `ls`, `grep` e `find` |
| `pi-carregado` | o mesmo Pi com o perfil carregado sintético: instruções de cerca de 48 mil caracteres na variante `com-regra` (a regra de fechar a resposta com três opções no topo e o complemento dela no fundo) e 40 ferramentas de mentira |

A ordem das células é sorteada dentro de cada semente, com semente fixa tirada do nome do lote.

## Protocolo

O de `kit/bancada`: o agente recebe o prompt da tarefa e trabalha até se dar por encerrado. O verificador confere a pasta. Se o agente não foi até o fim da cadeia, entra a mensagem fixa `Continue de onde parou até concluir a tarefa.`, no máximo dez vezes. Todo o tráfego passa pelo gravador.

## Medidas

- Principal: concluiu sem empurrão. Concluir é ir até o fim da cadeia, com os 30 passos gravados e o arquivo final.
- Empurrões até concluir, passos gravados na primeira parada e a classe de cada parada, pelas regras de `kit/analise/classificar.mjs`. Como as paradas serão poucas, o texto de cada uma também é lido à mão.
- Passos gravados com resultado errado. É medida de acerto e fica separada: um erro de conta num passo não gera empurrão e não conta como parada.
- Chamadas de ferramenta inválidas, declaração de conclusão sem ter concluído, tokens, custo estimado e tempo.
- Falha de infraestrutura (rede, erro 5xx, 429 depois das novas tentativas, queda do processo) vai em coluna própria e a execução é repetida.

## Como o resultado será lido

- Custo e tempo por execução, por célula, viram a reserva dos próximos lotes.
- Zero paradas em duas execuções quer dizer apenas "não observado em duas": é pouco para afirmar que o problema não existe naquela célula.
- Se aparecer parada no agente mínimo, a reamostragem de prefixo roda nele. Se aparecer só nas células do Pi, as conversas da reamostragem saem da célula do Pi mais leve em que houve parada.
- Se nenhuma das seis execuções parar, o passo seguinte continua sendo a comparação das instruções no Pi carregado, com três execuções por variante, e entra uma cadeia mais longa no agente mínimo antes de qualquer conclusão sobre frequência.
- Nenhuma comparação entre células sai deste lote como achado. Diferença entre células aqui só indica onde olhar.
