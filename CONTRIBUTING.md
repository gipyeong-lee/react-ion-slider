# Contributing

Node 22.12 or newer.

```sh
npm install
npx playwright install   # browsers for the e2e tests, once
npm run dev              # demo with live reload
```

Before opening a pull request:

```sh
npm run lint && npm run typecheck && npm test
npm run test:e2e
npm run build && npm run test:package
```

## Where things are

| File                                     | Holds                                                            |
| ---------------------------------------- | ---------------------------------------------------------------- |
| `src/core.ts`                            | All value math: steps, limits, intervals, grid. No React, no DOM |
| `src/format.ts`                          | Labels and the callback result                                   |
| `src/useRangeSlider.ts`                  | State, pointer, keyboard, ARIA, forms                            |
| `src/IonRangeSlider.tsx`, `src/Grid.tsx` | Markup, and label layout that depends on text width              |
| `src/styles.css`                         | Positions (from `--irs-p`) and the skins                         |

Please add a test with every fix. Value math goes in `test/core.test.ts`, behaviour in `test/slider.test.tsx`, and anything that needs real layout in `e2e/`.

## Releasing

1. Update `CHANGELOG.md` and run `npm version <patch|minor|major>`.
2. Push the commit and the tag. The release workflow tests and publishes to npm.

The workflow uses npm [trusted publishing](https://docs.npmjs.com/trusted-publishers): on npmjs.com, the package must list this repository and `release.yml` as a trusted publisher.
