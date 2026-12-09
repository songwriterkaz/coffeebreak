(function(){
const $=s=>document.querySelector(s),G=CBG;
let style='Country',cur=null,timer=null,spoken=0,playing=false,sched=null;
const S=CBA.store;
G.STYLES.forEach(s=>{const b=document.createElement('button');b.className='chip'+(s===style?' on':'');b.textContent=s;b.dataset.s=s;b.type='button';b.onclick=()=>{style=s;document.querySelectorAll('#styles .chip').forEach(x=>x.classList.toggle('on',x.dataset.s===s));S.set('sm_style',s);};$('#styles').appendChild(b);});
G.TEMPOS.forEach(t=>$('#tempo').add(new Option(t,t,false,t==='Medium')));G.MOODS.forEach(m=>$('#mood').add(new Option(m,m)));
Object.keys(G.SAMPLES).forEach(k=>$('#pick').add(new Option(k,k)));
$('#pick').onchange=e=>{const k=e.target.value;if(!k)return;$('#lyrics').value=G.SAMPLES[k];$('#title').value=k.replace(/ \(original\)/,'');if(/Lullaby|Rock a bye|Twinkle/.test(k)){setStyle('Lullaby');}if(/Jingle/.test(k))setStyle('Christmas');};
function setStyle(s){document.querySelector('#styles .chip[data-s="'+s+'"]').click();}
$('#write').onclick=()=>{const t=$('#about').value.trim()||'coffee';$('#lyrics').value=G.writeLyrics(t,style,$('#title').value);if(!$('#title').value)$('#title').value=t.charAt(0).toUpperCase()+t.slice(1);stopAll();render();msg('Lyrics written. Change anything you like, then press Play.');};
function syncSound(){if(!window.CBVocalSound)return;const sel=$('#voice');if(!sel)return;const cur=CBVocalSound.get();if(sel.value!==cur)sel.value=cur;}
if($('#voice')){$('#voice').addEventListener('change',()=>{if(window.CBVocalSound)CBVocalSound.set($('#voice').value);});syncSound();window.addEventListener('cb-vocal-sound',syncSound);}
$('#vnote').textContent=window.CBVoice?'The sung vocal uses the Coffeebreak voice: smoother glides, a little breath and vibrato, in the key of the song.':'The melody plays on its own. The sung voice did not load.';
if(!window.CBVoice){$('#oVoice').checked=false;$('#oVoice').disabled=true;}
function msg(t){$('#msg').textContent=t;}
function project(){const lyrics=$('#lyrics').value;if(!lyrics.trim()){msg('Type some lyrics, pick some, or tap Write lyrics for me.');return null;}
 return G.build({title:$('#title').value,lyrics,style,mood:$('#mood').value,tempo:$('#tempo').value});}
function render(){const secs=G.parse($('#lyrics').value);const st=$('#stage');st.innerHTML='';let i=0;secs.forEach(s=>{const h=document.createElement('div');h.className='hd';h.textContent=s.name;st.appendChild(h);s.lines.forEach(l=>{const d=document.createElement('div');d.className='ln';d.dataset.i=i++;d.textContent=l;st.appendChild(d);});});}
$('#lyrics').addEventListener('input',()=>{if(!playing)render();});
let vocalSrc=null;
function stopAll(){playing=false;clearInterval(timer);if(sched){sched.stop();sched=null;}
 if(vocalSrc){try{vocalSrc.stop()}catch(e){}vocalSrc=null;}
 document.querySelectorAll('#stage .ln.cur').forEach(x=>x.classList.remove('cur'));$('#prog i').style.width='0';$('#play').textContent='Play my song';}
function vocalScore(p){
 const ss=CBA.stepSec(p);
 const mel=((p.tracks.find(t=>t.name==='Melody')||{}).notes||[]).slice().sort((a,b)=>a.s-b.s);
 const notes=[];
 (p.meta.lines||[]).forEach(L=>{
  const words=String(L.text||'').trim().split(/\s+/).filter(Boolean);
  if(!words.length)return;
  const a=L.bar*16,b=(L.bar+(L.bars||1))*16;
  const mine=mel.filter(n=>n.s>=a-0.01&&n.s<b-0.01);
  words.forEach((w,i)=>{
   const n=mine.length?mine[Math.min(mine.length-1,Math.floor(i*mine.length/words.length))]:null;
   const start=n?n.s*ss:(L.bar*16*ss+i*((L.bars||1)*16*ss/words.length));
   const midi=n?n.m:(60+(((p.meta.key||0)%12)+12)%12);
   const dur=n?Math.max(0.18,n.l*ss*0.9):Math.max(0.18,((L.bars||1)*16*ss/words.length)*0.88);
   notes.push({w:w,text:w,p:midi,t:+start.toFixed(4),d:+dur.toFixed(4)});
  });
 });
 for(let i=0;i<notes.length-1;i++){const gap=notes[i+1].t-notes[i].t;if(gap>0.14)notes[i].d=Math.min(notes[i].d,gap*0.9);}
 const last=notes[notes.length-1];
 return {notes:notes,seconds:last?last.t+last.d+0.35:1};
}
function vocalStyle(){
 let style={};
 if(window.CBVocals&&typeof CBVocals.voiceStyle==='function'){
  const preset=CBVocals.getSelected?CBVocals.getSelected():null;
  style=CBVocals.voiceStyle(preset)||{};
 }
 return style;
}
function singWav(p){
 if(!window.CBVoice||!$('#oVoice').checked)return null;
 const score=vocalScore(p);
 if(!score.notes||score.notes.length<1)return null;
 const wav=CBVoice.sing(score,{seed:11,style:vocalStyle()});
 if(!wav||wav.byteLength<100)throw new Error('The vocal was silent.');
 return wav;
}
function playVocal(ctx,wav,when){
 const copy=wav.slice?wav.slice(0):wav;
 return ctx.decodeAudioData(copy).then(buf=>{
  const src=ctx.createBufferSource(),g=ctx.createGain();
  g.gain.value=1.05;src.buffer=buf;src.connect(g);g.connect(CBA.out.in);src.start(when);vocalSrc=src;
 });
}
function mixVocal(buf,wav){
 const dec=CBVoice.decodeMono(wav);
 const sr=buf.sampleRate,off=Math.floor(0.05*sr),ch=buf.numberOfChannels;
 const ratio=dec.sampleRate/sr;
 for(let i=0;i<dec.samples.length;i++){
  const o=off+Math.floor(i/ratio);
  if(o<0||o>=buf.length)continue;
  const s=dec.samples[i]*0.95;
  for(let c=0;c<ch;c++){
   let y=buf.getChannelData(c)[o]+s;
   const ax=Math.abs(y);
   if(ax>0.89)y=(y<0?-1:1)*(0.89+0.08*Math.tanh((ax-0.89)/0.08));
   buf.getChannelData(c)[o]=y;
  }
 }
}
function arm(p){const q=JSON.parse(JSON.stringify(p));q.tracks.forEach(t=>{
 if(t.name==='Melody'){t.mute=!$('#oMel').checked;if($('#oVoice').checked)t.vol=(t.vol==null?.75:t.vol)*0.42;}
 else{t.mute=!$('#oBack').checked;if($('#oVoice').checked)t.vol=(t.vol==null?.8:t.vol)*0.78;}
});return q;}
function play(){stopAll();const p=project();if(!p)return;cur=p;render();const c=CBA.resume();
 const q=arm(p);
 const t0=c.currentTime+.2;sched=CBA.schedule(c,CBA.out.in,q,t0);playing=true;spoken=0;$('#play').textContent='Playing';
 try{const wav=singWav(p);if(wav)playVocal(c,wav,t0).catch(()=>msg('The vocal could not play with the band.'));}catch(e){msg(e.message||'The vocal could not be sung.');}
 const m=p.meta,ss=CBA.stepSec(p),barSec=ss*16;const lines=document.querySelectorAll('#stage .ln');
 $('#info').textContent=m.style+', '+p.bpm+' beats a minute, key of '+CBA.NN[((m.key%12)+12)%12]+(m.mode==='min'?' minor':' major')+', '+Math.round(p.bars*barSec)+' seconds';
 timer=setInterval(()=>{const now=c.currentTime-t0;$('#prog i').style.width=Math.min(100,Math.max(0,now/(p.bars*barSec)*100))+'%';
  while(spoken<m.lines.length&&now>=m.lines[spoken].bar*barSec-.05){lines.forEach(x=>x.classList.toggle('cur',+x.dataset.i===spoken));const cu=lines[spoken];if(cu&&cu.scrollIntoView)cu.scrollIntoView({block:'nearest'});spoken++;}
  if(now>p.bars*barSec+1.2){stopAll();}},40);}
$('#play').onclick=()=>{if(playing){stopAll();return;}play();};
$('#stop').onclick=stopAll;
$('#wav').onclick=async()=>{const p=project();if(!p)return;msg('Making your WAV file...');try{const q=arm(p);const b=await CBA.render(q);const wav=singWav(p);if(wav)mixVocal(b,wav);CBA.download(CBA.wav(b),(($('#title').value||'song').replace(/[^\w ]+/g,'').trim()||'song')+'.wav');msg(wav?'WAV saved, with the sung vocal.':'WAV saved.');}catch(e){msg(e&&e.message?e.message:'Could not make the WAV file on this device.');}};
$('#share').onclick=async()=>{const t=($('#title').value||'My song')+'\n\n'+$('#lyrics').value+'\n\nMade with Coffeebreak Song Maker';try{if(navigator.share){await navigator.share({title:$('#title').value||'My song',text:t});}else{await navigator.clipboard.writeText(t);msg('Lyrics copied.');}}catch(e){msg('Sharing was cancelled.');}};
/* saved songs */
function songs(){return S.get('cb_songs',[]);}
function drawMine(){const a=songs(),box=$('#mine');box.innerHTML='';if(!a.length){box.innerHTML='<span class="note">Nothing saved yet.</span>';return;}
 a.forEach((s,i)=>{const r=document.createElement('div');r.className='songrow';r.innerHTML='<b></b><button data-a="open">Open</button><button class="dark" data-a="del">Delete</button>';r.querySelector('b').textContent=s.title+' ('+s.style+')';
  r.querySelector('[data-a=open]').onclick=()=>{$('#title').value=s.title;$('#lyrics').value=s.lyrics;$('#mood').value=s.mood;$('#tempo').value=s.tempo;setStyle(s.style);stopAll();render();msg('Opened '+s.title+'.');window.scrollTo(0,0);};
  r.querySelector('[data-a=del]').onclick=()=>{const b=songs();b.splice(i,1);S.set('cb_songs',b);drawMine();};box.appendChild(r);});}
$('#save').onclick=()=>{if(!$('#lyrics').value.trim()){msg('Nothing to save yet.');return;}const a=songs();const t=$('#title').value.trim()||'My song';const o={title:t,lyrics:$('#lyrics').value,style,mood:$('#mood').value,tempo:$('#tempo').value,saved:Date.now()};const k=a.findIndex(x=>x.title===t);if(k>=0)a[k]=o;else a.unshift(o);
 msg(S.set('cb_songs',a)?'Saved on this phone.':'Could not save on this device.');drawMine();};
const st=S.get('sm_style','Country');setStyle(st);drawMine();render();
window.cbSM={build:project};
})();
