import { describe, expect, it } from "vitest";

import {
  BUILT_IN_THEMES,
  cssColorSchema,
  DEFAULT_THEME,
  findBuiltInTheme,
  FONTS,
  THEME_COLOR_TOKENS,
  themeDefinitionSchema,
  themeToCss,
  themeVariables,
} from "./theme.js";

const nova = findBuiltInTheme("nova")!.definition;
const aurora = findBuiltInTheme("aurora")!.definition;

/** Aurora's blur radius in px at a given frost. */
function blurAt(frost: number): number {
  const filter = themeVariables({ ...aurora, frost }, "light")["--glass-filter"]!;
  return parseFloat(/blur\(([0-9.]+)px\)/.exec(filter)![1]!);
}

describe("built-in themes", () => {
  it("are all valid, with unique ids, every token in both modes and known fonts", () => {
    expect(new Set(BUILT_IN_THEMES.map((theme) => theme.id)).size).toBe(BUILT_IN_THEMES.length);
    for (const { definition } of BUILT_IN_THEMES) {
      expect(() => themeDefinitionSchema.parse(definition)).not.toThrow();
      expect(Object.keys(definition.light).toSorted()).toEqual([...THEME_COLOR_TOKENS].toSorted());
      expect(FONTS[definition.fonts.body]).toBeDefined();
    }
  });
});

describe("default theme", () => {
  it("is Aurora, a glass theme", () => {
    expect(DEFAULT_THEME.id).toBe("aurora");
    expect(DEFAULT_THEME.definition.surface).toBe("glass");
  });
});

describe("glass variables", () => {
  it("leaves a solid theme opaque and unblurred, so it renders as before", () => {
    const vars = themeVariables(nova, "light");
    expect(vars["--glass-card-alpha"]).toBe("100%");
    expect(vars["--glass-filter"]).toBe("none");
    expect(vars["--glass-backdrop"]).toBe("none");
  });

  it("makes a glass theme translucent and blurred, within readable limits at any frost", () => {
    for (const frost of [0, 0.5, 1]) {
      for (const mode of ["light", "dark"] as const) {
        const vars = themeVariables({ ...aurora, frost }, mode);
        expect(parseFloat(vars["--glass-card-alpha"]!)).toBeGreaterThanOrEqual(58);
        expect(parseFloat(vars["--glass-popover-alpha"]!)).toBeGreaterThanOrEqual(82);
        expect(vars["--glass-filter"]).toMatch(/^blur\([0-9.]+px\) saturate\([0-9.]+\)$/);
        expect(vars["--glass-backdrop"]).toContain("var(--primary)");
      }
    }
  });

  it("frosts more as frost rises", () => {
    expect(blurAt(1)).toBeGreaterThan(blurAt(0));
  });

  it("refuses a frost outside 0–1 and an unknown surface", () => {
    expect(themeDefinitionSchema.safeParse({ ...aurora, frost: 2 }).success).toBe(false);
    expect(themeDefinitionSchema.safeParse({ ...aurora, surface: "neon" }).success).toBe(false);
  });
});

describe("cssColorSchema", () => {
  it.each([
    "#1e5a56",
    "#fff",
    "#1e5a56cc",
    "oklch(0.42 0.12 25)",
    "oklch(1 0 0 / 10%)",
    "rgb(30, 90, 86)",
    "hsl(176 50% 23%)",
  ])("accepts %s", (color) => expect(cssColorSchema.safeParse(color).success).toBe(true));

  it.each([
    "red",
    "red;}body{display:none",
    "#1e5a56;--x:url(evil)",
    "oklch(0.4 0.1 25);}",
    "url(https://example.com/x.png)",
    "var(--primary)",
    "expression(alert(1))",
    "oklch(0.4 0.1 25) </style><script>",
  ])("rejects %s", (color) => expect(cssColorSchema.safeParse(color).success).toBe(false));
});

describe("themeToCss", () => {
  it("writes light values on :root and dark ones on .dark, with fonts and radius", () => {
    const css = themeToCss(nova);
    expect(css).toMatch(/^:root\{.*\}\.dark\{.*\}$/);
    expect(css).toContain("--primary:#1e5a56;");
    expect(css).toContain("--primary:#2f8f86;");
    expect(css).toContain("--radius:0.625rem;");
    expect(css).toContain(`--app-font-heading:${FONTS.system.stack};`);
  });

  it("refuses a theme with an unsafe value, rather than writing it out", () => {
    const tampered = { ...nova, light: { ...nova.light, primary: "red;}body{display:none" } };
    expect(() => themeToCss(tampered)).toThrow("Not a CSS colour");
  });
});
