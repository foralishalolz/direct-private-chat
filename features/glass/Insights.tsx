import {useEffect,useState} from 'react'
import {api} from './space'
import {errorText} from '@/lib/types'
type Review={
 active:number,returning:number,hours:{hour:number,volume:number}[]|null,
 reports:{id:string,detail:string,opened:string,closed?:string,decision?:string,subject:string,reviewer:string}[],
 activity:{day:string,action:string,actions:number,people:number}[],
 people:{username:string,days:number,actions:number,last_day:string,rounds:number,care:number}[]
}
export default function Insights(){
 const [r,show]=useState<Review>(),[err,warn]=useState(''),[query,search]=useState(''),[past,toggle]=useState(false),[feature,select]=useState(''),[busy,wait]=useState(false)
 async function load(id?:string){
 const reason=id?prompt('Record the moderation action or reason for dismissal. Use Users for account sanctions.'):null
 if(id&&!reason)return
 wait(true);warn('')
 try{show(await api<Review>(id?'resolve':'review',undefined,{id,body:reason}))}catch(e){warn(errorText(e))}finally{wait(false)}
 }
 useEffect(()=>{void load()},[])
 const vol=Array.from({length:24},(_,i)=>r?.hours?.find(h=>h.hour===i)?.volume||0)
 const count=r?.reports.filter(x=>!x.closed).length
 return <section className="admin-panel gx-insights">
 <div className="admin-panel-head"><h2>Community & reports {count?' · '+count+' open':''}</h2><button disabled={busy} onClick={()=>load()}>Refresh</button></div>
 <div className="admin-panel-body">{err&&<p role="alert">{err}</p>}
 {r&&<>
 <div className="gx-lineup"><strong>{r.active} weekly senders · {r.returning} on multiple days</strong><small>7 days · UTC</small></div>
 <div className="gx-hist">{vol.map((n,i)=><span key={i} title={i+':00 UTC · '+n+' messages'} style={{height:Math.max(2,100*n/Math.max(...vol,1))+'%'}}/>)}</div>
 <div className="gx-lineup"><small>00h</small><b>{Math.max(...vol)?'Busiest hour '+vol.indexOf(Math.max(...vol))+':00 UTC':'No messages yet'}</b><small>23h</small></div>
 <h3>Review queue · latest 100 reports</h3><button onClick={()=>toggle(!past)}>Show {past?'open':'resolved'} reports</button>
 {!r.reports.some(x=>!!x.closed===past)&&<p>Queue clear</p>}
 {r.reports.filter(x=>!!x.closed===past).map(x=><article key={x.id}><strong>@{x.subject||'deleted'} · {new Date(x.opened).toLocaleString()}</strong><p>{x.detail}</p>{past?<small>@{x.reviewer} · {x.decision}</small>:<button disabled={busy} onClick={()=>load(x.id)}>Record decision</button>}</article>)}
 <details><summary>Daily feature use · 30 days</summary>
 <select aria-label="Filter by feature" value={feature} onChange={e=>select(e.target.value)}><option value="">All activities</option>{Array.from(new Set(r.activity.map(x=>x.action))).map(k=><option key={k}>{k}</option>)}</select>
 <div><table><thead><tr><th>Day UTC</th><th>Feature</th><th>People</th><th>Actions</th></tr></thead><tbody>{r.activity.filter(x=>!feature||feature===x.action).map(x=><tr key={x.action+x.day}><td>{x.day}</td><td>{x.action}</td><td>{x.people}</td><td>{x.actions}</td></tr>)}</tbody></table></div></details>
 <details><summary>Feature activity by account · top 100 over 30 days</summary>
 <input value={query} onChange={e=>search(e.target.value)} placeholder="Filter by username"/>
 <div><table><thead><tr><th>Account</th><th>Days</th><th>Actions</th><th>Rounds</th><th>Pet care</th><th>Last active</th></tr></thead><tbody>{r.people.filter(x=>x.username.includes(query.toLowerCase())).map(x=><tr key={x.username}><td>@{x.username}</td><td>{x.days}</td><td>{x.actions}</td><td>{x.rounds||0}</td><td>{x.care||0}</td><td>{x.last_day}</td></tr>)}</tbody></table></div></details>
 <small>Counts cover pet care, completed rounds, notes, plans, watch rooms and heartbeats. Drafts, private votes and on-device suggestions are excluded.</small></>}</div></section>
}
