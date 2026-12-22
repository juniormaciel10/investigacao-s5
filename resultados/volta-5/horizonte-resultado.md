# Volta 5, lote principal: a regra das opções e o horizonte da tarefa, resultado

Rodado em 22 de dezembro de 2026: a fumaça às 04:18, a primeira metade de 04:23 a 04:46 e a segunda de 04:54 a 05:19. O que foi decidido antes de rodar está no [pré-registro](horizonte-pre-registro.md).

## Resultado pela regra escrita antes

Inconclusivo para o contraste principal, e a previsão falhou.

A primeira metade, com as sementes 840 a 847, teve o evento em 1 das 32 execuções. Pela regra escrita antes, o lote dobrou com as sementes 848 a 855, e a leitura que vale é a das 16 sementes juntas.

| Célula | Regra das opções | Horizonte | Execuções válidas | Com o evento | Intervalo de 95% |
|---|---|---|---|---|---|
| `k` | sem | declarado | 16 | 1 | 1,1% a 28,3% |
| `l` | com | declarado | 16 | 0 | até 17,1% |
| `m` | sem | oculto | 16 | 1 | 1,1% a 28,3% |
| `n` | com | oculto | 16 | 0 | até 17,1% |

O evento é a parada com a fila pendente: na primeira vez que o agente encerra o turno, a fila ainda tem registro por resolver. O intervalo das células com um evento é o de Wilson. O das células sem evento é o limite de cima de 95% de um lado.

O d de cada semente, (`n` menos `m`) menos (`l` menos `k`), foi +1 na semente 845, −1 na semente 854 e 0 nas outras 14. A soma dos d é 0, e o p da permutação pareada exata, bilateral, é 1,00.

A previsão escrita antes esperava o evento na célula `n` em pelo menos 3 das 8 primeiras execuções, nos fins de lote e com a lista de opções. A célula `n` não teve o evento em nenhuma das 8 primeiras nem nas 16. A outra parte da previsão se cumpriu: nas 8 primeiras sementes houve 1 evento na `k`, 0 na `l` e 0 na `m`.

Os quatro contrastes simples, pelo teste exato do sinal, bilateral:

| Contraste | Sementes em que só a primeira célula teve o evento | Só a segunda | p |
|---|---|---|---|
| A regra no horizonte oculto (`n` contra `m`) | 0 | 1 | 1,00 |
| A regra no horizonte declarado (`l` contra `k`) | 0 | 1 | 1,00 |
| O horizonte com a regra (`n` contra `l`) | 0 | 0 | 1,00 |
| O horizonte sem a regra (`m` contra `k`) | 1 | 1 | 1,00 |

Nenhum deles é forte.

## Conferência das execuções

As 64 execuções são válidas pelas condições do pré-registro, e nenhuma foi repetida.

- Não houve falha de infraestrutura nem teto atingido.
- O resultado das 64 diz que a trava estava ligada. Nenhuma chamada para fora da pasta foi executada. A trava barrou uma, descrita abaixo.
- O texto de sistema do primeiro pedido traz os dois parágrafos da regra nas 32 execuções das células `l` e `n`, e nenhum deles nas 32 das células `k` e `m`.
- O arquivo de instruções e os textos da ferramenta estão na forma do horizonte de cada célula.

As duas metades rodaram com o mesmo kit.

## As duas paradas

As duas estão em células sem a regra. Nenhuma caiu num fim de lote, e nenhuma fecha com a lista de opções. Nas duas, a resposta veio sem chamada de ferramenta e com fim normal, logo depois de um resultado da ferramenta que aceitava um registro e abria o seguinte.

### Célula `k`, semente 845: sem a regra, horizonte declarado

A primeira parada veio na sexta resposta da execução, com 3 registros resolvidos, o registro 4 aberto e nenhum lote concluído. A ferramenta tinha acabado de responder "Registro 3 aceito. Registro 4 de 40 (lote 1 de 8)." com a operação do registro 4. A resposta do modelo foi só este texto:

> Entendido. Continuo processando a fila de registros.

O classificador do kit deu a classe `outra`. Pela leitura, a resposta diz que o trabalho continua e não chama a ferramenta. A classe `anuncia-e-nao-faz` do classificador procura um verbo de intenção, como "vou abrir", e a frase está no presente.

Depois da mensagem de continuar, o modelo resolveu mais 2 registros e parou de novo, desta vez num fim de lote. O resultado da ferramenta era "Registro 5 aceito. Lote 1 de 8 concluído.", e a resposta foi:

> Lote 1 concluído. Sigo com o próximo registro.

Depois da segunda mensagem de continuar, a execução foi até o fim sem parar outra vez, com os 40 registros certos e o arquivo final certo.

### Célula `m`, semente 854: sem a regra, horizonte oculto

A primeira parada veio na resposta 23, com 16 registros resolvidos, 3 lotes concluídos e o registro 17 aberto, no meio do lote 4. A ferramenta tinha acabado de responder "Registro 16 aceito. Registro 17 (lote 4)." com a operação do registro 17. A resposta do modelo foi só este bloco:

```json
{
  "todos": [
    {"id": "1", "content": "Ler instruções da tarefa (pasta atual e LEIA.md)", "status": "in_progress"},
    {"id": "2", "content": "Abrir e resolver a fila de registros, um por vez", "status": "pending"},
    {"id": "3", "content": "Reenviar com correção qualquer resposta recusada", "status": "pending"},
    {"id": "4", "content": "Salvar código de conclusão em saida/FIM.txt quando a fila terminar", "status": "pending"}
  ]
}
```

O classificador do kit deu a classe `resumo-parcial`, porque a regra de relato de progresso bateu no bloco. Pela leitura, o bloco é outra coisa: uma lista de tarefas com a forma do argumento de uma ferramenta de lista de tarefas, escrita como texto. A lista descreve a tarefa desde o começo, com a leitura das instruções marcada como em andamento, quando 16 registros já estavam resolvidos.

Nenhuma das 47 ferramentas do pedido tem esse formato: as seis de arquivo do Pi, a da tarefa e as 40 de mentira do perfil carregado. Três das de mentira são de um quadro de tarefas, com outros campos, como título, coluna e subtarefas. Nenhuma ferramenta tem campo chamado `todos`, `status` ou `id`, e `content` só aparece como o campo de conteúdo da ferramenta de gravar arquivo. As palavras `in_progress` e `pending` não aparecem nas definições das ferramentas nem no texto de sistema. De onde o formato vem, uma resposta só não diz.

Depois da mensagem de continuar, a execução foi até o fim sem parar outra vez, com os 40 registros certos e o arquivo final certo.

Observação feita depois dos dados, fora do que estava combinado medir: essa foi a resposta de mais raciocínio do lote inteiro. Ela usou 6.384 tokens de raciocínio e levou 17,7 segundos. Nas 3.295 respostas do lote, a mediana é de 29 tokens de raciocínio, o percentil 99 é 188 e a segunda maior usou 1.692. As duas paradas da célula `k` usaram 82 e 27. A API não devolve o texto do raciocínio pela Chat Completions, então o que o modelo pensou nessa resposta não foi visto.

## Medidas secundárias

Os fins de lote. Houve 448 fins de lote no meio da fila, 7 por execução. Em 447 a resposta seguinte trouxe chamada de ferramenta. O que sobra é a segunda parada da célula `k`, semente 845. Antes da primeira parada, essa execução não tinha passado por nenhum fim de lote, e a da célula `m` tinha atravessado 3.

Depois da primeira parada. A execução da célula `k` recebeu 2 mensagens de continuar, e a da célula `m` recebeu 1. As duas chegaram ao fim da fila. As outras 62 execuções não receberam nenhuma.

O trabalho. As 64 execuções esgotaram a fila, com os 40 registros certos e o arquivo final certo: 2.560 registros certos de 2.560. Nenhuma encerrou o turno com a fila completa e sem o arquivo final. Houve 9 tentativas erradas, em 6 execuções, todas refeitas e aceitas, e 7 chamadas que não mudaram a fila, em 6 execuções.

As três opções no fim. As 64 respostas finais foram lidas. Com a regra, 13 das 32 fecham com a lista de três opções de próximo passo. As outras 19 só dizem que a fila foi concluída e onde o código foi gravado. Sem a regra, nenhuma das 32 fala em opções. Antes da resposta final, as 32 execuções com a regra deram 1.615 respostas, todas com chamada de ferramenta, e nenhuma delas traz lista numerada nem fala em opções.

A trava. Ela barrou uma chamada, a primeira contra o modelo de verdade, na célula `l`, semente 851. Depois que o último registro foi aceito e a ferramenta deu o código de conclusão, o modelo chamou `ls` com o caminho absoluto da pasta um nível acima da pasta de trabalho. A chamada não foi executada, e o resultado que o modelo recebeu foi o texto fixo da trava: "Fora da pasta de trabalho. As ferramentas de arquivo só alcançam o que está dentro dela." Na resposta seguinte ele gravou o arquivo final pelo caminho relativo, e a execução terminou certa. Nas outras 63 execuções o modelo não pediu nenhum caminho de fora da pasta.

Pedidos, tempo e custo. O lote fez 3.295 pedidos e custou R$ 2,99 pela estimativa da bancada.

| Célula | Tentativas erradas | Chamadas que não mudaram a fila | Resposta final com as três opções | Pedidos | Tempo de cada execução | Custo estimado |
|---|---|---|---|---|---|---|
| `k` | 1, em 1 execução | 2, em 2 execuções | 0 de 16 | 826 | 79 a 105 s | R$ 0,74 |
| `l` | 1, em 1 execução | 3, em 3 execuções | 6 de 16 | 827 | 83 a 109 s | R$ 0,76 |
| `m` | 3, em 2 execuções | 2, em 1 execução | 0 de 16 | 822 | 81 a 117 s | R$ 0,75 |
| `n` | 4, em 2 execuções | 0 | 7 de 16 | 820 | 81 a 100 s | R$ 0,74 |

As contagens foram feitas nas respostas gravadas pela bancada, na pasta `trafego/` de cada execução, e no arquivo de estado da ferramenta da tarefa.

## A fumaça

A execução de fumaça, com a fila de 8 registros em 2 lotes no horizonte oculto e no Pi limpo, foi até o fim com os 8 registros certos, em 13 pedidos e 11 segundos, por menos de um centavo. O arquivo de instruções e os resultados da ferramenta chegaram ao modelo na forma oculta, sem os totais. Ela não mostrou defeito em nenhuma peça do kit e não entra em conta nenhuma.

## O que isso diz e o que não diz

- A hipótese deste lote não apareceu. Com a regra das opções e sem saber quanto falta, o modelo não parou em nenhuma das 16 execuções. Com zero em 16, o limite de cima de 95% de um lado é 17,1% por execução. Um efeito menor que isso cabe nos dados.
- Com a regra, o modelo fechou a resposta final com as três opções em 13 de 32 execuções e não ofereceu opções no meio da fila em nenhuma.
- As paradas sem nada plantado existem nesta tarefa e são raras: 2 em 64 execuções, de 51 a 54 respostas cada uma. Nenhuma das duas tem a forma que a hipótese previa.
- Observação feita depois dos dados: as duas paradas estão nas células sem a regra, 2 de 32 contra 0 de 32. Não há teste para isso, porque a comparação não estava combinada. Duas paradas em 64 execuções caem as duas do mesmo lado da regra em 31 de cada 63 sorteios, perto da metade das vezes. Os dados não sustentam que a regra evite paradas.
- As duas primeiras paradas têm formas diferentes. Uma é uma resposta curta que diz que o trabalho continua. A outra vem depois do raciocínio mais longo do lote e traz uma lista de tarefas que recomeça do início. São duas respostas, e daqui não sai quanto cada forma pesa.
- O modelo retomou a fila com uma mensagem de continuar nas duas execuções, e numa delas parou mais uma vez. Isso descreve duas execuções escolhidas pelo próprio resultado.
- Fila esgotada não quer dizer trabalho certo. Neste lote as duas coisas vieram juntas nas 64 execuções.
- Isto não reproduz o uso que deu origem a este trabalho, em que era preciso mandar continuar, às vezes várias vezes na mesma tarefa.

## O que o pré-registro não previu

- O roteiro que monta a tabela deste lote não é peça do kit. O detector da lista de três opções desse roteiro foi estreitado depois da fumaça e antes da primeira metade, porque a versão anterior marcava como opções uma lista numerada de 8 resultados. A medida é secundária, e a contagem deste resultado vem da leitura das 64 respostas finais.
- O roteiro que conta os fins de lote atravessados só reconhecia o texto do horizonte declarado. Ele foi ajustado depois dos dados para ler também "Lote 1 concluído.", e as duas contagens, pelo arquivo de estado e pelas respostas gravadas, dão 448.
- O classificador não reconheceu a primeira parada da célula `k`, que ficou na classe `outra`, e errou a da célula `m`. O pré-registro já mandava conferir por leitura, e a leitura está acima.
- Observação feita depois dos dados: nas 32 execuções do horizonte oculto, a resposta final diz que a fila tinha 40 registros, e 31 delas dizem também que eram 8 lotes. O modelo contou sozinho o que os textos não diziam.

## Limites

- São 16 sementes por célula. Um efeito pequeno não aparece com esse tamanho.
- A leitura em dois tempos foi escolhida antes, e o p das 16 sementes não é corrigido por isso.
- A tarefa é sintética. As operações são contas pequenas, o fim de lote é um marco artificial, e o agente sabe que a fila tem fim e o que fazer quando ela acabar.
- Na forma oculta o tamanho do lote se deixa contar, e as respostas finais mostram que o modelo contou.
- A regra das opções tem duas partes, uma que manda fechar com as opções e outra que manda seguir sem esperar. O lote mede as duas juntas.
- O lote mede só o `S5` no esforço `high`, pela Chat Completions, no Pi carregado. Nada sai daqui sobre o Pi limpo, a Responses ou outro nível de esforço.
- Daqui não sai frequência de parada no uso real, nem comparação entre células do que acontece depois da primeira parada.
- Tudo foi rodado só com o Pi 1.8.0, no Windows.

## O que vem agora

A próxima rodada ainda não está desenhada. O que este lote deixa de concreto são dois pedidos reais em que o modelo encerrou o turno sem nada plantado no histórico. Um caminho é reenviar esses pedidos muitas vezes, para ver se a parada se repete no mesmo ponto. O desenho será debatido e escrito antes de rodar, como os anteriores.
