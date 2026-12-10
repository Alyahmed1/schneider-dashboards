import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Bell, ChevronLeft, ChevronRight, Cog, Map as MapIcon, Pause, Play, Power, RotateCcw, Route, Workflow, X, Zap } from "lucide-react";
import { CartesianGrid, Line, LineChart, ReferenceDot, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Bars, C, Card, Donut, Kpi, Meter, Pill, Table, Trend, type Tone } from "./ui";
import { fmt } from "./live";

/* ───────────── station catalogue: every station is built differently ───────────── */
type Style = "dry" | "sub";
type Screen = "bar" | "mech" | "grinder";
type Extra = "vfd" | "surge" | "odor" | "gen" | "arv";
type Spec = { id: string; lat: number; lon: number; name: string; x: number; y: number; pumps: number; style: Style; screen: Screen; wells: 1 | 2; mains: 1 | 2; extras: Extra[]; q: number; head: number; kw: number; level: number; inflow: number; fault?: number };

const SPECS: Spec[] = [
  { id: "LS-01", lat: 30.0592, lon: 31.4931, name: "Al Rehab", x: 28, y: 21, pumps: 3, style: "dry", screen: "bar", wells: 1, mains: 1, extras: ["vfd"], q: 150, head: 62, kw: 30, level: 58, inflow: 210 },
  { id: "LS-02", lat: 30.0245, lon: 31.5072, name: "Beit Al Watan", x: 46.5, y: 28, pumps: 3, style: "sub", screen: "mech", wells: 1, mains: 1, extras: ["surge"], q: 180, head: 48, kw: 34, level: 44, inflow: 230 },
  { id: "LS-03", lat: 30.0705, lon: 31.4668, name: "First Settlement", x: 15.5, y: 25, pumps: 3, style: "dry", screen: "grinder", wells: 2, mains: 1, extras: ["gen"], q: 160, head: 70, kw: 36, level: 66, inflow: 250, fault: 2 },
  { id: "LS-04", lat: 30.044, lon: 31.4821, name: "Northern Investors", x: 31, y: 37, pumps: 2, style: "sub", screen: "bar", wells: 1, mains: 1, extras: ["vfd"], q: 110, head: 55, kw: 22, level: 38, inflow: 130 },
  { id: "LS-05", lat: 30.0075, lon: 31.465, name: "Southern Investors", x: 15, y: 59, pumps: 3, style: "dry", screen: "bar", wells: 2, mains: 1, extras: ["arv", "surge"], q: 170, head: 66, kw: 33, level: 52, inflow: 230 },
  { id: "LS-06", lat: 29.989, lon: 31.472, name: "Second Settlement", x: 26, y: 88, pumps: 2, style: "sub", screen: "grinder", wells: 1, mains: 1, extras: ["gen"], q: 120, head: 52, kw: 24, level: 47, inflow: 150 },
  { id: "LS-07", lat: 30.012, lon: 31.541, name: "R2 District", x: 65, y: 39, pumps: 3, style: "dry", screen: "mech", wells: 1, mains: 2, extras: ["surge", "vfd"], q: 200, head: 58, kw: 38, level: 61, inflow: 270 },
  { id: "LS-08", lat: 29.985, lon: 31.562, name: "Diplomatic Square", x: 85, y: 76, pumps: 2, style: "dry", screen: "bar", wells: 1, mains: 1, extras: ["odor", "gen"], q: 100, head: 45, kw: 20, level: 41, inflow: 120 },
];

type Pump = { id: string; run: boolean; auto: boolean; fault: boolean; hz: number; amps: number; temp: number; vib: number; hours: number };
type Station = { spec: Spec; level: number; inflow: number; press: number; pumps: Pump[]; hist: number[]; kwhToday: number };

const rnd = (a: number, b: number) => a + Math.random() * (b - a);
const sid = (s: Station) => s.spec.id;
const outflow = (s: Station) => s.pumps.reduce((a, p) => a + (p.run && !p.fault ? s.spec.q * (p.hz / 50) : 0), 0);
const power = (s: Station) => s.pumps.reduce((a, p) => a + (p.run && !p.fault ? s.spec.kw * (p.hz / 50) ** 2 : 0), 0);
const running = (s: Station) => s.pumps.filter((p) => p.run && !p.fault).length;
const posName = (sp: Spec, i: number) => (sp.style === "dry" ? `dry-pit bay ${i + 1}` : `wet-well position ${i + 1}`);
const coordText = (sp: Spec) => `${sp.lat.toFixed(4)}° N, ${sp.lon.toFixed(4)}° E`;
const ROLE = (i: number, n: number) => (i === 0 ? "Lead (duty) pump" : i === n - 1 ? "Standby pump" : "Lag pump");

function step(s: Station): Station {
  const healthy = s.pumps.filter((p) => !p.fault && p.auto);
  const now = healthy.filter((p) => p.run).length;
  const want = s.level > 80 ? 2 : s.level > 62 ? Math.max(1, now) : s.level < 30 ? 0 : now;
  let n = 0;
  const pumps = s.pumps.map((p) => {
    let run = p.run;
    if (p.fault) run = false;
    else if (p.auto) { run = n < want; n += 1; }
    const on = run && !p.fault;
    return {
      ...p, run,
      hz: on ? Math.min(50, Math.max(40, p.hz + rnd(-1.2, 1.4))) : p.hz,
      amps: on ? (s.spec.kw * 1.9) * (p.hz / 50) + rnd(-1.5, 1.5) : 0,
      temp: on ? p.temp + (52 + (p.hz - 40) * 0.8 - p.temp) * 0.08 + rnd(-0.4, 0.4) : Math.max(36, p.temp - 0.7),
      vib: on ? Math.max(1.2, Math.min(6.2, p.vib + (2.8 - p.vib) * 0.12 + rnd(-0.3, 0.3))) : 0,
      hours: p.hours + (on ? 1.5 / 3600 : 0),
    };
  });
  const next = { ...s, pumps };
  const inflow = Math.max(s.spec.inflow * 0.55, Math.min(s.spec.inflow * 1.2, s.inflow + rnd(-12, 12)));
  const level = Math.max(4, Math.min(99, s.level + (inflow - outflow(next)) * (35 / (s.spec.q * 1.1)) * 0.04));
  return { ...next, inflow, level, press: Math.max(3.6, Math.min(5.8, s.press + rnd(-0.08, 0.08))), hist: [...s.hist.slice(1), level], kwhToday: s.kwhToday + (power(next) * 1.5) / 3600 };
}

function init(): Station[] {
  return SPECS.map((spec) => {
    let st: Station = {
      spec, level: spec.level, inflow: spec.inflow, press: 4.6, hist: Array(40).fill(spec.level), kwhToday: rnd(2600, 4200),
      pumps: Array.from({ length: spec.pumps }, (_, i) => ({ id: `P${i + 1}`, run: false, auto: true, fault: i === spec.fault, hz: 50, amps: 0, temp: 48, vib: 2.1, hours: Math.round(rnd(4000, 21000)) })),
    };
    for (let i = 0; i < 45; i++) st = step(st);
    return st;
  });
}

type Alarm = { key: string; st: Station; sev: Tone; text: string; since: string };
/* standing alarms that belong to a station's equipment (simulated) */
const EXTRA_ALARMS: Record<string, { sev: Tone; text: string; since: string }[]> = {
  "LS-01": [{ sev: "info", text: "Flow meter FT-301 drift +3 %", since: "2 h 10 m" }],
  "LS-02": [{ sev: "warn", text: "Mechanical screen differential level high", since: "48 min" }],
  "LS-03": [{ sev: "info", text: "Generator monthly test overdue", since: "1 day" }],
  "LS-04": [{ sev: "warn", text: "P1 variable-speed drive: communication lost", since: "1 h 22 m" }],
  "LS-05": [{ sev: "info", text: "Air-release valve slow leak", since: "5 h 40 m" }, { sev: "info", text: "Standby pump P3 not run for 30 days", since: "30 days" }],
  "LS-06": [{ sev: "warn", text: "Generator fuel low (18 %)", since: "3 h 05 m" }],
  "LS-07": [{ sev: "info", text: "Surge vessel pre-charge pressure low", since: "6 h 15 m" }],
  "LS-08": [{ sev: "warn", text: "Odor control fan fault", since: "37 min" }],
};
function alarmsOf(s: Station): { sev: Tone; text: string; since: string }[] {
  const a: { sev: Tone; text: string; since: string }[] = [];
  if (s.level > 90) a.push({ sev: "bad", text: "Wet well high-high level", since: "now" });
  else if (s.level > 80) a.push({ sev: "warn", text: "Wet well high level", since: "now" });
  if (s.level < 12) a.push({ sev: "bad", text: "Wet well low-low level", since: "now" });
  s.pumps.forEach((p) => {
    if (p.fault) a.push({ sev: s.pumps.every((x) => x.fault) ? "bad" : "warn", text: `${p.id} motor overload trip`, since: "26 min" });
    else if (p.vib > 7) a.push({ sev: "warn", text: `${p.id} high vibration`, since: "now" });
    else if (p.temp > 72) a.push({ sev: "warn", text: `${p.id} winding temperature high`, since: "now" });
  });
  if (s.press < 3.9) a.push({ sev: "warn", text: "Discharge pressure low", since: "now" });
  if (s.inflow > s.spec.inflow * 1.15) a.push({ sev: "info", text: "Inflow above normal", since: "now" });
  (EXTRA_ALARMS[s.spec.id] ?? []).forEach((x) => a.push(x));
  return a;
}
const statusOf = (s: Station): { tone: Tone; label: string } => {
  const al = alarmsOf(s);
  if (al.some((x) => x.sev === "bad")) return { tone: "bad", label: "Alarm" };
  if (al.length) return { tone: "warn", label: "Warning" };
  return { tone: "ok", label: "Normal" };
};
const EXTRA_NAME: Record<Extra, string> = { vfd: "Variable-speed drives", surge: "Surge vessel", odor: "Odor control unit", gen: "Standby generator", arv: "Air-release valve" };
const SCREEN_NAME: Record<Screen, string> = { bar: "Bar screen", mech: "Mechanical screen", grinder: "Grinder" };
const STYLE_NAME: Record<Style, string> = { dry: "Dry-pit centrifugal", sub: "Submersible" };

type Tab = "overview" | "process" | "pumps" | "energy" | "alarms";
const TABS: { id: Tab; n: string; Icon: typeof Zap }[] = [
  { id: "overview", n: "Overview", Icon: MapIcon },
  { id: "process", n: "Process", Icon: Workflow },
  { id: "pumps", n: "Pumps", Icon: Cog },
  { id: "energy", n: "Energy", Icon: Zap },
  { id: "alarms", n: "Alarms", Icon: Bell },
];

function Body({ cols, rows, children }: { cols: string; rows?: string; children: ReactNode }) {
  return <div className="fit-body" style={{ gridTemplateColumns: cols, gridTemplateRows: rows ?? "minmax(0,1fr)" }}>{children}</div>;
}

function WetWell({ level }: { level: number }) {
  const col = level > 90 || level < 12 ? C.red : level > 80 ? C.amber : C.cyan;
  return (
    <div className="well" role="img" aria-label={`Wet well level ${level.toFixed(0)} percent`}>
      <div className="well-water" style={{ height: `${level}%`, background: `linear-gradient(${col}cc, ${col}66)` }}><span className="well-wave" style={{ background: col }} /></div>
      <i className="well-mark hh" style={{ bottom: "90%" }}>HH</i>
      <i className="well-mark" style={{ bottom: "62%" }}>Lead</i>
      <i className="well-mark" style={{ bottom: "30%" }}>Stop</i>
      <b className="well-v">{level.toFixed(0)}<small>%</small></b>
    </div>
  );
}

/* ───────────── process diagram — built from the station's own equipment ───────────── */
function Process({ s, hl }: { s: Station; hl?: string }) {
  const sp = s.spec;
  const n = sp.pumps;
  const dry = sp.style === "dry";
  const ys = dry ? (n === 3 ? [105, 225, 345] : [150, 300]) : [105];
  const mid = dry ? (ys[0] + ys[ys.length - 1]) / 2 : 255;
  const out = outflow(s);
  const flowing = out > 0;
  const lvl = (s.level / 100) * 248;
  const wy = 380 - lvl;
  const wellW = sp.wells === 2 ? 90 : 190;
  const wellXs = sp.wells === 2 ? [262, 362] : [262];
  const pc = (p: Pump) => (p.fault ? C.red : p.run ? C.green : C.neutral);
  const pumpX = (i: number) => 262 + (190 / (n + 1)) * (i + 1);
  const headerX = 700;
  const branchY = sp.mains === 2 ? [mid - 70, mid + 70] : [mid];
  return (
    <svg className="pid" viewBox="0 0 1000 460" role="img" aria-label={`Process diagram of ${sp.name}`}>
      <defs>
        <marker id="ar" markerUnits="userSpaceOnUse" markerWidth="16" markerHeight="16" refX="12" refY="8" orient="auto"><path d="M0 0L16 8L0 16z" fill={C.green} /></marker>
      </defs>

      {/* inlet + pre-treatment */}
      <text x="14" y="206" className="pid-t">INLET SEWER</text>
      <path d="M10 230 H138" className={`pipe ${s.inflow > 0 ? "flow" : ""}`} />
      <text x="14" y="262" className="pid-v">{fmt(s.inflow)} m³/h</text>
      {sp.screen === "bar" && (
        <g>
          <rect x="138" y="180" width="50" height="100" className="pid-box" />
          {[0, 1, 2, 3, 4, 5].map((i) => <line key={i} x1={147 + i * 7} y1="186" x2={147 + i * 7} y2="274" className="pid-l" />)}
          <text x="163" y="300" className="pid-t" textAnchor="middle">BAR SCREEN</text>
        </g>
      )}
      {sp.screen === "mech" && (
        <g>
          <rect x="132" y="170" width="76" height="120" rx="8" className="pid-box" />
          <g transform="translate(170 230)"><g className="spin slow">{[0, 60, 120, 180, 240, 300].map((a) => <line key={a} x1="0" y1="0" x2="0" y2="-34" className="pid-l" transform={`rotate(${a})`} />)}<circle r="34" fill="none" className="pid-l" /></g></g>
          <rect x="146" y="294" width="48" height="18" rx="3" className="pid-box" /><text x="170" y="308" className="pid-s" textAnchor="middle">bin</text>
          <text x="170" y="162" className="pid-t" textAnchor="middle">MECH. SCREEN</text>
        </g>
      )}
      {sp.screen === "grinder" && (
        <g>
          <rect x="132" y="180" width="76" height="100" rx="6" className="pid-box" />
          <g transform="translate(152 230)"><g className="spin">{[0, 45, 90, 135, 180, 225, 270, 315].map((a) => <rect key={a} x="-3" y="-20" width="6" height="9" fill={C.cyan} transform={`rotate(${a})`} />)}<circle r="13" fill="none" className="pid-l" /></g></g>
          <g transform="translate(190 230)"><g className="spin rev">{[0, 45, 90, 135, 180, 225, 270, 315].map((a) => <rect key={a} x="-3" y="-20" width="6" height="9" fill={C.cyan} transform={`rotate(${a})`} />)}<circle r="13" fill="none" className="pid-l" /></g></g>
          <text x="170" y="300" className="pid-t" textAnchor="middle">GRINDER</text>
        </g>
      )}
      <path d="M208 230 H262" className={`pipe ${s.inflow > 0 ? "flow" : ""}`} />

      {/* wet well(s) */}
      {wellXs.map((x, k) => (
        <g key={x}>
          <rect x={x} y="130" width={wellW} height="260" rx="6" className="pid-box" />
          <clipPath id={`wc${k}`}><rect x={x + 1} y="131" width={wellW - 2} height="258" rx="5" /></clipPath>
          <g clipPath={`url(#wc${k})`}>
            <rect x={x + 1} y={wy} width={wellW - 2} height={lvl + 8} fill={s.level > 90 ? C.red : C.cyan} opacity=".32" style={{ transition: "all 1.3s" }} />
            <path d={`M${x + 1} ${wy} q${wellW / 8} -7 ${wellW / 4} 0 t${wellW / 4} 0 t${wellW / 4} 0 t${wellW / 4} 0`} className="pid-wave" style={{ transition: "all 1.3s" }} />
          </g>
        </g>
      ))}
      {sp.wells === 2 && <g><path d="M352 230 H362" className="pipe" /><path d="M352 220 L352 240 M362 220 L362 240" className="pid-valve" /></g>}
      {[["HH", 90], ["LEAD", 62], ["STOP", 30]].map(([t, p]) => (
        <g key={t as string}><line x1="262" x2="452" y1={380 - (Number(p) / 100) * 248} y2={380 - (Number(p) / 100) * 248} className="pid-d" /><text x="458" y={384 - (Number(p) / 100) * 248} className="pid-s">{t}</text></g>
      ))}
      {dry ? (
        <text x="357" y="122" className="pid-t" textAnchor="middle">{sp.wells === 2 ? "WET WELL A + B" : "WET WELL"}{sp.wells === 1 ? "" : ` · ${s.level.toFixed(0)}%`}</text>
      ) : (
        <text x="466" y="128" className="pid-t">WET WELL · {s.level.toFixed(0)}%</text>
      )}
      {dry && sp.wells === 1 && <text x="357" y="262" className="pid-big" textAnchor="middle">{s.level.toFixed(0)}%</text>}
      <circle cx="300" cy="86" r="17" className="pid-i" /><text x="300" y="90" className="pid-iv" textAnchor="middle">LT</text>
      <text x="324" y="90" className="pid-v">{s.level.toFixed(1)} %</text>
      <line x1="300" y1="103" x2="300" y2="140" className="pid-d" />

      {/* pumps */}
      {dry && s.pumps.map((p, i) => {
        const y = ys[i];
        const on = p.run && !p.fault;
        return (
          <g key={p.id}>
            {hl === p.id && <circle cx="575" cy={y} r="48" className="hl-ring" />}
            <path d={`M452 ${y} H540`} className={`pipe ${on ? "flow" : ""}`} />
            <circle cx="575" cy={y} r="34" className="pid-pump" style={{ stroke: pc(p) }} />
            <g transform={`translate(575 ${y})`}><g className={on ? "spin" : ""}>{[0, 72, 144, 216, 288].map((a) => <path key={a} d="M0 0 L0 -22 Q9 -16 6 -6 Z" transform={`rotate(${a})`} fill={pc(p)} opacity=".85" />)}</g></g>
            <rect x="598" y={y - 52} width="46" height="22" rx="3" className="pid-box" style={{ stroke: pc(p) }} /><text x="621" y={y - 37} className="pid-t" textAnchor="middle">M</text>
            {sp.extras.includes("vfd") && <g><rect x="652" y={y - 52} width="40" height="22" rx="3" className="pid-box vfd" /><text x="672" y={y - 37} className="pid-s" textAnchor="middle">VFD</text></g>}
            <text x="575" y={y + 58} className="pid-t" textAnchor="middle">{p.id} · {p.fault ? "TRIPPED" : on ? `${p.hz.toFixed(1)} Hz` : "STOPPED"}</text>
            <path d={`M609 ${y} H${headerX}`} className={`pipe ${on ? "flow" : ""}`} />
            <path d={`M650 ${y - 9} L666 ${y} L650 ${y + 9} Z M682 ${y - 9} L666 ${y} L682 ${y + 9} Z`} className="pid-valve" />
          </g>
        );
      })}
      {!dry && s.pumps.map((p, i) => {
        const x = pumpX(i);
        const on = p.run && !p.fault;
        return (
          <g key={p.id}>
            {hl === p.id && <rect x={x - 28} y="296" width="56" height="84" rx="14" className="hl-ring" />}
            <rect x={x - 15} y="318" width="30" height="52" rx="10" className="pid-pump" style={{ stroke: pc(p) }} />
            <g transform={`translate(${x} 352)`}><g className={on ? "spin" : ""}>{[0, 120, 240].map((a) => <path key={a} d="M0 0 L0 -12 Q6 -8 4 -3 Z" transform={`rotate(${a})`} fill={pc(p)} opacity=".9" />)}</g></g>
            <path d={`M${x} 318 V105 H${headerX}`} className={`pipe ${on ? "flow" : ""}`} style={{ strokeWidth: 5 }} />
            <path d={`M${x - 8} 214 L${x} 228 L${x + 8} 214 Z M${x - 8} 242 L${x} 228 L${x + 8} 242 Z`} className="pid-valve" />
            {sp.extras.includes("vfd") && <g><rect x={x - 20} y="40" width="40" height="22" rx="3" className="pid-box vfd" /><text x={x} y="55" className="pid-s" textAnchor="middle">VFD</text><line x1={x} y1="62" x2={x} y2="100" className="pid-d" /></g>}
            <text x={x} y="408" className="pid-t" textAnchor="middle">{p.id}</text>
            <text x={x} y="424" className="pid-s" textAnchor="middle">{p.fault ? "TRIPPED" : on ? `${p.hz.toFixed(1)} Hz` : "STOPPED"}</text>
          </g>
        );
      })}

      {/* header → force main(s) */}
      {dry ? <path d={`M${headerX} ${ys[0]} V${ys[ys.length - 1]}`} className={`pipe ${flowing ? "flow" : ""}`} /> : <path d={`M${headerX} 105 V${mid}`} className={`pipe ${flowing ? "flow" : ""}`} />}
      {sp.mains === 1 ? (
        <>
          <path d={`M${headerX} ${mid} H984`} className={`pipe thick ${flowing ? "flow" : ""}`} markerEnd="url(#ar)" />
          <text x="845" y={mid - 18} className="pid-t" textAnchor="middle">FORCE MAIN → TREATMENT PLANT</text>
        </>
      ) : (
        <>
          <path d={`M${headerX} ${mid} H770 V${branchY[0]} H984`} className={`pipe thick ${flowing ? "flow" : ""}`} markerEnd="url(#ar)" />
          <path d={`M770 ${mid} V${branchY[1]} H984`} className={`pipe thick ${flowing ? "flow" : ""}`} markerEnd="url(#ar)" />
          <text x="880" y={branchY[0] - 14} className="pid-t" textAnchor="middle">MAIN A → PLANT A</text>
          <text x="880" y={branchY[1] + 28} className="pid-t" textAnchor="middle">MAIN B → PLANT B</text>
        </>
      )}
      {(() => { const fx = sp.mains === 2 ? 880 : headerX + 60; const fy = sp.mains === 2 ? mid - 6 : mid + 40; return (<><circle cx={fx} cy={fy} r="17" className="pid-i" /><text x={fx} y={fy + 4} className="pid-iv" textAnchor="middle">FT</text><text x={fx} y={fy + 34} className="pid-v" textAnchor="middle">{fmt(out)} m³/h</text></>); })()}
      {sp.mains === 1 && <><circle cx="880" cy={mid + 40} r="17" className="pid-i" /><text x="880" y={mid + 44} className="pid-iv" textAnchor="middle">PT</text><text x="880" y={mid + 74} className="pid-v" textAnchor="middle">{s.press.toFixed(1)} bar</text></>}

      {/* optional equipment */}
      {sp.extras.includes("surge") && (
        <g>
          <path d={`M${headerX + 38} ${mid} V${mid - 34}`} className="pipe" style={{ strokeWidth: 4 }} />
          <rect x={headerX + 18} y={mid - 104} width="40" height="70" rx="18" className="pid-box" />
          <text x={headerX + 38} y={mid - 64} className="pid-s" textAnchor="middle">{s.press.toFixed(1)}</text>
          <text x={headerX + 14} y={mid - 112} className="pid-t">SURGE VESSEL</text>
        </g>
      )}
      {sp.extras.includes("arv") && dry && (
        <g><path d={`M${headerX} ${ys[0]} V${ys[0] - 26}`} className="pipe" style={{ strokeWidth: 3 }} /><path d={`M${headerX - 9} ${ys[0] - 26} L${headerX + 9} ${ys[0] - 26} L${headerX} ${ys[0] - 42} Z`} className="pid-valve" /><text x={headerX + 16} y={ys[0] - 30} className="pid-s">AIR RELEASE</text></g>
      )}
      {sp.extras.includes("odor") && (
        <g>
          <rect x="300" y="20" width="120" height="44" rx="6" className="pid-box" />
          <g transform="translate(326 42)"><g className="spin">{[0, 120, 240].map((a) => <path key={a} d="M0 0 L0 -13 Q7 -9 4 -3 Z" transform={`rotate(${a})`} fill={C.cyan} />)}</g></g>
          <text x="372" y="46" className="pid-t" textAnchor="middle">ODOR CONTROL</text>
          <line x1="357" y1="64" x2="357" y2="130" className="pid-d" />
        </g>
      )}
      {sp.extras.includes("gen") && (
        <g>
          <rect x="14" y="360" width="116" height="50" rx="6" className="pid-box" />
          <text x="72" y="382" className="pid-t" textAnchor="middle">GENERATOR</text>
          <text x="72" y="400" className="pid-v" textAnchor="middle">STANDBY</text>
          <path d="M130 385 H196 V345 H262" className="pid-d" fill="none" />
          <text x="14" y="428" className="pid-s">backup power</text>
        </g>
      )}
      <text x="14" y="454" className="pid-s">{STYLE_NAME[sp.style]} pumps · {SCREEN_NAME[sp.screen]} · {sp.wells === 2 ? "twin wet well" : "single wet well"}</text>
    </svg>
  );
}

/* ───────────── pump curve ───────────── */
function PumpCurve({ s, flow }: { s: Station; flow: number }) {
  const { q, head } = s.spec;
  const data = Array.from({ length: 13 }, (_, i) => { const x = (i / 12) * q * 1.6; return { q: Math.round(x), h: Math.max(0, head - (head / (q * 1.55) ** 2) * x * x), sys: head * 0.3 + (head * 0.42 / q ** 2) * x * x }; });
  const op = data.reduce((best, d) => (Math.abs(d.q - flow) < Math.abs(best.q - flow) ? d : best), data[0]);
  return (
    <ResponsiveContainer width="100%" height="100%">
      <LineChart data={data} margin={{ top: 8, right: 12, left: -10, bottom: 0 }}>
        <CartesianGrid stroke={C.grid} strokeDasharray="3 3" />
        <XAxis dataKey="q" stroke={C.axis} fontSize={11} tickLine={false} unit=" m³/h" />
        <YAxis stroke={C.axis} fontSize={11} tickLine={false} axisLine={false} unit=" m" width={50} />
        <Tooltip contentStyle={{ background: "var(--panel-solid)", border: "1px solid var(--line)", color: "var(--text)", fontSize: 12 }} />
        <Line dataKey="h" name="Pump head" stroke={C.cyan} strokeWidth={2} dot={false} isAnimationActive={false} />
        <Line dataKey="sys" name="System curve" stroke={C.amber} strokeWidth={2} dot={false} isAnimationActive={false} />
        {flow > 0 && <ReferenceDot x={op.q} y={op.h} r={6} fill={C.white} stroke={C.green} strokeWidth={2} />}
      </LineChart>
    </ResponsiveContainer>
  );
}

/* ───────────── energy flow: grid power → stations → water, with efficiency ───────────── */
type FlowRow = { id: string; name: string; kw: number; flow: number; run: number; n: number };
const effTone = (e: number | null, avg: number) => (e === null ? C.neutral : e <= avg * 1.05 ? C.green : e <= avg * 1.2 ? C.amber : C.red);

function EnergyFlow({ rows, avg }: { rows: FlowRow[]; avg: number }) {
  const rowH = 46;
  const top = 46;
  const H = top + rows.length * rowH + 8;
  const gridH = rows.length * rowH - 8;
  const total = Math.max(1, rows.reduce((a, r) => a + r.kw, 0));
  let acc = 0;
  const maxE = 0.4;
  return (
    <svg className="pid big-t" viewBox={`0 0 1000 ${H}`} role="img" aria-label="Energy flow from the grid to each pumping station">
      <text x="20" y="22" className="pid-s">POWER IN</text>
      <text x="300" y="22" className="pid-s">STATION</text>
      <text x="650" y="22" className="pid-s" textAnchor="end">POWER</text>
      <text x="760" y="22" className="pid-s" textAnchor="end">WATER OUT m³/h</text>
      <text x="800" y="22" className="pid-s">kWh PER m³ · lower is better</text>
      <rect x="20" y={top} width="22" height={gridH} rx="4" fill={C.green} opacity=".85" />
      <text x="20" y={top + gridH + 18} className="pid-t">GRID {fmt(total)} kW</text>
      {rows.map((r, i) => {
        const y1 = top + i * rowH + (rowH - 8) / 2;
        const seg = Math.max(3, (r.kw / total) * gridH);
        const y0 = top + acc + seg / 2;
        acc += (r.kw / total) * gridH;
        const e = r.flow > 1 ? r.kw / r.flow : null;
        const col = effTone(e, avg);
        return (
          <g key={r.id}>
            <path d={`M42 ${y0} C 170 ${y0}, 170 ${y1}, 300 ${y1}`} fill="none" stroke={col} strokeWidth={Math.max(3, seg)} opacity=".45" />
            <rect x="300" y={y1 - 17} width="260" height="34" rx="8" className="pid-box" style={{ stroke: col }} />
            <text x="312" y={y1 + 4} className="pid-t">{r.id} · {r.name}</text>
            <text x="548" y={y1 + 4} className="pid-s" textAnchor="end">{r.run}/{r.n} on</text>
            <text x="650" y={y1 + 5} className="pid-v" textAnchor="end" style={{ fill: C.white }}>{fmt(r.kw)} kW</text>
            <text x="760" y={y1 + 5} className="pid-v" textAnchor="end" style={{ fill: C.cyan }}>{fmt(r.flow)}</text>
            <rect x="800" y={y1 - 6} width="150" height="12" rx="6" style={{ fill: "var(--track)" }} />
            {e !== null && <rect x="800" y={y1 - 6} width={Math.min(150, (e / maxE) * 150)} height="12" rx="6" fill={col} />}
            <line x1={800 + (avg / maxE) * 150} x2={800 + (avg / maxE) * 150} y1={y1 - 11} y2={y1 + 11} stroke={C.white} strokeWidth="2" />
            <text x="958" y={y1 + 5} className="pid-v" style={{ fill: col }}>{e === null ? "idle" : e.toFixed(2)}</text>
          </g>
        );
      })}
      <text x={800 + (avg / maxE) * 150} y={H - 2} className="pid-s" textAnchor="middle">network avg {avg.toFixed(2)} kWh/m³</text>
    </svg>
  );
}

function EnergyFindings({ rows, avg }: { rows: FlowRow[]; avg: number }) {
  const withE = rows.filter((r) => r.flow > 1).map((r) => ({ ...r, e: r.kw / r.flow }));
  if (!withE.length) return null;
  const best = [...withE].sort((a, b) => a.e - b.e)[0];
  const worst = [...withE].sort((a, b) => b.e - a.e)[0];
  const saving = Math.max(0, (worst.e - avg) * worst.flow);
  const pct = ((worst.e / avg - 1) * 100);
  return (
    <div className="findings">
      <div><span>Most efficient</span><b style={{ color: C.green }}>{best.id} · {best.name}</b><em>{best.e.toFixed(2)} kWh/m³</em></div>
      <div><span>Needs attention</span><b style={{ color: pct > 5 ? C.amber : C.green }}>{worst.id} · {worst.name}</b><em>{worst.e.toFixed(2)} kWh/m³ · {pct >= 0 ? "+" : ""}{pct.toFixed(0)} % vs average</em></div>
      <div><span>Possible saving</span><b>{fmt(saving, 1)} kW</b><em>if {worst.id} matched the average</em></div>
    </div>
  );
}

/* ───────────── guided tour of every pump ───────────── */
const TOUR_MS = 6500;
function TourBar({ st, steps, i, playing, onPrev, onNext, onToggle, onClose }: { st: Station[]; steps: { sid: string; pid: string }[]; i: number; playing: boolean; onPrev: () => void; onNext: () => void; onToggle: () => void; onClose: () => void }) {
  const stp = steps[i];
  const s = st.find((x) => sid(x) === stp.sid)!;
  const idx = s.pumps.findIndex((p) => p.id === stp.pid);
  const p = s.pumps[idx];
  const on = p.run && !p.fault;
  const sp = s.spec;
  const state = p.fault ? `Tripped on motor overload. Press Reset in the Pumps tab to restart it.` : on ? `Running at ${p.hz.toFixed(1)} Hz, drawing ${p.amps.toFixed(0)} A. Winding ${p.temp.toFixed(0)} °C, vibration ${p.vib.toFixed(1)} mm/s.` : `Stopped. It starts when the wet well passes ${idx === 0 ? "62" : "80"} % (now ${s.level.toFixed(0)} %).`;
  const done = i >= steps.length;
  return (
    <div className="tour" role="dialog" aria-label="Pump tour">
      <div className="tour-top">
        <span className="tour-n"><Route size={14} /> Pump {i + 1} of {steps.length}</span>
        <div className="tour-b">
          <button className="btn" onClick={onPrev} disabled={i === 0} aria-label="Previous pump"><ChevronLeft size={15} /></button>
          <button className="btn" onClick={onToggle} aria-label={playing ? "Pause tour" : "Play tour"}>{playing ? <Pause size={14} /> : <Play size={14} />}</button>
          <button className="btn" onClick={onNext} disabled={done} aria-label="Next pump"><ChevronRight size={15} /></button>
          <button className="btn" onClick={onClose} aria-label="End tour"><X size={14} /></button>
        </div>
      </div>
      <h4>{sid(s)} · {sp.name} — {p.id}: {ROLE(idx, sp.pumps)}</h4>
      <p>{STYLE_NAME[sp.style]} pump, rated {sp.q} m³/h at {sp.head} m. {state}</p>
      <p className="tour-x">This station has: {SCREEN_NAME[sp.screen].toLowerCase()}, {sp.wells === 2 ? "twin wet well" : "single wet well"}{sp.extras.length ? `, ${sp.extras.map((e) => EXTRA_NAME[e].toLowerCase()).join(", ")}` : ""}{sp.mains === 2 ? ", two force mains" : ""}.</p>
      <div className="tour-bar">{playing && <i key={i} style={{ animationDuration: `${TOUR_MS}ms` }} />}</div>
    </div>
  );
}

export default function Water() {
  const [st, setSt] = useState<Station[]>(init);
  const [sel, setSel] = useState("LS-01");
  const [tab, setTab] = useState<Tab>("overview");
  const [acked, setAcked] = useState<Set<string>>(new Set());
  const [tot, setTot] = useState<{ flow: number[]; kw: number[]; al: number[] }>({ flow: Array(40).fill(1500), kw: Array(40).fill(300), al: Array(40).fill(1) });
  const steps = useMemo(() => SPECS.flatMap((sp) => Array.from({ length: sp.pumps }, (_, i) => ({ sid: sp.id, pid: `P${i + 1}` }))), []);
  const [tour, setTour] = useState<{ on: boolean; i: number; playing: boolean }>({ on: false, i: 0, playing: true });

  useEffect(() => {
    const id = setInterval(() => {
      setSt((a) => {
        const n = a.map(step);
        const f = n.reduce((x, s) => x + outflow(s), 0);
        const k = n.reduce((x, s) => x + power(s), 0);
        const al = n.reduce((x, s) => x + alarmsOf(s).length, 0);
        setTot((t) => ({ flow: [...t.flow.slice(1), f], kw: [...t.kw.slice(1), k], al: [...t.al.slice(1), al] }));
        return n;
      });
    }, 1500);
    return () => clearInterval(id);
  }, []);

  // tour: show the process diagram of each station in turn and ring the pump being described
  useEffect(() => {
    if (!tour.on) return;
    setTab("process");
    setSel(steps[Math.min(tour.i, steps.length - 1)].sid);
  }, [tour.on, tour.i, steps]);
  useEffect(() => {
    if (!tour.on || !tour.playing) return;
    const t = setTimeout(() => setTour((x) => (x.i < steps.length - 1 ? { ...x, i: x.i + 1 } : { ...x, on: false, i: 0 })), TOUR_MS);
    return () => clearTimeout(t);
  }, [tour.on, tour.playing, tour.i, steps.length]);

  const cur = st.find((s) => sid(s) === sel) ?? st[0];
  const totals = useMemo(() => {
    const flow = st.reduce((a, s) => a + outflow(s), 0);
    const kw = st.reduce((a, s) => a + power(s), 0);
    const avg = st.reduce((a, s) => a + s.level, 0) / st.length;
    const pumps = st.flatMap((s) => s.pumps);
    const alarms: Alarm[] = st.flatMap((s) => alarmsOf(s).map((a) => ({ key: `${sid(s)}:${a.text}`, st: s, ...a })));
    return { flow, kw, avg, alarms, running: pumps.filter((p) => p.run && !p.fault).length, total: pumps.length, tripped: pumps.filter((p) => p.fault).length };
  }, [st]);

  const patch = (id: string, pid: string, f: (p: Pump) => Pump) => setSt((a) => a.map((s) => (sid(s) === id ? { ...s, pumps: s.pumps.map((p) => (p.id === pid ? f(p) : p)) } : s)));
  const out = outflow(cur);
  const kw = power(cur);
  const unacked = totals.alarms.filter((a) => !acked.has(a.key));
  const flowRows: FlowRow[] = st.map((x) => ({ id: sid(x), name: x.spec.name, kw: power(x), flow: outflow(x), run: running(x), n: x.spec.pumps }));
  const avgEff = totals.flow > 1 ? totals.kw / totals.flow : 0.2;
  const PumpBtns = ({ id, p }: { id: string; p: Pump }) =>
    p.fault ? (
      <button className="btn" onClick={() => patch(id, p.id, (x) => ({ ...x, fault: false, run: false, temp: 44 }))}><RotateCcw size={13} /> Reset</button>
    ) : (
      <>
        <button className="btn" onClick={() => patch(id, p.id, (x) => ({ ...x, auto: false, run: !x.run }))}><Power size={13} /> {p.run ? "Stop" : "Start"}</button>
        <button className={`btn ${p.auto ? "primary" : ""}`} onClick={() => patch(id, p.id, (x) => ({ ...x, auto: true }))}>Auto</button>
      </>
    );
  const picker = (
    <div className="chips">
      {st.map((s) => (<button key={sid(s)} className={`${sid(s) === sel ? "on" : ""} ${statusOf(s).tone}`} onClick={() => { setSel(sid(s)); if (tour.on) setTour((x) => ({ ...x, playing: false })); }}>{sid(s)}</button>))}
    </div>
  );
  const startTour = () => { setTour({ on: true, i: 0, playing: true }); setTab("process"); };
  const hl = tour.on ? steps[Math.min(tour.i, steps.length - 1)].pid : undefined;

  return (
    <div className={`bld water-root ${tour.on ? "touring" : ""}`}>
      <nav className="subnav" aria-label="Water management">
        {TABS.map(({ id, n, Icon }) => (<button key={id} className={tab === id ? "on" : ""} onClick={() => { if (tour.on) setTour({ on: false, i: 0, playing: true }); setTab(id); }}><Icon size={16} /> <span>{n}</span></button>))}
        <button className="tourbtn" onClick={startTour}><Route size={16} /> Start tour</button>
      </nav>

      <div className="bld-page">
        {tab === "overview" && (
          <div className="fit">
            <div className="kpi-row">
              <Kpi label="Stations online" value={`${st.length} / ${st.length}`} tone="ok" />
              <Kpi label="Total pumped flow" value={fmt(totals.flow)} unit="m³/h" tone="info" sub={`${totals.running} of ${totals.total} pumps running`} />
              <Kpi label="Pumping power" value={fmt(totals.kw)} unit="kW" tone="info" />
              <Kpi label="Avg wet-well level" value={totals.avg.toFixed(0)} unit="%" tone="ok" />
              <Kpi label="Active alarms" value={totals.alarms.length} tone={totals.alarms.length ? "bad" : "ok"} sub={`${unacked.length} unacknowledged`} />
            </div>
            <Body cols="1.3fr 1fr">
              <div className="col">
                <Card title="Station map" right={<span className="muted">select a station</span>} className="map-card" flush>
                  <div className="lsmap-wrap">
                    <div className="lsmap">
                      <img src="/district-map.jpg" alt="New Cairo district map" draggable={false} />
                      {st.map((s) => {
                        const t = statusOf(s);
                        return (
                          <button key={sid(s)} className={`lspin ${t.tone} ${sid(s) === sel ? "sel" : ""}`} style={{ left: `${s.spec.x}%`, top: `${s.spec.y}%` }} onClick={() => setSel(sid(s))} aria-label={`${s.spec.name}, ${t.label}`}>
                            <span className="lspin-dot" /><span className="lspin-l">{sid(s)}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </Card>
                <Card title="Stations" className="grow">
                  <Table
                    head={["Station", "Level", "Pumps", "m³/h", "Status"]}
                    rows={st.map((x) => [
                      <button key={sid(x)} className="link" onClick={() => setSel(sid(x))}>{sid(x)} · {x.spec.name}</button>,
                      <span key="l" className="lv"><Meter value={x.level} tone={x.level > 80 ? "bad" : "info"} /><b>{x.level.toFixed(0)}%</b></span>,
                      `${running(x)}/${x.spec.pumps}`, fmt(outflow(x)),
                      <Pill key="s" tone={statusOf(x).tone}>{statusOf(x).label}</Pill>,
                    ])}
                  />
                </Card>
              </div>
              <Card title={<>{sid(cur)} · {cur.spec.name}</>} right={<Pill tone={statusOf(cur).tone}>{statusOf(cur).label}</Pill>}>
                <div className="wtr-top">
                  <WetWell level={cur.level} />
                  <div className="wtr-kpis">
                    <Kpi label="Inflow" value={fmt(cur.inflow)} unit="m³/h" tone="info" />
                    <Kpi label="Discharge" value={fmt(out)} unit="m³/h" tone={out ? "ok" : "off"} />
                    <Kpi label="Pressure" value={cur.press.toFixed(1)} unit="bar" tone="ok" />
                    <Kpi label="Power" value={fmt(kw)} unit="kW" tone="info" />
                  </div>
                </div>
                <div className="pump-line">{cur.pumps.map((p) => (<span key={p.id} className={`pl ${p.fault ? "bad" : p.run ? "ok" : ""}`}>{p.id}<em>{p.fault ? "trip" : p.run ? "run" : "stop"}</em></span>))}</div>
                <h4 className="sub">Level trend (%)</h4>
                <div className="mini-chart"><Trend series={cur.hist} color={C.cyan} unit="%" domain={[0, 100]} /></div>
              </Card>
            </Body>
          </div>
        )}

        {tab === "process" && (
          <div className="fit">
            <div className="kpi-row">
              <Kpi label="Station" value={sid(cur)} tone="info" sub={cur.spec.name} />
              <Kpi label="Wet-well level" value={cur.level.toFixed(0)} unit="%" tone={cur.level > 80 ? "warn" : "ok"} />
              <Kpi label="Discharge" value={fmt(out)} unit="m³/h" tone={out ? "ok" : "off"} sub={`inflow ${fmt(cur.inflow)} m³/h`} />
              <Kpi label="Pumps running" value={`${running(cur)} / ${cur.spec.pumps}`} tone="ok" />
              <Kpi label="Specific energy" value={out ? (kw / out).toFixed(2) : "—"} unit="kWh/m³" tone="info" />
            </div>
            <Body cols="minmax(0,1fr) 290px">
              <Card title={`Process · ${sid(cur)} ${cur.spec.name}`} right={picker}><Process s={cur} hl={hl} /></Card>
              <Card title="This station" right={<Pill tone={statusOf(cur).tone}>{statusOf(cur).label}</Pill>}>
                <dl className="spec">
                  <div><dt>Pump type</dt><dd>{STYLE_NAME[cur.spec.style]}</dd></div>
                  <div><dt>Pumps</dt><dd>{cur.spec.pumps} × {cur.spec.q} m³/h</dd></div>
                  <div><dt>Head</dt><dd>{cur.spec.head} m</dd></div>
                  <div><dt>Pre-treatment</dt><dd>{SCREEN_NAME[cur.spec.screen]}</dd></div>
                  <div><dt>Wet well</dt><dd>{cur.spec.wells === 2 ? "Twin (A + B)" : "Single"}</dd></div>
                  <div><dt>Force mains</dt><dd>{cur.spec.mains}</dd></div>
                  <div><dt>Extras</dt><dd>{cur.spec.extras.length ? cur.spec.extras.map((e) => EXTRA_NAME[e]).join(", ") : "—"}</dd></div>
                </dl>
                <div className="pumpctl">
                  {cur.pumps.map((p, i) => (
                    <div key={p.id} className={`pc ${hl === p.id ? "hl" : ""}`}>
                      <div><b>{p.id}</b><em>{ROLE(i, cur.spec.pumps)}</em></div>
                      <span className="rowbtn"><PumpBtns id={sid(cur)} p={p} /></span>
                    </div>
                  ))}
                </div>
              </Card>
            </Body>
          </div>
        )}

        {tab === "pumps" && (
          <div className="fit">
            <div className="kpi-row">
              <Kpi label="Pumps running" value={`${totals.running} / ${totals.total}`} tone="ok" />
              <Kpi label="Total flow" value={fmt(totals.flow)} unit="m³/h" tone="info" />
              <Kpi label="Tripped" value={totals.tripped} tone={totals.tripped ? "bad" : "ok"} sub="reset from the table" />
              <Kpi label="Avg speed" value={(st.flatMap((s) => s.pumps).filter((p) => p.run && !p.fault).reduce((a, p) => a + p.hz, 0) / Math.max(1, totals.running)).toFixed(1)} unit="Hz" tone="info" />
              <Kpi label="Network power" value={fmt(totals.kw)} unit="kW" tone="info" />
            </div>
            <Body cols="1.5fr 1fr" rows="1fr 1fr">
              <Card title="All pumps and where they are" right={picker} className="span2">
                <Table
                  head={["Pump", "Location", "State", "Hz", "A", "Control"]}
                  rows={st.flatMap((s) => s.pumps.map((p, i) => [
                    <button key={`${sid(s)}${p.id}`} className="link" onClick={() => setSel(sid(s))}>{sid(s)} · {p.id}</button>,
                    <span key="loc" className="loc"><b>{s.spec.name}</b><em>{posName(s.spec, i)} · {coordText(s.spec)}</em></span>,
                    <Pill key="s" tone={p.fault ? "bad" : p.run ? "ok" : "off"}>{p.fault ? "Tripped" : p.run ? "Running" : "Stopped"}</Pill>,
                    p.run && !p.fault ? p.hz.toFixed(1) : "—", p.run && !p.fault ? p.amps.toFixed(0) : "—",
                    <span key="b" className="rowbtn"><PumpBtns id={sid(s)} p={p} /></span>,
                  ]))}
                />
              </Card>
              <Card title={`Pump curve · ${sid(cur)}`} right={<span className="muted">white dot = working point</span>}><PumpCurve s={cur} flow={out / Math.max(1, running(cur))} /></Card>
              <Card title="Pump locations" right={<span className="muted">dots = pumps (green run · grey stop · red trip)</span>} flush className="locmap-card">
                <div className="lsmap-wrap">
                  <div className="lsmap">
                    <img src="/district-map.jpg" alt="New Cairo district map" draggable={false} />
                    {st.map((s) => (
                      <button key={sid(s)} className={`pcluster ${sid(s) === sel ? "sel" : ""}`} style={{ left: `${s.spec.x}%`, top: `${s.spec.y}%` }} onClick={() => setSel(sid(s))} aria-label={`${s.spec.name} pumps`}>
                        <span className="pc-dots">{s.pumps.map((p) => <i key={p.id} className={p.fault ? "bad" : p.run ? "ok" : ""} />)}</span>
                        <span className="pc-l">{sid(s)}</span>
                      </button>
                    ))}
                  </div>
                </div>
              </Card>
            </Body>
          </div>
        )}

        {tab === "energy" && (
          <div className="fit">
            <div className="kpi-row">
              <Kpi label="Pumping power" value={fmt(totals.kw)} unit="kW" tone="info" />
              <Kpi label="Energy today" value={fmt(st.reduce((a, s) => a + s.kwhToday, 0))} unit="kWh" tone="info" />
              <Kpi label="Specific energy" value={totals.flow ? (totals.kw / totals.flow).toFixed(2) : "—"} unit="kWh/m³" tone="ok" />
              <Kpi label="Power factor" value="0.94" tone="ok" />
              <Kpi label="Most efficient" value={sid([...st].sort((a, b) => power(a) / Math.max(1, outflow(a)) - power(b) / Math.max(1, outflow(b)))[0])} tone="info" sub="lowest kWh/m³" />
            </div>
            <Body cols="1.3fr 1fr" rows="1fr 1fr">
              <Card title="Where the pumping energy goes" right={<span className="muted">band width = power used · bar = energy per m³ of water</span>} className="span2">
                <EnergyFlow rows={flowRows} avg={avgEff} />
                <EnergyFindings rows={flowRows} avg={avgEff} />
              </Card>
              <Card title="Energy share by station">
                {(() => {
                  const tot = st.reduce((a, x) => a + x.kwhToday, 0);
                  const sorted = [...st].sort((a, b) => b.kwhToday - a.kwhToday);
                  const top = sorted.slice(0, 5);
                  const rest = sorted.slice(5).reduce((a, x) => a + x.kwhToday, 0);
                  const cols = [C.cyan, C.green, C.amber, C.purple, C.red];
                  return <Donut data={[...top.map((x, i) => ({ name: sid(x), v: (x.kwhToday / tot) * 100, color: cols[i] })), { name: "Other stations", v: (rest / tot) * 100, color: C.neutral }]} />;
                })()}
              </Card>
              <Card title="Energy today by station (kWh)"><Bars data={st.map((s) => ({ name: sid(s).replace("LS-", ""), v: Math.round(s.kwhToday) }))} color={C.green} unit="kWh" /></Card>
            </Body>
          </div>
        )}

        {tab === "alarms" && (
          <div className="fit">
            <div className="kpi-row">
              <Kpi label="Active alarms" value={totals.alarms.length} tone={totals.alarms.length ? "warn" : "ok"} sub={`${unacked.length} unacknowledged`} />
              <Kpi label="Critical" value={totals.alarms.filter((a) => a.sev === "bad").length} tone="bad" />
              <Kpi label="Warnings" value={totals.alarms.filter((a) => a.sev === "warn").length} tone="warn" />
              <Kpi label="Notices" value={totals.alarms.filter((a) => a.sev === "info").length} tone="info" sub="no action needed yet" />
              <Kpi label="Acknowledged" value={totals.alarms.filter((a) => acked.has(a.key)).length} tone="ok" />
            </div>
            <Body cols="1.6fr 1fr" rows="1fr 1fr">
              <Card title="Active alarms" right={totals.alarms.length ? <button className="btn" onClick={() => setAcked(new Set(totals.alarms.map((a) => a.key)))}>Acknowledge all</button> : undefined} className="span2">
                {totals.alarms.length === 0 ? <p className="muted pad">No active alarms. Stop a pump in manual mode to raise one.</p> : (
                  <Table head={["Station", "Alarm", "Since", "Severity", ""]} rows={[...totals.alarms].sort((a, b) => ({ bad: 0, warn: 1, info: 2, ok: 3, off: 4 }[a.sev] - { bad: 0, warn: 1, info: 2, ok: 3, off: 4 }[b.sev])).map((a) => [
                    <button key={a.key} className="link" onClick={() => { setSel(sid(a.st)); setTab("process"); }}>{sid(a.st)} · {a.st.spec.name}</button>, a.text, a.since,
                    <Pill key="p" tone={a.sev}>{a.sev === "bad" ? "Critical" : a.sev === "warn" ? "Warning" : "Notice"}</Pill>,
                    acked.has(a.key) ? <span key="k" className="muted">Acknowledged</span> : <button key="k" className="btn" onClick={() => setAcked((x) => new Set(x).add(a.key))}>Acknowledge</button>,
                  ])} />
                )}
              </Card>
              <Card title="Alarms by station"><Bars data={st.map((s) => ({ name: sid(s).replace("LS-", ""), v: alarmsOf(s).length }))} color={C.amber} unit="alarms" /></Card>
              <Card title="Alarm count over time"><Trend series={tot.al} color={C.red} /></Card>
            </Body>
          </div>
        )}
      </div>

      {tour.on && (
        <TourBar st={st} steps={steps} i={Math.min(tour.i, steps.length - 1)} playing={tour.playing}
          onPrev={() => setTour((x) => ({ ...x, i: Math.max(0, x.i - 1) }))}
          onNext={() => setTour((x) => ({ ...x, i: Math.min(steps.length - 1, x.i + 1) }))}
          onToggle={() => setTour((x) => ({ ...x, playing: !x.playing }))}
          onClose={() => setTour({ on: false, i: 0, playing: true })} />
      )}
    </div>
  );
}
