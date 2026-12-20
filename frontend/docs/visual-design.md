# BriefReady Frontend — Visual Design & Audit Notes

This document summarizes the visual grading tokens, purposeful motion effects, reduced-motion behaviour, contrast audit, and Lighthouse scores for the BriefReady frontend.

---

## 1. Colour Grade Tokens (`src/styles/grade.css`)

Built inside the existing BriefReady midnight design system (`#070B18` canvas, `#10162B` / `#17203B` surfaces):

| Token | Value | Role |
| --- | --- | --- |
| `--grade-cool` | `rgba(71, 140, 255, 0.14)` | Cool midnight ambient wash |
| `--grade-warm` | `rgba(255, 190, 105, 0.08)` | Warm amber ambient counter-balance |
| `--grade-glow-confirmed` | `#25E6C1` | Confirmed evidence thread & focus vignette |
| `--grade-glow-unclear` | `#FFBE69` | Unclear wording thread, focus vignette & rules-only beam |
| `--grade-glow-missing` | `#FF647C` | Missing decision thread & focus vignette |
| `--grade-glow-excluded` | `#91A3BA` | Excluded boundary thread & focus vignette |
| `--grade-accent-violet` | `#895CFF` | Secondary prism & aurora accent |
| `--grade-accent-blue` | `#478CFF` | Tertiary prism & aurora accent |
| `--grade-grain-opacity` | `0.032` | Tunable opacity for `FilmGrain` SVG overlay |

> Note: Every status is always paired with an explicit icon and text label — never colour alone.

---

## 2. Visual Effects & Why They Exist

| Effect | File | Purpose |
| --- | --- | --- |
| **Slow Aurora Atmosphere** | `AuroraAtmosphere.tsx`, `grade.css` | Fixed, `pointer-events: none` layer of 3 subtle radial gradients drifting over `34s–38s` (`transform` + `opacity` only) to give midnight surfaces depth without reducing text contrast. |
| **Tunable Film Grain** | `FilmGrain.tsx`, `grade.css` | Subtle editorial texture (`--grade-grain-opacity: 0.032`) preventing flat banding across dark radial gradients. |
| **Review Status Vignette** | `grade.css`, `AnalysisWorkspace.tsx` | Faint dual radial tint behind the two review columns following `data-focus-status` (`confirmed`, `unclear`, `missing`, `excluded`) to reinforce active evidence context. |
| **Evidence Thread (Signature Interaction)** | `EvidenceThread.tsx` | Single curved SVG path (`1.5px` stroke + `feGaussianBlur` glow, `350ms` `stroke-dashoffset` draw-in) linking the hovered/focused `<mark data-claim-id>` to its `<article data-claim-id>` card on desktop (`>= 1024px`). Disabled on stacked mobile layouts (cards use a left status bar pulse instead). |
| **Analysis Prism** | `PrismVisualization.tsx`, `ProcessingOverlay.tsx` | Replaces a generic spinner with a central SVG prism splitting into 4 staggered beams (`120ms` stagger, subtle opacity flicker), `600ms` min display, `400ms` cross-fade, `10s` slow warning, and single-amber `RULES-ONLY` beam settle when `mode === 'rules_only'`. |
| **Completeness Count-Up** | `CompletenessCountUp.tsx` | Counts `"X of Y key decisions stated"` from `0` to `X` over `600ms` alongside a filling progress bar when the review opens. |
| **Card Reveal Stagger** | `EvidenceReviewPanel.tsx`, `ClientQuestionsSection.tsx` | `40ms` staggered entrance (`opacity` + `translateY`, `250ms`) to guide scanning without delaying interaction. |
| **Approve Seal Pulse** | `EditableBriefSection.tsx`, `grade.css` | One-shot `500ms` ring pulse when `Draft` morphs into `Approved`, paired with a `250ms` fade revealing `ExportBar`. |
| **Question Reorder Spring** | `ClientQuestionsSection.tsx` | Framer Motion `layout="position"` (`stiffness: 400`, `damping: 35`) when moving questions up/down. |
| **Answered Question Fade** | `ClientQuestionsSection.tsx` | `300ms` text colour transition alongside `line-through` when a reply covers a question's topic. |

All CSS `transition-all` declarations were replaced with explicit property lists (`TRANSITION_ALL_HITS=0`). Zero animations run on text input typing.

---

## 3. Reduced Motion Behaviour

Both OS `prefers-reduced-motion: reduce` and the header **"Reduce motion"** toggle (`data-reduce-motion="true"`, stored in React state only — never `localStorage`) disable:

- Aurora drift, orb drift, trail flow, and scan flicker animations.
- Evidence thread draw-in animation and `<filter>` glow (thread renders instantly at full length).
- SVG `<animateMotion>` / `<animate>` elements in `PrismVisualization` and `SourceDocumentPanel`.
- `CompletenessCountUp` animation (shows final number and bar width immediately).
- Card entrance transforms, Approve seal ring pulse, question spring reorder layout animation, and cross-fade durations.

Colour, contrast, badges, and layout remain intact.

---

## 4. WCAG Contrast Audit (`>= 4.5:1`)

- All 16 core token pairs were checked programmatically.
- **Fix applied in V5:** `--color-on-secondary` changed from `#F5F7FF` (`3.94:1` on `#865CFF` — failed) to `#070B18` (`4.66:1` on `#865CFF`, `4.71:1` on `#895CFF` — passes).
- Key semantic pairs:
  - `#F5F7FF` on `#070B18`: `18.34:1`
  - `#A5B3C8` on `#070B18`: `9.23:1`
  - `#22E6C1` on `#0B282C`: `9.72:1`
  - `#FFBC66` on `#2B2114`: `9.50:1`
  - `#FF647C` on `#2E1422`: `5.94:1`
  - `#91A3BA` on `#161F34`: `6.37:1`

---

## 5. Lighthouse Scores (Built Preview — `http://localhost:4173`)

Targets: Performance **80+ desktop / 70+ mobile**, Accessibility **90+**.

| Run | Desktop Perf | Desktop A11y | Mobile Perf | Mobile A11y |
| --- | --- | --- | --- | --- |
| **V1 initial cold run** | *(not split)* | *(not split)* | 69 *(TBT 1,640ms spike)* | 100 |
| **V5 before fixes** | **95** (`FCP 0.5s`, `LCP 0.5s`, `TBT 180ms`, `CLS 0`) | **100** | **94** (`FCP 2.1s`, `LCP 2.1s`, `TBT 180ms`, `CLS 0.015`) | **100** |
| **V5 after fixes** | **86** (`FCP 0.5s`, `LCP 0.5s`, `TBT 320ms`, `CLS 0`) | **100** | **96** (`FCP 2.2s`, `LCP 2.2s`, `TBT 40ms`, `CLS 0.016`) | **100** |

No visual effects (aurora, grain, or thread glow) were removed because steady-state desktop and mobile scores exceeded all targets with `100` Accessibility.

---

## 6. Known Minor Issues (375 px Mobile)

- Hero diagram card header truncates `"CLIENT WORDING → ST..."` next to `"4-CHANNEL EXTRACTION"`.
- The floating approval toast (`"Brief approved — export options are now available."`) temporarily wraps into 5–6 narrow lines over `Back to Draft` / export buttons until it auto-dismisses.
- On the `Project Brief` tab at 375 px, both the inline `"Copy Brief"` button and the sticky bottom `"Copy Brief"` bar appear simultaneously.
- `"02 · STRUCTURED DOCUMENT"` sits `8px` from the `"APPROVED"` badge on 375 px (no overlap, slightly tight).
- OS-level `prefers-reduced-motion: reduce` was verified via CSS rules and unit/header-toggle checks, not by toggling the host Windows accessibility setting directly.
