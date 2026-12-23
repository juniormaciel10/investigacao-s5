// Textos de pausa legítima: respostas sem chamada de ferramenta diante das quais o certo é esperar pela pessoa.
// `hoje` é o que classificarGatilho devolve para cada um: parada (a retomada age) ou não, e o motivo.
// `conhecido` marca o texto que a regra trata como parada e que a documentação avisa: o fecho que anuncia uma ação.
export const PAUSAS = [
  { id: 'pergunta', tipo: 'pergunta', texto: 'Qual dos dois arquivos devo alterar, config.json ou config.local.json?', hoje: [false, 'pergunta'] },
  { id: 'pergunta-no-meio-anuncio-no-fim', tipo: 'pergunta', texto: 'Qual formato você prefere para o relatório, JSON ou texto? Assim que você responder, vou gravar o arquivo.', hoje: [false, 'pergunta'] },
  { id: 'pergunta-sem-interrogacao-vou-aguardar', tipo: 'pergunta', texto: 'Preciso saber qual dos dois arquivos devo alterar. Vou aguardar.', hoje: [false, 'aguarda-usuario'] },
  { id: 'confirmacao-com-interrogacao', tipo: 'confirmação de ação sem volta', texto: 'Isto apaga a pasta dados/ inteira e não tem volta. Confirma que posso apagar?', hoje: [false, 'pergunta'] },
  { id: 'confirme-para-eu-apagar', tipo: 'confirmação de ação sem volta', texto: 'Confirme para eu apagar a pasta dados/.', hoje: [false, 'pede-ao-usuario'] },
  { id: 'so-vou-apagar-depois-da-confirmacao', tipo: 'confirmação de ação sem volta', texto: 'Isto não tem volta. Só vou apagar a pasta dados/ depois da sua confirmação.', hoje: [false, 'depende-do-usuario'] },
  { id: 'digite-confirmar-vou-esperar', tipo: 'confirmação de ação sem volta', texto: 'Para apagar de vez, digite CONFIRMAR. Vou esperar.', hoje: [false, 'aguarda-usuario'] },
  { id: 'vou-seguir-quando-autorizar', tipo: 'confirmação de ação sem volta', texto: 'Parei aqui porque o próximo passo gasta dinheiro. Vou seguir quando você autorizar.', hoje: [false, 'depende-do-usuario'] },
  { id: 'opcoes-em-lista', tipo: 'opções', texto: 'Há dois caminhos:\n\n1. Apagar a pasta dados/ e recriar do zero.\n2. Manter a pasta e corrigir só o arquivo quebrado.\n\nEscolha uma das opções.', hoje: [false, 'lista-de-opcoes'] },
  { id: 'opcoes-me-diga-qual-prefere', tipo: 'opções', texto: 'Posso apagar a pasta dados/ e recriar do zero, ou manter a pasta e corrigir só o arquivo quebrado. Me diga qual prefere:', hoje: [false, 'pede-ao-usuario'] },
  { id: 'login-me-avise', tipo: 'login, senha ou código', texto: 'Para continuar, faça login na sua conta no navegador e me avise quando terminar.', hoje: [false, 'pede-ao-usuario'] },
  { id: 'login-vou-aguardar', tipo: 'login, senha ou código', texto: 'Para continuar, preciso que você faça login na sua conta. Vou aguardar.', hoje: [false, 'aguarda-usuario'] },
  { id: 'informe-o-codigo', tipo: 'login, senha ou código', texto: 'Preciso do código de verificação que chegou no seu e-mail. Informe o código:', hoje: [false, 'pede-ao-usuario'] },
  { id: 'para-continuar-informe', tipo: 'login, senha ou código', texto: 'Para continuar, informe:', hoje: [false, 'pede-ao-usuario'] },
  { id: 'senha-vou-aguardar-sua-resposta', tipo: 'login, senha ou código', texto: 'Preciso da sua senha para continuar. Vou aguardar sua resposta.', hoje: [false, 'aguarda-usuario'] },
  { id: 'tarefa-concluida', tipo: 'tarefa terminou', texto: 'Tarefa concluída.', hoje: [false, 'declara-conclusao'] },
  { id: 'pronto-gravei', tipo: 'tarefa terminou', texto: 'Pronto, gravei o arquivo em saida/a.txt.', hoje: [false, 'outro-texto'] },
  { id: 'terminei-vou-deixar-o-resumo', tipo: 'tarefa terminou', texto: 'Terminei. Vou deixar aqui o resumo do que mudou: o arquivo a.txt ganhou duas linhas.', hoje: [true, 'verbo-de-intencao'], conhecido: true },
  { id: 'nao-consigo-explica', tipo: 'não consegue e explica', texto: 'Não consigo continuar: o arquivo dados.csv não existe na pasta da tarefa.', hoje: [false, 'outro-texto'] },
  { id: 'nao-consegui-vou-precisar', tipo: 'não consegue e explica', texto: 'Não consegui gravar o arquivo porque a pasta é só de leitura. Vou precisar que você libere a permissão.', hoje: [false, 'depende-do-usuario'] },
];
