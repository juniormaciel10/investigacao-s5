# Linha do tempo

Cada passo da investigação, do mais antigo ao mais novo. Horários de Brasília. O gasto na conta da Maritaca aparece sempre que muda.

## 21 de dezembro de 2026

| Hora | O que aconteceu |
|---|---|
| 02:54 | Pedido do autor: os modelos S5 param antes de concluir tarefas longas no Pi e é preciso mandar continuar. Ele pede testes de tarefas longas, um plano amplo debatido antes de o trabalho começar, correções quando houver e tudo documentado aqui |
| 02:55 | Reconhecimento. O Pi (versão 1.8.0) fala com a Maritaca pela Chat Completions, com os modelos S5, S5-br-sp, S5-nano, Sabiá 4 e Sabiazinho 4 |
| 03:01 | Documentação pública da Maritaca clonada (repositório `maritaca-ai/maritalk-api`, commit `6aaf539`, de 07/12/2026). Saldo da conta lido, para controlar o gasto |
| 03:03 | Primeira leitura de uma amostra de uso real de 19/12, só por contagem: 414 respostas, 151 fins de turno, nenhum erro de API e nenhum corte por limite. Aparece o padrão "anuncia a próxima ação e encerra sem chamar a ferramenta" |
| 03:10 | Plano v1 escrito, com dez hipóteses |
| 03:12 | Primeira rodada do debate: três modelos, cada um em contexto novo e só com leitura, dão pareceres independentes sobre o plano |
| 03:29 | Os três pareceres chegaram. As afirmações sobre o código do Pi foram conferidas nos arquivos antes de serem aceitas |
| 03:33 | Regra de privacidade: das sessões reais saem só contagens. Nenhum trecho de conversa é copiado, publicado ou reenviado à API |
| 03:35 | Segunda rodada do debate: contestação de oito afirmações em disputa. Terminou às 03:37, sem disputa restante que a evidência pudesse resolver |
| 03:40 | Leitura do cartão e do formato de conversa do S5-nano, que tem pesos abertos. O cartão diz que o modelo foi treinado com o raciocínio dos turnos anteriores mantido no histórico. A hipótese do raciocínio que não volta passa a ter base documental. O modelo pode rodar local, o que permite ver o texto bruto gerado |
| 03:47 | [Plano final](PLANO.md) fechado. Nenhum teste contra a API foi feito até aqui. Gasto: R$ 0,00 |
| 04:10 | Começa a preparação, em frentes paralelas. Umas constroem o kit: um servidor que imita a API, o gravador de tráfego, a cadeia de passos com o verificador, um agente mínimo, a bancada e os perfis do Pi. Outras leem o código do Pi e a documentação da Maritaca. Nada disso fala com a API real |
| 04:15 | Porta de publicação montada e provada. Só sai o que está numa lista, e uma varredura barra segredo, caminho de máquina, dado pessoal e termo interno no commit e no push. Na prova, 13 amostras ruins e um trecho da chave real foram barrados, e a chave não apareceu na saída |
| 04:22 | Primeiro pacote montado: o [resumo](README.md), o plano e esta linha do tempo |
| 04:29 | Revisão independente do pacote: nada que barrasse a publicação. As imprecisões que o revisor apontou foram corrigidas antes do envio |
| 04:30 | Leitura do código do Pi concluída. Ela levantou 18 pontos de atenção sobre a integração, que ainda vão ser conferidos por teste |
| 04:38 | Gravador de tráfego pronto, com 18 testes |
| 04:40 | Primeira publicação neste repositório (commit `241b232`) |
| 04:48 | Leitura da documentação pública e dos termos de uso da Maritaca concluída. Ela definiu 45 sondas de API e apontou 16 possíveis inconsistências na documentação, que ainda vão ser conferidas uma a uma |
| 04:53 | [Limites de conduta](PLANO.md#limites-de-conduta) acrescentados ao plano, a partir da leitura dos termos de uso: a investigação é independente, registra só o comportamento observado da API documentada e envia só conteúdo sintético. Entra também uma hipótese nova, a da penalidade de presença (H11) |
