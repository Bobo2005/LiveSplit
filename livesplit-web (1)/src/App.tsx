import { useEffect, useMemo, useState } from "react";
import { Link, NavLink, Route, Routes, useNavigate, useParams, useSearchParams } from "react-router-dom";

/* ---------- Placeholder wallet (swap for Providers.tsx useWallet() when wiring) ---------- */
const useWallet = () => {
  const [on, setOn] = useState(false);
  return { isConnected: on, walletName: on ? "JoyID" : null, openCccModal: () => setOn(true), disconnectWallet: () => setOn(false) };
};
const RATE = Number(import.meta.env.VITE_CKB_USD_RATE ?? 0.01);
const usd = (ckb: number) => `$${(ckb * RATE).toFixed(2)}`;

/* ---------- Shared bits ---------- */
function Acc({ title, badge, desc, glyph, sel, onClick, children }: any) {
  return (
    <div className={`acc ${sel ? "sel" : ""}`} onClick={onClick} role="button" tabIndex={0} aria-expanded={sel}
      onKeyDown={(e) => e.key === "Enter" && onClick()}>
      <div><div className="ico"><b>{glyph}</b></div>
        <div><h3>{title}{badge && <em>{badge}</em>}</h3><p>{desc}</p></div><span className="plus">+</span></div>
      <div className="body"><div>{children}</div></div>
    </div>
  );
}
function Bars({ n = 64 }: { n?: number }) {
  return <div className="bars" aria-hidden>{Array.from({ length: n }, (_, i) => (
    <i key={i} style={{ height: `${40 + 55 * Math.abs(Math.sin(i / 6))}%`, animationDelay: `${(i % 16) * -0.12}s` }} />))}</div>;
}

/* ---------- Navbar / footer ---------- */
function Nav() {
  const w = useWallet();
  return (
    <header className="nav"><div className="wrap">
      <Link to="/" className="logo">Live—Split<small>Group payments, by the second</small></Link>
      <nav className="links">
        {[["/create", "Create"], ["/history", "History"], ["/proof", "Proof"], ["/docs", "Docs"]].map(([to, t]) =>
          <NavLink key={to} to={to} className={({ isActive }) => (isActive ? "on" : "")}>{t}</NavLink>)}
      </nav>
      <div className="bar"><span className="status">Network : <b>Fiber testnet</b></span>
        {w.isConnected
          ? <button className="pill grey sm" onClick={w.disconnectWallet}>{w.walletName} · 1,240 CKB</button>
          : <button className="pill blue sm" onClick={w.openCccModal}>Connect wallet</button>}
      </div>
    </div></header>
  );
}
function Footer() {
  return (
    <footer><div className="wrap">
      <div className="fgrid">
        <div><span className="ok-dot">● All systems operational</span><p className="mut" style={{ marginTop: 8 }}>Split anything. Pay only while you’re in.</p></div>
        <div><b>Rooms</b><Link to="/create?mode=shared_ai">Shared AI room</Link><Link to="/create?mode=instant_split">Bill split</Link></div>
        <div><b>Trust</b><Link to="/proof">Verify a payment</Link><Link to="/history">History</Link></div>
        <div><b>Learn</b><Link to="/docs">Docs</Link><Link to="/docs">Questions</Link></div>
      </div>
      <p className="disc">Live—Split · Powered by the Nervos Fiber Network · Testnet payments only</p>
    </div></footer>
  );
}

/* ---------- Signature figure: cost per person falls as people join ---------- */
function CostFigure() {
  const RATE = 6;
  const [n, setN] = useState(1);
  const [touched, setTouched] = useState(false);
  useEffect(() => {
    if (touched) return;
    const k = setInterval(() => setN((v) => (v % 5) + 1), 1800);
    return () => clearInterval(k);
  }, [touched]);
  const each = RATE / n;
  return (
    <div className="sheet reveal" aria-label="Interactive figure: cost per person">
      <div className="fig-cap"><span>Fig. 01 / Cost per person</span><span>Room rate {RATE.toFixed(2)} CKB/min</span></div>
      <div className="fig-num">{each.toFixed(2)}<small> CKB/min each</small></div>
      <div className="mut" style={{ fontSize: 15 }}>≈ {usd(each)} a minute · {n} {n === 1 ? "person" : "people"} in the room</div>
      <div className="split" aria-hidden>{Array.from({ length: n }, (_, i) => <i key={i} className={i === n - 1 && n > 1 ? "new" : ""}>{each.toFixed(1)}</i>)}</div>
      <div className="dim">{RATE.toFixed(2)} CKB split {n} {n === 1 ? "way" : "ways"}</div>
      <input type="range" min={1} max={5} value={n} aria-label="People in the room" onChange={(e) => { setTouched(true); setN(+e.target.value); }} />
      <div className="who"><span>1 person</span><span>Drag to add people</span><span>5</span></div>
    </div>
  );
}

/* ---------- Live ticking feed ---------- */
function Feed() {
  const mk = () => ({ id: Math.random().toString(16).slice(2, 10), t: new Date().toLocaleTimeString([], { hour12: false }) });
  const [rows, setRows] = useState(() => Array.from({ length: 4 }, mk));
  useEffect(() => { const k = setInterval(() => setRows((r) => [mk(), ...r].slice(0, 5)), 5000); return () => clearInterval(k); }, []);
  return <div className="feed" aria-live="off">{rows.map((r) => <div key={r.id}><span>{r.t}</span><span>0x{r.id}… settled · 1.20 CKB · fee 0.00</span><em>verified ✓</em></div>)}</div>;
}

/* ---------- Home ---------- */
function Home() {
  const nav = useNavigate();
  const [id, setId] = useState("");
  const steps = [["Create", "Name the room, set a rate or a bill, and connect the wallet that gets paid."], ["Share", "Send one link. Friends join as guests in one click, or bring their own wallet."],
    ["Split", "Every 5 seconds the rate is divided by whoever is in. Someone joins, everyone pays less."], ["Prove", "Leave and billing stops. Your receipt carries a hash your browser can verify."]];
  return (<>
    <section className="wrap hero">
      <div>
        <div className="eyebrow"><b>LS—01</b><span>Live group payments</span></div>
        <h1>Pay your share, to the second.</h1>
        <p className="lead">Share a room, a bill or a subscription. The cost splits across everyone inside, updates every 5 seconds, and stops when you leave. No fees.</p>
        <div className="cta"><Link to="/create" className="pill blue">Create a room</Link><Link to="/create?mode=instant_split" className="pill">Split a bill</Link></div>
        <form className="cta" style={{ marginTop: 12 }} onSubmit={(e) => { e.preventDefault(); id && nav(`/room/${id.split("/").pop()}`); }}>
          <input className="f" style={{ flex: 1, minWidth: 180 }} value={id} onChange={(e) => setId(e.target.value)} placeholder="Have a link? Paste a room ID" aria-label="Room link or ID" />
          <button className="pill grey">Join</button></form>
        <div className="specs"><div><b>0.00</b><small>Fee per payment</small></div><div><b>5 s</b><small>Billing tick</small></div><div><b>SHA-256</b><small>Receipt check</small></div></div>
      </div>
      <CostFigure />
    </section>
    <section className="s alt"><div className="wrap">
      <div className="eyebrow"><b>Fig. 02</b><span>How a room works</span></div><h2>Four steps, nothing hidden.</h2>
      <div className="steps">{steps.map(([t, d], i) => <div key={t}><span className="n">0{i + 1}</span><h3>{t}</h3><p>{d}</p></div>)}</div>
    </div></section>
    <section className="s"><div className="wrap">
      <div className="eyebrow"><b>Fig. 03</b><span>Two ways to split</span></div><h2>Streaming rooms or one-tap bills.</h2>
      <div className="grid2">
        <Link className="card" to="/create?mode=shared_ai"><span className="ico"><b>5 s</b></span><h3>Pay-as-you-go rooms</h3>
          <p>Shared AI chat, tutoring, coworking, gaming lobbies.</p>
          <dl className="spec"><div><dt>Billing</dt><dd>Every 5 seconds</dd></div><div><dt>Cost</dt><dd>Rate ÷ people</dd></div><div><dt>On leave</dt><dd>Stops at once</dd></div></dl></Link>
        <Link className="card" to="/create?mode=instant_split"><span className="ico"><b>÷</b></span><h3>One-tap bill split</h3>
          <p>Dinner, concert tickets, shared subscriptions.</p>
          <dl className="spec"><div><dt>Billing</dt><dd>Once, per person</dd></div><div><dt>Cost</dt><dd>Total ÷ people</dd></div><div><dt>Done when</dt><dd>Bar hits 100%</dd></div></dl></Link>
      </div>
    </div></section>
    <section className="s alt"><div className="wrap">
      <div className="eyebrow"><b className="live">Live</b><span>Fig. 04 / Recent payments</span></div><h2>What the network settled lately.</h2>
      <p className="sub">Every row below carries a payment hash. Paste it on the Proof page and your browser checks it.</p><Feed />
    </div></section>
    <section className="band"><div className="wrap"><h2>Start a room in under a minute.</h2><p>Connect a wallet, set a rate, share the link.</p>
      <div className="cta"><Link to="/create" className="pill">Create a room</Link><Link to="/proof" className="pill" style={{ background: "none", color: "var(--bg)" }}>Verify a payment</Link></div></div></section>
  </>);
}

/* ---------- Create ---------- */
const MODES = [
  { id: "shared_ai", glyph: "AI", title: "Shared AI room", desc: "One Gemini chat, cost split across everyone inside." },
  { id: "universal", glyph: "LV", title: "Live shared session", desc: "Tutoring, coworking, gated links and notes." },
  { id: "instant_split", glyph: "÷", title: "Instant bill split", desc: "Fixed total, equal shares, one tap each." },
];
function Create() {
  const w = useWallet();
  const [sp] = useSearchParams();
  const [mode, setMode] = useState(sp.get("mode") ?? "shared_ai");
  const [title, setTitle] = useState("");
  const [amount, setAmount] = useState(10);
  const [people, setPeople] = useState(4);
  const bill = mode === "instant_split";
  const share = useMemo(() => (bill ? [amount / people] : [1, 2, 3].map((n) => amount / n)), [bill, amount, people]);
  if (!w.isConnected) return (
    <main className="wrap fade" style={{ padding: "96px 24px", maxWidth: 560 }}>
      <div className="card" style={{ textAlign: "center", padding: 40 }}>
        <h2>Connect your wallet first</h2><p className="sub" style={{ margin: "12px auto 24px" }}>Hosts need a CKB wallet to collect and withdraw payments.</p>
        <button className="pill blue" onClick={w.openCccModal}>Connect wallet</button></div></main>);
  return (
    <main className="wrap fade" style={{ padding: "64px 24px", maxWidth: 760 }}>
      <div className="eyebrow">Create</div><h2>What are you splitting?</h2>
      <div style={{ marginTop: 32 }}>{MODES.map((m) =>
        <Acc key={m.id} {...m} sel={mode === m.id} onClick={() => setMode(m.id)}>
          {m.id === "instant_split" ? "Total bill ÷ people. No fees." : "Billed every 5 seconds while people are in the room."}</Acc>)}</div>
      <div className="form">
        <label>Room title<input className="f" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Friday dinner" />
          <span className="chips">{["Study group", "Friday dinner", "Netflix plan"].map((c) => <button key={c} className="chip" onClick={() => setTitle(c)}>{c}</button>)}</span></label>
        <div className="row">
          <label>{bill ? "Total bill (CKB)" : "Room rate (CKB / min)"}<input className="f" type="number" min={1} value={amount} onChange={(e) => setAmount(+e.target.value)} />
            <span className="mut">≈ {usd(amount)}</span></label>
          <label>{bill ? "People (2–20)" : "Max participants (1–5)"}<input className="f" type="number" min={bill ? 2 : 1} max={bill ? 20 : 5} value={people} onChange={(e) => setPeople(+e.target.value)} /></label>
        </div>
        <div className="prev">{share.map((s, i) => <div key={i}><b>{s.toFixed(2)} CKB</b><small>{bill ? "each" : `with ${i + 1} ${i ? "people" : "person"}`}</small></div>)}</div>
        <label>Password (optional)<input className="f" type="password" /></label>
        <Link to="/room/demo" className="pill blue" style={{ justifySelf: "start" }}>Create room</Link>
      </div>
    </main>);
}

/* ---------- Room ---------- */
function Room() {
  const { id } = useParams();
  const [joined, setJoined] = useState(false);
  const [method, setMethod] = useState("guest_pool");
  const [t, setT] = useState(0);
  const [people, setPeople] = useState(3);
  const [ledger, setLedger] = useState<string[]>([]);
  useEffect(() => {
    if (!joined) return;
    const k = setInterval(() => { setT((v) => v + 5); setLedger((l) => [`tick_${Date.now().toString(36)}`, ...l].slice(0, 6)); }, 5000);
    return () => clearInterval(k);
  }, [joined]);
  const rate = 6, per = rate / people;
  if (!joined) return (
    <main className="wrap fade" style={{ padding: "72px 24px", maxWidth: 560 }}>
      <span className="live">Room {id}</span><h2 style={{ margin: "16px 0 4px" }}>Study group</h2>
      <p className="mut">Hosted by Ada · currently {per.toFixed(2)} CKB/min each</p>
      <div className="form">
        <label>Display name<input className="f" defaultValue="Guest" /></label>
        <label>Payment method<select className="f" value={method} onChange={(e) => setMethod(e.target.value)}>
          <option value="ccc_bridge">Connect your CKB wallet</option><option value="guest_pool">1-click guest wallet (no setup)</option>
          <option value="byon_rpc">Advanced: own Fiber node</option></select></label>
        {method === "byon_rpc" && <label>Fiber RPC URL<input className="f" placeholder="http://127.0.0.1:8227" /></label>}
        <button className="pill blue" onClick={() => setJoined(true)} style={{ justifySelf: "start" }}>Join and start paying</button>
      </div></main>);
  return (
    <main className="wrap fade" style={{ padding: "40px 24px" }}>
      <div className="bar" style={{ justifyContent: "space-between" }}>
        <div className="bar"><span className="live">Live session</span><b>{String(Math.floor(t / 60)).padStart(2, "0")}:{String(t % 60).padStart(2, "0")}</b><span className="ok">● Connected</span></div>
        <div className="bar"><button className="pill grey sm" onClick={() => navigator.clipboard?.writeText(location.href)}>Copy invite link</button>
          <Link to="/receipt/demo" className="pill blue sm" onClick={() => setJoined(false)}>Leave and stop billing</Link></div></div>
      <div className="metrics">
        <div className="card"><small>Room rate</small><b>{rate} CKB/min</b></div>
        <div className="card drop"><small>Cost per person</small><b>{per.toFixed(2)} CKB</b></div>
        <div className="card"><small>Paid to host</small><b>{(per * people * t / 60).toFixed(2)}</b></div>
        <div className="card"><small>Payments</small><b>{t / 5}</b></div></div>
      <div className="layout">
        <div className="stack">
          <div className="card"><h3 style={{ margin: "0 0 16px" }}>Payment flow</h3><Bars /></div>
          <div className="card led"><h3 style={{ margin: "0 0 8px" }}>Ledger</h3>
            {ledger.length ? ledger.map((l) => <div key={l}><span>{per.toFixed(2)} CKB settled</span><code>{l}</code></div>) : <p className="mut">First payment lands in 5 seconds.</p>}</div>
        </div>
        <div className="stack">
          <div className="card"><h3 style={{ margin: "0 0 8px" }}>People</h3>
            {["Ada (host)", "You", "Tobi"].slice(0, people).map((n) => <div className="ptr" key={n}><span className="av">{n[0]}</span><b>{n}</b><span className="ok" style={{ marginLeft: "auto" }}>● active</span></div>)}
            <button className="pill grey sm" onClick={() => setPeople((p) => (p % 5) + 1)}>Simulate join</button></div>
          <div className="card"><h3 style={{ margin: "0 0 8px" }}>Host payout</h3>
            <div className="ptr">Collected<b style={{ marginLeft: "auto" }}>{(per * people * t / 60).toFixed(2)}</b></div>
            <div className="ptr mut">Host 95% · LiveSplit 5%</div><button className="pill blue sm">Withdraw</button></div></div>
      </div>
    </main>);
}

/* ---------- Receipt / History / Proof / Docs ---------- */
function Receipt() {
  return (
    <main className="wrap fade" style={{ padding: "56px 24px", maxWidth: 820 }}>
      <div className="bar" style={{ marginBottom: 24 }}><button className="pill grey sm">Share</button><button className="pill grey sm">Download JSON</button><button className="pill grey sm" onClick={() => window.print()}>Print / PDF</button></div>
      <div className="banner">12 / 12 payments verified ✓ <span className="mut" style={{ fontWeight: 400 }}>SHA-256(preimage) = payment_hash</span></div>
      <h2 style={{ margin: "32px 0 4px" }}>Study group</h2><p className="mut">Hosted by Ada · 14 min · 3 people · 0.00 CKB fees</p>
      <table style={{ marginTop: 24 }}><thead><tr><th>Person</th><th>Time</th><th>Paid</th></tr></thead>
        <tbody>{[["Ada", "14:00", "9.1"], ["You", "14:00", "9.1"], ["Tobi", "9:30", "6.2"]].map((r) => <tr key={r[0]}><td>{r[0]}</td><td>{r[1]}</td><td>{r[2]} CKB</td></tr>)}</tbody></table>
    </main>);
}
function History() {
  const [f, setF] = useState("All");
  return (
    <main className="wrap fade" style={{ padding: "56px 24px" }}><h2>History</h2>
      <div className="chips" style={{ margin: "24px 0" }}>{["All", "Live now", "Completed", "My sessions"].map((x) => <button key={x} className="chip" style={f === x ? { background: "var(--blue)", color: "#fff" } : {}} onClick={() => setF(x)}>{x}</button>)}</div>
      <div className="stack">{[["Study group", "Completed", "24.4 CKB"], ["Friday dinner", "Live now", "40 CKB"]].filter((r) => f === "All" || r[1] === f).map((r) =>
        <div className="card bar" key={r[0]} style={{ justifyContent: "space-between" }}><div><b>{r[0]}</b><div className="mut">{r[1]} · {r[2]}</div></div>
          <div className="bar"><Link className="pill grey sm" to="/room/demo">Open room</Link><Link className="pill grey sm" to="/receipt/demo">Receipt</Link></div></div>)}</div></main>);
}
function Proof() {
  const [pre, setPre] = useState(""), [hash, setHash] = useState(""), [res, setRes] = useState<null | boolean>(null);
  const verify = async () => {
    const hex = pre.replace(/^0x/, "").match(/../g) ?? [];
    const d = await crypto.subtle.digest("SHA-256", new Uint8Array(hex.map((h) => parseInt(h, 16))));
    setRes([...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, "0")).join("") === hash.replace(/^0x/, "").toLowerCase());
  };
  return (
    <main className="wrap fade" style={{ padding: "56px 24px", maxWidth: 680 }}><div className="eyebrow">Proof</div><h2>Check a payment yourself.</h2>
      <p className="sub">Your browser hashes the preimage and compares it with the payment hash. Nothing leaves this page.</p>
      <div className="form"><label>Payment preimage<input className="f" value={pre} onChange={(e) => setPre(e.target.value)} placeholder="0x…" /></label>
        <label>Payment hash<input className="f" value={hash} onChange={(e) => setHash(e.target.value)} placeholder="0x…" /></label>
        <button className="pill blue" style={{ justifySelf: "start" }} onClick={verify} disabled={!pre || !hash}>Verify</button>
        {res !== null && <div className={res ? "banner" : "card"} style={res ? {} : { color: "#f97066" }}>{res ? "Verified ✓ The hashes match." : "Mismatch. This preimage doesn’t produce that hash."}</div>}</div></main>);
}
function Docs() {
  const [o, setO] = useState(0);
  const faq = [["How does cost splitting work?", "Everyone in a room splits the per-minute rate. When someone joins, each person’s cost drops right away."],
    ["What happens when I leave?", "Billing stops immediately and the shared AI chat locks for you."],
    ["Are there fees?", "No network fees. LiveSplit keeps 5% of host revenue; the host gets 95%."],
    ["How do I know a payment is real?", "Open the receipt. Your browser checks every payment hash against its preimage."]];
  return (
    <main className="wrap fade" style={{ padding: "56px 24px", maxWidth: 720 }}><div className="eyebrow">FAQs</div><h2>Frequently asked questions</h2>
      <div style={{ marginTop: 32 }}>{faq.map(([q, a], i) => <div key={q} className={`acc ${o === i ? "open" : ""}`} onClick={() => setO(o === i ? -1 : i)}>
        <div><h3 style={{ fontSize: 17 }}>{q}</h3><span className="plus">+</span></div><div className="body"><div>{a}</div></div></div>)}</div></main>);
}

export default function App() {
  return (<><Nav /><Routes>
    <Route path="/" element={<Home />} /><Route path="/create" element={<Create />} /><Route path="/room/:id" element={<Room />} />
    <Route path="/receipt/:id" element={<Receipt />} /><Route path="/history" element={<History />} />
    <Route path="/proof" element={<Proof />} /><Route path="/docs" element={<Docs />} /></Routes><Footer /></>);
}
