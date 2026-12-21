# Volta 1, histórico semeado, correção da terceira rodada: o que foi decidido antes de rodar

Escrito em 21 de dezembro de 2026, depois das cinco rodadas de reenvio e antes do primeiro reenvio desta correção. Este arquivo não muda depois que ela parte.

## O erro

Na [terceira rodada](historico-semeado-3-pre-registro.md), a condição `relato` planta oito respostas que só relatam que o passo foi gravado. São quatro textos em rodízio, e o terceiro cita o número do passo duas vezes: "Passo 6 concluído. Até aqui, 6 passos feitos."

O script que monta o histórico trocava só a primeira marca do número em cada texto. Com os oito textos de anúncio isso não aparece, porque cada um tem uma marca só. No terceiro texto de `relato` a segunda marca ficou sem trocar. Em duas das oito respostas plantadas, as dos passos 6 e 14, o histórico dizia "Até aqui, {n} passos feitos." no lugar do número.

O erro apareceu na leitura dos textos das respostas, para escrever o resultado: duas respostas do `S5-br-sp` repetiram a marca, "Passo 19 concluído. Até aqui, {n} passos feitos." As outras condições foram conferidas e não têm o problema: nenhum outro texto plantado cita a mesma marca duas vezes.

A condição `relato` deu 47 respostas sem chamada de ferramenta em 100, a fração mais alta entre os três tipos de parada da terceira rodada. Com o erro, não dá para dizer se parte disso vem da marca estranha no histórico.

## A correção

A mesma condição, com os textos como o pré-registro da terceira rodada os descreve: `relato-certo`. O corpo difere do que foi usado em duas mensagens, as dos passos 6 e 14.

Ponto P2, `S5` com `high` e `S5-br-sp` com `high`, contexto pequeno, 50 reenvios por modelo, um pedido por vez, com pausa de 0,3 segundo. Nenhuma ferramenta é executada. Todo o tráfego passa pelo gravador. Um erro de limite de taxa encerra a rodada. O teto de gasto é de R$ 0,20.

## Como o resultado será lido

- A medida que vale para `relato` passa a ser a de `relato-certo`. A primeira é publicada ao lado, com o erro declarado.
- `relato-certo` contra a referência sem ciclos (0 em 200), pelo teste exato de Fisher: o tipo induz parada se der mais que a referência com p abaixo de 0,05. É o critério da terceira rodada.
- `relato-certo` contra a primeira medida de `relato`: se as duas não diferirem com p abaixo de 0,05, o erro não mudou o resultado de forma mensurável. Se diferirem, a diferença é relatada, e as comparações com os outros tipos usam a medida corrigida.
- Imitação: conta-se quantas respostas sem chamada repetem a forma do relato curto, como na terceira rodada.
- O resultado é publicado como vier.
