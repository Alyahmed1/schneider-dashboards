import type { ReactNode } from "react";
import { C } from "./ui";
import { fmt } from "./live";

/* Shared mini-symbols for the process diagrams. Every label has its own clear space. */
function Fan({ x, y, r = 14, on = true, color = C.cyan }: { x: number; y: number; r?: number; on?: boolean; color?: string }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <g className={on ? "spin" : ""}>
        {[0, 120, 240].map((a) => (<path key={a} d={`M0 0 L0 ${-r} Q${r * 0.55} ${-r * 0.7} ${r * 0.32} ${-r * 0.2} Z`} transform={`rotate(${a})`} fill={color} opacity=".9" />))}
      </g>
    </g>
  );
}

/** A labelled equipment box: icon area on top, title and value stacked below it. */
function Node({ x, y, w = 120, h = 84, title, sub, tone = C.green, children }: { x: number; y: number; w?: number; h?: number; title: string; sub?: string; tone?: string; children?: ReactNode }) {
  return (
    <g>
      <rect x={x} y={y} width={w} height={h} rx="8" className="pid-box" style={{ stroke: tone }} />
      {children}
      <text x={x + w / 2} y={y + h - (sub ? 31 : 12)} className="pid-t" textAnchor="middle">{title}</text>
      {sub && <text x={x + w / 2} y={y + h - 9} className="pid-v" textAnchor="middle" style={{ fill: tone }}>{sub}</text>}
    </g>
  );
}

function Legend({ y, items }: { y: number; items: [string, string][] }) {
  let x = 14;
  return (
    <g>
      <text x="14" y={y - 16} className="pid-s">SYMBOLS</text>
      {items.map(([c, t]) => {
        const g = (
          <g key={t}>
            <path d={`M${x} ${y} h26`} className="pipe flow" style={{ stroke: c, strokeWidth: 4 }} />
            <text x={x + 34} y={y + 4} className="pid-s">{t}</text>
          </g>
        );
        x += 52 + t.length * 6.6;
        return g;
      })}
    </g>
  );
}

/* ═════════════ Data center: power path + cooling path ═════════════ */
export function DataCenterDiagram({ it, cold, ups, pue }: { it: number; cold: number; ups: number; pue: number }) {
  const hot = cold + 7.6;
  return (
    <svg className="pid big-t" viewBox="0 0 1000 480" role="img" aria-label="Data center power and cooling process diagram">
      <text x="14" y="30" className="pid-t" style={{ fill: C.green }}>POWER PATH</text>
      <text x="14" y="250" className="pid-t" style={{ fill: C.cyan }}>COOLING PATH</text>

      {/* power path */}
      {[[140, 190], [310, 360], [480, 530], [650, 700], [820, 850]].map(([a, b]) => (<path key={a} d={`M${a} 102 H${b}`} className="pipe flow pwr" />))}
      <Node x={20} y={60} title="UTILITY" sub="11 kV" tone={C.green}><path d="M84 68 L73 85 L85 85 L77 100 L96 80 L84 80 L93 68 Z" fill={C.amber} /></Node>
      <Node x={190} y={60} title="TRANSFORMER" sub="2.5 MVA · 68 %" tone={C.green}><circle cx="241" cy="84" r="12" fill="none" className="pid-l" /><circle cx="259" cy="84" r="12" fill="none" className="pid-l" /></Node>
      <Node x={360} y={60} title="ATS" sub="on utility" tone={C.green}><path d="M395 88 H412 L428 74 M428 88 H446" className="pid-l" fill="none" /><circle cx="412" cy="88" r="3" fill={C.green} /><circle cx="428" cy="88" r="3" fill={C.green} /></Node>
      <Node x={360} y={168} h={46} title="GENERATOR" tone={C.neutral} />
      <path d="M420 144 V168" className="pid-d" fill="none" />
      <text x="486" y="196" className="pid-s">standby</text>
      <Node x={530} y={60} title="UPS A + B" sub={`load ${ups.toFixed(0)} %`} tone={C.green}><rect x="572" y="72" width="34" height="18" rx="2" fill="none" className="pid-l" /><rect x="606" y="77" width="4" height="8" fill={C.green} /><rect x="576" y="76" width="16" height="10" fill={C.green} opacity=".7" /></Node>
      <Node x={700} y={60} title="PDU" sub="8 / 8 online" tone={C.green}>{[0, 1, 2, 3].map((i) => <rect key={i} x={742 + i * 11} y="70" width="7" height="22" className="pid-l" fill={C.green} opacity=".6" />)}</Node>

      {/* racks (shared by both paths) */}
      <rect x="850" y="50" width="130" height="310" rx="8" className="pid-box" style={{ stroke: C.cyan }} />
      <text x="915" y="72" className="pid-t" textAnchor="middle">RACKS</text>
      {[0, 1, 2, 3].map((i) => (
        <g key={i}>
          <rect x={862 + i * 29} y="86" width="22" height="206" rx="3" fill="rgba(62,198,224,.12)" stroke={C.cyan} />
          {[0, 1, 2, 3, 4, 5, 6, 7, 8].map((j) => <rect key={j} x={865 + i * 29} y={92 + j * 22} width="16" height="6" fill={i === 2 && j === 3 ? C.red : C.green} opacity=".85" />)}
        </g>
      ))}
      <text x="915" y="318" className="pid-v" textAnchor="middle">IT {fmt(it)} kW</text>
      <text x="915" y="340" className="pid-s" textAnchor="middle">PUE {pue.toFixed(2)}</text>

      {/* cooling path */}
      <path d="M140 304 H190" className="pipe flow cold" />
      <path d="M310 304 H360" className="pipe flow cold" />
      <path d="M480 304 H530" className="pipe flow cold" />
      <path d="M650 304 H850" className="pipe flow cold" />
      <text x="750" y="292" className="pid-s" textAnchor="middle">cold air</text>
      <Node x={20} y={262} title="CHILLERS" sub="2 of 3 running" tone={C.cyan}><Fan x={80} y={284} /></Node>
      <circle cx="250" cy="304" r="30" className="pid-pump" style={{ stroke: C.cyan }} /><Fan x={250} y={304} r={18} />
      <text x="250" y="358" className="pid-t" textAnchor="middle">CHW PUMPS</text>
      <text x="250" y="382" className="pid-v" textAnchor="middle" style={{ fill: C.cyan }}>1 duty + 1 standby</text>
      <Node x={360} y={262} title="CRAC UNITS" sub="3 of 4 running" tone={C.cyan}><Fan x={395} y={284} r={12} /><Fan x={425} y={284} r={12} /><Fan x={455} y={284} r={12} /></Node>
      <Node x={530} y={262} title="COLD AISLE" sub={`${cold.toFixed(1)} °C`} tone={C.cyan}><text x="590" y="294" className="pid-big" textAnchor="middle" style={{ fontSize: 22 }}>❄</text></Node>
      {/* chilled-water return */}
      <path d="M390 346 V398 H80 V346" className="pipe flow cold" style={{ strokeWidth: 4 }} />
      <text x="235" y="418" className="pid-s" textAnchor="middle">chilled water 6.4 °C out · 12.1 °C back</text>
      {/* hot aisle return */}
      <path d="M915 360 V436 H440 V346" className="pipe flow hot" />
      <text x="680" y="428" className="pid-s" textAnchor="middle" style={{ fill: C.amber }}>hot aisle return {hot.toFixed(1)} °C</text>
      <Legend y={470} items={[[C.green, "power"], [C.cyan, "cold air / chilled water"], [C.amber, "hot air return"]]} />
    </svg>
  );
}

/* ═════════════ Utilities: energy single-line diagram ═════════════ */
export function EnergyDiagram({ demand, solar }: { demand: number; solar: number }) {
  const loads: [string, number, string][] = [["Data center", 38, C.cyan], ["HVAC & chillers", 29, C.purple], ["Lighting", 12, C.amber], ["Parking & EV", 9, C.green], ["Other", 12, C.neutral]];
  const ys = [96, 166, 236, 306, 376];
  return (
    <svg className="pid big-t" viewBox="0 0 1000 470" role="img" aria-label="Energy single-line diagram">
      <Node x={14} y={160} w={116} h={100} title="GRID" sub="11 kV · healthy" tone={C.green}><path d="M72 170 L62 188 L74 188 L66 204 L84 182 L72 182 L80 170 Z" fill={C.amber} /></Node>
      <path d="M130 210 H150" className="pipe flow pwr" />
      <path d="M150 210 V130 H172" className="pipe flow pwr" style={{ strokeWidth: 4 }} />
      <path d="M150 210 V290 H172" className="pipe flow pwr" style={{ strokeWidth: 4 }} />
      {[110, 270].map((y, i) => (
        <g key={y}>
          <rect x="172" y={y} width="60" height="40" rx="6" className="pid-box" style={{ stroke: C.green }} />
          <circle cx="194" cy={y + 20} r="9" fill="none" className="pid-l" /><circle cx="210" cy={y + 20} r="9" fill="none" className="pid-l" />
          <text x="178" y={y - 8} className="pid-t">T{i + 1} · 2.5 MVA</text>
          <path d={`M232 ${y + 20} H345`} className="pipe flow pwr" style={{ strokeWidth: 4 }} />
        </g>
      ))}
      {/* main bus */}
      <rect x="345" y="62" width="10" height="326" rx="3" fill={C.green} />
      <text x="334" y="74" className="pid-t" textAnchor="end">LV MAIN BUS</text>
      <text x="334" y="94" className="pid-v" textAnchor="end">{fmt(demand / 1000, 2)} MW</text>
      {/* solar above the bus, generator below it */}
      <rect x="282" y="8" width="136" height="36" rx="8" className="pid-box" style={{ stroke: C.amber }} />
      <circle cx="302" cy="26" r="7" fill={C.amber} />
      <text x="366" y="31" className="pid-t" textAnchor="middle" style={{ fontSize: 13 }}>SOLAR {fmt(solar)} kW</text>
      <path d="M350 44 V62" className="pipe flow pwr" style={{ strokeWidth: 3, stroke: C.amber }} />
      <rect x="275" y="404" width="150" height="36" rx="8" className="pid-box" style={{ stroke: C.neutral }} />
      <text x="350" y="427" className="pid-t" textAnchor="middle" style={{ fontSize: 13 }}>GENERATOR standby</text>
      <path d="M350 404 V388" className="pid-d" fill="none" />
      {/* feeders */}
      {loads.map(([name, share, col], i) => {
        const kw = (demand * share) / 100;
        return (
          <g key={name}>
            <path d={`M355 ${ys[i]} H520`} className="pipe flow pwr" style={{ strokeWidth: 4 }} />
            <rect x="420" y={ys[i] - 8} width="16" height="16" rx="2" className="pid-valve" />
            <rect x="520" y={ys[i] - 28} width="190" height="56" rx="8" className="pid-box" style={{ stroke: col }} />
            <text x="615" y={ys[i] - 5} className="pid-t" textAnchor="middle">{name}</text>
            <text x="615" y={ys[i] + 17} className="pid-v" textAnchor="middle" style={{ fill: col }}>{fmt(kw)} kW</text>
            <rect x="730" y={ys[i] - 8} width="200" height="16" rx="8" style={{ fill: "var(--track)" }} />
            <rect x="730" y={ys[i] - 8} width={(share / 40) * 200} height="16" rx="8" fill={col} />
            <text x="940" y={ys[i] + 5} className="pid-s">{share} %</text>
          </g>
        );
      })}
      <Legend y={456} items={[[C.green, "power flow"], [C.amber, "solar"]]} />
    </svg>
  );
}

/* ═════════════ Utilities: water diagram ═════════════ */
export function WaterDiagram({ ground, roof, pressure, flow }: { ground: number; roof: number; pressure: number; flow: number }) {
  const floors = ["Level 5", "Level 4", "Level 3", "Level 2", "Level 1", "Ground"];
  const use = [4, 9, 7, 8, 6, 3].map((v) => v * (flow / 40));
  const lvl = (pct: number, h: number) => (pct / 100) * h;
  return (
    <svg className="pid big-t" viewBox="0 0 1000 470" role="img" aria-label="Building water supply diagram">
      {/* city main + meter */}
      <text x="14" y="232" className="pid-t">CITY MAIN</text>
      <path d="M10 260 H98" className="pipe flow" />
      <circle cx="118" cy="260" r="18" className="pid-i" /><text x="118" y="264" className="pid-iv" textAnchor="middle">FM</text>
      <text x="118" y="296" className="pid-v" textAnchor="middle">{fmt(flow)} m³/h</text>
      <path d="M136 260 H190" className="pipe flow" />
      {/* ground tank */}
      <rect x="190" y="150" width="140" height="200" rx="8" className="pid-box" />
      <clipPath id="gtk"><rect x="191" y="151" width="138" height="198" rx="7" /></clipPath>
      <g clipPath="url(#gtk)"><rect x="191" y={349 - lvl(ground, 198)} width="138" height={lvl(ground, 198) + 2} fill={C.cyan} opacity=".32" style={{ transition: "all 1.3s" }} /></g>
      <text x="260" y="138" className="pid-t" textAnchor="middle">GROUND TANK</text>
      <text x="260" y="262" className="pid-big" textAnchor="middle">{ground.toFixed(0)}%</text>
      <circle cx="356" cy="196" r="16" className="pid-i" /><text x="356" y="200" className="pid-iv" textAnchor="middle">Cl</text>
      <text x="380" y="201" className="pid-v">0.6 mg/L</text>
      {/* booster pumps */}
      <path d="M330 300 H395" className="pipe flow" />
      {[[430, "BP-1", true], [430, "BP-2", false]].map(([x, n, on], i) => {
        const y = i === 0 ? 300 : 392;
        return (
          <g key={n as string}>
            {i === 1 && <path d="M395 300 V392 H402" className="pipe" fill="none" />}
            <circle cx={x as number} cy={y} r="28" className="pid-pump" style={{ stroke: on ? C.green : C.neutral }} />
            <g transform={`translate(${x} ${y})`}><g className={on ? "spin" : ""}>{[0, 72, 144, 216, 288].map((a) => <path key={a} d="M0 0 L0 -17 Q7 -12 5 -4 Z" transform={`rotate(${a})`} fill={on ? C.green : C.neutral} opacity=".85" />)}</g></g>
            <text x={x as number} y={y + 50} className="pid-t" textAnchor="middle">{n as string} · {on ? "RUN" : "STANDBY"}</text>
            <path d={`M${(x as number) + 28} ${y} H${i === 0 ? 560 : 520}`} className={`pipe ${on ? "flow" : ""}`} />
          </g>
        );
      })}
      <path d="M520 392 V300" className="pipe" fill="none" />
      <circle cx="520" cy="236" r="17" className="pid-i" /><text x="520" y="240" className="pid-iv" textAnchor="middle">PT</text>
      <text x="520" y="274" className="pid-v" textAnchor="middle">{pressure.toFixed(1)} bar</text>
      {/* building with riser */}
      <rect x="600" y="26" width="380" height="408" rx="8" className="pid-box" style={{ stroke: C.cyan, strokeDasharray: "6 5" }} />
      <text x="790" y="18" className="pid-t" textAnchor="middle">HQ BUILDING</text>
      <path d="M560 300 H640 V80" className="pipe flow" style={{ strokeWidth: 7 }} />
      {/* roof tank */}
      <rect x="670" y="40" width="160" height="62" rx="8" className="pid-box" />
      <clipPath id="rtk"><rect x="671" y="41" width="158" height="60" rx="7" /></clipPath>
      <g clipPath="url(#rtk)"><rect x="671" y={101 - lvl(roof, 60)} width="158" height={lvl(roof, 60) + 2} fill={C.cyan} opacity=".32" style={{ transition: "all 1.3s" }} /></g>
      <text x="750" y="76" className="pid-t" textAnchor="middle">ROOF TANK {roof.toFixed(0)}%</text>
      <path d="M640 80 H670" className="pipe flow" />
      {/* floors */}
      {floors.map((f, i) => {
        const y = 128 + i * 51;
        return (
          <g key={f}>
            <line x1="610" y1={y + 42} x2="970" y2={y + 42} className="pid-d" />
            <path d={`M640 ${y + 14} H700`} className="pipe flow" style={{ strokeWidth: 3 }} />
            <path d={`M668 ${y + 6} L668 ${y + 22} M660 ${y + 14} h16`} className="pid-valve" fill="none" />
            <text x="716" y={y + 12} className="pid-t">{f}</text>
            <text x="716" y={y + 32} className="pid-s">taps · WC · pantry</text>
            <rect x="860" y={y + 2} width="100" height="12" rx="6" style={{ fill: "var(--track)" }} /><rect x="860" y={y + 2} width={Math.min(100, use[i] * 7)} height="12" rx="6" fill={C.cyan} />
            <text x="960" y={y + 32} className="pid-s" textAnchor="end">{use[i].toFixed(1)} m³/h</text>
          </g>
        );
      })}
      <Legend y={462} items={[[C.cyan, "water"], [C.green, "pump running"]]} />
    </svg>
  );
}

/* ═════════════ Utilities: gas diagram ═════════════ */
export function GasDiagram({ flow, pressure }: { flow: number; pressure: number }) {
  const zones: [string, number][] = [["Boiler room", 0.66], ["Labs", 0.18], ["Kitchen & cafeteria", 0.16], ["Generator", 0]];
  const ys = [84, 176, 268, 360];
  return (
    <svg className="pid big-t" viewBox="0 0 1000 470" role="img" aria-label="Gas supply diagram">
      <text x="14" y="214" className="pid-t">GAS SUPPLY</text>
      <text x="14" y="232" className="pid-s">4 bar main</text>
      <path d="M10 250 H110" className="pipe flow hot" />
      <Node x={110} y={186} w={130} h={128} title="REDUCER" sub="4 bar → 21 mbar" tone={C.amber}>
        <path d="M150 232 L175 250 L150 268 Z M200 232 L175 250 L200 268 Z" className="pid-valve" style={{ stroke: C.amber }} />
      </Node>
      <path d="M240 250 H290" className="pipe flow hot" />
      <circle cx="310" cy="250" r="20" className="pid-i" /><text x="310" y="254" className="pid-iv" textAnchor="middle">FM</text><text x="310" y="292" className="pid-v" textAnchor="middle">{fmt(flow)} m³/h</text>
      <path d="M330 250 H380" className="pipe flow hot" />
      <path d="M380 238 L398 250 L380 262 Z M416 238 L398 250 L416 262 Z" className="pid-valve" style={{ stroke: C.green, fill: "rgba(61,205,88,.25)" }} />
      <text x="398" y="222" className="pid-t" textAnchor="middle">ESD VALVE</text>
      <text x="398" y="288" className="pid-v" textAnchor="middle" style={{ fill: C.green }}>OPEN</text>
      <path d="M416 250 H520" className="pipe flow hot" />
      <circle cx="470" cy="206" r="16" className="pid-i" /><text x="470" y="210" className="pid-iv" textAnchor="middle">PT</text>
      <text x="470" y="178" className="pid-v" textAnchor="middle">{pressure.toFixed(1)} mbar</text>
      <path d="M470 222 V250" className="pid-d" fill="none" />
      {/* header + zones */}
      <path d={`M520 ${ys[0]} V${ys[3]}`} className="pipe flow hot" style={{ strokeWidth: 8 }} />
      {zones.map(([n, share], i) => {
        const y = ys[i];
        const f = flow * share;
        const on = f > 0.5;
        return (
          <g key={n}>
            <path d={`M520 ${y} H640`} className={`pipe ${on ? "flow hot" : ""}`} style={{ strokeWidth: 5 }} />
            <path d={`M565 ${y - 9} L581 ${y} L565 ${y + 9} Z M597 ${y - 9} L581 ${y} L597 ${y + 9} Z`} className="pid-valve" />
            <rect x="640" y={y - 34} width="200" height="68" rx="8" className="pid-box" style={{ stroke: on ? C.amber : C.neutral }} />
            <text x="740" y={y - 8} className="pid-t" textAnchor="middle">{n}</text>
            <text x="740" y={y + 16} className="pid-v" textAnchor="middle" style={{ fill: on ? C.amber : C.neutral }}>{on ? `${fmt(f)} m³/h` : "idle"}</text>
            <path d={`M840 ${y} H864`} className="pid-d" fill="none" />
            <circle cx="892" cy={y} r="28" className="pid-i" style={{ stroke: C.green }} />
            <text x="892" y={y - 4} className="pid-iv" textAnchor="middle">LEL</text>
            <text x="892" y={y + 13} className="pid-v" textAnchor="middle" style={{ fill: C.green, fontSize: 11 }}>0 %</text>
          </g>
        );
      })}
      <Legend y={462} items={[[C.amber, "gas flow"], [C.green, "valve open / detector OK"]]} />
    </svg>
  );
}
