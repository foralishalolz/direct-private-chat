export default function GlassArt(){
 return <div aria-hidden="true" className="gx-art">
 <svg viewBox="0 0 560 520" fill="none">
 <defs>
 <radialGradient id="a" cx=".34" cy=".08" r=".94"><stop stopColor="#93eeff"/><stop offset=".28" stopColor="#43b7ff"/><stop offset=".67" stopColor="#147bff"/><stop offset=".9" stopColor="#0655ee"/><stop offset="1" stopColor="#419dff"/></radialGradient>
 <linearGradient id="b" x2=".08" y2="1"><stop stopColor="white"/><stop offset=".28" stopColor="#e1f6ff" stopOpacity=".3"/><stop offset=".65" stopColor="#5ba7ff" stopOpacity=".3"/><stop offset="1" stopColor="#fff" stopOpacity=".8"/></linearGradient>
 <linearGradient id="c" x2=".4" y2=".97"><stop stopColor="white"/><stop offset=".5" stopColor="#f8fdff"/><stop offset=".9" stopColor="#d6ebff"/><stop offset="1" stopColor="#fff"/></linearGradient>
 <radialGradient id="d" cx=".5" cy=".55" r=".6"><stop stopColor="#1776ed" stopOpacity=".58"/><stop offset=".64" stopColor="#c9e7ff" stopOpacity=".92"/><stop offset=".84" stopColor="#fff"/><stop offset="1" stopColor="#a7ceff"/></radialGradient>
 <linearGradient id="e" x2=".2" y2="1"><stop stopColor="#fff"/><stop offset=".46" stopColor="#f4fbff"/><stop offset=".9" stopColor="#c5e4ff"/><stop offset="1" stopColor="white"/></linearGradient>
 <path id="heart" d="M0 65C-12 63-78 14-78-28C-78-72-28-91 0-56C28-91 78-72 78-28C78 14 12 63 0 65Z"/>
 <path id="bubble" d="M-158 144Q-124 116-123 87C-228-10-147-151 1-151C102-151 180-89 180-5C180 82 91 152-23 137Q-45 134-62 128Q-105 153-153 152Q-164 152-158 144Z"/>
 <path id="twinkle" d="M0-30Q3-3 23 0Q3 3 0 30Q-3 3-23 0Q-3-3 0-30"/>
 </defs>
 <g className="gx-ball"><circle cx="85" cy="132" r="23" fill="url(#d)"/><ellipse cx="78" cy="119" rx="7" ry="3" fill="white" transform="rotate(-35 78 119)"/><circle cx="476" cy="226" r="11" fill="url(#d)"/><circle cx="154" cy="421" r="12" fill="url(#d)"/></g>
 <g transform="translate(243 213) rotate(-10)"><use href="#bubble" fill="url(#a)" stroke="url(#b)" strokeWidth="6" className="gx-shadow"/>
 <path d="M-151-57C-113-135 1-165 85-124" stroke="url(#b)" strokeWidth="8" strokeLinecap="round" opacity=".65"/>
 <path d="M65 123Q134 101 159 51" stroke="url(#b)" strokeWidth="5" strokeLinecap="round"/>
 <use href="#heart" fill="url(#c)" stroke="#fff" strokeWidth="3" transform="translate(-2 -5) rotate(5)" className="gx-heart"/></g>
 <g transform="translate(375 344) rotate(11) scale(-.67 .67)"><use href="#bubble" fill="url(#e)" stroke="white" strokeWidth="5" className="gx-shadow"/>
 {[-69,0,69].map(x=><circle key={x} cx={x} cy="-9" r="21" fill="url(#a)"/>)}</g>
 <use href="#twinkle" transform="translate(443 90)" fill="#2d90ff"/><use href="#twinkle" transform="translate(403 55) scale(.45)" fill="#68bdff"/>
 <use href="#twinkle" transform="translate(59 318) scale(.8)" fill="#fff"/>
 <use href="#heart" transform="translate(503 294) rotate(20) scale(.24)" fill="url(#a)"/>
 </svg></div>
}
