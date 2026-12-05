import { requireOwner, AdminError } from "@/lib/supabase/server";
import { sameOrigin, readBody, json, failure } from "@/lib/supabase/http";
import { revalidatePath, revalidateTag } from "next/cache";
export async function POST(request: Request) {
  try {
    sameOrigin(request);
    const client = await requireOwner();
    const { revision } = await readBody(request);
    // Revision 0 is the unsaved seed (see getDraft), so only a saved draft can go live.
    // The RPC also compares this number with the stored draft, so a stale tab cannot
    // publish a newer draft it never loaded.
    if (!Number.isSafeInteger(revision) || revision < 1)
      throw new AdminError("Save your draft before publishing.");
    const { error } = await client.rpc("publish_portfolio", {
      expected_revision: revision,
    });
    // publish_portfolio raises "revision_conflict" when the draft moved on (409, so the
    // editor asks for a reload); its other expected failure is "missing_asset", when a
    // linked upload is no longer in storage, hence the hint about uploaded files.
    if (error)
      throw new AdminError(
        error.message.includes("revision_conflict")
          ? "Draft changed. Reload before publishing."
          : "Unable to publish. Check that uploaded files still exist.",
        error.message.includes("revision_conflict") ? 409 : 500,
      );
    // The published content is cached for an hour under this tag; expiring it now
    // (rather than waiting) makes the new version visible on the next request.
    revalidateTag("portfolio-content", { expire: 0 });
    revalidatePath("/");
    return json({ published: true, revision });
  } catch (e) {
    return failure(e);
  }
}
