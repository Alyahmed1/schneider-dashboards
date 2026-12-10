import { useEffect, useRef, useState } from "react";

/** Re-renders the caller every `ms` and returns the tick count. */
export function useTick(ms = 2000): number {
  const [t, setT] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setT((x) => x + 1), ms);
    return () => clearInterval(id);
  }, [ms]);
  return t;
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

export function walk(v: number, min: number, max: number, step: number): number {
  return clamp(v + (Math.random() - 0.5) * 2 * step, min, max);
}

/** A simulated reading: random walk inside [min,max] with a rolling history. */
export function useSeries(start: number, min: number, max: number, step: number, len = 30, ms = 2000) {
  const ref = useRef<number[]>([]);
  if (ref.current.length === 0) {
    let v = start;
    const seed: number[] = [];
    for (let i = 0; i < len; i++) {
      v = walk(v, min, max, step);
      seed.push(v);
    }
    ref.current = seed;
  }
  const [, force] = useState(0);
  useEffect(() => {
    const id = setInterval(() => {
      const a = ref.current;
      a.push(walk(a[a.length - 1], min, max, step));
      if (a.length > len) a.shift();
      force((x) => x + 1);
    }, ms);
    return () => clearInterval(id);
  }, [min, max, step, len, ms]);
  const a = ref.current;
  return { value: a[a.length - 1], series: a.slice() };
}

export const fmt = (n: number, d = 0) =>
  n.toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d });

export const pad2 = (n: number) => String(n).padStart(2, "0");

export function clockNow(): string {
  const d = new Date();
  return `${pad2(d.getHours())}:${pad2(d.getMinutes())}:${pad2(d.getSeconds())}`;
}
