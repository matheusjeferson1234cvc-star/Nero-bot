# Nero Bot — 27 falhas da suíte ampliada

## Correção das 27 falhas

O comando `npm run verify` agora executa os dois diretórios de testes do Bot. Na verificação após a correção, os 326 testes passaram, sem falhas ou testes ignorados.

O modelo de compatibilidade inicializa os cartões de plantão, preserva cartões já importados e recupera os cargos de ranking antigos por nível. Os testes passaram a usar as configurações por painel e a serialização do discord.js para validar os modais e controles disponíveis. Os recursos descontinuados continuam desativados.

## Registro anterior à correção

Na raiz do Bot, após `npm ci`, execute `node --test test/*.test.js tests/*.test.js`. Dos 326 testes, 299 passaram e 27 falharam. O [registro original](Nero-verificacao.md) descreve os fluxos antigos e a comparação histórica.

## 1. `tests/basic.test.js:6:1`

~~~text
tests/basic.test.js:6:1
✖ módulos e treze painéis RP disponíveis (1.237114ms)
  TypeError [Error]: Cannot convert undefined or null to object
      at Object.keys (<anonymous>)
      at TestContext.<anonymous> (tests/basic.test.js:8:23)
      at Test.runInAsyncScope (node:async_hooks:227:14)
      at Test.run (node:internal/test_runner/test:1402:25)
      at Test.start (node:internal/test_runner/test:1262:17)
      at startSubtestAfterBootstrap (node:internal/test_runner/harness:387:17)
~~~

## 2. `tests/basic.test.js:12:1`

~~~text
tests/basic.test.js:12:1
✖ configurações independentes entre Organização e Polícia (0.418385ms)
  TypeError [Error]: Cannot read properties of undefined (reading 'analises')
      at TestContext.<anonymous> (tests/basic.test.js:15:39)
      at Test.runInAsyncScope (node:async_hooks:227:14)
      at Test.run (node:internal/test_runner/test:1402:25)
      at Test.processPendingSubtests (node:internal/test_runner/test:974:18)
      at Test.postRun (node:internal/test_runner/test:1542:19)
      at Test.run (node:internal/test_runner/test:1467:12)
      at async startSubtestAfterBootstrap (node:internal/test_runner/harness:387:3)
~~~

## 3. `tests/basic.test.js:22:1`

~~~text
tests/basic.test.js:22:1
✖ plantões e formulários persistem no modelo (0.796332ms)
  AssertionError [ERR_ASSERTION]: Expected values to be strictly deep-equal:
  
  undefined !== {}
  
      at TestContext.<anonymous> (tests/basic.test.js:25:10)
      at Test.runInAsyncScope (node:async_hooks:227:14)
      at Test.run (node:internal/test_runner/test:1402:25)
      at Test.processPendingSubtests (node:internal/test_runner/test:974:18)
      at Test.postRun (node:internal/test_runner/test:1542:19)
      at Test.run (node:internal/test_runner/test:1467:12)
      at async Test.processPendingSubtests (node:internal/test_runner/test:974:7) {
    generatedMessage: true,
    code: 'ERR_ASSERTION',
    actual: undefined,
    expected: {},
    operator: 'deepStrictEqual',
    diff: 'simple'
  }
~~~

## 4. `tests/basic.test.js:29:1`

~~~text
tests/basic.test.js:29:1
✖ migração preserva dados e adiciona configurações sem apagar fichas (1.808205ms)
  TypeError [Error]: Cannot read properties of undefined (reading 'status')
      at TestContext.<anonymous> (tests/basic.test.js:35:48)
      at Test.runInAsyncScope (node:async_hooks:227:14)
      at Test.run (node:internal/test_runner/test:1402:25)
      at Test.processPendingSubtests (node:internal/test_runner/test:974:18)
      at Test.postRun (node:internal/test_runner/test:1542:19)
      at Test.run (node:internal/test_runner/test:1467:12)
      at async Test.processPendingSubtests (node:internal/test_runner/test:974:7)
~~~

## 5. `tests/basic.test.js:41:1`

~~~text
tests/basic.test.js:41:1
✖ configurações específicas têm precedência e padrão continua funcional (0.162363ms)
  TypeError [Error]: Cannot set properties of undefined (setting 'membro')
      at TestContext.<anonymous> (tests/basic.test.js:43:30)
      at Test.runInAsyncScope (node:async_hooks:227:14)
      at Test.run (node:internal/test_runner/test:1402:25)
      at Test.processPendingSubtests (node:internal/test_runner/test:974:18)
      at Test.postRun (node:internal/test_runner/test:1542:19)
      at Test.run (node:internal/test_runner/test:1467:12)
      at async Test.processPendingSubtests (node:internal/test_runner/test:974:7)
~~~

## 6. `tests/career.test.js:28:1`

~~~text
tests/career.test.js:28:1
✖ migração de servidor anterior mantém registros antigos (1.533607ms)
  AssertionError [ERR_ASSERTION]: Expected values to be strictly deep-equal:
  
  undefined !== []
  
      at TestContext.<anonymous> (tests/career.test.js:31:42)
      at Test.runInAsyncScope (node:async_hooks:227:14)
      at Test.run (node:internal/test_runner/test:1402:25)
      at Test.processPendingSubtests (node:internal/test_runner/test:974:18)
      at Test.postRun (node:internal/test_runner/test:1542:19)
      at Test.run (node:internal/test_runner/test:1467:12)
      at async Test.processPendingSubtests (node:internal/test_runner/test:974:7) {
    generatedMessage: true,
    code: 'ERR_ASSERTION',
    actual: undefined,
    expected: [],
    operator: 'deepStrictEqual',
    diff: 'simple'
  }
~~~

## 7. `tests/duty.test.js:7:1`

~~~text
tests/duty.test.js:7:1
✖ nova entrada cria cartão único e impede duas entradas abertas (1.499145ms)
  TypeError [Error]: Cannot set properties of undefined (setting 'PNT-1')
      at start (src/duty.js:14:18)
      at TestContext.<anonymous> (tests/duty.test.js:8:26)
      at Test.runInAsyncScope (node:async_hooks:227:14)
      at Test.run (node:internal/test_runner/test:1402:25)
      at Test.start (node:internal/test_runner/test:1262:17)
      at startSubtestAfterBootstrap (node:internal/test_runner/harness:387:17)
~~~

## 8. `tests/duty.test.js:12:1`

~~~text
tests/duty.test.js:12:1
✖ tempo de pausa é excluído do ranking (0.429439ms)
  TypeError [Error]: Cannot set properties of undefined (setting 'PNT-1')
      at start (src/duty.js:14:18)
      at TestContext.<anonymous> (tests/duty.test.js:13:18)
      at Test.runInAsyncScope (node:async_hooks:227:14)
      at Test.run (node:internal/test_runner/test:1402:25)
      at Test.processPendingSubtests (node:internal/test_runner/test:974:18)
      at Test.postRun (node:internal/test_runner/test:1542:19)
      at Test.run (node:internal/test_runner/test:1467:12)
      at async startSubtestAfterBootstrap (node:internal/test_runner/harness:387:3)
~~~

## 9. `tests/duty.test.js:22:1`

~~~text
tests/duty.test.js:22:1
✖ cartão cancelado permanece no histórico mas sai do ranking (0.255956ms)
  TypeError [Error]: Cannot set properties of undefined (setting 'PNT-3')
      at start (src/duty.js:14:18)
      at TestContext.<anonymous> (tests/duty.test.js:23:18)
      at Test.runInAsyncScope (node:async_hooks:227:14)
      at Test.run (node:internal/test_runner/test:1402:25)
      at Test.processPendingSubtests (node:internal/test_runner/test:974:18)
      at Test.postRun (node:internal/test_runner/test:1542:19)
      at Test.run (node:internal/test_runner/test:1467:12)
      at async Test.processPendingSubtests (node:internal/test_runner/test:974:7)
~~~

## 10. `tests/duty.test.js:31:1`

~~~text
tests/duty.test.js:31:1
✖ pausa não permite pausa duplicada nem retorno se não houver pausa (0.251896ms)
  TypeError [Error]: Cannot set properties of undefined (setting 'PNT-4')
      at start (src/duty.js:14:18)
      at TestContext.<anonymous> (tests/duty.test.js:32:18)
      at Test.runInAsyncScope (node:async_hooks:227:14)
      at Test.run (node:internal/test_runner/test:1402:25)
      at Test.processPendingSubtests (node:internal/test_runner/test:974:18)
      at Test.postRun (node:internal/test_runner/test:1542:19)
      at Test.run (node:internal/test_runner/test:1467:12)
      at async Test.processPendingSubtests (node:internal/test_runner/test:974:7)
~~~

## 11. `tests/duty.test.js:37:1`

~~~text
tests/duty.test.js:37:1
✖ rank automático calcula níveis por horas efetivamente trabalhadas (0.180279ms)
  TypeError [Error]: Cannot read properties of undefined (reading '2')
      at rankTier (src/duty.js:47:26)
      at TestContext.<anonymous> (tests/duty.test.js:38:15)
      at Test.runInAsyncScope (node:async_hooks:227:14)
      at Test.run (node:internal/test_runner/test:1402:25)
      at Test.processPendingSubtests (node:internal/test_runner/test:974:18)
      at Test.postRun (node:internal/test_runner/test:1542:19)
      at Test.run (node:internal/test_runner/test:1467:12)
      at async Test.processPendingSubtests (node:internal/test_runner/test:974:7)
~~~

## 12. `tests/duty.test.js:43:1`

~~~text
tests/duty.test.js:43:1
✖ ranking filtra módulos e soma cartões válidos (0.199453ms)
  TypeError [Error]: Cannot set properties of undefined (setting 'PNT-1')
      at start (src/duty.js:14:18)
      at TestContext.<anonymous> (tests/duty.test.js:44:18)
      at Test.runInAsyncScope (node:async_hooks:227:14)
      at Test.run (node:internal/test_runner/test:1402:25)
      at Test.processPendingSubtests (node:internal/test_runner/test:974:18)
      at Test.postRun (node:internal/test_runner/test:1542:19)
      at Test.run (node:internal/test_runner/test:1467:12)
      at async Test.processPendingSubtests (node:internal/test_runner/test:974:7)
~~~

## 13. `tests/duty.test.js:50:1`

~~~text
tests/duty.test.js:50:1
✖ migração do v1.1 mantém turno ativo e ficha existente (0.691502ms)
  TypeError [Error]: Cannot read properties of null (reading 'status')
      at TestContext.<anonymous> (tests/duty.test.js:52:67)
      at Test.runInAsyncScope (node:async_hooks:227:14)
      at Test.run (node:internal/test_runner/test:1402:25)
      at Test.processPendingSubtests (node:internal/test_runner/test:974:18)
      at Test.postRun (node:internal/test_runner/test:1542:19)
      at Test.run (node:internal/test_runner/test:1467:12)
      at async Test.processPendingSubtests (node:internal/test_runner/test:974:7)
~~~

## 14. `tests/duty.test.js:57:1`

~~~text
tests/duty.test.js:57:1
✖ ranks de equipes são independentes e herdados corretamente (0.144579ms)
  TypeError [Error]: Cannot set properties of undefined (setting 'rank1')
      at TestContext.<anonymous> (tests/duty.test.js:58:43)
      at Test.runInAsyncScope (node:async_hooks:227:14)
      at Test.run (node:internal/test_runner/test:1402:25)
      at Test.processPendingSubtests (node:internal/test_runner/test:974:18)
      at Test.postRun (node:internal/test_runner/test:1542:19)
      at Test.run (node:internal/test_runner/test:1467:12)
      at async Test.processPendingSubtests (node:internal/test_runner/test:974:7)
~~~

## 15. `tests/duty.test.js:66:1`

~~~text
tests/duty.test.js:66:1
✖ cargo usado no ponto fica vinculado ao cartão, mesmo após configurar outro cargo (0.297203ms)
  TypeError [Error]: Cannot set properties of undefined (setting 'PNT-20')
      at start (src/duty.js:14:18)
      at TestContext.<anonymous> (tests/duty.test.js:67:26)
      at Test.runInAsyncScope (node:async_hooks:227:14)
      at Test.run (node:internal/test_runner/test:1402:25)
      at Test.processPendingSubtests (node:internal/test_runner/test:974:18)
      at Test.postRun (node:internal/test_runner/test:1542:19)
      at Test.run (node:internal/test_runner/test:1467:12)
      at async Test.processPendingSubtests (node:internal/test_runner/test:974:7)
~~~

## 16. `tests/modals.test.js:31:1`

~~~text
tests/modals.test.js:31:1
✖ modais de recrutamento e registro têm upload fictício opcional (0.749617ms)
  TypeError [Error]: modals.makeModal is not a function
      at TestContext.<anonymous> (tests/modals.test.js:33:22)
      at Test.runInAsyncScope (node:async_hooks:227:14)
      at Test.run (node:internal/test_runner/test:1402:25)
      at Test.start (node:internal/test_runner/test:1262:17)
      at startSubtestAfterBootstrap (node:internal/test_runner/harness:387:17)
~~~

## 17. `tests/modals.test.js:40:1`

~~~text
tests/modals.test.js:40:1
✖ modal de ausência e advertência respeitam limite Discord (0.335349ms)
  TypeError [Error]: modals.makeModal is not a function
      at TestContext.<anonymous> (tests/modals.test.js:42:18)
      at Test.runInAsyncScope (node:async_hooks:227:14)
      at Test.run (node:internal/test_runner/test:1402:25)
      at Test.processPendingSubtests (node:internal/test_runner/test:974:18)
      at Test.postRun (node:internal/test_runner/test:1542:19)
      at Test.run (node:internal/test_runner/test:1467:12)
      at async startSubtestAfterBootstrap (node:internal/test_runner/harness:387:3)
~~~

## 18. `tests/modals.test.js:47:1`

~~~text
tests/modals.test.js:47:1
✖ modal de motivo de promoção é privado e obrigatório (0.165523ms)
  TypeError [Error]: modals.careerReasonModal is not a function
      at TestContext.<anonymous> (tests/modals.test.js:48:17)
      at Test.runInAsyncScope (node:async_hooks:227:14)
      at Test.run (node:internal/test_runner/test:1402:25)
      at Test.processPendingSubtests (node:internal/test_runner/test:974:18)
      at Test.postRun (node:internal/test_runner/test:1542:19)
      at Test.run (node:internal/test_runner/test:1467:12)
      at async Test.processPendingSubtests (node:internal/test_runner/test:974:7)
~~~

## 19. `tests/operations.test.js:20:1`

~~~text
tests/operations.test.js:20:1
✖ perfil agrega somente dados do usuário e módulo correto (0.543924ms)
  TypeError [Error]: Cannot set properties of undefined (setting 'PNT-1')
      at Object.start (src/duty.js:14:18)
      at TestContext.<anonymous> (tests/operations.test.js:21:32)
      at Test.runInAsyncScope (node:async_hooks:227:14)
      at Test.run (node:internal/test_runner/test:1402:25)
      at Test.processPendingSubtests (node:internal/test_runner/test:974:18)
      at Test.postRun (node:internal/test_runner/test:1542:19)
      at Test.run (node:internal/test_runner/test:1467:12)
      at async Test.processPendingSubtests (node:internal/test_runner/test:974:7)
~~~

## 20. `tests/ranks-priority.test.js:5:1`

~~~text
tests/ranks-priority.test.js:5:1
✖ ranking aplica prioridade ao cargo específico, depois bate-ponto e depois geral (0.905759ms)
  TypeError [Error]: Cannot set properties of undefined (setting 'rank1')
      at TestContext.<anonymous> (tests/ranks-priority.test.js:7:28)
      at Test.runInAsyncScope (node:async_hooks:227:14)
      at Test.run (node:internal/test_runner/test:1402:25)
      at Test.start (node:internal/test_runner/test:1262:17)
      at startSubtestAfterBootstrap (node:internal/test_runner/harness:387:17)
~~~

## 21. `tests/ui-static.test.js:31:1`

~~~text
tests/ui-static.test.js:31:1
✖ cada painel V2 tem GIF com nome próprio e máximo 10 filhos no container (1.005642ms)
  TypeError [Error]: Cannot convert undefined or null to object
      at Object.keys (<anonymous>)
      at TestContext.<anonymous> (tests/ui-static.test.js:33:64)
      at Test.runInAsyncScope (node:async_hooks:227:14)
      at Test.run (node:internal/test_runner/test:1402:25)
      at Test.start (node:internal/test_runner/test:1262:17)
      at startSubtestAfterBootstrap (node:internal/test_runner/harness:387:17)
~~~

## 22. `tests/ui-static.test.js:41:1`

~~~text
tests/ui-static.test.js:41:1
✖ configuração de cargos e seleção de cartões não estouram o limite V2 (0.812312ms)
  TypeError [Error]: Cannot convert undefined or null to object
      at Object.keys (<anonymous>)
      at TestContext.<anonymous> (tests/ui-static.test.js:43:63)
      at Test.runInAsyncScope (node:async_hooks:227:14)
      at Test.run (node:internal/test_runner/test:1402:25)
      at Test.processPendingSubtests (node:internal/test_runner/test:974:18)
      at Test.postRun (node:internal/test_runner/test:1542:19)
      at Test.run (node:internal/test_runner/test:1467:12)
      at async startSubtestAfterBootstrap (node:internal/test_runner/harness:387:3)
~~~

## 23. `tests/ui-static.test.js:51:1`

~~~text
tests/ui-static.test.js:51:1
✖ os 26 painéis têm cabeçalho temático e dicas visuais com emojis (0.220431ms)
  TypeError [Error]: Cannot convert undefined or null to object
      at Object.keys (<anonymous>)
      at TestContext.<anonymous> (tests/ui-static.test.js:53:68)
      at Test.runInAsyncScope (node:async_hooks:227:14)
      at Test.run (node:internal/test_runner/test:1402:25)
      at Test.processPendingSubtests (node:internal/test_runner/test:974:18)
      at Test.postRun (node:internal/test_runner/test:1542:19)
      at Test.run (node:internal/test_runner/test:1467:12)
      at async Test.processPendingSubtests (node:internal/test_runner/test:974:7)
~~~

## 24. `tests/ui-static.test.js:63:1`

~~~text
tests/ui-static.test.js:63:1
✖ menus de configuração organizam cargos, canais e logs por emoji (0.183486ms)
  TypeError [Error]: ui.settingsCard is not a function
      at TestContext.<anonymous> (tests/ui-static.test.js:66:25)
      at Test.runInAsyncScope (node:async_hooks:227:14)
      at Test.run (node:internal/test_runner/test:1402:25)
      at Test.processPendingSubtests (node:internal/test_runner/test:974:18)
      at Test.postRun (node:internal/test_runner/test:1542:19)
      at Test.run (node:internal/test_runner/test:1467:12)
      at async Test.processPendingSubtests (node:internal/test_runner/test:974:7)
~~~

## 25. `tests/ui-static.test.js:75:1`

~~~text
tests/ui-static.test.js:75:1
✖ central oferece anúncio e painel Gestão contém três ações disciplinadoras (5.250188ms)
  AssertionError [ERR_ASSERTION]: The expression evaluated to a falsy value:
  
    assert.ok(ids.includes(`staff:announce:${module}`))
  
      at TestContext.<anonymous> (tests/ui-static.test.js:80:10)
      at Test.runInAsyncScope (node:async_hooks:227:14)
      at Test.run (node:internal/test_runner/test:1402:25)
      at Test.processPendingSubtests (node:internal/test_runner/test:974:18)
      at Test.postRun (node:internal/test_runner/test:1542:19)
      at Test.run (node:internal/test_runner/test:1467:12)
      at async Test.processPendingSubtests (node:internal/test_runner/test:974:7) {
    generatedMessage: true,
    code: 'ERR_ASSERTION',
    actual: false,
    expected: true,
    operator: '==',
    diff: 'simple'
  }
~~~

## 26. `tests/ui-static.test.js:87:1`

~~~text
tests/ui-static.test.js:87:1
✖ central de configuração tem seletores de cargos e canais gerais (0.27934ms)
  TypeError [Error]: ui.settingsCard is not a function
      at TestContext.<anonymous> (tests/ui-static.test.js:90:18)
      at Test.runInAsyncScope (node:async_hooks:227:14)
      at Test.run (node:internal/test_runner/test:1402:25)
      at Test.processPendingSubtests (node:internal/test_runner/test:974:18)
      at Test.postRun (node:internal/test_runner/test:1542:19)
      at Test.run (node:internal/test_runner/test:1467:12)
      at async Test.processPendingSubtests (node:internal/test_runner/test:974:7)
~~~

## 27. `tests/ui-static.test.js:103:1`

~~~text
tests/ui-static.test.js:103:1
✖ 26 painéis sem escalas e CSV e gestão tem configurações próprias (0.651369ms)
  AssertionError [ERR_ASSERTION]: The expression evaluated to a falsy value:
  
    assert.ok(ids.includes(`open:ausencias:${m}:central`))
  
      at TestContext.<anonymous> (tests/ui-static.test.js:112:10)
      at Test.runInAsyncScope (node:async_hooks:227:14)
      at Test.run (node:internal/test_runner/test:1402:25)
      at Test.processPendingSubtests (node:internal/test_runner/test:974:18)
      at Test.postRun (node:internal/test_runner/test:1542:19)
      at Test.run (node:internal/test_runner/test:1467:12)
      at async Test.processPendingSubtests (node:internal/test_runner/test:974:7) {
    generatedMessage: true,
    code: 'ERR_ASSERTION',
    actual: false,
    expected: true,
    operator: '==',
    diff: 'simple'
  }
~~~

