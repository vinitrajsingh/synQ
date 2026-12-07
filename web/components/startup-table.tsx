"use client";

import { useMemo, useState } from "react";
import { IconExternal, IconSearch } from "./icons";
import { Badge, cx, domainOf } from "./ui";

export type StartupRow = {
  id: string; name: string; website: string; oneLiner: string; batch: string; city: string; team: number | null;
  hiring: boolean; founders: number; verified: number; sector: string;
};

export function StartupTable({ rows }: { rows: StartupRow[] }) {
  const [q, setQ] = useState("");
  const [onlyFounders, setOnlyFounders] = useState(false);
  const shown = useMemo(() => {
    const n = q.trim().toLowerCase();
    return rows.filter((r) => (!onlyFounders || r.founders > 0) &&
      (!n || [r.name, r.oneLiner, r.city, r.sector, r.batch].join(" ").toLowerCase().includes(n)));
  }, [rows, q, onlyFounders]);

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <div className="relative w-full sm:w-[280px]">
          <IconSearch size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-fg-4" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search startups" aria-label="Search startups"
            className="field h-9 rounded-full pl-9 text-[13.5px]" />
        </div>
        <button type="button" aria-pressed={onlyFounders} onClick={() => setOnlyFounders(!onlyFounders)}
          className={cx("h-9 rounded-full border px-3.5 text-[13px] transition-colors",
            onlyFounders ? "border-fg/50 bg-fg text-bg" : "border-line-2 bg-panel-2 text-fg-2 hover:text-fg")}>
          With founders
        </button>
        <span className="ml-auto text-[12.5px] text-fg-3">{shown.length} of {rows.length}</span>
      </div>
      <div className="card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[860px] text-left text-[13.5px]">
            <thead>
              <tr className="border-b border-line text-[12px] text-fg-3">
                <th className="py-3 pl-5 font-medium">Startup</th>
                <th className="py-3 font-medium">Sector</th>
                <th className="py-3 font-medium">City</th>
                <th className="py-3 font-medium">Batch</th>
                <th className="py-3 font-medium">Team</th>
                <th className="py-3 font-medium">Founders</th>
                <th className="py-3 pr-5 font-medium">Verified emails</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((r) => (
                <tr key={r.id} className="border-b border-line last:border-0 hover:bg-panel-2">
                  <td className="max-w-[360px] py-3 pl-5 pr-4">
                    <div className="flex items-center gap-2">
                      <span className="font-medium">{r.name}</span>
                      {r.hiring && <Badge tone="ok" className="py-0 text-[11px]">Hiring</Badge>}
                      {r.website && (
                        <a href={r.website} target="_blank" rel="noopener noreferrer" aria-label={`Open ${domainOf(r.website)}`}
                          className="text-fg-4 hover:text-fg"><IconExternal size={12} /></a>
                      )}
                    </div>
                    <p className="truncate text-[12px] text-fg-3">{r.oneLiner}</p>
                  </td>
                  <td className="py-3 pr-4 text-fg-3">{r.sector || "-"}</td>
                  <td className="py-3 pr-4 text-fg-3">{r.city || "-"}</td>
                  <td className="py-3 pr-4 font-mono text-[12.5px] text-fg-3">{r.batch || "-"}</td>
                  <td className="py-3 pr-4 font-mono text-[12.5px] text-fg-3">{r.team ?? "-"}</td>
                  <td className="py-3 pr-4 font-mono text-[12.5px]">{r.founders || <span className="text-fg-4">0</span>}</td>
                  <td className="py-3 pr-5 font-mono text-[12.5px]">
                    {r.verified ? <span className="text-ok">{r.verified}</span> : <span className="text-fg-4">0</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
