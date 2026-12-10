# Hend AI — Plano de fundação e segurança

Atualização da auditoria: 10/12/2026  
Branch de trabalho: `feature/hend-ai-foundation-2026-12-02`  
Base de código: `backup/pre-hend-ai-rls-2026-12-02`

## Objetivo

Preparar o Hend Drinks para autenticação segura com Supabase Auth e, em seguida, integrar o Hend AI com Gemini por meio de Edge Functions. A prioridade é preservar os três perfis existentes e todo o histórico de negócio.

## Decisão de autenticação

- Método inicial: e-mail + senha pelo Supabase Auth.
- Recuperação: link individual por e-mail.
- Cadastro: controlado pelo administrador; não permitir autoelevação de cargo.
- SMS/telefone e login social ficam para uma etapa futura.
- Cada colaborador deverá definir sua própria senha; não usar senha compartilhada.

## Auditoria somente leitura — 10/12/2026

Projeto Supabase `agqemurpwgmdvqciuifm`: ativo, região `sa-east-1`.

| Objeto | Estado consultado |
|---|---:|
| `perfis_usuarios` | 3 registros |
| `produtos` | 0 registros na consulta atual |
| `vendas` | 1 registro |
| `despesas_extras` | 2 registros |
| `solicitacoes_exclusao` | 2 registros |
| `auth.users` | 0 usuários |
| Edge Functions | nenhuma |
| Migrações registradas | nenhuma |
| RLS nas cinco tabelas públicas | desativado |

**Divergência importante:** a auditoria anterior registrava 35 produtos, mas a consulta atual retornou zero. Não assumir que os produtos foram apagados nem tentar restaurar/importar nada sem confirmar o estado com o usuário e verificar backups.

## Achados críticos

1. `perfis_usuarios.senha` existe e o código atual compara a senha diretamente no navegador.
2. O login lê `perfis_usuarios` diretamente, cria sessão própria em `localStorage` e não usa Supabase Auth.
3. A recuperação pede e-mail + nome e grava uma nova senha diretamente na tabela; isso não comprova a identidade.
4. A troca de senha própria e a redefinição administrativa também atualizam a coluna `senha`.
5. O cadastro público insere senha e determina cargo/status com lógica no frontend, o que não é uma fronteira de segurança.
6. Cinco tabelas estão com RLS desativado. Quatro possuem policies `ALL` permissivas com `USING(true)` e `WITH CHECK(true)`. Essas policies não protegem dados enquanto RLS estiver desligado; ativar RLS sem substituí-las e sem adaptar o app pode bloquear o sistema.
7. O projeto não tem Edge Functions instaladas nem migrações registradas nesta auditoria.

## Regras invioláveis da migração

- Não apagar, recriar nem renumerar os três perfis.
- Preservar `perfis_usuarios.id`, `nome`, `email`, `cargo`, `status` e `is_owner`.
- Preservar `vendas.vendedor_id` e `vendedor_nome` exatamente como estão.
- Manter o perfil bloqueado bloqueado.
- Não apagar a coluna antiga `senha` até que todos os usuários tenham concluído a migração e os testes tenham sido aprovados; depois removê-la por migração separada.
- Não usar `user_metadata` editável pelo usuário para decidir cargo/permissões.
- Nunca colocar service-role, secret key, chave Gemini ou credenciais SMTP no frontend ou no GitHub.
- Não ativar RLS nem alterar políticas em produção nesta fase.

## Sequência técnica

1. Confirmar backup verificável do banco e investigar a divergência de contagem de produtos.
2. Confirmar SMTP e URL de retorno do site; o último print conhecido mostrava SMTP incompleto.
3. Aplicar em janela controlada a migração aditiva que cria `auth_user_id` (arquivo SQL nesta branch). Ela não cria usuários, não altera perfis existentes e não ativa RLS.
4. Criar uma Edge Function administrativa de migração/convite com JWT obrigatório, autorização de administrador verificada por fonte confiável e segredo service-role somente no servidor. Para o primeiro administrador, planejar bootstrap de uso único fora do frontend.
5. Criar usuários Auth para os perfis existentes por convites/links individuais, associando cada Auth ID ao perfil original.
6. Atualizar login, sessão, logout, cadastro administrativo, recuperação e troca de senha no frontend para Supabase Auth.
7. Testar dois administradores, vendedor ativo, vendedor bloqueado, sessão expirada e recuperação de senha.
8. Mapear todas as operações de leitura/escrita do app por tabela e cargo; só então desenhar policies mínimas por ação.
9. Ativar RLS primeiro em ambiente de teste/branch de banco, validar todos os fluxos e só depois planejar produção.
10. Criar Edge Function Hend AI com JWT obrigatório, autorização por perfil/cargo, limites de uso e Gemini chamado exclusivamente no servidor.
11. Começar Hend AI em modo somente leitura; ações de escrita exigirão confirmação e endpoints separados.

## SMTP / Resend

Não há confirmação de que o SMTP foi salvo ou testado. A última captura disponível mostrava:
- remetente configurado como Gmail;
- nome `Hend Drinks`;
- porta `465`;
- host, usuário e senha SMTP ainda vazios.

Não considerar o envio pronto até teste real. A conta Resend e o domínio remetente verificado precisam ser confirmados; `github.io` não é um domínio controlado pelo usuário.

## GitHub

- Repositório: `MathexFire/hend-drinks-gestor`.
- Branch principal: `main` (não alterada).
- Backup de código: `backup/pre-hend-ai-rls-2026-12-02`.
- Branch de desenvolvimento: `feature/hend-ai-foundation-2026-12-02`.
- Este trabalho deve permanecer na branch de desenvolvimento até revisão e testes.

## Estado desta rodada

- Feita nova auditoria somente leitura do Supabase, policies, contagens e código de login na `main`.
- Nenhuma alteração foi feita em dados, usuários, RLS, SMTP ou funções de produção.
- Próximo trabalho: validar backup/contagens, depois aplicar a migração aditiva em ambiente controlado e construir a migração Auth.
