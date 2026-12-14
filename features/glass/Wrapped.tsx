import {useEffect,useState} from "react"
import {api} from "./space"
import {errorText} from "@/lib/types"
type Row={user_id:string;messages:number;starts:number;replies:number;media:number;hearts:number}
type Recap={people:Row[];days:number;calls:number}
const stats=[['messages','Messages'],['starts','Conversation starters'],['hearts','Hearts & miss-yous'],['replies','Direct replies'],['media','Media shared']] as const
export default function Wrapped({cid,uid,name}:{cid:string;uid:string;name:string}){
 const [data,set]=useState<Recap>(),[err,fail]=useState('')
 useEffect(()=>{void api<Recap>('recap',cid).then(set).catch(e=>fail(errorText(e)))},[cid])
 if(!data)return <p>{err||'Counting the little things…'}</p>
 const me=data.people.find(x=>x.user_id===uid),you=data.people.find(x=>x.user_id!==uid),a=me?.starts||0,b=you?.starts||0
 return <section><div className="gx-wrap"><small>OUR RECAP · LAST 30 DAYS</small><h1>{(me?.messages||0)+(you?.messages||0)} messages</h1><strong>{data.days} active days · {data.calls} answered calls</strong></div>
 <div className="gx-lineup"><b>You</b><b>{name}</b></div>
 {stats.map(([field,title])=>{const x=me?.[field]||0,y=you?.[field]||0;return <div className="gx-stat" key={field}><div className="gx-lineup"><b>{x}</b>{title}<b>{y}</b></div><div><i style={{width:(x+y?100*x/(x+y):0)+'%'}}/><i style={{width:(x+y?100*y/(x+y):0)+'%'}}/></div></div>})}
 <div className="gx-card"><h3>A small experiment</h3><p>{a+b<4?"Try a weekly check-in. Each of you shares one good moment and one thing you need.":Math.abs(a-b)>(a+b)*.35?"One of you starts most conversations. Take turns choosing a time to catch up this week.":data.calls===0?"Try a short voice date. Pick a song and tell each other why you chose it.":"You both reach out. Try planning something new together in the Matches tab."}</p><small>We count a new start after six quiet hours. This covers visible chats, excluding instant media. Message counts can’t measure love.</small></div></section>
}
