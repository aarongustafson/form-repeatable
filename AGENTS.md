# Agent instructions

Read [the demo editing guide](demo/README.md) before changing demos or their tests.

- Author examples under [examples/](examples/README.md), then run
  `npm run examples:build`. Do not edit generated demo pages, example styles,
  behavior entry point, or catalog. Keep document-global French wording out
  of inline Storybook use and retain the esm.sh page's early stylesheet tracker.
- Shared demo assets and tests come from
  [web-component-starter](https://github.com/aarongustafson/web-component-starter).
  In a component repository, do not edit those copies or bypass their drift checks.
- Fix shared layout, colors, focus, code enhancement, and common test behavior
  in the starter, then propagate the validated files. Do not mask shared defects
  with component-local overrides.
- Keep component examples, translations, runtime code/styles, and
  component-specific regression tests local. Preserve progressive enhancement,
  native keyboard behavior, and authored content.
- Work on a feature branch. Write a focused failing regression test first, then
  implement and run the applicable lint, unit, and browser checks. Do not weaken
  shared tests or edit provenance to obtain a pass.
- Do not change versions, publishing automation, tags, or releases without
  explicit direction.
- Ordinary CI runs for every PR base; push runs remain limited to `main`.
  GitHub-managed CodeQL has its own default/protected-base restrictions, so
  verify applicable checks again after retargeting a stacked PR to `main`.

When working in a checkout that includes `SETUP.md`, follow that guide for
template setup changes. Generated components retain this file and the
demo guide, but do not retain the one-time setup material.

<!-- native-attribute-guidance:start f993ea9cba69b3bd285b0896205c9c6c41228cca -->

## Native attribute provenance

- Keep Custom Elements Manifest metadata selective and behavior-focused. Document
  only native attributes the runtime genuinely uses, preserve API provenance
  with `inheritedFrom`, and follow the manifest guidance in
  `WEB-COMPONENTS-BEST-PRACTICES.md`. Keep source/JSDoc and manifest descriptions
  synchronized and add a focused contract test for manifest changes.

<!-- native-attribute-guidance:end -->
