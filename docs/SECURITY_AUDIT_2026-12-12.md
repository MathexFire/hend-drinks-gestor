# Auditoria de segurança — 12/12/2026

Projeto Supabase: `agqemurpwgmdvqciuifm` (ACTIVE_HEALTHY, PostgreSQL 17.11, sa-east-1)  
Código analisado: `index.html` na branch `main` (SHA `e5bd850e51390940665fda57395c9ac6a4ca918a`)  
Branch de trabalho: `feature/hend-ai-foundation-2026-12-02`

## Estado confirmado por leitura

| Tabela | Registros | RLS |
|---|---:|---|
| perfis_usuarios | 3 | desligado |
| produtos | 0 | desligado |
| vendas | 1 | desligado |
| despesas_extras | 2 | desligado |
| solicitacoes_exclusao | 2 | desligado |

- `auth.users`: 0.
- Edge Functions: nenhuma.
- Migrações registradas: nenhuma.
- Quatro policies permissivas `ALL`, role `public`, `USING(true)`, `WITH CHECK(true)`: perfis_usuarios, produtos, vendas, despesas_extras.
- `solicitacoes_exclusao`: sem policy identificada.
- Supabase Security Advisor: RLS disabled (5 tabelas) e policies existentes com RLS desligado (4 tabelas), severidade crítica.

## Código legado — achados

- Login lê `perfis_usuarios` e compara `usr.senha !== senha` no navegador.
- Sessão própria gravada em `localStorage` por até sete dias; a validação consulta perfil por e-mail, sem validar token Supabase Auth.
- Cadastro público insere nome, email, senha, cargo e status; cargo/status são decididos pelo frontend comparando e-mail com `EMAIL_ADMIN_ME`.
- Recuperação valida e-mail + nome e grava senha diretamente em `perfis_usuarios`.
- Alteração de senha própria lê a senha antiga na tabela e grava nova senha.
- Redefinição administrativa grava nova senha diretamente na tabela.
- Cadastro administrativo insere colaborador diretamente em `perfis_usuarios`.
- A interface esconde áreas de ADM com JavaScript; isso não é autorização no banco.
- Operações observadas no código:
  - perfis_usuarios: select 5, insert 2, update 6, delete 2
  - produtos: select 1, insert 1, update 3, delete 1
  - vendas: select 1, insert 1, delete 1
  - despesas_extras: select 1, insert 1
  - solicitacoes_exclusao: select 2, insert 1, update 1

## Riscos

1. Qualquer cliente com a chave publicável e acesso à Data API pode alcançar tabelas expostas porque RLS está desligado e há grants padrão.
2. A coluna `senha` parece armazenar texto simples e é lida pelo navegador.
3. Nome + e-mail não é prova de posse da caixa postal; recuperação atual pode permitir tomada de conta.
4. Papel/cargo não pode ser decidido no frontend nem confiar em `user_metadata` alterável pelo próprio usuário.
5. Ocultar abas não protege dados nem endpoints.
6. Não há camada server-side/Edge Function instalada.

## Restrições de mudança

Não ligar RLS, apagar policies, remover coluna senha, criar contas Auth, alterar dados, modificar SMTP ou implantar funções nesta rodada sem backup verificado e desenho de autorização aprovado. Não tocar em `main`.

## Divergências a resolver

- Relatório anterior: 35 produtos; banco atual: 0.
- Vendas: usuário relatou exclusão geral; banco atual tem 1.
- Despesas: relatório anterior 0; banco atual 2.
- A última imagem SMTP mostrava campos incompletos; não há prova de teste de entrega.
- Backup completo do banco ainda não confirmado.

## Plano imediato

1. Confirmar e exportar backup íntegro, com prova de leitura.
2. Investigar histórico de produtos, vendas e despesas sem mutações.
3. Definir URL exata do site e finalizar remetente de e-mail verificado.
4. Implementar Supabase Auth e vínculo `auth_user_id` mantendo IDs legados.
5. Implementar convites individuais para os perfis já cadastrados; manter bloqueado o perfil bloqueado.
6. Migrar todos os fluxos de senha para Auth e testar.
7. Criar matriz de autorização real e policies separadas por operação.
8. Ativar RLS em homologação e executar testes anon/ADM/vendedor/bloqueado.
9. Publicar apenas depois de teste completo e rollback disponível.
10. Implantar Edge Function Hend AI com autenticação, limites, validação de permissões e IA somente leitura no primeiro momento.
