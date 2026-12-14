import {newBoard,playTurn} from "./board.ts";
import {isGame,isOngoing,type ArenaAction} from "./match.ts";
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

 const {cid,game,command}=p;
 if(typeof cid!=='string'||typeof game!=="string"||!isGame(game))return json({error:'Choose a game.'},400)
 const args={who:user.id,cid,game};
 const {data,error:denied}=await db.rpc('glass_board',args);
 if(denied||!data)return json({error:"No access to this game."},403);
 const prior=data.match;let board=structuredClone(prior);
 if(command==='invite'&&!isOngoing(prior)&&(!prior||p.round===prior.id))board=newBoard(game,crypto.randomUUID(),user.id,data.players[1],Date.now());
 else if(!prior||!playTurn(board,p as unknown as ArenaAction,user.id,Date.now(),()=>crypto.getRandomValues(new Uint32Array(1))[0]%6+1))return json({error:"The move is no longer available."},409)
 const {error:conflict}=await db.rpc('glass_board',{...args,prior,board});
 if(conflict)return json({error:'Board changed. Try again.'},409);
 return json({ok:true})
 }catch{return json({error:"Could not play that move."},400)}
});
