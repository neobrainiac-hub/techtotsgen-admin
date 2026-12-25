---
name: "TechTotsGen Admin Design System"
description: "Clean, minimal, desktop-first administrative workspace design system for the TechTotsGen learning and social platform, featuring white and soft-grey surfaces with subtle blue accents."
---

## Overview

The TechTotsGen Admin Dashboard is a calm, focused operational workspace built for platform administrators managing educational videos, learning challenges, resources, events, community announcements, support tickets, and user accounts. It prioritizes clarity, readability, and everyday efficiency over decorative flair.

- **Brand Personality:** Trustworthy, structured, and approachable—professional web application craft tailored for an educational technology team.
- **Design Style:** Corporate / Minimalism. Crisp white cards (`surface-container-lowest`) rest on soft-grey/cool-white canvas backgrounds (`surface`), separated by subtle hairline borders (`outline-variant`) and minimal ambient elevation.
- **Constraints:** Avoid visual clutter, excessive charts, decorative gradients, glassmorphism blurs, and unnecessary animations.

## Colors

The palette pairs crisp white and soft cool-grey surfaces with a disciplined blue primary accent (`#004AC6` / `#2563EB`) for active navigation states, primary actions, and focus rings. Semantic status colors (`success`, `warning`, `error`) are reserved strictly for publication states, ticket statuses, and destructive confirmations.

```yaml
colors:
  light:
    primary: "#004AC6"
    on-primary: "#FFFFFF"
    primary-container: "#2563EB"
    on-primary-container: "#EEEFFF"
    secondary: "#495C95"
    on-secondary: "#FFFFFF"
    secondary-container: "#ACBFFF"
    on-secondary-container: "#394C84"
    tertiary: "#943700"
    on-tertiary: "#FFFFFF"
    tertiary-container: "#BC4800"
    on-tertiary-container: "#FFEDE6"
    error: "#BA1A1A"
    on-error: "#FFFFFF"
    error-container: "#FFDAD6"
    on-error-container: "#93000A"
    success: "#006D30"
    on-success: "#FFFFFF"
    success-container: "#95F8A7"
    on-success-container: "#00210A"
    warning: "#9B4500"
    on-warning: "#FFFFFF"
    warning-container: "#FFDBCA"
    on-warning-container: "#331200"
    background: "#F9F9FF"
    on-background: "#151C27"
    surface: "#F9F9FF"
    surface-dim: "#D3DAEA"
    surface-bright: "#F9F9FF"
    surface-container-lowest: "#FFFFFF"
    surface-container-low: "#F0F3FF"
    surface-container: "#E7EEFE"
    surface-container-high: "#E2E8F8"
    surface-container-highest: "#DCE2F3"
    on-surface: "#151C27"
    surface-variant: "#DFE1F4"
    on-surface-variant: "#434655"
    outline: "#737686"
    outline-variant: "#C3C6D7"
    inverse-surface: "#2A313D"
    inverse-on-surface: "#EBF1FF"
    inverse-primary: "#B4C5FF"
    shadow: "#000000"
    scrim: "#000000"
  dark:
    primary: "#B4C5FF"
    on-primary: "#002A78"
    primary-container: "#2563EB"
    on-primary-container: "#EEEFFF"
    secondary: "#B4C5FF"
    on-secondary: "#182D63"
    secondary-container: "#33467E"
    on-secondary-container: "#A4B6F5"
    tertiary: "#FFB596"
    on-tertiary: "#581E00"
    tertiary-container: "#BC4800"
    on-tertiary-container: "#FFEDE6"
    error: "#FFB4AB"
    on-error: "#690005"
    error-container: "#93000A"
    on-error-container: "#FFDAD6"
    success: "#79DB8D"
    on-success: "#003916"
    success-container: "#005323"
    on-success-container: "#95F8A7"
    warning: "#FFB68E"
    on-warning: "#532200"
    warning-container: "#763300"
    on-warning-container: "#FFDBCA"
    background: "#0C141F"
    on-background: "#DCE2F3"
    surface: "#0C141F"
    surface-dim: "#0C141F"
    surface-bright: "#323946"
    surface-container-lowest: "#070E19"
    surface-container-low: "#151C27"
    surface-container: "#19202B"
    surface-container-high: "#232A36"
    surface-container-highest: "#2E3541"
    on-surface: "#DCE2F3"
    surface-variant: "#434655"
    on-surface-variant: "#C3C6D7"
    outline: "#8D90A0"
    outline-variant: "#434655"
    inverse-surface: "#DCE2F3"
    inverse-on-surface: "#2A313D"
    inverse-primary: "#0053DB"
    shadow: "#000000"
    scrim: "#000000"
```

## Typography

**Wix Madefor Display** provides crisp, geometric clarity for page titles, KPI figures, and section headings. **Instrument Sans** handles all interface copy, table cells, form inputs, and navigation labels with high legibility at compact sizes. **Spline Sans Mono** is used for ticket IDs, timestamps, and technical identifiers. All numeric metrics, dates, and table columns use `tabular-nums`.

```yaml
typography:
  display-lg:
    fontFamily: "Wix Madefor Display"
    fontSize: 36px
    fontWeight: 700
    lineHeight: 44px
    letterSpacing: -0.5px
  display-lg-mobile:
    fontFamily: "Wix Madefor Display"
    fontSize: 28px
    fontWeight: 700
    lineHeight: 36px
    letterSpacing: -0.25px
  headline-lg:
    fontFamily: "Wix Madefor Display"
    fontSize: 28px
    fontWeight: 600
    lineHeight: 34px
    letterSpacing: -0.25px
  headline-md:
    fontFamily: "Wix Madefor Display"
    fontSize: 22px
    fontWeight: 600
    lineHeight: 28px
    letterSpacing: -0.15px
  headline-sm:
    fontFamily: "Wix Madefor Display"
    fontSize: 18px
    fontWeight: 600
    lineHeight: 24px
    letterSpacing: 0px
  title-md:
    fontFamily: "Instrument Sans"
    fontSize: 16px
    fontWeight: 600
    lineHeight: 24px
    letterSpacing: 0px
  title-sm:
    fontFamily: "Instrument Sans"
    fontSize: 14px
    fontWeight: 600
    lineHeight: 20px
    letterSpacing: 0px
  body-lg:
    fontFamily: "Instrument Sans"
    fontSize: 16px
    fontWeight: 400
    lineHeight: 24px
    letterSpacing: 0px
  body-md:
    fontFamily: "Instrument Sans"
    fontSize: 14px
    fontWeight: 400
    lineHeight: 20px
    letterSpacing: 0px
  body-sm:
    fontFamily: "Instrument Sans"
    fontSize: 12px
    fontWeight: 400
    lineHeight: 16px
    letterSpacing: 0.1px
  label-lg:
    fontFamily: "Instrument Sans"
    fontSize: 14px
    fontWeight: 500
    lineHeight: 20px
    letterSpacing: 0px
  label-md:
    fontFamily: "Instrument Sans"
    fontSize: 12px
    fontWeight: 500
    lineHeight: 16px
    letterSpacing: 0.2px
  label-sm:
    fontFamily: "Instrument Sans"
    fontSize: 12px
    fontWeight: 500
    lineHeight: 16px
    letterSpacing: 0.3px
  mono-sm:
    fontFamily: "Spline Sans Mono"
    fontSize: 12px
    fontWeight: 500
    lineHeight: 16px
    letterSpacing: 0px
```

## Layout & Spacing

The dashboard uses a **Desktop-First App Shell** with a fixed `240px` left sidebar on desktop (`lg` and above) and a collapsible drawer toggle on tablet and mobile viewports. A sticky `64px` top header bar anchors the page title and global context. Main content sits in a fluid grid bounded to `1280px` max-width with comfortable `24px`–`32px` padding on an `8px` base spacing scale (`4px` half-step for tight inline icon/label gaps).

```yaml
spacing:
  gutter-xs: 4px
  gutter-sm: 8px
  gutter-md: 16px
  gutter-lg: 24px
  gutter-xl: 32px
  section: 32px
  page-margin: 24px
```

## Elevation & Depth

Hierarchy is established through **Low-Contrast Outlines** and **Tonal Layers** rather than heavy drop shadows. Primary cards and data tables sit on `surface-container-lowest` (`#FFFFFF`) with a crisp `1px` border in `outline-variant` over the `surface` (`#F9F9FF`) workspace background, paired with a minimal ambient shadow (`0 1px 2px rgba(21, 28, 39, 0.04)`). Modals and confirmation dialogs use a higher-contrast `scrim` backdrop (`40%` opacity) without backdrop blur.

## Shapes

Clean, approachable rounded corners unify cards, inputs, buttons, and status badges. Nested elements step their corner radius down proportionally to the container padding.

```yaml
rounded:
  sm: 6px
  DEFAULT: 8px
  md: 10px
  lg: 12px
  xl: 16px
  full: 9999px
```

## Motion & Micro-interaction

Motion is restrained and functional—used solely for immediate hover/focus feedback on buttons, table rows, and navigation items, and clean transitions when opening creation modals or confirmation dialogs. No decorative loops, bounce curves, or layout-thrashing animations.

```yaml
motion:
  state-change:
    duration: 120ms
    delay: 0ms
    timingFunction: ease-out
  surface-enter:
    duration: 200ms
    delay: 0ms
    timingFunction: cubic-bezier(0.2, 0, 0, 1)
  surface-exit:
    duration: 150ms
    delay: 0ms
    timingFunction: cubic-bezier(0.3, 0, 1, 1)
```

## Voice & Content Strategy

- **Tone of Voice:** Clear, operational, and calm. Write concise labels and helper text that respect an administrator's time (e.g., *"Publish to all learners"* rather than *"Blast this exciting update to your community!"*).
- **Capitalisation:** Sentence case for all headings, navigation items (except proper nouns/brand), table headers, form labels, and buttons.
- **Terminology:** Use consistent platform terms across every screen: *Videos*, *Challenges*, *Resources*, *Events*, *Announcements*, *Notifications*, *Tickets*, and *Users*.
- **Button & Action Labels:** Verb-first, outcome-oriented labels (`Upload video`, `Create challenge`, `Add resource`, `Create event`, `Send notification`, `Resolve ticket`, `Delete video`).
- **Numbers & Dates:** Format dates consistently (`Dec 24, 2026` or `Dec 24, 2026 · 10:30 AM`), ticket IDs in monospace (`#TTG-1042`), and all metrics with `tabular-nums`.

## Components

Component implementations live as individual HTML sticker sheet files in
`components/`. Each file contains the canonical, styled HTML components with
`<!-- COMPONENT: name -->` comment markers. Read each file before use.

- **Badge** → `@components/badge.html` — `badge-numeric`, `badge-dot`
- **Button** → `@components/button.html` — `button-primary`, `button-icon`, `button-with-icon`
- **Card** → `@components/card.html` — `card-elevated`, `card-action`, `card-interactive`, `card-interactive-2`
- **Input Field** → `@components/input-field.html` — `input-field-text`, `input-field-icon`
- **Modal** → `@components/modal.html` — `modal-standard`, `modal-alert`, `modal-drawer`
- **Table** → `@components/table.html` — `table-standard`, `table-interactive`, `table-selectable`
