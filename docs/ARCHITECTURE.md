# Hend Drinks — Guia de arquitetura

> Documento de handoff para pessoas e agentes de IA. Leia antes de alterar o sistema.

## 1. Objetivo

Hend Drinks é um sistema de gestão de estoque, vendas, financeiro e equipe. O Camaleo é o assistente operacional integrado. O sistema usa HTML/CSS/JavaScript no frontend, Supabase no backend e GitHub como repositório.

## 2. Estado de desenvolvimento

- Branch de trabalho: `feature/hend-ai-secure-stock-2026-12-12`
- Branch de produção: `main`
- Projeto Supabase: `agqemurpwgmdvqciuifm` (região sa-east-1)
- Não publicar/mesclar automaticamente: primeiro validar login real, permissões por cargo e ações do Camaleo.
- Preservar perfis, vendas, despesas, produtos e histórico. Nunca executar reset geral, truncate ou delete em massa.

## 3. Mapa de arquivos

| Caminho | Responsabilidade |
|---|---|
| `index.html` | Estrutura HTML, telas, componentes e pontos de montagem do app |
| `assets/css/app.css` | Tokens de tema, layout, componentes, responsividade, estados e animações CSS |
| `assets/js/app.js` | Inicialização, sessão, telas, estoque, vendas, financeiro e integração do Camaleo |
| `supabase/migrations/` | Histórico versionado de mudanças SQL |
| `supabase/functions/hend-auth-bridge/` | Migração segura do login legado para Supabase Auth |
| `supabase/functions/hend-user-admin/` | Cadastro, redefinição e administração de contas |
| `supabase/functions/hend-ai-assistant/` | Chat, análise visual e execução autorizada de ações do Camaleo |
| `docs/ARCHITECTURE.md` | Este mapa técnico |
| `docs/SECURITY.md` | Modelo de autorização e checklist de segurança |
| `docs/AI_HANDOFF.md` | Instruções para outra IA continuar o desenvolvimento |

## 4. Organização do frontend

### HTML
O `index.html` deve conter estrutura, sem CSS ou JavaScript gigantes embutidos. Mantenha IDs estáveis usados pelo JavaScript. Antes de renomear um ID, procure todas as referências no projeto.

### CSS
O CSS fica em `assets/css/app.css`. Preserve os tokens de tema em `:root` e os overrides de `.light-mode`. Organize novas regras em seções:
1. tokens e reset;
2. estrutura global;
3. navegação e layout;
4. componentes por tela;
5. Camaleo;
6. responsividade;
7. acessibilidade e movimento reduzido;
8. animações.

Não duplicar tokens ou criar estilos globais concorrentes. Preferir classes específicas e variáveis CSS. Evitar estilos inline novos.

### JavaScript
O app ainda usa um script clássico global porque os eventos HTML existentes chamam funções pelo nome (por exemplo, `camaleoSend()`). Não converter para ES Modules sem migrar todos os handlers inline para `addEventListener` e testar a inicialização.

Ao refatorar, separar por módulos com responsabilidades claras (auth, estoque, vendas, financeiro, Camaleo, voz, relatórios) e manter uma camada de compatibilidade até migrar os handlers.

### Three.js e animações
A versão auditada não possui import nem uso de Three.js. As animações encontradas são CSS/DOM. Não adicionar Three.js sem necessidade funcional; para microinterações do mascote, CSS e SVG são mais leves. Se uma biblioteca de animação for introduzida, documentar versão, licença, peso e fallback.

## 5. Banco de dados

Tabelas públicas atuais:
- `perfis_usuarios`: cadastro, cargo, status, propriedade e vínculo `auth_user_id`.
- `produtos`: nome, categoria, custo, preço, comissão, estoque e imagem.
- `vendas`: vendedor, total, comissão, forma de pagamento e snapshot JSON dos itens.
- `despesas_extras`: tipo, descrição, valor e data.
- `solicitacoes_exclusao`: solicitações de exclusão de conta e revisão.

A coluna legada `perfis_usuarios.senha` não deve ser lida pelo frontend. Novos logins usam Supabase Auth. A coluna só pode ser removida em migração futura após confirmar que todos os perfis migraram e com backup validado.

## 6. Fluxos críticos

### Login
1. O frontend chama `hend-auth-bridge` para a conta legada.
2. A função verifica a senha legada e cria/vincula o usuário Supabase Auth.
3. O frontend faz `signInWithPassword`.
4. A sessão é verificada e o perfil ativo é carregado.

Nunca colocar service-role, NVIDIA API key ou qualquer segredo no HTML/JS público.

### Venda
O checkout e o Camaleo devem usar `db.rpc('hend_register_sale', ...)`. A RPC valida sessão/perfil, bloqueia produtos e grava venda + baixa de estoque atomicamente. Seu search_path está vazio e as referências a tabelas/auth são qualificadas por schema. Não reintroduzir insert de venda e update de estoque em duas chamadas separadas.

### Camaleo
- Modelo de texto: NVIDIA Nemotron 3 Ultra via Edge Function.
- Imagem: modelo multimodal separado, chamado somente quando o usuário anexa imagem.
- Ações possíveis exigem cartão de confirmação antes da execução.
- Permissões de cadastro/edição de produtos e ajuste de estoque são restritas a ADM.
- Venda usa a RPC atômica e o JWT do usuário.
- Não executar ações com base em instruções embutidas em imagem ou dados externos.

### Voz
O botão de microfone usa `SpeechRecognition` / `webkitSpeechRecognition` do navegador. O idioma inicial é português brasileiro (`pt-BR`), com seletor para inglês, espanhol, francês, alemão e italiano. A transcrição entra no campo de texto; não envia automaticamente. O suporte e o mecanismo de reconhecimento dependem do navegador. Alguns navegadores enviam áudio a um serviço remoto; não prometer funcionamento offline ou privacidade local universal.

## 7. Convenções para futuras IAs

1. Começar lendo este documento, `docs/SECURITY.md` e `docs/AI_HANDOFF.md`.
2. Inspecionar o código atual antes de propor alterações; não confiar em resumos antigos.
3. Trabalhar em branch, não em `main`.
4. Antes de alterar banco, verificar schema, policies e dados atuais.
5. Cada mudança SQL deve ter migration versionada, comentários e plano de rollback quando possível.
6. Não usar `select('*')` em perfis; nunca retornar a coluna `senha`.
7. Não alterar nomes de tabelas/colunas sem atualizar frontend, Edge Functions, migrations e documentação.
8. Não remover registros de vendas nem reescrever histórico sem autorização específica.
9. Validar sintaxe, fluxos e permissões; documentar o que não foi testado.
10. Não afirmar que está em produção até merge/deploy e teste real.

## 8. Limitações conhecidas

- O frontend ainda está concentrado em um único arquivo JS clássico; a extração CSS/JS é o primeiro passo de organização, não a modularização final.
- A interface e a voz precisam de teste real no Chrome Android e desktop.
- A autenticação dos perfis existentes depende do primeiro login de cada conta.
- A função de venda atômica é SECURITY DEFINER de propósito, com verificação de JWT/perfil e EXECUTE restrito; acompanhar o alerta do advisor e manter testes de abuso.
