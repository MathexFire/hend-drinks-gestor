# Hend Drinks — Autenticação social

## Métodos de acesso
- Google OAuth pelo Supabase Auth.
- Sign in with Apple pelo Supabase Auth.
- O último provedor usado é lembrado localmente no navegador (`hend_last_auth_provider`).
- Não há cadastro público com senha. Novas identidades sociais sem perfil recebem um perfil `pendente` e precisam de aprovação do ADM.

## Fluxo
1. O navegador inicia `supabase.auth.signInWithOAuth({ provider })`.
2. O Supabase valida a identidade com Google ou Apple e retorna à URL atual do aplicativo.
3. `hend-social-auth` valida a sessão com `auth.getUser`, exige e-mail confirmado, procura o perfil por e-mail normalizado e vincula `auth_user_id` quando o perfil ainda não tem vínculo.
4. Perfil `ativo` entra; `pendente` aguarda aprovação; `bloqueado` não entra.
5. Conta desconhecida recebe perfil `Vendedor` com status `pendente`; nunca recebe cargo ADM automaticamente.
6. O ADM cria perfis de equipe sem senha. O colaborador entra com Google/Apple usando exatamente o e-mail cadastrado.

## Identificadores e permissões
- `perfis_usuarios.id` permanece como identificador do perfil e não é recriado durante o login.
- `perfis_usuarios.auth_user_id` é o vínculo exclusivo com `auth.users.id`.
- `cargo`, `status` e `is_owner` continuam sendo definidos no perfil do banco, nunca pelo provedor OAuth.
- `hend-user-admin` exige JWT válido de um ADM ativo antes de criar ou excluir perfis.
- A função de autenticação social valida o JWT no servidor antes de acessar dados administrativos.

## Configuração obrigatória dos provedores
Callback do Supabase:
`https://agqemurpwgmdvqciuifm.supabase.co/auth/v1/callback`

### Google
1. Criar um OAuth Client do tipo Web Application no Google Cloud / Google Auth Platform.
2. Cadastrar o domínio real do aplicativo em Authorized JavaScript origins.
3. Cadastrar o callback Supabase acima em Authorized redirect URIs.
4. Inserir Client ID e Client Secret em Supabase → Authentication → Sign In / Providers → Google.
5. No Supabase → Authentication → URL Configuration, incluir a URL real do site na Redirect URLs.

### Apple
1. É necessária uma conta Apple Developer com App ID e capability Sign in with Apple.
2. Criar um Services ID associado ao App ID e configurar o domínio do site e o callback Supabase.
3. Criar uma chave Sign in with Apple e obter Team ID, Services ID e Key ID.
4. Configurar o provedor Apple no Supabase com Client ID / Services ID, Team ID, Key ID e secret JWT gerado a partir da chave privada.
5. Cadastrar o domínio e callback conforme as telas do Apple Developer e Supabase.

## Cuidados
- Não colocar Client Secret, Apple private key, Service Role Key ou NVIDIA key no frontend ou no Git.
- O botão social só funcionará depois que cada provedor estiver habilitado com credenciais válidas no Supabase.
- Para o primeiro acesso Apple a um perfil já cadastrado, prefira compartilhar o e-mail real; se escolher Ocultar meu e-mail, a Apple pode fornecer um endereço relay diferente, que será tratado como novo cadastro pendente até o ADM revisar a associação.
- Se o provedor atualizar o e-mail depois de uma conta já estar vinculada, a função procura primeiro pelo Auth UID e preserva o perfil e suas permissões ao sincronizar o e-mail confirmado.
- Não apagar usuários Auth nem perfis existentes durante a migração. A exclusão de perfil é ação administrativa separada e não faz parte do login.

## Bootstrap dos dois primeiros administradores

Em uma instalação sem perfis, os dois primeiros cadastros sociais novos recebem automaticamente `cargo = ADM` e `status = ativo`. A partir do terceiro, o cadastro é criado como `Vendedor` com `status = pendente`, sem acesso até aprovação por um ADM ativo.

A decisão é feita no banco, sob bloqueio transacional, e os dois espaços são registrados em `private.hend_auth_bootstrap_admin_slots`. Isso evita que dois cadastros simultâneos ocupem indevidamente o mesmo espaço. Os espaços não são liberados se um perfil for posteriormente bloqueado ou removido.

Na base atual do Hend Drinks já existem dois perfis ADM ativos; a migração reserva esses dois espaços para eles. Portanto, nenhum novo cadastro será promovido automaticamente a ADM nesta instalação: os próximos entram pendentes. A migração não altera os perfis, vendas, estoque ou despesas existentes.

O cadastro manual de um colaborador feito por um ADM continua sendo uma ação administrativa explícita; a regra de pendência automática se aplica a novos cadastros sociais espontâneos.


## Tela de acesso e alternativa por e-mail

A tela principal prioriza os botões Google e Apple. No primeiro uso, o Supabase OAuth cria a identidade Auth e a Edge Function `hend-social-auth` cria/vincula automaticamente o perfil Hend Drinks, aplicando a regra de duas vagas ADM e demais cadastros pendentes. Nos acessos seguintes, a identidade existente é reconhecida e o perfil é reutilizado.

O último método utilizado (Google, Apple ou e-mail) fica salvo apenas no armazenamento local do navegador e aparece como um pequeno indicador na tela de acesso.

A opção **Outra forma de entrar** fica recolhida e é secundária. Ela usa link mágico por e-mail (`signInWithOtp`), sem senha. Depois que a pessoa confirma o link, a sessão é validada pela mesma Edge Function e o perfil é criado/vinculado com as mesmas regras de aprovação.

O fallback por e-mail depende de envio de e-mail funcional no Supabase Auth e da URL atual do site estar autorizada em Authentication → URL Configuration → Redirect URLs. Não é uma rota independente que contorna a aprovação administrativa.
