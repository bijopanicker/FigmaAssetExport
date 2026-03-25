# FigmaAssetExport

Figma plugin for batch selecting, renaming, and exporting assets.

## How it works

### 1. Select & Batch
- **Select layers** in Figma (shift-click or drag-select)
- **Click away** to deselect — your selection is saved as a batch
- Repeat to create multiple batches
- Shift-click preserves your click order; drag-select orders left-to-right, top-to-bottom

### 2. Rename
- Type a prefix or click a **preset chip** (text-, content-, hint-, etc.)
- Items are previewed as `prefix-1`, `prefix-2`, ...
- Click **Rename in Figma** to apply names to the actual layers
- Drag the **handle** on any item to reorder before renaming

### 3. Split by Children
- If you batch groups/components that have nested children, a **Split by Children** button appears
- Split **by name**: groups children with matching names across all parents into separate batches
- Split **by index**: groups by child position (1st child together, 2nd together, etc.)
- Each sub-batch gets a suggested prefix from the child name

### 4. Export
- Pick **format** (PNG, SVG, JPG, PDF), **scale** (1x-4x), and optional **suffix**
- **Export Batch** exports a single batch as a ZIP
- **Export All Batches** exports everything as one ZIP
- No manifest file — just your images

### 5. Ticker Bar
The bottom bar shows a live terminal-style log of what's happening — selections, batches, renames, exports.

## Keyboard shortcuts
- Standard Figma selection shortcuts work (Shift+click, Cmd/Ctrl+click)
- All plugin actions are button-driven

## Install
1. Open Figma Desktop
2. Plugins > Development > Import plugin from manifest...
3. Select `manifest.json` from this folder
