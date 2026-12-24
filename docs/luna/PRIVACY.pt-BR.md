# Privacidade — RC Surface for LUNA 1.0.2

## Conexões de rede

- O Worker do hub troca apenas mensagens de sinalização para estabelecer a conexão WebRTC entre o celular e o complemento. Ele não armazena áudio nem dados da sessão.
- O complemento contata o Worker de licenças para ativação e renovação. Cada chave vale para um computador, identificado por um ID aleatório. Atualizar ou reinstalar o complemento nesse computador mantém a licença e não pede a chave de novo. Para trocar de computador, ative a mesma chave no novo. As três primeiras trocas não têm espera, e depois é uma a cada 30 dias. Se precisar antes, escreva para gabwormtrad@gmail.com.
- O Worker de relatórios (app-reports.app-reports-worker.workers.dev) verifica se há uma versão mais recente. Os avisos de atualização levam à biblioteca do Gumroad (licença paga) ou à página do teste. Os links Buy, Get a trial e de atualização abrem no navegador padrão.

## Guardado no computador

O complemento guarda a chave e o documento da licença, o ID aleatório do computador, o endereço do celular (sala), o token do controlador e a sua resposta sobre os relatórios de falhas no arquivo de preferências do LUNA no computador. Eles continuam lá quando você atualiza ou reinstala o complemento. Outros complementos instalados no LUNA poderiam ler esse arquivo.

## Relatórios opcionais de falhas

O envio vem desativado. Escolha Sim na primeira abertura para permitir relatórios automáticos. Desmarque a opção na página do complemento a qualquer momento para interromper os envios.

O Worker de relatórios recebe o texto filtrado do erro, a versão do complemento, o estado da licença e uma impressão digital da falha. Partes de caminhos de arquivos podem permanecer no texto. O complemento envia um relatório por tipo de falha e guarda os últimos 100 tipos. No máximo um relatório é enviado a cada dez minutos, e um envio que falhou conta como tentado. Um tipo esquecido pode voltar a ser enviado.
