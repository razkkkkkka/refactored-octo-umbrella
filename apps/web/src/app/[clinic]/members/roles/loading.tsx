import { Card, Skeleton } from "@clinic-os/ui";

export default function Loading() {
  return (
    <>
      <div className="flex justify-between gap-4"><Skeleton className="h-9 w-24" /><Skeleton className="h-10 w-32" /></div>
      <Skeleton className="h-10 w-64" />
      <Card className="divide-y divide-line py-2 md:py-2">
        {[0, 1, 2, 3].map((row) => (
          <div key={row} className="grid gap-2 py-4"><Skeleton className="w-32" /><Skeleton className="w-56" /><Skeleton className="w-40" /></div>
        ))}
      </Card>
    </>
  );
}
