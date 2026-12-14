import {useState,useEffect} from 'react'
import {Modal} from '@/components/UI'
import {api} from './space'
import {endpoint,rpc} from '@/lib/supabase'
import {errorText,type Profile} from '@/lib/types'
export default function Account({profile:p,onChange,onLogout,onClose}:{profile:Profile,onChange:(p:Profile)=>void,onLogout:()=>Promise<void>,onClose:()=>void}){
 const [list,set]=useState<{username:string,id:string}[]>(),[busy,wait]=useState(false),[msg,say]=useState(''),[op,select]=useState(''),[value,change]=useState(''),[password,pass]=useState('')
 const key='gx-coach:'+p.id,[ai,allow]=useState(()=>localStorage.getItem(key)==='1')
 const refresh=()=>api<{username:string,id:string}[]>('blocks').then(set).catch(e=>say(errorText(e)))
 useEffect(()=>{void refresh()},[])
 const ops={username:'Change username',password:'Change password',delete:'Delete account'}
 async function save(){
 wait(true);say('')
 try{const r=await endpoint('glass-account',{op,value,password,confirm:value})
 if(op==='delete'){await onLogout();return}
 if(op==='username')onChange({...p,username:(await r.json()).username})
 say(op==='username'?'Username updated. Use it next time you sign in.':'Password changed. Other sessions have been signed out.');select('');change('');pass('')
 }catch(e){say(errorText(e))}finally{wait(false)}
 }
 return <Modal title="Account & privacy" onClose={onClose}><div className="gx-body"><h2>@{p.username}</h2><div className="gx-card">{Object.entries(ops).map(([id,title])=><div key={id}><button className={'gx-row '+(id==='delete'?'danger':'')} disabled={busy} onClick={()=>{change('');pass('');say('');select(id===op?'':id)}}>{title} <span>›</span></button>
 {op===id&&<form onSubmit={e=>{e.preventDefault();void save()}}>
 {op==='delete'&&<p>Permanently delete your account and uploads. People may have saved copies. This cannot be undone.</p>}
 <input type="password" autoComplete="current-password" placeholder="Current password" required value={password} onChange={e=>pass(e.target.value)}/>
 <input type={op==='password'?'password':'text'} autoCapitalize="none" autoComplete={op==='password'?'new-password':'off'} placeholder={op==='password'?'New password · 10 or more characters':op==='username'?'New username':'Type DELETE'} required value={value} onChange={e=>change(e.target.value)}/>
 <button className="gx-action" disabled={busy||(op==='delete'&&value!=='DELETE')}>{busy?'Updating…':title}</button></form>}</div>)}</div>
 <p role="status">{msg}</p><div className="gx-card"><button className="gx-row" role="switch" aria-checked={ai} onClick={()=>{localStorage.setItem(key,ai?'0':'1');allow(!ai);window.dispatchEvent(new Event('gx-coach'))}}>On-device suggestions <b>{ai?'On':'Off'}</b></button><small>A small topic model reads up to 32 recent text messages in the open chat on this device. It never sends suggestions automatically. See them under Space.</small></div>
 <h3>Blocked accounts</h3><div className="gx-card">{list?list.length?list.map(b=><button key={b.id} className="gx-row" onClick={()=>void rpc('set_block',{p_other:b.id,p_blocked:false}).then(refresh).catch(e=>say(errorText(e)))}>@{b.username}<b>Unblock</b></button>):'No blocked accounts.':'Loading…'}</div>
 <a className="gx-back" href="/archive/">Open a previous Together space</a><small>Chats are stored on the server without end-to-end encryption. Authorised staff can review stored messages, login details, reports and daily feature counts. The suggestion model runs locally.</small></div></Modal>
}
