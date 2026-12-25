import { notFound } from "next/navigation";
import { SetupCheck } from "@/components/settings/SetupCheck";
import { serverEnv } from "@/lib/env.server";
import { pageContext } from "@/lib/page";

export const metadata = { title: "Setup check" };

export default async function SetupCheckPage() {
  await pageContext();
  if (!serverEnv().SHOW_SETUP_CHECK) notFound();
  return <SetupCheck />;
}
