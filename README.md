# spotifindmytwin · Wrapped 2026

A one-page site for finding the person behind your 2026 Wrapped Audio Twin card. Visitors drop in the three screens Wrapped showed them about their twin, say a little about themselves, and see whether anyone who has joined fits. If nobody does yet, they can leave an email address and hear when their twin shows up. The same address gets them back to their answers later, from any device, to change them or remove themselves.

Built with Next.js, React and TypeScript. Answers are stored in Firebase (Cloud Firestore), and the site is ready to host on Vercel. This is an independent project, unaffiliated with Spotify.

## Run locally

Install **Node.js 24**, then run:

```sh
npm ci
npm run dev
```

Open [localhost:3000](http://localhost:3000). Nothing else is needed to try it: with no database configured, the development server keeps answers in memory (they are gone when it stops) and sends no email. To use your real database and email locally, copy `.env.example` to `.env.local` and fill it in as described below.

```sh
npm run typecheck
npm test
npm run build
```

Browser tests use Playwright:

```sh
npx playwright install chromium
npm run test:e2e
```

Neither test suite touches a real database or sends real email: answers stay in memory, and email goes to a small mailbox the tests run themselves (`tests/mailbox.ts`). `npm run test:firestore` runs the unit tests against Google's Firestore emulator instead; it downloads the Firebase tools on first use and needs Java installed.

## Set up Firebase

The site needs one Firebase project with a Firestore database. This takes about five minutes and the free Spark plan is enough to start.

1. Go to [console.firebase.google.com](https://console.firebase.google.com) and create a project. Google Analytics is not needed.
2. In the left menu open **Build → Firestore Database** and press **Create database**. Pick a location close to your visitors; **it cannot be changed later**. Choose **production mode**, which locks the database to everyone except this site's server.
3. Open **Project settings** (the gear icon) **→ Service accounts** and press **Generate new private key**. A JSON file downloads. It is the password to your database: never commit it or share it. (`.gitignore` already refuses the usual file names.)
4. Copy `.env.example` to `.env.local` and paste the whole contents of that file between single quotes:

   ```sh
   FIREBASE_SERVICE_ACCOUNT='{ "type": "service_account", "project_id": "...", ... }'
   ```

5. Check it:

   ```sh
   npm run firebase:check
   ```

   This runs every database operation the site uses against your project, in its own `selfcheck-` collections, and deletes what it wrote. It ends with "Firestore is set up correctly", or says what is wrong. (Google's library may print a deprecation notice about a `credentials` option first; that comes from inside the library and is harmless.)

Nothing needs creating by hand inside the database: the three collections appear on first use, and every query uses a single field, so there are no indexes to build.

Optional housekeeping: expired sessions and request counters are ignored by the site but stay in the database until deleted. To have Firestore clear them, add two time-to-live policies in the Google Cloud console under **Firestore → Time-to-live**: collection group `sessions` with field `expiresAt`, and collection group `rateLimits` with field `resetsAt`. `firestore.rules` and `firestore.indexes.json` hold the same rules and policies for anyone who prefers `firebase deploy --only firestore`.

Free-plan limits worth knowing (as published at the time of writing): 50,000 document reads, 20,000 writes and 20,000 deletes a day, and 1 GiB of storage. A first save costs about three writes, and a search reads only the listeners it could match (see "How matching works"), so that is thousands of visitors a day.

## Set up email

Email is used for two things: the one "your twin joined" message, and the "Been here before?" link. It goes out over SMTP, so any provider works. Set these in `.env.local` (and later on Vercel):

| Setting         | What it is                                                             |
| --------------- | ---------------------------------------------------------------------- |
| `SMTP_HOST`     | The provider's SMTP server                                             |
| `SMTP_PORT`     | `465` (the default) or `587`                                           |
| `SMTP_USER`     | The login the provider gives you                                       |
| `SMTP_PASSWORD` | Its password or API key                                                |
| `EMAIL_FROM`    | Who the email is from, such as `spotifindmytwin <hello@your-site.com>` |

Two ways to get going:

- **Gmail**, if you have no domain of your own. Turn on 2-Step Verification for the Google account, create an app password at [myaccount.google.com/apppasswords](https://myaccount.google.com/apppasswords), and use `smtp.gmail.com`, port `465`, your Gmail address as the user, the app password as the password, and the same address in `EMAIL_FROM`. Google allows roughly 500 emails a day this way, and every email shows that Gmail address as the sender.
- **A transactional email service** such as Resend, Brevo or Amazon SES, once you own a domain. They deliver more reliably and send from your domain. For Resend: `smtp.resend.com`, port `465`, user `resend`, and your API key as the password.

**Until `SMTP_HOST` and `EMAIL_FROM` are set, no email is sent.** Addresses are still saved and alerts wait in a queue; they go out on the first save after the settings are added. The "Been here before?" form says plainly that the site cannot send email yet.

Links in emails start with the site's public address. On Vercel that is worked out for you; anywhere else, set `APP_ORIGIN` (for example `http://localhost:3000` while developing).

## Deploy on Vercel

1. Push the repository to GitHub.
2. At [vercel.com](https://vercel.com) choose **Add New → Project** and import the repository. Vercel recognises Next.js; leave the build settings alone.
3. Under **Environment Variables** add:
   - `FIREBASE_SERVICE_ACCOUNT`: paste the whole contents of the key file (no surrounding quotes needed here).
   - `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, `EMAIL_FROM`.
4. Press **Deploy**.
5. In **Settings → Functions**, set the function region to the one nearest your Firestore location, so the two are not talking across an ocean.

That is all. On Vercel the site already knows its own production domain for links in emails, trusts Vercel's record of each visitor's address for request limits, and uses the Node.js version named in `package.json`. If you add a custom domain later, links in emails follow it; set `APP_ORIGIN` only if you want to pin them to one particular address.

If a deployment has no `FIREBASE_SERVICE_ACCOUNT`, it refuses to save anything rather than pretending: visitors see "Something went wrong" and the function log says "No database is configured". Vercel's free Hobby plan is for personal, non-commercial projects.

### Other hosts

Anything that runs Node.js 24 or a container works the same way, because the data lives in Firebase rather than on the server's disk. The supplied Dockerfile builds a self-contained server:

```sh
docker build -t spotifindmytwin .
docker run --restart unless-stopped -p 3000:3000 --env-file .env.production spotifindmytwin
```

A Docker env file takes each value on one line with no quotes, so give `FIREBASE_SERVICE_ACCOUNT` there as the key file base64-encoded. Put HTTPS in front of it (production cookies are secure-only), set `APP_ORIGIN` to the exact public origin with no trailing slash, and set `TRUST_PROXY=true` if your reverse proxy replaces `X-Forwarded-For` with the visitor's address; without it all visitors share one loose limit on new submissions.

## How it works for a visitor

There are no accounts and no login. Everything happens on the home page:

1. **Your twin.** Wrapped shows three screens about an Audio Twin, and there is a box for everything on them:
   - _My Audio Twin_: located close to (city and country), age, star sign, usually listens, joined Spotify (month and year).
   - _From your twin's library_: a song, its artists, and how many times the twin has played it.
   - _How we're connected_: a few sentences, kept as one piece of text.

   Add screenshots of those screens and the page reads them in the browser and fills in every one of these boxes. Below an "or" divider, the same boxes can be typed or corrected by hand. A box someone has typed in is never overwritten by a screenshot, and boxes a screenshot filled in are outlined so they get a second look.

2. **About you.** Only age and star sign are required; a display name, city, country, listening time and Spotify join date help a twin recognise you. Someone who leaves out their name is shown as "Mystery listener". Screenshots never fill these in.
3. **Say hello.** Two optional boxes: a Spotify profile link, shown only to a possible twin and the only way twins can reach each other; and an email address, shown to nobody.

Both country boxes (the twin's and the listener's own) are selectors over one list in `src/lib/countries.ts`. A country read from a screenshot or sent to the API is matched to that list, so "UK" is saved as "United Kingdom".

Pressing **Find my twin** saves the answers and shows the result underneath:

- **A possible twin**, with the clues that line up, their Spotify link if they left one, and what their own Wrapped says about their twin (the song and play count), so the visitor can tell whether that is them.
- **"Not here yet"**, with a box to leave an email address (or confirmation that the one already given is on the list).
- Either way, a short list of listeners who fit two or more clues but are not twins.

A random, HttpOnly cookie ties the browser to its answers, so returning visitors see their form and current result again, and can edit or remove them. An empty community produces an honest empty state: there are no seeded people or fabricated scores.

### Coming back from somewhere else

A browser with nothing saved shows a **"Been here before?"** card above the form. The visitor enters the email they left, and the site emails that address a link that works for one hour. Opening it signs that browser in and loads their answers into the boxes, under a "Welcome back" card with **Remove me from the search** on it. They can change anything and press "Update and search again", or remove themselves.

Typing an address never shows, changes or deletes anything by itself, because knowing someone's email is not proof of being them. The page gives the same reply whether or not the address is in the search, and takes the same time to give it, so it cannot be used to check who has joined. An address on several sets of answers (up to three) gets a link to each.

### Screenshots

Screenshot recognition runs entirely in the browser, and **screenshots are never uploaded**. Small images are enlarged first, because a card saved from a chat is often a shrunken copy. Recognised text needs a human look; decorative type and unusual names can be misread (Wrapped's display type runs a number into the word after it, so "2 On" is read as "2On" and put right afterwards). The parsing lives in `parseTwinCards` in `src/lib/ocr.ts`. The OCR worker, WebAssembly core and English language data are bundled in `public/ocr`, so recognition makes no external requests. Regenerate them with `node scripts/setup-ocr.mjs` after changing the Tesseract dependency.

## How matching works

Audio Twin clues are compared in both directions: what a listener's cards say about their twin against the other listener's own details, and the reverse. Each clue carries a weight, and anything either side left blank is skipped rather than counted as a contradiction.

| Clue                | Weight | Notes                                                                                                         |
| ------------------- | ------ | ------------------------------------------------------------------------------------------------------------- |
| City                | 3      | The card says "located close to", so a different city in the same country earns 1 of the 3 instead of nothing |
| Country             | 2      | Both sides pick from the same list, so this is an exact comparison                                            |
| Age                 | 2      | A year either way still counts, since a birthday may have passed                                              |
| Star sign           | 1      |                                                                                                               |
| Listening time      | 1      |                                                                                                               |
| Join year           | 1      |                                                                                                               |
| Join month          | 1      | Only counts when it agrees and the years agree; few people remember it, so a mismatch is ignored              |
| How we're connected | 4      | Counted once, and only when both listeners' texts say the same thing                                          |

Twins are shown the same "How we're connected" screen, so two that read alike are strong evidence. The texts are compared on their distinctive words (artists, genre, song, play count), ignoring the wording every card shares, and loosely enough to survive a misread letter.

The song from the twin's library cannot be checked automatically, because nobody is asked for their own listening history. It is shown to a possible twin instead: "Their Wrapped says their twin has played _X_ 25 times. Sound like you?"

Someone is shown as a **possible twin** when at least three clues agree and at least 80% of the compared weight agrees. Two matching facts and one flat contradiction is not a twin.

**Who gets compared.** Reading every listener on every search would use up a database's daily allowance quickly, so each listener is filed under their own star sign and age, and under their twin's. A search reads only the listeners filed where it could match: those whose own star sign and age (a year either way) fit the searcher's twin, and those whose twin's fit the searcher. Star sign and age are the two answers everyone must give and every Audio Twin card shows. The consequence is that two listeners are only ever compared if at least one of them entered their twin's star sign and age correctly, which is why the form says those two matter most.

These are estimates from self-reported answers. They are not probabilities, identity verification, or access to Spotify's own matching.

## Email alerts

When a listener saves their answers, anyone they now count as a twin who left an email and has not been told yet is queued, and the queue is sent straight after the response. Each listener gets one alert per address they register; pressing "Notify me" again asks for another. A single address is sent at most two alerts a day however many times it is entered, and at most three "Been here before?" links an hour.

Each alert contains a private link (`/t/<token>`, valid for 30 days) that signs the opening browser in as that listener and shows their result, because email is often opened in a different browser from the one that filled in the form.

If the mail server is unreachable the alert stays queued and is tried again after the next save. If the address itself is refused, the alert is marked as failed and the listener is told so next to the box, where they can correct it.

## Data

Everything is in three Firestore collections, which only the server can reach (`firestore.rules` refuses every browser):

- `listeners`: one document per submitted form, holding the listener's own details, what their cards say about their twin, their optional email address and where its alert stands, and the two keys searches use.
- `sessions`: one document per browser cookie or emailed link, named by the SHA-256 hash of its token, so a copy of the database cannot be used to sign in as anyone.
- `rateLimits`: request counters, named by a hash of what they count.

How it is handled:

- The cookie is HttpOnly and SameSite=Lax; production cookies require HTTPS.
- Email addresses are returned only to the listener they belong to, are never included in another listener's results, and are never written to logs.
- Other listeners see a match's name, city and country. The Spotify link, and the song and "How we're connected" text from a listener's twin cards, are included only for possible twins.
- "Remove me from the search" deletes the listener's document and every session and link that opened it, immediately and on every device.
- A listener who left no email can come back only from the browser they used (its cookie lasts a year). Without either there is no way to tell which answers are theirs; the operator can delete the document in the Firebase console.
- Screenshots are never stored: they do not leave the visitor's browser.
- Source control and the Docker build exclude local environment files and service account keys.

## API

Mutations enforce same-origin access and request limits. The session cookie identifies the listener; none of these routes needs a login.

| Method | Endpoint       | Purpose                                                              |
| ------ | -------------- | -------------------------------------------------------------------- |
| GET    | `/api/profile` | This browser's saved answers and current result, or nulls            |
| PUT    | `/api/profile` | Save answers (creating the listener on first use) and run the search |
| DELETE | `/api/profile` | Delete this listener's answers, email and sessions                   |
| PUT    | `/api/alert`   | Save the address to email when a twin joins, and ask for an alert    |
| DELETE | `/api/alert`   | Remove that address                                                  |
| POST   | `/api/link`    | Email a link back to the answers saved under an address              |
| GET    | `/t/:token`    | A link from an email: sign this browser in, then show result or form |

Server code is in `src/lib`: `store.ts` (what is kept, and the in-memory version used without Firebase), `firestore.ts` (the Firestore version), `email.ts`, `listeners.ts` (saving, searching, alerts), `matching.ts` and `server.ts` (sessions, links, request limits).

## Repository and design

Source repository: [a-coder4/spotify-twin](https://github.com/a-coder4/spotify-twin).

The look follows [Spotify's 2026 Wrapped experience](https://newsroom.spotify.com/2026-12-02/2026-wrapped-user-experience/): a dark, grainy page, periwinkle type, and thermal-map blobs. The backdrop is a small WebGL shader (`src/components/heat-field.tsx`) that flows slowly and shifts its highlights; cards and labels bob gently on top of it. Both hold still for visitors who prefer reduced motion, and the backdrop falls back to a static gradient without WebGL. See `DESIGN.md` for the system. Fonts are Geist and Archivo, self-hosted with their licenses in `src/app/fonts/`.
