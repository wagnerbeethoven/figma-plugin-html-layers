/** Layer-type icons for the list. Colors come from Figma theme variables. */
const SQ = "var(--figma-color-text-secondary)";
const AC = "var(--plugin-accent)";
const BG = "var(--figma-color-bg)";

const ICONS: Record<string, string> = {
  FRAME:             `<svg aria-hidden="true" width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="${SQ}" stroke-width="1.3"><rect x="2" y="2" width="8" height="8" rx="0.5"/><line x1="2" y1="5" x2="0" y2="5"/><line x1="2" y1="7" x2="0" y2="7"/><line x1="10" y1="5" x2="12" y2="5"/><line x1="10" y1="7" x2="12" y2="7"/><line x1="5" y1="2" x2="5" y2="0"/><line x1="7" y1="2" x2="7" y2="0"/><line x1="5" y1="10" x2="5" y2="12"/><line x1="7" y1="10" x2="7" y2="12"/></svg>`,
  GROUP:             `<svg aria-hidden="true" width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="${SQ}" stroke-width="1.3"><rect x="1" y="3" width="6" height="6" rx="1"/><rect x="5" y="3" width="6" height="6" rx="1" fill="${BG}" stroke="${SQ}"/></svg>`,
  TEXT:              `<svg aria-hidden="true" width="12" height="12" viewBox="0 0 12 12"><text x="1" y="10" font-size="11" font-family="Georgia,serif" font-weight="bold" fill="${SQ}">T</text></svg>`,
  RECTANGLE:         `<svg aria-hidden="true" width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="${SQ}" stroke-width="1.3"><rect x="1" y="3" width="10" height="6" rx="1"/></svg>`,
  ELLIPSE:           `<svg aria-hidden="true" width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="${SQ}" stroke-width="1.3"><ellipse cx="6" cy="6" rx="5" ry="4"/></svg>`,
  VECTOR:            `<svg aria-hidden="true" width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="${SQ}" stroke-width="1.3"><path d="M2 10 C4 4, 8 4, 10 10"/></svg>`,
  BOOLEAN_OPERATION: `<svg aria-hidden="true" width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="${SQ}" stroke-width="1.3"><circle cx="4.5" cy="6" r="3.5"/><circle cx="7.5" cy="6" r="3.5"/></svg>`,
  COMPONENT:         `<svg aria-hidden="true" width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="${AC}" stroke-width="1.3"><path d="M6 1L11 6L6 11L1 6Z"/></svg>`,
  INSTANCE:          `<svg aria-hidden="true" width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="${AC}" stroke-width="1.3"><path d="M6 1L11 6L6 11L1 6Z"/><circle cx="6" cy="6" r="2" fill="${AC}"/></svg>`,
  COMPONENT_SET:     `<svg aria-hidden="true" width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="${AC}" stroke-width="1.3"><path d="M6 1L11 6L6 11L1 6Z"/><path d="M3.5 6h5M6 3.5v5"/></svg>`,
};

const ICON_DEFAULT = `<svg aria-hidden="true" width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="${SQ}" stroke-width="1.3"><rect x="1" y="1" width="10" height="10" rx="1"/></svg>`;

export function iconFor(type: string): string {
  return ICONS[type] ?? ICON_DEFAULT;
}
