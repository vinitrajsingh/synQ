import type { Metadata } from "next";
import { requireUser } from "@/lib/auth";
import { getFounders, listOutreach } from "@/lib/data";
import { PipelineBoard, type Card } from "@/components/pipeline-board";
import { isOverdue } from "@/lib/views";
import { EmptyState, LinkButton, PageHeader } from "@/components/ui";

export const metadata: Metadata = { title: "Pipeline" };

export default async function PipelinePage() {
  const user = await requireUser();
  const [items, founders] = await Promise.all([listOutreach(user.id), getFounders()]);
  const byId = new Map(founders.map((f) => [f.id, f]));
  const cards: Card[] = items.filter((o) => o.status !== "draft").flatMap((o) => {
    const f = byId.get(o.founder_id);
    return f ? [{ id: f.id, name: f.name, role: f.role, startup: f.startup.name, status: o.status, sentAt: o.sent_at,
      updatedAt: o.updated_at, nextStep: o.next_step, due: o.follow_up_at,
      overdue: o.status !== "completed" && isOverdue(o.follow_up_at) }] : [];
  });
  const replied = cards.filter((c) => c.status !== "contacted").length;
  const rate = cards.length ? Math.round((100 * replied) / cards.length) : 0;

  return (
    <>
      <PageHeader title="Pipeline"
        sub={cards.length ? `${cards.length} conversation${cards.length === 1 ? "" : "s"}. ${rate}% replied so far.` : "Everyone you email gets a card here."} />
      {cards.length ? <PipelineBoard cards={cards} /> : (
        <EmptyState title="Your pipeline is empty"
          body="Send a test email from Messages and the founder moves here, so you can track replies and next steps."
          action={<LinkButton href="/messages" variant="primary">Go to messages</LinkButton>} />
      )}
    </>
  );
}
