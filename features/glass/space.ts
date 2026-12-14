import {useCallback,useRef,useEffect,useState} from 'react'
import {db,rpc} from '@/lib/supabase'
import type {RealtimeChannel} from '@supabase/supabase-js'
import type {Room} from '../together/api'
import type {Match} from './match'
import {errorText} from '@/lib/types'
export type Space=Room & {matches:string[],mine:Record<string,boolean>,couple:boolean,server:string,wins?:Record<string,number>,games:Record<string,Match>,date?:{label:string,at:string},film?:{url:string,stamp:string,playing:boolean,pos:number}}
export const api=<T=Space>(op:string,cid?:string,p={})=>rpc<T>('glass',{op,cid:cid||null,p})
export function useSpace(cid:string,uid:string){
 const [room,show]=useState<Space>(),[problem,error]=useState(""),[info,tell]=useState(""),[ghost,set]=useState('')
 const active=useRef(false),wire=useRef<RealtimeChannel|null>(null),present=useRef<Space|undefined>(undefined)
 const n=useRef(0)
 const toast=useCallback((s:string)=>{tell(s);clearTimeout(n.current);n.current=window.setTimeout(()=>tell(''),3200)},[])
 const act=useCallback(async(op:string,p:Record<string,unknown>={})=>{
 if(!cid)return false
 try{const r=await api(op,cid,p);if(!active.current||!r.id)return false;
 const old=present.current
 if(old&&r.rev<old.rev)return true
 if(old&&r.lastPulse&&r.lastPulse.id!==old.lastPulse?.id&&r.lastPulse.sender_id!==uid){navigator.vibrate?.([25,65,30]);toast('A little heart just arrived ♥')}
 if(old&&Object.entries(r.games).some(([name,g])=>g.status==='waiting'&&g.players[1]===uid&&old.games[name]?.id!==g.id))toast('New game invite in Arcade')
 r.notes.sort((a,b)=>Number(b.pinned)-Number(a.pinned))
 present.current=r;show(r);error('');return true
 }catch(e){const message=errorText(e);if(op!=='state')toast(message)
 if(!present.current||/unavailable|sign in/i.test(message)){error(message);if(/unavailable|sign in/i.test(message)){show(undefined);present.current=undefined;set('')}}
 return false}},[cid,uid,toast])
 useEffect(()=>{if(!cid)return
 active.current=true;let timer:number,stop:number,ok=false
 void act('state')
 const ch=db().channel('glass:'+cid,{config:{private:true,broadcast:{self:false}}})
 wire.current=ch
 ch.on('broadcast',{event:'sync'},()=>{clearTimeout(timer);timer=window.setTimeout(()=>void act('state'),55)})
 .on('broadcast',{event:'draft'},({payload})=>{if(typeof payload?.text==='string'&&!document.hidden&&present.current){set(payload.text.slice(0,4000));clearTimeout(stop);stop=window.setTimeout(()=>set(''),4500)}})
 .subscribe(status=>{ok=status==='SUBSCRIBED';if(ok)void act('state')})
 function resume(){if(!document.hidden)void act('state');else set('')}
 const t=setInterval(()=>{if(!ok&&!document.hidden)void act('state')},5000)
 const ping=setInterval(()=>{if(ok&&!document.hidden)void act('state')},60000)
 document.addEventListener('visibilitychange',resume)
 return()=>{active.current=false;clearTimeout(n.current);clearTimeout(stop);clearTimeout(timer);clearInterval(t);clearInterval(ping);document.removeEventListener('visibilitychange',resume);void db().removeChannel(ch);wire.current=null}
 },[cid,act])
 const draft=useCallback((text:string)=>{if(wire.current?.state==='joined')void wire.current.send({type:'broadcast',event:'draft',payload:{text}})},[])
 return {room,act,problem,toast,info,ghost,draft}
}
