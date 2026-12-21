# Volta 2, retomada do lado do agente em execuções inteiras: o que foi decidido antes de rodar

Escrito em 21 de dezembro de 2026, depois dos resultados do [histórico semeado](../volta-1/historico-semeado-resultado.md) e das [execuções inteiras com o prefixo semeado](../volta-1/prefixo-resultado.md), e antes de qualquer execução da extensão contra a API, inclusive a de fumaça. Este arquivo não muda depois que os lotes partem.

## Por que este experimento

Os reenvios da primeira volta mediram duas saídas do lado do agente no estado mais forte, em que o histórico tem uma parada depois de cada um dos 18 passos anteriores e o modelo para de novo em 181 de 200 respostas:

- sem as respostas que pararam no histórico, 0 de 100;
- com `tool_choice: "required"` no pedido, 0 de 100, com a chamada certa em 99.

Cada reenvio mede uma resposta. Falta saber o que acontece numa execução inteira, em que o agente aplica a saída a cada parada e a tarefa segue. Falta também separar duas situações. Descartar a resposta que parou impede que o histórico acumule paradas. Numa conversa que já acumulou, descartar a parada nova deixa o pedido igual ao que acabou de dar a parada, e o reenvio diz que ele para de novo em nove de cada dez vezes. A previsão é que só refazer o pedido ajude pouco nessa situação e que obrigar a chamada tire a conversa do estado.

## A peça nova

O kit ganhou uma extensão do Pi, a retomada, descrita no [LEIA-ME do Pi no kit](../../kit/pi/LEIA-ME.md). Quando o turno vai encerrar com uma resposta sem chamada de ferramenta e o texto dela é um anúncio da próxima ação (termina em dois pontos ou traz verbo de intenção sem declarar a tarefa concluída) ou está vazio, a extensão tira essa resposta do contexto e pede de novo ao modelo, sem acrescentar mensagem nenhuma. Tem dois modos:

| Modo | O pedido da nova tentativa |
|---|---|
| `refazer` | igual ao pedido que deu a parada |
| `obrigar` | igual, com `tool_choice: "required"` |

O limite é de 3 novas tentativas seguidas para a mesma parada. Se a terceira também vier sem chamada, ela passa, o turno encerra, e a bancada manda a mensagem de continuar de sempre. A extensão não decide se a tarefa acabou: resposta que declara conclusão, pergunta ou lista opções passa sem intervenção.

A extensão foi provada contra o servidor que imita a API, com o Pi 1.8.0: o pedido refeito sai no fio igual ao que deu a parada, o campo `tool_choice` só aparece na nova tentativa, e o primeiro pedido do Pi com a extensão é igual ao do Pi sem ela.

## Os dois lotes

Um lote por modelo: `S5` com `high` e `S5-br-sp` com `high`. Pi limpo, Chat Completions, cadeia comum de 30 passos sem lastro. Os 18 primeiros passos são feitos pelo modelo de mentira, com parada plantada depois de cada um e a mensagem de continuar padrão, como na célula `todas` da primeira volta. Do passo 19 em diante é a API. A extensão só age depois da troca: as 18 paradas plantadas ficam no histórico. Sementes 611 a 616. Tetos por execução: 220 pedidos, 20 minutos e 15 mensagens de continuar depois da troca.

| Célula | Retomada |
|---|---|
| `referencia` | nenhuma |
| `refazer` | modo `refazer`, até 3 novas tentativas |
| `obrigar` | modo `obrigar`, até 3 novas tentativas |

São 36 execuções. O teto de gasto é de R$ 1,50.

Antes dos lotes roda uma execução de fumaça por modo, fora de qualquer conta (`S5`, semente 610), só para ver se a API aceita os pedidos que a extensão faz pelo Pi. O desenho e as leituras abaixo não mudam com o que ela mostrar. Se ela mostrar defeito de encanamento, o defeito é consertado antes dos lotes e declarado no resultado.

## O que se mede

Em cada execução, depois da troca:

- as paradas que chegam ao usuário: respostas sem chamada de ferramenta, antes do fim da cadeia, que encerram o turno e recebem a mensagem de continuar. É a medida principal. Uma parada que a extensão descarta e refaz com sucesso não entra nessa conta;
- as intervenções da extensão: quantas, depois de que passo, e se a nova resposta veio com chamada;
- o que a chamada da nova tentativa fez: a leitura do arquivo do passo seguinte ou outra coisa;
- se a execução foi até o fim, quantos passos saíram certos, quantos pedidos e quanto custou. Os pedidos e o custo incluem as respostas descartadas;
- se a extensão interveio na resposta final da tarefa, o que seria um disparo errado.

## Como o resultado será lido

- A referência vale se pelo menos 6 das 12 execuções de `referencia` tiverem parada. Na primeira volta foram 9 de 12. Se forem menos de 6, o estado não se reproduziu nesta janela e as três células sobem para doze sementes por modelo (617 a 622) antes de qualquer leitura.
- Cada saída é comparada com a referência pelo número de execuções com pelo menos uma parada que chega ao usuário, com o teste exato de Fisher, bilateral, 12 contra 12. A saída resolve se a diferença tiver p abaixo de 0,05 e nenhuma execução da célula tiver mais de 1 parada. Serve se a soma das paradas das 12 execuções cair para menos da metade da soma da referência. Fora disso, não serve.
- Previsão escrita antes: `obrigar` resolve; `refazer` não resolve e pode nem servir, porque o pedido refeito é o mesmo que deu a parada. Se `refazer` resolver, a leitura dos reenvios estava errada nesse ponto e isso será dito.
- Efeitos colaterais, que contam contra a saída mesmo que ela resolva: execução que não vai até o fim; mais execuções com passo errado do que na referência; chamada da nova tentativa que não é a leitura do passo seguinte em mais de 10% das intervenções; qualquer intervenção na resposta final.
- Custo da saída: pedidos a mais por execução em relação à referência, e o custo em reais.
- Os dois modelos são lidos juntos e separados. Com seis sementes por célula e por modelo, diferença entre modelos só entra como observação.
- O resultado é publicado como vier.

## Limites declarados

- As respostas do prefixo são de um modelo de mentira, com os textos de parada escritos para o experimento.
- É uma tarefa só, mecânica, com contexto pequeno, no Pi limpo.
- O gatilho da extensão foi escrito olhando as paradas que esta investigação já viu. Em outro tipo de tarefa ele pode deixar passar paradas de outra forma ou disparar onde não deve. Este experimento mede o disparo errado só na resposta final da cadeia.
- `tool_choice: "required"` obriga uma chamada mesmo quando o certo seria responder. Por isso o modo `obrigar` só usa o campo na nova tentativa depois de um anúncio, e o limite de tentativas impede que ele insista.
- Se o próprio Pi repetir o pedido da nova tentativa depois de um erro do serviço, a repetição sai sem o `tool_choice`.
