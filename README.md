# Anna's project planner

A light project and ticket tracker. Projects contain sub-projects and tasks, tasks contain sub-tasks, and every item has its own dates, progress, people, #tags, notes, blockers and comments.

Open up to three views side by side: **Overview, Projects (tree), Tickets (table), Board (kanban), Gantt and Calendar**. One filter bar narrows every pane at once.

## Getting started

```bash
npm install
npm run dev      # opens http://localhost:5173
npm run build    # writes one self-contained dist/index.html
npm run preview  # serves the build
```

`dist/index.html` has everything inlined, so you can open it straight from disk, email it or host it anywhere static.

Don't want to install anything yet? `prebuilt/annas-project-planner.html` is a ready-made single file. Double-click it to open it.

## Where data is kept

- **Standalone (dev server, built file, any web host):** in the browser's `localStorage`. Use **Settings → Export JSON** to back up or move data, and **Import JSON file** to restore it.
- **Inside a Claude artifact** that declares the `db` capability: in the artifact's shared realtime store, so everyone with edit access sees the same data live.

To put it on a shared server for a team, swap `src/store.js` for your own back end. Everything else only calls `put()` and `del()` in `src/state.js`.

## Using it

| Action | How |
|---|---|
| New item | **New**, or press `N` (`Ctrl/⌘ K` also works). Type it all on one line: `Book flights #EPACC @Vicky due:20/12 !high` |
| Open another pane | The split button in the top bar, or `\` (up to three) |
| Change the active pane's view | Tabs in the top bar, or `1`–`6` |
| Resize panes | Drag the handle between them, or focus it and use ← → |
| Edit an item | Click it to open the details panel |
| Move between columns or days | Drag cards (press and hold on touch screens) |
| Reschedule in the Gantt | Drag a bar to move it, its edges to resize, or click an empty row to schedule |

## Filter syntax

Used by the filter bar and by board columns. Terms combine with AND.

| Term | Meaning |
|---|---|
| `#EPACC` | has the tag |
| `#"Vicky needs to look at this"` | tag with spaces |
| `#EPACC\|#Admin` | either tag |
| `-#Admin` | exclude (works with any term) |
| `@Vicky`, `@none` | assigned to Vicky / unassigned |
| `due<24/12/2026` | also `<=`, `>`, `>=`, `due:today`, `due:none`, and `start…` |
| dates | `24/12/2026`, `24/12`, `2026-12-24`, `today`, `tomorrow`, `+3d`, `-1w`, `+1m`, `eow`, `eom` |
| `status:doing` | `todo`, `doing`, `review`, `done` |
| `is:overdue` | also `is:open`, `is:done`, `is:blocked`, `is:unscheduled`, `is:unassigned` |
| `type:task` | `project`, `subproject`, `task`, `subtask` |
| `p:high` | `urgent`, `high`, `med`, `low` |
| `progress<50` | progress threshold |
| `in:"Cameroon"` | inside a parent whose title contains this |
| plain words | search titles and notes |

Example column: `#EPACC #"Vicky needs to look at this" due<24/12/2026`

A board column can also **set a status, add a tag or assign someone** when a card is dropped on it. Dropped cards also pick up any tags and people the column's filter asks for.

## Project layout

```
index.html            page shell
src/styles.css        all styles (light and dark)
src/main.js           entry point
src/util.js           helpers, constants, icons
src/state.js          data model, in-memory store, undo
src/store.js          persistence (localStorage or Claude artifact db)
src/query.js          filter language and parsing
src/ui.js             small renderers, modal, toast
src/panes.js          split panes and rendering
src/drawer.js         item details panel
src/interact.js       clicks, keys, drag and drop, dialogs
src/views/*.js        overview, projects, tickets, board, gantt, calendar
```

No framework: plain ES modules, so each view is a function that returns HTML for a pane.
# AnnasProjectManager
