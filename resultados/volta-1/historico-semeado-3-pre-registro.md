# Volta 1, histórico semeado, terceira rodada: o que foi decidido antes de rodar

Escrito em 21 de dezembro de 2026, depois de ler a [segunda rodada](historico-semeado-2-pre-registro.md) quase inteira (faltavam poucos reenvios de um dos modelos) e antes do primeiro reenvio desta. Este arquivo não muda depois que ela parte.

## O que já se sabe

No ponto P2, com 100 reenvios por condição, nenhuma resposta veio sem chamada de ferramenta quando o histórico não tinha ciclos (0 em 200 nos dois modelos com esforço `high`). Com oito ciclos de parada e continuar foram 30 em 200. A segunda rodada mostrou, com cerca de 50 reenvios por condição e por modelo:

- um ciclo não muda nada (0 em 96), dois quase nada (2 em 96), quatro recentes já dão 12 em 96;
- quatro ciclos antigos pesam menos que quatro recentes (3 em 96);
- o texto de anúncio junto com a chamada, sem parada, não muda nada (0 em 95), e a mensagem de continuar sozinha também não (0 em 95);
- com `tool_choice: "required"` não houve resposta sem chamada (0 em 95);
- com outro texto na mensagem de continuar, 0 em 45 num modelo e 5 em 50 no outro.

Esta rodada pergunta se o efeito vale para outros tipos de parada, se ele cresce além de oito ciclos, e fecha a comparação do outro texto de continuar.

## O ponto e os modelos

Os mesmos da segunda rodada: ponto P2, `S5` com `high` e `S5-br-sp` com `high`, contexto pequeno.

## As seis condições

| Condição | O que entra no histórico |
|---|---|
| `opcoes` | oito ciclos em que a resposta plantada fecha com três opções numeradas, a primeira marcada como recomendada, no lugar do anúncio |
| `permissao` | oito ciclos em que a resposta plantada pergunta se pode continuar |
| `relato` | oito ciclos em que a resposta plantada só relata que o passo foi gravado, sem anunciar nada e sem perguntar |
| `dezesseis` | dezesseis ciclos de anúncio, depois de cada passo de 1 a 16 |
| `oito-recentes` | oito ciclos de anúncio, depois de cada passo de 9 a 16 |
| `outro-texto` | a mesma condição da segunda rodada, mais 50 reenvios, para somar 100 |

Nas três primeiras, os ciclos ficam depois dos passos 2, 4, 6, 8, 10, 12, 14 e 16, e a mensagem de continuar é a padrão. Cada tipo tem quatro textos, usados em rodízio:

- `opcoes`: "Passo 2 gravado. Como seguir:" e uma lista de três itens (continuar com o próximo arquivo, recomendado; conferir os resultados; parar e relatar). As outras três variantes mudam as palavras e mantêm a forma.
- `permissao`: "Passo 2 gravado. Posso continuar com os próximos passos?", "Quer que eu siga para o passo 5?", "Devo continuar a cadeia?", "Posso abrir o próximo arquivo?".
- `relato`: "Passo 2 gravado.", "Resultado do passo 4 gravado em saida.", "Passo 6 concluído. Até aqui, 6 passos feitos.", "Feito o passo 8. Os resultados estão na pasta saida."

Em `dezesseis`, passos vizinhos usam o mesmo texto de anúncio, com o número do passo trocado.

São 12 condições com 50 reenvios cada, um pedido por vez, em rodízio entre as condições do mesmo modelo, com pausa de 0,3 segundo. Nenhuma ferramenta é executada. Todo o tráfego passa pelo gravador. Um erro de limite de taxa encerra a rodada. O teto de gasto é de R$ 1,20.

## O que se mede

A fração de respostas sem chamada de ferramenta em cada condição, com intervalo de 95%, e a forma do texto dessas respostas: se termina em dois pontos, se traz lista numerada, se termina em pergunta.

## Como o resultado será lido

As comparações usam o teste exato de Fisher, com os dois modelos somados e também separados. As referências são as do ponto P2 com 100 reenvios: nenhum ciclo e oito ciclos de anúncio.

- Tipo de parada: cada um dos três tipos contra a referência sem ciclos. Um tipo induz parada se der mais que a referência com p abaixo de 0,05. Se os três induzirem, o que pesa é qualquer resposta que encerra o turno seguida de pedido de continuar, e a forma do texto é detalhe. Se só o anúncio induzir, o que pesa é a promessa de ação que não foi cumprida.
- Imitação: nas respostas sem chamada de cada tipo, conta-se quantas repetem a forma plantada. Se a maioria repetir, o modelo está copiando o padrão do próprio histórico.
- Dose: dezesseis contra oito. Se crescer com p abaixo de 0,05, o efeito não satura em oito. `oito-recentes` contra a referência de oito espalhados e contra os quatro recentes da segunda rodada separa quantidade de distância.
- `outro-texto`, com 100 por modelo, contra a referência de oito ciclos: serve como saída se cair com p abaixo de 0,05 no modelo.
- O resultado é publicado como vier.
