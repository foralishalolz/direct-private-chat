"use client";
import {useCallback,useEffect,useRef,useState} from "react";
import {Camera,Plus,Trash2} from "lucide-react";
import {rpc} from "@/lib/supabase";
import {imageFile,signed,upload} from "@/lib/media";
import {errorText,label,type Profile} from "@/lib/types";
import {Avatar,ErrorNote,Modal,Spinner} from "./UI";

type Story={id:string;user_id:string;body:string;media_path:string|null;created_at:string;expires_at:string;profiles:Profile|null};

function StoryPhoto({path}:{path:string}){
 const [url,setUrl]=useState(""),[failed,setFailed]=useState(false);
 useEffect(()=>{let live=true;setUrl("");setFailed(false);void signed("story-media",path).then(value=>{if(live)setUrl(value);}).catch(()=>{if(live)setFailed(true);});return()=>{live=false;};},[path]);
 return failed?<p className="story-missing">Photo unavailable</p>:url?<img className="story-image" src={url} alt="Story photo" onError={()=>setFailed(true)}/>:<Spinner/>;
}

/** Relative stamp for the feed: 4m, 3h, 2d. */
function age(iso:string,now:number){
 const minutes=Math.max(0,Math.round((now-Date.parse(iso))/60000));
 if(minutes<1)return"Now";
 if(minutes<60)return minutes+"m";
 const hours=Math.round(minutes/60);
 if(hours<24)return hours+"h";
 return Math.round(hours/24)+"d";
}

/**
 * Stories render either as the inbox rail or as the Moments feed. Both share the
 * same data, compose sheet and viewer so there is a single source of truth.
 */
export default function Stories({profile,variant="rail"}:{profile:Profile;variant?:"rail"|"feed"}){
 const [rows,setRows]=useState<Story[]>([]),[error,setError]=useState(""),[busy,setBusy]=useState(false),[compose,setCompose]=useState(false),[body,setBody]=useState(""),[photo,setPhoto]=useState<File|null>(null),[view,setView]=useState<string|null>(null),[now,setNow]=useState(Date.now());
 const file=useRef<HTMLInputElement>(null);
 const load=useCallback(async()=>{setRows(await rpc<Story[]>("story_feed"));},[]);
 useEffect(()=>{let alive=true;void load().catch(e=>{if(alive)setError(errorText(e));});const timer=setInterval(()=>{setNow(Date.now());if(document.visibilityState==="visible")void load().catch(()=>{});},30000);return()=>{alive=false;clearInterval(timer);};},[load]);
 const active=rows.filter(s=>new Date(s.expires_at).getTime()>now),story=active.find(s=>s.id===view);
 async function post(){
  if(busy||(!body.trim()&&!photo))return;
  if(!window.confirm("Post for all signed-in users to see for 24 hours?"))return;
  setBusy(true);setError("");
  try{const path=photo?await upload(profile.id,null,await imageFile(photo,1600),"story-media"):null;await rpc("post_story",{p_body:body.trim(),p_media:path});setBody("");setPhoto(null);setCompose(false);await load();}
  catch(e){setError(errorText(e));}
  finally{setBusy(false);}
 }
 async function remove(){
  if(!story||busy||!window.confirm("Delete this story?"))return;
  setBusy(true);
  try{await rpc("delete_story",{p_id:story.id});setView(null);await load();setError("");}
  catch(e){setError(errorText(e));}
  finally{setBusy(false);}
 }
 const nameFor=(row:Story)=>row.user_id===profile.id?"You":label(row.profiles??undefined);

 const rail=(
  <div className="story-strip" aria-label="Stories">
   <button className="story-add" onClick={()=>{setError("");setCompose(true);}}>
    <span className="story-ring add"><Avatar profile={profile} size={48}/><i><Plus size={13}/></i></span>
    <small>Your story</small>
   </button>
   {active.map(s=><button key={s.id} className={"story-person"+(s.user_id===profile.id?" mine":"")} onClick={()=>setView(s.id)}>
    <span className="story-ring"><Avatar profile={s.profiles??undefined} size={48}/></span>
    <small>{nameFor(s)}</small>
   </button>)}
  </div>
 );

 const feed=(
  <section className="moment-feed" aria-label="Moments">
   {!active.length&&<p className="moment-empty-copy">No moments yet.</p>}
   {active.map(row=><article key={row.id} className="moment-post">
    <header>
     <span className="story-ring"><Avatar profile={row.profiles??undefined} size={34}/></span>
     <div><strong>{nameFor(row)}</strong><small>{age(row.created_at,now)}</small></div>
    </header>
    <button className="moment-open" onClick={()=>setView(row.id)} aria-label={"Open moment from "+nameFor(row)}>
     {row.media_path?<StoryPhoto path={row.media_path}/>:null}
     {row.body?<span className="moment-body">{row.body}</span>:null}
    </button>
    <footer>
     <button onClick={()=>setView(row.id)}>Open</button>
     {row.user_id===profile.id&&<button onClick={()=>{setView(row.id);}}>Manage</button>}
    </footer>
   </article>)}
   <button className="moment-add" onClick={()=>{setError("");setCompose(true);}}>
    <i><Plus size={18}/></i>
    <span>Add a moment</span>
   </button>
  </section>
 );

 return <>
  {variant==="feed"?feed:rail}
  {error&&!compose&&!story&&<ErrorNote text={error}/>}
  {compose&&<Modal title="Your story" onClose={()=>{if(!busy)setCompose(false);}}>
   <div className="story-compose">
    <textarea aria-label="Story text" value={body} maxLength={280} onChange={e=>setBody(e.target.value)}/>
    <input ref={file} hidden type="file" accept="image/jpeg,image/png,image/webp" onChange={e=>{setPhoto(e.target.files?.[0]??null);e.target.value="";}}/>
    <button className="quiet-button" disabled={busy} onClick={()=>file.current?.click()}><Camera size={17}/>{photo?"Change photo":"Add photo"}</button>
    {photo&&<div className="row"><small>{photo.name}</small><button onClick={()=>setPhoto(null)}>Remove</button></div>}
    <small>Visible to all signed-in users for 24 hours.</small>
    <ErrorNote text={error}/>
    <button className="primary" disabled={busy||(!body.trim()&&!photo)} onClick={()=>void post()}>{busy?<Spinner/>:"Post story"}</button>
   </div>
  </Modal>}
  {view&&<Modal title="Story" onClose={()=>setView(null)}>
   {story?<div className="story-view">
    <div className="row"><Avatar profile={story.profiles??undefined} size={36}/><strong>{nameFor(story)}</strong><small className="push">{new Date(story.created_at).toLocaleTimeString([],{hour:"2-digit",minute:"2-digit"})}</small></div>
    <div className="story-canvas">{story.media_path&&<StoryPhoto path={story.media_path}/>}<p>{story.body}</p></div>
    <div className="story-nav">
     <button disabled={active.findIndex(s=>s.id===story.id)<=0} onClick={()=>setView(active[active.findIndex(s=>s.id===story.id)-1]?.id??null)}>Previous</button>
     {story.user_id===profile.id&&<button aria-label="Delete story" disabled={busy} onClick={()=>void remove()}><Trash2 size={18}/></button>}
     <button disabled={active.findIndex(s=>s.id===story.id)>=active.length-1} onClick={()=>setView(active[active.findIndex(s=>s.id===story.id)+1]?.id??null)}>Next</button>
    </div>
    <ErrorNote text={error}/>
   </div>:<div className="panel-pad">Story expired.</div>}
  </Modal>}
 </>;
}
