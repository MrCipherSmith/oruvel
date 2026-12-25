// Import boundaries (INF-M1, SIM-M1): the simulation core and the asset kit are pure
// TypeScript with no engine, DOM, UI or Node dependency. Front-end packages never reach
// into sim-core internals; they use its public entry point only.
import tseslint from "typescript-eslint";

const restrict = (patterns, message) => [
  "error",
  { patterns: [{ group: patterns, message }] },
];

export default tseslint.config(
  { ignores: ["**/dist/**", "**/node_modules/**", "assets/built/**", "shots-out/**", "docs/**", "**/*.gd", ".claude/**", ".metaproject/**", ".keryx/**"] },
  ...tseslint.configs.recommended,
  {
    files: ["packages/sim-core/src/**/*.ts"],
    ignores: ["**/*.test.ts"],
    rules: {
      "no-restricted-imports": restrict(
        ["@rc/ui", "@rc/render-babylon", "@rc/save", "@rc/audio", "@rc/map-tools", "@rc/asset-kit",
          "@babylonjs/*", "preact", "preact/*", "node:*", "fs", "path", "vite", "vite/*"],
        "sim-core is engine-independent: only @rc/content and its own files may be imported.",
      ),
      "no-restricted-globals": ["error",
        { name: "Date", message: "No wall clock in the simulation (SIM-M2)." },
        { name: "performance", message: "No wall clock in the simulation (SIM-M2)." },
        { name: "setTimeout", message: "No timers in the simulation." },
        { name: "setInterval", message: "No timers in the simulation." },
        { name: "window", message: "No DOM in the simulation." },
        { name: "document", message: "No DOM in the simulation." },
      ],
      "no-restricted-syntax": ["error",
        { selector: "NewExpression[callee.name='Map']", message: "No Map in rule code: iteration order must not depend on insertion history (SIM-M6). Use typed arrays or sorted id lists." },
        { selector: "NewExpression[callee.name='Set']", message: "No Set in rule code (SIM-M6). Use typed arrays or sorted id lists." },
        { selector: "ForInStatement", message: "No object-key iteration in rule code (SIM-M6)." },
        { selector: "CallExpression[callee.object.name='Object'][callee.property.name=/^(keys|values|entries)$/]", message: "No object-key iteration in rule code (SIM-M6)." },
      ],
      "no-restricted-properties": ["error",
        { object: "Math", property: "random", message: "Use the seeded generator (SIM-M5)." },
        { object: "Math", property: "sin", message: "No float transcendentals in rule code (SIM-M4)." },
        { object: "Math", property: "cos", message: "No float transcendentals in rule code (SIM-M4)." },
        { object: "Math", property: "tan", message: "No float transcendentals in rule code (SIM-M4)." },
        { object: "Math", property: "exp", message: "No float transcendentals in rule code (SIM-M4)." },
        { object: "Math", property: "log", message: "No float transcendentals in rule code (SIM-M4)." },
        { object: "Math", property: "pow", message: "No float transcendentals in rule code (SIM-M4)." },
        { object: "Math", property: "sqrt", message: "No float transcendentals in rule code (SIM-M4)." },
      ],
    },
  },
  {
    files: ["packages/asset-kit/src/**/*.ts", "packages/content/src/**/*.ts"],
    rules: {
      "no-restricted-imports": restrict(
        ["@rc/*", "@babylonjs/*", "preact", "preact/*", "node:*", "fs", "path"],
        "This package is pure data/geometry: no engine, UI, Node or sibling-package imports.",
      ),
    },
  },
  {
    files: ["packages/{render-babylon,ui,save,audio,map-tools}/src/**/*.{ts,tsx}", "apps/**/*.ts", "tools/**/*.ts"],
    rules: {
      "no-restricted-imports": restrict(
        ["@rc/sim-core/*", "@rc/*/src/*"],
        "Import packages through their public entry point only (API-M1).",
      ),
    },
  },
);
