/**
 * Theme definitions for the PR triage view: the vertical grouping axis.
 *
 * A theme matches a pull request by keyword rules, and an explicit override pins a single pull
 * request to a theme regardless of its rules. Themes are ordered and the first match wins, so more
 * specific themes must come before broad ones — `Skia / WGPU / GL backend` before
 * `Images, gradients & Image API`, for instance.
 */

export type PrThemeMatch = {
  /** Case-insensitive, word-boundary-aware keywords tested against the title. */
  titleAny?: string[];
  /** Exact (case-insensitive) label names. */
  labelsAny?: string[];
  /** Exact (case-insensitive) author logins. */
  authorAny?: string[];
  /** Matches pull requests opened by an App or `…[bot]` account. */
  authorIsBot?: boolean;
};

export type PrTheme = {
  id: string;
  label: string;
  match: PrThemeMatch;
};

export type PrThemesConfig = {
  schemaVersion: typeof PR_THEMES_SCHEMA_VERSION;
  themes: PrTheme[];
  /** Pull request number (as a string key) to theme id. Wins over every rule. */
  overrides: Record<string, string>;
};

export const PR_THEMES_SCHEMA_VERSION = 1 as const;

/** Catch-all bucket; always exists and is always last. */
export const OTHER_THEME_ID = "other";

/**
 * Seeded from the "Slint PR Triage" snapshot of 2026-08-15, in its original order. The rules are
 * keyword approximations of that snapshot's hand clustering — edit them, or pin individual pull
 * requests with an override, from Settings.
 */
const DEFAULT_PR_THEMES: PrTheme[] = [
  {
    id: "input-dispatch",
    label: "Input event dispatch refactor",
    match: { titleAny: ["dispatch_event", "event dispatch", "input event", "event hook"] },
  },
  {
    id: "safety-docs",
    label: "Safety & compliance docs",
    match: {
      titleAny: ["safety manual", "qualification", "compliance", "certification", "misra"],
    },
  },
  {
    id: "slint-sc",
    label: "slint-sc (new DSL/runtime initiative)",
    match: { titleAny: ["slint-sc"] },
  },
  {
    id: "text-input",
    label: "Text input, clipboard & keyboard",
    match: {
      titleAny: [
        "text input",
        "textinput",
        "clipboard",
        "keyboard",
        "ime",
        "selection",
        "cursor",
        "key event",
        "shortcut",
        "physical key",
        "dead key",
      ],
    },
  },
  { id: "drag-drop", label: "Drag & drop", match: { titleAny: ["drag", "drop"] } },
  {
    id: "live-preview",
    label: "Live / remote preview",
    match: {
      titleAny: ["live preview", "live-preview", "remote preview", "previewer", "visual editor"],
    },
  },
  {
    id: "winit-window",
    label: "Winit backend / window & popup",
    match: { titleAny: ["winit", "popup", "window", "wayland", "x11", "titlebar"] },
  },
  {
    id: "fmt-lsp",
    label: "Formatter & LSP tooling",
    match: { titleAny: ["formatter", "slint-fmt", "fmt", "lsp", "language server"] },
  },
  {
    id: "software-renderer",
    label: "Software renderer & text quality",
    match: {
      titleAny: [
        "software renderer",
        "software-renderer",
        "software_renderer",
        "swrenderer",
        "swr",
        "partial-renderer",
        "font",
        "glyph",
        "text rendering",
        "antialias",
      ],
    },
  },
  {
    id: "gpu-backend",
    label: "Skia / WGPU / GL backend",
    match: { titleAny: ["skia", "wgpu", "opengl", "webgl", "vulkan", "metal", "gl"] },
  },
  {
    id: "animations",
    label: "Animations & easing",
    match: { titleAny: ["animation", "animate", "easing", "transition"] },
  },
  {
    id: "compiler-diagnostics",
    label: "Compiler diagnostics & match",
    match: { titleAny: ["diagnostic", "compiler", "match", "parser", "syntax"] },
  },
  {
    id: "widgets-api",
    label: "Interfaces / Std-Widgets API",
    match: {
      titleAny: [
        "std-widgets",
        "stdwidgets",
        "widget",
        "interface",
        "contextmenu",
        "context menu",
        "tooltip",
        "flickable",
        "focusscope",
        "accessibility",
        "a11y",
      ],
    },
  },
  {
    id: "optionals-types",
    label: "Optionals & type system",
    match: { titleAny: ["optional", "type system", "nullable"] },
  },
  {
    id: "node-ts",
    label: "Node.js & TypeScript bindings",
    match: { titleAny: ["node.js", "nodejs", "typescript", "napi"] },
  },
  {
    id: "new-bindings",
    label: "New language bindings (Go / Dart / Swift)",
    match: { titleAny: ["go", "golang", "dart", "swift", "kotlin", "python"] },
  },
  {
    id: "zephyr-embedded",
    label: "Zephyr / embedded boards",
    match: { titleAny: ["zephyr", "esp32", "embedded", "mcu", "stm32", "no_std"] },
  },
  {
    id: "linuxkms",
    label: "LinuxKMS backend",
    match: { titleAny: ["linuxkms", "kms", "drm"] },
  },
  { id: "tabs", label: "Tabs / TabWidget", match: { titleAny: ["tabwidget", "tab", "tabs"] } },
  {
    id: "rich-text",
    label: "Rich text / Markdown styling",
    match: { titleAny: ["rich text", "richtext", "markdown"] },
  },
  {
    id: "rtl-parley",
    label: "RTL & ellipsis text (parley)",
    match: { titleAny: ["rtl", "ellipsis", "parley", "bidi"] },
  },
  {
    id: "images",
    label: "Images, gradients & Image API",
    match: { titleAny: ["image", "gradient", "svg", "texture", "nine-slice"] },
  },
  {
    id: "governance",
    label: "Governance / CLA / release CI",
    match: { titleAny: ["cla", "governance", "release", "changelog", "license"] },
  },
  {
    id: "slintpad-docs",
    label: "SlintPad, docs & tooling infra",
    match: {
      titleAny: [
        "slintpad",
        "docs",
        "documentation",
        "readme",
        "tutorial",
        "ci",
        "workflow",
        "wasm",
      ],
    },
  },
  {
    id: "dependencies",
    label: "Dependency updates (automated)",
    match: { authorIsBot: true, titleAny: ["bump", "update dependency"] },
  },
  { id: OTHER_THEME_ID, label: "Other — one-off features & fixes", match: {} },
];

/**
 * Per-pull-request pins harvested from the same 2026-08-15 snapshot, for the 82 pull requests it
 * placed in a named theme. Its 31 "Other" entries are deliberately left unpinned so the rules
 * above can classify them — that bucket is where the snapshot gave up, not a decision to preserve.
 * Its four "Your open PRs" entries are unpinned too: that group is viewer-relative, not a theme.
 */
const DEFAULT_PR_THEME_OVERRIDES: Record<string, string> = {
  "12823": "input-dispatch",
  "12913": "safety-docs",
  "12898": "slint-sc",
  "12902": "slint-sc",
  "10891": "text-input",
  "11474": "text-input",
  "12483": "text-input",
  "12570": "text-input",
  "12587": "text-input",
  "11966": "drag-drop",
  "12908": "drag-drop",
  "11579": "live-preview",
  "12883": "live-preview",
  "11269": "winit-window",
  "11518": "winit-window",
  "11740": "winit-window",
  "12867": "winit-window",
  "11825": "fmt-lsp",
  "12033": "fmt-lsp",
  "12451": "fmt-lsp",
  "12768": "fmt-lsp",
  "7774": "software-renderer",
  "12365": "software-renderer",
  "12367": "software-renderer",
  "12656": "software-renderer",
  "12815": "software-renderer",
  "12484": "gpu-backend",
  "12771": "gpu-backend",
  "12819": "gpu-backend",
  "10404": "animations",
  "10453": "animations",
  "10980": "animations",
  "12503": "animations",
  "12829": "animations",
  "12092": "compiler-diagnostics",
  "12212": "compiler-diagnostics",
  "12470": "compiler-diagnostics",
  "12680": "compiler-diagnostics",
  "12814": "compiler-diagnostics",
  "11192": "widgets-api",
  "11196": "widgets-api",
  "12772": "widgets-api",
  "10992": "optionals-types",
  "11479": "optionals-types",
  "11769": "node-ts",
  "12900": "node-ts",
  "11167": "new-bindings",
  "11308": "new-bindings",
  "12903": "new-bindings",
  "10299": "zephyr-embedded",
  "10710": "zephyr-embedded",
  "12904": "linuxkms",
  "12906": "linuxkms",
  "11616": "tabs",
  "12368": "tabs",
  "12664": "rich-text",
  "12674": "rich-text",
  "11749": "rtl-parley",
  "11750": "rtl-parley",
  "11331": "images",
  "11655": "images",
  "12177": "images",
  "12393": "images",
  "12866": "images",
  "12256": "governance",
  "12353": "governance",
  "8880": "slintpad-docs",
  "11164": "slintpad-docs",
  "11880": "slintpad-docs",
  "12094": "slintpad-docs",
  "12118": "slintpad-docs",
  "12342": "slintpad-docs",
  "12348": "slintpad-docs",
  "12478": "slintpad-docs",
  "12487": "slintpad-docs",
  "12488": "slintpad-docs",
  "12493": "slintpad-docs",
  "12501": "slintpad-docs",
  "12554": "slintpad-docs",
  "12569": "slintpad-docs",
  "12770": "slintpad-docs",
  "12515": "dependencies",
};

export function defaultPrThemesConfig(): PrThemesConfig {
  return {
    schemaVersion: PR_THEMES_SCHEMA_VERSION,
    themes: DEFAULT_PR_THEMES.map((theme) => ({ ...theme, match: { ...theme.match } })),
    overrides: { ...DEFAULT_PR_THEME_OVERRIDES },
  };
}
