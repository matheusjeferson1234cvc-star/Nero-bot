# CENTRAL DE HORAS — Nero Bot v4.5.5

Bot Discord.js de ponto por turnos, com equipes opcionais, convites no próprio servidor e painel web na Vercel.

## Monitoramento oficial

O painel de status consulta a rota explícita \`/api/health?check=database\` do site e verifica separadamente a conexão do Discord. O domínio oficial de produção é usado como fallback quando \`CENTRAL_API_URL\` e \`NERO_STATUS_SITE_URL\` não estão definidos.

A latência do Discord é medida novamente a cada ciclo. Falhas de verificação não são tratadas como disponibilidade confirmada.

## Integração

A proteção por turno é aplicada pelo servidor da API da Vercel, e não apenas pela tela. A sincronização do bot com o site usa \`CENTRAL_API_URL\` e \`BOT_SYNC_SECRET\`.

Consulte os arquivos de instalação e as variáveis privadas da Discloud antes de atualizar o bot.
