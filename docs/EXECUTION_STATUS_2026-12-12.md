# Hend Drinks — registro histórico de execução (12/12/2026)

> **ATENÇÃO: documento histórico, não usar como estado atual.** Foi escrito antes da troca do provedor e antes da aplicação de RLS. Para o estado atual, leia `docs/QA_REPORT_2026-12-12.md`, `docs/SECURITY.md` e `docs/AI_HANDOFF.md`. O texto abaixo registra decisões e bloqueios daquele momento; referências a Gemini, RLS desativado e funções não implantadas estão desatualizadas.

## Decisões aprovadas
- Hend AI: escolher o modelo pelo equilíbrio entre custo e capacidade; implementação inicial usa `gemini-3.5-flash-lite`, modelo estável listado pela documentação Google consultada em 12/12/2026.
- E-mail transacional: Resend via SMTP do Supabase Auth.
- Login inicial: e-mail + senha com Supabase Auth.
- Notificações: permanecem desativadas, conforme pedido anterior.

## Auditoria de produção — leitura somente
Projeto: `agqemurpwgmdvqciuifm` (Hend Drinks - Gestor), PostgreSQL 17.11, região sa-east-1.

Contagens atuais:
- perfis_usuarios: 3
- produtos: 0
- vendas: 1
- despesas_extras: 2
- solicitacoes_exclusao: 2
- auth.users: 0
- Edge Functions: nenhuma
- Triggers nas tabelas públicas consultadas: nenhuma

Perfis agrupados (sem expor dados pessoais):
- 2 ADM ativos (um com is_owner=true)
- 1 Vendedor bloqueado

Segurança:
- RLS desativado nas cinco tabelas públicas.
- Quatro policies permissivas ALL com USING(true) e WITH CHECK(true), role public.
- solicitacoes_exclusao sem policy.
- `perfis_usuarios.senha` permanece coluna texto legado.
- Código atual ainda faz login legado e salva alteração de senha diretamente em perfis_usuarios.

Esquema de estoque e vendas:
- produtos: id, nome, categoria, custo, preco, comissao, estoque, created_at, imagem_url.
- vendas: id, vendedor_id (texto), vendedor_nome, total, comissao_total, forma_pagamento, itens (jsonb), created_at.
- itens da venda usam produto_id, nome, custo, preco, comissao e quantidade.

## Implementação nesta branch
- `supabase/functions/hend-ai-stock/index.ts`: função Edge somente leitura; valida JWT, exige perfil ligado por auth_user_id, status ativo e cargo ADM; lê estoque e vendas dos últimos 180 dias; chama Gemini somente no servidor; não altera dados.
- `supabase/functions/hend-ai-stock/README.md`: pré-requisitos e segredos.
- Mantida a migration aditiva existente `20261210000100_add_auth_user_id.sql`; não executada no banco de produção.
- Nenhuma alteração feita na main, em RLS, dados, usuários, SMTP ou funções implantadas.

## Bloqueios reais para concluir
1. Backup exportado e conferido. A divergência histórica de produtos (35 antes, 0 agora) precisa ser investigada antes de qualquer mudança no banco.
2. Domínio próprio controlado pelo usuário para autenticar o remetente Resend. Um endereço `github.io` não permite criar registros DNS no domínio pai.
3. Conta Resend e credenciais SMTP. Configuração do painel Supabase ainda exige acesso humano ao painel ou ferramenta autorizada.
4. Chave Gemini em Edge Function Secrets.
5. Migração e vínculo dos perfis no Supabase Auth antes do deploy da função.

## Próxima sequência
1. Backup e reconciliação dos dados.
2. Configurar e verificar domínio no Resend; SMTP e teste de recuperação.
3. Aplicar migration aditiva em ambiente de teste, depois produção em janela controlada.
4. Criar contas Auth para os perfis existentes com convites individuais, mantendo IDs e vendas.
5. Substituir todos os fluxos de senha legados no frontend.
6. Criar policies RLS mínimas por operação e cargo, testar fluxos e negações.
7. Configurar GEMINI_API_KEY como secret, implantar e testar a função somente leitura.
8. Conectar a interface Hend AI ao endpoint e exibir recomendações sem escrita automática.

## Não fazer
- Não ativar RLS com o app atual ainda usando sessão local.
- Não apagar a coluna senha até a migração completa e validada.
- Não reescrever vendedor_id ou vendedor_nome.
- Não importar produtos com base em screenshots sem validar os dados.
- Não incluir service-role, GEMINI_API_KEY ou SMTP password no frontend/repositório.
