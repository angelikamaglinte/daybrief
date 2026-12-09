import type { MetadataRoute } from "next";

// A personal dashboard: only the sign-in page is worth indexing.
export default function robots(): MetadataRoute.Robots {
  return { rules: { userAgent: "*", allow: "/signin", disallow: "/" } };
}
