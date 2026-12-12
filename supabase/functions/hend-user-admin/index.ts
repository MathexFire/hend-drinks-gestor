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
    if(action!=="register_request"){
      const token=(req.headers.get("Authorization")||"").replace(/^Bearer\s+/i,"");
      if(!token) return reply(401,{error:"Sessão necessária."});
      const authClient=createClient(url,anonKey,{global:{headers:{Authorization:`Bearer ${token}`},},auth:{persistSession:false,autoRefreshToken:false}});
      const {data,error}=await authClient.auth.getUser(token);
      if(error||!data.user) return reply(401,{error:"Sessão inválida."});
      const {data:profile}=await admin.from("perfis_usuarios").select("id,nome,cargo,status").eq("auth_user_id",data.user.id).maybeSingle();
      if(!profile||String(profile.status).toLowerCase()!=="ativo"||String(profile.cargo).toUpperCase()!=="ADM") return reply(403,{error:"Apenas administradores ativos podem gerenciar contas."});
      actor=profile;
    }

    if(action==="register_request"){
      const nome=String(body.nome||"").trim(),email=String(body.email||"").trim().toLowerCase(),password=String(body.password||"");
      if(!nome||!email||password.length<8) return reply(400,{error:"Informe nome, e-mail e senha com pelo menos 8 caracteres."});
      const {data:existing}=await admin.from("perfis_usuarios").select("id").ilike("email",email).maybeSingle();
      if(existing) return reply(409,{error:"Este e-mail já possui cadastro."});
      const {data:created,error:createError}=await admin.auth.admin.createUser({email,password,email_confirm:true});
      if(createError||!created.user) return reply(400,{error:"Não foi possível criar a conta. Verifique o e-mail e tente novamente."});
      const {error:insertError}=await admin.from("perfis_usuarios").insert([{nome,email,cargo:"Vendedor",status:"pendente",auth_user_id:created.user.id,senha:null}]);
      if(insertError){await admin.auth.admin.deleteUser(created.user.id);return reply(500,{error:"Não foi possível registrar o perfil. Tente novamente."});}
      return reply(200,{ok:true,message:"Solicitação enviada ao administrador."});
    }

    if(action==="create_user"){
      const nome=String(body.nome||"").trim(),email=String(body.email||"").trim().toLowerCase(),password=String(body.password||""),cargo=String(body.cargo||"Vendedor");
      if(!nome||!email||password.length<8||!["ADM","Vendedor"].includes(cargo)) return reply(400,{error:"Confira nome, e-mail, senha e cargo."});
      const {data:existing}=await admin.from("perfis_usuarios").select("id").ilike("email",email).maybeSingle();
      if(existing) return reply(409,{error:"Este e-mail já possui cadastro."});
      const {data:created,error:createError}=await admin.auth.admin.createUser({email,password,email_confirm:true});
      if(createError||!created.user) return reply(400,{error:"Não foi possível criar a conta de acesso."});
      const {error:insertError}=await admin.from("perfis_usuarios").insert([{nome,email,cargo,status:"ativo",auth_user_id:created.user.id,senha:null,is_owner:false}]);
      if(insertError){await admin.auth.admin.deleteUser(created.user.id);return reply(500,{error:"Não foi possível criar o perfil."});}
      return reply(200,{ok:true,message:"Conta criada com autenticação segura."});
    }

    if(action==="reset_password"){
      const id=String(body.profile_id||""),password=String(body.password||"");
      if(!id||password.length<8) return reply(400,{error:"Informe a nova senha com pelo menos 8 caracteres."});
      const {data:profile,error}=await admin.from("perfis_usuarios").select("id,email,auth_user_id").eq("id",id).maybeSingle();
      if(error||!profile) return reply(404,{error:"Perfil não encontrado."});
      let authId=profile.auth_user_id;
      if(!authId){
        const {data:created,error:createError}=await admin.auth.admin.createUser({email:profile.email,password,email_confirm:true});
        if(createError||!created.user) return reply(500,{error:"Não foi possível migrar a conta para Auth."});
        authId=created.user.id;
      }else{
        const {error:updateError}=await admin.auth.admin.updateUserById(authId,{password});
        if(updateError) return reply(500,{error:"Não foi possível atualizar a senha."});
      }
      const {error:linkError}=await admin.from("perfis_usuarios").update({auth_user_id:authId,senha:null}).eq("id",id);
      if(linkError) return reply(500,{error:"A senha foi atualizada, mas o vínculo do perfil precisa ser revisado."});
      return reply(200,{ok:true,message:"Senha atualizada no Supabase Auth."});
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