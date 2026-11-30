import Link from "next/link";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <div className="mx-auto max-w-lg px-6 py-20">
      <h1 className="font-serif text-3xl font-semibold">没有这篇论文</h1>
      <p className="mt-3 text-sm leading-6 text-muted-foreground">这个链接对不上文库里的 92 篇。回到文库继续找。</p>
      <Button className="mt-6" nativeButton={false} render={<Link href="/" />}>
        返回文库
      </Button>
    </div>
  );
}
