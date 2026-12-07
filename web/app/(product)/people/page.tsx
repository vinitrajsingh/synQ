import type { Metadata } from "next";
import { requireUser } from "@/lib/auth";
import { peopleRows } from "@/lib/views";
import { draftTopMatches } from "@/app/actions/app";
import { PeopleTable } from "@/components/people-table";
import { Button, EmptyState, LinkButton, PageHeader } from "@/components/ui";
import { IconMail } from "@/components/icons";

export const metadata: Metadata = { title: "People" };

export default async function PeoplePage() {
  const user = await requireUser();
  const rows = await peopleRows(user.id);
  if (!rows) {
    return (
      <>
        <PageHeader title="People" />
        <EmptyState title="Add your background first"
          body="We rank founders by what you share with them, so we need your CV or a few answers to start."
          action={<LinkButton href="/background" variant="primary">Add your background</LinkButton>} />
      </>
    );
  }
  const shared = rows.filter((r) => r.shared.length).length;
  const sectors = [...new Set(rows.map((r) => r.sector).filter(Boolean))].sort();
  const firstId = rows[0]?.id;
  return (
    <>
      <PageHeader
        title="People"
        sub={<><span className="text-fg">{rows.length}</span> founders ranked for you, <span className="text-fg">{shared}</span> with something in common.</>}
        actions={<>
          {firstId && <LinkButton href={`/people/${encodeURIComponent(firstId)}`} variant="secondary" size="sm">Dossier view</LinkButton>}
          <form action={draftTopMatches.bind(null, 5)}>
            <Button type="submit" variant="primary" size="sm"><IconMail size={14} /> Draft top 5</Button>
          </form>
        </>}
      />
      <PeopleTable rows={rows} sectors={sectors} />
    </>
  );
}
