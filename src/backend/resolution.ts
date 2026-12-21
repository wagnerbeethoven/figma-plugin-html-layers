import type { PathSources } from "../shared/path";
import { createTagResolver, type NameRule, type TagResolver } from "../shared/suggest";
import { attributesOf } from "./attrs";
import { factsOf, ownName, scene, storedTag } from "./nodes";

export interface Resolution {
  tags: TagResolver;
  sources: PathSources;
}

/** Tag lookups and naming sources for one pass over the tree. Build a new one after tags, rules or names change. */
export function createResolution(rules: readonly NameRule[]): Resolution {
  const tags = createTagResolver({
    stored: (node) => storedTag(scene(node)),
    facts: factsOf,
    nameOf: (node) => ownName(scene(node)),
    rules,
  });
  return {
    tags,
    sources: {
      tagOf: tags.effective,
      originalNameOf: (node) => ownName(scene(node)),
      attributesOf,
    },
  };
}
