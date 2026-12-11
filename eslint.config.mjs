import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTypeScript from "eslint-config-next/typescript";

export default defineConfig([
  ...nextVitals,
  ...nextTypeScript,
  globalIgnores([".next/**", ".next-demo/**", ".next-backend/**", ".wrangler/**", "backend/bindings.generated.d.ts", "out/**", "portal-out/**", "next-env.d.ts", "playwright-report/**", "test-results/**"]),
]);
