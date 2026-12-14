import type {Message} from '@/lib/types'
// Multinomial naive Bayes trained on a small bundled topic corpus. No remote inference, storage or raw text output.
const corpus=[
 ["study studying class exam exams syllabus homework school college physics math test padhai job work busy meeting deadline tired","What's one thing I can take off your plate this week?"],
 ["music playlist listening spotify singer album concert songs song gaana band lyrics","Want to trade one song each and listen together?"],
 ["watch movie movie film show episode anime series reel movies cinema netflix streaming","What movie would you love to see again for the first time?"],
 ["pizza coffee breakfast cooking order food dinner lunch restaurant chai hungry khana ice cream cafe","Want to pick each other’s snacks for our next call?"],
 ["miss missing hug hugs distance meet together airport visit trip travel train see soon yaad milna","If we had one free afternoon together, where would we go?"],
 ["game play games chess minecraft ludo win board roblox gaming","Best of three? Winner picks the next game."],
 ["sad sorry anxiety fight hurt bad stressful stressed tired lonely upset angry anxious argument worry worried","Would it help if I listened, or would you like ideas?"]
]
const words=(s:string)=>s.toLowerCase().match(/[\p{L}]+/gu)??[]
const docs=corpus.map(([s])=>words(s))
const vocab=new Set(docs.flat())
export function suggest(messages:Message[]){
 const rows=messages.filter(m=>m.kind==='message'&&!m.status&&!m.media_kind).slice(-32)
 const input=rows.flatMap(m=>words(m.content).slice(0,100)).filter(t=>vocab.has(t))
 if(!input.length)return rows.length>6?"What’s one detail about today you haven’t told anyone?":"What’s something you’re looking forward to?"
 const scores=docs.map(d=>input.reduce((sum,t,i)=>sum+Math.log((1+d.filter(v=>v===t).length)/(vocab.size+d.length))*Math.pow(.87,input.length-i-1),0))
 return corpus[scores.indexOf(Math.max(...scores))][1]
}
