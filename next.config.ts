import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  serverExternalPackages: ["pdfkit", "@prisma/client", "bcryptjs"],
};

export default nextConfig;
