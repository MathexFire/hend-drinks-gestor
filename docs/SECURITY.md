# Hend Drinks — Modelo de segurança

## Princípios
- Supabase Auth é a identidade autenticada.
- `perfis_usuarios.auth_user_id` vincula identidade e perfil de negócio.
- Só perfil com `status = 'ativo'` tem acesso operacional.
- `cargo = 'ADM'` define operações administrativas.
- A autorização é aplicada no banco (RLS), nas Edge Functions e na RPC de venda.
- O cliente nunca recebe service-role nem segredos de provedores de IA.

## Políticas aplicadas
| Tabela | Leitura | Escrita |
|---|---|---|
| perfis_usuarios | próprio perfil; ADM ativo vê equipe | próprio nome/e-mail; ADM gerencia cargo/status |
| produtos | todos os perfis ativos | somente ADM |
| vendas | vendedor vê suas vendas; ADM vê todas | criação pela RPC atômica; sem INSERT direto pelo cliente |
| despesas_extras | ADM | ADM |
| solicitacoes_exclusao | solicitante e ADM | solicitante cria pedido pendente; ADM revisa |

A coluna `senha` do perfil legado não tem SELECT nem UPDATE concedidos a `authenticated`. O vínculo `auth_user_id` também não pode ser alterado pelo cliente. O frontend deve usar uma lista explícita de colunas. A migration `20261212171952_grant_safe_profile_updates.sql` libera UPDATE somente em `nome`, `email`, `cargo`, `status` e `is_owner`; a RLS e o trigger restringem os campos por perfil.

## Funções internas
- `private.current_active_profile_id()`: retorna o ID do perfil ativo ligado ao JWT.
- `private.is_active_admin()`: verifica cargo ADM e status ativo.
- `private.guard_profile_sensitive_fields()`: impede usuário comum de alterar o próprio cargo, status, is_owner, vínculo Auth ou senha legada.

As funções auxiliares ficam no schema não exposto `private`. Não mover para `public` nem conceder execução a `anon`.

## Venda atômica
`public.hend_register_sale(uuid,numeric,text,jsonb)` usa SECURITY DEFINER para garantir operação transacional e atualizar estoque sem expor privilégios gerais. O search_path da função foi fixado como vazio; tabelas e auth.uid() são qualificados por schema. A ACL concede EXECUTE somente a authenticated e service_role (além do owner), nunca a anon/PUBLIC. A função valida `auth.uid()`, perfil ativo e produtos/estoque; EXECUTE deve permanecer revogado de `PUBLIC` e `anon`, concedido apenas a `authenticated` (e role operacional do servidor, quando necessário). Não remover as validações nem trocar por insert/update separados.

## Estorno de venda
`public.hend_delete_sale(uuid)` é a única rota de exclusão individual de venda. Ela exige ADM ativo, bloqueia a linha da venda, valida cada item do snapshot, repõe o estoque e exclui o registro na mesma transação. Se faltar snapshot ou produto, toda a operação é revertida. EXECUTE é permitido a `authenticated` e `service_role`, nunca a `anon`/`PUBLIC`. Não conceder DELETE direto na tabela `vendas` nem voltar ao DELETE pelo frontend.

O advisor do Supabase pode sinalizar funções SECURITY DEFINER expostas a authenticated. Esse alerta deve ser tratado como revisão obrigatória, não como motivo para liberar execução anônima nem retirar a RPC sem substituir o fluxo atômico.

## Checklist antes de produção
- [ ] Login dos três perfis testado; vendedor bloqueado não acessa operações.
- [ ] ADM consulta e gerencia produtos/equipe/despesas.
- [ ] Vendedor lê produtos e apenas suas vendas.
- [ ] Vendedor não consegue editar preço/custo/estoque, despesas ou cargo.
- [ ] Venda por checkout e Camaleo usa RPC e reduz estoque uma única vez.
- [ ] Ação do Camaleo exige confirmação.
- [ ] Reset/limpeza geral não existe no frontend.
- [ ] Segredos permanecem em Supabase Secrets.
- [ ] Backup e restauração foram testados antes de publicar.
