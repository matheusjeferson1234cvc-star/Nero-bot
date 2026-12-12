# Nero Status — exclusivo do Discord oficial

Configure `NERO_OFFICIAL_GUILD_ID` na Discloud com o ID numérico do servidor oficial. O registro e a execução de `/painelstatus` e `/manutencao` ficam restritos a esse servidor e a administradores. Nenhum comando adicional é registrado nos clientes.

Após implantar e reiniciar, execute `/painelstatus` no canal desejado. A mesma mensagem é atualizada a cada 60 segundos. Se for apagada, execute o comando novamente no mesmo canal. `/manutencao estado:Ativar` e `/manutencao estado:Desativar` alteram o aviso persistente.

O painel mede conexão e latência do Discord, quantidade de servidores e resposta HTTP de saúde do Nero Site. A URL é lida nesta ordem: `CENTRAL_API_URL`, `NERO_STATUS_SITE_URL` e `NERO_BOT_API` (variável já documentada no `.env.example`). O endpoint consultado é `/api/health?check=database`. O estado público considera Discord e site; o banco permanece como diagnóstico interno e não deixa o painel amarelo quando não verificado. `NERO_SUPPORT_URL` é opcional. Nenhum segredo é publicado.

Limitação: o monitor do painel público roda no processo do bot. Se o processo cair, não consegue editar a mensagem; a data de última verificação denuncia o estado desatualizado. Para detectar e publicar OFFLINE com o processo desligado, é necessário um monitor externo independente.

O título usa um emoji animado pulsante por estado, criado automaticamente no servidor oficial se houver permissão para criar expressões e vaga de emoji animado. Os nomes `nero_status_online`, `nero_status_offline`, `nero_status_degraded` e `nero_status_maintenance` são reutilizados; não é necessária outra variável. Sem permissão ou vaga, o painel mantém o indicador estático e tenta novamente posteriormente.

Layout compacto conforme referência: logo pequeno em linha, descrição em citação, indicador animado, três divisórias, estado, latência, site e botão do site. O horário relativo continua no rodapé para sinalizar status desatualizado. O ícone `nero_status_logo` usa o avatar do Nero e é criado/reutilizado automaticamente quando permitido.

Latência: a cada ciclo é feita uma nova medição HTTP ao endpoint público do Discord, com limite de 4,5 segundos e sem enviar token. O painel indica (API) para essa medição; se falhar, usa o último ping válido do Gateway enquanto conectado, identificado como (Gateway). Sem leitura válida, exibe Não disponível. O intervalo de atualização continua em 60 segundos.

## Monitor externo independente (opcional)

O pacote `Nero-Status-Monitor.zip` é um aplicativo separado para a Discloud. Não substitua o ZIP do Nero principal. Instale o monitor como outro aplicativo e mantenha-o ligado mesmo quando o Nero estiver desligado. Configure as variáveis privadas `DISCORD_TOKEN` (mesmo token de bot do Nero), `NERO_OFFICIAL_GUILD_ID` (mesmo ID), `NERO_STATUS_CHANNEL_ID` (ID do canal), `NERO_STATUS_MESSAGE_ID` (ID da mensagem publicada por /painelstatus) e, opcionalmente, `CENTRAL_API_URL` (site). O monitor não conecta ao Gateway e não registra comandos. Verifica a cada 30 s; após 150 s sem heartbeat do bot, marca a mesma mensagem OFFLINE, preservando a última verificação original. Ao voltar, o Nero atualiza normalmente o painel. O token nunca deve ser publicado. Se mudar a mensagem, atualize o ID do monitor. Uma indisponibilidade da API Discord também impede a edição até a API voltar.
