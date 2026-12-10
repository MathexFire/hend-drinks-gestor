# Runbook — Migração segura para Supabase Auth

## Não executar ainda em produção

Pré-condições:
- [ ] Backup exportado e validado, incluindo os três perfis e dados comerciais.
- [ ] Confirmar com o responsável a divergência de produtos (auditoria anterior: 35; consulta atual: 0).
- [ ] SMTP testado com uma conta própria e URL de redirect confirmada.
- [ ] Revisar o SQL aditivo em `supabase/migrations/20261210000100_add_auth_user_id.sql`.

## O que a primeira migração faz
- Adiciona `auth_user_id uuid` nullable em `public.perfis_usuarios`.
- Cria FK para `auth.users(id)` com `ON DELETE RESTRICT`.
- Cria índice único parcial para impedir que uma identidade Auth seja ligada a mais de um perfil.
- Não altera nenhum registro existente, não mexe em senha, não cria conta Auth e não liga RLS.

## Próxima implementação
1. Edge Function de bootstrap/convite administrativo, protegida e sem expor service-role.
2. Criar uma identidade Auth para cada perfil existente, sem mudar o UUID legado.
3. Associar `auth_user_id` ao perfil correto.
4. Implementar login com `signInWithPassword`, buscar perfil pelo `auth_user_id`, conferir status e encerrar sessão quando bloqueado.
5. Implementar recuperação com `resetPasswordForEmail` e atualização com `updateUser`.
6. Substituir todos os fluxos que gravam/consultam `perfis_usuarios.senha`.
7. Testar papéis e fluxos antes de planejar remoção da coluna `senha`.
8. Só depois desenhar e testar políticas RLS por tabela/operação.

## Testes de aceite
- ADM 1 e ADM 2 entram e continuam administradores.
- Vendedor ativo entra apenas no PDV.
- Perfil bloqueado não consegue entrar, mesmo que possua Auth user.
- Logout invalida a sessão e login exige credenciais.
- Recuperação só pode ser concluída por link enviado ao e-mail da conta.
- Vendas antigas continuam com os mesmos `vendedor_id` e `vendedor_nome`.
- Nenhuma conta consegue elevar o próprio cargo/status por metadados editáveis.
- Nenhuma chave secreta aparece no HTML, no navegador ou no repositório.
