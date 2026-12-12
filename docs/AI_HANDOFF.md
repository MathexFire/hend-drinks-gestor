# Hend Drinks — Guia de continuidade para agentes de IA

Você está continuando um sistema existente. Não recrie o projeto do zero e não presuma que o resumo recebido está atualizado.

## Primeira leitura
1. `docs/ARCHITECTURE.md`
2. `docs/SECURITY.md`
3. `index.html`
4. `assets/css/app.css`
5. `assets/js/app.js`
6. Edge Functions em `supabase/functions/`
7. Migrations em `supabase/migrations/`

## Regras que não podem ser violadas
- Preservar todos os dados de negócio. Nunca executar reset, truncate, delete em massa ou seed destrutivo.
- Não tocar na branch `main` sem revisão e teste.
- Não expor NVIDIA API key, Supabase service-role ou tokens no frontend.
- Não usar a coluna legada `perfis_usuarios.senha` em consultas do cliente.
- Não criar vendas por inserts diretos nem atualizar estoque em chamada separada. Usar `hend_register_sale`.
- Não excluir vendas com DELETE direto. Usar `hend_delete_sale`, que estorna o estoque atomicamente e aborta se os itens/produtos não puderem ser reconciliados.
- Não executar ações do Camaleo sem confirmação explícita do usuário.
- Não enfraquecer RLS para "fazer funcionar". Corrigir a policy correta.
- Documentar alterações SQL em migration e explicar o impacto.
- Se não puder testar algo, dizer claramente.

## Forma de trabalhar
Trabalhe como agentes especializados em paralelo somente em tarefas sem conflito:
- Banco/segurança: RLS, grants, migrations e testes.
- Frontend: acessibilidade, CSS, responsividade e organização de componentes.
- Camaleo: prompt, autenticação, validação de ações, imagens e voz.
- QA/documentação: inventário de funções, casos de teste e handoff.

Antes de integrar mudanças concorrentes, revisar o diff e resolver conflitos manualmente. Não usar múltiplos agentes para editar o mesmo arquivo simultaneamente.

## Estado desta etapa
- RLS ativo nas cinco tabelas públicas.
- CSS e JavaScript extraídos do HTML para `assets/css/app.css` e `assets/js/app.js`.
- Microfone do Camaleo implementado com reconhecimento nativo do navegador e idioma inicial pt-BR.
- O campo de voz aceita pt-BR, en-US, es-ES, fr-FR, de-DE e it-IT.
- A transcrição não envia a mensagem automaticamente.
- A interface ainda precisa de validação real em dispositivos.
- Login real e permissões por cargo ainda precisam de teste.
- Migration `20261212171952_grant_safe_profile_updates.sql`: grants limitados para atualizar dados de perfil.
- Migration `20261212172022_add_atomic_sale_reversal.sql`: RPC segura para estorno de venda.
- Modal de recuperação de senha incluído no HTML.
- Relatório de testes: `docs/QA_REPORT_2026-12-12.md` (fonte atual do status; substitui snapshots anteriores).
- Não houve merge para `main` nesta etapa.
