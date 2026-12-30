# Nero Bot e Nero Site

## Correção das 27 falhas

O comando `npm run verify` agora executa os dois diretórios de testes do Bot. Na verificação após a correção, os 326 testes passaram, sem falhas ou testes ignorados.

O modelo de compatibilidade inicializa os cartões de plantão, preserva cartões já importados e recupera os cargos de ranking antigos por nível. Os testes passaram a usar as configurações por painel e a serialização do discord.js para validar os modais e controles disponíveis. Os recursos descontinuados continuam desativados.

## Registro anterior à correção

A branch `fix/seguranca` reúne as alterações de permissões, mensagens privadas, imagens, recrutamento e configurações por servidor. O Bot também inclui ajustes de tickets, plantões e hierarquia. O Site inclui migrações do Supabase. Revise as migrações e a integração com o Discord antes de publicar em produção.

## Origem e verificação

Os ZIPs substituem a árvore de arquivos do Bot em `29ffd8f` e do Site em `4a19e2a`. Os identificadores locais informados no [registro original](Nero-verificacao.md) são referências históricas. Os pacotes vieram sem o histórico Git.

Com Node 24.22.3, passaram os 286 testes de `npm run verify` no Bot e os 120 de `npm test` no Site. A suíte ampliada do Bot inclui a ativa e reproduziu os [27 erros antigos](RELATORIO-27-FALHAS.md). As localizações coincidem com o registro original. A comparação histórica com `7eb2344` vem desse registro e não foi repetida.

A entrega se limita às branches. Não houve validação de entrega real no Discord nem aplicação das migrações nesta verificação.
