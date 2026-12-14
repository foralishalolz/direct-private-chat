import test from "node:test"
import assert from "node:assert/strict"
import {readFileSync} from "node:fs"
import {command,newBoard,playTurn,destinations,lineAt} from "../features/glass/board"
import {gameKeys} from "../features/glass/match"
import {suggest} from "../features/glass/suggest"
import type {Message} from "../lib/types"
test('server uses the same game rules',()=>{
 const rules=(path:string)=>readFileSync(path,'utf8').split('const clockwise')[1]
 assert.equal(rules('features/glass/board.ts'),rules('supabase/functions/glass-arcade/board.ts'))
})
for(const k of gameKeys)test('Invites, legal move and replay protection for '+k,()=>{
 const m=newBoard(k,'1','x','y',10)
 const play=(a:ReturnType<typeof command>,p:string)=>playTurn(m,a,p,20,()=>6)
 const accept=command(m,'accept')
 assert.equal(play(accept,'x'),false)
 assert.equal(play(accept,'y'),true)
 assert.equal(play(accept,'y'),false)
 if(k==='ludo')assert.equal(play(command(m,'roll'),'x'),true)
 const move=command(m,'move',k==='chess'?'e2e4':String(destinations(m)[0]))
 assert.equal(play(move,'y'),false)
 assert.equal(play(command(m,'move','999'),'x'),false)
 assert.equal(play(move,'x'),true)
 assert.equal(play(move,'x'),false)
})
test('Last Light penalizes the final pick, Starline does not wrap edges',()=>{
 const m=newBoard('light','1','x','y',0,true)
 for(let i=0;i<5;i++)assert.ok(playTurn(m,command(m,'move','3'),i%2?'y':'x',10,()=>1))
 assert.equal(m.winner,'y')
 assert.equal(lineAt([0,0,1,1,1,0,0,0],2,4,3),undefined)
})
test('Local suggestions exclude media, instant messages and pending text',()=>{
 const a={content:'songs spotify music',kind:'message'} as Message
 assert.match(suggest([a]),/song/)
 for(const patch of [{kind:'instant'},{media_kind:'video'},{status:'pending'}])assert.equal(suggest([{...a,...patch} as Message]),suggest([]))
})
