# NERO BOT — Discord

Bot Discord do ecossistema Nero, hospedado na **Discloud**.

## Inicialização

- Entrada real: `index.js` → `src/bot.js`
- Inicialização: `npm start`
- Node: 22.12 ou superior
- Arquivo de configuração: `discloud.config`
- O workflow `Nero - Pacote Discloud` valida o código e monta o ZIP. A publicação depende do Auto Deploy configurado na Discloud ou do envio do pacote; o workflow não usa token de deploy.

## Variáveis na aplicação do bot na Discloud

- `DISCORD_TOKEN`: token de login do bot.
- `NERO_BOT_API`: URL HTTPS pública do Nero Site, sem `/api`.
- `BOT_SYNC_SECRET`: mesmo segredo configurado na aplicação do site.
- `DATA_DIR`: diretório de dados persistentes, se configurado na hospedagem.
- `BOT_OWNER_DISCORD_ID`, `NERO_OFFICIAL_GUILD_ID`, `NERO_SUPPORT_URL`: opcionais.

## Fluxo com o Nero Site

O bot mantém os módulos e operações do Discord. O site administra configurações permitidas e consulta dados sincronizados. A comunicação usa `NERO_BOT_API` e `BOT_SYNC_SECRET`.

**Não confunda os tokens:** o processo do bot usa `DISCORD_TOKEN`; a aplicação do site usa `DISCORD_BOT_TOKEN` para suas chamadas administrativas à API do Discord. Configure o token do mesmo bot nas duas aplicações.

## Boas-vindas, convites e Boost

- A configuração fica centralizada no Nero Site em **Boas-vindas e Boost**, separada por servidor.
- O bot publica entrada e agradecimento por Boost em Componentes V2, com banners próprios do Nero.
- O rastreamento de convites compara os usos dos convites do servidor; para identificar o autor, o bot precisa da permissão **Gerenciar Servidor** e do intent de convites habilitado no Gateway.
- Configure os canais de entrada, logs de convites, agradecimento e logs de Boost no painel do site.

## Verificação

```bash
npm run verify
```

Nunca coloque tokens ou segredos no código, no GitHub ou em mensagens.
