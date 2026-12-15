import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {apply} from '../src/lib/room';
import {blankRoom,preview} from '../src/lib/model';
import {customStamp,isSticker,tokenFor} from '../src/lib/stickers';

test('each person controls their four most recent stamps and cannot replace another contributor',()=>{
 const room=blankRoom();
 const id=randomUUID(), shared={id:randomUUID(),x:0,y:1,angle:0,size:40,stamp:'💜'};
 room.letters.push({id,text:'Hello',by:'one',at:1});
 const put=(who:string,mark:typeof shared)=>apply(room,{op:'decorate',id,mark},who,'two',2);
 put('two',shared);put('one',{...shared,stamp:'💙'});
 for(let i=0;i<6;i++) put('one',{...shared,id:randomUUID(),angle:i});
 const marks=room.letters[0].decorations!;
 assert.deepEqual(marks.map(v=>v.angle),[0,2,3,4,5]);
 assert.equal(marks[0].by,'two');
 apply(room,{op:'peel',id,markId:shared.id},'one','two',3);
 assert.equal(room.letters[0].decorations?.length,5);
 apply(room,{op:'peel',id,markId:shared.id},'two','one',4);
 assert.equal(room.letters[0].decorations?.length,4);
 const once=randomUUID();
 room.letters.push({id:once,text:'Open once',by:'two',at:5,kind:'once'});
 apply(room,{op:'decorate',id:once,mark:shared},'one','two',6);
 assert.equal(room.letters[1].decorations,undefined);
});
test('only known packs and opaque asset handles resolve, with a plain preview for notifications',()=>{
 const v=tokenFor({id:randomUUID(),mime:'video/webm'});
 assert(v.startsWith('v:')&&customStamp.test(v));
 assert(isSticker('p:kiss'));
 for(const key of ['__proto__','p:fake','constructor','v:../','s:https://example.org'])assert.equal(isSticker(key),false);
 assert.equal(preview({kind:'sticker',by:'a',text:v,id:randomUUID(),at:1,sticker:v}),'Sticker');
});
