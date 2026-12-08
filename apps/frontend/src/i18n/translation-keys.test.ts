import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";

import { describe, expect, it } from "vitest";

import da from "./locales/da.json";
import en from "./locales/en.json";

/*
 * Every translation key the code names must exist in both locales.
 * Keys aren't typed (no i18next `CustomTypeOptions`), so a key filed under
 * the wrong parent or mistyped passes `pnpm check` and only shows up as the
 * raw key on the page — this is the check that catches it.
 *
 * What it reads, from every non-test source file under src/:
 * - literal keys: `t("a.b")`, `i18n.t("a.b")`, `i18nKey="a.b"` — the key
 *   must resolve to a string, or to plural forms (`a.b_one`, `a.b_other`).
 * - template keys: `` t(`a.b.${x}`) `` — the fixed prefix (`a.b`) must
 *   resolve to an object, since the rest is only known at run time.
 * Keys built any other way (a variable, `i18nKey={key}`) aren't seen.
 */

const SRC = join(import.meta.dirname, "..");
const LOCALES = { en, da } as const;

const LITERAL = /(?<![\w.])(?:i18n\.)?t\(\s*"([^"]+)"|i18nKey="([^"]+)"/g;
const TEMPLATE = /(?<![\w.])(?:i18n\.)?t\(\s*`([^`$]*)\$\{/g;

function sourceFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return entry.name === "locales" ? [] : sourceFiles(path);
    const isSource = /\.tsx?$/.test(entry.name);
    const isExcluded = /\.test\.tsx?$/.test(entry.name) || entry.name === "routeTree.gen.ts";
    return isSource && !isExcluded ? [path] : [];
  });
}

type Tree = { readonly [key: string]: Tree | string };

/** What a dotted key points at, or undefined. */
function lookup(tree: Tree, key: string): Tree | string | undefined {
  let node: Tree | string | undefined = tree;
  for (const part of key.split(".")) {
    if (typeof node !== "object") return undefined;
    node = node[part];
  }
  return node;
}

/** A string, or a key whose plural forms exist (`key_one`, `key_other`, …). */
function hasString(tree: Tree, key: string): boolean {
  if (typeof lookup(tree, key) === "string") return true;
  const parentKey = key.split(".").slice(0, -1).join(".");
  const last = key.split(".").at(-1)!;
  const parent = parentKey === "" ? tree : lookup(tree, parentKey);
  return typeof parent === "object" && Object.keys(parent).some((k) => k.startsWith(`${last}_`));
}

interface Usage {
  file: string;
  key: string;
  kind: "literal" | "prefix";
}

function usages(): Usage[] {
  return sourceFiles(SRC).flatMap((path) => {
    const text = readFileSync(path, "utf8");
    const file = relative(SRC, path);
    const literal = [...text.matchAll(LITERAL)].map((match) => ({
      file,
      key: (match[1] ?? match[2])!,
      kind: "literal" as const,
    }));
    const prefix = [...text.matchAll(TEMPLATE)]
      .map((match) => match[1]!.replace(/\.$/, ""))
      // `t(\`${a}.${b}\`)` — nothing fixed to check.
      .filter((key) => key !== "")
      .map((key) => ({ file, key, kind: "prefix" as const }));
    return [...literal, ...prefix];
  });
}

describe("translation keys", () => {
  const found = usages();

  it("finds the keys in the source (the scan itself still works)", () => {
    expect(found.filter((usage) => usage.kind === "literal").length).toBeGreaterThan(100);
    expect(found.some((usage) => usage.kind === "prefix")).toBe(true);
  });

  for (const [locale, tree] of Object.entries(LOCALES)) {
    it(`every key the code uses exists in ${locale}.json`, () => {
      const missing = found
        .filter(({ key, kind }) =>
          kind === "literal" ? !hasString(tree, key) : typeof lookup(tree, key) !== "object",
        )
        .map(({ file, key, kind }) => `${file}: ${kind === "prefix" ? `${key}.*` : key}`);
      expect([...new Set(missing)]).toEqual([]);
    });
  }
});
