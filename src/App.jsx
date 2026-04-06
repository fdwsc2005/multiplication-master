import { useState, useEffect, useRef, useCallback } from "react";
import { createClient } from "@supabase/supabase-js";

const supabase = createClient(
  import.meta.env.VITE_SUPABASE_URL,
  import.meta.env.VITE_SUPABASE_KEY
);

const FontLink = () => (
  <style>{`@import url('https://fonts.googleapis.com/css2?family=Bebas+Neue&family=DM+Sans:wght@400;500;600;700&display=swap');`}</style>
);

const PHASES = [
  { id:0, name:"Foundation", emoji:"🌱", color:"#22c55e", dark:"#052e16", tables:[1,2,10,11], desc:"1s, 2s, 10s, 11s" },
  { id:1, name:"Fives",      emoji:"⭐", color:"#38bdf8", dark:"#0c1a2e", tables:[5],          desc:"5s" },
  { id:2, name:"Squares",    emoji:"🔷", color:"#fb923c", dark:"#1c1008", tables:"sq",         desc:"3×3 → 12×12" },
  { id:3, name:"Mid Range",  emoji:"🚀", color:"#a78bfa", dark:"#12082a", tables:[3,4,6],      desc:"3s, 4s, 6s" },
  { id:4, name:"Masters",    emoji:"🔥", color:"#f43f5e", dark:"#1a0510", tables:[7,8,9,12],   desc:"7s, 8s, 9s, 12s" },
];

const HINTS = {
  9:  "Finger trick: fold down finger N for 9×N — left fingers = tens, right = units!",
  11: "11 × single digit = repeat it: 11×7=77, 11×8=88",
  12: "12×N = (10×N)+(2×N)  →  12×8 = 80+16 = 96",
  5:  "Fives always end in 0 or 5 — count by 5s!",
  sq: "Squares are anchor facts — memorize them cold!",
};

const TIMER_SECS = 8;
const SESSION_LEN = 20;

const SCORE_TABLE = [
  { max:2,  pts:10, label:"⚡ INSTANT",  color:"#4ade80" },
  { max:4,  pts:7,  label:"🔥 FAST",     color:"#a3e635" },
  { max:6,  pts:4,  label:"✅ GOOD",     color:"#facc15" },
  { max:8,  pts:2,  label:"⏱ OK",       color:"#fb923c" },
  { max:99, pts:0,  label:"💀 TOO SLOW", color:"#f87171" },
];

function scoreFor(t) { return SCORE_TABLE.find(s => t < s.max) || SCORE_TABLE[SCORE_TABLE.length-1]; }

function getHint(a, b) {
  if (a===b) return HINTS.sq;
  if (a===9||b===9) return HINTS[9];
  if (a===11||b===11) return HINTS[11];
  if (a===12||b===12) return HINTS[12];
  if (a===5||b===5) return HINTS[5];
  return null;
}

function buildFacts(phase) {
  if (phase.tables==="sq") return [3,4,5,6,7,8,9,10,11,12].map(n=>[n,n]);
  const seen=new Set(), facts=[];
  for (const t of phase.tables)
    for (let n=2;n<=12;n++) {
      if (t===1||t===0||n===1||n===0) continue;
      const [a,b]=[Math.min(t,n),Math.max(t,n)];
      const k=`${a}x${b}`;
      if (!seen.has(k)){seen.add(k);facts.push([a,b]);}
    }
  return facts;
}

function pickFact(facts, mastery) {
  const weights = facts.map(([a,b]) => {
    const m = mastery[`${a}x${b}`]||{c:0,w:0};
    return Math.max(1, 2+m.w-m.c*0.5);
  });
  const total = weights.reduce((s,v)=>s+v,0);
  let r = Math.random()*total;
  for (let i=0;i<facts.length;i++){r-=weights[i];if(r<=0)return facts[i];}
  return facts[0];
}

function starCount(key, mastery) {
  const m = mastery[key]||{c:0,w:0};
  if (!m.c) return 0;
  const ratio = m.c/(m.c+m.w);
  if (ratio>=0.9&&m.c>=5) return 3;
  if (ratio>=0.7&&m.c>=3) return 2;
  return 1;
}

function beep(type) {
  try {
    const ctx = new (window.AudioContext||window.webkitAudioContext)();
    const p = (f,s,d,w="sine") => {
      const o=ctx.createOscillator(),g=ctx.createGain();
      o.type=w; o.frequency.value=f;
      o.connect(g); g.connect(ctx.destination);
      g.gain.setValueAtTime(0.18,ctx.currentTime+s);
      g.gain.exponentialRampToValueAtTime(0.001,ctx.currentTime+s+d);
      o.start(ctx.currentTime+s); o.stop(ctx.currentTime+s+d);
    };
    if (type==="correct"){p(523,0,.08);p(784,.07,.18);}
    else if (type==="wrong") p(150,0,.35,"sawtooth");
    else if (type==="tick") p(880,0,.05,"square");
    else if (type==="unlock") [523,659,784,1047].forEach((f,i)=>p(f,i*.09,.2));
    else if (type==="end") [784,659,523,392].forEach((f,i)=>p(f,i*.12,.25));
  } catch(e) {}
}

const NUM_KEYS = ["1","2","3","4","5","6","7","8","9","0","⌫"];

async function loadLeaderboard() {
  try {
    const { data } = await supabase
      .from("leaderboard")
      .select("name, score, phase, date")
      .order("score", { ascending: false })
      .limit(20);
    return data || [];
  } catch(e) { return []; }
}
async function submitScore(name, score, phase) {
  try {
    await supabase.from("leaderboard").insert({
      name: name.trim().slice(0,16),
      score,
      phase,
      date: new Date().toLocaleDateString()
    });
  } catch(e) {}
  return loadLeaderboard();
}

function medal(rank) {
  if (rank===0) return { icon:"🥇", color:"#fbbf24" };
  if (rank===1) return { icon:"🥈", color:"#94a3b8" };
  if (rank===2) return { icon:"🥉", color:"#fb923c" };
  return { icon:`#${rank+1}`, color:"#555" };
}

const CSS = `
* { box-sizing:border-box; margin:0; padding:0; -webkit-tap-highlight-color:transparent; }
body { background:#07070f; }
.mmapp { font-family:'DM Sans',sans-serif; background:#07070f; color:#fff; min-height:100vh; display:flex; flex-direction:column; align-items:center; }
.mmwrap { width:100%; max-width:420px; min-height:100vh; display:flex; flex-direction:column; }
.mmscreen { flex:1; display:flex; flex-direction:column; padding:0 16px 20px; }
.timer-track { height:8px; background:#1a1a2e; border-radius:99px; overflow:hidden; }
.timer-fill { height:100%; border-radius:99px; transition:width .12s linear, background .4s; }
.numpad { display:grid; grid-template-columns:repeat(3,1fr); gap:8px; }
.nkey { border:none; border-radius:14px; color:#fff; font-size:24px; font-weight:700; padding:16px 8px; cursor:pointer; font-family:'DM Sans',sans-serif; transition:transform .1s, background .1s; background:#131325; }
.nkey:hover { background:#1c1c38; }
.nkey:active { transform:scale(0.91); background:#22223a; }
.nkey.del { background:#2a1418; font-size:20px; }
.nkey.zero { grid-column:1/3; }
.mmbtn { border:none; border-radius:14px; color:#fff; font-size:16px; font-weight:700; padding:14px 24px; cursor:pointer; font-family:'DM Sans',sans-serif; transition:all .15s; width:100%; }
.mmbtn:active { transform:scale(0.97); }
.mmbtn.primary { background:#2563eb; }
.mmbtn.primary:hover { background:#1d4ed8; }
.mmbtn.primary:disabled { background:#1a1a26; color:#333; cursor:not-allowed; transform:none; }
.mmbtn.ghost { background:#131325; border:1px solid #2a2a4a; }
.mmbtn.ghost:hover { background:#1a1a38; }
.ans-box { border-radius:18px; border:2px solid; display:flex; align-items:center; justify-content:center; font-family:'Bebas Neue',sans-serif; letter-spacing:2px; transition:all .2s; }
@keyframes shake { 0%,100%{transform:translateX(0)} 20%,60%{transform:translateX(-10px)} 40%,80%{transform:translateX(10px)} }
@keyframes pop { 0%{transform:scale(1)} 40%{transform:scale(1.15)} 100%{transform:scale(1)} }
@keyframes slideUp { from{opacity:0;transform:translateY(10px)} to{opacity:1;transform:translateY(0)} }
@keyframes pulse { 0%,100%{opacity:1} 50%{opacity:.4} }
.shakeit { animation:shake .35s ease; }
.popit { animation:pop .28s ease; }
.slideup { animation:slideUp .2s ease; }
.pulse { animation:pulse .7s infinite; }
.name-input { background:#131325; border:2px solid #2a2a4a; border-radius:14px; color:#fff; font-size:22px; font-weight:700; text-align:center; padding:14px; width:100%; font-family:'DM Sans',sans-serif; outline:none; }
.name-input:focus { border-color:#4f46e5; background:#15152e; }
.name-input::placeholder { color:#555; }
.phase-card { background:#0f0f1e; border-radius:16px; padding:14px; border:1px solid #1e1e3a; cursor:pointer; transition:all .15s; margin-bottom:8px; }
.phase-card:hover:not(.locked) { background:#131328; border-color:#2e2e5a; transform:translateY(-1px); }
.phase-card.locked { opacity:0.35; cursor:not-allowed; }
.lb-row { display:flex; align-items:center; gap:10px; padding:10px 14px; border-radius:12px; margin-bottom:6px; background:#0f0f1e; border:1px solid #1e1e3a; }
.lb-row.me { border-color:#4f46e5; background:#10102a; }
.prog-bg { background:#1a1a2e; border-radius:99px; height:5px; overflow:hidden; }
.prog-fill { height:100%; border-radius:99px; transition:width .5s; }
`;

export default function App() {
  const [screen, setScreen]   = useState("loading");
  const [playerName, setName] = useState("");
  const [nameInput, setNameInput] = useState("");
  const [mastery, setMastery] = useState({});
  const [unlocked, setUnlocked] = useState(0);
  const [xp, setXp] = useState(0);

  const [phaseIdx, setPhaseIdx] = useState(0);
  const [fact, setFact]         = useState(null);
  const [answer, setAnswer]     = useState("");
  const [startMs, setStartMs]   = useState(0);
  const [result, setResult]     = useState(null);
  const [streak, setStreak]     = useState(0);
  const [qNum, setQNum]         = useState(0);
  const [sessionScore, setSessionScore] = useState(0);
  const [timeLeft, setTimeLeft] = useState(TIMER_SECS);
  const [timerActive, setTimerActive] = useState(false);
  const [history, setHistory]   = useState([]);
  const [ansAnim, setAnsAnim]   = useState("");

  const [lb, setLb]             = useState([]);
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted]   = useState(false);
  const [myRank, setMyRank]     = useState(null);

  const timerRef   = useRef(null);
  const nextRef    = useRef(null);
  const phaseRef   = useRef(0);
  const masteryRef = useRef({});
  const streakRef  = useRef(0);
  const scoreRef   = useRef(0);
  const qNumRef    = useRef(0);
  const resultRef  = useRef(null);
  const factRef    = useRef(null);

  phaseRef.current  = phaseIdx;
  masteryRef.current= mastery;
  streakRef.current = streak;
  scoreRef.current  = sessionScore;
  qNumRef.current   = qNum;
  resultRef.current = result;
  factRef.current   = fact;

  useEffect(()=>{
    (async()=>{
      try {
        const raw = localStorage.getItem("mmv4");
        if (raw) {
          const d = JSON.parse(raw);
          setMastery(d.mastery||{});
          setUnlocked(d.unlocked||0);
          setXp(d.xp||0);
          if (d.name) { setName(d.name); setScreen("home"); return; }
        }
      } catch(e) {}
      setScreen("name");
    })();
  },[]);

  const saveData = useCallback((m,u,x,n)=>{
    try { localStorage.setItem("mmv4", JSON.stringify({mastery:m,unlocked:u,xp:x,name:n})); } catch(e) {}
  },[]);

  useEffect(()=>{
    if (!timerActive) return;
    timerRef.current = setInterval(()=>{
      setTimeLeft(t=>{
        const n = Math.round((t - 0.1)*10)/10;
        if (n<=2&&n>1.9) beep("tick");
        if (n<=0) {
          clearInterval(timerRef.current);
          setTimerActive(false);
          if (!resultRef.current && factRef.current) {
            const [a,b]=factRef.current;
            resolveAnswer(a,b,null,TIMER_SECS+1);
          }
          return 0;
        }
        return n;
      });
    },100);
    return ()=>clearInterval(timerRef.current);
  },[timerActive]);

  useEffect(()=>{
    const h = e=>{
      if (screen!=="play"||resultRef.current) return;
      if (e.key>="0"&&e.key<="9") pressNum(e.key);
      else if (e.key==="Backspace") pressNum("⌫");
      else if (e.key==="Enter") submitAnswer();
    };
    window.addEventListener("keydown",h);
    return ()=>window.removeEventListener("keydown",h);
  });

  function spawnFact(idx, m) {
    clearTimeout(nextRef.current);
    clearInterval(timerRef.current);
    const facts = buildFacts(PHASES[idx]);
    const f = pickFact(facts, m);
    factRef.current = f;
    setFact(f);
    setAnswer("");
    setResult(null);
    resultRef.current = null;
    setAnsAnim("");
    setTimeLeft(TIMER_SECS);
    setTimerActive(true);
    setStartMs(Date.now());
  }

  function startPhase(idx) {
    setPhaseIdx(idx);
    phaseRef.current = idx;
    setStreak(0); streakRef.current = 0;
    setQNum(0); qNumRef.current = 0;
    setSessionScore(0); scoreRef.current = 0;
    setHistory([]);
    setSubmitted(false);
    setMyRank(null);
    setScreen("play");
    spawnFact(idx, mastery);
  }

  function pressNum(n) {
    if (resultRef.current) return;
    if (n==="⌫") { setAnswer(a=>a.slice(0,-1)); return; }
    setAnswer(a=>a.length<4?a+n:a);
  }

  function submitAnswer() {
    if (!factRef.current||resultRef.current) return;
    setAnswer(cur=>{
      if (!cur) return cur;
      const [a,b] = factRef.current;
      const val = parseInt(cur);
      const t = Math.min((Date.now()-startMs)/1000, TIMER_SECS+1);
      clearInterval(timerRef.current);
      setTimerActive(false);
      resolveAnswer(a,b,val,t);
      return cur;
    });
  }

  function resolveAnswer(a, b, val, t) {
    const correct = val!==null && val===a*b;
    const timedOut = val===null||t>TIMER_SECS;
    const sc = scoreFor(t);
    const curStreak = streakRef.current;
    const pts = correct ? sc.pts + (curStreak>=4?3:0) : 0;
    const key = `${a}x${b}`;
    const prev = masteryRef.current[key]||{c:0,w:0};
    const newM = {...masteryRef.current,[key]:{c:prev.c+(correct?1:0),w:prev.w+(correct?0:1)}};
    const newStreak = correct ? curStreak+1 : 0;
    const newScore  = scoreRef.current + pts;
    const newQNum   = qNumRef.current + 1;
    const newXp     = xp + (correct?1:0);

    masteryRef.current = newM;
    streakRef.current  = newStreak;
    scoreRef.current   = newScore;
    qNumRef.current    = newQNum;

    setMastery(newM);
    setStreak(newStreak);
    setSessionScore(newScore);
    setQNum(newQNum);
    setXp(newXp);
    setAnsAnim(correct?"popit":"shakeit");
    beep(correct?"correct":"wrong");

    let newU = unlocked;
    let unlockMsg = false;
    if (phaseRef.current===unlocked&&unlocked<PHASES.length-1) {
      const facts = buildFacts(PHASES[phaseRef.current]);
      const mc = facts.filter(([fa,fb])=>starCount(`${fa}x${fb}`,newM)>=1).length;
      if (mc>=Math.ceil(facts.length*0.65)){newU=unlocked+1;setUnlocked(newU);unlockMsg=true;beep("unlock");}
    }

    const rec = {a,b,val,correct,timedOut,t,pts,sc,hint:getHint(a,b)};
    setHistory(h=>[...h,rec]);
    const res = {...rec,newStreak,unlockMsg,nextPhase:PHASES[newU]};
    resultRef.current = res;
    setResult(res);
    saveData(newM,newU,newXp,playerName);

    if (newQNum>=SESSION_LEN) {
      nextRef.current = setTimeout(()=>{ beep("end"); setScreen("done"); }, correct?1600:2400);
    } else {
      nextRef.current = setTimeout(()=>spawnFact(phaseRef.current,newM), correct?1300:2400);
    }
  }

  async function handleSubmitScore() {
    if (submitted||submitting||!playerName) return;
    setSubmitting(true);
    const entries = await submitScore(playerName, sessionScore, PHASES[phaseIdx].name);
    setLb(entries);
    const rank = entries.findIndex(e=>e.name===playerName&&e.score===sessionScore);
    setMyRank(rank);
    setSubmitted(true);
    setSubmitting(false);
  }

  async function viewLeaderboard() {
    const entries = await loadLeaderboard();
    setLb(entries);
    setScreen("lb");
  }

  const timerPct = timeLeft/TIMER_SECS;
  const timerColor = timerPct>0.5?"#22c55e":timerPct>0.25?"#facc15":timerPct>0.1?"#f97316":"#ef4444";
  const level = Math.floor(xp/100)+1;

  /* NAME */
  if (screen==="name") return (
    <div className="mmapp"><FontLink/><style>{CSS}</style>
      <div className="mmwrap" style={{justifyContent:"center"}}>
        <div className="mmscreen" style={{justifyContent:"center",padding:"0 24px",gap:24}}>
          <div style={{textAlign:"center"}}>
            <div style={{fontSize:60,marginBottom:12}}>🧮</div>
            <h1 style={{fontFamily:"'Bebas Neue',sans-serif",fontSize:46,letterSpacing:2,lineHeight:1.1}}>
              Multiplication<br/><span style={{color:"#facc15"}}>Master</span>
            </h1>
            <p style={{color:"#888",fontSize:14,marginTop:8}}>Enter your name to get on the leaderboard</p>
          </div>
          <input className="name-input" placeholder="Your name" value={nameInput} maxLength={16}
            onChange={e=>setNameInput(e.target.value)}
            onKeyDown={e=>{if(e.key==="Enter"&&nameInput.trim()){const n=nameInput.trim();setName(n);setScreen("home");saveData(mastery,unlocked,xp,n);}}}
            autoFocus
          />
          <button className="mmbtn primary" style={{fontSize:18}} disabled={!nameInput.trim()}
            onClick={()=>{const n=nameInput.trim();setName(n);setScreen("home");saveData(mastery,unlocked,xp,n);}}>
            Let's Go →
          </button>
        </div>
      </div>
    </div>
  );

  /* LOADING */
  if (screen==="loading") return (
    <div className="mmapp"><FontLink/><style>{CSS}</style>
      <div className="mmwrap" style={{justifyContent:"center",alignItems:"center"}}>
        <div style={{fontSize:48}} className="pulse">🧮</div>
      </div>
    </div>
  );

  /* HOME */
  if (screen==="home") return (
    <div className="mmapp"><FontLink/><style>{CSS}</style>
      <div className="mmwrap">
        <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",padding:"16px 16px 8px"}}>
          <div>
            <p style={{color:"#555",fontSize:12}}>Welcome back,</p>
            <p style={{fontWeight:700,fontSize:17}}>{playerName}</p>
          </div>
          <div style={{textAlign:"right"}}>
            <p style={{fontFamily:"'Bebas Neue',sans-serif",fontSize:24,letterSpacing:1,color:"#facc15",lineHeight:1}}>LVL {level}</p>
            <div className="prog-bg" style={{width:80,marginTop:4}}>
              <div className="prog-fill" style={{width:`${xp%100}%`,background:"#facc15"}}/>
            </div>
          </div>
        </div>
        <div className="mmscreen" style={{paddingTop:4}}>
          <div style={{textAlign:"center",marginBottom:18}}>
            <h1 style={{fontFamily:"'Bebas Neue',sans-serif",fontSize:40,letterSpacing:2,lineHeight:1}}>
              Choose a Phase
            </h1>
            <p style={{color:"#333",fontSize:12,marginTop:4}}>20 questions · 8-second timer · spaced repetition</p>
          </div>
          {PHASES.map((ph,i)=>{
            const locked=i>unlocked;
            const facts=buildFacts(ph);
            const mc=facts.filter(([a,b])=>starCount(`${a}x${b}`,mastery)>=1).length;
            const pct=facts.length?mc/facts.length:0;
            return (
              <div key={i} className={`phase-card${locked?" locked":""}`} onClick={()=>!locked&&startPhase(i)}>
                <div style={{display:"flex",alignItems:"center",gap:12}}>
                  <div style={{width:48,height:48,borderRadius:12,background:locked?"#1a1a2e":ph.dark,display:"flex",alignItems:"center",justifyContent:"center",fontSize:24,flexShrink:0,border:`1px solid ${locked?"#1e1e3a":ph.color+"44"}`}}>
                    {locked?"🔒":ph.emoji}
                  </div>
                  <div style={{flex:1,minWidth:0}}>
                    <div style={{display:"flex",justifyContent:"space-between",alignItems:"baseline",marginBottom:2}}>
                      <span style={{fontWeight:700,fontSize:15}}>{ph.name}</span>
                      <span style={{fontSize:11,color:"#444"}}>{ph.desc}</span>
                    </div>
                    <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:5}}>
                      <span style={{fontSize:12,color:"#444"}}>{mc}/{facts.length} mastered</span>
                      {!locked&&<span style={{fontSize:11,color:ph.color,fontWeight:700}}>{Math.round(pct*100)}%</span>}
                    </div>
                    <div className="prog-bg"><div className="prog-fill" style={{width:`${Math.round(pct*100)}%`,background:ph.color}}/></div>
                  </div>
                </div>
              </div>
            );
          })}
          <div style={{display:"flex",gap:8,marginTop:8}}>
            <button className="mmbtn ghost" style={{fontSize:14,padding:"11px 0"}} onClick={viewLeaderboard}>🏆 Leaderboard</button>
            <button className="mmbtn ghost" style={{fontSize:14,padding:"11px 14px",width:"auto",flexShrink:0}} onClick={()=>setScreen("name")}>✏️</button>
          </div>
        </div>
      </div>
    </div>
  );

  /* LEADERBOARD */
  if (screen==="lb") return (
    <div className="mmapp"><FontLink/><style>{CSS}</style>
      <div className="mmwrap">
        <div style={{display:"flex",alignItems:"center",gap:12,padding:"16px 16px 8px"}}>
          <button className="mmbtn ghost" style={{width:"auto",padding:"8px 14px",fontSize:13}} onClick={()=>setScreen("home")}>← Back</button>
          <h2 style={{fontFamily:"'Bebas Neue',sans-serif",fontSize:28,letterSpacing:2}}>🏆 Leaderboard</h2>
        </div>
        <div className="mmscreen" style={{paddingTop:8}}>
          <p style={{color:"#2a2a4a",fontSize:11,marginBottom:12,textAlign:"center"}}>Shared scores — top 20 all time</p>
          {lb.length===0
            ? <p style={{color:"#444",textAlign:"center",marginTop:40}}>No scores yet — be the first!</p>
            : lb.slice(0,10).map((e,i)=>{
                const m=medal(i);
                const isMe=e.name===playerName;
                return (
                  <div key={i} className={`lb-row${isMe?" me":""}`}>
                    <div style={{width:32,textAlign:"center",fontSize:typeof m.icon==="string"&&m.icon.startsWith("#")?13:22,fontWeight:700,color:m.color,flexShrink:0}}>
                      {m.icon}
                    </div>
                    <div style={{flex:1}}>
                      <div style={{fontWeight:700,fontSize:14}}>{e.name}{isMe&&<span style={{color:"#818cf8",fontSize:11,marginLeft:6}}>YOU</span>}</div>
                      <div style={{fontSize:11,color:"#444"}}>{e.phase} · {e.date}</div>
                    </div>
                    <div style={{fontFamily:"'Bebas Neue',sans-serif",fontSize:28,color:i===0?"#fbbf24":i===1?"#94a3b8":i===2?"#fb923c":"#fff",letterSpacing:1}}>
                      {e.score}
                    </div>
                  </div>
                );
              })
          }
        </div>
      </div>
    </div>
  );

  /* DONE */
  if (screen==="done") {
    const correct  = history.filter(h=>h.correct).length;
    const accuracy = Math.round(correct/Math.max(1,history.length)*100);
    const avgTime  = (history.reduce((s,h)=>s+Math.min(h.t,TIMER_SECS),0)/Math.max(1,history.length)).toFixed(1);
    const ph2      = PHASES[phaseIdx];
    const grade    = sessionScore>=140?"S":sessionScore>=100?"A":sessionScore>=60?"B":sessionScore>=30?"C":"D";
    const gradeColor= grade==="S"?"#fbbf24":grade==="A"?"#4ade80":grade==="B"?"#38bdf8":grade==="C"?"#fb923c":"#f87171";
    return (
      <div className="mmapp"><FontLink/><style>{CSS}</style>
        <div className="mmwrap">
          <div className="mmscreen" style={{justifyContent:"center",gap:16,paddingTop:20}}>
            <div style={{textAlign:"center"}}>
              <div style={{fontFamily:"'Bebas Neue',sans-serif",fontSize:96,color:gradeColor,lineHeight:1}}>{grade}</div>
              <div style={{fontFamily:"'Bebas Neue',sans-serif",fontSize:56,color:"#facc15",letterSpacing:2,lineHeight:1}}>{sessionScore}</div>
              <div style={{color:"#555",fontSize:13,marginTop:4}}>{ph2.emoji} {ph2.name} · 20 questions</div>
            </div>
            <div style={{display:"grid",gridTemplateColumns:"1fr 1fr 1fr",gap:8}}>
              {[
                {label:"Correct",   val:`${correct}/20`,  color:"#4ade80"},
                {label:"Accuracy",  val:`${accuracy}%`,   color:"#38bdf8"},
                {label:"Avg speed", val:`${avgTime}s`,    color:"#fb923c"},
              ].map(x=>(
                <div key={x.label} style={{background:"#0f0f1e",border:"1px solid #1e1e3a",borderRadius:14,padding:"12px 6px",textAlign:"center"}}>
                  <div style={{fontFamily:"'Bebas Neue',sans-serif",fontSize:26,color:x.color,letterSpacing:1}}>{x.val}</div>
                  <div style={{fontSize:11,color:"#444"}}>{x.label}</div>
                </div>
              ))}
            </div>
            <div style={{background:"#0a0a1a",borderRadius:14,padding:12,border:"1px solid #1a1a2e"}}>
              <p style={{fontSize:11,color:"#444",marginBottom:8}}>Question recap</p>
              <div style={{display:"flex",flexWrap:"wrap",gap:4}}>
                {history.map((h,i)=>(
                  <div key={i} style={{background:h.correct?h.sc.color+"28":"#1f0808",border:`1px solid ${h.correct?h.sc.color+"66":"#3a1010"}`,borderRadius:8,padding:"4px 8px",fontSize:12,fontWeight:700,color:h.correct?h.sc.color:"#555"}}>
                    {h.a}×{h.b}
                  </div>
                ))}
              </div>
            </div>
            {!submitted
              ? <button className="mmbtn primary" style={{fontSize:16}} onClick={handleSubmitScore} disabled={submitting}>
                  {submitting?"Submitting…":"🏆 Submit to Leaderboard"}
                </button>
              : <div style={{background:"#051405",border:"1px solid #1a3a0a",borderRadius:14,padding:14,textAlign:"center"}}>
                  <p style={{color:"#4ade80",fontWeight:700,fontSize:16}}>🎉 Score submitted!</p>
                  {myRank!==null&&<p style={{color:"#555",fontSize:13,marginTop:4}}>You ranked #{myRank+1} on the leaderboard</p>}
                </div>
            }
            <div style={{display:"flex",gap:8}}>
              <button className="mmbtn ghost" style={{fontSize:14}} onClick={()=>startPhase(phaseIdx)}>Play Again</button>
              <button className="mmbtn ghost" style={{fontSize:14}} onClick={()=>setScreen("home")}>Home</button>
              <button className="mmbtn ghost" style={{fontSize:14,padding:"14px 12px",width:"auto",flexShrink:0}} onClick={viewLeaderboard}>🏆</button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  /* PLAY */
  if (!fact) return <div className="mmapp"><FontLink/><style>{CSS}</style></div>;
  const [qa,qb] = fact;
  const r = result;
  const ph = PHASES[phaseIdx];
  const ansColor = !r?"#2a2a4a":r.correct?"#22c55e":"#ef4444";
  const ansBg    = !r?"#0f0f1e":r.correct?"#051405":"#150505";
  const progress = (qNum+(r?1:0))/SESSION_LEN;

  return (
    <div className="mmapp" style={{background:r?.correct?"#030d03":r?"#0d0303":"#07070f",transition:"background .4s"}}>
      <FontLink/><style>{CSS}</style>
      <div className="mmwrap">
        <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",padding:"12px 16px 4px"}}>
          <button onClick={()=>setScreen("home")} className="mmbtn ghost" style={{width:"auto",padding:"7px 12px",fontSize:13}}>✕</button>
          <div style={{textAlign:"center"}}>
            <span style={{fontFamily:"'Bebas Neue',sans-serif",fontSize:18,letterSpacing:2,color:ph.color}}>{ph.emoji} {ph.name}</span>
          </div>
          <div style={{background:"#1a1000",border:"1px solid #3a2000",borderRadius:10,padding:"5px 12px",fontSize:14,fontWeight:700,color:"#f97316"}}>
            🔥 {streak}
          </div>
        </div>

        <div style={{padding:"4px 16px 6px"}}>
          <div style={{display:"flex",justifyContent:"space-between",marginBottom:5}}>
            <span style={{fontSize:12,color:"#444"}}>Q {Math.min(qNum+(r?1:0),SESSION_LEN)} / {SESSION_LEN}</span>
            <span style={{fontFamily:"'Bebas Neue',sans-serif",fontSize:18,color:"#facc15",letterSpacing:1,lineHeight:1}}>{sessionScore} PTS</span>
          </div>
          <div className="prog-bg" style={{height:4}}>
            <div className="prog-fill" style={{width:`${Math.round(progress*100)}%`,background:ph.color}}/>
          </div>
        </div>

        <div style={{padding:"6px 16px 10px"}}>
          <div className="timer-track">
            <div className="timer-fill" style={{width:`${Math.round(timerPct*100)}%`,background:timerColor}}/>
          </div>
          <div style={{display:"flex",justifyContent:"space-between",marginTop:3}}>
            <span style={{fontSize:11,color:"#333"}}>Timer</span>
            <span style={{fontSize:12,fontWeight:700,color:timerColor,fontVariantNumeric:"tabular-nums"}}>{Math.max(0,timeLeft).toFixed(1)}s</span>
          </div>
        </div>

        <div className="mmscreen" style={{paddingTop:0}}>
          <div style={{flex:1,display:"flex",flexDirection:"column",alignItems:"center",justifyContent:"center",gap:14}}>
            <div style={{fontFamily:"'Bebas Neue',sans-serif",fontSize:80,letterSpacing:0,textAlign:"center",lineHeight:1}}>
              {qa} × {qb}
            </div>

            <div className={`ans-box ${ansAnim}`}
              style={{width:200,height:76,borderColor:ansColor,background:ansBg,fontSize:54,color:answer?"#fff":"#2a2a4a"}}>
              {answer||"?"}
            </div>

            <button className="mmbtn primary" style={{width:200,padding:"13px 0",fontSize:18,borderRadius:14}}
              onClick={submitAnswer} disabled={!answer||!!r}>
              Check ✓
            </button>
          </div>

          <div className="numpad" style={{marginBottom:10}}>
            {NUM_KEYS.map((n,i)=>(
              <button key={i} onClick={()=>pressNum(n)}
                className={`nkey${n==="⌫"?" del":""}${n==="0"?" zero":""}`}>
                {n}
              </button>
            ))}
          </div>

          {r&&(
            <div className="slideup" style={{background:r.correct?"#030d03":"#0d0303",border:`1px solid ${r.correct?"#1a3a1a":"#3a1a1a"}`,borderRadius:14,padding:14}}>
              <div style={{display:"flex",alignItems:"center",gap:10}}>
                <span style={{fontSize:22}}>{r.timedOut?"⏰":r.correct?"✅":"❌"}</span>
                <div style={{flex:1}}>
                  <div style={{fontWeight:700,fontSize:16}}>
                    {r.timedOut?`Time's up! Answer: ${r.ans}`:r.correct?"Correct!":"Answer: "+r.ans}
                  </div>
                  <div style={{fontSize:13,fontWeight:600,color:r.sc.color}}>{r.sc.label}</div>
                </div>
                {r.pts>0&&(
                  <div style={{fontFamily:"'Bebas Neue',sans-serif",fontSize:30,color:"#facc15",letterSpacing:1}}>+{r.pts}</div>
                )}
              </div>
              {!r.correct&&r.hint&&(
                <div style={{background:"#1a1408",border:"1px solid #2a2010",borderRadius:10,padding:10,marginTop:8}}>
                  <p style={{color:"#fbbf24",fontSize:13,lineHeight:1.5}}>💡 {r.hint}</p>
                </div>
              )}
              {r.correct&&r.newStreak>=3&&(
                <p style={{color:"#f97316",fontSize:13,marginTop:6,fontWeight:700}}>
                  🔥 {r.newStreak} in a row!{r.newStreak>=5?" +3 bonus pts!":""}
                </p>
              )}
              {r.unlockMsg&&r.nextPhase&&(
                <div style={{background:"#030d03",border:"1px solid #1a3a0a",borderRadius:10,padding:10,marginTop:8,textAlign:"center"}}>
                  <span style={{color:"#4ade80",fontWeight:700}}>🎉 {r.nextPhase.emoji} {r.nextPhase.name} unlocked!</span>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}