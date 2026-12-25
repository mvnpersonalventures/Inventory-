import { AskChat } from "@/components/ask/AskChat";
import { pageContext } from "@/lib/page";

export const metadata = { title: "Ask" };

export default async function AskPage() {
  await pageContext();
  return <AskChat />;
}
