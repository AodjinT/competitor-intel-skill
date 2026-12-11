# competitor-intel-skill

A Claude skill that researches what AI-data / expert-annotation marketplaces offer fellows for a given project category, role or requirement, and returns one sourced comparison brief.

## Use
Install `SKILL.md` + `references/` as a Claude skill, then ask e.g.:
- "What are competitors offering MDs for medical annotation?"
- "Coding eval project, senior Python engineers"
- "Legal reasoning, JDs"

Output: team-leader summary on top, then a competitor comparison table (pay, pay model, flexibility, onboarding, perks, credential handling) with source, date and confidence on every claim, then opportunities and data gaps.

## Scope
Competitor research only. No internal company data.

## Layout
- `SKILL.md` workflow and evidence rules
- `references/competitors.md` competitor list
- `references/output-template.md` brief format
- `examples/` real test runs
