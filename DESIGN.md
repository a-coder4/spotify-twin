---
name: Spotify Twin
description: An editorial listening atlas for discovering people with shared music taste.
colors:
  paper: "#f3f1e8"
  ink: "#19271e"
  muted: "#5b6359"
  lime: "#d2fa69"
  lavender: "#d9ccef"
  line: "#cbd0bf"
  white: "#fcfbf6"
  danger: "#a02930"
typography:
  display:
    fontFamily: "Geist, sans-serif"
    fontSize: "clamp(64px,6.8vw,96px)"
    fontWeight: 500
    lineHeight: 0.98
    letterSpacing: "-0.04em"
  headline:
    fontFamily: "Geist, sans-serif"
    fontSize: "48px"
    fontWeight: 500
    lineHeight: 1.08
    letterSpacing: "-0.04em"
  title:
    fontFamily: "Geist, sans-serif"
    fontSize: "31px"
    fontWeight: 500
    lineHeight: 1.15
    letterSpacing: "-0.03em"
  body:
    fontFamily: "Geist, sans-serif"
    lineHeight: 1.65
  label:
    fontFamily: "Geist Mono, monospace"
    fontSize: "9px"
    letterSpacing: "0.055em"
  editorial:
    fontFamily: "Cormorant Garamond, serif"
    fontWeight: 400
    letterSpacing: "-0.035em"
rounded:
  chip: "4px"
  field: "5px"
  button: "6px"
  panel: "12px"
spacing:
  compact: "8px"
  small: "12px"
  medium: "16px"
  control: "24px"
  section-gap: "32px"
components:
  button-dark:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.paper}"
    rounded: "{rounded.button}"
    padding: "15px 24px"
  button-lime:
    backgroundColor: "{colors.lime}"
    textColor: "{colors.ink}"
    rounded: "{rounded.button}"
    padding: "15px 24px"
  button-outline:
    backgroundColor: "transparent"
    textColor: "{colors.ink}"
    rounded: "{rounded.button}"
    padding: "15px 24px"
  button-danger:
    backgroundColor: "{colors.danger}"
    textColor: "#fff"
    rounded: "{rounded.button}"
    padding: "15px 24px"
  field:
    backgroundColor: "{colors.white}"
    textColor: "{colors.ink}"
    rounded: "{rounded.field}"
    padding: "12px 13px"
  artist-chip:
    textColor: "{colors.ink}"
    rounded: "{rounded.chip}"
    padding: "5px 8px"
  match-card:
    backgroundColor: "{colors.white}"
    textColor: "{colors.ink}"
    rounded: "{rounded.panel}"
    padding: "25px"
  upload-zone:
    backgroundColor: "#e8eddb"
    textColor: "{colors.ink}"
    rounded: "{rounded.panel}"
    padding: "28px"
---

# Design System: Spotify Twin

## Overview

**Creative North Star: "Paired topographic landscapes"**

Warm paper, dark green ink, vivid lime, and lavender create an editorial music atlas. Large sans-serif headings meet italic serif accents; small monospaced metadata gives illustrations and listening information a precise caption voice.

The landing page is expressive and spacious. Account, profile, and match screens retain the same palette and typography with quieter fields, rules, and compact data. The visual system belongs to an independent community project inspired by Wrapped 2026.

**Key Characteristics:**

- Oversized Geist headings with Cormorant italic emphasis.
- Warm paper surfaces with ink rules and lime actions.
- Organic contour artwork beside orderly forms and metadata.
- Flat functional panels, with selective lift in the illustrated record.

This is the initial implemented baseline, extracted from `src/app/globals.css`, `src/app/layout.tsx`, and `src/components/`. It is not a redesign or a drift reconciliation.

## Colors

### Primary

- **Lime:** Topographic field, selected profile step, action buttons, and shared-listening accents.
- **Ink:** Primary type, dark buttons, navigation, and full-width editorial sections.

### Secondary

- **Lavender:** Record preview, clue illustrations, and alternating profile initials.

### Neutral

- **Paper:** Main page canvas and reversed text on ink.
- **White:** Input fields and match cards.
- **Muted:** Supporting descriptions and metadata.
- **Line:** Quiet dividers, card details, and chip outlines.
- **Danger:** Destructive account actions. Errors also use a pale warm background and darker red text.

## Typography

All three families are local WOFF2 assets loaded through `next/font/local`. Geist and Geist Mono support variable weights; Cormorant Garamond supplies normal and italic faces at weights 400–500.

Geist carries headings, navigation, buttons, fields, and prose. Cormorant italic emphasizes phrases within large headings and the editorial quotation; it is not the default body face. Geist Mono labels steps, atlas coordinates/captions, status, and results metadata.

The frontmatter records representative desktop roles. Body copy is context-sized: landing description (16px), explanatory paragraphs (13–14px), and form guidance (11–12px). Heading tracking is tight, and paragraphs use comfortable line height. On phones the hero uses `clamp(58px,14.5vw,82px)` and section headings settle around 35–36px. Form inputs increase to 16px at the phone breakpoint.

Result metadata uses 10px type. Match score captions use 9px; artist chips and contact information use 11px. Score breakdowns use 11px on desktop and 10px on phones, while expandable explanations use 12px and 11px respectively.

## Layout

The shared shell is capped at 1320px with 48px side gutters. Gutters become 32px below 1100px and 20px below 600px. The desktop header is 104px tall, decreasing to 88px and then 78px.

Desktop landing content alternates a two-column hero, three instructional columns, and broad editorial sections. The hero uses a `1.04fr 1fr` split with a 38px gap. Account pages use split storytelling and form panels. The profile editor has a 235px sidebar beside an editor capped at 790px; fields use a two-column grid. Results use two equal columns.

At 800px, the profile navigation becomes horizontal and match results become one column. At 600px, landing sections, account layouts, and form fields stack; secondary navigation and decorative footnotes are reduced. Controls and actions remain reachable within the narrow shell. A separate 1500px breakpoint expands the hero illustration and heading presentation.

## Elevation & Depth

The interface is predominantly flat. Background tones, thin rules, whitespace, and typography distinguish regions. The lavender record preview is the exception: it uses `0 10px 24px #314f2526`, rotates slightly, and lifts when activated. Match cards and form panels have no general-purpose shadow.

Buttons lift by 2px on hover and return on press. Their color transitions last 0.2s and transform lasts 0.3s using the shared easing curve. Contour rotations take 1.8s; the dashed connection resolves over 2s. Reduced-motion preferences reduce animation and transition duration and remove button hover translation.

## Shapes

Topographic artwork, step illustrations, labels, and the record preview use square cropping. Functional panels are gently rounded, with smaller radii on fields, buttons, and artist chips. Circular elements represent record discs, small state indicators, and glyph badges. Most boundaries are thin, low-contrast rules; upload boundaries are dashed.

## Components

### Buttons

Dark buttons pair ink with paper; lime buttons pair lime with ink. Outline buttons use a quiet green-gray border. Danger buttons identify destructive actions. Standard buttons have a 54px minimum height and a compact variant has a 42px minimum. Hover supplies color feedback and slight lift; keyboard focus uses a visible 2px olive outline with a 5px offset. Disabled controls reduce opacity and use a waiting cursor.

### Inputs / Fields

Cream fields have a thin green-gray border, compact corners, and a 47px minimum height. Hover darkens the border and focus uses the shared olive treatment. Labels sit above inputs; explanatory and optional text remain smaller. Phone fields use a 48px minimum height. Reviewable OCR text appears within a lavender-tinted panel.

### Navigation

The slim header uses text links, a bottom rule, and an underline for the current page. Profile step navigation uses lime for the selected step. Match filters use an ink underline and stronger weight. Mobile navigation keeps the same hierarchy with reduced gaps and a horizontal profile-step row.

### Chips

Artist labels are small outlined rectangles. Shared artists receive a pale green fill and darker border. These are descriptive labels rather than action buttons.

### Cards / Containers

Match cards use white, a quiet border, and the panel radius; initials sit on lime or lavender patches. Explanatory details unfold beneath a rule. Upload regions use a pale green tint, a dashed border, and lime drag feedback. Authentication panels use a muted green surface. No generic card shadow is applied.

### Twin Atlas

Two generated contour regions fill the lime illustration. Ink labels and monospaced captions keep the map legible. The lavender record is a button with a pressed state; toggling it rotates the contours, resolves the dashed connection, and changes the caption. Its copy identifies the scene as illustrative. The complete state remains available with reduced motion.

## Do's and Don'ts

### Do:

- **Do** use local Geist for interface text, Geist Mono for metadata, and Cormorant italic for editorial emphasis.
- **Do** retain paper and ink across landing, account, profile, and result screens.
- **Do** use clear rules, labeled states, and visible keyboard focus in functional surfaces.
- **Do** preserve the stacked phone layouts and reduced-motion behavior.

### Don't:

- **Don't** replace functional panels with a universal shadow treatment.
- **Don't** turn illustrative connections into fabricated match scores or people.
- **Don't** apply the ornamental serif voice to routine input text or metadata.
