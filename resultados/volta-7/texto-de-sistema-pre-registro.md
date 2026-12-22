# Volta 7, o texto de sistema do Pi mais novo: o que foi decidido antes de rodar

Escrito em 22 de dezembro de 2026, antes de qualquer reenvio desta rodada. Este arquivo não muda depois que o primeiro pedido parte.

## De onde vem

Todas as medidas desta investigação contra a API usam pedidos gravados com o Pi 1.8.0. A [conferência do kit com o Pi 1.11.0](kit-pi-1.11-resultado.md) mostrou que o código que monta o corpo do pedido é o mesmo nas duas versões e que uma coisa muda no pedido: desde a 1.9.1, o texto de sistema do Pi traz uma seção que nomeia o modelo. Com o perfil do kit e o modelo `S5`, a seção é esta:

```
<model>
You are powered by the model S5 (provider: maritaca).
</model>
```

Ela entra na mensagem de sistema, logo antes da seção `<cwd>`, seguida de uma linha em branco.

Quem usa o Pi hoje manda essa seção em todo pedido, e nenhuma taxa publicada aqui foi medida com ela. Esta rodada confere uma taxa: a do ponto mais medido da investigação.

## O que roda

Reenvio de pedidos gravados, com [`kit/reenvio/reenviar.mjs`](../../kit/reenvio/LEIA-ME.md), no ponto da terceira e da quinta volta e das duas rodadas dos níveis: o pedido que o Pi faz logo depois de gravar o passo 19 da cadeia de 30 passos, nas duas conversas de base pela Responses com o raciocínio devolvido, uma do `S5` e uma do `S5-br-sp`. O histórico leva uma parada e um pedido de continuar depois de cada passo de 1 a 18. O `reasoning` vai como o Pi manda, `{ "effort": "high", "summary": "auto" }`.

Dois braços em cada modelo:

| Braço | Mensagem de sistema do pedido |
|---|---|
| `sm` | como o Pi 1.8.0 mandou, sem a seção |
| `cm` | a mesma, com a seção no lugar em que o Pi 1.11.0 a põe |

Os corpos `sm` são os `p18-cr` da terceira volta, com as somas que o [pré-registro da primeira rodada dos níveis](niveis-pre-registro.md) fixou. Os corpos `cm` só diferem deles na seção. O nome do modelo na seção é o do corpo: `S5` num e `S5-br-sp` no outro. São quatro pontos.

Agenda. São 20 blocos de 30 pedidos. Cada bloco leva um modelo e reenvia os dois braços alternados, 15 vezes cada um, com 0,3 segundo de pausa entre um pedido e o seguinte. Cada modelo tem a sua fila de 10 blocos. O braço que abre cada bloco é sorteado pelo sorteio do kit ([`comum/sorteio.mjs`](../../kit/comum/sorteio.mjs)), com a semente 8200 mais o número do bloco na fila do `S5` e 8300 mais o número do bloco na fila do `S5-br-sp`. As duas filas rodam ao mesmo tempo, e cada uma manda um pedido por vez. São 150 respostas por ponto e 600 pedidos.

O gasto tem dois tetos em cada fila: R$ 0,20 por bloco, e um bloco não começa se o gasto estimado da fila já passou de R$ 1,00 no `S5` ou de R$ 1,15 no `S5-br-sp`. O teto da fila é o custo de os 300 pedidos dela saírem sem cache, a preço cheio: R$ 0,0033 por pedido no `S5` e R$ 0,0038 no `S5-br-sp`. Na segunda rodada dos níveis, com a entrada quase toda vinda do cache, o custo foi de R$ 0,0008 por pedido. Somados, os tetos das duas filas dão R$ 2,15. Cada teto de fila é conferido antes de cada bloco, e por isso o gasto de uma fila pode passar do teto dela em até um bloco.

### A ordem e os arquivos

A ordem dos blocos de cada fila está em [`texto-de-sistema-sequencia.txt`](texto-de-sistema-sequencia.txt), com a soma de verificação (sha256) `a753067e61762bf164d46193f9866177357902ef8a698c47c8538c1286b1b4d8`. A primeira linha diz as sementes. Cada uma das outras é um bloco: a fila (`s5` para o `S5`, `sp` para o `S5-br-sp`), o número do bloco e os dois braços na ordem em que se alternam.

Os quatro arquivos de pedido:

| Arquivo | sha256 |
|---|---|
| `sm` do `S5` (o `p18-cr`) | `3e9582d0e07a1b8eefc0f4f511b214b943f487663e50a0aa634a11cc830de244` |
| `cm` do `S5` | `fa4ee8fa0f3c68d847d14cdf2800c40329010798fe370114699d87efc5d48016` |
| `sm` do `S5-br-sp` (o `p18-cr`) | `5b24365524fd30cedbc0c9b6f01e7b89d90e23e3347368a0646363f3c773268b` |
| `cm` do `S5-br-sp` | `ae777d4a61ebaf9a9b50eefb506efb4921f981d72bbf713298466ea253b9c028` |

Eles não são publicados, pelo motivo dito no pré-registro da primeira rodada dos níveis: levam os caminhos da máquina em que foram gravados e os itens de raciocínio cifrado que o serviço devolveu.

## Conferência

Feita por roteiro antes do primeiro pedido:

- o sorteio refeito dá a sequência do arquivo;
- os dois corpos `sm` têm as somas fixadas no pré-registro da primeira rodada dos níveis, e cada pedido `sm` que sai é igual ao arquivo;
- cada corpo `cm` só difere do `sm` do mesmo modelo no conteúdo da mensagem de sistema, e a diferença é a seção, no lugar em que o Pi 1.11.0 a põe, com o nome do modelo daquele corpo. O conteúdo cifrado dos itens de raciocínio é comparado como texto, sem abrir;
- a seção e o lugar dela foram tirados do primeiro pedido do Pi 1.11.0, capturado contra o servidor que imita a API, com o perfil do kit, uma vez com cada modelo. Comparado campo a campo com o primeiro pedido do Pi 1.8.0 na mesma tarefa, com os caminhos da máquina trocados por marcas, o corpo só difere na seção. Sem essa troca, muda também o caminho da pasta em que cada versão do Pi está instalada, que o texto de sistema leva. Fora do corpo, muda o cabeçalho `user-agent`, que leva o número da versão do Pi;
- cada bloco leva um modelo e os dois braços, 15 vezes cada um, e são 150 pedidos por ponto.

No tráfego gravado de cada resposta fica o pedido que saiu. A tabela do resultado confere, ponto a ponto, que a mensagem de sistema enviada tem a seção no braço `cm` e não tem no `sm`.

## O que se mede

- A medida principal: resposta sem chamada de ferramenta, como na terceira e na quinta volta.
- Resposta válida é a que tem status 200 e fluxo terminado. As outras são contadas por ponto e por tipo, e não são repostas. Se um ponto tiver mais de 7 respostas inválidas, os contrastes que usam esse ponto saem como inconclusivos por respostas inválidas, e o teste deles não é usado.
- Secundárias: a chamada que veio, a espera (um intervalo de 25 segundos ou mais entre dois eventos seguidos do fluxo, sem contar os comentários de `ping`), se o resumo veio, os tokens de raciocínio, a duração e quantos pedidos de cada braço tiveram a entrada vinda do cache.

## Como será lido

A leitura principal junta os dois modelos: `cm` contra `sm`, 300 respostas contra 300. As taxas são sobre as respostas válidas. O teste é o exato de Fisher, bilateral, a 0,05. O intervalo da diferença entre as duas taxas é o de Newcombe, a partir dos intervalos de Wilson, de 95%. O contraste cai em um caso só:

- piora: p abaixo de 0,05, com `cm` acima de `sm`;
- melhora: p abaixo de 0,05, com `cm` abaixo de `sm`;
- não piora além da margem: p de 0,05 ou mais, e o limite de cima do intervalo da diferença abaixo de 10 pontos percentuais;
- inconclusivo: p de 0,05 ou mais, e o limite de cima em 10 pontos ou mais.

A margem de 10 pontos é a da quinta volta. Com 300 contra 300 e taxas perto de 25%, o intervalo tem cerca de 7 pontos para cada lado.

Duas guardas. A primeira só pode tirar a conclusão de que a seção melhora as paradas ou a de que ela não piora além da margem. A segunda só pode tirar a de que ela não piora além da margem.

- Por modelo, 150 contra 150, pelo mesmo teste a 0,05, com o intervalo de 95%. Um modelo cai em "piora" se o teste passar com `cm` acima de `sm`.
- Com o bloco como unidade. Na segunda rodada dos níveis, um ponto de 16 teve blocos desiguais, e respostas vizinhas podem não ser independentes. Por isso a diferença `cm` menos `sm` é calculada também em cada um dos 20 blocos, sobre as respostas válidas de cada braço no bloco, com a média e o intervalo de 95% pela distribuição t, com 19 graus de liberdade. A guarda falha se o limite de cima desse intervalo ficar em 10 pontos ou mais. Um bloco em que um braço não tenha resposta válida fica fora dessa conta. Nesse caso o ponto dele já tem mais de 7 respostas inválidas, a soma sai como inconclusiva, e a guarda não é usada.

O que o resultado diz, pelo primeiro caso que couber:

1. A seção piora as paradas neste ponto: a soma cai em "piora", ou um dos dois modelos cai em "piora". O guia e o resumo passam a dizer, na abertura, que as taxas medidas com o Pi 1.8.0 não valem para o Pi 1.9.1 em diante sem nova medida. O resultado diz se o caso veio da soma ou de um modelo só, e nesse segundo caso diz o que a soma deu.
2. A seção melhora as paradas neste ponto: a soma cai em "melhora". O guia e o resumo passam a dizer que, neste ponto, as taxas publicadas são mais altas que as do texto novo.
3. A seção não muda as paradas além da margem, neste ponto: a soma cai em "não piora além da margem", e a guarda do bloco não falha. O guia e o resumo passam a dizer que a diferença do texto de sistema foi conferida neste ponto, por reenvio, e que os outros números continuam sendo do Pi 1.8.0.
4. Inconclusivo: o resto. A soma cai em "inconclusivo", pelo intervalo ou por respostas inválidas, ou cai em "não piora além da margem" com a guarda do bloco falhando. O resultado traz os dois intervalos, e a ressalva do guia fica como está.

As contagens por modelo, por ponto e por bloco são publicadas com os intervalos, como descrição. As esperas entram como descrição, por braço e por modelo.

### Previsão escrita antes

- A soma cai em "não piora além da margem", e nenhuma guarda falha. A previsão não é firme: com este número de reenvios, uma diferença observada de 3 pontos ou mais já deixa o limite de cima do intervalo perto de 10.
- A espera de 30 segundos aparece nos dois braços, só em respostas em que o resumo foi pedido e não veio.

## Paradas da rodada

Valem as regras da [segunda rodada dos níveis](niveis-2-pre-registro.md), com duas filas:

- São duas filas ao mesmo tempo, a do `S5` e a do `S5-br-sp`. Cada fila manda um pedido por vez. Enquanto a rodada anda, nenhuma outra rodada desta investigação usa a conta.
- Bloco interrompido é o que começa e não chega ao fim. Um erro 429, a queda do processo no meio do bloco ou o teto de gasto do bloco interrompem o bloco, e a fila dele para. Outro erro num pedido, como a queda da conexão ou o prazo esgotado, não interrompe o bloco: conta como resposta inválida. Se a fila parar entre dois blocos por outro motivo que não o teto de gasto dela, sem bloco interrompido, ela é solta de novo e segue do bloco seguinte.
- Falha técnica é o erro 429 ou a queda do processo. Cada fila admite uma reposição. Depois da primeira falha técnica, a fila é solta de novo e segue do bloco seguinte, e o bloco interrompido é rodado de novo inteiro depois do último bloco da fila. As respostas que ele já tinha dado ficam fora da conta e são mostradas à parte. A reposição nunca acontece por causa do resultado.
- Uma fila fica incompleta se um bloco dela parar pelo teto de gasto do bloco, se ela parar pelo teto de gasto da fila com bloco por rodar, contando o bloco a repor, se tiver um segundo bloco interrompido por falha técnica ou se o bloco reposto for interrompido. Bloco que caiu sem gravar o resumo conta no gasto da fila pelo teto do bloco. Fila incompleta não roda mais nada. A outra fila segue até o fim.
- A rodada fica incompleta se uma das duas filas ficar incompleta. Nesse caso os quatro casos não são aplicados, e as contagens, os testes e os intervalos entram como descrição.
- A rodada não é ampliada conforme o resultado. As contagens dela não são somadas às de outras rodadas.

## O que não sai daqui

- Uma medida do Pi 1.11.0 inteiro contra a API. O reenvio põe uma seção do texto de sistema num pedido gravado com o Pi 1.8.0. Uma execução inteira com o Pi novo levaria a seção em todos os pedidos, desde o primeiro.
- O efeito da seção em outro lugar: sem paradas no histórico, pela Chat Completions, em outra tarefa, nos outros níveis de esforço ou com o pedido sem o resumo.
- Uma conclusão por modelo. Com 150 contra 150, o intervalo de um modelo tem de 7 a 11 pontos para cada lado.
- O que o serviço faz com o nome do modelo no texto. Quem olha de fora vê a resposta sem chamada, a espera, o resumo que falta e os tokens que a resposta informa.

## Limites declarados

- A rodada mede um ponto de duas conversas, uma por modelo. Cada taxa vem de reenvios de um pedido só, e a conclusão vale para essas duas bases.
- O histórico das duas conversas foi produzido sem a seção. Numa conversa feita desde o começo com o Pi novo, as respostas anteriores poderiam ter saído diferentes.
- As paradas plantadas são textos escritos para o experimento.
- A base do `S5` pela Responses tem duas chamadas por resposta, e os anúncios plantados não combinam com ela, como a terceira volta registrou.
- A seção fica no começo do pedido. Os dois braços têm começos diferentes, e a entrada em cache de um pode não servir ao outro. O resultado diz quantos pedidos de cada braço tiveram a entrada vinda do cache.
- O nome do provedor na seção é o do perfil do kit, `maritaca`. Quem dá outro nome ao provedor manda outro texto.
- O texto de sistema leva o caminho da pasta em que o Pi está instalado. Nos dois braços vai o caminho da gravação, feita com o Pi 1.8.0.
- O reenvio manda os cabeçalhos dele, e não os do Pi. O cabeçalho `user-agent`, que leva o número da versão do Pi, fica fora da comparação, como em todas as medidas por reenvio.
- Dentro de um bloco, os mesmos dois pedidos se alternam por alguns minutos. A guarda do bloco existe por isso.
- O braço que abre cada bloco foi sorteado bloco a bloco, sem acerto. Na fila do `S5`, o braço `cm` abre 8 dos 10 blocos, e na do `S5-br-sp`, 4. O primeiro pedido de um bloco é 1 dos 15 de cada braço.
- As respostas de um modelo vêm de dez blocos seguidos, ao longo de dez a trinta minutos. O que mudar com a hora aparece misturado com a ordem dos blocos.
- A margem de 10 pontos foi escolhida na quinta volta. Uma piora menor que ela não seria vista com este número de reenvios.
- Os pedidos foram gravados com o Pi 1.8.0, no Windows. A seção foi tirada do Pi 1.11.0.
