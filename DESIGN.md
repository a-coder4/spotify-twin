---
name: spotifindmytwin
description: A dark, grainy Wrapped-2026 page where thermal blobs flow behind floating cards.
colors:
  bg: "#0e0c12"
  surface: "#14111b"
  well: "#09070d"
  lav: "#b6a9ff"
  lav-hi: "#ece8ff"
  lav-lo: "#9186cf"
  indigo: "#5d4bf2"
  ice: "#d9f5ee"
  green: "#709c24"
  amber: "#ffcf7d"
  coral: "#ff9d8f"
typography:
  display:
    fontFamily: "Archivo, sans-serif"
    fontStretch: "125%"
    fontSize: "clamp(64px,9.3vw,156px)"
    fontWeight: 900
    fontStyle: "italic"
    lineHeight: 0.86
    letterSpacing: "-0.035em"
  mega:
    fontFamily: "Archivo, sans-serif"
    fontStretch: "125%"
    fontSize: "clamp(42px,6.2vw,82px)"
    fontWeight: 900
    lineHeight: 0.94
    letterSpacing: "-0.035em"
  title:
    fontFamily: "Archivo, sans-serif"
    fontStretch: "125%"
    fontSize: "clamp(28px,3.3vw,40px)"
    fontWeight: 800
    lineHeight: 1.02
    letterSpacing: "-0.02em"
  body:
    fontFamily: "Geist, sans-serif"
    fontSize: "16px"
    lineHeight: 1.55
  label:
    fontFamily: "Archivo, sans-serif"
    fontStretch: "125%"
    fontSize: "11.5px"
    fontWeight: 800
    letterSpacing: "0.07em"
rounded:
  tag: "6px"
  field: "13px"
  panel: "22px"
  card: "28px"
  pill: "999px"
spacing:
  field-gap: "18px"
  card-gap: "28px"
  card-padding: "clamp(22px,3.2vw,38px)"
components:
  button-primary:
    backgroundColor: "{colors.lav}"
    textColor: "{colors.bg}"
    rounded: "{rounded.pill}"
    padding: "14px 28px"
  button-ghost:
    backgroundColor: "transparent"
    textColor: "{colors.lav}"
    rounded: "{rounded.pill}"
    padding: "14px 28px"
  button-danger:
    backgroundColor: "{colors.coral}"
    textColor: "#1c0c0a"
    rounded: "{rounded.pill}"
    padding: "10px 20px"
  field:
    backgroundColor: "{colors.well}"
    textColor: "{colors.lav-hi}"
    rounded: "{rounded.field}"
    padding: "12px 14px"
  card:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.lav}"
    rounded: "{rounded.card}"
    padding: "{spacing.card-padding}"
  tag:
    backgroundColor: "{colors.well}"
    textColor: "{colors.lav}"
    rounded: "{rounded.tag}"
    padding: "6px 10px 5px"
---

# Design System: spotifindmytwin

## Overview

**Creative North Star: "Wrapped 2026, after dark"**

The page borrows the look of Spotify's 2026 Wrapped: a near-black, grainy canvas; periwinkle type in a wide, heavy grotesque; and thermal-map blobs that run from indigo through ice and green to amber. The blobs are alive. They flow slowly, like liquid, and a highlight wanders across them as if a light were circling overhead. Everything placed on top floats: cards, labels and the headline bob a few pixels, each on its own beat.

The whole product is one page. A hero names the task, three cards collect the answers, and the result appears underneath.

**Key Characteristics:**

- One colour of text, periwinkle, on dark. Brightness and weight carry hierarchy, not hue.
- Wide, black Archivo for headlines, numbers, buttons and tags; Geist for reading and forms.
- Translucent dark cards with a violet floor and a periwinkle glow, so the backdrop tints them as it passes.
- Constant, slight motion. Nothing is ever fully still, and nothing moves far.

## Colors

- **Bg `#0e0c12`:** the page, and the fill of the outlined hero title.
- **Surface / Well:** card and input fills, always used translucent (around 90% and 60–80%) so the backdrop shows through.
- **Lav `#b6a9ff`:** all text, borders, the primary button, and the glow. **Lav-hi** is for input values and emphasis; **Lav-lo** for fine print and placeholders.
- **Indigo, Ice, Green, Amber:** the backdrop's ramp, in that order from a blob's rim to its centre. Outside the backdrop they appear only as accents: ice for focus rings and confirmations, amber for the caret and the alert bell, green for the hero title's offset shadow.
- **Coral:** errors and the destructive button.

The result orbs add pink to that ramp for an iridescent, chrome-like finish. They are the only place it appears.

## Typography

Both families are local WOFF2 files loaded through `next/font/local`. Archivo is a variable font with a width axis; display roles set `font-stretch: 125%`. Geist is variable in weight.

The hero title is italic (synthesised), uppercase, filled with the page colour and outlined in periwinkle with a green offset shadow, so it reads over both dark and bright parts of the backdrop. Card titles and result headlines use sentence case. Tags are small uppercase labels on a dark plate with a periwinkle border.

Body copy is 15.5–17.5px; fine print is 13.5px. Form controls are 16px so phones do not zoom on focus.

## Layout

The shell is 1120px wide with 20px gutters (14px on phones); the hero may run to 1480px. Above the form, a browser with nothing saved gets a slim "Been here before?" card (a sentence beside one email box and a ghost button); someone arriving by an emailed link gets "Welcome back" there instead, with the remove control. The form is a single column of three wide cards: your twin (the screenshot drop, an "or" divider, then the boxes), about you, and contact (Spotify link and private email, side by side) with consent and submit. Twin and about-you boxes sit in a four-column grid, grouped under the names of the Wrapped screens they come from. Result cards split into a headline side and an inset detail panel.

Below 860px the four-column grids drop to two and the result card stacks, and the hero title breaks to one word per line at 26.5vw. Below 520px form fields become a single column and primary buttons go full width.

## Elevation & Depth

Depth comes from three layers: the backdrop canvas, a film-grain overlay across the whole page, and translucent cards between them. Cards carry one shared shadow: a hairline, a wide periwinkle glow, and a soft drop. Inset panels and inputs are darker wells rather than raised surfaces.

## Motion

- **Backdrop** (`src/components/heat-field.tsx`): a WebGL fragment shader draws a warped noise field through the colour ramp. The field drifts through time at a rate that changes the picture over tens of seconds; a light circles roughly once a minute, moving the diffuse shading and the specular glint. It also slides at half the page's scroll speed. It renders at a capped resolution and 30 frames a second.
- **Drift:** every component above the backdrop uses the `.drift` class, a vertical bob of 3–7px over 7–10 seconds with staggered delays (`drift()` in `src/components/brand.tsx`). A drifting element pauses while focus is inside it, so a field never moves under the caret.
- **Orbs:** the colours rotate beneath a fixed highlight; the missing twin's dashed outline pulses.
- **Reduced motion:** the backdrop paints a single still frame, and drift, orbs and transitions stop. Without WebGL the canvas shows a static CSS gradient in the same colours.

## Components

### Buttons

Pills in wide Archivo. Primary is solid periwinkle with dark text and a glow that strengthens on hover; ghost is outlined; danger is coral. All lift 2px on hover. Minimum height is 56px, or 44px for the small variant. Focus uses a 2px ice outline.

### Inputs

Dark wells with a 1.5px periwinkle border at low opacity, 13px corners and a 50px minimum height. The border brightens on hover; focus adds a soft indigo ring. Labels sit above in 13.5px semibold. Selects use a custom chevron.

### Cards

28px corners, translucent dark fill fading to violet at the bottom, hairline periwinkle border and the shared glow. Each form card opens with a numbered tag, a title and one line of guidance.

### Screenshot drop

A dashed well that brightens to indigo while a file is dragged over it. Each screenshot becomes a row with a thumbnail, its reading progress, which screen was found and how many boxes it filled, and an expandable view of the raw text.

### Or divider and filled boxes

Between the drop and the boxes sits a dashed rule with a small uppercase "or" at its centre, in the same dashes as the drop's border. Boxes a screenshot filled in take an ice outline and a faint ice tint until someone types in them; one line under the divider explains the outline.

### Results

A headline side (orbs, tag, eyebrow, large headline, and either stats or a status sentence) beside an inset panel (reasons separated by dotted rules, a short "Check it's really them" note quoting the other listener's cards, contact buttons; or the email alert form). Two solid orbs overlap when a twin is found; one solid orb and one dashed, pulsing outline when not. Near matches are small floating cards with a name, place, how many clues agree, and which ones.

### Header and footer

Both are dark pills so they stay legible over the backdrop: wordmark and a tag at the top; wordmark, the independence notice and the privacy link at the bottom.

## Do's and Don'ts

### Do:

- **Do** keep text periwinkle and let size and weight do the work.
- **Do** give anything that sits directly on the backdrop its own dark plate or an outline.
- **Do** keep motion slow and small, and stagger it.
- **Do** keep the reduced-motion and no-WebGL paths working.

### Don't:

- **Don't** place plain text straight on the backdrop; a blob will pass behind it.
- **Don't** add a second accent colour to the interface. The ramp belongs to the backdrop.
- **Don't** let a component move while someone is typing in it.
- **Don't** present a match as confirmed by Spotify, or show people or scores that are not real.

### Mutual contact controls

Within the result detail, a separated text-and-action group supports verification, request, acceptance, decline and revocation. It uses existing primary and ghost buttons and status/error styles. Verified addresses wrap at any character on narrow screens. Each action disables while pending; consent and the limits of revocation are stated beside the controls. Long result lists expose Show more controls instead of silently truncating.
