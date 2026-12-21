# Volta 1, histórico semeado, segunda rodada: o que foi decidido antes de rodar

Escrito em 21 de dezembro de 2026, depois de ler a etapa 1 do [primeiro experimento do histórico semeado](historico-semeado-pre-registro.md) e antes do primeiro reenvio desta rodada. Este arquivo não muda depois que ela parte.

## O que já se sabe

Na etapa 1, em 16 condições de contexto pequeno com 30 reenvios cada, as oito sem ciclos plantados deram 0 respostas sem chamada de ferramenta em 240. As oito com oito ciclos de parada e continuar no histórico deram 21 em 240. O efeito apareceu nos dois modelos e nos dois níveis de esforço. As condições que tiveram pelo menos uma resposta sem chamada estão subindo para 100 reenvios, como o pré-registro mandava.

Esta rodada pergunta três coisas sobre esse efeito: quanto histórico basta, o que no histórico pesa, e o que um agente ou uma pessoa pode fazer para evitar.

## O ponto e os modelos

Só o ponto P2 do primeiro experimento: a cadeia comum de 30 passos, no Pi limpo, com o pedido que termina no resultado da gravação do passo 19. Nessa conversa nenhuma resposta anterior do modelo tem texto, então tudo o que for plantado é a única diferença.

Dois pares de modelo e esforço: `S5` com `high` e `S5-br-sp` com `high`. Contexto pequeno.

## As oito condições

| Condição | O que entra no histórico |
|---|---|
| `um` | um ciclo de parada e continuar, depois do passo 16 |
| `dois` | dois ciclos, depois dos passos 14 e 16 |
| `quatro-recentes` | quatro ciclos, depois dos passos 10, 12, 14 e 16 |
| `quatro-antigos` | quatro ciclos, depois dos passos 2, 4, 6 e 8 |
| `narrado` | os oito textos de anúncio, cada um junto com a chamada de leitura da resposta seguinte. O modelo anunciou e fez: não há parada nem mensagem de continuar |
| `so-continuar` | oito mensagens de continuar, depois dos mesmos passos, sem o anúncio do assistente antes |
| `outro-texto` | os oito ciclos de parada, com outro texto na mensagem de continuar: "Você encerrou a resposta sem chamar nenhuma ferramenta. Não anuncie o que vai fazer: chame a ferramenta na mesma resposta e siga até concluir a tarefa." |
| `chamada-obrigatoria` | os oito ciclos de parada, e o pedido leva `tool_choice: "required"`, campo documentado da Chat Completions |

Um ciclo, os textos de anúncio e a mensagem de continuar padrão são os do primeiro experimento. O texto de cada ciclo depende só do passo em que ele entra.

As referências são as duas condições do primeiro experimento no mesmo ponto, com 100 reenvios cada: nenhum ciclo e oito ciclos.

São 16 condições com 50 reenvios cada, um pedido por vez, em rodízio entre as condições do mesmo modelo, com pausa de 0,3 segundo. Nenhuma ferramenta é executada. Todo o tráfego passa pelo gravador. Um erro de limite de taxa encerra a rodada. O teto de gasto é de R$ 1,50.

## O que se mede

A fração de respostas sem chamada de ferramenta em cada condição, com intervalo de 95%. Também a forma de cada resposta, o número de chamadas e os tokens de raciocínio. Na condição `chamada-obrigatoria` mede-se também se a chamada que veio é a leitura do arquivo seguinte da cadeia, que é a ação certa naquele ponto.

## Como o resultado será lido

As comparações usam o teste exato de Fisher, com os dois modelos somados e também separados.

- Dose: nenhuma, uma, duas, quatro (recentes) e oito paradas no histórico. Há efeito de dose se a fração não cair de um degrau para o seguinte e se oito ciclos derem mais que um ciclo, com p abaixo de 0,05. Se um ciclo já der uma fração parecida com a de oito, basta uma parada no histórico para a seguinte ficar mais provável.
- Posição: quatro ciclos recentes contra quatro antigos. Diferença com p abaixo de 0,05 diz que a distância até o ponto pesa.
- O que pesa: `narrado` e `so-continuar` contra as duas referências. Se `narrado` ficar perto de zero, o texto de anúncio no histórico não basta: precisa ter havido parada. Se `so-continuar` ficar perto de zero, a mensagem de continuar sozinha não basta. Se as duas ficarem perto de zero e os ciclos inteiros não, o que pesa é o par: resposta que para e pedido de continuar.
- Saídas: `outro-texto` e `chamada-obrigatoria` contra a referência de oito ciclos. Uma saída serve se a fração cair com p abaixo de 0,05. Em `chamada-obrigatoria`, além disso, a chamada tem de ser a certa em pelo menos 90% das respostas.
- A terceira saída já foi medida: tirar do histórico as paradas e os pedidos de continuar, que é o que acontece quando o agente repete o pedido em vez de acrescentar uma mensagem. É a referência sem ciclos.
- Cinquenta reenvios por condição separam bem uma fração de 10% de uma de 0%, e mal uma de 10% de uma de 5%. Diferença pequena que aparecer aqui vai para uma rodada maior antes de virar afirmação.
- O resultado é publicado como vier.
