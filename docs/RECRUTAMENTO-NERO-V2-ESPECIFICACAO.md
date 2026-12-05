# Recrutamento Nero Bot — especificação V2

## Objetivo
Integrar o recrutamento ao Nero Bot e reutilizar o motor, os cartões e o padrão visual do sistema de provas existente. Não criar um segundo sistema de provas nem um site de recrutamento independente.

## Fluxo do candidato
1. O candidato aciona o painel público de recrutamento.
2. Antes da abertura do ticket, envia os dados do personagem RP: nome no jogo, ID do personagem e imagem do RG fictício do personagem.
3. Após concluir o formulário, o Nero abre o ticket privado normal.
4. O motor de provas existente conduz as perguntas, uma por vez, com o mecanismo de tempo e finalização já utilizado nas provas.
5. Ao terminar, a candidatura aguarda a análise administrativa.
6. A administração analisa o RG e decide manualmente por aprovar ou reprovar.
7. O Nero registra o responsável e publica o resultado usando o mesmo padrão de cartões das provas existentes.

## Banco de perguntas
- Banco inicial com 30 perguntas exclusivamente sobre regras gerais de Roleplay (RP).
- Conteúdo neutro, adequado tanto a organizações quanto a polícias; não incluir doutrina específica de uma organização.
- Cada pergunta terá alternativas A, B, C e D e uma resposta correta.
- Cada servidor mantém seu próprio conjunto de perguntas.
- A prova poderá selecionar de 20 a 30 perguntas do banco.
- Administradores poderão adicionar, editar, excluir e reorganizar perguntas.
- A edição deve estar disponível tanto no site quanto nos painéis/comandos do bot.
- Reutilizar o mecanismo de prova existente sempre que tecnicamente possível.

## Formulário e RG
- Campos: nome RP/no jogo, ID do personagem e imagem do RG fictício.
- O RG é analisado por uma pessoa autorizada; não há aprovação automática nem leitura automática do documento.
- A tela de decisão administrativa deve destacar somente a imagem do RG, com ações Aprovar e Reprovar, conforme definido pelo proprietário do projeto.
- A implementação precisa respeitar as limitações reais de componentes do Discord para upload de arquivos; não simular um campo de imagem em modal se a API/biblioteca não suportar.

## Permissões e configurações
Todas as opções devem estar disponíveis no site e no próprio bot, sincronizadas por servidor:
- cargos autorizados a iniciar recrutamentos;
- cargos autorizados a aprovar/reprovar;
- canal de logs;
- canal único de publicação dos cartões de aprovados e reprovados;
- cargos atribuídos após aprovação;
- banco de perguntas, quantidade de perguntas, tempo e nota mínima;
- publicação/edição do painel de recrutamento.

## Publicações e logs
- Painel público sem GIF.
- Resultado de aprovado e reprovado publicado no mesmo canal configurado.
- Reutilizar os cartões/componentes visuais do sistema de provas existente, não criar um formato de publicação paralelo.
- Registrar abertura, envio da ficha, conclusão da prova, decisão, responsável e horário.
- A administração é responsável por analisar o RG e decidir; o bot apenas executa as configurações e registra a ação.

## Metas e histórico
- Contabilizar atividade dos recrutadores a partir dos eventos reais do fluxo, sem substituir a decisão administrativa.
- Manter histórico por servidor, sem misturar candidatos, perguntas, configurações ou resultados de servidores diferentes.

## Critérios de aceite
- Site e bot leem/escrevem a mesma configuração por servidor.
- Uma alteração feita em um canal reflete no outro.
- Não é possível iniciar ou decidir sem os cargos autorizados (administradores do servidor preservam o acesso administrativo definido no produto).
- Candidato não abre ticket antes de concluir o formulário.
- O ticket usa o motor de provas existente.
- A decisão é manual e o cartão de resultado usa o mesmo padrão das provas.
- Aprovados e reprovados vão para o mesmo canal configurado.
- Não há GIF no painel.
