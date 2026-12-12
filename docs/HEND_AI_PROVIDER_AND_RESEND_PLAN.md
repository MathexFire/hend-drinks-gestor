# Hend AI — decisão de modelo e integração segura
Data: 12/12/2026

## Decisão técnica
Modelo inicial: **Gemini 2.5 Flash-Lite**, pela combinação de custo baixo, suporte amplo e tier de API pago com tratamento de dados mais adequado a informações comerciais. A integração deve usar o tier pago quando enviar dados reais do negócio; a documentação do Gemini informa que dados do tier gratuito podem ser usados para melhorar produtos, enquanto o tier pago informa que não são usados para esse fim. Preços e disponibilidade devem ser revalidados antes da ativação.

Não usar GLM nesta primeira versão: ainda não há confirmação de orçamento, política de retenção/uso de dados do contrato escolhido ou credenciais. A arquitetura manterá o provedor isolado para permitir troca futura.

## Resend
Resend será o SMTP do Supabase Auth. Requisitos:
1. Criar/confirmar conta Resend.
2. Verificar domínio remetente no Resend (SPF/DKIM; DMARC recomendado).
3. Obter credenciais SMTP no painel Resend.
4. Configurar Auth > SMTP no Supabase com host, porta, usuário, senha, remetente e nome.
5. Testar convite, confirmação e redefinição com contas controladas.
Não colocar API key ou senha SMTP no repositório, HTML ou chat. A integração Supabase/Resend pode auxiliar a configuração, mas exige conta e domínio verificado.

## Escopo inicial da IA
- Modo somente leitura.
- Consultar estoque, custo/preço/margem e vendas agregadas.
- Identificar estoque zerado/crítico, giro, itens parados e sugestões de compra.
- Não cadastrar, alterar quantidades, excluir produtos ou efetuar compras.
- Não enviar nomes, e-mails, senhas ou identificadores pessoais ao modelo.
- Toda chamada passa por Edge Function com JWT validado, autorização no banco, limites de tamanho/frequência e segredo do modelo no servidor.
- A resposta é consultiva; qualquer ação futura exigirá confirmação humana e endpoint separado.

## Pré-requisitos de segurança
- Migrar login legado para Supabase Auth.
- Vincular perfis existentes via `auth_user_id` sem recriar IDs ou apagar registros.
- Confirmar backup e investigar divergência de contagem do estoque.
- Implementar e testar RLS por tabela/operação; nunca ativar RLS sem policies compatíveis.
- Não confiar em cargo/status vindos do browser ou de `user_metadata`.
- Implantar Edge Function somente depois de criar o vínculo Auth e testar autorização.

## Estado desta entrega
Documento de decisão e planejamento. Nenhuma chave foi criada, SMTP não foi configurado, nenhum modelo foi chamado, e nenhuma mudança foi aplicada ao banco ou à produção.
