import "server-only";

import { cookies } from "next/headers";
import { todayIn } from "@/lib/dates";

/** Today's date where the user is. The browser stores its timezone in `tz`. */
export async function today(): Promise<string> {
  const tz = (await cookies()).get("tz")?.value;
  return todayIn(tz ? decodeURIComponent(tz) : undefined);
}
