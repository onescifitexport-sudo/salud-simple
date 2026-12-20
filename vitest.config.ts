import path from "node:path";
import { defineConfig } from "vitest/config";

// Mirror the tsconfig "@/*" alias so tests can import modules that use it.
// Bundled image requires inside lib/salud/data.ts are replaced by null in tests:
// vitest cannot resolve require() of static assets and no test reads them.
export default defineConfig({
  resolve: {
    alias: { "@": path.resolve(__dirname) },
  },
  plugins: [
    {
      name: "stub-static-asset-requires",
      enforce: "pre",
      transform(code, id) {
        if (!id.endsWith("/lib/salud/data.ts")) return null;
        return code.replace(/require\("@\/assets\/[^"]+"\)/g, "null");
      },
    },
  ],
});
