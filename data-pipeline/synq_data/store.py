"""Step 6: write everything to SQLite (for the app) and a JSON export (for the submission)."""
from __future__ import annotations

import json
import sqlite3

from . import config

SCHEMA = """
DROP TABLE IF EXISTS companies; DROP TABLE IF EXISTS founders; DROP TABLE IF EXISTS facts; DROP TABLE IF EXISTS emails;
CREATE TABLE companies (id TEXT PRIMARY KEY, name TEXT, website TEXT, domain TEXT, one_liner TEXT, description TEXT,
  industry TEXT, tags TEXT, batch TEXT, batch_year INT, team_size INT, is_hiring INT, city TEXT, source TEXT,
  source_url TEXT, select_score REAL, select_reasons TEXT);
CREATE TABLE founders (id TEXT PRIMARY KEY, company_id TEXT REFERENCES companies(id), name TEXT, role TEXT, bio TEXT,
  linkedin TEXT, x TEXT, city TEXT, confidence REAL, verified INT, source_types TEXT, sources TEXT);
CREATE TABLE facts (founder_id TEXT REFERENCES founders(id), kind TEXT, value TEXT, grp TEXT, evidence TEXT,
  source TEXT, source_type TEXT);
CREATE TABLE emails (founder_id TEXT PRIMARY KEY REFERENCES founders(id), email TEXT, status TEXT, confidence REAL,
  method TEXT, mx_provider TEXT, catch_all INT, alternatives TEXT, company_contacts TEXT, pattern_evidence TEXT,
  checks TEXT, founders_inbox TEXT, fallback TEXT);
CREATE INDEX idx_facts_founder ON facts(founder_id);
CREATE INDEX idx_founders_company ON founders(company_id);
"""


def write(companies, founders, emails):
    con = sqlite3.connect(config.DB_PATH)
    con.executescript(SCHEMA)
    con.executemany("INSERT INTO companies VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)", [
        (c["id"], c["name"], c["website"], c["domain"], c["one_liner"], c["description"], c["industry"],
         json.dumps(c["tags"]), c["batch"], c["batch_year"], c["team_size"], int(c["is_hiring"]), c["city"],
         c["source"], c["source_url"], c.get("select_score"), json.dumps(c.get("select_reasons", [])))
        for c in companies])
    con.executemany("INSERT INTO founders VALUES (?,?,?,?,?,?,?,?,?,?,?,?)", [
        (f["id"], f["company_id"], f["name"], f["role"], f["bio"], f["linkedin"], f["x"], f["city"], f["confidence"],
         int(f["verified"]), json.dumps(f["source_types"]), json.dumps(f["sources"])) for f in founders])
    con.executemany("INSERT INTO facts VALUES (?,?,?,?,?,?,?)", [
        (f["id"], x["kind"], x["value"], x.get("group"), x.get("evidence"), x.get("source"), x.get("source_type"))
        for f in founders for x in f["facts"]])
    con.executemany("INSERT INTO emails VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)", [
        (e["founder_id"], e["email"], e["status"], e["confidence"], e["method"], e["mx_provider"],
         None if e["catch_all"] is None else int(e["catch_all"]), json.dumps(e["alternatives"]),
         json.dumps(e["company_contacts"]), json.dumps(e.get("pattern_evidence")), json.dumps(e.get("checks", [])),
         e.get("founders_inbox"), json.dumps(e.get("fallback")))
        for e in emails])
    con.commit()
    con.close()

    by_company = {c["id"]: c for c in companies}
    by_founder = {e["founder_id"]: e for e in emails}
    export = [{**f, "company": by_company[f["company_id"]], "email": by_founder.get(f["id"])} for f in founders]
    (config.OUT / "founders.json").write_text(json.dumps(export, indent=2, ensure_ascii=False), encoding="utf-8")
    return config.DB_PATH, config.OUT / "founders.json"


def load_export():
    path = config.OUT / "founders.json"
    return json.loads(path.read_text(encoding="utf-8")) if path.exists() else []
