import { useEffect, useRef, useState, type ReactNode } from "react";
import { Car, Cctv as CctvIcon, DoorOpen, Droplets, Flame, Maximize2, Server, Thermometer, Zap, Box as BoxIcon } from "lucide-react";
import { Bars, C, Card, Donut, Gauge, Kpi, MultiTrend, Pill, Table, Trend, type Tone } from "./ui";
import { clockNow, fmt, useSeries, walk } from "./live";
import TwinPage from "./TwinPage";
import Parking from "./Parking";
import { useCams, type Cam } from "./cams";
import { DataCenterDiagram, EnergyDiagram, GasDiagram, WaterDiagram } from "./Diagrams";

type SysId = "twin" | "dc" | "bms" | "cctv" | "acs" | "park" | "util";
const SYSTEMS: { id: SysId; name: string; Icon: typeof Server }[] = [
  { id: "twin", name: "Digital Twin", Icon: BoxIcon },
  { id: "dc", name: "Data Center", Icon: Server },
  { id: "bms", name: "BMS", Icon: Thermometer },
  { id: "cctv", name: "CCTV", Icon: CctvIcon },
  { id: "acs", name: "Access Control", Icon: DoorOpen },
  { id: "park", name: "Parking", Icon: Car },
  { id: "util", name: "Utilities", Icon: Zap },
];

const pick = <T,>(a: T[]) => a[Math.floor(Math.random() * a.length)];
function Body({ cols, rows, children }: { cols: string; rows?: string; children: ReactNode }) {
  return (
    <div className="fit-body" style={{ gridTemplateColumns: cols, gridTemplateRows: rows ?? "minmax(0,1fr)" }}>
      {children}
    </div>
  );
}

function useGrid(n: number, base: number, spread: number, min: number, max: number, step: number) {
  const [g, setG] = useState(() => Array.from({ length: n }, () => base + (Math.random() - 0.5) * spread));
  useEffect(() => {
    const id = setInterval(() => setG((a) => a.map((v) => walk(v, min, max, step))), 2200);
    return () => clearInterval(id);
  }, [min, max, step]);
  return g;
}

/* ───────────── Data Center ───────────── */
function DataCenter() {
  const it = useSeries(412, 380, 450, 6);
  const cool = useSeries(168, 150, 190, 3);
  const temp = useSeries(23.4, 21.8, 25.4, 0.25);
  const ups = useSeries(53, 48, 58, 0.6);
  const racks = useGrid(40, 24, 4, 20, 31, 0.35);
  const pue = (it.value + cool.value + 34) / it.value;
  const heat = (t: number) => (t > 30 ? C.red : t > 27.5 ? C.amber : t > 23.5 ? C.green : C.cyan);
  return (
    <div className="fit">
      <div className="kpi-row">
        <Kpi label="IT load" value={fmt(it.value)} unit="kW" tone="info" sub="of 600 kW" />
        <Kpi label="PUE" value={pue.toFixed(2)} tone={pue < 1.6 ? "ok" : "warn"} sub="target < 1.5" />
        <Kpi label="Cold aisle" value={temp.value.toFixed(1)} unit="°C" tone={temp.value < 25 ? "ok" : "warn"} sub="limit 27 °C" />
        <Kpi label="UPS battery" value="100" unit="%" tone="ok" sub="runtime 18 min" />
        <Kpi label="Active alarms" value="1" tone="bad" sub="Rack B4 hot" />
      </div>
      <Body cols="1.75fr 1fr">
        <Card title="Power and cooling process" right={<span className="muted">live flow</span>}>
          <DataCenterDiagram it={it.value} cold={temp.value} ups={ups.value} pue={pue} />
        </Card>
        <Card title="Rack temperatures (°C)">
          <div className="heat">
            {racks.map((t, i) => (<div key={i} className="heat-c" style={{ background: heat(t), ["--n" as string]: i }} title={`Rack ${i + 1}: ${t.toFixed(1)} °C`}>{t.toFixed(0)}</div>))}
          </div>
          <div className="legend"><span><i style={{ background: C.cyan }} /> cool</span><span><i style={{ background: C.green }} /> normal</span><span><i style={{ background: C.amber }} /> warm</span><span><i style={{ background: C.red }} /> hot</span></div>
        </Card>
      </Body>
    </div>
  );
}

/* ───────────── BMS ───────────── */
function Bms() {
  const avg = useSeries(23.1, 22, 24.6, 0.12);
  const kw = useSeries(640, 560, 760, 14);
  const outT = useSeries(33, 30, 37, 0.3);
  const fl = useGrid(7, 23, 2.4, 21, 26.5, 0.2);
  const chwS = useSeries(6.4, 5.8, 7.2, 0.08);
  const floors = ["Roof", "Level 5", "Level 4", "Level 3", "Level 2", "Level 1", "Ground"];
  const pos = (t: number) => `${Math.max(0, Math.min(100, ((t - 20) / 8) * 100))}%`;
  return (
    <div className="fit">
      <div className="kpi-row">
        <Kpi label="Indoor temp" value={avg.value.toFixed(1)} unit="°C" tone="ok" sub="setpoint 23 °C" />
        <Kpi label="Outdoor temp" value={outT.value.toFixed(0)} unit="°C" tone="info" />
        <Kpi label="HVAC power" value={fmt(kw.value)} unit="kW" tone="info" />
        <Kpi label="AHUs running" value="8 / 8" tone="ok" />
        <Kpi label="Active alarms" value="1" tone="warn" sub="AHU-2 filter" />
      </div>
      <Body cols="1fr 1fr">
        <Card title="Temperature by floor" right={<span className="muted">line = 23 °C setpoint</span>}>
          <div className="floors">
            {floors.map((f, i) => {
              const t = fl[i];
              const tone = t > 25.5 ? C.amber : t < 21.5 ? C.cyan : C.green;
              return (
                <div key={f} className="frow">
                  <span className="fname">{f}</span>
                  <div className="ftrack"><i className="fset" style={{ left: pos(23) }} /><i className="fdot" style={{ left: pos(t), background: tone }} /></div>
                  <b style={{ color: tone }}>{t.toFixed(1)}°</b>
                </div>
              );
            })}
          </div>
        </Card>
        <Card title="Indoor temperature (°C)">
          <Trend series={avg.series} color={C.green} unit="°C" domain={[21, 26]} />
          <div className="gauges">
            <Gauge value={chwS.value} min={4} max={10} unit="°C" label="Chilled water out" tone="info" />
            <Gauge value={12.1} min={6} max={16} unit="°C" label="Chilled water back" tone="info" />
            <Gauge value={68} unit="%" label="Chiller load" tone="ok" />
          </div>
        </Card>
      </Body>
    </div>
  );
}

/* ───────────── CCTV (real footage) ───────────── */
function Feed({ cam, big, onClick }: { cam: Cam; big?: boolean; onClick?: () => void }) {
  const [, set] = useState(0);
  const v = useRef<HTMLVideoElement>(null);
  useEffect(() => { v.current?.play().catch(() => undefined); const id = setInterval(() => set((x) => x + 1), 1000); return () => clearInterval(id); }, []);
  return (
    <button className={`feed ${big ? "big" : ""}`} onClick={onClick} aria-label={`Open ${cam.name}`}>
      <video ref={v} src={cam.src} autoPlay muted loop playsInline preload="auto" style={cam.fit ? { objectPosition: cam.fit } : undefined} />
      <span className="feed-top"><i /> LIVE</span>
      <span className="feed-time">{clockNow()}</span>
      <span className="feed-l"><b>{cam.name}</b><em>{cam.id} · {cam.where}</em></span>
      {!big && <Maximize2 className="feed-max" size={14} />}
    </button>
  );
}

function Cctv() {
  const CAMS = useCams();
  const [focus, setFocus] = useState<number | null>(null);
  const outside: Record<string, string[]> = { Street: ["Vehicle count rising", "Pedestrians crossing", "Congestion detected", "Vehicle stopped"], Parking: ["Vehicle entering", "Vehicle leaving", "Bay occupied", "Line crossing"], Zone: ["Truck entering", "Forklift activity", "Person in zone", "Gate opened"], Entrance: ["Crowd gathering", "Person detected", "Gate opened", "Person detected"], Plaza: ["Pedestrians crossing", "Person detected", "Person detected", "Light level change"] };
  const inside = ["Person detected", "Door opened", "Motion after hours", "Person detected"];
  const base: [string, string, Tone][] = CAMS.slice(0, 4).map((c, i) => [(outside[c.where] ?? inside)[i % 4], c.name, i === 2 ? "warn" : "info"]);
  const events: [string, string, Tone][] = [base[0], base[1], ["Camera video loss", "CAM-011 · Level 3 corridor", "bad"], base[2], base[3]];
  return (
    <div className="fit">
      <div className="kpi-row">
        <Kpi label="Cameras online" value="127 / 128" tone="warn" sub="CAM-011 offline" />
        <Kpi label="Recording" value="127" tone="ok" sub="30 days kept" />
        <Kpi label="Storage used" value="68" unit="%" tone="ok" />
        <Kpi label="Events today" value="38" tone="info" />
      </div>
      <div className="fit-body cctv-body">
        <Card title="Live view" right={<span className="muted">{focus === null ? `${CAMS.length} of 128 cameras · click to enlarge` : "click the big picture to go back"}</span>} flush className="feeds-card">
          <div className={`feeds ${focus !== null ? "focus" : ""}`}>
            {focus === null
              ? CAMS.map((c, i) => <Feed key={c.id} cam={c} onClick={() => setFocus(i)} />)
              : [<Feed key="big" cam={CAMS[focus]} big onClick={() => setFocus(null)} />, <div key="th" className="thumbs">{CAMS.map((c, i) => (i === focus ? null : <Feed key={c.id} cam={c} onClick={() => setFocus(i)} />))}</div>]}
          </div>
          <p className="credit">Demo footage: site views and Mixkit free stock video · each camera uses a different clip</p>
        </Card>
        <Card title="Latest events">
          <ul className="events">
            {events.map(([e, c, t], i) => (
              <li key={e}><span className="ev-t">{`${clockNow().slice(0, 5)}:${String(10 + i * 9).padStart(2, "0")}`}</span><div><b>{e}</b><em>{c}</em></div><Pill tone={t}>{t === "bad" ? "Alarm" : t === "warn" ? "Check" : "Info"}</Pill></li>
            ))}
          </ul>
        </Card>
      </div>
    </div>
  );
}

/* ───────────── Access ───────────── */
const DOORS = ["Main Entrance", "Lobby Turnstile 1", "Lobby Turnstile 2", "Server Room", "Executive Floor", "Parking Gate", "Loading Bay", "Roof Access", "Archive", "Control Room"];
function Access() {
  const [feed, setFeed] = useState<{ t: string; door: string; badge: string; r: "Granted" | "Denied" | "Held open" }[]>(() =>
    Array.from({ length: 8 }, (_, i) => ({ t: `08:${String(41 + i).padStart(2, "0")}:${String((i * 17) % 60).padStart(2, "0")}`, door: DOORS[i], badge: `#${20400 + i * 37}`, r: "Granted" as const })),
  );
  useEffect(() => {
    const id = setInterval(() => {
      const roll = Math.random();
      setFeed((f) => [{ t: clockNow(), door: pick(DOORS), badge: `#${20000 + Math.floor(Math.random() * 900)}`, r: roll < 0.88 ? "Granted" : roll < 0.97 ? "Denied" : "Held open" } as const, ...f].slice(0, 8));
    }, 2600);
    return () => clearInterval(id);
  }, []);
  const hours = ["6", "7", "8", "9", "10", "11", "12", "13", "14", "15"].map((h, i) => ({ name: `${h}:00`, v: [80, 260, 610, 420, 190, 150, 240, 200, 140, 120][i] }));
  return (
    <div className="fit">
      <div className="kpi-row">
        <Kpi label="Doors online" value="64 / 64" tone="ok" />
        <Kpi label="Entries today" value="1,284" tone="info" />
        <Kpi label="Access denied" value="17" tone="warn" sub="1.3 % of entries" />
        <Kpi label="Door alarms" value="1" tone="bad" sub="UPS room held open" />
        <Kpi label="Visitors on site" value="46" tone="info" />
      </div>
      <Body cols="1.1fr 1fr">
        <Card title="Live access events">
          <Table head={["Time", "Door", "Badge", "Result"]} rows={feed.map((e, i) => [e.t, e.door, e.badge, <Pill key={i} tone={e.r === "Granted" ? "ok" : e.r === "Denied" ? "bad" : "warn"}>{e.r}</Pill>])} />
        </Card>
        <Card title="Entries by hour"><Bars data={hours} color={C.cyan} /></Card>
      </Body>
    </div>
  );
}

/* ───────────── Utilities ───────────── */
type UtilId = "energy" | "water" | "gas";

function Utilities() {
  const [u, setU] = useState<UtilId>("energy");
  const demand = useSeries(1860, 1600, 2250, 40);
  const solar = useSeries(310, 240, 380, 12);
  const pf = useSeries(0.96, 0.93, 0.99, 0.004);
  const wflow = useSeries(38, 24, 52, 2);
  const ground = useSeries(72, 58, 86, 0.7);
  const roof = useSeries(64, 50, 80, 0.8);
  const press = useSeries(4.2, 3.7, 4.7, 0.06);
  const gflow = useSeries(112, 80, 150, 5);
  const gp = useSeries(21, 19, 23, 0.25);
  const tiles: { id: UtilId; n: string; Icon: typeof Zap; v: string; unit: string; s: string }[] = [
    { id: "energy", n: "Energy", Icon: Zap, v: fmt(demand.value / 1000, 2), unit: "MW", s: `PV ${fmt(solar.value)} kW` },
    { id: "water", n: "Water", Icon: Droplets, v: fmt(wflow.value), unit: "m³/h", s: `tank ${ground.value.toFixed(0)} %` },
    { id: "gas", n: "Gas", Icon: Flame, v: fmt(gflow.value), unit: "m³/h", s: `${gp.value.toFixed(1)} mbar` },
  ];
  return (
    <div className="fit util-body">
      <aside className="util-tiles" aria-label="Utility">
        {tiles.map(({ id, n, Icon, v, unit, s }) => (
          <button key={id} className={`util-tile ${u === id ? "on" : ""} ${id}`} onClick={() => setU(id)}>
            <span className="util-ic"><Icon size={22} /></span>
            <span className="util-n">{n}</span>
            <span className="util-v">{v}<small>{unit}</small></span>
            <span className="util-s"><i /> {s}</span>
          </button>
        ))}
      </aside>

      <div className="util-main">
        {u === "energy" && (
          <>
            <div className="kpi-row">
              <Kpi label="Demand" value={fmt(demand.value / 1000, 2)} unit="MW" tone="info" sub="peak today 2.31 MW" />
              <Kpi label="Energy today" value="24.8" unit="MWh" tone="info" />
              <Kpi label="Power factor" value={pf.value.toFixed(2)} tone={pf.value > 0.95 ? "ok" : "warn"} />
              <Kpi label="Solar PV" value={fmt(solar.value)} unit="kW" tone="ok" sub="17 % of demand" />
              <Kpi label="Transformers" value="68" unit="%" tone="ok" sub="2 × 2.5 MVA" />
            </div>
            <Body cols="minmax(0,2.1fr) minmax(0,1fr)">
              <Card title="Electrical single-line diagram"><EnergyDiagram demand={demand.value} solar={solar.value} /></Card>
              <div className="col1">
                <Card title="Demand vs solar (kW)"><MultiTrend lines={[{ name: "Demand", color: C.cyan, series: demand.series }, { name: "Solar", color: C.amber, series: solar.series }]} /></Card>
                <Card title="Where the power goes"><Donut data={[{ name: "Data center", v: 38, color: C.cyan }, { name: "HVAC", v: 29, color: C.purple }, { name: "Lighting", v: 12, color: C.amber }, { name: "Parking & EV", v: 9, color: C.green }, { name: "Other", v: 12, color: C.neutral }]} /></Card>
              </div>
            </Body>
          </>
        )}
        {u === "water" && (
          <>
            <div className="kpi-row">
              <Kpi label="Flow" value={fmt(wflow.value)} unit="m³/h" tone="info" />
              <Kpi label="Used today" value="612" unit="m³" tone="info" />
              <Kpi label="Ground tank" value={ground.value.toFixed(0)} unit="%" tone="ok" />
              <Kpi label="Pressure" value={press.value.toFixed(1)} unit="bar" tone="ok" />
              <Kpi label="Leak alerts" value="0" tone="ok" />
            </div>
            <Body cols="minmax(0,2.1fr) minmax(0,1fr)">
              <Card title="Building water supply"><WaterDiagram ground={ground.value} roof={roof.value} pressure={press.value} flow={wflow.value} /></Card>
              <div className="col1">
                <Card title="Water flow (m³/h)"><Trend series={wflow.series} color={C.cyan} unit="m³/h" /></Card>
                <Card title="Tanks and quality"><div className="gauges"><Gauge value={ground.value} unit="%" label="Ground tank" tone="info" /><Gauge value={roof.value} unit="%" label="Roof tank" tone="info" /><Gauge value={0.6} min={0} max={2} unit="mg/L" label="Chlorine" tone="ok" /></div></Card>
              </div>
            </Body>
          </>
        )}
        {u === "gas" && (
          <>
            <div className="kpi-row">
              <Kpi label="Gas flow" value={fmt(gflow.value)} unit="m³/h" tone="info" />
              <Kpi label="Pressure" value={gp.value.toFixed(1)} unit="mbar" tone="ok" sub="nominal 20" />
              <Kpi label="Used today" value="2,140" unit="m³" tone="info" />
              <Kpi label="Leak detectors" value="12 / 12" tone="ok" sub="0 ppm" />
              <Kpi label="Main valve" value="Open" tone="ok" />
            </div>
            <Body cols="minmax(0,2.1fr) minmax(0,1fr)">
              <Card title="Gas supply and zones"><GasDiagram flow={gflow.value} pressure={gp.value} /></Card>
              <div className="col1">
                <Card title="Gas flow (m³/h)"><Trend series={gflow.series} color={C.amber} unit="m³/h" /></Card>
                <Card title="Pressure (mbar)"><Trend series={gp.series} color={C.green} unit="mbar" domain={[18, 24]} /></Card>
              </div>
            </Body>
          </>
        )}
      </div>
    </div>
  );
}

/* ───────────── Page ───────────── */
export default function Buildings() {
  const [sys, setSys] = useState<SysId>("twin");
  const page: Record<Exclude<SysId, "twin">, ReactNode> = {
    dc: <DataCenter />,
    bms: <Bms />,
    cctv: <Cctv />,
    acs: <Access />,
    park: <Parking />,
    util: <Utilities />,
  };
  return (
    <div className="bld">
      <nav className="subnav" aria-label="Building systems">
        {SYSTEMS.map(({ id, name, Icon }) => (
          <button key={id} className={sys === id ? "on" : ""} onClick={() => setSys(id)}>
            <Icon size={16} /> <span>{name}</span>
          </button>
        ))}
        <span className="chip">Simulated data</span>
      </nav>
      <div className="bld-page">
        {/* the 3D twin is built once and only hidden, so coming back to it is instant */}
        <div className="keep" hidden={sys !== "twin"}><TwinPage openSystem={setSys} /></div>
        {sys !== "twin" && page[sys]}
      </div>
    </div>
  );
}
