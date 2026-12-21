---
name: "BriefReady"
description: "Cinematic midnight-dark product design system for BriefReady — an evidence-backed project briefing and clarification workstation."
---

## Overview

BriefReady is a high-precision, editorial-grade intelligence workstation designed to turn vague client requests into evidence-backed, build-ready project briefs. The aesthetic balances **cinematic midnight depth** with **architectural blueprint precision**: deep obsidian-navy surfaces (`#070B18` to `#17243A`), disciplined radial lighting, fine hairline borders, and unmistakable semantic colour coding.

Rather than a generic AI SaaS dashboard, the interface feels like an art-directed editorial tool. Large geometric headlines in **Space Grotesk** anchor the composition with generous negative space, while **Inter** carries dense analytical copy and **Space Mono** grounds quotations, character counters, and evidence indices. Every status—Confirmed, Unclear, Missing, Excluded—is communicated through both a distinct semantic hue and an explicit text label.

## Colors

The colour system is built on a deep midnight foundation with three layered surface tiers and four strict semantic status roles. Electric teal (`#25E6C1`), ultraviolet (`#895CFF`), and electric blue (`#478CFF`) provide selective atmospheric lighting and focal gradients without overwhelming the reading experience.

- **Midnight Surfaces:** Deep `#070B18` canvas, `#101A2D` elevated workstation panels, and `#17243A` secondary interactive surfaces.
- **Semantic Statuses:** Confirmed (`#25E6C1` teal), Unclear (`#FFBE69` amber), Missing (`#FF647C` coral), and Excluded (`#91A3BA` muted blue-grey). Every status badge pairs its colour with an explicit text label and icon.
- **Selective Illumination:** Acid lime (`#D4FF68`), ultraviolet (`#895CFF`), and electric blue (`#478CFF`) are reserved for focal accents, directional dividers, and active evidence links.

```yaml
colors:
  surface: "#070B18"
  on-surface: "#F5F7FF"
  on-surface-variant: "#A5B3C8"
  surface-container: "#101A2D"
  on-surface-container: "#F5F7FF"
  surface-container-high: "#17243A"
  on-surface-container-high: "#F5F7FF"
  outline: "#263550"
  outline-variant: "#1A2740"
  primary: "#25E6C1"
  on-primary: "#070B18"
  secondary: "#895CFF"
  on-secondary: "#070B18"
  tertiary: "#478CFF"
  on-tertiary: "#070B18"
  acid-lime: "#D4FF68"
  on-acid-lime: "#070B18"
  confirmed: "#25E6C1"
  on-confirmed: "#070B18"
  confirmed-container: "#0B292B"
  on-confirmed-container: "#25E6C1"
  unclear: "#FFBE69"
  on-unclear: "#070B18"
  unclear-container: "#2B2214"
  on-unclear-container: "#FFBE69"
  missing: "#FF647C"
  on-missing: "#070B18"
  missing-container: "#2D1522"
  on-missing-container: "#FF647C"
  excluded: "#91A3BA"
  on-excluded: "#070B18"
  excluded-container: "#162033"
  on-excluded-container: "#91A3BA"
```

## Typography

**Space Grotesk** drives all display and section headlines with tight tracking and authoritative weight. **Inter** handles body copy, editable brief fields, and client questions at high legibility, while **Space Mono** is used for evidence quotes, stage indices (`01`, `02`, `03`), priority tags (`P1`, `P2`), and live character counts.

```yaml
typography:
  display-lg:
    fontFamily: "Space Grotesk"
    fontSize: 64px
    fontWeight: 700
    lineHeight: 68px
    letterSpacing: -1.5px
  display-lg-mobile:
    fontFamily: "Space Grotesk"
    fontSize: 32px
    fontWeight: 700
    lineHeight: 38px
    letterSpacing: -0.75px
  headline-lg:
    fontFamily: "Space Grotesk"
    fontSize: 36px
    fontWeight: 700
    lineHeight: 42px
    letterSpacing: -0.75px
  headline-lg-mobile:
    fontFamily: "Space Grotesk"
    fontSize: 26px
    fontWeight: 700
    lineHeight: 32px
    letterSpacing: -0.5px
  headline-md:
    fontFamily: "Space Grotesk"
    fontSize: 24px
    fontWeight: 600
    lineHeight: 30px
    letterSpacing: -0.4px
  headline-sm:
    fontFamily: "Space Grotesk"
    fontSize: 18px
    fontWeight: 600
    lineHeight: 24px
    letterSpacing: -0.2px
  title-lg:
    fontFamily: "Inter"
    fontSize: 18px
    fontWeight: 600
    lineHeight: 26px
    letterSpacing: -0.1px
  title-md:
    fontFamily: "Inter"
    fontSize: 15px
    fontWeight: 600
    lineHeight: 22px
    letterSpacing: 0px
  body-lg:
    fontFamily: "Inter"
    fontSize: 17px
    fontWeight: 400
    lineHeight: 27px
    letterSpacing: 0px
  body-md:
    fontFamily: "Inter"
    fontSize: 15px
    fontWeight: 400
    lineHeight: 23px
    letterSpacing: 0px
  body-sm:
    fontFamily: "Inter"
    fontSize: 13px
    fontWeight: 400
    lineHeight: 19px
    letterSpacing: 0px
  label-lg:
    fontFamily: "Inter"
    fontSize: 14px
    fontWeight: 600
    lineHeight: 20px
    letterSpacing: 0.1px
  label-md:
    fontFamily: "Inter"
    fontSize: 12px
    fontWeight: 600
    lineHeight: 16px
    letterSpacing: 0.4px
  label-sm:
    fontFamily: "Inter"
    fontSize: 12px
    fontWeight: 600
    lineHeight: 14px
    letterSpacing: 0.6px
  mono-md:
    fontFamily: "Space Mono"
    fontSize: 13px
    fontWeight: 400
    lineHeight: 20px
    letterSpacing: 0px
  mono-sm:
    fontFamily: "Space Mono"
    fontSize: 12px
    fontWeight: 700
    lineHeight: 16px
    letterSpacing: 0.5px
```

## Layout & Spacing

Desktop layouts target `1440px` (`max-w-[1360px]` centered container with `40px` horizontal padding) using a disciplined 12-column grid with intentional asymmetry—for example, a `5fr / 7fr` split in the Analysis Workspace between the Original Client Request and the Evidence Review. On mobile (`375px–390px`), multi-column grids collapse cleanly to single-column stacks with `16px` page margins and full-width primary actions.

```yaml
spacing:
  gutter-xs: 4px
  gutter-sm: 8px
  gutter-md: 16px
  gutter-lg: 24px
  gutter-xl: 32px
  section: 56px
  page-margin: 40px
```

## Elevation & Depth

Depth is achieved through **tonal layering and fine architectural hairlines** rather than heavy drop shadows or excessive glassmorphism.
- Base canvas (`#070B18`) holds subtle radial ambient lighting in electric blue and ultraviolet.
- Primary workstation panels sit on `#101A2D` with crisp `1px` borders (`#263550`) and subtle top-edge specular highlights.
- Interactive or focused evidence elements step up to `#17243A` with a targeted semantic border and restrained ambient glow.

## Shapes

Corner radii are **refined and architectural**—avoiding overly bubbly, pill-heavy cards. Primary panels use `12px` (`md`), inner evidence items and inputs use `8px` (`DEFAULT`), and status tags use `4px` (`sm`) or `9999px` (`full`) sparingly for compact indicators.

```yaml
rounded:
  sm: 4px
  DEFAULT: 8px
  md: 12px
  lg: 16px
  full: 9999px
```

## Motion & Micro-interaction

Motion is deliberate, smooth, and expensive—built for React/Framer Motion implementation while remaining accessible via `prefers-reduced-motion`.
- **Cinematic Entrance:** Staggered hero typography and blueprint geometry reveals decelerate smoothly over `320ms`.
- **Evidence Linking:** Clicking a highlighted phrase in the Original Request pulses and focuses its linked claim card in `180ms`.
- **Interactive Feedback:** Button presses and hover states respond within `120ms` using `transform` and `opacity` only.

```yaml
motion:
  state-change:
    duration: 120ms
    delay: 0ms
    timingFunction: cubic-bezier(0.2, 0, 0, 1)
  evidence-focus:
    duration: 180ms
    delay: 0ms
    timingFunction: cubic-bezier(0.2, 0, 0, 1)
  surface-enter:
    duration: 320ms
    delay: 0ms
    timingFunction: cubic-bezier(0.16, 1, 0.3, 1)
```

## Voice & Content Strategy

- **Tone:** Sharp, analytical, editorial, and candid. No marketing fluff, no buzzwords ("Seamlessly", "Reimagine", "Elevate"), and no invented claims.
- **Clarity & Honesty:** Missing requirements are explicitly marked `To be confirmed`. Unclear terms are quoted verbatim with a concise reason.
- **Action Labels:** Verb-driven and concrete (`Generate Brief`, `Focus Evidence`, `Copy Brief`, `Reset Session`).
- **Privacy First:** Always state clearly that text is processed for the current session only and not stored.

## Components

Component implementations live as individual HTML sticker sheet files in
`components/`. Each file contains the canonical, styled HTML components with
`<!-- COMPONENT: name -->` comment markers. Read each file before use.

- **Badge** → `@components/badge.html` — `badge-numeric`, `badge-dot`
- **Button** → `@components/button.html` — `button-primary`, `button-icon`, `button-with-icon`
- **Card** → `@components/card.html` — `card-elevated`, `card-action`, `card-interactive`, `card-interactive-2`
- **Input Field** → `@components/input-field.html` — `input-field-text`, `input-field-icon`
