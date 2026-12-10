import { useEffect, useMemo, useState } from "react";
import { ArrowRight, Zap } from "lucide-react";
import { Card, Kpi, Meter, Pill } from "./ui";
import { clockNow } from "./live";

type BayKind = "std" | "ev" | "res" | "acc";
type Bay = { id: string; kind: BayKind; taken: boolean; car: number; flash: number };
type Level = { id: string; name: string; bays: Bay[] };

const COLS = 12;
const ROWS = 4;
const CAR_COLORS = ["#3ec6e0", "#5aa9e6", "#8ea6bb", "#c9d7e3", "#2f9fb8"];
const PLATES = ["س ص ع 4821", "ن ع ب 2417", "ق م ر 9035", "أ ب ج 1180", "ه ط ل 7764", "ك م ن 3302", "ر ع د 6159", "ج و م 2874"];
const pick = <T,>(a: T[]) => a[Math.floor(Math.random() * a.length)];

function makeLevel(id: string, name: string, fill: number): Level {
  const bays: Bay[] = [];
  for (let r = 0; r < ROWS; r++)
    for (let c = 0; c < COLS; c++) {
      let kind: BayKind = "std";
      if (r === 0 && c < 2) kind = "acc";
      else if (r === 0 && c >= COLS - 3) kind = "ev";
      else if (r === 3 && c < 2) kind = "res";
      const taken = kind !== "std" ? Math.random() < 0.35 : Math.random() < fill;
      bays.push({ id: `${"ABCD"[r]}${c + 1}`, kind, taken, car: Math.floor(Math.random() * CAR_COLORS.length), flash: 0 });
    }
  return { id, name, bays };
}

const GATES = [
  { id: "Entry A", dir: "in" },
  { id: "Entry B", dir: "in" },
  { id: "Exit A", dir: "out" },
  { id: "Exit B", dir: "out" },
  { id: "Visitors", dir: "in" },
];

/** Top-down drawing of one parking level. */
function LotMap({ level }: { level: Level }) {
  const bw = 62;
  const bh = 64;
  const gx = 7;
  const x0 = 62;
  const rowY = [46, 114, 276, 344];
  return (
    <svg className="lot" viewBox="0 0 940 460" role="img" aria-label={`${level.name} parking map`}>
      {/* asphalt + aisles */}
      <rect x="6" y="6" width="928" height="448" rx="10" className="lot-bg" />
      <rect x="40" y="190" width="860" height="76" className="lot-aisle" />
      <line x1="48" y1="228" x2="892" y2="228" className="lot-dash" />
      {/* entry / exit */}
      <g className="lot-gate in"><rect x="6" y="196" width="40" height="64" rx="4" /><text x="26" y="232" textAnchor="middle">IN</text></g>
      <g className="lot-gate out"><rect x="894" y="196" width="40" height="64" rx="4" /><text x="914" y="232" textAnchor="middle">OUT</text></g>
      {[120, 330, 540, 750].map((x) => (
        <path key={x} d={`M${x} 228 h26 m-8 -8 l8 8 l-8 8`} className="lot-arrow" />
      ))}
      {level.bays.map((b, i) => {
        const r = Math.floor(i / COLS);
        const c = i % COLS;
        const x = x0 + c * (bw + gx);
        const y = rowY[r];
        return (
          <g key={b.id} className={`bay ${b.kind} ${b.taken ? "taken" : "free"} ${b.flash ? "flash" : ""}`}>
            <title>{`${b.id} · ${b.taken ? "occupied" : "free"}${b.kind === "ev" ? " · EV charging" : b.kind === "acc" ? " · accessible" : b.kind === "res" ? " · reserved" : ""}`}</title>
            <rect x={x} y={y} width={bw} height={bh} rx="5" className="bay-box" />
            {b.taken ? (
              <g transform={`translate(${x + 10} ${y + 6})`}>
                <g className="car">
                  <rect width="42" height="52" rx="9" fill={CAR_COLORS[b.car]} />
                  <rect x="6" y="9" width="30" height="12" rx="4" className="car-glass" />
                  <rect x="6" y="33" width="30" height="9" rx="4" className="car-glass" />
                </g>
              </g>
            ) : (
              <text x={x + bw / 2} y={y + bh / 2 + 6} textAnchor="middle" className="bay-p">
                {b.kind === "ev" ? "⚡" : b.kind === "acc" ? "♿" : b.kind === "res" ? "R" : "P"}
              </text>
            )}
            {b.taken && b.kind !== "std" && (
              <text x={x + bw - 9} y={y + 15} textAnchor="middle" className="bay-tag">{b.kind === "ev" ? "⚡" : b.kind === "acc" ? "♿" : "R"}</text>
            )}
            <text x={x + 4} y={y + bh - 4} className="bay-id">{b.id}</text>
          </g>
        );
      })}
    </svg>
  );
}

export default function Parking() {
  const [levels, setLevels] = useState<Level[]>(() => [makeLevel("B2", "Basement 2", 0.86), makeLevel("B1", "Basement 1", 0.7), makeLevel("GF", "Ground", 0.6), makeLevel("V", "Visitors", 0.5)]);
  const [sel, setSel] = useState("B1");
  const [plates, setPlates] = useState<Record<string, string>>(() => Object.fromEntries(GATES.map((g, i) => [g.id, PLATES[i]])));
  const [hourly, setHourly] = useState({ in: 96, out: 88 });

  useEffect(() => {
    const id = setInterval(() => {
      setLevels((ls) =>
        ls.map((l) => {
          const bays = l.bays.map((b) => (b.flash ? { ...b, flash: b.flash - 1 } : b));
          for (let k = 0; k < 2; k++) {
            const i = Math.floor(Math.random() * bays.length);
            if (bays[i].kind === "res") continue;
            bays[i] = { ...bays[i], taken: !bays[i].taken, flash: 2, car: Math.floor(Math.random() * CAR_COLORS.length) };
          }
          return { ...l, bays };
        }),
      );
      setPlates((p) => ({ ...p, [pick(GATES).id]: pick(PLATES) }));
      setHourly((h) => ({ in: h.in + (Math.random() < 0.5 ? 1 : 0), out: h.out + (Math.random() < 0.4 ? 1 : 0) }));
    }, 2200);
    return () => clearInterval(id);
  }, []);

  const cur = levels.find((l) => l.id === sel) ?? levels[0];
  const stats = useMemo(() => {
    const all = levels.flatMap((l) => l.bays);
    const taken = all.filter((b) => b.taken).length;
    const ev = all.filter((b) => b.kind === "ev");
    return { total: all.length, taken, free: all.length - taken, pct: Math.round((taken / all.length) * 100), evFree: ev.filter((b) => !b.taken).length, ev: ev.length };
  }, [levels]);

  return (
    <div className="fit">
      <div className="kpi-row">
        <Kpi label="Free bays" value={stats.free} tone="ok" sub={`of ${stats.total} bays`} />
        <Kpi label="Occupied" value={stats.taken} tone="info" sub="right now" />
        <Kpi label="Occupancy" value={stats.pct} unit="%" tone={stats.pct > 85 ? "warn" : "ok"} sub={stats.pct > 85 ? "almost full" : "plenty of space"} />
        <Kpi label="EV bays free" value={`${stats.evFree} / ${stats.ev}`} tone="ok" sub="charging bays" />
        <Kpi label="Vehicles this hour" value={hourly.in + hourly.out} tone="info" sub={`${hourly.in} in · ${hourly.out} out`} />
      </div>

      <div className="fit-body park-body">
        <Card title={`Parking map · ${cur.name}`} right={<span className="muted">live — bays update as cars come and go</span>}>
          <div className="lot-wrap"><LotMap level={cur} /></div>
          <div className="legend lot-legend">
            <span><i className="lg free" /> Free</span>
            <span><i className="lg taken" /> Occupied</span>
            <span><i className="lg ev" /> ⚡ EV charging</span>
            <span><i className="lg acc" /> ♿ Accessible</span>
            <span><i className="lg res" /> R Reserved</span>
          </div>
        </Card>

        <div className="park-side">
          <Card title="Levels" right={<span className="muted">click to show on the map</span>}>
            <div className="levels">
              {levels.map((l) => {
                const t = l.bays.filter((b) => b.taken).length;
                const p = Math.round((t / l.bays.length) * 100);
                return (
                  <button key={l.id} className={`level ${l.id === sel ? "on" : ""}`} onClick={() => setSel(l.id)}>
                    <span className="level-n">{l.name}</span>
                    <Meter value={p} tone={p > 85 ? "warn" : "info"} />
                    <span className="level-free"><b>{l.bays.length - t}</b> free</span>
                    <span className="level-p">{p}%</span>
                  </button>
                );
              })}
            </div>
          </Card>
          <Card title="Gates" right={<span className="muted">last plate read</span>} className="grow">
            <ul className="gates">
              {GATES.map((g) => (
                <li key={g.id}>
                  <span className={`gdir ${g.dir}`}>{g.dir === "in" ? <ArrowRight size={14} /> : <ArrowRight size={14} style={{ transform: "rotate(180deg)" }} />}</span>
                  <b>{g.id}</b>
                  <span className="plate" dir="rtl">{plates[g.id]}</span>
                  <Pill tone="ok">Open</Pill>
                </li>
              ))}
            </ul>
            <p className="muted gnote"><Zap size={12} /> Plate recognition (ANPR) · updated {clockNow()}</p>
          </Card>
        </div>
      </div>
    </div>
  );
}

