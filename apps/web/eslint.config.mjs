import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTypeScript from "eslint-config-next/typescript";

export default defineConfig([
  ...nextVitals,
  ...nextTypeScript,
  {
    rules: {
      "no-restricted-syntax": [
        "warn",
        {
          selector: "JSXOpeningElement[name.name='button']",
          message:
            "Tuân thủ Button System: Bắt buộc import và sử dụng <Button> từ '@/components/ui/button' thay vì thẻ <button> thô.",
        },
      ],
    },
  },
  {
    files: [
      "components/ui/button.tsx",
      "**/*.test.tsx",
      "**/*.test.ts",
      "tests/**",
    ],
    rules: {
      "no-restricted-syntax": "off",
    },
  },
  globalIgnores([".next/**", "out/**", "build/**", "next-env.d.ts"]),
]);
