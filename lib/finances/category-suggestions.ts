import { key, type Rule, type Transaction } from "./model";

interface Suggestion {
  merchant: string;
  category: string;
  reason: string;
  ids: string[];
}

export function categorySuggestions(history: Transaction[], rules: Rule[], visible: Transaction[]) {
  const patterns = new Map<string, { category: string; days: Set<string>; ambiguous: boolean }>();
  const byMerchant = new Map(rules.map(rule => [rule.match_key, rule]));
  for (const t of history) {
    if (t.kind !== "expense") continue;
    const merchant = key(t.raw_merchant);
    if (!t.category && !t.splits.length) continue;
    const category = t.category ?? "";
    const pattern = patterns.get(merchant) ?? { category, days: new Set<string>(), ambiguous: false };
    if (t.splits.length || !category || key(category) === "uncategorized" || key(category) !== key(pattern.category)) {
      pattern.ambiguous = true;
    }
    pattern.days.add(t.day);
    patterns.set(merchant, pattern);
  }

  const suggestions = new Map<string, Suggestion>();
  for (const row of visible) {
    if (row.category || row.splits.length || row.kind !== "expense") continue;
    const id = key(row.raw_merchant);
    const pattern = patterns.get(id);
    const rule = byMerchant.get(id);
    if (!rule && (!pattern || pattern.ambiguous || pattern.days.size < 2)) continue;
    const category = rule?.category ?? pattern?.category;
    if (!category || key(category) === "uncategorized") continue;
    const group = suggestions.get(id) ?? {
      merchant: row.raw_merchant, category, ids: [] as string[],
      reason: rule ? "Your merchant rule" : "Same category on " + pattern?.days.size + " recorded days",
    };
    if (group.ids.length < 40) group.ids.push(row.id);
    suggestions.set(id, group);
  }
  return [...suggestions.values()].sort((a, b) => b.ids.length - a.ids.length);
}
