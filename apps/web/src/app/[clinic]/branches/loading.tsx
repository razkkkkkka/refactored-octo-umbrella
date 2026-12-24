import { Card, Skeleton } from "@clinic-os/ui";

export default function Loading() {
  return (
    <>
      <div className="flex justify-between gap-4"><Skeleton className="h-9 w-32" /><Skeleton className="h-10 w-40" /></div>
      <Skeleton className="h-10 w-48" />
      <Card className="divide-y divide-line py-2 md:py-2">
        {[0, 1, 2].map((row) => (
          <div key={row} className="grid gap-2 py-4"><Skeleton className="w-40" /><Skeleton className="w-64" /></div>
        ))}
      </Card>
    </>
  );
}
