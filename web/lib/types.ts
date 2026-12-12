export type Fact = {
  kind: string;
  value: string;
  group?: string | null;
  evidence?: string | null;
  source?: string | null;
};

export type EmailRecord = {
  email: string | null;
  status: string;
  confidence: number;
  method: string;
  mx_provider?: string | null;
  catch_all?: boolean | null;
  alternatives?: string[];
  checks?: { address: string; verdict: string; by: string }[];
  pattern_evidence?: { pattern: string; sources: string[] } | null;
  founders_inbox?: string | null;
  fallback?: { email: string; confidence: number; why: string } | null;
};

export type Startup = {
  id: string;
  name: string;
  website: string;
  domain: string;
  one_liner: string | null;
  description: string | null;
  industry: string | null;
  tags: string[];
  batch: string | null;
  team_size: number | null;
  is_hiring: boolean;
  city: string | null;
  sectors: string[];
};

export type Founder = {
  id: string;
  startup_id: string;
  name: string;
  role: string;
  bio: string;
  linkedin: string | null;
  sources: string[];
  facts: Fact[];
  confidence: number;
  verified: boolean;
  email: EmailRecord;
  startup: Startup;
};

export type Answers = {
  hometown?: string;
  current_city?: string;
  colleges?: string[];
  past_companies?: string[];
  interests?: string[];
  roles?: string[];
  sectors?: string[];
  team_size_pref?: "early" | "growth" | "any";
  about?: string;
  linkedin?: string;
  website?: string;
};

export type Profile = {
  name: string;
  education: Fact[];
  companies: Fact[];
  skills: Fact[];
  sectors: Fact[];
  hometown: string | null;
  current_city: string | null;
  roles: string[];
  team_size_pref: "early" | "growth" | "any";
  interests: string[];
  about: string;
  /** LinkedIn / GitHub / portfolio links for the email sign-off */
  links?: string[];
  match_text: string;
  warning?: string;
  /** Text read from the uploaded CV (server side only; stripped before sending to the browser). */
  cv_text?: string;
};

export type Reason = {
  type: "college" | "company" | "hometown" | "interest" | "fit" | "sector" | "city" | "hiring";
  text: string;
  evidence?: string | null;
  source?: string | null;
};

export type Match = {
  founder_id: string;
  rank: number;
  score: number;
  connection: string;
  reasons: Reason[];
};

export type OutreachStatus = "draft" | "contacted" | "replied" | "meeting" | "completed";

export type Outreach = {
  founder_id: string;
  status: OutreachStatus;
  subject: string;
  body: string;
  to_email: string;
  next_step: string;
  jd: string;
  created_at: string;
  updated_at: string;
  sent_at: string | null;
  follow_up_at: string | null;
};

export type EmailLabel = "verified" | "likely" | "guess" | "none";

export function emailLabel(e: EmailRecord | null | undefined): EmailLabel {
  const s = e?.status;
  if (s === "published" || s === "verified" || s === "manual") return "verified";
  if (s === "pattern") return "likely";
  if (s === "guess") return "guess";
  return "none";
}
