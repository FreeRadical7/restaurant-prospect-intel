import globals from "globals";

export default [
  {ignores: ["node_modules/"]},
  {
    files: ["js/**/*.js"],
    languageOptions: {ecmaVersion: 2024, sourceType: "module", globals: globals.browser},
    rules: {
      "no-undef": "error",
      "no-unused-vars": ["error", {args: "none", caughtErrors: "none"}],
      "no-throw-literal": "error",
      "prefer-promise-reject-errors": "error",
      "no-floating-decimal": "error",
    },
  },
  {
    files: ["app/**/*.mjs", "scripts/**/*.mjs", "tests/**/*.mjs", "eslint.config.js"],
    // tests/lookup.mjs also holds a stub that runs in the page.
    languageOptions: {ecmaVersion: 2024, sourceType: "module", globals: {...globals.node, ...globals.browser}},
    rules: {"no-undef": "error", "no-unused-vars": "error"},
  },
];
