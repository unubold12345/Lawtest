import type { MetadataRoute } from "next";

const BASE = "https://lexlab.site";

// The 2026 preparation pages are for signed-in visitors only (see proxy.ts), so they are not listed.
export default function sitemap(): MetadataRoute.Sitemap {
  const now = new Date();
  return [
    { url: `${BASE}/exams`, lastModified: now, changeFrequency: "weekly", priority: 0.9 },
    { url: `${BASE}/plans`, lastModified: now, changeFrequency: "monthly", priority: 0.8 },
    { url: `${BASE}/`, lastModified: now, changeFrequency: "daily", priority: 1 },
    { url: `${BASE}/plans/lawyer-2026-full`, lastModified: now, changeFrequency: "monthly", priority: 0.5 },
  ];
}
