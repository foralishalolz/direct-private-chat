
import {readdir,readFile,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {createHash} from "node:crypto";
async function files(dir){const entries=await readdir(dir,{withFileTypes:true});const result=[];for(const e of entries){const p=join(dir,e.name);if(e.isDirectory())result.push(...await files(p));else result.push(p);}return result;}
// Generate all home-screen sizes from the same vector as the browser icon.
const sharp=(await import("sharp")).default;
for(const [name,size] of [["apple-touch-icon",180],["icon-192",192],["icon-512",512]])await sharp("public/icon.svg",{density:300}).resize(size,size).png().toFile("out/"+name+".png");
const home=await readFile("out/index.html","utf8");
for(const route of ["","together/","login/","admin/"]){
 const html=await readFile("out/"+route+"index.html","utf8");
 const links=Array.from(html.matchAll(/href="(\/_next\/static\/css\/[^"?]+\.css)/g),m=>m[1]);
 if(!links.length)throw Error("Missing CSS on /"+route);
 const css=(await Promise.all(links.map(url=>readFile("out"+url,"utf8")))).join("");
 if(!css.includes(".gx-art")||!css.includes(".auth-screen"))throw Error("Missing BitchAt theme on /"+route);
}
const assets=(await files("out")).filter(x=>x.endsWith(".js")&&x.includes("_next/static")||x.endsWith(".css")||x==="out/index.html"||x==="out/login/index.html"||(x==="out/icon.svg"||x.endsWith(".png")&&x.startsWith("out/")&&!x.includes("_next"))||x==="out/manifest.webmanifest");
const hash=createHash("sha256");for(const path of assets)hash.update(await readFile(path));const version=hash.digest("hex").slice(0,14);
const urls=assets.map(p=>"/"+p.slice(4));
// Warm only entry scripts. On-demand game, 3D, emoji and staff modules cache on first use.
const shell=urls.filter(p=>!p.endsWith(".js")||home.includes(p));
await writeFile("out/sw.js","const VERSION="+JSON.stringify("bitchat-shell-"+version)+";\nconst ASSETS="+JSON.stringify(urls)+";\nconst SHELL="+JSON.stringify(shell)+";\n"+await readFile("public/sw-template.js","utf8"));
await writeFile("out/build-info.json",JSON.stringify({version,built:new Date().toISOString()}));
