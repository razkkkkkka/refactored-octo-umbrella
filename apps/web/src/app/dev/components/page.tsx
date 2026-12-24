import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Gallery } from "./gallery";

/** Component gallery for developers and accessibility tests. Not reachable unless switched on, which production never does. */
export default async function Page() {
  await connection();
  if (process.env.ENABLE_COMPONENT_GALLERY !== "1") notFound();
  return <Gallery />;
}
