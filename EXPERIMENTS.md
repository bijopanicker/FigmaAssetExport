# Experiments Log

## Select Same Name / Select Similar — REMOVED

**Goal:** Select an item in Figma, click a button in the plugin, and auto-select all other items on the page with the same (or similar) name.

**What was tried:**

1. **Pre-indexing on plugin load** (`build-name-index`)
   - On startup, ran `figma.currentPage.findAll()` to scan every node, built a `name → [nodes]` map, sent it to the UI.
   - Problem: **Froze the entire Figma UI** during indexing on large pages. The plugin sandbox runs on the main thread — no way to do this in the background.

2. **Live search with normalization** (`find-similar` with `normalizeName`)
   - On button click, ran `findAll` with `normalizeName()` (lowercase, strip trailing numbers, strip "Copy" suffix) on every node.
   - Problem: Running regex normalization per-node made `findAll` extremely slow. Same UI freeze issue.

3. **Live search with exact match** (`find-same-name`)
   - On button click, ran `findAll` with `Set.has(node.name)` — no normalization, O(1) lookup.
   - Problem: Still slow on very large pages because `findAll` visits every node regardless. Also, exact match was too strict for real-world Figma files where names have slight variations.

4. **Scoped search within parent frame**
   - Narrowed `findAll` to only the top-level frame containing the selected item.
   - Problem: Missed matches in other frames. Too narrow for the user's workflow.

**Root cause:** `figma.currentPage.findAll()` is synchronous and blocks the main thread. There is no async/worker alternative in the Figma plugin API. On pages with thousands of nodes, any full-page scan causes a noticeable freeze.

**What worked well:** The batch selection flow (shift-click / drag-select → deselect to batch) is a good way to collect items. The user liked being able to select things that are together in one go.

**Possible future approaches:**
- Figma REST API (outside the plugin) to pre-index, then pass results in
- Limit search to only direct children of a specific frame (user picks the frame)
- Use Figma's `findOne` in a chunked/paginated approach if the API ever supports async iteration
- A two-step flow: user navigates to a frame, then "Select all X in this frame" (scoped, fast)
