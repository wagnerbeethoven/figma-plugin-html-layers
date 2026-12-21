import { normalizeText } from "./vocabulary";
import { MAX_PATTERN_LENGTH, words, type NameRule } from "./suggest";

/** Names Figma gives new layers: a rule built on them would hit every layer of that type. */
const GENERIC_STEMS = /^(frame|group|rectangle|ellipse|vector|line|text|component|instance|section|polygon|star|image|slice|boolean|union|subtract|intersect|exclude|auto layout|layer)$/;

/** The part of a layer name that identifies its kind: "Chip 3" and "chip-2" are both "chip". */
export function stemOf(name: string): string {
  return words(name).replace(/\s*\d+$/, "").replace(/\s+(copy|copia|copie|kopie)$/, "").trim();
}

/** A stem that could become a rule, or null for empty, generic, too short or too long ones. */
export function ruleStem(name: string): string | null {
  const stem = stemOf(name);
  if (stem.length < 2 || stem.length > MAX_PATTERN_LENGTH || GENERIC_STEMS.test(stem)) return null;
  return stem;
}

export interface RuleProposal {
  pattern: string;
  tag: string;
  /** How many different layers were set to this tag. */
  count: number;
}

export interface Learner {
  /**
   * Notes that `layerId`, named `name`, was set to `tag` when the plugin had suggested `suggested`.
   * Returns a proposal once the same stem has been set to the same tag on `threshold` different layers.
   */
  record(layerId: string, name: string, tag: string, suggested: string): RuleProposal | null;
  /** Stops proposing this pattern for the rest of the session. */
  dismiss(pattern: string): void;
}

export function createLearner(existingRules: () => readonly NameRule[], threshold = 2): Learner {
  const picks = new Map<string, Map<string, Set<string>>>();
  const dismissed = new Set<string>();

  return {
    record(layerId, name, tag, suggested) {
      const stem = ruleStem(name);
      if (!stem || tag === "auto" || tag === suggested || dismissed.has(stem)) return null;
      const normalized = normalizeText(stem);
      if (existingRules().some((rule) => normalized.includes(normalizeText(rule.pattern)))) return null;
      const byTag = picks.get(stem) ?? new Map<string, Set<string>>();
      picks.set(stem, byTag);
      for (const [other, ids] of byTag) if (other !== tag) ids.delete(layerId);
      const layers = byTag.get(tag) ?? new Set<string>();
      byTag.set(tag, layers);
      layers.add(layerId);
      return layers.size >= threshold ? { pattern: stem, tag, count: layers.size } : null;
    },
    dismiss(pattern) {
      dismissed.add(pattern);
    },
  };
}
