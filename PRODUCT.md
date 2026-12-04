# spotifindmytwin

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

People with Spotify Wrapped 2026 who want to find the person behind their Audio Twin, using the three screens Wrapped shows about that twin and a few details about themselves.

## Product Purpose

On a single page, with no account: add screenshots of the three Audio Twin screens (or type what they say), check the boxes they filled in, describe yourself, and find out whether anyone who has joined fits. When nobody does yet, leave an email address to hear once a matching listener joins. The same address is the way to leave from any device: ask for a deletion link, open it, and confirm (see "Email deletion update" below).

## Capabilities and Constraints

Existing framework is Next.js/React/TypeScript. Answers are stored in Firebase (Cloud Firestore) and the site is built to be hosted on Vercel. Repository is a-coder4/spotify-twin.

Confirmed by user: dark theme modelled on Wrapped 2026; no login; the whole flow on one page; a "no twin yet" state with a phone-number alert; the site is named spotifindmytwin; no marketing banner, "how it works" section, or Q&A. Blobs flow slowly like liquid with shifting light, and other components bob slightly. Also confirmed by user: the listener's own top artists, songs and genres are not asked for; there is a box for everything on the three twin screens (the "How we're connected" screen is one text box); an "or" divider separates the screenshot drop from those boxes; and screenshots fill in every box except the ones about the listener.

Also confirmed by user: only age and star sign are mandatory (the display name is optional); there is no Instagram field, leaving the Spotify profile link as the only contact; both countries are chosen from a selector; and the "Find my twin" button stands alone, centred, with no line of text beside it.

Implementation decisions: a random cookie stands in for an account; screenshots are read in the browser and never uploaded; age 18+ and explicit consent are required to join the search; contact links, and the song and "How we're connected" text from a listener's cards, are shown only to possible twins; a screenshot never overwrites a box typed by hand; email addresses are private, used for one alert and for return links, and never shown to another listener; an address typed into "Been here before?" is sent a link rather than shown the answers, because knowing an address is not proof of owning it. Email goes out over SMTP and needs operator credentials. Spotify has not provided an identity lookup API, so matches are candidate suggestions, never verified official twins. No fabricated users or match statistics.

Also confirmed by user: the alert is by email, not text; someone opening the site fresh can enter their email to get back to their answers, pre-filled, and change them or remove themselves; data lives in Firebase; hosting is Vercel.

## Brand Commitments

Inspired by Spotify Wrapped 2026. Independent fan project, not affiliated with Spotify.

## Evidence on Hand

Three user-supplied Wrapped 2026 references: the artist share cards, the "2026 Wrapped" wordmark over thermal blobs, and the "Your sound status" story screen. Local Geist and Archivo font assets with OFL licenses. Three user-supplied Audio Twin screens ("My Audio Twin", "From your twin's library", "How We're Connected") define the fields and are what the reader is tuned against. The official Audio Twin article describes city, age, star sign, listening time, join date and a gifted song: https://newsroom.spotify.com/2026-12-02/-wrapped-audio-twin/.

## Product Principles

Real listeners and explained matches. Screenshots stay on the device. Review what was read before sending it. One page, no account, easy editing and removal. Honest about what a match is and is not.

## Reliability and contact update

The user requested fixes to the end-to-end audit: conservative distinct-clue matching, complete candidate retrieval, mutual email contact requests, and durable independent notification retries. Email stays private until both verified listeners explicitly consent. The original Spotify-only contact restriction is superseded by this authorized contact flow. All candidate results remain suggestions.

## Email deletion update

Requested by the user: replace the public recovery email button with Delete myself from the search. The email opens a minimal confirmation screen because email clients do not reliably run confirmation dialogs. Confirmation removes the Firestore profile, pending notifications and access links without the main website form. These tokens cannot sign in. Contact email verification remains separate.

## Efficiency update

Requested by the user: make the site as cheap to run as the code allows, ahead of a possible spike in visitors. A search now looks listeners up through an index stored with each listener (`src/lib/search-index.ts`) instead of reading everyone; every possible twin is still found. Chosen by the user: the list under each result shows strong close fits only (three clues agreeing, compatible countries, under the 80% bar), no longer everyone sharing two clues, because that list is what forced the full read. An open page checks for news less often, and failed email attempts no longer count against an address's daily limit.
