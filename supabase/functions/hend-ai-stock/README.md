# Hend AI — análise segura de estoque

## Estado
Esta Edge Function é uma primeira implementação **somente leitura**. Ela ainda não deve ser implantada em produção até concluir a migração dos perfis para Supabase Auth e vincular cada perfil pelo campo `auth_user_id`.

## Modelo escolhido
`gemini-3.5-flash-lite` (modelo estável indicado na documentação consultada em 12/12/2026). O modelo pode ser substituído por configuração/versionamento posterior sem alterar o banco.

## O que faz
- Exige JWT válido do Supabase Auth.
- Confere no banco se o usuário está ligado a um perfil ativo com cargo ADM.
- Consulta produtos e vendas dos últimos 180 dias.
- Envia ao Gemini somente dados operacionais de estoque e vendas; não envia e-mails, nomes de vendedores ou dados de conta.
- Não grava, edita ou exclui nenhum registro.

## Segredos necessários no Supabase
- `GEMINI_API_KEY`: chave da API Gemini. Guardar somente em Edge Function Secrets.
- As chaves Supabase são fornecidas pelo ambiente de Edge Functions.

Nunca incluir segredos em `index.html`, GitHub ou mensagens de chat.

## Pré-requisitos antes do deploy
1. Aplicar e verificar a migração aditiva `auth_user_id` em ambiente controlado.
2. Criar os usuários Auth e vincular os perfis sem alterar os IDs legados.
3. Atualizar login, recuperação e alteração de senha do frontend.
4. Validar autorização para ADM ativo, vendedor, perfil bloqueado e usuário sem vínculo.
5. Definir e testar RLS e grants; a função usa chave privilegiada no servidor e faz checagem explícita de cargo/status.
6. Configurar `GEMINI_API_KEY` nos segredos do projeto.
7. Testar a função com dados de homologação antes de liberar.

## Limitações desta primeira versão
- A consulta limita produtos e vendas a 1.000 registros e agrega vendas por produto nos últimos 180 dias.
- Recomendações são informativas. Não alteram estoque nem fazem compras.
- Rate limiting e registro de auditoria de chamadas devem ser adicionados antes de exposição ampla.
