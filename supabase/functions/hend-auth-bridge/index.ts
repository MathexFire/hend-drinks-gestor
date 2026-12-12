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

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return reply(405, { error: "Método não permitido." });

  try {
    const { email, password } = await req.json();
    if (typeof email !== "string" || typeof password !== "string" || !email.trim() || password.length < 6) {
      return reply(400, { error: "Informe e-mail e senha válidos." });
    }

    const url = Deno.env.get("SUPABASE_URL");
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!url || !serviceKey) return reply(503, { error: "Serviço de autenticação não configurado." });

    const admin = createClient(url, serviceKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    const { data: profile, error: profileError } = await admin
      .from("perfis_usuarios")
      .select("id,nome,email,cargo,status,is_owner,senha,auth_user_id")
      .ilike("email", email.trim())
      .maybeSingle();

    if (profileError || !profile) return reply(401, { error: "E-mail ou senha inválidos." });
    if (String(profile.status).toLowerCase() !== "ativo") {
      return reply(403, { error: profile.status === "bloqueado"
        ? "Acesso bloqueado pelo administrador."
        : "Cadastro aguardando aprovação do administrador." });
    }

    if (!profile.auth_user_id) {
      if (typeof profile.senha !== "string" || profile.senha !== password) {
        return reply(401, { error: "E-mail ou senha inválidos." });
      }

      const { data: created, error: createError } = await admin.auth.admin.createUser({
        email: profile.email,
        password,
        email_confirm: true,
        user_metadata: {},
        app_metadata: { hend_profile_id: profile.id },
      });

      if (createError || !created.user) {
        console.error("Auth migration create user failed:", createError?.message);
        return reply(500, { error: "Não foi possível migrar a conta para o novo login. Tente novamente." });
      }

      const { error: updateError } = await admin
        .from("perfis_usuarios")
        .update({ auth_user_id: created.user.id, senha: null })
        .eq("id", profile.id);

      if (updateError) {
        await admin.auth.admin.deleteUser(created.user.id);
        console.error("Auth migration profile link failed:", updateError.message);
        return reply(500, { error: "Não foi possível concluir a migração da conta. Nenhuma senha foi alterada." });
      }
    }

    return reply(200, { migrated: true, email: profile.email });
  } catch (error) {
    console.error("Auth bridge error:", error);
    return reply(400, { error: "Não foi possível processar o login." });
  }
});