# Volta 7, o Pi sem o resumo nos outros níveis de esforço: o que foi decidido antes de rodar

Escrito em 22 de dezembro de 2026, antes de qualquer reenvio deste experimento. Este arquivo não muda depois que o primeiro pedido parte.

## De onde vem

A [quinta volta](../volta-5/sem-resumo-resultado.md) mediu o que muda quando o Pi deixa de pedir o resumo do raciocínio pela Responses. A espera de 30 segundos deixou de aparecer, e as paradas não pioraram além da margem combinada: 54 de 300 reenvios sem o resumo, 53 de 300 com ele. No mesmo reenvio, a espera veio em 13 de 600 respostas com o resumo pedido e em nenhuma de 900 sem ele. Tudo isso foi medido no esforço `high`, e a recomendação saiu só para ele.

O Pi oferece outros níveis, e quem usa um deles não sabe se a recomendação vale. Esta rodada mede os quatro que faltam: `minimal`, `low`, `medium` e `xhigh`. O nível `off` fica de fora, porque com o raciocínio desligado o Pi não pede resumo.

A [documentação da Maritaca](https://github.com/maritaca-ai/maritalk-api/blob/6aaf539e58c3ef3dc8ba740afb478817f839dbac/documentation/docs/pt/raciocinio.md) diz que `minimal` equivale a `low` e que `high` equivale a `xhigh`. A rodada mede os quatro nomes como o Pi os manda, sem contar com a equivalência.

O desenho foi contestado antes por dois modelos, cada um em contexto novo e só com leitura. Entraram: a leitura por nível com a correção para quatro comparações; as sondas de compatibilidade fora da análise; os erros contados à parte; um pedido por vez, em blocos com a ordem sorteada; e as regras de parada escritas antes. Um dos dois pediu a leitura só por modelo, sem a soma. Ficou a soma como leitura principal, como na quinta volta, com a regra de que um modelo em "piora" impede o uso da soma. A parte W entrou depois da contestação, para dar à pergunta da espera uma medida com pedidos que esperam.

## O que roda

### Parte A: paradas e esperas no ponto com 18 paradas no histórico

Reenvio de pedidos gravados, com [`kit/reenvio/reenviar.mjs`](../../kit/reenvio/LEIA-ME.md), no mesmo ponto da terceira e da quinta volta: o pedido que o Pi faz logo depois de gravar o passo 19 da cadeia de 30 passos, nas duas conversas de base pela Responses com o raciocínio devolvido, uma do `S5` e uma do `S5-br-sp`. O histórico leva uma parada e um pedido de continuar depois de cada passo de 1 a 18.

Dois braços em cada nível:

| Braço | Itens de raciocínio do histórico | `reasoning` do pedido |
|---|---|---|
| `cr` | como o Pi mandou, com o texto do resumo | `{ "effort": "<nível>", "summary": "auto" }` |
| `sr` | com a lista de resumo vazia | `{ "effort": "<nível>" }` |

Os corpos são o `p18-cr` e o `p18-sr` da quinta volta. Muda só o `effort` do pedido. O braço `sr` é o que sai de um Pi configurado sem o resumo. São dois modelos, quatro níveis e dois braços: 16 pontos.

Antes da rodada vão 16 sondas de compatibilidade, um pedido de cada ponto, num bloco só. Elas ficam fora da análise. Se alguma sonda voltar sem resposta válida, que é a de status 200 com o fluxo terminado, a rodada não começa: o que a sonda mostrou é publicado, e um pré-registro novo, em outro arquivo, diz o que roda no lugar.

Agenda. São 15 blocos, um por vez. Cada bloco reenvia os 16 pontos em rodízio por 10 voltas, com 0,3 segundo de pausa entre um pedido e o seguinte, numa ordem sorteada para o bloco pelo sorteio do kit ([`comum/sorteio.mjs`](../../kit/comum/sorteio.mjs)), com a semente 7700 mais o número do bloco. São 150 respostas por ponto e 2.400 pedidos.

O gasto tem dois tetos: R$ 0,20 por bloco, e um bloco não começa se o gasto estimado da rodada, contando as sondas, já passou de R$ 2,30. Na quinta volta, no esforço `high`, os dois braços deste ponto custaram R$ 0,000762 por pedido, pela estimativa do kit. A esse custo, os 2.400 pedidos dão R$ 1,83.

### Parte W: os cinco pedidos que esperaram, em cada nível

A [segunda medida da espera](../volta-5/espera-resumo-2-resultado.md) reenviou cinco pedidos do `S5` cuja resposta tinha esperado na execução original. No esforço `high`, a resposta esperou em 50 de 50 reenvios com o resumo pedido e em nenhum de 50 sem o campo.

Os mesmos cinco pedidos (`w1` a `w5`) vão agora em cinco níveis: `minimal`, `low`, `medium`, `high` e `xhigh`. O `high` entra como referência do dia. Em cada nível, dois braços: `auto`, com `{ "effort": "<nível>", "summary": "auto" }`, e `sem`, com `{ "effort": "<nível>" }`. O histórico de cada pedido fica como o Pi mandou. São 50 pontos.

Agenda. São 4 blocos, um por vez, depois da parte A. Cada bloco manda os 50 pontos uma vez, numa ordem sorteada pelo mesmo sorteio, com a semente 7800 mais o número do bloco. São 4 respostas por ponto, 20 por nível e braço, e 200 pedidos.

Tetos: R$ 0,10 por bloco, e um bloco não começa se o gasto estimado desta parte já passou de R$ 0,35.

### As ordens e os arquivos

A ordem dos pontos em cada bloco, das duas partes, está em [`niveis-sequencia.txt`](niveis-sequencia.txt), com a soma de verificação (sha256) `e0b6d994069d5d6ba3d498488bf9c47327ff4901794d497b2fdc52e54a79acd6`. No arquivo, cada ponto da parte A leva o modelo (`s5` para o `S5`, `sp` para o `S5-br-sp`), o nível e o braço, e cada ponto da parte W leva o pedido, o nível e o braço. O bloco 00 da parte A são as 16 sondas.

As somas dos nove arquivos de pedido, fixadas antes da rodada:

| Arquivo | sha256 |
|---|---|
| `p18-cr` do `S5` | `3e9582d0e07a1b8eefc0f4f511b214b943f487663e50a0aa634a11cc830de244` |
| `p18-sr` do `S5` | `92538df1a3f8fd61afeca6820ce6199af92c33f117955950413c798d419f972d` |
| `p18-cr` do `S5-br-sp` | `5b24365524fd30cedbc0c9b6f01e7b89d90e23e3347368a0646363f3c773268b` |
| `p18-sr` do `S5-br-sp` | `445131d314304fa164e1d7683a51a862974c7fe7ad91c52858bb48706567a7e9` |
| `w1` | `2bc4f616f08c97b0cc7d5a8873e14b4747c3282704bd06e633ee42ee2c787138` |
| `w2` | `bd790f754be456682a0d794c67401e15b31cbc8b40e6c61e0bee68364a8a82f4` |
| `w3` | `3ce889c4f16b50a888a70107452fa04df691dd7e18f0ff8518c4220f40522135` |
| `w4` | `4475ac3fa0c3def33c4af019d8a98aff5f9675ee592faec068f603f01f16ba68` |
| `w5` | `9eb946056a2dd490a4d6985d06ddd3ac2c6d03918ab3efc130d192bf06fc4ed0` |

Os nove arquivos não são publicados. Eles levam os caminhos da máquina em que foram gravados e os itens de raciocínio cifrado que o serviço devolveu. As somas ficam aqui para a conferência.

## Conferência

Feita por roteiro antes do primeiro pedido:

- o sorteio refeito dá a sequência do arquivo;
- cada pedido que sai só difere do arquivo de base no campo `reasoning`;
- cada corpo `sr` só difere do `cr` do mesmo modelo nas listas de resumo dos itens de raciocínio do histórico e no `reasoning` do pedido. O conteúdo cifrado dos itens é comparado como texto, sem abrir;
- cada um dos cinco pedidos da parte W é um pedido do `S5` pela Responses com `reasoning` igual a `{ "effort": "high", "summary": "auto" }`;
- são 150 pedidos por ponto na parte A e 4 por ponto na parte W.

No tráfego gravado de cada resposta fica o pedido que saiu. A tabela do resultado confere, ponto a ponto, que o `reasoning` enviado é o do desenho.

## O que se mede

- A medida principal: resposta sem chamada de ferramenta, como na terceira e na quinta volta.
- A espera: um intervalo de 25 segundos ou mais entre dois eventos seguidos do fluxo, sem contar os comentários de `ping`. É a mesma definição da quinta volta.
- Resposta válida é a que tem status 200 e fluxo terminado. As outras são contadas por ponto e por tipo, e não são repostas. Se um ponto tiver mais de 7 respostas inválidas num modelo, os contrastes que usam esse ponto saem como inconclusivos por respostas inválidas.
- Secundárias: a chamada que veio, os tokens de raciocínio, se o resumo veio e a duração.

## Como será lido

### Parte A, nível por nível

Em cada um dos quatro níveis, com os dois modelos juntos (300 contra 300) e também por modelo (150 contra 150). As taxas de cada ponto são sobre as respostas válidas.

Paradas, `sr` contra `cr`. Pelo teste exato de Fisher, bilateral, e pelo intervalo da diferença entre as duas taxas (método de Newcombe, a partir dos intervalos de Wilson). São quatro níveis, então cada teste usa 0,05 dividido por quatro, que dá 0,0125, e o intervalo é de 98,75%. Cada contraste cai em um caso só:

- piora: p abaixo de 0,0125, com `sr` acima de `cr`;
- melhora: p abaixo de 0,0125, com `sr` abaixo de `cr`;
- não piora além da margem: p de 0,0125 ou mais, e o limite de cima do intervalo da diferença abaixo de 10 pontos percentuais;
- inconclusivo: p de 0,0125 ou mais, e o limite de cima em 10 pontos ou mais.

A margem de 10 pontos é a da quinta volta. Com 300 contra 300 e taxas perto de 18%, que foi a do `high`, o intervalo tem cerca de 8 pontos para cada lado. Por modelo, com 150 contra 150, são cerca de 11, e só uma diferença a favor fecha "não piora além da margem". Por isso a leitura por modelo entra como descrição, com uma exceção: se um dos modelos cair em "piora" num nível, isso vai na primeira linha do resultado, e a soma não é usada para dizer que vale nos dois.

Esperas, `cr` contra `sr`, com os dois modelos juntos. As contagens e o teste de Fisher, bilateral, a 0,0125. A espera veio com o resumo pelo teste, naquele nível, se o teste passar com `cr` acima de `sr`. Por modelo, as contagens entram como descrição.

### Parte W, nível por nível

Em cada um dos cinco níveis, as respostas que esperaram no braço `auto` contra as do braço `sem`, 20 contra 20, pelo teste de Fisher, bilateral, a 0,05 dividido por cinco, que dá 0,01.

A referência do dia vale se, no `high`, pelo menos 15 das 20 respostas do braço `auto` esperarem e nenhuma do braço `sem`. Se ela não valer, os testes da parte W não são usados, as contagens dela entram como descrição, e o resultado diz que os pedidos deixaram de esperar como esperavam na quinta volta.

Com a referência valendo, em cada nível a espera veio com o resumo pelo teste se o teste passar com `auto` acima de `sem`.

### O que cada nível recebe

Para cada um dos quatro níveis novos, vale o primeiro caso que couber. As contagens de espera da parte W entram nos casos 2, 4 e 5 mesmo que a referência do dia não valha. Nesses três casos conta também a espera vista numa resposta inválida, e o resultado diz quantas foram.

1. Não recomendamos tirar o resumo nesse nível: as paradas caem em "piora" na soma ou em um dos modelos. O resultado diz o custo.
2. Tirar o resumo não basta nesse nível: alguma resposta sem o resumo esperou, no braço `sr` da parte A ou no braço `sem` da parte W. O resultado diz quantas.
3. A recomendação vale nesse nível: as paradas caem em "não piora além da margem" ou em "melhora" na soma, e a espera veio com o resumo pelo teste, na parte A ou na parte W. Se o teste só passar na parte W, o texto diz que o ganho foi visto no `S5`, em pedidos escolhidos porque a resposta tinha esperado.
4. Tirar o resumo não piorou as paradas além da margem, e a espera não apareceu: as paradas caem em "não piora além da margem" ou em "melhora" na soma, e nenhuma resposta esperou nesse nível, em nenhum braço das duas partes. Quem tira o resumo nesse nível não perde nas paradas, e esta rodada não mostra ganho.
5. Tirar o resumo não piorou as paradas além da margem, e a espera apareceu só com o resumo, sem passar no teste ou sem teste que valha: as paradas caem em "não piora além da margem" ou em "melhora" na soma, alguma resposta esperou no braço `cr` da parte A ou no braço `auto` da parte W, e a espera não veio com o resumo pelo teste em nenhuma das duas partes. O resultado diz quantas respostas esperaram em cada braço de cada parte e diz que a rodada não basta para afirmar que a espera vem com o resumo nesse nível. A recomendação não é estendida a ele.
6. Inconclusivo nesse nível: o resto. As paradas caem em "inconclusivo" na soma, pelo intervalo ou por respostas inválidas. O resultado traz o intervalo.

Em qualquer caso, o texto diz quantas respostas válidas cada parte teve no nível e onde foi medido: a parte A, nestes dois modelos, neste ponto de duas conversas; a parte W, em cinco pedidos do `S5`; tudo com pedidos gravados com o Pi 1.8.0.

### Previsões escritas antes

- Paradas: os quatro níveis caem em "não piora além da margem", na soma. O argumento é o do [pré-registro da quinta volta](../volta-5/sem-resumo-pre-registro.md).
- Nenhuma resposta sem o resumo espera, em nenhuma das duas partes.
- Na parte W, a referência do dia vale, e no `xhigh` a espera vem com o resumo pelo teste, como no `high`.
- Para a espera em `minimal`, `low` e `medium` não há previsão.

## Paradas da rodada

- Um pedido por vez. Enquanto a rodada anda, nenhuma outra rodada desta investigação usa a conta.
- O bloco das sondas fica fora das regras de bloco dos dois itens seguintes, que valem para os 15 blocos da parte A e para os 4 da parte W. Se o processo cair antes de o bloco das sondas chegar ao fim, ele é rodado de novo inteiro, uma vez, antes do bloco 01, sem gastar a reposição da parte A. A rodada não começa se o processo cair de novo, se alguma sonda, em qualquer das duas passadas, voltar sem resposta válida, o que inclui o erro 429, ou se o bloco das sondas parar pelo teto de gasto dele, que é de R$ 0,15.
- Bloco interrompido é o que não chega ao fim. Um erro 429, a queda do processo ou o teto de gasto do bloco interrompem o bloco, e a fila para. Outro erro num pedido, como a queda da conexão ou o prazo esgotado, não interrompe o bloco: conta como resposta inválida. Falha técnica é o erro 429 ou a queda do processo. Cada parte admite uma reposição: o primeiro bloco interrompido por falha técnica é rodado de novo inteiro, depois do último da sequência da parte, e as respostas que ele já tinha dado ficam fora da conta, com as esperas que tiverem, e são mostradas à parte. A reposição nunca acontece por causa do resultado.
- Uma parte fica incompleta se um bloco dela parar pelo teto de gasto do bloco, se ela parar pelo teto de gasto da parte (R$ 2,30 na parte A, contando as sondas, e R$ 0,35 na parte W), se tiver um segundo bloco interrompido por falha técnica ou se o bloco reposto for interrompido. Com a parte A incompleta, a parte W não roda, e a rodada é dada como incompleta, com as respostas que tiver: os seis casos não são aplicados, e as contagens, os testes e os intervalos entram como descrição. Com só a parte W incompleta, os testes dela não são usados, e as contagens que ela tiver entram nos casos 2, 4 e 5.
- A rodada não é ampliada conforme o resultado. As contagens dela não são somadas às da quinta volta.

## O que não sai daqui

- A frequência da espera no uso. Os pedidos da parte W foram escolhidos porque a resposta esperou.
- Uma comparação entre níveis. O desenho compara os dois braços dentro de cada nível. As taxas de cada nível são publicadas como vierem, sem teste entre elas.
- O que o serviço faz com cada nível de esforço ou com o resumo. Quem olha de fora vê a resposta sem chamada, a espera e o resumo que falta.

## Limites declarados

- A parte A mede um ponto de duas conversas, uma por modelo. Cada taxa vem de reenvios de um pedido só, e a conclusão vale para essas duas bases.
- As duas conversas foram gravadas no esforço `high`. O reenvio muda o esforço do pedido, e o histórico continua sendo o que o `high` produziu. Numa conversa feita desde o começo em outro nível, o raciocínio de cada passo poderia ter saído diferente.
- As paradas plantadas são textos escritos para o experimento. Os corpos `sr` foram montados tirando o resumo de um histórico gravado com resumo.
- A base do `S5` pela Responses tem duas chamadas por resposta, e os anúncios plantados não combinam com ela, como a terceira volta registrou.
- A parte W usa cinco pedidos de cinco conversas do `S5`, de uma tarefa mecânica com contexto pequeno.
- Os blocos rodam em sequência, ao longo de algumas horas. O que mudar com a hora aparece misturado com a ordem dos blocos.
- Os pedidos foram gravados com o Pi 1.8.0, no Windows.
