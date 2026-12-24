import { Card, Skeleton } from "@clinic-os/ui";

export default function Loading() {
  return (
    <>
      <div className="flex justify-between gap-4"><Skeleton className="h-9 w-24" /><Skeleton className="h-10 w-40" /></div>
      <Skeleton className="h-10 w-64" />
      <Card className="divide-y divide-line py-2 md:py-2">
        {[0, 1, 2].map((row) => (
          <div key={row} className="flex gap-3 py-4">
            <Skeleton className="size-9 rounded-full" />
            <div className="grid gap-2"><Skeleton className="w-40" /><Skeleton className="w-56" /></div>
          </div>
        ))}
      </Card>
    </>
  );
}
