// FigmaAssetExport - Plugin Code (runs in Figma sandbox)

figma.showUI(__html__, { width: 520, height: 640 });

// Ordered selection — preserves click order or spatial order depending on how items were selected
let orderedSelection = []; // array of SceneNode references

// Listen for messages from the UI
figma.ui.onmessage = async (msg) => {

  // Rename a single batch's layers in the Figma file
  if (msg.type === "rename-batch") {
    const batch = msg.batch; // { id, prefix, items }
    if (!batch.prefix) {
      figma.ui.postMessage({ type: "error", message: "Enter a prefix before renaming." });
      return;
    }

    const renamed = [];
    for (let i = 0; i < batch.items.length; i++) {
      const item = batch.items[i];
      const node = figma.getNodeById(item.id);
      if (!node) {
        figma.ui.postMessage({
          type: "export-error",
          nodeName: item.name,
          message: "Node no longer exists in the document.",
        });
        continue;
      }

      const seqNum = String(i + 1).padStart(2, "0");
      const cleanPrefix = sanitizeName(batch.prefix).replace(/-+$/, "");
      const newName = cleanPrefix + "-" + seqNum;
      const oldName = node.name;
      node.name = newName;

      renamed.push({
        id: node.id,
        oldName: oldName,
        newName: newName,
        type: node.type,
        width: Math.round(node.width),
        height: Math.round(node.height),
      });
    }

    figma.ui.postMessage({
      type: "rename-result",
      batchId: batch.id,
      renamed: renamed,
    });
  }

  // Export a single batch
  if (msg.type === "export-batch") {
    const batch = msg.batch; // { id, prefix, items }
    const exportSettings = msg.settings;
    const batchAssets = [];

    for (let i = 0; i < batch.items.length; i++) {
      const item = batch.items[i];
      const node = figma.getNodeById(item.id);
      if (!node) {
        figma.ui.postMessage({
          type: "export-error",
          nodeName: item.name,
          message: "Node no longer exists in the document.",
        });
        continue;
      }

      try {
        const bytes = await node.exportAsync({
          format: exportSettings.format,
          constraint: { type: "SCALE", value: exportSettings.scale },
        });

        const seqNum = String(i + 1).padStart(2, "0");
        const cleanPrefix = batch.prefix ? sanitizeName(batch.prefix).replace(/-+$/, "") : "";
        const exportName = cleanPrefix
          ? cleanPrefix + "-" + seqNum
          : sanitizeName(node.name);

        batchAssets.push({
          originalName: item.name,
          exportName: exportName,
          id: node.id,
          format: exportSettings.format,
          scale: exportSettings.scale,
          suffix: exportSettings.suffix,
          width: Math.round(node.width * exportSettings.scale),
          height: Math.round(node.height * exportSettings.scale),
          bytes: Array.from(bytes),
          batchId: batch.id,
          batchPrefix: batch.prefix,
        });
      } catch (err) {
        figma.ui.postMessage({
          type: "export-error",
          nodeName: node.name,
          message: err.message,
        });
      }
    }

    figma.ui.postMessage({
      type: "export-batch-result",
      batchId: batch.id,
      prefix: batch.prefix,
      assets: batchAssets,
    });
  }

  // Export all batches
  if (msg.type === "export-batches") {
    const batches = msg.batches;
    const exportSettings = msg.settings;
    const results = [];

    for (const batch of batches) {
      const batchAssets = [];
      for (let i = 0; i < batch.items.length; i++) {
        const item = batch.items[i];
        const node = figma.getNodeById(item.id);
        if (!node) {
          figma.ui.postMessage({
            type: "export-error",
            nodeName: item.name,
            message: "Node no longer exists in the document.",
          });
          continue;
        }

        try {
          const bytes = await node.exportAsync({
            format: exportSettings.format,
            constraint: { type: "SCALE", value: exportSettings.scale },
          });

          const seqNum = String(i + 1).padStart(2, "0");
          const cleanPrefix = batch.prefix ? sanitizeName(batch.prefix).replace(/-+$/, "") : "";
          const exportName = cleanPrefix
            ? cleanPrefix + "-" + seqNum
            : sanitizeName(node.name);

          batchAssets.push({
            originalName: item.name,
            exportName: exportName,
            id: node.id,
            format: exportSettings.format,
            scale: exportSettings.scale,
            suffix: exportSettings.suffix,
            width: Math.round(node.width * exportSettings.scale),
            height: Math.round(node.height * exportSettings.scale),
            bytes: Array.from(bytes),
            batchId: batch.id,
            batchPrefix: batch.prefix,
          });
        } catch (err) {
          figma.ui.postMessage({
            type: "export-error",
            nodeName: node.name,
            message: err.message,
          });
        }
      }
      results.push({ batchId: batch.id, prefix: batch.prefix, assets: batchAssets });
    }

    figma.ui.postMessage({ type: "export-result", batchResults: results });
  }

  if (msg.type === "get-selection") {
    const selection = figma.currentPage.selection;
    orderedSelection = Array.from(selection);
    sendSelectionInfo();
  }

  if (msg.type === "cancel") {
    figma.closePlugin();
  }
};

// Track selection changes with order awareness
figma.on("selectionchange", () => {
  const selection = figma.currentPage.selection;
  const currentIds = new Set(selection.map((n) => n.id));
  const previousIds = new Set(orderedSelection.map((n) => n.id));

  // Selection cleared — save batch from the ordered list
  if (selection.length === 0 && orderedSelection.length > 0) {
    const batchItems = orderedSelection.map(nodeToItem);
    const childrenMap = buildChildrenMap(orderedSelection);
    figma.ui.postMessage({ type: "save-batch", items: batchItems, childrenMap });
    orderedSelection = [];
    figma.ui.postMessage({ type: "selection-info", items: [], childrenMap: null });
    return;
  }

  // Remove any items that were deselected, preserving order of the rest
  orderedSelection = orderedSelection.filter((n) => currentIds.has(n.id));

  // Find newly added nodes (in current selection but not in previous ordered list)
  const newNodes = Array.from(selection).filter((n) => !previousIds.has(n.id));

  if (newNodes.length > 1) {
    // Multiple items added at once → drag selection → sort spatially: top-to-bottom, left-to-right
    sortSpatially(newNodes);
  }
  // Single item added → shift-click → just append (click order preserved)

  orderedSelection = orderedSelection.concat(newNodes);
  sendSelectionInfo();
});

// Sort nodes spatially: top-to-bottom rows, left-to-right within a row
function sortSpatially(nodes) {
  const withPos = nodes.map((n) => ({
    node: n,
    x: getAbsX(n),
    y: getAbsY(n),
    h: n.height,
  }));

  const heights = withPos.map((p) => p.h).sort((a, b) => a - b);
  const medianHeight = heights[Math.floor(heights.length / 2)] || 10;
  const rowThreshold = medianHeight * 0.5;

  withPos.sort((a, b) => {
    if (Math.abs(a.y - b.y) <= rowThreshold) {
      return a.x - b.x;
    }
    return a.y - b.y;
  });

  for (let i = 0; i < nodes.length; i++) {
    nodes[i] = withPos[i].node;
  }
}

function getAbsX(node) {
  if (node.absoluteBoundingBox) return node.absoluteBoundingBox.x;
  if (node.absoluteTransform) return node.absoluteTransform[0][2];
  return 0;
}

function getAbsY(node) {
  if (node.absoluteBoundingBox) return node.absoluteBoundingBox.y;
  if (node.absoluteTransform) return node.absoluteTransform[1][2];
  return 0;
}

function nodeToItem(node) {
  return {
    id: node.id,
    name: node.name,
    type: node.type,
    width: Math.round(node.width),
    height: Math.round(node.height),
  };
}

function sendSelectionInfo() {
  const items = orderedSelection.map(nodeToItem);
  const childrenMap = buildChildrenMap(orderedSelection);
  figma.ui.postMessage({ type: "selection-info", items, childrenMap });
}

function sanitizeName(name) {
  return name.replace(/[\/\\:*?"<>|]/g, "-").replace(/\s+/g, "-");
}

function hasChildren(node) {
  return "children" in node && node.children && node.children.length > 0;
}

// Quick-hack name normalization for similarity matching
function normalizeName(name) {
  return name
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ")
    .replace(/[\s_-]*\d+\s*$/, "")   // strip trailing numbers: "icon 1", "icon_02" → "icon"
    .replace(/\s*copy\s*\d*$/, "")    // strip Figma "Copy" suffix
    .trim();
}

// Scan children across selected groups, return structured metadata for splitting
function buildChildrenMap(orderedNodes) {
  const containerNodes = orderedNodes.filter((n) => hasChildren(n));
  if (containerNodes.length < 2) return null;

  const parentChildrenInfo = containerNodes.map((parent) => ({
    parentId: parent.id,
    parentName: parent.name,
    children: parent.children.map((child, index) => ({
      id: child.id,
      name: child.name,
      normalizedName: normalizeName(child.name),
      index: index,
      type: child.type,
      width: Math.round(child.width),
      height: Math.round(child.height),
    })),
  }));

  // Group children by normalized name across all parents
  const nameGroups = {};
  for (const pci of parentChildrenInfo) {
    for (const child of pci.children) {
      const key = child.normalizedName;
      if (!nameGroups[key]) {
        nameGroups[key] = {
          normalizedName: key,
          displayName: child.name,
          children: [],
        };
      }
      nameGroups[key].children.push({
        parentId: pci.parentId,
        parentName: pci.parentName,
        id: child.id,
        name: child.name,
        index: child.index,
        type: child.type,
        width: child.width,
        height: child.height,
      });
    }
  }

  // Group children by position index (fallback)
  const maxChildCount = Math.max(...parentChildrenInfo.map((p) => p.children.length));
  const indexGroups = [];
  for (let i = 0; i < maxChildCount; i++) {
    const group = [];
    for (const pci of parentChildrenInfo) {
      if (i < pci.children.length) {
        const child = pci.children[i];
        group.push({
          parentId: pci.parentId,
          parentName: pci.parentName,
          id: child.id,
          name: child.name,
          index: child.index,
          type: child.type,
          width: child.width,
          height: child.height,
        });
      }
    }
    indexGroups.push(group);
  }

  return {
    parentCount: containerNodes.length,
    totalParents: orderedNodes.length,
    nameGroups: nameGroups,
    indexGroups: indexGroups,
    hasNonContainers: containerNodes.length < orderedNodes.length,
  };
}
