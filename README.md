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

## Instalação e recuperação

1. Instale as dependências com `npm ci` e configure as variáveis acima.
2. Ative Server Members Intent e, para ler respostas em mensagens, Message Content Intent no portal do Discord. Confira a hierarquia do bot e os cargos de aprovação configurados em cada servidor. Reserve a administração do recrutamento a administradores.
3. Execute `npm run verify` e depois `npm start`. Use `/painelbateponto` para publicar o painel e configurar cargos, horários e logs. Em atualizações, preserve o diretório de dados.
4. Se as duas cópias do banco estiverem inválidas, pare o bot, preserve os dois arquivos para recuperação e restaure um `database.json` válido no diretório de dados antes de reiniciar.

O bot verifica os prazos de resposta a cada 30 segundos, inclusive após reinício. Inscrições sem início expiram após 24 horas. Se o Discord rejeitar cargos ou canais, corrija a configuração pendente no site. O bot repetirá a validação.

## Comprovantes privados

As novas mensagens privadas usam `src/private-message.js` e `src/dm-image.js`. O segundo arquivo também fica em `recrutamento/lib/dm-image.js` no site, que é implantado separadamente. Mantenha as duas cópias sincronizadas. Instale com `npm ci`, mantendo as dependências nativas opcionais do Sharp e uma fonte como DejaVu Sans no servidor.

- O comprovante é gerado em memória. A foto e o ícone são opcionais e vêm da CDN do Discord. Os botões continuam na mensagem.
- Se a geração falhar ou o Discord rejeitar o formato ou tamanho do anexo, o bot tenta entregar o conteúdo original. Um PV bloqueado ou uma falha de rede de resultado incerto não provoca reenvio imediato.
- O botão de notificações do ponto só controla o comprovante ao encerrar o ponto. A preferência de mensagens da competição também continua valendo.
- A integração de ausência mantém a aplicação automática de advertências desativada. Advertências disciplinares da hierarquia continuam independentes.
- A entrada automática e o cargo temporário de serviço não podem conceder Administrador, Gerenciar Servidor ou Gerenciar Cargos. O registro exige um canal reservado e impede que a pessoa analise o próprio pedido.

Use `npm run verify` para os testes do fluxo atual. Os testes de roteamento usam um cliente Discord com login simulado. A verificação de todos os arquivos com `node --test test/*.test.js tests/*.test.js` inclui testes anteriores à troca dos módulos de plantão, gestão, formulários e painéis. Esses testes ainda dependem de interfaces removidas.
