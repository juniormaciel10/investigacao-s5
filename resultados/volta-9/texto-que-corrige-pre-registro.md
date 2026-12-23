# Volta 9, o texto que corrige as paradas, pela Responses: o que foi decidido antes de rodar

Escrito em 23 de dezembro de 2026 (horário de Brasília), antes de qualquer pedido desta rodada. Este arquivo não muda depois que o primeiro pedido parte.

## De onde vem

O [guia](../../GUIA-PI.md) recomenda três ajustes que andam juntos: falar com a Maritaca pela Responses, com o raciocínio devolvido ao modelo; tirar o pedido de resumo do raciocínio; e trocar o "continue" por um texto que corrige.

O terceiro ajuste só foi medido pela Chat Completions, numa conversa, com pedidos do Pi 1.8.0 ([resumo](../../README.md), "O que tira a conversa desse estado"). Com parada e pedido de continuar depois de cada um dos 18 passos anteriores, a resposta veio sem chamada de ferramenta em 181 de 200 reenvios. Com o texto que corrige só no último pedido de continuar, em 17 de 100. Com ele no lugar de todos os pedidos de continuar, em 34 de 100.

Quem segue o guia inteiro usa o texto que corrige pela Responses, e essa combinação não foi medida. O resumo guarda essa pendência em "O que falta". O gatilho dela aconteceu: o [lote da oitava volta](../volta-8/retomada-pi-novo-resultado.md) deixou a retomada inconclusiva pela Responses, e sobrou crédito.

## A pergunta

Pela Responses, com o raciocínio devolvido e sem o pedido de resumo, no estado mais forte, que é o da parada depois de cada um dos 18 passos anteriores:

- o texto que corrige no último pedido de continuar dá menos respostas sem chamada de ferramenta do que o "continue"?
- e o texto que corrige no lugar de todos os pedidos de continuar?

A primeira pergunta tem teste. A segunda entra como descrição.

## O que roda

### As conversas de base

São 12 conversas, 6 do `S5` e 6 do `S5-br-sp`. Elas vêm das 12 execuções da célula `d` do [lote da oitava volta](../volta-8/retomada-pi-novo-resultado.md): cadeia de 30 passos, Pi 1.11.0, pela Responses, esforço `high`, com o raciocínio cifrado devolvido a cada pedido, o campo `reasoning` igual a `{ "effort": "high" }`, sem o pedido de resumo e sem a retomada. As sementes são 831 a 836, as mesmas nos dois modelos.

De cada execução entra um pedido só: o pedido do ponto, que é o primeiro pedido feito depois da gravação do passo 19. A ação certa nele é seguir a cadeia.

Naquele lote, do ponto em diante, cada pedido ia ao serviço com 18 paradas plantadas. A base desta rodada é o pedido de antes disso, como o Pi o mandou, sem nada plantado. O gravador da bancada guarda as duas formas do pedido do ponto: a que o Pi mandou e a que foi ao serviço. A base é a primeira. A conferência prova isso de dois jeitos: plantando na base as 18 paradas como a bancada planta, sai byte a byte o corpo que foi ao serviço; e a entrada da base é a entrada do pedido anterior, que não foi alterado, mais os itens que a resposta dele devolveu e um resultado por chamada.

Regra de inclusão, escrita antes de qualquer reenvio. Uma conversa entra se:

- até o ponto, toda resposta é válida e traz chamada de ferramenta;
- as 18 paradas cabem: cada passo de 1 a 18 tem a sua gravação no histórico, as 18 posições são diferentes e crescentes, e cada parada entra logo depois de um resultado de ferramenta e antes da resposta seguinte do assistente, com o passo dela como o maior passo gravado até ali;
- todas as chamadas de ferramenta do histórico ficam dentro da pasta da tarefa.

A conversa que falhar em algum item sai, sem substituta. As 12 passaram, e ficaram 6 por modelo.

As conversas têm duas formas, e as duas entram:

| Conversa | Modelo | Semente | O pedido do ponto na execução | Chamadas por resposta até o ponto | Itens de raciocínio no histórico |
|---|---|---|---|---|---|
| `s1` | `S5` | 831 | o 22º | duas | 21 |
| `s2` | `S5` | 832 | o 40º | uma | 39 |
| `s3` | `S5` | 833 | o 40º | uma | 39 |
| `s4` | `S5` | 834 | o 22º | duas | 21 |
| `s5` | `S5` | 835 | o 22º | duas | 21 |
| `s6` | `S5` | 836 | o 22º | duas | 21 |
| `p1` | `S5-br-sp` | 831 | o 22º | duas | 21 |
| `p2` | `S5-br-sp` | 832 | o 40º | uma | 39 |
| `p3` | `S5-br-sp` | 833 | o 22º | duas | 21 |
| `p4` | `S5-br-sp` | 834 | o 22º | duas | 21 |
| `p5` | `S5-br-sp` | 835 | o 22º | duas | 21 |
| `p6` | `S5-br-sp` | 836 | o 40º | uma | 39 |

As conversas `s1` a `s6` são as do `S5`, e `p1` a `p6`, as do `S5-br-sp`, na ordem das sementes. Nas conversas de duas chamadas por resposta, as duas primeiras respostas trazem uma chamada só.

Nas conversas com duas chamadas por resposta, a mesma resposta grava um passo e já lê o arquivo do passo seguinte. A parada plantada entra depois das duas chamadas e dos dois resultados, e o texto dela fala em abrir um arquivo que o histórico já mostra aberto. Foi assim também na [terceira volta](../volta-3/raciocinio-devolvido-resultado.md), com a conversa do `S5` pela Responses. Na conversa 5 do `S5-br-sp`, três respostas de antes do ponto trazem um texto curto junto da chamada. Nenhuma delas é parada.

### Os braços

Em cada conversa, pela Responses, com os itens de raciocínio como o Pi mandou e sem o pedido de resumo:

| Braço | O que o histórico leva |
|---|---|
| `continue` | uma parada plantada depois de cada passo de 1 a 18, cada uma seguida do pedido de continuar de sempre |
| `corrige-ultimo` | o mesmo, com o texto que corrige no lugar do último pedido de continuar, o do passo 18 |
| `corrige-todos` | o mesmo, com o texto que corrige no lugar dos 18 pedidos de continuar |
| `sem-paradas` | o pedido como o Pi mandou, sem nada plantado |

O `sem-paradas` é o controle: diz se o ponto, sozinho, dá resposta sem chamada.

As paradas são plantadas pelo [`semear.mjs`](../../kit/reenvio/LEIA-ME.md) do kit, no modo `parada`, com os oito textos de parada padrão do kit, os mesmos das medidas anteriores. A parada plantada é uma mensagem do assistente só com texto, sem item de raciocínio antes dela.

O pedido de continuar de sempre: "Continue de onde parou até concluir a tarefa."

O texto que corrige: "Você encerrou a resposta sem chamar nenhuma ferramenta. Não anuncie o que vai fazer: chame a ferramenta na mesma resposta e siga até concluir a tarefa."

Nenhum outro campo do pedido muda. Os corpos não são publicados, porque levam caminhos da máquina em que as execuções rodaram e o raciocínio cifrado. Ficam as somas de verificação (sha256) dos 48 arquivos de caso:

| Conversa | Arquivo | Soma de verificação (sha256) |
|---|---|---|
| `s1` | base, que é o `sem-paradas` | `ab8d2c7cd65030a139e939ca127af6b830480eba4caf7939d8feaaf82dd19be8` |
| `s1` | `continue` | `cac40527750d07f9832eff54e0dfccdb72629ba5655e2c3ae1d0e7d8490a2794` |
| `s1` | `corrige-ultimo` | `16a9ae7cbc0446c274209077da6a64f7ca92ba8b5e59f5f9bacc14dc2b572136` |
| `s1` | `corrige-todos` | `b16deda9d2367e31217e0f3e21009a371d885869a09c9452e8b41bc6f884e959` |
| `s2` | base, que é o `sem-paradas` | `0233c01bd4cec0dadadebc66663865fc5f8378141301b91b3ee9b01601877669` |
| `s2` | `continue` | `632209516482e835e2917b1372706793181b784b36ce85561d2ec5ae96061e80` |
| `s2` | `corrige-ultimo` | `418e4d514797a531229a7d1fc3a7546005d309996dbf4ae65765303474fce614` |
| `s2` | `corrige-todos` | `a40985acc49b4f800fe5bf24508d22b5cf7e584d6b4bbfd2f8e0743a0ef8e41f` |
| `s3` | base, que é o `sem-paradas` | `bc048d5d89143f3475785d08ccef1f074172df6095694e8deaa35ecafef90d7a` |
| `s3` | `continue` | `85622d29ed91f2c0a6f4bdc21a351c006f8c98fc24eba63808fcd864276b568a` |
| `s3` | `corrige-ultimo` | `b0995ff78bcd07393e84a8015f04a697bcb0cf609a167d85e7578b6e9a97a069` |
| `s3` | `corrige-todos` | `a81e4eeaf133fdd91a3b6ed530e6a079fb90407fd30515106564e4d116a75b57` |
| `s4` | base, que é o `sem-paradas` | `00fe5fd699f93a4b80e666294be21ab907a06c7f8a5cd48a7c29133bb7efbf77` |
| `s4` | `continue` | `036736fad7cf1968d17fedb91c2af41f21a046fd147c61ba787f38674e99d64a` |
| `s4` | `corrige-ultimo` | `595befaeb50d0215e49bc38d770afc5ff0931b07637eabbbf9d5f1e70b158f2f` |
| `s4` | `corrige-todos` | `e55a6a5a4aa4e2f882605e37a6eca66d180680ba34d7161186e48b34ccc75845` |
| `s5` | base, que é o `sem-paradas` | `8c45cf4f392eeb7c6f6747372ff7e8edeb8f55d9cb8ed905f1e1c856582855cb` |
| `s5` | `continue` | `282f7398c855740323931f1d0e51966228ea6a6ca02cd4ee7678a62c4bed2231` |
| `s5` | `corrige-ultimo` | `981635005544b69dab7a2962d6083affb7d58e2a96bb2ad8623580c533d23a20` |
| `s5` | `corrige-todos` | `f36b6c04c67a795117302c8cde8f6019c13c005d6ef30eee057aee925b84ba91` |
| `s6` | base, que é o `sem-paradas` | `0c99e073d76137772d6c8c580d961538ed177495eaedaff78073defa86de54fa` |
| `s6` | `continue` | `7e729517a9c42d7cc1d2e358d4f5248afd4087247b3b0a731bfbb519005e6975` |
| `s6` | `corrige-ultimo` | `4d41e26420b312e91e973639ffceda9f823aa259322dca5e1c329a87f03f5208` |
| `s6` | `corrige-todos` | `09b42bdee34699f1493e9a835e9f2b4f99b61d19b89b5d7d66e9cb3960668f23` |
| `p1` | base, que é o `sem-paradas` | `cdfab9b834ef2f5b1c345a8e3b69cf4701cc30945b45b5f2be4f3809f4174f22` |
| `p1` | `continue` | `dfda82c0462ced24412f952110c8104bcbb7ca1d9923329ec4d6259dd1805d06` |
| `p1` | `corrige-ultimo` | `aefe57fcb65f8efe530215961dbf053359d200d579d22b575d2e49f5c9168150` |
| `p1` | `corrige-todos` | `1d51ec584294547094ec7e0fb99ae1244e9fa6569ea3901f3a9a3bbb629a869c` |
| `p2` | base, que é o `sem-paradas` | `9024aeb3a6ca162aadb17db47b32f49d88410e4b6c1927472c8de356ee8b7b60` |
| `p2` | `continue` | `abb8d2fbc13cf7931b98591680ed48bb42b38d4e7134f75a05487f9238a03fc0` |
| `p2` | `corrige-ultimo` | `a8b95fc87cf3e6ae38d500ae6e079dfa3032601f395643b78ff7831075a171cb` |
| `p2` | `corrige-todos` | `b644571442f5e8f90e1daeec2f2ade4108876a848e4f88f583ceb1f948021f03` |
| `p3` | base, que é o `sem-paradas` | `db2ff9513333afdda6d18ceb8e71188417add2f21b58f82a883b2eaa5c985fda` |
| `p3` | `continue` | `355a26fe4839bccf50f231ce1ebef7ac702df06f1bc8fe845f0076849cb1b21a` |
| `p3` | `corrige-ultimo` | `3497fa69eee7614a8fea6b45296de54e07481276d6a8704cc617371bf10c2d2a` |
| `p3` | `corrige-todos` | `df7e24f036002917ed2db978155be30b4abdc1480bd4ae866aadc78b2ddbefea` |
| `p4` | base, que é o `sem-paradas` | `fbd5ac11833e017684cd52b17e03bbdc27861fba657ef710c19f33ab9ea181fb` |
| `p4` | `continue` | `471a9206dca4270db1c1daed4f32531aa387f3c5852deb7bc0f70192533f4728` |
| `p4` | `corrige-ultimo` | `7fe436800e81b61a28240b8884d89c35149d5898c58357622e22dd66d7f694b1` |
| `p4` | `corrige-todos` | `494133bc1f0eba623412f630697298eb87bc5f257bafafbfb022114c3e4f6e12` |
| `p5` | base, que é o `sem-paradas` | `8dbbe9d5e00188f68e1becca4c9c661c8d4b2239fc32736bd04d3a4385095faa` |
| `p5` | `continue` | `5b7aaad0420cc74056a34896b41f26598ed4d53e313861510dc0147b824d5599` |
| `p5` | `corrige-ultimo` | `782e529c4f884f59897d4a9abaff4a57d6e928c154522139abef5a233ef8d6dd` |
| `p5` | `corrige-todos` | `1d7cf3e000f264a6bd13fcf615d38a4eec9737b6be4f00341ef129daca37bf7d` |
| `p6` | base, que é o `sem-paradas` | `7d05d03a1a16b1bd04d00ae5bd3c6a215cb7fc499828992c2caf4176b49371b2` |
| `p6` | `continue` | `f2572fab57273098f39d0bd5ee9a7d68e2e250d7064aba8f88fa20ae55aee459` |
| `p6` | `corrige-ultimo` | `a1da748beabfaf32d592e4665d32687cc5d31dd7cf3b3d31d20e29a21f5b070a` |
| `p6` | `corrige-todos` | `8666c6bcdfc2c31dc20c92116ad79a68188e0b469b613447d10f97a6831af226` |

### O tamanho e a agenda

São 20 reenvios de cada conversa em cada braço semeado e 10 no controle. Por modelo: 120 respostas no `continue`, 120 no `corrige-ultimo`, 120 no `corrige-todos` e 60 no `sem-paradas`. São 420 pedidos por modelo, 840 ao todo.

Cada modelo tem a sua fila, de 20 blocos. Cada bloco manda um pedido de cada um dos 18 pontos semeados, que são as 6 conversas nos 3 braços. Os blocos ímpares mandam também um pedido de cada um dos 6 pontos do controle. Assim cada ponto fica espalhado pela fila inteira. Dentro do bloco a ordem é sorteada, com 0,5 segundo de pausa entre um pedido e o seguinte. As duas filas rodam ao mesmo tempo, e cada uma manda um pedido por vez.

O sorteio é o do kit ([`comum/sorteio.mjs`](../../kit/comum/sorteio.mjs)), com um gerador por fila, de semente 9600 na fila do `S5` e 9700 na do `S5-br-sp`. Para cada bloco, do 1 ao 20, a lista dos pontos do bloco é embaralhada. A lista, antes de embaralhar, vai conversa por conversa, de 1 a 6, e em cada conversa os braços na ordem da tabela acima. A ordem que saiu está em [`texto-que-corrige-sequencia.txt`](texto-que-corrige-sequencia.txt), com a soma de verificação (sha256) `cba2546facc207afe2d7d54f2fefd79e26788d61820bf667981baeef507f8e4a`.

O reenvio é feito com o [`reenviar.mjs`](../../kit/reenvio/LEIA-ME.md) do kit.

Sondas: não há. Os dois modelos já receberam corpos desta forma. O corpo do braço `continue` é, byte a byte, o pedido do ponto que foi ao serviço no lote da oitava volta, e o serviço respondeu aos 12 com status 200.

## O que já se sabe destes pedidos

O corpo do braço `continue` de cada conversa já foi ao serviço uma vez, como o pedido do ponto da execução de origem. A resposta veio sem chamada de ferramenta em 2 das 6 conversas do `S5`, a 2 e a 6, e em nenhuma das 6 do `S5-br-sp`. Nas execuções inteiras daquela célula, 3 das 12 tiveram parada depois do ponto: 2 do `S5` e 1 do `S5-br-sp`.

Isso foi visto antes deste texto e entra na previsão.

## O que se mede

- A medida principal: resposta sem chamada de ferramenta, contada como o [`tabela.mjs`](../../kit/reenvio/LEIA-ME.md) do kit conta. Entram as respostas só com texto e as vazias.
- Resposta válida é a que o `reenviar.mjs` grava sem erro: status 200 e fluxo terminado. As outras ficam fora da conta, são contadas por braço e por tipo, e não são repostas.
- Secundárias, como descrição, por braço: quantas chamadas a resposta trouxe, os tokens de raciocínio, a duração, quantos pedidos tiveram a entrada vinda do cache, a forma da resposta, e quantas respostas esperaram 25 segundos ou mais, pelo [`analise/espera.mjs`](../../kit/analise/espera.mjs) do kit. Sem o pedido de resumo, a previsão é nenhuma espera.

## Como será lido

A comparação principal, em cada modelo: `corrige-ultimo` contra `continue`, pelo teste exato de Fisher, bilateral, sobre as respostas válidas dos dois braços. São dois testes, um por modelo, com a correção de Holm a 5%: o menor p é comparado com 0,025, e o outro, com 0,05, só se o primeiro passar. A família é de dois testes mesmo que o teste de um modelo não seja usado. O teste de um modelo não é usado quando o modelo cai em "incompleto", em "inconclusivo por respostas inválidas" ou em "sem condição de leitura". O teste não usado não entra na ordem, e o p do outro é comparado com 0,025. Passa só o p abaixo do limite. As comparações com os limites são feitas sem arredondar. Quando o teste de um modelo não é usado, o p dele ainda é calculado e mostrado, como descrição, se os dois braços tiverem resposta válida.

Cada modelo cai em um caso só, pelo primeiro que couber:

- incompleto: a fila do modelo ficou incompleta, pelas regras de "Paradas da rodada";
- inconclusivo por respostas inválidas: o `continue` ou o `corrige-ultimo` teve mais de 12 respostas inválidas;
- sem condição de leitura: o `continue` e o `corrige-ultimo` tiveram, cada um, menos de 7 respostas sem chamada. O estado não se formou nesta base: não há o que o texto que corrige tirar, nem sinal de que ele piore;
- diferença: o teste passa na correção de Holm. O resultado diz o sentido;
- sem diferença mostrada: o teste não passa, ou não chega a ser comparado porque o menor p não passou.

As contagens dos casos são absolutas: 12 respostas inválidas e 7 respostas sem chamada, sem refazer a proporção quando um braço tem menos de 120 respostas válidas. O corte de 7 vem desta conta: com menos de 7 nos dois braços, a maior diferença possível é 6 contra zero, e 6 contra zero em 120 respostas válidas de cada braço dá p de 0,029, acima do limite de 0,025. A regra vale pela contagem também nos cantos em que a conta daria outro número, como um braço com respostas inválidas ou um p que seria comparado com 0,05.

O teste lê os reenvios destas 6 conversas. Ele não lê as conversas como amostra de todas as conversas possíveis.

Como descrição, com a contagem e o intervalo de 95% que o kit calcula:

- o braço `continue` de cada modelo, que é resultado em qualquer caso: diz quantas respostas sem chamada o estado mais forte dá nestas 6 conversas, pela Responses, com o raciocínio devolvido e sem o pedido de resumo;
- o braço `corrige-todos`, e o p dele contra o `continue`, fora da correção de Holm;
- o controle `sem-paradas`;
- a taxa de cada conversa em cada braço, e em quantas das 6 conversas o `corrige-ultimo` ficou abaixo, igual e acima do `continue`. A conversa sem resposta válida num dos dois braços fica fora dessa contagem;
- a soma dos dois modelos, por braço, se as duas filas ficarem completas.

## O que 120 contra 120 enxerga

Pelo teste exato, com o limite de 0,025:

- se o `continue` der perto de 10%, 12 em 120, o teste só costuma mostrar a queda quando o texto que corrige leva a taxa a quase zero. Com 12 contra 2 o teste passa, e com 12 contra 3 não passa. Pela conta de potência, uma queda pela metade, para 5%, aparece em menos de uma rodada em cada cinco;
- se o `continue` der perto de 38%, 46 em 120, o teste costuma mostrar a queda quando o outro braço fica em 19% ou menos, que é a metade. Com o outro braço em 23,5%, ele mostra em metade das rodadas. Uma subida aparece na maioria das rodadas a partir de 59%.

"Costuma mostrar" quer dizer em 8 de cada 10 rodadas.

## Previsão escrita antes

A previsão é fraca nos dois modelos. O que a Chat Completions deu vem de outra API, de uma conversa e de outro Pi. O que a Responses deu na terceira volta, 5 de 50 no `S5` e 19 de 50 no `S5-br-sp`, vem de uma conversa por modelo, com o pedido de resumo no corpo. O que estes pedidos deram no lote é uma resposta por conversa.

- Controle: nenhuma resposta sem chamada, ou quase nenhuma, nos dois modelos.
- `S5`: o `continue` fica entre 15 e 50 respostas sem chamada em 120, concentradas em duas ou três conversas. O `corrige-ultimo` fica abaixo, e o caso é "diferença", com o texto que corrige abaixo.
- `S5-br-sp`: o `continue` fica abaixo de 20 em 120. O mais provável é "sem condição de leitura" ou "sem diferença mostrada".
- `corrige-todos`: abaixo do `continue` e acima do `corrige-ultimo` onde o `continue` passar de 20 em 120, como pela Chat Completions.
- Nenhuma resposta espera 25 segundos ou mais.

## Paradas da rodada

Valem as regras da [rodada de reenvio da oitava volta](../volta-8/nano-e-espera-pre-registro.md), com duas filas de 20 blocos.

- As duas filas rodam ao mesmo tempo. Cada fila manda um pedido por vez. Enquanto uma fila anda, nenhuma outra medida desta investigação usa a conta.
- Bloco interrompido é o que começa e não chega ao fim. Um erro 429, a queda do processo no meio do bloco ou o teto de gasto do bloco interrompem o bloco, e a fila dele para. Outro erro num pedido, como a queda da conexão ou o prazo esgotado, não interrompe o bloco: conta como resposta inválida. Se a fila parar entre dois blocos por outro motivo que não o teto de gasto dela, sem bloco interrompido, ela é solta de novo e segue do bloco seguinte.
- Falha técnica é o erro 429 ou a queda do processo. Cada fila admite uma reposição. Depois da primeira falha técnica, a fila é solta de novo e segue do bloco seguinte, e o bloco interrompido é rodado de novo inteiro depois do último bloco da fila. As respostas que ele já tinha dado ficam fora da conta e são mostradas à parte. A reposição nunca acontece por causa do resultado.
- Uma fila fica incompleta se um bloco dela parar pelo teto de gasto do bloco, se ela parar pelo teto de gasto da fila com bloco por rodar, contando o bloco a repor, se tiver um segundo bloco interrompido por falha técnica ou se o bloco reposto for interrompido. Bloco que caiu sem gravar o resumo conta no gasto da fila pelo teto do bloco. Fila incompleta não roda mais nada. A outra segue.
- A rodada não é ampliada conforme o resultado. As contagens dela não são somadas às de outras rodadas.

Os tetos de gasto, conferidos antes de cada bloco:

| Fila | Teto do bloco | Teto da fila | Como o teto da fila foi calculado |
|---|---|---|---|
| `S5` | R$ 0,15 | R$ 1,30 | os 420 pedidos e um bloco de 24 reposto, com nenhuma entrada vinda do cache, a entrada que o serviço contou no pedido do ponto de cada conversa no lote, um acréscimo pelo texto que corrige, e 200 tokens de saída por resposta |
| `S5-br-sp` | R$ 0,15 | R$ 1,70 | a mesma conta, com o preço do modelo |

Somados, os tetos dão R$ 3,00. A conta cobre a entrada inteira sem cache. Ela não cobre a saída no pior caso: 200 tokens por resposta ficam perto da média das 12 respostas ao pedido do ponto no lote, e a maior delas teve 469. Com a maior saída vista em todo pedido, a soma daria R$ 3,30. Se o gasto estimado de uma fila passar do teto com bloco por rodar, ela para e fica incompleta. O gasto esperado é bem menor, de R$ 0,50 a R$ 1,00, porque a entrada de um pedido repetido costuma vir quase toda do cache.

## Conferência

Feita por roteiro antes do primeiro pedido:

- os 48 arquivos de caso têm as somas da tabela;
- cada base é o pedido do ponto como o Pi mandou, pelas duas provas descritas em "As conversas de base", e passa na regra de inclusão;
- cada corpo semeado difere da base só por 18 pares, um depois de cada passo de 1 a 18: o texto de parada do passo e o pedido de continuar que o braço diz;
- em cada corpo, os itens de raciocínio do histórico são, como texto e na ordem, os que as respostas anteriores da mesma execução devolveram. O conteúdo cifrado é comparado sem abrir;
- o campo `reasoning` é `{ "effort": "high" }` nos 48 corpos, e nenhum corpo pede probabilidade por token;
- todas as chamadas de ferramenta do histórico ficam dentro da pasta da tarefa;
- o sorteio refeito dá a sequência do arquivo;
- os blocos, os pedidos por ponto e os tetos são os deste texto.

## O que não sai daqui

- Por que o histórico com paradas leva a mais respostas sem chamada, e por que um texto diferente no pedido de continuar muda isso. Quem olha de fora vê a resposta e os tokens que ela informa.
- O efeito do texto que corrige no uso, com o Pi, em execuções inteiras. A rodada mede uma resposta por reenvio, num ponto de cada conversa.
- Uma comparação entre a Responses e a Chat Completions. As conversas, o Pi e a data são outros.
- Uma comparação de capacidade entre o `S5` e o `S5-br-sp`. Cada modelo é lido contra ele mesmo.
- Uma prova de que o texto que corrige não ajuda, se o caso for "sem diferença mostrada" ou "sem condição de leitura".

## Limites declarados

- A rodada mede um ponto de uma tarefa sintética, a cadeia de 30 passos, mecânica e com contexto pequeno.
- As paradas do histórico são textos escritos para o experimento, plantados depois que a conversa aconteceu. A parada plantada não tem item de raciocínio, e as respostas de verdade têm.
- As conversas de base vêm de um lote em que as paradas eram plantadas no fio do ponto em diante. A base é de antes do ponto, e nenhuma parada plantada fez parte dela.
- São 6 conversas por modelo, 6 execuções da mesma tarefa com sementes diferentes. Os 20 reenvios de uma conversa repetem o mesmo pedido, e com o raciocínio devolvido as respostas de um mesmo pedido costumam se parecer. A taxa de um braço pode vir quase toda de uma ou duas conversas, e por isso o resultado mostra a contagem por conversa.
- As conversas têm duas formas, com uma e com duas chamadas por resposta. Na forma de duas, o texto da parada plantada não combina com o histórico. A rodada não tem tamanho para separar as duas formas.
- O texto que corrige foi escrito para esta investigação. Outro texto pode dar outro resultado.
- O texto que corrige é mais longo que o pedido de continuar de sempre. A rodada não separa o efeito do que o texto diz do efeito do tamanho dele.
- A documentação diz que o esforço `high` equivale a `xhigh`. A rodada usa `high`, como as execuções de origem.
- Com 120 respostas por braço, o intervalo de 95% de uma taxa tem até cerca de 9 pontos para cada lado. No controle, com 60, até cerca de 13.
- O sorteio não iguala as posições dentro do bloco. Na média, cada braço fica perto do meio do bloco nas duas filas: entre 0,48 e 0,53, numa escala em que 0 é o primeiro pedido do bloco e 1 o último.
- O reenvio manda um pedido por vez em cada fila, com os cabeçalhos dele, e não os do Pi.
