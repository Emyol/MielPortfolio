import "server-only";
import { unstable_cache } from "next/cache";
import { seedContent, validateContent, type PortfolioContent } from "./model";
import {
  AdminError,
  publicClient,
  requireOwner,
  supabaseConfig,
} from "@/lib/supabase/server";

// Shared across requests: uses the cookie-free public client so every visitor gets the
// same cached copy. Refreshes hourly, and the publish route expires the
// "portfolio-content" tag so a new publish shows up immediately.
const readPublished = unstable_cache(
  async (): Promise<PortfolioContent> => {
    const { data, error } = await publicClient()
      .from("portfolio_published")
      .select("content")
      .eq("id", 1)
      .maybeSingle();
    if (error) throw new Error("Published content is unavailable.");
    // No row until the first publish, so fall back to the bundled seed.
    if (!data) return seedContent;
    return validateContent(data.content);
  },
  // Bump the version suffix if the cached shape changes, so old entries are not reused.
  ["portfolio-published-v1"],
  { revalidate: 3600, tags: ["portfolio-content"] },
);

export async function getPublishedContent(): Promise<PortfolioContent> {
  if (!supabaseConfig()) return seedContent;
  // On a warm cache Next retains the previous successful value after refresh failures.
  // A cold start cannot recover database content; keep the original portfolio available.
  try {
    return await readPublished();
  } catch {
    return seedContent;
  }
}
export async function getDraft(): Promise<{
  content: PortfolioContent;
  revision: number;
}> {
  const client = await requireOwner();
  const { data, error } = await client
    .from("portfolio_draft")
    .select("content,revision")
    .eq("id", 1)
    .maybeSingle();
  if (error)
    throw new AdminError(
      "Unable to load the draft. Check database setup.",
      503,
    );
  return data
    ? { content: data.content as PortfolioContent, revision: data.revision }
    // Revision 0 marks an unsaved seed: saving accepts it, but publishing requires >= 1.
    : { content: seedContent, revision: 0 };
}
