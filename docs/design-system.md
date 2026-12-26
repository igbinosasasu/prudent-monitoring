# Design system: Quiet ledger

A finance tool that reads like a statement: large clear figures, soft borderless cards on a quiet canvas, and colour only where it means something. Light by default, dark when the user chooses it.

References: finance and operations dashboards studied on Mobbin and Dribbble, for density, figure hierarchy and card style.

## Theme behaviour

- `next-themes` with `attribute="class"`, `defaultTheme="light"`, `enableSystem={false}`. A new visitor always gets light.
- The choice is remembered in the browser.
- Pressing **D** switches theme. Ignore it while focus is in an input, textarea, select or editable element, when Ctrl, Alt or Meta is held, and on key repeat.
- No flash of the wrong theme on load. `suppressHydrationWarning` on `<html>`.
- Components use semantic tokens only. No raw hex values and no `dark:` colour overrides in feature code. `dark:` appears only inside the theme switch, to move its thumb and brighten the active icon.

## Colour

| Token                               | Light                 | Dark                  | Use                                                                 |
| ----------------------------------- | --------------------- | --------------------- | ------------------------------------------------------------------- |
| `background`                        | `#F6F6F4`             | `#0E0F11`             | Page canvas                                                         |
| `card`                              | `#FFFFFF`             | `#17191C`             | Cards and dialogs                                                   |
| `foreground`                        | `#14161A`             | `#F2F2F0`             | Main text                                                           |
| `muted-foreground`                  | `#5F646D`             | `#9BA1AB`             | Labels and help text                                                |
| `secondary`                         | ink at 4.5%           | ink at 8%             | Secondary buttons, neutral badge, hover, skeleton                   |
| `secondary-hover`                   | ink at 9%             | ink at 13%            | Hover on secondary                                                  |
| `thumb`                             | `#FFFFFF`             | `#33373E`             | Raised thumb of the theme switch                                    |
| `scrim`                             | ink at 32%            | black at 60%          | Behind drawers and dialogs, with a small blur                       |
| `border`                            | `#E6E5E1`             | `#2A2D33`             | Dividers inside cards, outline badge                                |
| `input`                             | `#8A8D94`             | `#686E79`             | Form field edges                                                    |
| `primary`                           | `#2447B8`             | `#8FA9FF`             | Main action, selected day                                           |
| `primary-foreground`                | `#FFFFFF`             | `#0E0F11`             | Text on the main action                                             |
| `brand` (also `ring`)               | `#2447B8`             | `#8FA9FF`             | The one accent: links, focus, current tab, chart line, logo         |
| `brand-muted`                       | `#E8EDFB`             | `#18213D`             | Current nav item, current page number, Verified badge, sign-in side |
| `success` / `success-muted`         | `#0B6B43` / `#E4F4EC` | `#6FD3A4` / `#12291F` | Healthy                                                             |
| `warning` / `warning-muted`         | `#8A5300` / `#FCF0D9` | `#F0BE66` / `#2E2410` | Needs attention                                                     |
| `destructive` / `destructive-muted` | `#B42318` / `#FDEAE8` | `#FF9C93` / `#331716` | Breach                                                              |

Text pairs measure at least 5:1 in both themes, and field edges at least 3:1. `secondary` is translucent ink so it reads the same on a card and on the canvas; its light value is the largest that keeps muted text at 5:1 on the canvas. The accent is blue because green already means healthy. Blue is the only accent: the main action, the current place (nav item, tab, page number) and links all use it, so the eye always finds where it is and what to press.

## Radius

| Element                                             | Radius    |
| --------------------------------------------------- | --------- |
| Cards, table container, dialogs, toasts, calendar   | 20px      |
| Inputs, selects, menus                              | 12px      |
| Buttons, badges, pagination, theme switch           | Full pill |
| Small items inside a card (file row, colour swatch) | 10px      |

An inner corner is never rounder than the card around it.

## Borders and depth

- Cards have no border. In light, a soft two-layer shadow: `0 1px 2px rgb(20 22 26 / 0.04), 0 4px 16px rgb(20 22 26 / 0.04)`. In dark, no shadow; the lighter card surface gives the depth.
- Borders are for dividers inside a card and the outline badge, never for edges.
- Dialogs, menus, drawers and tooltips cast a real shadow: `0 12px 32px` at 12% ink in light, 50% black in dark.
- The sidebar is on the `card` surface with a 1px `border` on its right and the card shadow, so it reads as its own panel in both themes. The phone header uses the same surface with a bottom border.
- Never put a card inside a card. Use dividers.

## Type

Geologica, through `next/font` in `apps/web/app/fonts.ts`, with `latin` and `latin-ext`: the naira sign is in latin-ext. Reddit Sans and Inter are tested drop-in replacements. Any other font must be checked for the naira sign first. All figures use `tabular-nums`.

| Role            | Size / line                 | Weight                |
| --------------- | --------------------------- | --------------------- |
| Headline figure | 44 / 48 (34 / 40 on phones) | 400, tracking -0.03em |
| Stat figure     | 28 / 34                     | 400, tracking -0.02em |
| Page title      | 26 / 32                     | 450, tracking -0.02em |
| Section title   | 17 / 24                     | 450, tracking -0.01em |
| Body and table  | 14 / 20                     | 400                   |
| Label           | 13 / 18, muted              | 450                   |
| Caption         | 12 / 16, muted              | 400                   |

Hierarchy comes from size and space, not heavy weights. Medium is 450, never 500 or above.

## Space and layout

- 4px base. Card padding 24px (20px on phones). Gap between cards 16px. Gap between sections 48px.
- Content width 1200px at most. Sidebar 240px; below 1024px it becomes a drawer.
- Controls 40px high, 44px on touch screens. Table rows 56px.
- Every full-page form (a transaction, its terms, a report) sits in one centred column 720px wide, through `FormPage` in `packages/ui` and the `--container-form` token. Never a page-local width.

## Components

**Page header.** Title, one line saying what the page answers, main action on the right.

**Headline.** The first line of every home page is the answer, for example "₦130m outstanding", with the context below it in muted body text: "Across 2 transactions. 1 needs attention."

**Stat strip.** One card split by thin vertical dividers that stop short of the card edge: label, figure, one line of context. Two columns on phones.

**Money figure.** In headlines and summaries the unit is smaller and muted (the "m" in ₦130m). In tables and detail, full figure. A figure that opens its source records has a 1px dotted underline in `muted-foreground` that turns to the text colour on hover.

**Cover meter.** The cover figure, the word for its state, and a thin bar with a mark at 1.0. Unknown cover shows a dash and the reason.

**Status badge.** Pill, tinted background, dark text of the same hue, always a word. Draft is grey, In review amber, Verified blue, Published green, Superseded grey outline.

**Price origin badge.** A pill followed by source and age. Live feed is green with a small pulsing dot, which stops for people who ask for reduced motion. Recorded is blue. Simulated is an outline pill, and a simulated price card says in one line why there is no feed.

**Logo.** A brand square with a white line that rises and ends in a tick, beside the words "Prudent Monitoring". The square alone in the collapsed sidebar and as the favicon. "Prudent Monitoring" names the product; "Prudent" names the firm (Prudent analyst, the `/prudent` portal).

**Data table.** Card container, a plain header row of muted labels, 1px row dividers, no zebra stripes, amounts right aligned, each row a real link: the title cell holds the link and stretches it over the row, so rows open in a new tab and are announced as links, with a `secondary` hover and a visible focus ring on the row. Other cells stay non-interactive. On phones each row becomes a two-line list item. Lists that arrive whole show 10 rows a page; the activity trail pages on the server, 20 a page.

**Pagination.** "1 to 10 of 34" on the left, then Previous, page numbers with gaps, Next. The current page is a `brand-muted` pill. Hidden when there is one page.

**Tabs.** Page tabs are text with a 2px underline, `brand` on the current tab. On phones the row scrolls sideways inside itself; the page never does. Labels never wrap.

**Key and value rows.** Muted label left, value right, divider between.

**Buttons.** Primary is solid `primary` blue. Secondary is `secondary`. Quiet is muted text that gains a `secondary` fill on hover. Destructive is tinted (`destructive-muted` with `destructive` text) and fills solid only on hover, so it never outshouts the primary; use it only for actions that remove or reverse. Disabled is the same button at 40% with the reason beside it. One primary button per view.

**Forms.** Label above field, help below, error below in words. Help is one short line with an example, such as "for example 100,000,000". Values survive a failed submit. A disabled action says why and who can do it. Warnings that do not stop saving sit in a `warning-muted` row with an amber triangle and say so.

**Search field.** For choosing an organisation: a field you type part of a name into, on Base UI combobox. The server returns the first 20 matches by name; each option shows the name, then sector and location muted. Arrow keys move, Enter chooses, a clear button empties it, and no match says "No match". More than 20 matches adds "Showing 20 of N. Type more to narrow." An option that cannot be chosen, such as an investor already in another card, is faded and says why.

**Amount field.** Every naira, tonne and percent input. The unit is fixed inside the field: ₦ at the start, t or % at the end. Commas are added as you type, and the caret stays where it was when typing, pasting or deleting. Naira fields show the amount in words below, such as "₦5 million". Labels name the unit in brackets: "Principal (₦)". The text still becomes kobo, kilograms or basis points through the domain parsers.

**Investor card.** One card per investor on the transaction form, holding the investor, principal, date due and contract dates. Its title is the investor's name once chosen, "Investor 2" until then.

**Plan estimate.** A card of figures that updates as the form is typed: total funding, cost to buy the planned volume, expected sales and expected margin in naira and percent of the cost, called an estimate before transport, storage and other costs.

**Select.** A field-shaped trigger with the chosen label and an up-down chevron, opening a menu on `card` with a raised shadow; the chosen option is `brand` with a tick. Never the native select in a form.

**Date field.** A field-shaped button showing `24 Dec 2026` and a calendar icon. It opens a calendar with month and year lists (2000 to ten years ahead), weeks starting Monday, today in `brand`, the chosen day a `primary` circle, and days outside the allowed range faded and disabled. The value stays `YYYY-MM-DD`.

**Modal.** Short forms and confirmations: record a price, record or reverse a repayment, close an investment, add a recommendation, publish, send back, amend, an organisation. Centred, 512px wide (768px for an evidence photo), from 640px up; a bottom sheet with a grab handle below. Focus moves in and returns to the opener, Escape closes it, and typed values survive a refusal. Long forms (a transaction, a report) stay pages.

**Toast.** Short news after an action, such as what a price refresh found: bottom right, or bottom on phones, on a frosted `card` surface, with a green, red or blue icon and a dismiss button. Six seconds, and announced to screen readers.

**Alert card.** A plain card: a tinted round icon (red octagon for critical, amber triangle for warning, green tick for resolved), the title and a badge in words, then the sentence, then its figures as small tiles (label above, figure below, on `secondary`, four across from 640px and two on phones) with where a price came from in a caption line below. Its last line says "Raised by rule" or "Raised by Prudent" with the verifier's name. A risk closed by hand shows "Closed by" and the note in a `secondary` box.

**Recommendation card.** Each recommendation is its own bordered card, the same on the Risks tab, the Alerts page and the investee home: a round check on the left, the action, then a chip for who acts ("Investee to act"), a due chip (grey, red "Overdue since" when late, green "Completed" when done) and who recommended it. For Prudent the check is a button, 44px to touch, with a "Mark completed" tooltip; for everyone else it is a plain ring, red when overdue. A completed card turns `secondary` with a green tick and muted text.

**Navigation count.** The Alerts item carries the number open as a small `secondary` pill after its label, said in words to screen readers ("Alerts, 2 open"). Collapsed, a small dot on the icon and the number in the tooltip. Nothing when none is open.

**Report review.** A reading column of 720px with a side card holding status, the publish preview, version history, timeline and actions. The side column stays in view while the page scrolls only when it fits the screen; taller, it scrolls with the page so its end can be reached. On phones the actions stick to the bottom. A version checked again shows an amber "Round 2" badge beside its status, for Prudent only.

**Timeline.** Oldest first, a small dot per event joined by a thin line: what happened, the version, who and when in Lagos time. A sent-back note sits under its event in a `secondary` box. The dot is amber for sent back, green for published, grey otherwise. Outside Prudent it lists only published facts. A long timeline scrolls inside its card, at most 420px tall, opened at the newest event; once there is more above, the top edge fades out over 48px (a mask, not a colour) to say so. The scroll area takes keyboard focus and is named "Timeline".

**Evidence.** Each file is a row: a 64px preview, the name, type and size, a "File details" control and Download. A photo previews as itself, scaled down and loaded lazily, and opens in a wide modal; a PDF shows a file icon with its type and opens in a new tab. "File details" opens the SHA-256 with one line on what it is for. On the report form, chosen files wait in a list and upload when the draft is saved, each with progress, a tick when done, or its own error with Retry.

**Completed transaction.** A neutral "Completed 3 Jan 2027" badge where the status shows, and on the detail page a line saying it takes no new reports, repayments, recommendations or changes to its terms. The actions that would do those are not shown.

**List filter.** All, Active and Completed as one row of toggles above a transaction list, All by default. The chosen one is a raised `card` pill.

**Loading, empty, error.** Skeletons shaped like the content: the table skeleton has a header and rows, the stat strip skeleton has label, figure and context per stat, and detail cards have label and value rows. A skeleton's corners match what it stands in for. A skeleton has the height of the page it stands in for, so nothing moves when the content arrives: labels that never change (a back link, stat labels) are drawn for real, each bar sits in a line as tall as the text it stands for, and lines that wrap on phones wrap in the skeleton too. The end-to-end test fails if the transaction page, its Market tab or a report page moves more than 0.01 while loading. Empty states say what will appear and offer the next action. Errors say what happened and what to do: a `destructive` icon in a `destructive-muted` circle, the title in body ink, the explanation muted, and a normal secondary button. Never a red panel behind text.

**Status pages.** A missing address and a page that fails get a whole page laid out like sign-in: the logo and theme switch above one card holding a large muted `404` or `Error`, the page title, one plain sentence and two buttons ("Go to your portal" and "Go back", or "Try again" and "Go to your portal"). A server error shows its reference in a caption, so it can be found in the log. A missing record inside a portal keeps the in-page not-found, which looks the same whether the record does not exist or the person may not see it.

**Navigation.** Sidebar items are muted text pills; the current page is a `brand-muted` pill with `brand` text. Whether the sidebar is collapsed is kept in a cookie, so the server draws it right and it never flashes open.

**Charts.** Recharts, through `packages/ui`: `PriceChart` for a price history, and `BarChart`, `TimeChart`, `ChartCard`, `ChartTable` and `ChartSkeleton` for the rest. Every chart sits in a `ChartCard` whose title is the question it answers ("Is procurement on track?"), with one line on what it shows below. The drawing is hidden from screen readers; "Show the figures as a table" opens the same figures as a table. More than one series gets a legend in words. Each mark has a tooltip with its value. With nothing to draw, the card says why in a `secondary` box instead of drawing zeros. Its skeleton is the title, the line and the plot area. Bars have 4px rounded ends and a 2px gap; lines are 2px with 8px dots; gridlines are `border`, axes have no lines. A reference line, such as cover of 1.00 or the planned volume, is dashed and named. A simulated price is named in the chart's labels ("Today (simulated)"). Figures come from the API, never worked out in the component. No pies, gradients or 3D.

| Token        | Light     | Dark      | Use                                                    |
| ------------ | --------- | --------- | ------------------------------------------------------ |
| `chart-1`    | `#2447B8` | `#5B83F0` | First series: procured, repaid, today                  |
| `chart-2`    | `#D0621F` | `#E76624` | Second series: sold, outstanding, owed                 |
| `chart-plan` | `#8A8D94` | `#6B717C` | The plan, read as context against the series beside it |

The two series pass a colour-vision check in both themes (difference of 28 or more for red-green and blue-yellow colour blindness, and 32 or more for full colour vision) and are 3:1 or more against the card. Status colours stay for status: a series is never painted amber or red.

## Theme switch

- A pill track 64 by 32px in `secondary`, with a sun on the left and a moon on the right. The active icon is in `foreground`, the other muted.
- A 26px round thumb in `thumb` slides under the active icon in 160ms.
- The thumb position comes from CSS (`dark:`), so it is right on first paint.
- Do not use `disableTransitionOnChange`: it would stop the thumb from sliding. Do not add colour transitions to page surfaces.
- Label for screen readers: "Switch between light and dark theme". Tooltip: "Toggle theme (D)" on an ink pill, with a small `D` key hint beside it on desktop.
- Lives at the foot of the sidebar and on the sign-in page.

## Formats

- `₦130,000,000` in detail, `₦130m` in summaries, at most one decimal (`₦47.6m`). Below one million, show the full figure.
- Weight in tonnes. Dates as `24 Dec 2026`.

## Never

Gradients (the one exception is the timeline's scroll fade, which is a mask on the content, not a colour), glow, emoji, decorative icons, greetings, stock photos, charts with no question behind them, colour without words. Blur only behind a scrim and on toasts, never on cards or page surfaces.
