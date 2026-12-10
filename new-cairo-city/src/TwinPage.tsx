import { useEffect, useRef, useState } from "react";
import { Box, Building2, Layers, Minus, Plus, RotateCcw, Square, Boxes, PanelsTopLeft, Rotate3d } from "lucide-react";
import { C, Card, Gauge, Kpi, Meter, Pill, Trend } from "./ui";
import { fmt, useSeries } from "./live";
import { FLOORS, HOTSPOTS, Twin, type FloorId, type Layer, type Mode } from "./twin3d";

const LAYERS: { id: Layer; name: string }[] = [
  { id: "all", name: "All systems" },
  { id: "alarms", name: "Alarms only" },
  { id: "hvac", name: "HVAC" },
  { id: "power", name: "Power" },
  { id: "security", name: "Security (CCTV + access)" },
  { id: "it", name: "Data center" },
  { id: "parking", name: "Parking" },
  { id: "water", name: "Water" },
];

export default function TwinPage({ openSystem }: { openSystem: (id: "dc" | "bms" | "cctv" | "acs" | "park" | "util") => void }) {
  const host = useRef<HTMLDivElement>(null);
  const twin = useRef<Twin | null>(null);
  const [mode, setMode] = useState<Mode>("3d");
  const [exploded, setExploded] = useState(false);
  const [floor, setFloor] = useState<FloorId | null>(null);
  const [layer, setLayer] = useState<Layer>("all");
  const [cards, setCards] = useState(false);
  const [hot, setHot] = useState<string | null>(null);
  const [webgl, setWebgl] = useState(true);

  const load = useSeries(1317, 1180, 1480, 14);
  const temp = useSeries(23.7, 22.6, 24.6, 0.1);
  const occ = useSeries(82, 76, 88, 0.6);
  const solar = useSeries(98, 70, 130, 4);
  const elec = useSeries(12.4, 11.5, 13.4, 0.15);

  useEffect(() => {
    if (!host.current) return;
    try {
      const t = new Twin(host.current, {
        onPick: (p) => {
          if (p.type === "hotspot") {
            setHot(p.id);
            const h = HOTSPOTS.find((x) => x.id === p.id);
            if (h) setFloor(h.floor), twin.current?.setFloor(h.floor);
          } else {
            setFloor(p.id as FloorId);
            twin.current?.setFloor(p.id as FloorId);
          }
        },
      });
      twin.current = t;
      if (import.meta.env.DEV) (window as unknown as { __twin?: Twin }).__twin = t; // dev-only, for tests
    } catch {
      setWebgl(false);
    }
    return () => {
      twin.current?.dispose();
      twin.current = null;
    };
  }, []);

  const pickFloor = (id: FloorId | null) => {
    setFloor(id);
    twin.current?.setFloor(id);
  };
  const setM = (m: Mode) => {
    setMode(m);
    twin.current?.setMode(m);
    if (m === "2d" && !floor) setFloor("L1");
  };
  const hs = HOTSPOTS.find((h) => h.id === hot);
  const nAl = (sys: string) => HOTSPOTS.filter((h) => h.system === sys).length;
  const sub = (n: number) => (n ? `${n} alarm${n > 1 ? "s" : ""}` : "no alarms");
  const tiles: { id: "dc" | "bms" | "cctv" | "acs" | "park" | "util"; n: string; v: string; u: string; s: string; t: "ok" | "warn" }[] = [
    { id: "bms", n: "BMS", v: temp.value.toFixed(1), u: "°C", s: sub(nAl("BMS") + nAl("Lifts") + nAl("Fire")), t: nAl("BMS") + nAl("Lifts") + nAl("Fire") ? "warn" : "ok" },
    { id: "acs", n: "Access", v: "523", u: "people", s: sub(nAl("Access Control")), t: nAl("Access Control") ? "warn" : "ok" },
    { id: "cctv", n: "CCTV", v: "127/128", u: "", s: sub(nAl("CCTV")), t: nAl("CCTV") ? "warn" : "ok" },
    { id: "dc", n: "Data Center", v: "1.37", u: "PUE", s: sub(nAl("Data Center")), t: nAl("Data Center") ? "warn" : "ok" },
    { id: "util", n: "Energy", v: fmt(load.value), u: "kW", s: sub(nAl("Energy")), t: nAl("Energy") ? "warn" : "ok" },
    { id: "park", n: "Parking", v: "72", u: "%", s: sub(nAl("Parking")), t: nAl("Parking") ? "warn" : "ok" },
    { id: "util", n: "Water", v: "39", u: "m³/h", s: sub(nAl("Water")), t: nAl("Water") ? "warn" : "ok" },
    { id: "util", n: "Gas", v: "9.2", u: "m³/h", s: sub(nAl("Gas")), t: nAl("Gas") ? "warn" : "ok" },
  ];

  return (
    <div className="fit">
      <div className="kpi-row">
        <Kpi label="Building load" value={fmt(load.value)} unit="kW" tone="ok" sub="PF 0.92 · peak 2,310 kW" />
        <Kpi label="Comfort · avg temp" value={temp.value.toFixed(1)} unit="°C" tone="ok" sub="setpoint 23 °C" />
        <Kpi label="People in building" value={occ.value > 0 ? "523" : "0"} tone="ok" sub="36 / 36 doors secured" />
        <Kpi label="Active alarms" value={HOTSPOTS.length} tone="bad" sub={`0 critical · ${HOTSPOTS.length} unacknowledged`} />
        <Kpi label="Equipment health" value="97.7" unit="%" tone="ok" sub="390 / 399 devices normal" />
      </div>

      <div className="fit-body twin-grid">
        <div className="twin-left">
          <Card title="Building status" right={<Pill tone="warn">Attention</Pill>}>
            <div className="status-row">
              <Gauge value={86} unit="/100" label="Operational score" tone="ok" />
              <ul className="mini">
                <li><b>8</b><span>floors</span></li>
                <li><b>9</b><span>systems</span></li>
                <li><b>399</b><span>devices</span></li>
              </ul>
            </div>
          </Card>
          <Card title="Subsystems" right={<span className="muted">click to open</span>} className="grow">
            <div className="tiles">
              {tiles.map((t) => (
                <button key={t.n} className="tile" onClick={() => openSystem(t.id)}>
                  <span className="tile-n">{t.n}<i className={t.t} /></span>
                  <b>{t.v}<small>{t.u}</small></b>
                  <span className={`tile-s ${t.t}`}>{t.s}</span>
                </button>
              ))}
            </div>
          </Card>
        </div>

        <Card flush className="twin-card">
          <div className="twin-host" ref={host} />
          {!webgl && <div className="twin-fallback">3D view needs WebGL. Please open the dashboard in Chrome, Edge or Safari.</div>}

          <div className="twin-bar">
            <div className="seg">
              <button className={mode === "3d" ? "on" : ""} onClick={() => setM("3d")}><Box size={14} /> 3D</button>
              <button className={mode === "2d" ? "on" : ""} onClick={() => setM("2d")}><Square size={14} /> 2D</button>
            </div>
            <button className={`tb ${exploded ? "on" : ""}`} onClick={() => { setExploded((e) => !e); twin.current?.setExplode(!exploded); }}><Boxes size={14} /> Explode</button>
            <button className="tb ic" onClick={() => twin.current?.zoom(0.75)} aria-label="Zoom in"><Plus size={14} /></button>
            <button className="tb ic" onClick={() => twin.current?.zoom(1.35)} aria-label="Zoom out"><Minus size={14} /></button>
            <button className="tb" onClick={() => { setM("3d"); pickFloor(null); setHot(null); twin.current?.resetView(); }}><RotateCcw size={14} /> Reset</button>
            <button className={`tb ${cards ? "on" : ""}`} onClick={() => setCards((c) => !c)}><PanelsTopLeft size={14} /> Data cards</button>
            <label className="tb sel floor-sel"><Building2 size={14} />
              <select value={floor ?? "all"} onChange={(e) => pickFloor(e.target.value === "all" ? null : (e.target.value as FloorId))} aria-label="Floor">
                <option value="all">All floors</option>
                {[...FLOORS].reverse().map((f) => <option key={f.id} value={f.id}>{f.id} · {f.use}{HOTSPOTS.some((h) => h.floor === f.id) ? "  ⚠" : ""}</option>)}
              </select>
            </label>
            <label className="tb sel"><Layers size={14} />
              <select value={layer} onChange={(e) => { setLayer(e.target.value as Layer); twin.current?.setLayer(e.target.value as Layer); }} aria-label="Layers">
                {LAYERS.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
              </select>
            </label>
            <button className="tb ic" onClick={() => twin.current?.setSpin(true)} aria-label="Auto-rotate"><Rotate3d size={14} /></button>
          </div>

          {cards && (
            <div className="twin-cards">
              <div className="dcard"><span>Temperature</span><b>{temp.value.toFixed(1)}<small>°C</small></b><em>Office floors avg</em></div>
              <div className="dcard"><span>Energy demand</span><b>{fmt(load.value)}<small>kW</small></b><em>PV {fmt(solar.value)} kW</em></div>
              <div className="dcard"><span>Occupancy</span><b>{occ.value.toFixed(0)}<small>%</small></b><em>863 Wi-Fi clients</em></div>
            </div>
          )}

          {hs && (
            <div className="twin-pop">
              <button className="x" onClick={() => setHot(null)} aria-label="Close">×</button>
              <Pill tone="bad">Alarm</Pill>
              <b>{hs.label}</b>
              <span>{hs.system} · {FLOORS.find((f) => f.id === hs.floor)?.name} · {hs.ago} ago</span>
              <em>{hs.detail}</em>
            </div>
          )}

          <div className="twin-legend">
            <span><i style={{ background: C.cyan }} /> Structure</span><span><i style={{ background: C.green }} /> Normal equipment</span>
            <span><i style={{ background: C.red }} /> Alarm</span>
            <span><i style={{ background: C.white }} /> HVAC / water</span>
            <span className="muted">Drag to rotate · scroll to zoom · click a floor</span>
          </div>
        </Card>

        <div className="twin-right">
          <Card title="Active alarms" right={<span className="muted">{HOTSPOTS.length} open</span>} className="grow">
            <ul className="alarms">
              {HOTSPOTS.map((h) => (
                <li key={h.id}>
                  <button className={hot === h.id ? "on" : ""} onClick={() => { setHot(h.id); setFloor(h.floor); setMode("3d"); twin.current?.focus(h.id); }}>
                    <b>{h.label}</b>
                    <span>{h.system} · {h.floor} · {h.ago} ago</span>
                  </button>
                </li>
              ))}
            </ul>
          </Card>
          <Card title="Consumption" right={<span className="muted">today so far</span>}>
            <div className="cons">
              <div><span>Electricity</span><b>{elec.value.toFixed(1)}<small>MWh</small></b><Meter value={elec.value} max={16} tone="ok" /></div>
              <div><span>Water</span><b>612<small>m³</small></b><Meter value={61} tone="ok" /></div>
              <div><span>Gas</span><b>2,140<small>m³</small></b><Meter value={43} tone="ok" /></div>
            </div>
            <div className="cons-chart"><Trend series={load.series} color={C.cyan} unit="kW" /></div>
          </Card>
        </div>
      </div>
    </div>
  );
}
