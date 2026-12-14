import {useRef,useEffect,useState} from 'react'
import type {Space} from './space'
import type {Action} from '../together/api'
import {normalizeReelUrl,reelEmbedUrl} from '@/lib/reels'
function source(raw:string){
 try{
 const url=normalizeReelUrl(raw),embed=reelEmbedUrl(url)
 if(/\.(mp4|webm|m4v|mp3|m4a|ogg)$/i.test(new URL(url).pathname))return {url,file:true}
 if(/^https:\/\/(www\.youtube\.com\/embed|www\.instagram\.com\/(p|reel)\/[^/]+\/embed|www\.tiktok\.com\/embed|open\.spotify\.com\/embed)\//.test(embed))return {url:embed,file:false}
 }catch{}
}
export default function Watch({room,act}:{room:Space;act:Action}){
 const [raw,set]=useState(''),[joined,join]=useState(''),[err,fail]=useState(''),[time,tick]=useState(0)
 const ref=useRef<HTMLVideoElement>(null),f=room.film,media=f&&source(f.url)
 const active=f&&joined===f.url
 function sync(){
 const el=ref.current;if(!el||!active||!f||!el.readyState)return
 const pos=f.pos+(f.playing?Math.max(0,Date.now()-Date.parse(f.stamp))/1000:0)
 if(Math.abs(el.currentTime-pos)>.9)el.currentTime=Math.min(pos,el.duration||pos)
 if(!f.playing)el.pause()
 else if(el.paused&&!el.ended)void el.play().catch(()=>fail('Tap Resume here to allow playback.'))
 }
 useEffect(()=>{sync()},[f?.stamp,active])
 return <><h2>Watch together</h2><p>Minimise a call to keep talking while you watch. Share public media you have permission to play.</p>
 {f&&<div className="gx-card">{media?<><b>{new URL(media.url).hostname}</b><p>{media.file?'Shared play, pause and seek.':'Each person controls their own player. Some posts require the original app.'} Joining connects you to this provider.</p>
 {!active?<button className="gx-action" onClick={()=>{fail('');join(f.url)}}>Join room</button>:media.file?<><video playsInline ref={ref} src={media.url} onLoadedMetadata={sync} onTimeUpdate={e=>tick(e.currentTarget.currentTime)} onError={()=>fail('Playback unavailable. Check the file type and sharing permissions.')}/>
 <input type="range" aria-label="Seek for everyone" value={Math.floor(time)} max={Math.ceil(ref.current?.duration||1)} onChange={e=>tick(+e.target.value)} onPointerUp={e=>void act('seek',{pos:+e.currentTarget.value,url:f.url,playing:f.playing})} onKeyUp={e=>void act('seek',{pos:+e.currentTarget.value,url:f.url,playing:f.playing})}/>
 <button className="gx-action" onClick={()=>{if(!f.playing)void ref.current?.play().catch(()=>{});void act('seek',{url:f.url,playing:!f.playing,pos:ref.current?.ended?0:time})}}>{f.playing?'Pause':'Play'} for both · {Math.floor(time/60)}:{String(Math.floor(time)%60).padStart(2,'0')}</button>
 {f.playing&&<button onClick={()=>{fail('');sync()}}>Resume here</button>}</>:<iframe title="Shared player" src={media.url} referrerPolicy="strict-origin-when-cross-origin" allow="encrypted-media; fullscreen; picture-in-picture" sandbox="allow-scripts allow-same-origin allow-presentation allow-popups" />}
 <a href={f.url} target="_blank" rel="noreferrer">Open original ↗</a></>:<p>Unsupported link</p>}
 <button className="gx-back" onClick={()=>{join('');void act('stop')}}>Close room for both</button></div>}
 <form onSubmit={async e=>{e.preventDefault();fail('');if(!source(raw))return fail('Try a supported public share link or direct media file.');const body=normalizeReelUrl(raw);if(await act('watch',{body})){join(body);set('')}}}>
 <input aria-label="Media URL" placeholder="Paste an HTTPS link" maxLength={1300} value={raw} onChange={e=>set(e.target.value)}/><button className="gx-action" disabled={!raw}>{f?'Replace media':'Start a room'}</button></form>
 <small>YouTube, Instagram Reels, Spotify, TikTok and direct MP4, WebM, M4A or MP3 links. Never paste private access tokens.</small>{err&&<p role="alert">{err}</p>}</>
}
