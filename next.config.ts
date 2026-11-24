import type { NextConfig } from "next";

const config: NextConfig = {
  // node:sqlite es parte de Node; no se empaqueta.
  serverExternalPackages: ["exceljs"],
  // Fotos de comprobantes desde el celular (hasta 15 MB).
  experimental: { serverActions: { bodySizeLimit: "16mb" } },
};

export default config;
