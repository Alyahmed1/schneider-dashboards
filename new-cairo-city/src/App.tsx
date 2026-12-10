import { lazy, Suspense, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Building2, Droplets, Lightbulb } from "lucide-react";
import Intro from "./Intro";
import StreetLighting from "./StreetLighting";
import { clockNow, useTick } from "./live";

const Buildings = lazy(() => import("./Buildings"));
const Water = lazy(() => import("./Water"));

type TabId = "buildings" | "street" | "water";
const TABS: { id: TabId; label: string; short: string; Icon: typeof Building2 }[] = [
  { id: "buildings", label: "Smart City Buildings", short: "Buildings", Icon: Building2 },
  { id: "street", label: "Street Lighting", short: "Lighting", Icon: Lightbulb },
  { id: "water", label: "Water Management", short: "Water", Icon: Droplets },
];

const fromHash = (): TabId | null => {
  const h = location.hash.replace("#", "");
  return TABS.some((t) => t.id === h) ? (h as TabId) : null;
};

function Clock() {
  useTick(1000);
  return <span className="clock">{clockNow()}</span>;
}

export default function App() {
  const [intro, setIntro] = useState(true); // every load / refresh starts at the cover video
  const [introKey, setIntroKey] = useState(0);
  const mainRef = useRef<HTMLElement>(null);
  const [tab, setTab] = useState<TabId>(() => fromHash() ?? "buildings");
  const [seen, setSeen] = useState<Set<TabId>>(() => new Set([fromHash() ?? "buildings"]));

  // while the cover video is up the 3D scene sleeps; when it goes, the opening animation plays once
  useLayoutEffect(() => {
    document.documentElement.dataset.cover = intro ? "1" : "0";
    const m = mainRef.current;
    if (!intro && m) {
      m.style.display = "none"; // hiding and showing restarts every CSS animation inside, without rebuilding anything
      void m.offsetHeight;
      m.style.display = "";
    }
  }, [intro]);

  // start fetching the heavy screens (3D twin, water) while the intro video plays
  useEffect(() => {
    void import("./Buildings");
    void import("./Water");
  }, []);

  const go = (t: TabId) => {
    setTab(t);
    setSeen((s) => new Set(s).add(t));
    history.replaceState(null, "", `#${t}`);
  };

  useEffect(() => {
    const on = () => {
      const t = fromHash();
      if (t) go(t);
    };
    window.addEventListener("hashchange", on);
    return () => window.removeEventListener("hashchange", on);
  }, []);

  return (
    <div className="shell">
      <header className="top">
        <button className="brand" onClick={() => { setIntroKey((k) => k + 1); setIntro(true); }} title="Back to the cover video" aria-label="New Cairo City Authority — back to the cover video">
          <img src="/logo.png" alt="" />
          <span className="brand-t">
            <b>Smart City Operations</b>
            <span>New Cairo City Authority</span>
          </span>
        </button>
        <nav className="tabs" role="tablist">
          {TABS.map(({ id, label, short, Icon }) => (
            <button key={id} role="tab" aria-selected={tab === id} className={tab === id ? "on" : ""} onClick={() => go(id)}>
              <Icon size={17} />
              <span className="full">{label}</span>
              <span className="short">{short}</span>
            </button>
          ))}
        </nav>
        <div className="top-r">
          <span className="live">
            <i /> Live · simulated data
          </span>
          <Clock />
        </div>
      </header>

      <main className="main" ref={mainRef}>
        <Suspense fallback={<div className="loading">Loading…</div>}>
          {seen.has("buildings") && (
            <div className="panel" hidden={tab !== "buildings"}>
              <Buildings />
            </div>
          )}
          {seen.has("water") && (
            <div className="panel" hidden={tab !== "water"}>
              <Water />
            </div>
          )}
        </Suspense>
        {seen.has("street") && (
          <div className="panel panel-street" hidden={tab !== "street"}>
            <StreetLighting active={tab === "street"} />
          </div>
        )}
      </main>
      {intro && <Intro key={`intro-${introKey}`} onEnter={() => setIntro(false)} />}
    </div>
  );
}
