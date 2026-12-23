# R13: How Athena works

Date: 2026-12-22 · Author: Claude · Feeds: [D-078](../DECISIONS.md) · Built in `shared/src/athena.ts`, `app/src/db/athena.ts` and `app/src/ui/Athena*.tsx`

Dan liked the quote section in Euly's Athena, but the rest was missing. He wants to write freely about books, characters and Substack articles. ChatGPT drew the pages; this note is how they work underneath.

## The parts

| Part | What it is | Can stand alone? |
|---|---|---|
| Source | A book or article: title, author, link, number of chapters, your place | Yes |
| Note | Free text, with an optional title, source, chapter and folder | Yes |
| Character | A name and free text, usually about a book | Yes |
| Quote | Words, who said them, an optional source and chapter, a section, a star | Yes |
| Folder | One level, for topics that cross books | |
| Section | A shelf for quotes. Ten come built in, from Dan's old list | |

**Links before folders.** An entry points to its book, and the book page gathers everything that does, so nobody files the same note twice. Obsidian users argue for the same order: links for relationships, folders kept few ([forum guide](https://forum.obsidian.md/t/folders-vs-linking-vs-tags-the-definitive-guide-extremely-short-read-this/78468)). That is experience, not research.

## How it fits the program

- **Storage and sync.** Everything is an ordinary record, so it works offline, syncs and exports like the rest of Entelechy ([R10](R10-data-model-1.0.md)). There is no new server code or database table.
- **Two devices.** The latest version of a note wins whole. Editing one note offline on both devices keeps the later edit on screen. The earlier text stays in the history and the export.
- **Notes save themselves** after a short pause in typing, and on leaving the page.
- **Reading time** is a Sanctuary session with the "Reading" activity, plus one record linking it to the book. Sanctuary, Cockpit and focus XP therefore count it with no special cases. Finishing asks which chapter you reached.
- **Cockpit** picks one quote at random each time it opens. Its credit links back to the quote.
- **Nexus** can propose saving a quote and Dan confirms. It must not finish or attribute a quote from memory.

## Privacy

Notes and characters can be personal. No Athena record is on the list of what Nexus may see. Links must be http or https, and Athena never fetches a page: an article's title is guessed from its address and can be edited.

## Left out for now

- **Real covers.** Covers are drawn from each book's ID instead ([D-080](../DECISIONS.md)). Open Library serves them free, limits ISBN lookups to 100 every five minutes for each address, bars bulk downloading and would like a link back ([covers API](https://openlibrary.org/dev/docs/api/covers)). It would fit, but each lookup tells another site what Dan reads, so it is his choice.
- **Formatting.** Plain text is the simplest thing to export and to edit on a phone.
- **Copying article text.** Athena keeps the link and Dan's notes, not the article.
- **Imports.** Euly's quotes would come in through a file Dan loads.

## What could go wrong

- **Unfiled notes pile up.** Search covers titles, notes and quotes, and "No folder" is always listed.
- **Every save of a long note keeps a full copy** in the history. With pauses in typing this is small for text, but it is the first thing to check if storage grows.
