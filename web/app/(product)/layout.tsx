import { requireUser } from "@/lib/auth";
import { listOutreach } from "@/lib/data";
import { dueFollowUps } from "@/lib/views";
import { MobileNav, Sidebar } from "@/components/sidebar";

export default async function ProductLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  const items = await listOutreach(user.id);
  const counts = {
    drafts: items.filter((o) => o.status === "draft").length,
    active: items.filter((o) => o.status !== "draft" && o.status !== "completed").length,
    due: dueFollowUps(items).length,
  };
  return (
    <div className="flex min-h-dvh">
      <Sidebar user={{ fullName: user.fullName, email: user.email }} counts={counts} />
      <div className="min-w-0 flex-1">
        <MobileNav />
        <main className="mx-auto w-full max-w-[1240px] px-5 py-8 sm:px-8 lg:py-10">{children}</main>
      </div>
    </div>
  );
}
