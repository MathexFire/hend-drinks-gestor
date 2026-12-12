import { createClient } from "npm:@supabase/supabase-js@2.49.1";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
function reply(status: number, body: Record<string, unknown>) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...cors, "Content-Type": "application/json; charset=utf-8" },
  });
}
function cleanName(user: any, email: string) {
  const meta = user.user_metadata || {};
  const appleName = meta.name && typeof meta.name === "object"
    ? [meta.name.firstName, meta.name.lastName].filter(Boolean).join(" ")
    : "";
  const plainName = typeof meta.name === "string" ? meta.name : appleName;
  return String(meta.full_name || plainName || email.split("@")[0]).trim().slice(0, 120);
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return reply(405, { error: "Método não permitido." });

  try {
    const url = Deno.env.get("SUPABASE_URL");
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
    if (!url || !serviceKey || !anonKey) return reply(503, { error: "Serviço de autenticação não configurado." });

    const token = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
    if (!token) return reply(401, { error: "Sessão não encontrada. Entre novamente com Google ou Apple." });

    const auth = createClient(url, anonKey, { auth: { persistSession: false, autoRefreshToken: false } });
    const { data: authData, error: authError } = await auth.auth.getUser(token);
    const user = authData?.user;
    if (authError || !user) return reply(401, { error: "A sessão social é inválida ou expirou." });

    const email = String(user.email || "").trim().toLowerCase();
    if (!email || !user.email_confirmed_at) {
      return reply(403, { error: "O provedor não confirmou um e-mail válido. Verifique a conta Google/Apple e tente novamente." });
    }

    const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
    // Prefer the stable Auth UID first. This preserves the same profile if a
    // user later changes the email address at Google or Apple.
    const { data: byAuthId, error: authLookupError } = await admin
      .from("perfis_usuarios")
      .select("id,nome,email,cargo,status,is_owner,auth_user_id")
      .eq("auth_user_id", user.id)
      .maybeSingle();
    if (authLookupError) return reply(500, { error: "Não foi possível consultar o vínculo da conta." });

    let linked = byAuthId;
    if (byAuthId) {
      if (String(byAuthId.email).toLowerCase() !== email) {
        const { data: emailOwner, error: emailLookupError } = await admin
          .from("perfis_usuarios")
          .select("id")
          .eq("email", email)
          .maybeSingle();
        if (emailLookupError) return reply(500, { error: "Não foi possível validar o novo e-mail." });
        if (emailOwner && emailOwner.id !== byAuthId.id) {
          return reply(409, { error: "Este e-mail já pertence a outro perfil. Peça ao administrador para revisar o cadastro." });
        }
        const { data: renamed, error: renameError } = await admin
          .from("perfis_usuarios")
          .update({ email })
          .eq("id", byAuthId.id)
          .select("id,nome,email,cargo,status,is_owner,auth_user_id")
          .single();
        if (renameError || !renamed) return reply(500, { error: "Não foi possível atualizar o e-mail verificado do perfil." });
        linked = renamed;
      }
    } else {
      const { data: profile, error: lookupError } = await admin
        .from("perfis_usuarios")
        .select("id,nome,email,cargo,status,is_owner,auth_user_id")
        .eq("email", email)
        .maybeSingle();

      if (lookupError) return reply(500, { error: "Não foi possível consultar o cadastro da equipe." });
      linked = profile;

      if (profile) {
        if (profile.auth_user_id && profile.auth_user_id !== user.id) {
          return reply(409, { error: "Este e-mail já está vinculado a outra identidade. O administrador precisa revisar o vínculo antes de liberar o acesso." });
        }
        if (!profile.auth_user_id) {
          const { data: updated, error: linkError } = await admin
            .from("perfis_usuarios")
            .update({ auth_user_id: user.id, senha: null })
            .eq("id", profile.id)
            .is("auth_user_id", null)
            .select("id,nome,email,cargo,status,is_owner,auth_user_id")
            .maybeSingle();
          if (linkError) return reply(500, { error: "Não foi possível vincular sua identidade ao cadastro existente." });
          if (updated) linked = updated;
          else {
            const { data: refreshed } = await admin.from("perfis_usuarios")
              .select("id,nome,email,cargo,status,is_owner,auth_user_id").eq("id", profile.id).maybeSingle();
            if (!refreshed || refreshed.auth_user_id !== user.id) {
              return reply(409, { error: "O vínculo da conta mudou durante o acesso. Peça uma revisão ao administrador." });
            }
            linked = refreshed;
          }
        }
      } else {
        const nome = cleanName(user, email);
        // The database serializes this bootstrap decision with an advisory lock.
        // Exactly the first two registrations become active ADM; every later
        // registration is created as a pending Vendedor.
        const { data: created, error: createError } = await admin.rpc(
          "create_hend_social_profile",
          { p_nome: nome, p_email: email, p_auth_user_id: user.id },
        );
        if (createError || !created) {
          console.error("create_hend_social_profile:", createError);
          return reply(409, { error: "Não foi possível criar a solicitação. Se você já tentou entrar, peça ao administrador para verificar os cadastros pendentes." });
        }
        linked = created;
      }
    }

    const status = String(linked.status || "").toLowerCase();
    if (status === "bloqueado") return reply(200, { status: "bloqueado", message: "Esta conta está bloqueada. Fale com o administrador." });
    if (status !== "ativo") return reply(200, { status: "pendente", message: "Cadastro criado. Aguarde a aprovação de um administrador.", profile: linked });

    return reply(200, { status: "ativo", profile: linked });
  } catch (error) {
    console.error("hend-social-auth:", error);
    return reply(500, { error: "Falha interna ao validar a conta social." });
  }
});