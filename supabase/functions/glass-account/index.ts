import {adminClient,readJson,json,cors} from "../_shared/client.ts";
Deno.serve(async(req:Request)=>{
 if(req.method==="OPTIONS")return new Response(null,{headers:cors});
 if(req.method!=="POST")return json({error:"POST only"},405);
 try{
 const jwt=req.headers.get("authorization")?.match(/^Bearer (.+)$/i)?.[1];
 if(!jwt)return json({error:"Sign in first."},401);
 const db=adminClient(),{data:{user},error}=await db.auth.getUser(jwt);
 if(!user||error)return json({error:"Sign in again."},401);
 const p=await readJson(req);

 if(!user.email?.endsWith('@chat.local')||typeof p.password!=='string'||!p.password||p.password.length>128)return json({error:"Enter your current BitchAt password."},400);
 const auth=adminClient();
 const result=await auth.auth.signInWithPassword({email:user.email,password:p.password});
 if(result.error||result.data.user?.id!==user.id)return json({error:"Password check failed. Check it or wait before trying again."},403);
 await auth.auth.signOut({scope:"local"});
 if(p.op==="delete"&&p.confirm==="DELETE"){
 const staff=await db.rpc("admin_identity",{p_user:user.id});
 if(staff.error||staff.data?.admin)return json({error:'Remove the administrator role first.'},403);
 for(let n=0;n<200;n++){
 const {data:objects,error:listError}=await db.rpc('glass_cleanup_list',{who:user.id});
 if(listError||!Array.isArray(objects))throw Error();
 if(!objects.length)break;
 for(const bucket of new Set<string>(objects.map(x=>x.bucket_id))){
 const {error:storageError}=await db.storage.from(bucket).remove(objects.filter(x=>x.bucket_id===bucket).map(x=>x.name));
 if(storageError)throw Error();
 }
 }
 const removal=await db.auth.admin.deleteUser(user.id);
 if(removal.error)return json({error:'Account deletion could not finish. Some media may already be removed. Contact support.'},409);
 return json({ok:true})
 }
 if(typeof p.value!=='string')throw Error();
 if(p.op==='username'){
 const handle=p.value.trim().toLowerCase();
 if(!/^[a-z0-9][a-z0-9_]{2,23}$/.test(handle))return json({error:"Use 3 to 24 letters, digits or underscores. Begin with a letter or digit."},400);
 const renamed=await db.auth.admin.updateUserById(user.id,{email:handle+"@chat.local",email_confirm:true,user_metadata:{...user.user_metadata,username:handle}});
 if(renamed.error)return json({error:"Username unavailable. Try a different one."},409)
 return json({ok:true,username:handle})
 }
 if(p.op==='password'&&p.value!==p.password&&p.value.length>=10&&p.value.length<=128){
 const changed=await db.auth.admin.updateUserById(user.id,{password:p.value});
 if(changed.error)return json({error:"Choose a stronger password."},400);
 await db.auth.admin.signOut(jwt,"others");
 return json({ok:true})
 }
 return json({error:"Use a different password with 10 to 128 characters."},400)
 }catch{return json({error:"Could not complete that request. Check your account before retrying."},400)}
});
