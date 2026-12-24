import { Card, Skeleton } from "@clinic-os/ui";

export default function Loading() {
  return (
    <>
      <Skeleton className="h-9 w-48" />
      <Card className="grid gap-4"><Skeleton className="w-32" /><Skeleton /><Skeleton className="w-2/3" /></Card>
    </>
  );
}
