# Sanity Studio guide

Open Studio at `/studio`. The left sidebar follows the website top navigation, in the same English order. Open a folder to see what it edits on the site; the pane title also names the matching page.

After you publish, the public website refreshes within about 60 seconds. Wait one minute, then refresh. If you still see the old text, refresh once more.

---

## 1. Home

Website: home page (`/`).

- **Home page** — hero, collection shelf, timeline preview, Share Your Story call-to-action, research links, and the accessibility bar.

---

## 2. Interactive Timeline

Website: Interactive Timeline (`/timeline`).

- **Timeline events** — every spiral and linear timeline card. Sorted by **Display order** (earlier history first). Each row shows `Year · Title`, for example `1966 · 1966 Kwanzaa is Founded`.

### Add an event

1. Choose **Create** (or **Add item**).
2. Fill **Year or date** — short label such as `1966`, `1400s`, or `Ongoing`.
3. Set **Slug** once and leave it. The website uses it in anchors and imports.
4. Fill **Title** in English, Spanish, and Chinese.
5. Set **Display order** so the event sits in the right place (0 is first).
6. Write **Event introduction** when the event needs background that is not one person’s story.
7. Under **Photos and videos**, add any YouTube link (regular or Shorts) or a photo. Items appear in list order.
8. Under **Source links**, add optional citations.
9. Under **Participants in this event**, add each person in order:
   - **Story** — link their story document when it exists (the code becomes a link on the website).
   - **Participant code** — required when there is no story (for example DHNJ). The code stays plain text.
   - **Quote** — short italic line with the gold bar.
   - **Story for this event** — what they said about this moment only.
10. **Publish**. Portraits come from the linked story’s first photo; there is no separate portrait field on the event.

### Edit an event

Open the event from the list, change any field above, then publish. The spiral card and the linear timeline both read the same document.

### Order on the page

The website always shows:

1. Year · Title  
2. Event introduction  
3. Photos and videos  
4. Source links  
5. Participants (code, quote, story), one after another

---

## 3. Share Your Story

Website: Share Your Story form (`/share-your-story`).

- **Survey** — questionnaire title, introduction, questions, review note, and confirmation text. If this document is empty or unpublished, the site uses the built-in default questionnaire until you publish one here.

---

## 4. Participants

Website: Participants bookshelf and related pages (`/stories`).

- **Stories** — individual participant pages at `/stories/[code]` (for example `/stories/bmnj`).
- **Collections** — bookshelf volumes and each collection page at `/stories/[collection]`.
- **Collection page wording** — shared labels on every collection page (back link, eyebrow, title suffix).

### Open a story

In **Stories**, open the person, for example **BMNJ**.

Scroll to **Story sections**. Each row shows the life stage, then the section title, such as `Youth and Adolescence (-18) — Realizing the struggle...`.

### Add, reorder, or remove a section

- Choose **Add item** at the bottom of Story sections.
- Drag the handle on the left of a row to change its order. Within one life stage, the website keeps this order.
- Open a row and use its menu to remove that section.

Publish when the list looks right. Nothing appears on the website until you publish.

### Classify the section

Open the section and choose one **Life stage**:

- **Youth and Adolescence (-18)**
- **Adulthood (20-59)**
- **Older Adulthood (60+)**

### Write the titles

**Title** is the full line shown above that section on the story page. Write English, Spanish, and Chinese in their own fields. Leave a language blank when that translation is not ready.

**Short title** is optional. It is the label in the timeline. If you leave it blank, the website shortens the title to about eight words.

### Paste from Word

Open **Section text** and click the English field. Copy the paragraphs in Word and paste them there. Bold and italic are kept. Paste Spanish and Chinese into their own fields.

### Import a whole Word document

Use this only for a document laid out like the BMNJ file: an opening quotation, an overview paragraph, yellow group headings, and numbered stories.

From the project folder, preview first:

```bash
npx tsx scripts/import-story-docx.ts "source-documents/african-american/African American Stories/BMNJ6 Stories.docx" bmnj
```

Replace the file path and the code at the end (`bmnj`) for another person. Read the preview. When it is right, run the same command with `--write` at the end.

`--write` needs an Editor token in `.env.local` named `SANITY_API_WRITE_TOKEN`. It updates only the overview, the quotation on the large photo, and the story sections. Photos, collection, and the other fields stay as they are. The previous document is saved as `source-documents/backup-bmnj.json` (the code in the name matches the person).

Group headings in the Word file decide the life stage:

- “Stories of CP from childhood” and “Stories of CP from young adulthood” become Youth and Adolescence
- “Stories of CP from adulthood” becomes Adulthood
- “Stories of CP from later life” becomes Older Adulthood
- Any other group, including the opening civic-participation section, is left without a stage. Open that section in Studio and choose one before you publish.

The yellow “Elicitation Document” section is skipped. Notes that say `FOR BM TO CLARIFY` are removed. A timestamp such as `[unintelligible 00:37:08]` becomes `[…]`.

After a successful write, publish is already done. Refresh the story page. On the development site the new text is there on refresh. On the public site, allow about a minute.

---

## 5. Our Team

Website: Our Team (`/about`).

- **Team members** — people cards (name, role, photo, introduction, optional website link). Sorted by **Display order**.
- **Our Team page wording** — eyebrow and page title at the top of `/about`.

---

## 6. For Research

Website: For Research tabs under `/research`, in the same order as on the site.

- **Archive Overview & Access** — first tab (`/research`): who can use the archive, how to request access, contact.
- **Research Methodology** — second tab (`/research/methodology`): study overview sections (and any participants intro still stored here).
- **Research & Publications** — third tab (`/research/publications`):
  - **Page wording** — tab label, headings, dissertation block, download button.
  - **Publications** — individual citations in the list.

---

## What is not in the left sidebar

These older types stay in the schema for safety but are not shown in the menu, because the live site does not use them as editors expect:

- Site settings (top nav and site name come from the website code today)
- Generic Pages
- Story page wording (fields are unused)
- Story submissions (private intake records; create from the public form, not the menu)
