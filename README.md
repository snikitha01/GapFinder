# GapFinder — Project Brief Review

GapFinder is a client-side web application that helps freelancers, independent developers, designers, and small agencies analyse informal or vague client project requests before scoping and quoting.

---

## Problem Being Solved

Clients rarely send complete, structured project specifications. Instead, they send short, informal messages filled with subjective adjectives (*"modern"*, *"simple"*, *"quickly"*) and critical omissions (budget, page count, deadlines, content responsibilities, approval authority). Scoping directly from these messages leads to misunderstandings, scope creep, and underquoting.

GapFinder turns raw client messages into a structured, verifiable review without inventing requirements.

---

## Core Principle

**Never invent information and present it as a confirmed client requirement.**

- Every **Confirmed** and **Unclear** finding is traceable to an exact quote and character span in the original message.
- Every **Missing** dimension is explicitly labelled **"To be confirmed"**.
- Analysis is deterministic and rule-based—no external AI APIs, no hallucinated scope, and no data leaves the browser.

---

## Features

1. **Deterministic Analysis Engine (`js/analyzer.js`)**
   - Detects project types, deliverables, explicit features, page counts, budgets, timelines, platforms, target context, and client responsibilities.
   - Flags vague or subjective phrases (`modern`, `simple`, `clean`, `attractive`, `quickly`, `affordable`, `user-friendly`, `later`, `soon`, `professional`, `ASAP`, etc.) and detects conflicting scope/timeline signals.
   - Checks 10 essential project dimensions and flags absent ones as Missing.

2. **Interactive Original Message Highlighter (`js/renderer.js`)**
   - Preserves the pasted message verbatim with safe HTML escaping.
   - Highlights Confirmed phrases in green and Unclear phrases in amber.
   - Clicking any highlight opens the Phrase Inspector with its classification, category, and explanation.

3. **Editable Findings Panel**
   - Separates findings into **Confirmed**, **Unclear**, and **Missing**.
   - Supports inline editing, reclassification (`Confirmed` / `Unclear` / `Missing`), deletion, and manual additions.
   - Automatically synchronizes changes to downstream outputs.

4. **Editable Structured Project Brief**
   - 11-field project brief populated strictly from supported findings; unconfirmed fields default to **"To be confirmed"**.
   - Direct inline editing and one-click **Copy Brief**.

5. **Interactive Deliverables Checklist**
   - Auto-generated from confirmed deliverables with working checkboxes, inline editing, custom item creation, deletion, and **Copy Checklist**.

6. **Prioritised Client Question Generator**
   - Maps Unclear and Missing findings to actionable client questions grouped by **High**, **Medium**, and **Low** priority.
   - Supports editing, reprioritising, deleting, adding custom questions, copying individual questions, and **Copy All Questions**.

---

## Technology Stack

- **HTML5** (Semantic markup & accessible controls)
- **CSS3** (Responsive grid/flex layout, CSS custom properties, editorial SaaS styling)
- **Vanilla JavaScript (ES6+)** (Zero external frameworks or build tools)
- **Browser Clipboard API** (with `document.execCommand('copy')` fallback)

---

## Architecture

```text
gapfinder/
├── index.html          # Workspace layout & 5-step navigation
├── css/
│   └── styles.css      # Editorial SaaS styling & responsive breakpoints
├── js/
│   ├── analyzer.js     # Deterministic rule-based parser & brief/checklist/question generators
│   ├── state.js        # Centralized state & downstream synchronization
│   ├── renderer.js     # Safe DOM rendering & interactive highlighter
│   └── app.js          # Event wiring, clipboard handling, and toast feedback
└── README.md
```

---

## How the Analysis Engine Works

1. **Pattern Matching:** Scans the raw message using modular rule sets for deferred assets, project types, features, specific details (pages, budgets, dates, technologies, audiences), and vague/ambiguous terms.
2. **Overlap Resolution:** Sorts candidate spans by start index and length, resolving overlaps so no text is duplicated or corrupted when rendering highlights.
3. **Conflict Detection:** Checks for combinations such as `"simple"` or `"affordable"` paired with complex functional requirements (e.g., e-commerce, authentication, booking).
4. **Missing Dimension Audit:** Evaluates presence across 10 core project dimensions (pages/screens, features, target audience, budget, timeline, content/assets, technology/platform, revision limits, approval authority, definition of completion).
5. **Output Synthesis:** Generates the 11-field brief, deliverables checklist, and prioritised client questions strictly from the classified findings.

---

## How to Run Locally

Because GapFinder has zero build steps and zero backend dependencies:

1. Clone or download the `gapfinder/` directory.
2. Open `index.html` directly in any modern browser, **or** serve it with any static file server (e.g. `npx serve .` or GitHub Pages).

---

## Testing Performed

Tested the deterministic analysis engine across five distinct client request profiles:
1. **Vague website request (Sample):** `"Build a modern website quickly for our local bakery with a contact form and mobile support. We will send the logo later."`
2. **Detailed website request:** Multi-page WordPress site with explicit deadline, budget, booking system, copy/photos, and revision limits.
3. **Very short incomplete request:** `"Need a website."`
4. **Multiple features and deadlines:** E-commerce Shopify store with authentication, payment gateway, search, newsletter, 6-week timeline, and budget.
5. **Conflicting / ambiguous request:** `"simple, affordable"` paired with e-commerce, custom dashboard, booking, multi-language support, `"ASAP"`, and `"etc."`.

All character-span highlight indices were verified to match exact substrings of the original input text.

---

## Known Limitations

- Rule-based matching relies on English keywords and common phrasing patterns; unusual idioms or domain-specific jargon may require manual addition or reclassification in the Findings panel.
- No persistent storage (`localStorage` is intentionally not used by default so each session starts clean; refreshing the page resets the workspace).

---

## Tools & AI Assistance Disclosure

Built with AI-assisted engineering (Antigravity / Gemini) for architecture, rule-based parser implementation, UI/UX styling, and verification. All analysis in the running application is 100% deterministic JavaScript with no AI API calls.
