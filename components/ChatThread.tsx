
"use client";
import {useCallback,useEffect,useLayoutEffect,useMemo,useRef,useState} from "react";
import dynamic from "next/dynamic";
import {Video,Cat,Tv,Archive,ArrowDown,ArrowLeft,ArrowUp,BarChart3,BookHeart,Camera,Clapperboard,Music2,ChevronUp,Clock3,Download,Gamepad2,Heart,ImagePlus,LockKeyhole,LogOut,Mic,MoreHorizontal,PenLine,Phone,Plus,Search,Smile,Sparkles,Sticker,Trash2,Users,WifiOff,X} from "lucide-react";
import { AFFECTIONS, type AffectionId } from "@/lib/affection";
import {useSpace} from '@/features/glass/space'
import {usePrivacy} from '@/hooks/usePrivacy'
const Studio=dynamic(()=>import('@/features/glass/Studio'))
import {rpc} from "@/lib/supabase";
import type {TextEffect} from "@/lib/textEffects";
import {announceRead} from "@/lib/inbox";
import {useMessages} from "@/hooks/useMessages";
import {useCallTimeline} from "@/hooks/useCallTimeline";
import {usePresence,activeLabel} from "@/hooks/usePresence";
import type {CallSession} from "@/hooks/useCall";
import type {IncomingIntent} from "@/hooks/useIncomingCall";
import {usePins} from "@/hooks/usePins";
import PinTray from "./PinTray";
import {openSharedActivity} from "@/hooks/useActivityPing";
import {listSaved,saveMessage} from "@/lib/saved";
import {useReactions} from "@/hooks/useReactions";
import {imageFile,upload} from "@/lib/media";
import {errorText,label,subtitle,title,type Conversation,type Message,type Profile} from "@/lib/types";
import {exportChat} from "@/lib/export";
import {Avatar,ErrorNote,IconButton,Spinner} from "./UI";
import MessageList from "./MessageList";
import Composer from "./Composer";
import type {ActivityTab} from "./Activities";
import MissYouTray from "./MissYouTray";
const Activities=dynamic(()=>import("./Activities"));
const ChatDrawing=dynamic(()=>import("./ChatDrawing"),{ssr:false});
const GoalCard=dynamic(()=>import("./Activities").then(m=>m.GoalCard));
const VoiceRecorder=dynamic(()=>import("./MediaTools").then(m=>m.VoiceRecorder));
const CameraCapture=dynamic(()=>import("./MediaTools").then(m=>m.CameraCapture));
const StickerCollection=dynamic(()=>import("./StickerCollection"));
const ChatActionModal=dynamic(()=>import("./ChatActionModal"));
const ReelViewer=dynamic(()=>import("./ReelViewer"),{ssr:false});
const Journal=dynamic(()=>import("./JournalModal"));
export default function ChatThread({conversation:c,profile:p,onBack,onRefresh,activityIntent,callIntent,onCallIntentHandled,call,onStartCall,onShowCall}:{conversation:Conversation;profile:Profile;onBack:()=>void;onRefresh:()=>Promise<void>;activityIntent?:{tab:ActivityTab;sequence:number}|null;callIntent?:IncomingIntent|null;onCallIntentHandled:()=>void;call:CallSession;onStartCall:(next?:"audio"|"video")=>void;onShowCall:()=>void}){
 const [chatAction,setChatAction]=useState<"clear"|"leave"|null>(null);
 const state=useMessages(c.id,p.id),presence=usePresence(c.id,p.id);
 const pinState=usePins(c.id);
 const callTimeline=useCallTimeline(c.id,c.kind==="direct");
 const [savedIds,setSavedIds]=useState<Set<string>>(new Set());
 useEffect(()=>{let active=true;void listSaved(p.id).then(rows=>{if(active)setSavedIds(new Set(rows.map(row=>row.message_id)));}).catch(()=>{});return()=>{active=false;};},[p.id]);
 const keep=useCallback(async(message:Message)=>{
  await saveMessage(p.id,{
   conversation_id:c.id,
   conversation_title:title(c),
   message_id:message.id,
   author_id:message.user_id,
   author_name:message.user_id===p.id?label(p):label(c.members?.find(member=>member.id===message.user_id))||label(c.partner),
   content:message.content,
   media_kind:message.media_kind,
   created_at:message.created_at,
  });
  setSavedIds(current=>new Set(current).add(message.id));
 },[c,p]);
 const pinnedIds=useMemo(()=>new Set(pinState.pins.map(pin=>pin.message_id)),[pinState.pins]);
 const jumpTo=useCallback((id:string)=>{const node=document.getElementById("m-"+id);node?.scrollIntoView({behavior:window.matchMedia("(prefers-reduced-motion: reduce)").matches?"instant":"smooth",block:"center"});node?.classList.add("pin-flash");setTimeout(()=>node?.classList.remove("pin-flash"),1600);},[]);
 const [drawingOpen,setDrawingOpen]=useState(false);
 const [journalOpen,setJournalOpen]=useState(false),[reelsOpen,setReelsOpen]=useState(false),[reelDraft,setReelDraft]=useState("");
 // A home-screen shortcut or a notification may ask for a specific panel.
 useEffect(()=>{
  const wanted=new URLSearchParams(window.location.search).get("open");
  if(wanted==="us")setPanel("moment");
  const listener=(event:Event)=>{const detail=(event as CustomEvent<{tab?:ActivityTab}>).detail;if(detail?.tab)setPanel(detail.tab);};
  window.addEventListener("bitchat-open-tab",listener);
  return()=>window.removeEventListener("bitchat-open-tab",listener);
 },[]);
 const [reply,setReply]=useState<Message|null>(null),[menu,setMenu]=useState(false),[panel,setPanel]=useState<ActivityTab|null>(null),[capture,setCapture]=useState<"voice"|"camera"|"sticker"|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState(""),[now,setNow]=useState(Date.now()),[jump,setJump]=useState(false),[exporting,setExporting]=useState(false),[miss,setMiss]=useState(false);
 useEffect(()=>{if(activityIntent)setPanel(activityIntent.tab);},[activityIntent]);
 const scroll=useRef<HTMLDivElement>(null),file=useRef<HTMLInputElement>(null),near=useRef(true),initial=useRef(true),previous=useRef(""),anchor=useRef<{id:string;top:number}|null>(null),alive=useRef(true),readAt=useRef(""),exportAbort=useRef<AbortController|null>(null),affectionLock=useRef(false);
 const space=useSpace(c.kind==='direct'?c.id:'',p.id)
 const [studio,choose]=useState(''),[live,share]=useState(false),[coach,allow]=useState(false),[idea,hint]=useState('')
 const privacy=usePrivacy()
 const sending=live&&privacy.ready&&privacy.settings.share_typing&&!!space.room
 useEffect(()=>{const read=()=>allow(localStorage.getItem('gx-coach:'+p.id)==='1');read();window.addEventListener('gx-coach',read);return()=>window.removeEventListener('gx-coach',read)},[p.id])
 useEffect(()=>{if(!coach||c.kind!=='direct'){hint('');return}
 let alive=true;const timeout=setTimeout(()=>void import('@/features/glass/suggest').then(({suggest})=>{if(alive)hint(suggest(state.messages))}),420)
 return()=>{alive=false;clearTimeout(timeout)}},[state.messages,coach,c.kind])
 useEffect(()=>{const hide=()=>{if(document.hidden)share(false)};document.addEventListener('visibilitychange',hide);return()=>document.removeEventListener('visibilitychange',hide)},[])
 useEffect(()=>{if(sending)return()=>space.draft('')},[sending,space.draft])
 const ids=useMemo(()=>state.messages.filter(m=>!m.status).map(m=>m.id),[state.messages]);
 const reactions=useReactions(c.id,p.id,ids);
 useEffect(()=>{if(call.phase==="ringing"&&call.call?.conversation_id===c.id)setReelsOpen(false);},[call.phase,call.call?.conversation_id,c.id]);
 // Preserve notification actions until this thread has loaded its matching ring.
 useEffect(()=>{
  if(!callIntent)return;
  if(call.phase!=="ringing"||call.call?.id!==callIntent.callId)return;
  onShowCall();
  // A notification action runs in the service worker, not a page gesture.
  // Open the ringing sheet and let the user tap Accept there so microphone
  // permission and audio playback are initiated by a real browser gesture.
  if(callIntent.action==="decline")void call.decline();
  onCallIntentHandled();
 },[callIntent,call.phase,call.call?.id]); // eslint-disable-line react-hooks/exhaustive-deps
 useEffect(()=>{alive.current=true;const timer=setInterval(()=>{if(document.visibilityState==="visible")setNow(Date.now());},30000);return()=>{alive.current=false;clearInterval(timer);exportAbort.current?.abort();};},[]);
 const bottom=useCallback((smooth=false)=>{const el=scroll.current;if(el){el.scrollTo({top:el.scrollHeight,behavior:smooth&&!window.matchMedia("(prefers-reduced-motion: reduce)").matches?"smooth":"instant"});near.current=true;setJump(false);}},[]);
 useLayoutEffect(()=>{const el=scroll.current;if(!el)return;
 if(anchor.current){const node=document.getElementById(anchor.current.id);if(node)el.scrollTop+=node.getBoundingClientRect().top-anchor.current.top;if(!state.older)anchor.current=null;return;}
 const last=state.messages.at(-1);if(last&&(initial.current||last.id!==previous.current)){if(initial.current||near.current||last.user_id===p.id){bottom();initial.current=false;}else setJump(true);previous.current=last.id;}
 },[state.messages,state.older,p.id,bottom]);
 useEffect(()=>{const el=scroll.current;if(!el)return;const observer=new ResizeObserver(()=>{if(near.current&&!anchor.current)el.scrollTop=el.scrollHeight;});observer.observe(el);const content=el.firstElementChild;if(content)observer.observe(content);return()=>observer.disconnect();},[]);
 const latest=state.messages.filter(m=>!m.status).at(-1)?.id??"";
 useEffect(()=>{const author=state.messages.find(m=>m.id===latest)?.user_id;if(author)presence.clearTyping(author);},[latest,presence.clearTyping]);
 const markRead=useCallback(()=>{if(!latest||readAt.current===latest||!near.current||document.visibilityState!=="visible")return;readAt.current=latest;void rpc("mark_read_through",{p_conversation:c.id,p_message:latest}).then(()=>{const row=state.messages.find(m=>m.id===latest);if(alive.current&&row)announceRead(p.id,c.id,row.created_at);}).catch(()=>{readAt.current="";});},[latest,c.id,p.id,state.messages]);
 useEffect(()=>{const t=setTimeout(markRead,600);document.addEventListener("visibilitychange",markRead);return()=>{clearTimeout(t);document.removeEventListener("visibilitychange",markRead);};},[markRead]);
 async function older(){if(state.older||!state.more)return;const el=scroll.current;if(el){const first=[...el.querySelectorAll<HTMLElement>(".message-row")].find(n=>n.getBoundingClientRect().bottom>el.getBoundingClientRect().top);if(first)anchor.current={id:first.id,top:first.getBoundingClientRect().top};}await state.loadOlder();requestAnimationFrame(()=>{if(alive.current)anchor.current=null;});}
 const requestReply=useCallback((message:Message)=>{setReply(message);scroll.current?.closest("section")?.querySelector<HTMLTextAreaElement>(".composer textarea")?.focus({preventScroll:true});},[]);
 // Tell the other phone what we just opened (game, makeout, drawing...).
 const announce=useCallback((kind:"makeout"|"game"|"draw"|"wyr"|"kiss"|"pet")=>{if(c.kind!=="direct")return;void openSharedActivity(c.id,kind).catch(()=>setError("Could not open this activity on your partner’s device. Please try again."));},[c.id,c.kind]);
 const openPanel=useCallback((next:ActivityTab)=>{if(["moment","makeout","memories","pet","feels","kiss","comfort","stats"].includes(next)&&!(c.kind==="direct"&&c.couple_a&&c.couple_b))return;setPanel(next);if(next==="pet")announce("pet");if(next==="makeout")announce("makeout");if(next==="games")announce("game");if(next==="draw")announce("draw");},[announce,c.kind,c.couple_a,c.couple_b]);
 const sendAffection=useCallback(async(id:AffectionId)=>{if(affectionLock.current)return;const item=AFFECTIONS.find(x=>x.id===id);if(!item)return;affectionLock.current=true;try{await state.send(item.content,null,null,item.kind);}finally{affectionLock.current=false;}},[state.send]);
 const sendText=useCallback((text:string,replyId:string|null,effect:TextEffect)=>state.send(text,null,null,"message",replyId,effect),[state.send]);
 async function media(blob:Blob,kind:Message["media_kind"],messageKind:Message["kind"]="message",caption=""){const path=await upload(p.id,c.id,blob);if(!alive.current)return;await state.send(caption,path,kind,messageKind,reply?.id??null);setReply(null);}
 async function attachment(x:File){if(busy)return;setBusy(true);setError("");try{const kind=x.type.startsWith("image/")?"image":x.type.startsWith("video/")?"video":x.type.startsWith("audio/")?"audio":null;if(!kind)throw new Error("Choose a photo, video or audio file.");await media(kind==="image"&&x.type!=="image/gif"?await imageFile(x):x,kind,"message",kind==="audio"?x.name.slice(0,120):"");}catch(e){setError(errorText(e));}finally{setBusy(false);}}
 async function exportAll(){if(exporting)return;setExporting(true);setMenu(false);exportAbort.current=new AbortController();try{await exportChat(c,exportAbort.current.signal);}catch(e){if(alive.current)setError(errorText(e));}finally{if(alive.current)setExporting(false);}}
 return <section className={"chat-thread"+(c.kind==="direct"&&c.couple_a&&c.couple_b?" romantic-chat":"")}><header className="thread-header"><IconButton label="Back to messages" className="mobile-back" onClick={onBack}><ArrowLeft size={22}/></IconButton><button className="thread-person" onClick={()=>setPanel("chat")}><span className="avatar-wrap"><Avatar profile={c.partner} group={c.kind==="group"} size={42}/>{presence.online.length>0&&<i className="online-dot"/>}</span><span><strong>{title(c)}</strong><small>{presence.typing.length?"typing…":presence.online.length?(c.kind==="group"?presence.online.length+" online":"Active now"):(c.kind==="direct"&&presence.lastActive?activeLabel(presence.lastActive):subtitle(c))}</small></span></button><div className="thread-actions">{c.kind==="direct"&&<><IconButton label="Call" className="call-button" onClick={()=>onStartCall()}><Phone size={21}/></IconButton><IconButton label="Video call" onClick={()=>onStartCall("video")}><Video size={22}/></IconButton></>}<IconButton label="Search messages" onClick={()=>setPanel("search")}><Search size={21}/></IconButton><IconButton label="Chat menu" aria-expanded={menu} onClick={()=>setMenu(!menu)}><MoreHorizontal size={23}/></IconButton></div>{menu&&<><button className="menu-dismiss" aria-label="Close menu" onClick={()=>setMenu(false)}/><div className="dropdown">{[["capsules","Capsules",<LockKeyhole key="c" size={18}/>],["games","Play",<Gamepad2 key="g" size={18}/>],...(c.kind==="direct"&&c.couple_a&&c.couple_b?[["stats","Together",<Heart key="h" size={18}/>],["memories","Memories",<Sparkles key="m" size={18}/>]]:[]),["polls","Polls",<BarChart3 key="p" size={18}/>],...(p.is_pro?[["archive","Message history",<Archive key="a" size={18}/>]]:[]),["chat","Chat details",<Users key="u" size={18}/>]].map(([id,name,icon])=><button key={String(id)} className="menu-item" onClick={()=>{openPanel(id as ActivityTab);setMenu(false);}}>{icon}{name}</button>)}<button className="menu-item" onClick={()=>{setMenu(false);setJournalOpen(true);}}><BookHeart size={18}/>Journal</button>{c.kind==='direct'&&<button className="menu-item danger" onClick={()=>{setMenu(false);choose('Safety')}}>Report or block</button>}<button className="menu-item" disabled={exporting} onClick={()=>void exportAll()}><Download size={18}/>Export chat</button><button className="menu-item danger" onClick={()=>{setMenu(false);setChatAction("clear");}}><Trash2 size={18}/>Delete chat</button>{c.kind==="group"&&<button className="menu-item danger" onClick={()=>{setMenu(false);setChatAction("leave");}}><LogOut size={18}/>Leave group</button>}</div></>}</header>{journalOpen&&<Journal userId={p.id} onClose={()=>setJournalOpen(false)}/>}
 {studio&&<Studio tab={studio} choose={choose} space={space} c={c} uid={p.id} idea={idea} close={()=>choose('')} refresh={onRefresh} exit={onBack}/>}
 {space.info&&!studio&&<div className="gx-alert" role="status">{space.info}</div>}
 <div className="chat-shortcuts">{c.kind==='direct'&&<>
 <button onClick={()=>choose('Space')}><Sparkles size={15}/>Space</button>
 <button onClick={()=>choose('Arcade')}><Gamepad2 size={16}/>Arcade{Object.values(space.room?.games||{}).some(g=>g.status==='waiting'&&g.players[1]===p.id)?' •':''}</button>
 <button onClick={()=>choose('Pet')}><Cat size={16}/>Pet</button>
 <button onClick={()=>choose('Watch')}><Tv size={15}/>Watch</button>
 <button onClick={()=>choose('Recap')}><BarChart3 size={15}/>Recap</button>
 <button onClick={()=>choose('Matches')}><Heart size={15}/>Matches</button>
 {privacy.ready&&privacy.settings.share_typing&&space.room&&<button aria-pressed={sending} onClick={()=>share(!sending&&confirm('Share your unsent text live with '+title(c)+' until you switch chats, leave the app or turn this off? They could save what they see.'))}>{sending?'Stop sharing drafts':'Live typing'}</button>}
 </>}{c.kind==="direct"&&c.couple_a&&c.couple_b&&<button className="reels-shortcut" aria-label="Reels" onClick={()=>{setReelDraft("");setReelsOpen(true);}}><Clapperboard size={16}/>Reels</button>}{c.kind==="direct"&&c.couple_a&&c.couple_b&&<button className="makeout-shortcut" aria-label="Makeout" onClick={()=>openPanel("makeout")}><span aria-hidden="true" className="shortcut-glyph">💋</span>Makeout</button>}{c.kind==="direct"&&<button className="listen-shortcut" aria-label="Listen together" onClick={()=>openPanel("listen")}><Music2 size={16}/>Music</button>}<button className="chat-draw-shortcut" aria-label="Draw on chat" onClick={()=>setDrawingOpen(true)}><PenLine size={16}/>Sketch</button>{c.kind==="direct"&&<button className="draw-shortcut" aria-label="Draw together" onClick={()=>openPanel("draw")}><PenLine size={16}/>Draw</button>}{c.kind==="direct"&&c.couple_a&&c.couple_b&&<button className="us-shortcut" aria-label="Us" onClick={()=>setPanel("moment")}><Heart size={15}/>Us</button>}<button onClick={()=>openPanel("games")}><Gamepad2 size={15}/>Play</button><button onClick={()=>setPanel("capsules")}><LockKeyhole size={14}/>Capsule</button><button onClick={()=>setPanel("polls")}><BarChart3 size={15}/>Poll</button></div>
 <PinTray pins={pinState.pins} onJump={jumpTo} onUnpin={id=>pinState.set(id,false)}/>
 <div className="thread-scroll" ref={scroll} onScroll={()=>{const el=scroll.current;if(!el)return;near.current=el.scrollHeight-el.scrollTop-el.clientHeight<110;if(near.current){setJump(false);markRead();}if(el.scrollTop<60&&state.more&&!state.loading&&!state.older)void older();}}><div className="message-list">{state.more&&state.messages.length>0&&<button className="older-button" disabled={state.older} aria-label="Load older messages" onClick={()=>void older()}>{state.older?<Spinner/>:<ChevronUp size={17}/>}</button>}{state.loading&&<div className="center pad"><Spinner/></div>}{c.couple_a&&c.couple_b&&c.kind==="direct"&&<GoalCard c={c} p={p}/>}<div className="conversation-start"><Avatar profile={c.partner} group={c.kind==="group"} size={65}/><strong>{title(c)}</strong><small>{subtitle(c)}</small></div><MessageList calls={state.more && state.messages.length ? callTimeline.filter(row=>row.started_at>=state.messages[0].created_at) : callTimeline} onCall={c.kind==="direct"?()=>onStartCall():undefined} messages={state.messages} conversation={c} profile={p} reactions={reactions.grouped} now={now} onAffection={sendAffection} onReply={requestReply} onReact={reactions.toggle} onEdit={state.edit} onDelete={state.remove} onRetry={state.retry} pinnedIds={pinnedIds} onPin={(id,pinned)=>pinState.set(id,pinned)} savedIds={savedIds} onSave={keep} onShareLink={c.kind==="direct"&&c.couple_a&&c.couple_b&&p.is_pro?url=>{setReelDraft(url);setReelsOpen(true);}:undefined}/>{presence.typing.length>0&&<span className="typing-dots" aria-label="Typing"><i/><i/><i/></span>}</div></div>
 {jump&&<button className="jump-bottom" aria-label="Latest messages" onClick={()=>bottom(true)}><ArrowDown size={20}/></button>}<div className="composer-wrap">{miss&&c.kind==="direct"&&<MissYouTray c={c} p={p} onClose={()=>setMiss(false)} onSend={(text,kind)=>state.send(text,null,null,kind)}/>}<ErrorNote text={error||state.error||reactions.error}/>{exporting&&<div className="status-line"><Spinner/><button onClick={()=>exportAbort.current?.abort()}>Cancel export</button></div>}{(!state.connected||!presence.connected)&&<div className="connection-line"><WifiOff size={12}/><span>{typeof navigator!=="undefined"&&!navigator.onLine?"Offline":"Connecting"}</span></div>}{space.ghost&&<div className="gx-draft">{title(c)} is drafting · {space.ghost}</div>}{sending&&<button className="gx-back" onClick={()=>share(false)}>Sharing unsent text · Stop</button>}<Composer onDraft={sending?space.draft:undefined} onAffection={sendAffection} busy={busy} reply={reply} replyName={reply?.user_id===p.id?"yourself":label(c.members?.find(x=>x.id===reply?.user_id))} onCancelReply={()=>setReply(null)} onSent={()=>setReply(current=>current?.id===reply?.id?null:current)} onSend={sendText} onTyping={presence.sendTyping} onVoice={()=>setCapture("voice")} onTool={tool=>{if(tool==="media"||tool==="audio"){if(file.current){file.current.accept=tool==="audio"?"audio/*":"image/jpeg,image/png,image/webp,image/gif,video/mp4,video/webm,video/quicktime";file.current.click();}}else if(tool==="camera"||tool==="sticker")setCapture(tool);}}/><input type="file" ref={file} hidden accept="image/jpeg,image/png,image/webp,image/gif,video/mp4,video/webm,video/quicktime,audio/*" onChange={e=>{const x=e.target.files?.[0];e.target.value="";if(x)void attachment(x);}}/></div>
 {drawingOpen&&<ChatDrawing onClose={()=>setDrawingOpen(false)} onSend={async blob=>{const path=await upload(p.id,c.id,blob);await state.send("Drawing",path,"image","message",null);}}/>}
 {reelsOpen&&c.kind==="direct"&&c.couple_a&&c.couple_b&&<ReelViewer c={c} p={p} initialUrl={reelDraft} onClose={()=>setReelsOpen(false)}/>}
 {chatAction&&<ChatActionModal action={chatAction} conversationId={c.id} userId={p.id} onClose={()=>setChatAction(null)} onDone={async()=>{onBack();await onRefresh();}}/>}
 {panel&&<Activities tab={panel} conversation={c} profile={p} onClose={()=>setPanel(null)} onAffection={sendAffection} onRefresh={onRefresh} onTab={openPanel} onCall={()=>{setPanel(null);onStartCall();}} onSend={(line,kind)=>state.send(line,null,null,kind??"message")} onShared={announce} onUploadAudio={async x=>{if(!x.type.startsWith("audio/"))throw new Error("Choose an audio file.");await media(x,"audio","message",x.name.slice(0,120));}} onExit={()=>{setPanel(null);onBack();}}/>}
 {capture==="voice"&&<VoiceRecorder onClose={()=>setCapture(null)} onSend={blob=>media(blob,"audio")}/>} {capture==="sticker"&&<StickerCollection userId={p.id} onClose={()=>setCapture(null)} onSend={blob=>media(blob,"image","sticker")}/>} {capture==="camera"&&<CameraCapture isPro={p.is_pro} onClose={()=>setCapture(null)} onSend={async(blob,source,allowReplay)=>{const path=await upload(p.id,c.id,blob,"instant-media");await rpc("send_instant_v2",{p_id:crypto.randomUUID(),p_conversation:c.id,p_media:path,p_source:source,p_allow_replay:allowReplay});await state.reconcile();}}/>}
 </section>;
}
