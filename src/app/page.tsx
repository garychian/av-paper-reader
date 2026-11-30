import { Suspense } from "react";
import { Library } from "@/components/library";

export default function Page() {
  return (
    <Suspense fallback={<p className="px-6 py-10 text-sm text-muted-foreground">正在打开文库…</p>}>
      <Library />
    </Suspense>
  );
}
