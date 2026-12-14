import {useState} from 'react'
import {endpoint} from '@/lib/supabase'
import {errorText} from '@/lib/types'
import {gameKeys,matchStatus,titles,rules,taglines,type GameKey,type ArenaAction} from './match'
import Board from './Boards'
import type {Space} from './space'
import './boards.css'
const art={grid:'✕',line:'🌙',chess:'♞',ludo:'🎲',flip:'◐',boxes:'⠿',light:'✨',four:'🔴'}
export default function Play({room:r,uid,name,refresh}:{room:Space;uid:string;name:string;refresh:()=>Promise<boolean>}){
 const [game,choose]=useState<GameKey>(),[busy,wait]=useState(false),[err,error]=useState('')
 const m=game?r.games[game]:null;
 async function turn(command:ArenaAction['command'],value?:string){
 if(busy)return;wait(true);error('')
 try{await endpoint("glass-arcade",{game,command,cid:r.id,round:m?.id,version:m?.version,value});navigator.vibrate?.(12)}catch(e){error(errorText(e))}finally{await refresh();wait(false)}
 }
 if(!game)return <><h2>Play together</h2><p>Finish a round to earn 10 shared stars. Resigning earns none.</p><div className="gx-lineup"><b>You · {r.wins?.[uid]||0} wins</b><b>{name} · {Object.entries(r.wins||{}).find(([id])=>id!==uid)?.[1]||0} wins</b></div><div className="gx-games">{gameKeys.map(k=><button key={k} onClick={()=>{error('');choose(k)}}><i>{art[k]}</i><b>{titles[k]}</b><small>{r.games[k]?matchStatus(r.games[k],uid,name):taglines[k]}</small></button>)}</div></>
 return <><button className="gx-back" onClick={()=>choose(undefined)}>All games</button><h2>{titles[game]}</h2><p>{rules[game]}</p>
 {m&&<><div className="gx-lineup"><b>{matchStatus(m,uid,name)}</b><span>{m.note}</span></div>
 {m.status==='waiting'&&(uid===m.players[0]?<button className="gx-action" disabled={busy} onClick={()=>turn('cancel')}>Cancel invite</button>:<div className="gx-lineup"><button onClick={()=>turn('decline')}>Pass</button><button className="gx-action" disabled={busy} onClick={()=>turn("accept")}>Join game</button></div>)}
 {['live','finished'].includes(m.status)&&<div className="arena-board"><Board key={m.id} match={m} can={!busy&&m.status==='live'&&m.players[m.turn]===uid} me={uid} local={false} move={v=>turn('move',v)} roll={()=>turn('roll')}/></div>}
 {m.status==='live'&&<button className="gx-back" onClick={()=>confirm("Resign this game?")&&turn('resign')}>Resign</button>}</>}
 {(!m||!['live','waiting'].includes(m.status))&&<button className="gx-action" disabled={busy} onClick={()=>turn('invite')}>Invite {name}</button>}
 {busy&&<small>Updating board…</small>}{err&&<p role="alert">{err}</p>}</>
}
