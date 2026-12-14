import {useEffect,useRef,useState} from 'react'
import dynamic from 'next/dynamic'
import {Modal} from '@/components/UI'
import {errorText,title,type Conversation} from '@/lib/types'
import {rpc} from '@/lib/supabase'
import {api,type useSpace,type Space} from './space'
import World from '../together/World'
import type {Action} from '../together/api'
import Watch from './Watch'
import Wrapped from './Wrapped'
const Play=dynamic(()=>import('./Play'),{loading:()=> <p>Opening arcade…</p>})
const tabs=['Space','Arcade','Pet','Matches','Watch','Recap','Notes','Safety']
const cards=[
 'Cook the same recipe on a call and rate the results.',
 'Walk for ten minutes and swap photos of your favourite view.',
 'Trade playlists from the year you met.',
 'Plan a dream weekend with a tiny budget.',
 'Watch an episode and predict the ending.',
 'Draw each other with your eyes closed.',
 'Take turns reading a chapter out loud.',
 'Try a sunrise or sunset call from different places.',
 'Order a surprise snack for each other.',
 'Make a time capsule to open next year.']
const lateCards=[
 'Trade a slow voice note about the moment you wanted to kiss me.',
 'Write the first two lines of a midnight reunion. Let me finish the scene.',
 'Flirt like we are strangers across a crowded room.',
 'Describe the perfect kiss in exactly five words.',
 'Pick a song for a private slow dance.',
 'Tell me one thing I do that gives you butterflies.',
 'What would you whisper if I were there right now?',
 'Describe a fantasy setting and one boundary you want respected.',
 'Take turns writing a flirty letter, one sentence at a time.',
 'Tell me about the first time you noticed our chemistry.']
function Matches({r,act}:{r:Space,act:Action}){
 const [late,set]=useState(false),[i,next]=useState(0),[busy,wait]=useState(false),start=useRef(0)
 const night=r.couple&&late,deck=night?lateCards:cards,prefix=night?'late':'date',item=prefix+i
 async function pick(yes:boolean){if(busy)return;wait(true);if(await act('pick',{item,yes}))next((i+1)%deck.length);wait(false)}
 return <><h2>Find a match</h2><p>Swipe right to like or left to pass. Only mutual likes appear below. Revisit a card to change your mind.</p>
 {r.couple&&<button className="gx-back" onClick={()=>{if(!night&&!confirm('After hours is for adults. Confirm you are 18+ and want flirty prompts. Only mutual likes are shared.'))return;set(!night);next(0)}}>{night?'Back to date ideas':'After hours · 18+'}</button>}
 <div key={item} className={'gx-pick '+(night?'late':'')} onTouchStart={e=>start.current=e.touches[0].clientX} onTouchEnd={e=>{const dx=e.changedTouches[0].clientX-start.current;if(Math.abs(dx)>65)void pick(dx>0)}}>
 <small>{night?'AFTER HOURS':'TOGETHER'} · {i+1} / 10</small><h2>{deck[i]}</h2><b>{r.mine[item]===undefined?'':r.mine[item]?'You liked this':'You passed'}</b></div>
 <div className="gx-lineup"><button disabled={busy} onClick={()=>pick(false)}>✕ Pass</button><button className="gx-action" disabled={busy} onClick={()=>pick(true)}>♥ Like</button></div>
 <h3>Both liked</h3>{!r.matches.some(k=>k.startsWith(prefix))&&<p>Your first match will appear here.</p>}
 {r.matches.filter(k=>k.startsWith(prefix)).map(k=><button className="gx-card gx-row" key={k} onClick={()=>next(Number(k.slice(-1)))}>{deck[Number(k.slice(-1))]} <span>♥</span></button>)}
 {night&&<small>Ask before trying anything. Either person can pass or stop at any time.</small>}</>
}
function Pet({r,act}:{r:Space,act:Action}){
 const [now,tick]=useState(Date.now()),[rename,set]=useState(r.pet)
 useEffect(()=>{const timer=setInterval(()=>tick(Date.now()),1000);return()=>clearInterval(timer)},[])
 const stage=Math.min(Math.floor(r.xp/50),4)
 return <><div className="gx-lineup"><h2>{r.pet}</h2><strong>★ {r.coins}</strong></div><div className="gx-world" style={{'--size':1+stage*.12} as React.CSSProperties}><World pet wear={r.wear}/></div>
 <div className="gx-lineup"><b>{['Kitten','Explorer','Mischief maker','Best friend','Royal cat'][stage]}</b><span>Level {1+Math.floor(r.xp/50)} · {r.xp%50}/50 XP</span></div><progress max={50} value={r.xp%50}/>
 <div className="gx-lineup">{(['fed','played','hugged'] as const).map((item,i)=>{const left=Math.ceil(((Date.parse(r[item])||0)+60000-now)/1000);return <button key={item} disabled={left>0} onClick={()=>act('care',{item})}>{left>0?left+'s':['🍣 Feed','🧶 Play','🤍 Hug'][i]}</button>})}</div>
 <small>Each visit earns 5 XP and 2 stars per action. Grow together through five stages.</small>
 <h3>Wardrobe</h3><div className="gx-lineup">{['','bow','bloom','crown'].map((item,i)=><button key={item} aria-pressed={r.wear===item} onClick={()=>act('wear',{item})}>{['None','🎀','🌸','👑'][i]} {item&&!r.gear.includes(item)?[0,10,20,40][i]+'★':''}</button>)}</div>
 <form className="gx-lineup" onSubmit={e=>{e.preventDefault();void act('name',{body:rename})}}><input aria-label="Pet name" required maxLength={18} value={rename} onChange={e=>set(e.target.value)}/><button>Rename</button></form></>
}
function Notes({r,uid,act}:{r:Space,uid:string,act:Action}){
 const [body,set]=useState(''),[n,color]=useState(0),tints=['#fff2c5','#dff4ff','#ffe1eb','#dcfae9']
 return <><h2>Shared notes</h2><textarea maxLength={600} placeholder="A reminder, a wish, a tiny love letter…" value={body} onChange={e=>set(e.target.value)}/><div className="gx-lineup">{tints.map((t,i)=><button style={{background:t}} key={t} aria-label={'Colour '+(i+1)} onClick={()=>color(i)}>{n===i?'✓':' '}</button>)}<button className="gx-action" disabled={!body.trim()} onClick={async()=>{if(await act('note',{body,n}))set('')}}>Post</button></div>
 {r.notes.map(note=><div key={note.id} className="gx-card" style={{background:tints[note.color]}}><small>{note.author_id===uid?'You':'Them'} {note.pinned?'· Pinned':''}</small><p style={{whiteSpace:'pre-wrap',color:'#1b2740'}}>{note.body}</p><div className="gx-lineup"><button onClick={()=>act('pin',{id:note.id})}>{note.pinned?'Unpin':'Pin'}</button><button onClick={()=>confirm('Remove for both people?')&&act('remove',{id:note.id})}>Delete</button></div></div>)}</>
}
export default function Studio({c,uid,space,tab,choose,refresh,idea,close,exit}:{c:Conversation,uid:string,space:ReturnType<typeof useSpace>,tab:string,choose:(s:string)=>void,refresh:()=>Promise<void>,idea:string,close:()=>void,exit:()=>void}){
 const {room:r,act,toast,info,problem}=space,name=title(c),mine=c.member_a===uid?c.couple_a:c.couple_b
 const [label,set]=useState(''),[at,date]=useState(''),[report,write]=useState(''),[now,tick]=useState(Date.now())
 const scroll=useRef<HTMLDivElement>(null)
 useEffect(()=>{scroll.current?.scrollTo(0,0);scroll.current?.parentElement?.querySelector('nav button[aria-pressed="true"]')?.scrollIntoView({block:'nearest',inline:'nearest'})},[tab])
 useEffect(()=>{const t=setInterval(()=>tick(Date.now()),15000);return()=>clearInterval(t)},[])
 const minutes=r?.date?Math.ceil((Date.parse(r.date.at)-now)/60000):0
 async function action(op:string){
 try{
 if(op==='block'){if(!confirm('Block '+name+'? You can unblock in your account settings.'))return;await rpc('set_block',{p_other:c.partner?.id,p_blocked:true});exit();await refresh();return}
 if(op==='report'){await api('report',c.id,{body:report});write('');toast('Sent to moderators.');return}
 await rpc('set_couple_mode',{p_conversation:c.id,p_enabled:!mine});await refresh();await act('state')
 }catch(e){toast(errorText(e))}
 }
 return <Modal title={name} onClose={close} wide><nav className="gx-tabs">{tabs.map(t=><button key={t} aria-pressed={tab===t} onClick={()=>choose(t)}>{t}</button>)}</nav>
 {info&&<div className="gx-alert" role="status">{info}</div>}
 <div ref={scroll} className="gx-body">{tab==='Safety'?<><h2>Safety</h2><p>Send a report to the moderation team. Include relevant details and leave out passwords.</p>
 <textarea placeholder="What happened?" value={report} onChange={e=>write(e.target.value)} maxLength={500}/><button className="gx-action" disabled={report.trim().length<4} onClick={()=>action('report')}>Report {name}</button><button className="gx-row danger" onClick={()=>action('block')}>Block {name}</button></>:!r?<p>{problem||'Opening…'}</p>:tab==='Arcade'?<Play room={r} uid={uid} name={name} refresh={()=>act('state')}/>:tab==='Matches'?<Matches r={r} act={act}/>:tab==='Pet'?<Pet r={r} act={act}/>:tab==='Notes'?<Notes r={r} act={act} uid={uid}/>:tab==='Watch'?<Watch room={r} act={act}/>:tab==='Recap'?<Wrapped cid={c.id} uid={uid} name={name}/>:<>
 <div className="gx-wrap"><small>HEARTBEATS</small><h1>{r.today} today</h1><button onClick={async()=>{if(await act('pulse')){navigator.vibrate?.([25,60,35]);toast('Heartbeat sent')}}}>♥ Send a heartbeat</button><small>{r.total} sent together</small></div>
 {idea&&<div className="gx-card"><small>ON THIS DEVICE · CONVERSATION IDEA</small><h3>{idea}</h3><button className="gx-back" onClick={()=>void navigator.clipboard.writeText(idea).then(()=>toast('Copied')).catch(()=>toast('Select the question to copy it.'))}>Copy question</button></div>}
 <div className="gx-card"><button className="gx-row" onClick={()=>action('couple')}><b>Couple mode</b><strong>{mine?'Turn off':'Opt in'}</strong></button><small>{r.couple?'Both opted in. Try After hours in Matches.':mine?'Waiting for the other person to opt in.':'Optional for each chat. Both people choose independently.'}</small>
 {r.couple&&<><h3>Our mood</h3><div className="gx-lineup">{['Quiet','Talk','Cuddle','Flirt'].map((x,n)=><button key={n} aria-pressed={r.pace===n} onClick={()=>act('pace',{n})}>{x}</button>)}</div></>}</div>
 <div className="gx-card">{r.date?<><h3>{r.date.label}</h3><b>{minutes>0?Math.floor(minutes/1440)+'d '+Math.floor(minutes%1440/60)+'h '+minutes%60+'m':'It’s time!'}</b><p>{new Date(r.date.at).toLocaleString()}</p><button className="gx-back" onClick={()=>act('clear_date')}>Clear countdown</button></>:<form onSubmit={e=>{e.preventDefault();void act('date',{body:label,at:new Date(at).toISOString()})}}><h3>Count down together</h3><input placeholder="What’s the plan?" maxLength={50} required value={label} onChange={e=>set(e.target.value)}/><input type="datetime-local" aria-label="Local date and time" required value={at} onChange={e=>date(e.target.value)}/><button className="gx-action">Save in both time zones</button></form>}</div>
 <button className="gx-row" onClick={()=>choose('Safety')}>Report or block <span>›</span></button></>}</div></Modal>
}
