import js from "@eslint/js";
import globals from "globals";

export default [
  { ignores: [".worktrees/", ".claude/"] },
  js.configs.recommended,
  {
    languageOptions: {
      ecmaVersion: "latest",
      sourceType: "module",
      globals: globals.node,
    },
    rules: {
      "no-restricted-imports": [
        "error",
        ...["http", "https", "http2", "net", "dns", "tls", "dgram"].map((m) => ({
          name: `node:${m}`,
          message: "preflightrig never uses the network.",
        })),
      ],
    },
  },
];
