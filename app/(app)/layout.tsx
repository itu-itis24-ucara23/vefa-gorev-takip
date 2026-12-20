import { TopBar } from "@/components/layout/top-bar";
import { requireActiveUser } from "@/lib/auth";

/** Onaylı kullanıcıların gördüğü uygulama kabuğu. */
export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requireActiveUser();
  return (
    <>
      <TopBar user={user} />
      <div className="flex flex-1 flex-col">{children}</div>
    </>
  );
}
