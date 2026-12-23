# Domain documentation

Family Calendar has one shared vocabulary across Home, Calendar, Lists, Meals, Family and Photos.

1. Before exploring a change, read the root [glossary](../../GLOSSARY.md) and the [decision records](../adr/) relevant to the change. Continue if a document is missing.
2. Use the glossary terms in conversation, issues, code and tests. Check unfamiliar terms against the current app and the [project brief](../../START-HERE.md). Keep future integrations distinct from current behavior.
3. When a term is settled, use [domain-modeling](../../.agents/skills/domain-modeling/SKILL.md) to update the glossary. Keep implementation details out of definitions.
4. Flag a conflict with an existing decision by number and explain why it matters. Record a new decision in `docs/adr/NNNN-short-title.md` only for a costly-to-reverse trade-off whose rationale would otherwise be hard to infer.
5. When a decision changes, write a new record with the next number, list the old approach under its considered options and delete the old record. Update every link to it. Numbers are never reused, so gaps are expected.
