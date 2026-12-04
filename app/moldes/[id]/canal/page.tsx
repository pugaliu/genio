import { Suspense } from "react";
import { ChannelKitEditor } from "../../_components/ChannelKitEditor";

export default function KitDoCanalPage() {
  return (
    <Suspense fallback={<p className="text-sm text-muted">Carregando…</p>}>
      <ChannelKitEditor />
    </Suspense>
  );
}
