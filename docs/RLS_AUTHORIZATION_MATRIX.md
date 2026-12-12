# Matriz preliminar de autorização — Hend Drinks

Este é um desenho inicial, NÃO são policies prontas para produção. Deve ser revisado após migrar login e confirmar regras do negócio.

## Identidade e papéis

- Fonte de identidade: Supabase Auth JWT.
- Vínculo: `perfis_usuarios.auth_user_id` (único, nullable durante migração).
- Perfil de autorização: linha protegida em `perfis_usuarios`, relacionada ao JWT por `auth_user_id`.
- `cargo`, `status`, `is_owner` só podem ser alterados por endpoint administrativo confiável; nunca confiar em user_metadata.
- Só `status='ativo'` pode acessar o app.
- `status='bloqueado'` e `pendente` não podem executar ações de negócio.

## Matriz preliminar

| Recurso | ADM ativo | Vendedor ativo | Bloqueado/pendente | Anônimo |
|---|---|---|---|---|
| perfis_usuarios | ler equipe; editar/desativar via função admin | ler apenas o próprio perfil mínimo | negar | negar |
| produtos | CRUD | leitura limitada ao PDV | negar | negar |
| vendas | ler todas; inserir; estornar/excluir apenas via ação controlada | inserir venda atribuída a si; ler apenas as próprias, se o PDV exigir histórico | negar | negar |
| despesas_extras | CRUD | negar | negar | negar |
| solicitacoes_exclusao | revisar e decidir | criar e consultar apenas a própria solicitação | negar | negar |

## Decisões de negócio ainda necessárias

- Vendedor pode consultar apenas as próprias vendas ou nenhuma venda anterior?
- Vendedor pode ler todos os produtos/estoque para operar o PDV?
- Exclusão/estorno de venda deve ser ADM-only e sempre gerar auditoria?
- ADM pode alterar cargo de outro ADM? Recomenda-se restringir a operação ao owner e registrar auditoria.
- Quais campos do perfil podem ser editados pelo próprio usuário?
- O cadastro de novo colaborador será convite exclusivamente ADM; a inscrição pública será removida/desativada.

## Requisitos técnicos das policies

- RLS ligado em todas as tabelas públicas expostas.
- Separar SELECT, INSERT, UPDATE e DELETE em policies explícitas.
- Usar `TO authenticated` e `auth.uid()`; nunca criar exceções `auth.uid() IS NULL`.
- Validar cargo/status em tabela privada ou função SECURITY DEFINER revisada, evitando recursão de policy.
- Não permitir ao usuário alterar o próprio cargo, status, is_owner ou auth_user_id.
- Não permitir que o cliente atribua `vendedor_id` de outra pessoa.
- Para ações administrativas e operações críticas, usar Edge Functions com JWT e verificação de autorização no servidor.
- Remover grants desnecessários a `anon`; grants e RLS precisam ser revisados em conjunto.
- Testar cada tabela/operação com anon, ADM, vendedor, pendente e bloqueado.
- Criar testes negativos: leitura de dados de outro vendedor, promoção de cargo, alteração de venda alheia, exclusão de usuário e escrita sem JWT.

## Por que não ativar RLS já?

O app ainda autentica com senha própria e usa chamadas diretas do navegador. Ligar RLS agora pode bloquear o sistema e, se forem mantidas policies permissivas, não corrigirá o problema. Primeiro migrar Auth e atualizar o cliente; depois ativar RLS com esta matriz convertida em policies testadas.
