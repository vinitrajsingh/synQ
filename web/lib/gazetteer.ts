import "server-only";
import data from "@/data/gazetteer.json";

/**
 * Dictionaries exported from the Python pipeline (data-pipeline: `python run.py export-web`), so the web app
 * recognises colleges, companies, skills and sectors exactly the way founder facts were extracted.
 */
type Entry = { canon: string; group: string; re: RegExp; len: number };
export type Hit = { canon: string; group: string; start: number; end: number };

type RawEntry = { canon: string; group: string; src: string; i: boolean; len: number };

function compile(list: RawEntry[]): Entry[] {
  return list.map((e) => ({ canon: e.canon, group: e.group, re: new RegExp(e.src, e.i ? "gi" : "g"), len: e.len }));
}

class Gazetteer {
  constructor(private entries: Entry[]) {}

  /** Longest non-overlapping matches, in text order. */
  find(text: string): Hit[] {
    if (!text) return [];
    const hits: { size: number; start: number; end: number; canon: string; group: string }[] = [];
    for (const e of this.entries) {
      e.re.lastIndex = 0;
      for (const m of text.matchAll(e.re)) {
        const start = m.index ?? 0;
        hits.push({ size: m[0].length, start, end: start + m[0].length, canon: e.canon, group: e.group });
      }
    }
    hits.sort((a, b) => b.size - a.size || a.start - b.start);
    const taken: [number, number][] = [];
    const out: Hit[] = [];
    for (const h of hits) {
      if (taken.some(([s, e]) => h.start < e && h.end > s)) continue;
      taken.push([h.start, h.end]);
      out.push({ canon: h.canon, group: h.group, start: h.start, end: h.end });
    }
    return out.sort((a, b) => a.start - b.start);
  }

  groupOf(canon: string): string | null {
    return this.entries.find((e) => e.canon === canon)?.group ?? null;
  }
}

export const COLLEGES = new Gazetteer(compile(data.colleges as RawEntry[]));
export const COMPANIES = new Gazetteer(compile(data.companies as RawEntry[]));
export const SKILLS = new Gazetteer(compile(data.skills as RawEntry[]));

const CITIES = data.cities as Record<string, string>;

export function normalizeCity(text: string | null | undefined): string | null {
  if (!text) return null;
  const first = text.split(/[,;/]/)[0].trim().toLowerCase();
  if (!first) return null;
  return CITIES[first] ?? first.replace(/\b\w/g, (c) => c.toUpperCase());
}

export const SECTORS = [
  "Fintech", "AI", "SaaS / B2B", "Developer Tools", "Healthtech", "Edtech", "E-commerce / D2C", "Logistics",
  "Climate / Energy", "HR / Hiring", "Legal", "Agritech", "Real Estate", "Gaming",
];
