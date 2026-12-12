import { createClient } from "npm:@supabase/supabase-js@2.49.1";

const cors={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization, apikey, content-type","Access-Control-Allow-Methods":"POST, OPTIONS"};
function reply(status:number,body:Record<string,unknown>){return new Response(JSON.stringify(body),{status,headers:{...cors,"Content-Type":"application/json; charset=utf-8"}});}
Deno.serve(async(req:Request)=>{
  if(req.method==="OPTIONS") return new Response("ok",{headers:cors});
  if(req.method!=="POST") return reply(405,{error:"Método não permitido."});
  try{
    const body=await req.json();
    const action=String(body.action||"");
    const url=Deno.env.get("SUPABASE_URL"), serviceKey=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY"), anonKey=Deno.env.get("SUPABASE_ANON_KEY");
    if(!url||!serviceKey||!anonKey) return reply(503,{error:"Serviço de contas não configurado."});
    const admin=createClient(url,serviceKey,{auth:{persistSession:false,autoRefreshToken:false}});
    let actor:any=null;
    if(action!==""){
      const token=(req.headers.get("Authorization")||"").replace(/^Bearer\s+/i,"");
      if(!token) return reply(401,{error:"Sessão necessária."});
      const authClient=createClient(url,anonKey,{global:{headers:{Authorization:`Bearer ${token}`},},auth:{persistSession:false,autoRefreshToken:false}});
      const {data,error}=await authClient.auth.getUser(token);
      if(error||!data.user) return reply(401,{error:"Sessão inválida."});
      const {data:profile}=await admin.from("perfis_usuarios").select("id,nome,cargo,status").eq("auth_user_id",data.user.id).maybeSingle();
      if(!profile||String(profile.status).toLowerCase()!=="ativo"||String(profile.cargo).toUpperCase()!=="ADM") return reply(403,{error:"Apenas administradores ativos podem gerenciar contas."});
      actor=profile;
    }

    if(action==="register_request"||action==="reset_password"){
      return reply(410,{error:"O acesso agora é feito exclusivamente por Google ou Apple. O administrador deve criar perfis sem senha."});
    }

    if(action==="create_user"){
      const nome=String(body.nome||"").trim(),email=String(body.email||"").trim().toLowerCase(),cargo=String(body.cargo||"Vendedor");
      if(!nome||!email||!email.includes("@")||!["ADM","Vendedor"].includes(cargo)) return reply(400,{error:"Confira nome, e-mail e cargo."});
      const {data:existing,error:lookupError}=await admin.from("perfis_usuarios").select("id").ilike("email",email).maybeSingle();
      if(lookupError) return reply(500,{error:"Não foi possível verificar se o e-mail já está cadastrado."});
      if(existing) return reply(409,{error:"Este e-mail já possui um perfil. Edite o cadastro existente em vez de criar outro."});
      const {data:created,error:insertError}=await admin.from("perfis_usuarios").insert([{
        nome,email,cargo,status:"ativo",auth_user_id:null,senha:null,is_owner:false
      }]).select("id,nome,email,cargo,status").single();
      if(insertError||!created) return reply(500,{error:"Não foi possível criar o perfil da equipe."});
      return reply(200,{ok:true,message:"Perfil criado. A pessoa poderá entrar com Google ou Apple usando exatamente este e-mail."});
    }

    if(action==="delete_profile"){
      const id=String(body.profile_id||"");
      if(!id||id===actor.id) return reply(400,{error:"Não é permitido excluir o próprio perfil por esta ação."});
      const {data:profile,error}=await admin.from("perfis_usuarios").select("id,auth_user_id,is_owner").eq("id",id).maybeSingle();
      if(error||!profile) return reply(404,{error:"Perfil não encontrado."});
      if(profile.is_owner) return reply(403,{error:"A conta principal não pode ser excluída."});
      if(profile.auth_user_id){const {error:deleteAuthError}=await admin.auth.admin.deleteUser(profile.auth_user_id);if(deleteAuthError) return reply(500,{error:"Não foi possível remover a autenticação da conta."});}
      const {error:deleteProfileError}=await admin.from("perfis_usuarios").delete().eq("id",id);
      if(deleteProfileError) return reply(500,{error:"Não foi possível remover o perfil."});
      return reply(200,{ok:true,message:"Conta removida. O histórico de vendas permanece preservado."});
    }

    return reply(400,{error:"Ação não reconhecida."});
  }catch(error){console.error("Hend user admin error:",error);return reply(500,{error:"Falha ao processar a solicitação."});}
});