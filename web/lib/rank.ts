import "server-only";
import type { Fact, Founder, Match, Profile, Reason } from "./types";

/**
 * Port of data-pipeline/synq_data/rank.py. Every point of score comes with a reason and its evidence,
 * so the email writer can only use real, shared facts.
 */
export const WEIGHTS = {
  college: 0.24, company: 0.18, fit: 0.16, hometown: 0.08, interest: 0.08, sector: 0.09, city: 0.06,
  hiring: 0.06, role: 0.05,
} as const;
type Component = keyof typeof WEIGHTS;

const FAMILIES = new Set(["IIT", "IIM", "NIT", "IIIT", "BITS"]);
const ENGINEERING = new Set(["engineering", "data", "ml", "ai", "backend", "frontend", "fullstack", "full-stack", "devops"]);
const BUSINESS = new Set(["product", "design", "growth", "business", "marketing", "sales", "operations", "strategy", "finance"]);
const PERSONAL: Reason["type"][] = ["college", "company", "hometown", "interest", "city", "sector", "fit"];

// scikit-learn's English stop words (used by the pipeline's TfidfVectorizer)
const STOP = new Set(`a about above across after afterwards again against all almost alone along already also although always
am among amongst amoungst amount an and another any anyhow anyone anything anyway anywhere are around as at back be became
because become becomes becoming been before beforehand behind being below beside besides between beyond bill both bottom
but by call can cannot cant co con could couldnt cry de describe detail do done down due during each eg eight either eleven
else elsewhere empty enough etc even ever every everyone everything everywhere except few fifteen fifty fill find fire
first five for former formerly forty found four from front full further get give go had has hasnt have he hence her here
hereafter hereby herein hereupon hers herself him himself his how however hundred i ie if in inc indeed interest into is it
its itself keep last latter latterly least less ltd made many may me meanwhile might mill mine more moreover most mostly
move much must my myself name namely neither never nevertheless next nine no nobody none noone nor not nothing now nowhere
of off often on once one only onto or other others otherwise our ours ourselves out over own part per perhaps please put
rather re same see seem seemed seeming seems serious several she should show side since sincere six sixty so some somehow
someone something sometime sometimes somewhere still such system take ten than that the their them themselves then thence
there thereafter thereby therefore therein thereupon these they thick thin third this those though three through
throughout thru thus to together too top toward towards twelve twenty two un under until up upon us very via was we well
were what whatever when whence whenever where whereafter whereas whereby wherein whereupon wherever whether which while
whither who whoever whole whom whose why will with within without would yet you your yours yourself yourselves`.split(/\s+/));

function terms(text: string): string[] {
  const toks = (text.toLowerCase().match(/\b\w\w+\b/g) ?? []).filter((t) => !STOP.has(t));
  const out = [...toks];
  for (let i = 0; i < toks.length - 1; i++) out.push(`${toks[i]} ${toks[i + 1]}`);
  return out;
}

type Vec = Map<string, number>;

/** TF-IDF with sublinear tf, smoothed idf and L2 norm (scikit-learn defaults used by the pipeline). */
function tfidf(docs: string[]): Vec[] {
  const tfs = docs.map((d) => {
    const m: Vec = new Map();
    for (const t of terms(d)) m.set(t, (m.get(t) ?? 0) + 1);
    return m;
  });
  const df: Vec = new Map();
  for (const m of tfs) for (const t of m.keys()) df.set(t, (df.get(t) ?? 0) + 1);
  const n = docs.length;
  return tfs.map((m) => {
    const v: Vec = new Map();
    let norm = 0;
    for (const [t, c] of m) {
      const w = (1 + Math.log(c)) * (Math.log((1 + n) / (1 + (df.get(t) ?? 0))) + 1);
      v.set(t, w);
      norm += w * w;
    }
    norm = Math.sqrt(norm) || 1;
    for (const [t, w] of v) v.set(t, w / norm);
    return v;
  });
}

function cosine(a: Vec, b: Vec): number {
  let s = 0;
  const [small, big] = a.size < b.size ? [a, b] : [b, a];
  for (const [t, w] of small) s += w * (big.get(t) ?? 0);
  return s;
}

// Words that match almost every startup description and say nothing about fit.
const GENERIC_TERMS = new Set(("startup startups company companies team teams local stack build building built platform " +
  "products product india indian users user business businesses solution solutions services service open based new " +
  "using use work working help helps world leading best simple easy fast modern way time people customers customer " +
  "global online app apps tools tool make makes").split(" "));

function sharedTerms(a: Vec, b: Vec, exclude: Set<string>, k = 3): string[] {
  return [...a.entries()]
    .map(([t, w]) => [t, w * (b.get(t) ?? 0)] as const)
    .filter(([t, p]) => p > 0 && !/\d/.test(t) && !t.split(" ").some((w) => exclude.has(w) || GENERIC_TERMS.has(w)))
    .sort((x, y) => y[1] - x[1])
    .slice(0, k)
    .map(([t]) => t);
}

function companyText(f: Founder): string {
  const c = f.startup;
  return [c.name, c.one_liner, c.description, c.industry, ...(c.tags ?? [])].filter(Boolean).join(" ");
}

function roleScore(role: string, userRoles: string[]): number {
  const r = (role || "").toLowerCase();
  const isTech = /\bcto\b|tech|engineering/.test(r);
  const isBiz = /\bceo\b|\bcoo\b|\bcpo\b|business|operations|product/.test(r);
  if (userRoles.some((u) => ENGINEERING.has(u))) return isTech ? 1 : 0.5;
  if (userRoles.some((u) => BUSINESS.has(u))) return isBiz ? 1 : 0.5;
  return 0.5;
}

const norm = (t: string) => (t || "").toLowerCase().replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim();
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

function interestMatch(mine: string[], theirs: Fact[]): Fact | null {
  for (const f of theirs) {
    const a = norm(f.value);
    for (const m of mine) {
      const b = norm(m);
      if (a && b && (new RegExp(`\\b${esc(b)}\\b`).test(a) || new RegExp(`\\b${esc(a)}\\b`).test(b))) return f;
    }
  }
  return null;
}

export function rank(profile: Profile, founders: Founder[]): Match[] {
  if (!founders.length) return [];
  const startupIds = [...new Set(founders.map((f) => f.startup_id))];
  const textById = new Map(founders.map((f) => [f.startup_id, companyText(f)]));
  const userText = [profile.match_text, ...profile.skills.map((s) => s.value), ...profile.sectors.map((s) => s.value)]
    .join(" ");
  const vecs = tfidf([...startupIds.map((id) => textById.get(id) ?? ""), userText]);
  const userVec = vecs[vecs.length - 1];
  const sims = startupIds.map((_, i) => cosine(vecs[i], userVec));
  const maxSim = Math.max(...sims, 1e-9);
  const fitBy = new Map(startupIds.map((id, i) => [id, { fit: sims[i] / maxSim, vec: vecs[i] }]));

  const uEdu = new Set(profile.education.map((e) => e.value));
  const uFam = new Map(profile.education.filter((e) => FAMILIES.has(e.group ?? "")).map((e) => [e.group!, e.value]));
  const uCos = new Map(profile.companies.map((c) => [c.value, c]));
  const uSectors = new Set(profile.sectors.map((s) => s.value));
  const uCities: [string, string][] = [];
  if (profile.hometown) uCities.push(["hometown", profile.hometown]);
  if (profile.current_city) uCities.push(["current city", profile.current_city]);

  const results = founders.map((f) => {
    const c = f.startup;
    const comp: Partial<Record<Component, number>> = {};
    const reasons: Reason[] = [];
    const r = (type: Reason["type"], text: string, ev?: Fact | null) =>
      reasons.push({ type, text, evidence: ev?.evidence ?? null, source: ev?.source ?? null });

    const edu = f.facts.filter((x) => x.kind === "education");
    const exact = edu.find((x) => uEdu.has(x.value));
    if (exact) {
      comp.college = 1;
      r("college", `You both studied at ${exact.value}`, exact);
    } else {
      const fam = edu.find((x) => uFam.has(x.group ?? ""));
      if (fam) {
        comp.college = 0.4;
        r("college", `Fellow ${fam.group} alum (${fam.value})`, fam);
      }
    }

    const jobs = f.facts.filter((x) => x.kind === "company");
    const sharedJob = jobs.find((x) => uCos.has(x.value));
    if (sharedJob) {
      comp.company = 1;
      r("company", `You both worked at ${sharedJob.value}`, sharedJob);
    } else if (uCos.has(c.name)) {
      comp.company = 1;
      r("company", `You have worked at ${c.name}`, uCos.get(c.name));
    }

    const home = f.facts.find((x) => x.kind === "hometown");
    if (home && profile.hometown && norm(home.value) === norm(profile.hometown)) {
      comp.hometown = 1;
      r("hometown", `You're both from ${home.value}`, home);
    }
    const sharedInterest = interestMatch(profile.interests, f.facts.filter((x) => x.kind === "interest"));
    if (sharedInterest) {
      comp.interest = 1;
      r("interest", `You're both into ${sharedInterest.value}`, sharedInterest);
    }

    const fit = fitBy.get(f.startup_id)!;
    comp.fit = fit.fit;
    if (fit.fit >= 0.35) {
      const t = sharedTerms(fit.vec, userVec, new Set(c.name.toLowerCase().split(/\W+/).filter(Boolean)));
      if (t.length) r("fit", `Your work on ${t.join(", ")} lines up with what ${c.name} builds`);
    }

    const sharedSectors = (c.sectors ?? []).filter((s) => uSectors.has(s)).sort();
    if (sharedSectors.length) {
      comp.sector = 1;
      r("sector", `${c.name} is in ${sharedSectors.join(", ")}, a sector you picked`);
    }
    for (const [label, city] of uCities) {
      if (city === c.city) {
        comp.city = 1;
        r("city", `${c.name} is based in ${city}, your ${label}`);
        break;
      }
    }
    if (c.is_hiring) {
      comp.hiring = 1;
      r("hiring", `${c.name} is hiring now`);
    }
    comp.role = roleScore(f.role, profile.roles);

    let score = (Object.keys(comp) as Component[]).reduce((s, k) => s + WEIGHTS[k] * (comp[k] ?? 0), 0);
    const ts = c.team_size ?? 0;
    const pref = profile.team_size_pref;
    if ((pref === "early" && ts > 50) || (pref === "growth" && !(ts >= 50 && ts <= 500))) score *= 0.85;
    score *= 0.85 + 0.15 * (f.confidence ?? 0.5);

    const personal = reasons
      .filter((x) => PERSONAL.includes(x.type))
      .sort((a, b) => WEIGHTS[b.type as Component] * (comp[b.type as Component] ?? 0) -
        WEIGHTS[a.type as Component] * (comp[a.type as Component] ?? 0));
    return {
      founder_id: f.id,
      rank: 0,
      score: Math.round(1000 * score) / 10,
      connection: personal[0]?.text ?? "Relevant to your interests",
      reasons,
    };
  });
  results.sort((a, b) => b.score - a.score);
  results.forEach((m, i) => (m.rank = i + 1));
  return results;
}
