"use client";

import { Button } from "@/components/ui/button";

export default function Error({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="mx-auto max-w-lg px-6 py-20">
      <h1 className="font-serif text-3xl font-semibold">这一页没有打开</h1>
      <p className="mt-3 text-sm leading-6 text-muted-foreground">可以重试，或回到文库继续读。</p>
      <Button className="mt-6" onClick={() => reset()}>
        重试
      </Button>
    </div>
  );
}
