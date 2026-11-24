import type { NextConfig } from "next";

const config: NextConfig = {
  // node:sqlite es parte de Node; no se empaqueta.
  serverExternalPackages: ["exceljs"],
};

export default config;
