import type { MetadataRoute } from "next";
import { urlSitio } from "@/lib/catalogo/datos";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: "/", disallow: ["/panel", "/login"] },
    sitemap: `${urlSitio()}/sitemap.xml`,
  };
}
