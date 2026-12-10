import { useEffect, useRef, useState } from "react";
import { Volume2, VolumeX, ArrowRight } from "lucide-react";

/** Full-screen cinematic intro. The logo is deliberately NOT shown here. */
export default function Intro({ onEnter, onStart }: { onEnter: () => void; onStart: () => void }) {
  const vid = useRef<HTMLVideoElement>(null);
  const [muted, setMuted] = useState(true);
  const [ended, setEnded] = useState(false);
  const [leaving, setLeaving] = useState(false);

  useEffect(() => {
    // warm up the street-lighting data function while the video plays
    fetch("/api/readings", { cache: "no-store" }).catch(() => undefined);
    vid.current?.play().catch(() => undefined);
  }, []);

  const enter = () => {
    setLeaving(true);
    onStart();
    setTimeout(onEnter, 550);
  };

  return (
    <div className={`intro ${leaving ? "leaving" : ""}`}>
      <video
        ref={vid}
        className="intro-video"
        src="/intro.mp4"
        poster="/intro-poster.jpg"
        autoPlay
        loop
        muted={muted}
        playsInline
        preload="auto"
        onEnded={() => setEnded(true)}
      />
      <div className="intro-shade" />
      <div className="intro-copy">
        <p className="intro-kicker">New Cairo</p>
        <h1>Smart City Operations Center</h1>
        <p className="intro-sub">Buildings · Street Lighting · Water Management</p>
        <button className={`enter ${ended ? "pulse" : ""}`} onClick={enter}>
          Enter Dashboard <ArrowRight size={18} />
        </button>
      </div>
      <button className="sound" onClick={() => setMuted((m) => !m)} aria-label={muted ? "Turn sound on" : "Turn sound off"}>
        {muted ? <VolumeX size={18} /> : <Volume2 size={18} />}
      </button>
    </div>
  );
}
