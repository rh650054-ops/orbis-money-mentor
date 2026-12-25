/* The art of the Saturday war: the street that runs under the cars (beach on one side, city on the other) and the
   car seen from above, in the clan's color, with the crest on the roof. Drawn for VANT, approved by Rick on 24/12.
   Every part comes from fixed lists; nothing a person typed becomes markup. */
import { CORES } from "./brasao-arte";
import { desenharBrasao } from "./brasao";
import type { Brasao } from "../types";

type N = number | string;
export const LARG = 360, ALT = 600, BEIRA = 50, FAIXA = (LARG - 2 * BEIRA) / 5;
const CENARIO = (() => {const rr=(x: N,y: N,w: N,h: N,r: N,f: string,e='')=>`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${f}" ${e}/>`,ci=(x: N,y: N,r: N,f: string,e='')=>`<circle cx="${x}" cy="${y}" r="${r}" fill="${f}" ${e}/>`,pa=(d: string,f: string,e='')=>`<path d="${d}" fill="${f}" ${e}/>`,li=(d: string,s: string,w: N,e='')=>`<path d="${d}" fill="none" stroke="${s}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" ${e}/>`;
 const onda=(x: number,a: number,per: number,desl=0)=>'M'+[...Array(61)].map((_,i)=>`${(x+a*Math.sin((i*10+desl)/per*2*Math.PI)).toFixed(1)} ${i*10}`).join('L');
 const sol=(x: number,y: number,r: number,a: string,b: string)=>`<ellipse cx="${x+4}" cy="${y+6}" rx="${r}" ry="${r}" fill="#000" opacity=".22"/>`+[...Array(8)].map((_,k)=>{const g=k*Math.PI/4,h=g+Math.PI/4;return pa(`M${x} ${y}L${(x+r*Math.cos(g)).toFixed(1)} ${(y+r*Math.sin(g)).toFixed(1)} ${(x+r*Math.cos(h)).toFixed(1)} ${(y+r*Math.sin(h)).toFixed(1)}Z`,k%2?a:b)}).join('')+ci(x,y,1.8,'#fff');
 const palma=(x: number,y: number,s: number)=>`<g transform="translate(${x+5} ${y+9}) scale(${s})" opacity=".24">${[...Array(7)].map((_,k)=>`<path d="M0 0Q9-7 21 0 10 5 0 0Z" fill="#000" transform="rotate(${k*51.4+10})"/>`).join('')}</g><g transform="translate(${x} ${y}) scale(${s})">${[...Array(7)].map((_,k)=>`<g transform="rotate(${k*51.4+10})"><path d="M0 0Q9-8 22 0 10 6 0 0Z" fill="${k%2?'#2E9E4F':'#23853F'}" stroke="#14572A" stroke-width=".9"/><path d="M2 0Q10-3 19 0" fill="none" stroke="#7BD389" stroke-width="1"/></g>`).join('')}${ci(-2,1,2.6,'#8A5A2B')}${ci(2,-1.5,2.4,'#A86F38')}${ci(1.5,2.5,2.2,'#8A5A2B')}</g>`;
 const arv=(x: number,y: number,r: number,c='#3AA655')=>ci(x+4,y+6,r,'#000','opacity=".24"')+ci(x,y,r,'#1F7A3C')+ci(x-r*.12,y-r*.15,r*.82,c)+ci(x-r*.35,y-r*.4,r*.36,'#86DB8E','opacity=".8"')+ci(x+r*.35,y+r*.2,r*.22,'#1F7A3C','opacity=".6"');
 const gente=(x: number,y: number,camisa: string,pele: string,g=0,isopor=0)=>`<g transform="translate(${x} ${y}) rotate(${g})">${`<ellipse cx="1.5" cy="2.5" rx="6" ry="4" fill="#000" opacity=".25"/>`}<ellipse rx="5.5" ry="3.2" fill="${camisa}" stroke="#17120C" stroke-width=".7"/>${isopor?rr(-4.5,-8.5,9,6,1.2,'#fff','stroke="#17120C" stroke-width=".7"')+rr(-4.5,-8.5,9,2,1,'#FFC93C'):''}${ci(0,0,2.7,pele,'stroke="#17120C" stroke-width=".6"')}<path d="M-2.7 0a2.7 2.7 0 0 1 5.4 0Z" fill="#2B1B10"/></g>`;
 /* prédio: sombra na rua, parede virada pra avenida e telhado com detalhe */
 const pred=(y: number,h: number,teto: string,parede: string,ex: string)=>pa(`M326 ${y}L318 ${y+9}V${y+h+7}L326 ${y+h}Z`,'#000','opacity=".18"')+rr(326,y,8,h,1,parede)+[...Array(Math.floor(h/11))].map((_,k)=>rr(328,y+4+k*11,4,6,.8,k%3?'#BFE6F5':'#FFE08A')).join('')+rr(334,y,30,h,1,teto)+rr(334,y,30,h,1,'none','stroke="#000" stroke-opacity=".28" stroke-width="1.5"')+rr(337,y+3,30,h-6,1,'none','stroke="#fff" stroke-opacity=".35" stroke-width="1.2"')+ex;
 const toldo=(y: number,h: number,a: string,b: string)=>rr(314,y+3,14,h,1,'#000','opacity=".2"')+[...Array(Math.round(h/6))].map((_,k)=>rr(315,y+k*6,13,6,0,k%2?a:b)).join('')+[...Array(Math.round(h/6))].map((_,k)=>ci(315,y+k*6+3,3,k%2?a:b)).join('');
 const caixa=(x: number,y: number)=>ci(x+2,y+3,6.5,'#000','opacity=".25"')+ci(x,y,6.5,'#1F6FC2')+ci(x,y,4.5,'#4A9BE8')+ci(x-1.5,y-1.5,1.4,'#fff','opacity=".8"');
 const ar=(x: number,y: number)=>rr(x+1,y+2,9,8,1,'#000','opacity=".25"')+rr(x,y,9,8,1,'#E8ECEF')+ci(x+4.5,y+4,2.6,'#8C96A3')+li(`M${x+2.5} ${y+4}h4M${x+4.5} ${y+2}v4`,'#E8ECEF',.8);
 const poste=(x: number,y: number,e: number)=>li(`M${x} ${y+3}h${e*17}`,'#000',2.4,'opacity=".25"')+li(`M${x} ${y}h${e*17}`,'#4B515E',2.4)+ci(x,y,2.8,'#2C3038')+rr(x+e*17-4,y-2.5,8,5,2,'#FFF3C4','stroke="#4B515E" stroke-width="1"');
 const semaf=(x: number,y: number,e: number)=>li(`M${x} ${y}h${e*20}`,'#2C3038',3)+ci(x,y,3.2,'#2C3038')+rr(x+e*20-10,y-5,20,10,3,'#FFC93C','stroke="#17120C" stroke-width="1.5"')+ci(x+e*20-5.5,y,2.3,'#5a2a2a')+ci(x+e*20,y,2.3,'#6a5410')+ci(x+e*20+5.5,y,2.5,'#4BEA9A');
 const seta=(x: number,y: number)=>pa(`M${x} ${y}l8 13h-5v24h-6v-24h-5Z`,'#fff','opacity=".5"');
 let o='';
 /* mar, areia e calçadão */
 o+=rr(0,0,26,ALT,0,'#1691BC')+pa(onda(9,2.5,75)+`L0 ${ALT}V0Z`,'#0F7BA6')+pa(onda(17,3,60)+`L40 ${ALT}V0Z`,'#F4DBA2')+li(onda(17,3,60),'#fff',2.6,'opacity=".95"')+li(onda(12.5,3,60,8),'#BDEBF5',1.5,'opacity=".8"')+li(onda(20.5,3,60,4),'#DDBB78',1.6,'opacity=".7"');
 for(let k=0;k<70;k++)o+=ci((22+((k*37)%130)/10).toFixed(1),(k*83.7%ALT).toFixed(1),.7,k%3?'#D9B871':'#fff');
 o+=rr(35,0,11,ALT,0,'#F7F2E6');for(let y=0;y<ALT;y+=20)o+=pa(`M35 ${y}Q40.5 ${y+7} 46 ${y}V${y+8}Q40.5 ${y+15} 35 ${y+8}Z`,'#2A2C33');
 /* calçada da cidade */
 o+=rr(314,0,46,ALT,0,'#CFC6B4');for(let y=0;y<ALT;y+=12)o+=li(`M314 ${y}H326`,'#A79D89',.8);o+=li(`M320 0V${ALT}`,'#A79D89',.8);
 /* asfalto */
 o+=rr(BEIRA,0,LARG-2*BEIRA,ALT,0,'#4A4E5B');for(let k=0;k<90;k++)o+=ci((54+(k*61.3)%252).toFixed(1),(k*47.9%ALT).toFixed(1),.9,k%2?'#5B606E':'#3D414C');
 for(let f=1;f<5;f++)for(let y=6;y<ALT;y+=50)if(y<240||y>310)o+=rr((BEIRA+f*FAIXA-1.7).toFixed(1),y,3.4,27,1.5,'#F4F1E8','opacity=".85"');
 o+=li(`M${BEIRA+4} 0V${ALT}M${LARG-BEIRA-4} 0V${ALT}`,'#FFC93C',1.8,'opacity=".85"');
 for(let y=0;y<ALT;y+=20)o+=rr(46,y,4,10,0,'#E63B4E')+rr(46,y+10,4,10,0,'#fff')+rr(310,y,4,10,0,'#E63B4E')+rr(310,y+10,4,10,0,'#fff');
 o+=li('M90 420C94 460 86 500 92 548M100 420C104 460 96 500 102 548','#2B2E37',4,'opacity=".45"')+li('M238 40C232 80 244 110 238 150M248 40C242 80 254 110 248 150','#2B2E37',4,'opacity=".45"');
 o+=seta(76,60)+seta(284,60)+seta(128,500)+seta(232,500);
 for(const [x,y] of [[154,190],[206,452]] as [number,number][])o+=ci(x,y,7.5,'#2F323B')+ci(x,y,5.8,'#6B7080')+li(`M${x-3.5} ${y-2}h7M${x-3.5} ${y+2}h7`,'#2F323B',1.2);
 o+=pa('M262 430l6 5-3 8 8 7','none','stroke="#30333C" stroke-width="1.4"')+pa('M120 96l-5 7 6 6-4 9','none','stroke="#30333C" stroke-width="1.4"');
 o+=`<text x="180" y="410" text-anchor="middle" font-family="Inter,Arial,sans-serif" font-size="58" font-weight="900" font-style="italic" letter-spacing="3" fill="#FFC93C" opacity=".5">VANT</text>`;
 /* faixa de pedestre */
 for(let x=BEIRA+8;x<304;x+=15.3)o+=rr(x.toFixed(1),272,8.5,34,1,'#fff','opacity=".92"');o+=rr(BEIRA+5,314,250,4.5,0,'#fff','opacity=".9"');
 /* praia: guarda-sóis, cangas, barcos, coqueiros */
 const canga=(x: number,y: number,a: string,b: string,g: number)=>`<g transform="rotate(${g} ${x} ${y})">${rr(x-4,y-7,8,14,1,a)}${rr(x-4,y-3,8,2,0,b)}${rr(x-4,y+2,8,2,0,b)}</g>`;
 o+=canga(28,62,'#F2466F','#fff',12)+sol(27,42,9.5,'#EE4156','#fff')+canga(29,150,'#3E9BEF','#FFE08A',-10)+sol(26,128,9,'#FFC93C','#1557A6')+sol(28,214,9.5,'#38C983','#fff')+canga(27,238,'#FF9F1C','#fff',8)+sol(27,352,9.5,'#FF8FB8','#fff')+canga(29,374,'#8B52E8','#fff',-14)+sol(26,446,9,'#EE4156','#FFE08A')+sol(28,536,9.5,'#3E9BEF','#fff')+canga(27,560,'#38C983','#fff',10);
 o+=`<g transform="translate(6 180)">${pa('M-6-12Q6-14 6 0 6 14-6 12Z','#8A4B22','stroke="#4A2610" stroke-width="1.2"')}${pa('M-5-9L10 0-5 8Z','#fff','stroke="#C9D3DC" stroke-width=".8"')}</g><g transform="translate(5 486)">${pa('M-3-16Q6-8 5 6L3 14H-5V-16Z','#fff','stroke="#7C8B99" stroke-width="1"')}${rr(-3,-4,6,10,1.5,'#EE4156')}${li('M-6 18q4 6 10 1M-6 24q5 6 12 1','#E3F7FC',1.5)}</g>`+li('M3 300q3-3 6 0t6 0M2 90q3-3 6 0M4 400q3-3 6 0t5 0','#BDEBF5',1.5);
 o+=palma(40,92,.95)+palma(39,268,1.05)+palma(41,404,.9)+palma(40,502,1);
 o+=gente(41,34,'#38C983','#C98A5B',80)+gente(40,160,'#fff','#8A5A3A',-90)+gente(41,322,'#FFC93C','#A86F43',90,1)+gente(40,455,'#EE4156','#E0A878',85);
 o+=poste(44,214,1)+poste(44,574,1)+semaf(43,296,1);
 /* cidade */
 o+=pred(4,64,'#D8743C','#F3E3C8',caixa(350,20)+ar(341,46)+ar(353,46))+toldo(14,42,'#EE4156','#fff');
 o+=pred(74,58,'#3FA7A0','#E9F4EF',rr(341,84,18,30,3,'#1B6F9E')+rr(342.5,85.5,15,27,2,'#5CD3F0')+li('M345 92q3-2 6 0t5 0M345 102q3-2 6 0','#D7F6FF',1.2)+canga(346,122,'#FFC93C','#fff',80));
 o+=rr(326,138,38,58,2,'#6DBB5C')+rr(326,138,38,58,2,'none','stroke="#4C9440" stroke-width="2"')+pa('M326 166H364','none','stroke="#E9DDBF" stroke-width="7"')+arv(341,152,9.5)+arv(356,182,10.5,'#4DB867')+arv(338,186,7,'#F28FB5')+ci(354,154,6,'#B9C3CC')+ci(354,154,4,'#6AD0EE');
 o+=pred(202,62,'#E9C46A','#C96F4A',li('M338 214H362M338 226H362','#7B5B2A',.9)+rr(340,214,5,7,.5,'#fff')+rr(347,214,5,6,.5,'#EE4156')+rr(354,214,5,8,.5,'#3E9BEF')+rr(342,226,5,7,.5,'#38C983')+rr(351,226,6,6,.5,'#fff')+caixa(350,250))+toldo(212,42,'#1557A6','#FFE08A');
 o+=arv(320,284,6.5)+semaf(317,322,-1);
 o+=pred(332,74,'#B9574B','#F6D9B8',ar(341,342)+caixa(350,368)+rr(340,386,20,12,1,'#8E3E35')+li('M340 392H360','#F6D9B8',1))+toldo(344,48,'#38C983','#fff');
 o+=pred(412,52,'#8FA3C7','#DDE6F5',rr(340,420,20,20,1,'#6C82AB')+`<text x="350" y="436" text-anchor="middle" font-family="Inter,Arial,sans-serif" font-size="15" font-weight="900" fill="#fff">H</text>`+ar(343,448));
 o+=rr(326,470,38,54,2,'#6DBB5C')+arv(340,484,9,'#F7B23B')+arv(355,506,11)+arv(337,512,7,'#4DB867')+rr(349,476,12,6,1,'#A86F38','stroke="#6B4220" stroke-width="1"');
 o+=pred(530,64,'#E07A9A','#FCE7EE',caixa(349,546)+ar(341,566)+ar(353,566)+rr(341,581,20,8,1,'#C25B7D'))+toldo(540,42,'#8B52E8','#fff');
 /* na calçada: vendedores, carrinho e pedestres */
 o+=`<g transform="translate(320 150)">${ci(2,4,9,'#000','opacity=".2"')}${rr(-5,-6,10,14,2,'#FFC93C','stroke="#17120C" stroke-width="1"')}${rr(-3.5,-4,7,4,1,'#fff')}</g>`+sol(320,146,8,'#FFC93C','#17120C')+gente(320,168,'#FFC93C','#A86F43',-90)+gente(320,266,'#EE4156','#C98A5B',-80,1)+gente(319,306,'#3E9BEF','#8A5A3A',-95)+gente(320,478,'#fff','#E0A878',90)+gente(320,496,'#8B52E8','#8A5A3A',90)+gente(320,404,'#38C983','#A86F43',10);
 o+=poste(316,72,-1)+poste(316,430,-1);
 for(const [x,y] of [[320,200],[320,462],[320,526]] as [number,number][])o+=rr(x-4,y-4,8,8,1.5,'#8A5A3A')+ci(x,y,3.8,'#3AA655');
 o+=rr(300,0,10,ALT,0,'#000','opacity=".1"');
 return `<svg xmlns="http://www.w3.org/2000/svg" width="720" height="1200" viewBox="0 0 ${LARG} ${ALT}">${o}</svg>`})();
export const FUNDO_RUA = `url("data:image/svg+xml,${encodeURIComponent(CENARIO).replace(/'/g, "%27")}")`;

const mistura = (a: string, b: string, t: number) => "#" + [1, 3, 5].map((i) => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - t) + parseInt(b.slice(i, i + 2), 16) * t).toString(16).padStart(2, "0")).join("");
export function carro(brasao: Brasao, nivel: number, eu: boolean, id: string): string {
 const [a, b] = CORES[brasao.cor] ?? CORES.verde!, cl = mistura(a, '#FFFFFF', .45), es = mistura(b, '#000000', .35), e = desenharBrasao(brasao, id, nivel), w = nivel > 1 ? 58 : 46, h = w * e.proporcao;
 return `<ellipse cx="5" cy="8" rx="27" ry="50" fill="#000" opacity=".34"/>
 <g fill="#121216"><rect x="-27" y="-35" width="10" height="21" rx="3"/><rect x="17" y="-35" width="10" height="21" rx="3"/><rect x="-28" y="15" width="11" height="24" rx="3"/><rect x="17" y="15" width="11" height="24" rx="3"/></g><path d="M-26.5-31v13M26.5-31v13M-27.5 19v16M27.5 19v16" stroke="#6A6E7A" stroke-width="1.4" stroke-dasharray="2 2"/>
 <path d="M-22 30-23-16C-23-36-15-47 0-48 15-47 23-36 23-16L22 30C22 42 18 46 12 47H-12C-18 46-22 42-22 30Z" fill="${a}" stroke="${eu?'#FFC93C':'#15131A'}" stroke-width="${eu?3.2:2.6}"/>
 <path d="M0-47C14-46 21.5-35 21.5-16L20.5 30C20.5 41 17 45 12 45.500H0Z" fill="${b}" opacity=".75"/><path d="M-20.5 28-21.5-15C-21.5-31-16-41-7-45-14-37-17-28-17-14L-16.5 40C-19 38-20.5 34-20.5 28Z" fill="${cl}" opacity=".85"/>
 <path d="M-6-47Q0-49 6-47L5-22H-5Z" fill="#fff"/><path d="M-2-48H2V-22H-2Z" fill="${es}"/><path d="M-13-34Q-11-29-12-25M13-34Q11-29 12-25" stroke="${es}" stroke-width="1.6" fill="none"/>
 <path d="M-25-13l-5-3v6ZM25-13l5-3v6Z" fill="${a}" stroke="#15131A" stroke-width="1.4"/>
 <path d="M-17-20Q0-30 17-20L14-8Q0-14-14-8Z" fill="#16263A" stroke="#15131A" stroke-width="1.2"/><path d="M-13-20Q-6-24 0-24.500L-5-12Q-9-11.5-12-10.500Z" fill="#9FD4F5" opacity=".75"/><path d="M-13 37H13L15 32H-15Z" fill="#16263A"/>
 <path d="M-19-34Q-15-42-9-43L-11-36ZM19-34Q15-42 9-43L11-36Z" fill="#FFF8D8" stroke="#15131A" stroke-width=".8"/><rect x="-19" y="42" width="10" height="4" rx="1.5" fill="#FF3B50"/><rect x="9" y="42" width="10" height="4" rx="1.5" fill="#FF3B50"/>
 <rect x="-25" y="47" width="50" height="7" rx="2.5" fill="${eu?'#FFC93C':es}" stroke="#15131A" stroke-width="1.5"/><path d="M-25 44v13M25 44v13" stroke="#15131A" stroke-width="3" stroke-linecap="round"/><circle cx="-6" cy="56" r="2" fill="#6A6E7A"/><circle cx="6" cy="56" r="2" fill="#6A6E7A"/><svg x="${-w / 2}" y="${(11 - h * .52).toFixed(1)}" width="${w}" height="${h.toFixed(1)}" viewBox="${e.viewBox}">${e.miolo}</svg>`}
