import { buildLlmsTxt } from "@/lib/llms";
import { getCategoriesForSeo } from "@/lib/seo-data";
import { SITE_NAME, SITE_URL } from "@/lib/site";

// GET /llms.txt: the shop's guide for AI assistants (lib/llms.ts). The categories come from the public
// API, cached for hours like the sitemap; if the API can't be reached the file still has every other line.
export async function GET() {
  const categories = await getCategoriesForSeo();
  return new Response(buildLlmsTxt({ siteName: SITE_NAME, siteUrl: SITE_URL, categories }), {
    headers: { "Content-Type": "text/plain; charset=utf-8" },
  });
}
