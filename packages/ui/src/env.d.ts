// Ambient declarations for what the bundler provides (Vite in the game and in the tests).

/** A CSS Module: class names as written in the file, mapped to their built names. */
declare module "*.module.css" {
  const classes: Readonly<Record<string, string>>;
  export default classes;
}

/** A plain style sheet imported for its effect. */
declare module "*.css";

/** `import.meta` as the source guard tests use it: eager raw file text by path, and the module address. */
interface ImportMeta {
  url: string;
  glob(pattern: string, options: { query: "?raw"; import: "default"; eager: true }): Record<string, string>;
}
