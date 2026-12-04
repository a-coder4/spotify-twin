import { listenerForLink } from "@/lib/server";
import RemoveConfirmation from "@/components/remove-confirmation";
export const metadata = {
  title: "Delete myself from the search",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};
export const dynamic = "force-dynamic";
export default async function RemovePage({
  params,
}: {
  params: Promise<{ key: string }>;
}) {
  const { key } = await params;
  const link = await listenerForLink(key);
  return (
    <main id="main" className="shell lone removal-shell">
      <RemoveConfirmation
        token={key}
        valid={link?.kind === "remove" && !!link.email}
      />
    </main>
  );
}
