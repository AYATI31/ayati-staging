import { WifiOff } from "lucide-react";
import Link from "next/link";

export default function OfflinePage() {
  return (
    <main className="mx-auto grid min-h-dvh max-w-md place-content-center gap-4 px-5 text-center">
      <WifiOff className="mx-auto h-8 w-8 text-ayati-teal" aria-hidden="true" />
      <h1 className="text-3xl font-medium text-ayati-ink">You are offline</h1>
      <p className="text-sm leading-6 text-ayati-muted">Reconnect to view or update a care journey. AYATI does not store patient journey details for offline use.</p>
      <Link href="/" className="focus-ring mx-auto inline-flex min-h-11 items-center rounded-md bg-ayati-teal px-5 text-sm font-medium text-white">Try again</Link>
    </main>
  );
}
