import { dbFail, fail, withBody } from "@/lib/api";
import { AssetReplace } from "@/lib/schemas/home";
import { today } from "@/lib/today";

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return withBody(req, AssetReplace, async ({ installed_on, brand, model }, { db }) => {
    const { data, error } = await db.rpc("replace_asset", { p_asset: id, p_installed: installed_on, p_brand: brand, p_model: model, p_today: await today() });
    if (error) return dbFail(error);
    return data ? Response.json({ id: data }, { status: 201 }) : fail("That appliance was already replaced.", 404);
  });
}
