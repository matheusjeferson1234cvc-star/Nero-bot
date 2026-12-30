# Nero Bot e Nero Site

Os commits locais são 0e1966d no bot e 209a037 no site, ambos em fix/seguranca.

## Verificação

- Bot com npm run verify — 286 aprovados. Site com npm test — 120 aprovados.
- Bot com node --test test/*.test.js tests/*.test.js — 326 testes, 299 aprovados e 27 falhas. Esse total inclui a suíte ativa.
- Comparei os locais de falha com a versão anterior 7eb2344. As 27 falhas já existiam entre as 35 daquela versão.
- As verificações usaram imagens PNG reais e serialização do discord.js, um cliente com login simulado e serviços externos simulados. Não houve teste de entrega real no Discord, alteração em banco remoto ou implantação.
- Verifiquei a exclusividade de comandos do servidor oficial, permissões dos comandos restritos, edição dos convites, autorização de avaliações, confirmação simultânea de tickets, configurações por servidor, horários e recuperação de dados. Também testei bloqueios de PV, texto alternativo, falha da geração de imagens e manutenção de botões. O código de confirmação de identidade fica no texto da mensagem.
- A rotina de aplicação automática de advertências de presença permanece desabilitada. O cartão disciplinar da hierarquia tem envio próprio.

## Testes antigos que ainda falham

Os testes de plantão, cargos e perfis usam estruturas antigas de dados. Os de modais e interface dependem de funções substituídas no fluxo atual. Não reativei módulos antigos para atender a esses testes. Os arquivos live-duty.test.js e live-panels.test.js verificam o fluxo atual.

- `tests/basic.test.js:6:1`
- `tests/basic.test.js:12:1`
- `tests/basic.test.js:22:1`
- `tests/basic.test.js:29:1`
- `tests/basic.test.js:41:1`
- `tests/career.test.js:28:1`
- `tests/duty.test.js:7:1`
- `tests/duty.test.js:12:1`
- `tests/duty.test.js:22:1`
- `tests/duty.test.js:31:1`
- `tests/duty.test.js:37:1`
- `tests/duty.test.js:43:1`
- `tests/duty.test.js:50:1`
- `tests/duty.test.js:57:1`
- `tests/duty.test.js:66:1`
- `tests/modals.test.js:31:1`
- `tests/modals.test.js:40:1`
- `tests/modals.test.js:47:1`
- `tests/operations.test.js:20:1`
- `tests/ranks-priority.test.js:5:1`
- `tests/ui-static.test.js:31:1`
- `tests/ui-static.test.js:41:1`
- `tests/ui-static.test.js:51:1`
- `tests/ui-static.test.js:63:1`
- `tests/ui-static.test.js:75:1`
- `tests/ui-static.test.js:87:1`
- `tests/ui-static.test.js:103:1`
