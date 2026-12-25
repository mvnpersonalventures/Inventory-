import { DeleteAccount } from "@/components/settings/DeleteAccount";
import { pageContext } from "@/lib/page";

export const metadata = { title: "Delete account" };

export default async function AccountPage() {
  const { db, household } = await pageContext();
  const { count } = await db.from("household_members").select("user_id", { count: "exact", head: true }).eq("household_id", household.household_id);
  const shared = (count ?? 1) > 1;
  return (
    <div className="space-y-5">
      <h1>Delete account</h1>
      <div className="card space-y-2">
        {shared ? (
          <>
            <p>You leave {household.name}, and your sign-in is deleted. The home, its photos and its lists stay with the other people in it.</p>
            {household.role === "owner" && <p>If nobody else is an owner, the person who has been in the home longest becomes one.</p>}
          </>
        ) : <p>This deletes your sign-in and everything in {household.name}: photos, rooms, appliances, history, inventory and lists.</p>}
        <p className="font-medium">This can&apos;t be undone.</p>
      </div>
      <DeleteAccount />
    </div>
  );
}
