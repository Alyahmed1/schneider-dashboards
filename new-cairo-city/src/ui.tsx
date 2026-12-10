import type { ReactNode } from "react";
import { Activity, BatteryFull, Bell, Building2, Car, Cctv, Cog, DoorOpen, Droplets, Flame, Gauge as GaugeIcon, HardDrive, MapPin, ShieldCheck, Sun, Thermometer, Users, Waves, Wind, Zap, type LucideIcon } from "lucide-react";
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

/** Palette for charts and diagrams. Dark = the original navy look; light = darker tones that read on white. */
const DARK = { cyan: "#3ec6e0", green: "#3dcd58", amber: "#f5a524", red: "#ef4b5b", purple: "#9b4dff", white: "#e8f1f8", neutral: "#6b7f92", grid: "#12304a", axis: "#5d7488" };
const LIGHT = { cyan: "#0a8fa6", green: "#1f9d3a", amber: "#c47a00", red: "#d62f40", purple: "#7a35e0", white: "#10263a", neutral: "#7a8ea0", grid: "#dce6ef", axis: "#5a7186" };
let mode: "dark" | "light" = "dark";
export function setThemeMode(m: "dark" | "light") { mode = m; }
const pal = () => (mode === "light" ? LIGHT : DARK);
/** every property is read when a component renders, so a theme change recolours the charts on the next render */
export const C = {
  get cyan() { return pal().cyan; }, get green() { return pal().green; }, get amber() { return pal().amber; },
  get red() { return pal().red; }, get purple() { return pal().purple; }, get white() { return pal().white; },
  get neutral() { return pal().neutral; }, get grid() { return pal().grid; }, get axis() { return pal().axis; },
};

export type Tone = "ok" | "warn" | "bad" | "info" | "off";
export const TONE_COLOR = {
  get ok() { return C.green; }, get info() { return C.cyan; }, get warn() { return C.amber; },
  get bad() { return C.red; }, get off() { return C.neutral; },
} as Record<Tone, string>;

/** Picks a fitting symbol from the name of a KPI or panel. */
const ICON_RULES: [RegExp, LucideIcon][] = [
  [/alarm|alert|critical|warning|trip|stations in/i, Bell],
  [/solar/i, Sun],
  [/battery|ups\b/i, BatteryFull],
  [/temp|cold aisle|comfort|thermo|rack temp/i, Thermometer],
  [/gas|leak|boiler/i, Flame],
  [/pressure|psi|bar\b/i, GaugeIcon],
  [/flow|discharge|inflow|pumped/i, Waves],
  [/water|tank|wet|chlorine|level|humid/i, Droplets],
  [/camera|recording|vms|video|cctv|live view/i, Cctv],
  [/storage|disk/i, HardDrive],
  [/door|access|entries|denied|badge/i, DoorOpen],
  [/people|visitor|occupan|staff/i, Users],
  [/park|bay|vehicle|plate|gate|stay|car\b|ev /i, Car],
  [/pump|speed|motor|curve|duty/i, Cog],
  [/ahu|hvac|chiller|cooling|air/i, Wind],
  [/station|map|location/i, MapPin],
  [/health|score|status|online/i, ShieldCheck],
  [/floor|building|twin|subsystem/i, Building2],
  [/load|power|demand|energy|kwh|pue|transformer|generator|factor|share|consumption/i, Zap],
];
export function iconFor(text: string): LucideIcon {
  for (const [re, Icon] of ICON_RULES) if (re.test(text)) return Icon;
  return Activity;
}


export function Card({ title, right, children, className = "", flush = false, icon }: { title?: ReactNode; right?: ReactNode; children: ReactNode; className?: string; flush?: boolean; icon?: LucideIcon }) {
  const Ic = icon ?? (typeof title === "string" ? iconFor(title) : MapPin);
  return (
    <section className={`card ${className}`}>
      {(title || right) && (
        <header className="card-h">
          <h3>{title && <Ic size={15} className="h-ic" />}{title}</h3>
          {right && <div className="card-r">{right}</div>}
        </header>
      )}
      <div className={`card-b ${flush ? "flush" : ""}`}>{children}</div>
    </section>
  );
}

export function Kpi({ label, value, unit, tone = "ok", sub, icon }: { label: string; value: ReactNode; unit?: string; tone?: Tone; sub?: ReactNode; icon?: LucideIcon }) {
  const Ic = icon ?? iconFor(label);
  return (
    <div className="kpi" style={{ ["--tone" as string]: TONE_COLOR[tone] }}>
      <span className="kpi-l"><Ic size={15} />{label}</span>
      <span className="kpi-v">
        {value}
        {unit && <small>{unit}</small>}
      </span>
      {sub && <span className="kpi-s">{sub}</span>}
    </div>
  );
}

export function Pill({ tone = "ok", children }: { tone?: Tone; children: ReactNode }) {
  return (
    <span className="pill" style={{ ["--tone" as string]: TONE_COLOR[tone] }}>
      <i /> {children}
    </span>
  );
}

export function Meter({ value, max = 100, tone = "ok", label }: { value: number; max?: number; tone?: Tone; label?: string }) {
  const pct = Math.max(0, Math.min(100, (value / max) * 100));
  return (
    <div className="meter" title={label}>
      <div className="meter-f" style={{ width: `${pct}%`, background: TONE_COLOR[tone] }} />
    </div>
  );
}

/** Half-circle gauge. */
export function Gauge({ value, min = 0, max = 100, unit, label, tone = "ok" }: { value: number; min?: number; max?: number; unit: string; label: string; tone?: Tone }) {
  const frac = Math.max(0, Math.min(1, (value - min) / (max - min)));
  const r = 52;
  const c = Math.PI * r;
  return (
    <div className="gauge">
      <svg viewBox="0 0 130 78" role="img" aria-label={`${label} ${value.toFixed(1)} ${unit}`}>
        <path d="M13 70 A52 52 0 0 1 117 70" fill="none" style={{ stroke: "var(--track)" }} strokeWidth="11" strokeLinecap="round" />
        <path className="gauge-arc" d="M13 70 A52 52 0 0 1 117 70" fill="none" stroke={TONE_COLOR[tone]} strokeWidth="11" strokeLinecap="round" strokeDasharray={`${c * frac} ${c}`} style={{ transition: "stroke-dasharray .8s ease" }} />
      </svg>
      <div className="gauge-v">
        {value.toFixed(value >= 100 ? 0 : 1)}
        <small>{unit}</small>
      </div>
      <div className="gauge-l">{label}</div>
    </div>
  );
}

const axis = { get stroke() { return C.axis; }, fontSize: 11 };
const tip = { contentStyle: { background: "var(--panel-solid)", border: "1px solid var(--line)", color: "var(--text)", borderRadius: 6, fontSize: 12 }, labelStyle: { color: C.axis } };

function Fill({ h, children }: { h?: number; children: ReactNode }) {
  return h ? <div style={{ height: h }}>{children}</div> : <div className="fill">{children}</div>;
}

export function Trend({ series, color = C.cyan, unit = "", h, domain }: { series: number[]; color?: string; unit?: string; h?: number; domain?: [number | string, number | string] }) {
  const data = series.map((v, i) => ({ i, v: +v.toFixed(2) }));
  const id = `g${color.replace(/[^a-z0-9]/gi, "")}`;
  return (
    <Fill h={h}>
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 6, right: 6, left: -16, bottom: 0 }}>
          <defs>
            <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={color} stopOpacity={0.45} />
              <stop offset="100%" stopColor={color} stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid stroke={C.grid} strokeDasharray="3 3" vertical={false} />
          <XAxis dataKey="i" hide />
          <YAxis {...axis} domain={domain ?? ["auto", "auto"]} tickLine={false} axisLine={false} width={46} />
          <Tooltip {...tip} formatter={(v: number) => [`${v} ${unit}`, ""]} labelFormatter={() => ""} />
          <Area type="monotone" dataKey="v" stroke={color} strokeWidth={2} fill={`url(#${id})`} isAnimationActive={false} />
        </AreaChart>
      </ResponsiveContainer>
    </Fill>
  );
}

export function MultiTrend({ lines, h }: { lines: { name: string; color: string; series: number[] }[]; h?: number }) {
  const len = lines[0]?.series.length ?? 0;
  const data = Array.from({ length: len }, (_, i) => {
    const row: Record<string, number> = { i };
    lines.forEach((l) => (row[l.name] = +l.series[i].toFixed(2)));
    return row;
  });
  return (
    <div className="multi">
      <Fill h={h}>
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={data} margin={{ top: 6, right: 6, left: -16, bottom: 0 }}>
            <CartesianGrid stroke={C.grid} strokeDasharray="3 3" vertical={false} />
            <XAxis dataKey="i" hide />
            <YAxis {...axis} tickLine={false} axisLine={false} width={46} domain={["auto", "auto"]} />
            <Tooltip {...tip} labelFormatter={() => ""} />
            {lines.map((l) => (
              <Line key={l.name} type="monotone" dataKey={l.name} stroke={l.color} strokeWidth={2} dot={false} isAnimationActive={false} />
            ))}
          </LineChart>
        </ResponsiveContainer>
      </Fill>
      <div className="legend">
        {lines.map((l) => (
          <span key={l.name}>
            <i style={{ background: l.color }} /> {l.name}
          </span>
        ))}
      </div>
    </div>
  );
}

export function Bars({ data, color = C.cyan, h, unit = "", altColor }: { data: { name: string; v: number }[]; color?: string; h?: number; unit?: string; altColor?: (v: number) => string | undefined }) {
  return (
    <Fill h={h}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 6, right: 6, left: -16, bottom: 0 }}>
          <CartesianGrid stroke={C.grid} strokeDasharray="3 3" vertical={false} />
          <XAxis dataKey="name" {...axis} tickLine={false} axisLine={false} interval="preserveStartEnd" />
          <YAxis {...axis} tickLine={false} axisLine={false} width={46} />
          <Tooltip {...tip} formatter={(v: number) => [`${v} ${unit}`, ""]} cursor={{ fill: "rgba(62,198,224,.08)" }} />
          <Bar dataKey="v" radius={[3, 3, 0, 0]} isAnimationActive animationBegin={350} animationDuration={900} animationEasing="ease-out">
            {data.map((d, i) => (
              <Cell key={i} fill={altColor?.(d.v) ?? color} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </Fill>
  );
}

export function Donut({ data }: { data: { name: string; v: number; color: string }[] }) {
  return (
    <div className="donut">
      <div className="donut-c">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie data={data} dataKey="v" innerRadius="62%" outerRadius="94%" style={{ stroke: "var(--panel-solid)" }} strokeWidth={3} isAnimationActive={false}>
              {data.map((d) => (
                <Cell key={d.name} fill={d.color} />
              ))}
            </Pie>
          </PieChart>
        </ResponsiveContainer>
      </div>
      <ul>
        {data.map((d) => (
          <li key={d.name}>
            <i style={{ background: d.color }} />
            <span>{d.name}</span>
            <b>{d.v.toFixed(0)}%</b>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function Table({ head, rows }: { head: string[]; rows: ReactNode[][] }) {
  return (
    <div className="table-wrap">
      <table className="tbl">
        <thead>
          <tr>
            {head.map((h) => (
              <th key={h}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i}>
              {r.map((c, j) => (
                <td key={j}>{c}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
