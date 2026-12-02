# Hend AI — Plano de fundação

Data da auditoria: 2026-12-02  
Branch de trabalho: `feature/hend-ai-foundation-2026-12-02`  
Base: `backup/pre-hend-ai-rls-2026-12-02`

## Objetivo

Adicionar ao Hend Drinks um assistente de IA baseado em Gemini, capaz de responder perguntas sobre os dados do sistema, sem expor credenciais nem permitir alterações não autorizadas.

## Arquitetura prevista

1. Interface do Hend Drinks (cliente web).
2. Supabase Auth para identidade, sessão e permissões.
3. Supabase Edge Functions como camada segura de backend.
4. Consultas ao banco com permissões mínimas e validação por função.
5. Gemini chamado exclusivamente do lado servidor; a chave do Gemini nunca vai para HTML/JavaScript público.

## Auditoria inicial — somente leitura

- Projeto Supabase: ativo.
- Tabelas públicas: `perfis_usuarios` (3), `produtos` (35), `vendas` (1), `despesas_extras` (0), `solicitacoes_exclusao` (2).
- `auth.users`: 0 contas.
- Edge Functions: nenhuma.
- Migrações registradas: nenhuma.
- RLS: desativado nas cinco tabelas públicas.
- Políticas existentes anteriormente observadas: políticas permissivas nas tabelas principais.

## Bloqueios de segurança antes da integração

1. O código atual autentica consultando `perfis_usuarios` e compara a senha diretamente no navegador; a recuperação customizada altera a senha após conferir nome e e-mail. Esse fluxo não é adequado para autenticação segura.
2. Não ativar RLS isoladamente: isso bloquearia o sistema atual. Primeiro é necessário migrar a autenticação e implementar políticas específicas.
3. Preservar os três perfis existentes, seus UUIDs, cargos, status e `is_owner`.
4. Preservar `vendas.vendedor_id` e `vendedor_nome` exatamente como estão; não apagar nem recriar vendas.
5. O perfil bloqueado deve continuar bloqueado.
6. Nunca colocar service-role, chave Gemini ou credenciais SMTP no frontend.

## Etapas de implementação

- [ ] Confirmar e testar SMTP do Resend no Supabase (o estado de salvamento ainda precisa de confirmação visual; a API de ferramentas não expõe essa configuração).
- [ ] Confirmar Site URL e Redirect URLs do app.
- [ ] Planejar migração dos perfis existentes para Supabase Auth com vínculo por `auth_user_id`, sem substituir os IDs históricos.
- [ ] Implementar login, convite/definição individual de senha e redefinição via Supabase Auth.
- [ ] Testar autenticação e recuperação com conta de teste.
- [ ] Criar políticas RLS específicas para ADM e Vendedor; testar antes de ativar em produção.
- [ ] Criar Edge Function para intermediar chamadas ao Gemini, validar usuário e limitar quais dados podem ser consultados.
- [ ] Implementar perguntas e respostas com dados do Hend Drinks, inicialmente somente leitura.
- [ ] Testar, revisar segurança e só então planejar publicação.

## Regra de proteção

Nenhuma mudança de produção deve apagar ou recriar perfis, modificar o histórico de vendas, ativar RLS sem políticas completas ou publicar segredos. Toda alteração deve ser feita nesta branch de trabalho, revisada e testada antes de qualquer integração à branch principal.
