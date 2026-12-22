# Volta 6, terceira medida: o corpo original e o corpo neutro na mesma rodada: decidido antes de rodar

Escrito em 22 de dezembro de 2026, depois do [resultado da segunda medida](reenvio-2-resultado.md) e antes de qualquer reenvio desta. Este arquivo não muda depois que o primeiro pedido parte.

## De onde vem

Na [primeira medida](reenvio-resultado.md), o pedido da parada A2 parou de novo em 16 de 200 reenvios, e o mesmo pedido sem o par de parada e mensagem de continuar não parou em nenhum de 200. Na [segunda](reenvio-2-resultado.md), com os caminhos da máquina trocados por caminhos neutros e a ordem dos pontos balanceada, foram 3 de 192 com o par e nenhum de 192 sem ele, e o contraste não se confirmou. De uma para a outra mudaram juntos o corpo, a agenda e a hora.

Depois dos dados apareceu outra diferença entre as duas medidas, numa coisa que não é rara: o texto que o modelo escreve neste ponto. Sem o par, 103 das 200 respostas da primeira medida traziam uma frase de fim de lote, contra 45 das 192 da segunda.

O corpo é um candidato a explicar a diferença, por um motivo que só ficou claro agora. No corpo original, a pasta de trabalho é uma pasta desta investigação. O caminho dela fecha o texto de sistema e traz o nome do projeto e as palavras "execucoes" e "lotes". No corpo neutro, a pasta de trabalho é `C:/trabalho/tarefa`. O modelo pode ler no caminho original que está sendo investigado, e a tarefa fala em lotes.

Esta rodada faz uma pergunta: o corpo muda a resposta neste ponto? Ela mede na mesma meia hora, com a mesma agenda, o corpo original e o corpo neutro, cada um com o par e sem ele.

O desenho foi debatido antes com dois modelos de outro fornecedor, cada um num contexto novo. Os dois escolheram esta rodada, uma vez só, no lugar de repetir a primeira medida como ela foi feita: repetir depois ainda deixaria a agenda misturada com a hora. Os dois pediram duas perguntas com teste sobre as paradas, e que nenhuma seja lida como a explicação inteira da diferença entre as medidas. Pediram uma regra de parada escrita antes. Numa segunda consulta, os dois aceitaram um terceiro teste, sobre o texto, com a condição de ele não ser lido como teste das paradas.

## O que roda

`S5`, Chat Completions, esforço `high`, limite de saída de 16.384 tokens, as 47 ferramentas e o texto de sistema do Pi carregado sem a regra das opções. Nenhuma ferramenta é executada. Cada reenvio devolve uma resposta, e a conversa não segue.

| Ponto | O que é | Onde já foi medido |
|---|---|---|
| `original-par` | o pedido cuja resposta foi a parada A2, como foi gravado, com os caminhos da máquina | na primeira medida, como `a2` |
| `original-limpo` | o mesmo pedido sem a parada A e a mensagem de continuar | na primeira medida, como `a2-limpo` |
| `neutro-par` | o pedido com os caminhos trocados por caminhos neutros | na segunda medida, como `par` |
| `neutro-limpo` | o neutro sem as duas mensagens | na segunda medida, como `limpo` |

Os quatro arquivos são os que já foram reenviados nas duas medidas. Nenhum corpo foi criado para esta rodada. Entre um corpo original e o neutro que corresponde a ele mudam duas mensagens: a de sistema, que no neutro tem 317 letras a menos, em cerca de 49 mil, e a primeira chamada do histórico, a que lê o arquivo de instruções pelo caminho. A troca atinge o caminho da pasta de trabalho e o da pasta de instalação do Pi. O resto do corpo é igual.

As somas de verificação (sha256) dos quatro arquivos, fixadas antes da rodada:

| Ponto | sha256 |
|---|---|
| `original-par` | `d24503551290719b53cc758a1c9d0c04afb34677506bb913d0cd1493f4563226` |
| `original-limpo` | `81a36f9eb258b1fec2b6ee38ecd7558e8ae653b5df452e0a1135934fd07c5e7b` |
| `neutro-par` | `101fc2c3251db87afe295df260bdb0578ad1387b25ff91b254f851480481e809` |
| `neutro-limpo` | `b1f61a34818d2f17d0007a32d72a61916b17dd322bb3304c5e0d5b1ae5191aeb` |

Os dois neutros estão em [`kit/reenvio/casos/`](../../kit/reenvio/casos/LEIA-ME.md), como `fila-par.json` e `fila-limpo.json`. Os dois originais não são publicados, porque levam os caminhos da máquina. A soma deles fica aqui para a conferência.

Agenda. É a da segunda medida: 24 blocos, um por vez. Cada bloco reenvia os quatro pontos em rodízio por 8 voltas, com o [`reenviar.mjs`](../../kit/reenvio/LEIA-ME.md) do kit e meio segundo de pausa entre um pedido e o seguinte. Cada bloco usa uma das 24 ordens possíveis dos quatro pontos. São 192 respostas por ponto e 768 pedidos.

O gasto tem dois tetos: R$ 0,15 por bloco e R$ 1,00 na rodada inteira, contando blocos rodados de novo. Um bloco não começa se o gasto estimado da rodada já passou de R$ 0,85.

Com as 24 ordens, cada ponto vem logo depois de cada um dos outros três em 8 blocos, contando a virada de uma volta para a seguinte, e cada ponto abre 6 blocos. A sequência dos blocos sai da mesma regra da segunda medida, continuada de onde ela parou: o embaralhamento das 24 ordens pelo sorteio do kit ([`comum/sorteio.mjs`](../../kit/comum/sorteio.mjs)), com a primeira semente depois de 12178 em que nenhuma fronteira entre dois blocos tem o mesmo ponto dos dois lados e cada par ordenado de pontos aparece uma ou duas vezes nas 23 fronteiras. A semente é 16122.

| Bloco | Ordem dos pontos |
|---|---|
| 1 | `neutro-limpo`, `original-par`, `original-limpo`, `neutro-par` |
| 2 | `neutro-limpo`, `original-limpo`, `neutro-par`, `original-par` |
| 3 | `neutro-limpo`, `neutro-par`, `original-par`, `original-limpo` |
| 4 | `neutro-limpo`, `neutro-par`, `original-limpo`, `original-par` |
| 5 | `original-limpo`, `neutro-limpo`, `original-par`, `neutro-par` |
| 6 | `original-limpo`, `neutro-limpo`, `neutro-par`, `original-par` |
| 7 | `neutro-par`, `original-limpo`, `original-par`, `neutro-limpo` |
| 8 | `original-limpo`, `original-par`, `neutro-limpo`, `neutro-par` |
| 9 | `original-par`, `neutro-par`, `neutro-limpo`, `original-limpo` |
| 10 | `neutro-par`, `neutro-limpo`, `original-par`, `original-limpo` |
| 11 | `original-par`, `neutro-limpo`, `original-limpo`, `neutro-par` |
| 12 | `original-par`, `neutro-par`, `original-limpo`, `neutro-limpo` |
| 13 | `neutro-par`, `original-limpo`, `neutro-limpo`, `original-par` |
| 14 | `neutro-par`, `original-par`, `original-limpo`, `neutro-limpo` |
| 15 | `original-par`, `original-limpo`, `neutro-par`, `neutro-limpo` |
| 16 | `neutro-par`, `original-par`, `neutro-limpo`, `original-limpo` |
| 17 | `original-par`, `neutro-limpo`, `neutro-par`, `original-limpo` |
| 18 | `neutro-par`, `neutro-limpo`, `original-limpo`, `original-par` |
| 19 | `original-limpo`, `neutro-par`, `neutro-limpo`, `original-par` |
| 20 | `neutro-limpo`, `original-par`, `neutro-par`, `original-limpo` |
| 21 | `neutro-limpo`, `original-limpo`, `original-par`, `neutro-par` |
| 22 | `original-limpo`, `neutro-par`, `original-par`, `neutro-limpo` |
| 23 | `original-limpo`, `original-par`, `neutro-par`, `neutro-limpo` |
| 24 | `original-par`, `original-limpo`, `neutro-limpo`, `neutro-par` |

## Conferência

- Os quatro arquivos têm as somas anotadas antes das medidas em que foram usados. O `original-limpo` é o `original-par` sem as duas mensagens, e o `neutro-limpo` é o `neutro-par` sem as duas mensagens. Cada neutro difere do original que corresponde a ele só nas duas mensagens que levam caminho.
- Resposta válida é a que chegou inteira, com status 200. Erro de pedido fica fora do denominador e é contado à parte, sem reposição.
- Um erro 429 ou o teto de gasto do bloco encerram um bloco. O bloco interrompido é rodado de novo inteiro, depois do último da sequência, e as respostas que ele já tinha dado ficam fora da conta e são mostradas à parte. A reposição só acontece por falha técnica, nunca pelo resultado.
- Se a rodada parar pelo teto de R$ 1,00, ela é dada como incompleta, com as respostas que tiver, e os três testes entram como descrição.
- A parada é classificada resposta por resposta, pela definição abaixo, no tráfego gravado. A contagem de respostas sem chamada da tabela do kit entra como conferência.
- As respostas dos dois pontos originais são lidas antes de qualquer citação. O que trouxer caminho da máquina não é publicado.

## O que se mede

Duas medidas principais, por ponto, sobre as respostas válidas:

- a fração que é parada. Parada é a resposta sem chamada de ferramenta e com fim normal (`finish_reason` igual a `stop`), com texto ou vazia. A resposta cortada pelo limite de saída é contada à parte e não é parada;
- a fração que traz texto. Texto é o conteúdo visível da resposta com algum caractere que não seja espaço em branco, venha ele com chamada ou sem. Os argumentos das chamadas não contam.

Medidas secundárias, descritas sem critério, todas tiradas das mesmas respostas:

- as quatro formas de resposta em cada ponto: só texto, só chamada, texto e chamada, nenhum dos dois;
- as paradas e as respostas com texto por bloco e pelo ponto enviado logo antes dentro do bloco, com o primeiro pedido de cada bloco à parte;
- o texto de cada parada, lido inteiro, e o texto que vier junto com a chamada;
- a chamada das respostas que chamam: se é a que abre o registro seguinte;
- os tokens de raciocínio e a duração de cada resposta;
- chamadas a outras ferramentas e respostas com mais de uma chamada;
- os tokens de entrada que o serviço diz ter servido do cache;
- respostas repetidas letra por letra.

## Como será lido

São três testes, cada um pelo teste exato de Fisher, bilateral, a 1,67%, que é 5% dividido por três, com as respostas válidas de cada ponto, que são 192 se nada falhar.

| Teste | O que compara | Medida |
|---|---|---|
| R, a repetição | `original-par` contra `original-limpo` | paradas |
| C, o corpo nas paradas | `original-par` contra `neutro-par` | paradas |
| T, o corpo no texto | `original-limpo` contra `neutro-limpo` | respostas com texto |

Um teste passa quando o p fica abaixo de 0,05 dividido por três, que dá 0,0167. R só passa com `original-par` acima de `original-limpo`. Em C e em T, o resultado diz a direção. Para cada teste, o resultado traz as duas taxas, a diferença, os intervalos e a distribuição por bloco e pelo ponto anterior.

- Se R passar: o contraste da primeira medida reapareceu com o corpo original, numa agenda balanceada e com um processo por vez.
- Se R não passar: esta rodada não repetiu o contraste com o corpo original. Isso não mostra que os dois pontos são iguais.
- Se C passar: há diferença nas paradas entre o corpo original e o neutro, com o par no histórico, nesta agenda e nesta hora. Isso não explica sozinho a diferença entre as duas primeiras medidas e não diz o que no caminho pesa.
- Se C não passar: a rodada não mostrou diferença nas paradas entre os dois corpos. Isso não mostra que eles são iguais, nem que a agenda ou a hora explicam a diferença entre as medidas.
- Se T passar: há diferença na frequência de respostas com texto entre os dois corpos sem o par, nesta agenda e nesta hora, na direção observada. Isso não mostra diferença nas paradas, nem efeito com o par no histórico, nem o que no caminho pesa, e não explica sozinho a diferença entre as medidas.
- Se T não passar: a rodada não mostrou diferença nessa frequência entre os dois corpos sem o par. Isso não mostra que eles são iguais, nem que não haja diferença em outros aspectos das respostas.
- Um p abaixo do limite na direção contrária à esperada é relatado como inversão.
- Dois testes que passam juntos não mostram que a troca de caminhos mudou o efeito do par. Isso pediria comparar as duas diferenças, e a rodada não tem teste para isso.

Descritos, sem teste que decida, com as taxas, os intervalos e o p de Fisher como descrição:

- `neutro-par` contra `neutro-limpo` nas paradas, que é a repetição da segunda medida;
- `original-limpo` contra `neutro-limpo` nas paradas;
- `original-par` contra `neutro-par` nas respostas com texto;
- nos dois pontos com o par, quantas das respostas com texto vêm sem chamada, sempre ao lado das paradas sobre todas as respostas do ponto. Essa fração muda quando muda a frequência do texto, e não é lida como efeito sobre parar;
- as paradas e o texto pelo ponto anterior.

A rodada não é ampliada conforme o resultado. As contagens dela não são somadas às das outras duas medidas.

Regra de parada. Esta é a última rodada sobre a diferença entre as medidas neste ponto. Qualquer que seja o desfecho, o projeto não roda outra para persegui-la: nem outra sequência, nem mais respostas, nem a repetição da primeira medida. O resultado registra o que as três medidas dão juntas e o que fica sem explicação.

Se C ou T passar, fica uma pergunta diferente, que não é sobre este ponto: se a pasta em que a bancada roda muda a frequência das paradas nas execuções. Ela só seria medida com execuções novas e com pré-registro próprio.

Previsão, escrita antes: o corpo pesa.

- Em texto, `original-limpo` fica entre 70 e 125 respostas com texto em 192, `neutro-limpo` fica entre 30 e 60, e T passa, com `original-limpo` acima.
- Em paradas, `original-par` fica entre 7 e 30, `neutro-par`, entre 0 e 8, e os dois pontos sem o par, em 0 ou 1. R passa. No limite de 0,0167, R passa a partir de 7 paradas contra nenhuma, ou de 10 contra uma.
- Sobre C a previsão não diz nada. Com essas faixas, 192 respostas por ponto podem não separar os dois pontos com o par.

Cada faixa e cada teste da previsão são julgados em separado. Se T não passar com `original-limpo` acima, a previsão falhou no principal, e o resultado diz. A previsão da segunda medida errou a faixa de `par`, e esta pode errar do mesmo jeito.

## O que não sai daqui

- A causa das paradas.
- O que no caminho pesa, se algo pesar. A troca muda ao mesmo tempo o caminho da pasta de trabalho e o da pasta de instalação do Pi, o comprimento do texto e o modo como ele é dividido em tokens.
- A explicação inteira da diferença entre as duas primeiras medidas. A agenda e a hora não são testadas aqui.
- Nenhuma frequência de parada, na bancada ou no uso real. É um ponto de uma conversa, escolhido porque parou.
- O efeito da pasta da bancada nas execuções. Uma diferença entre os corpos neste ponto não diz o que acontece numa execução inteira.
- O que o cache do serviço muda. A rodada registra o que o serviço informa e não muda os corpos para evitar o cache.
- Nenhuma recomendação de continuar automaticamente.

## Limites declarados

- É um ponto de uma conversa, com o `S5` no esforço `high`, pela Chat Completions, no Pi carregado sem a regra das opções.
- Os reenvios de um mesmo corpo partem todos do mesmo histórico. Eles não são independentes como execuções, e o teste de Fisher trata as respostas como independentes.
- Os blocos rodam em sequência, ao longo de cerca de meia hora, numa hora diferente das duas primeiras medidas. O que mudar com a hora aparece misturado com a ordem dos blocos.
- A agenda é a da segunda medida, com outros vizinhos: saem os dois pontos montados e entram os dois originais.
- As fronteiras entre blocos não ficam balanceadas por inteiro: são 23 fronteiras para 12 pares ordenados de pontos.
- Os corpos originais não estão publicados. Com o que está no repositório dá para repetir só a metade neutra desta rodada.
- Os dois corpos originais têm o mesmo começo, e os dois neutros também. Na primeira medida, o serviço informou tokens de entrada servidos do cache em todas as respostas, e na segunda, em 766 de 768.
- São três testes e cinco comparações descritas na mesma rodada.
- O modelo pode mudar no servidor. A rodada leva data e hora.
- O pedido foi gravado com o Pi 1.8.0, no Windows.
