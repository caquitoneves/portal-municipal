import type { MetadataRoute } from "next";
import { seoPortal } from "../seo.ts";

export default async function robots(): Promise<MetadataRoute.Robots> {
  const { origin } = await seoPortal();
  return { rules: { userAgent: "*", allow: "/" }, sitemap: origin + "/sitemap.xml" };
}
