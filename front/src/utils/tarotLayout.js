// Geometry for the card fan and spread board; pure so the node test can check every width.

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

export function fanRows(width) {
  if (width >= 760) return 1;
  if (width >= 420) return 2;
  return 4;
}

/**
 * Lays `count` cards on one or more shallow arcs inside a container `width` px wide.
 * Returns card centre coordinates (px), rotation (deg) and the exposed width of each card.
 */
export function fanLayout(count = 22, width = 1000) {
  const rows = fanRows(width);
  // Balanced rows (22 → 6/6/5/5) so the last row is never a sparse stub.
  const rowSizes = Array.from({ length: rows }, (_, row) => Math.floor(count / rows) + (row < count % rows ? 1 : 0));
  const rowStarts = rowSizes.map((_, row) => rowSizes.slice(0, row).reduce((sum, size) => sum + size, 0));
  const divisor = rows === 1 ? 13 : rows === 2 ? 8.5 : 6.2;
  const cardWidth = Math.round(clamp(width / divisor, 44, 96));
  const cardHeight = Math.round(cardWidth * 1.5);
  const inset = Math.round(cardWidth * (rows === 1 ? .28 : .18));
  const usable = Math.max(0, width - cardWidth - inset * 2);
  const arcDepth = Math.round(cardHeight * (rows === 1 ? 0.3 : 0.16));
  const maxAngle = rows === 1 ? 24 : 14;
  const rowGap = Math.round(cardHeight * (rows === 1 ? 0 : 0.71));
  const items = [];
  let exposed = Infinity;
  for (let index = 0; index < count; index += 1) {
    const row = rowStarts.findLastIndex(start => index >= start);
    const column = index - rowStarts[row];
    const inRow = rowSizes[row];
    const t = inRow === 1 ? 0 : (column / (inRow - 1)) * 2 - 1;
    const step = inRow === 1 ? cardWidth : usable / (inRow - 1);
    exposed = Math.min(exposed, step);
    items.push({
      index,
      row,
      x: Math.round(inset + cardWidth / 2 + (inRow === 1 ? usable / 2 : column * step)),
      y: Math.round(row * rowGap + cardHeight / 2 + 16 + arcDepth * t * t),
      rotate: Number((t * maxAngle).toFixed(2)),
    });
  }
  const height = Math.round((rows - 1) * rowGap + cardHeight + arcDepth + 32);
  return { rows, cardWidth, cardHeight, height, exposed: Number.isFinite(exposed) ? exposed : cardWidth, items };
}

/** Follow the geometric row rather than wrapping from one edge of the fan to another. */
export function verticalNeighbor(layout, index, direction, picked) {
  const current = layout.items[index];
  if (!current || Math.abs(direction) !== 1) return null;
  for (let row = current.row + direction; row >= 0 && row < layout.rows; row += direction) {
    const candidates = layout.items.filter(item => item.row === row && !picked.has(item.index));
    if (candidates.length) {
      candidates.sort((a, b) => Math.abs(a.x - current.x) - Math.abs(b.x - current.x));
      return candidates[0].index;
    }
  }
  return null;
}

/**
 * A compact hand tracks pick order while the fan is visible. The revealed cards
 * keep their original position IDs and expand into a triangle or branching path.
 * Leave room between rows for two lines of Chinese labels, including orientation.
 */
export function spreadSlotLayout(spread, width, compact = false) {
  const count = spread.positions.length;
  const inset = 8;
  const single = count === 1;
  const branching = spread.id === "choice";
  const maxHandWidth = single ? 69 : branching ? 56 : 62;
  const capacity = Math.floor((width - 2 * inset - (count - 1) * 10) / count);
  const tableWidth = single ? Math.min(228, Math.round(width * .61))
    : Math.floor(Math.min(branching ? 110 : 168, (width - 56) / 3));
  const cardWidth = compact ? Math.min(maxHandWidth, capacity, tableWidth) : tableWidth;
  const cardHeight = Math.round(cardWidth * 1.5);
  const step = Math.min(cardWidth + 40, (width - cardWidth - 2 * inset) / Math.max(1, count - 1));
  const centerX = width / 2;
  const separation = Math.min(cardWidth * 1.52, (width - cardWidth) / 2 - inset);
  const rowStep = cardHeight + 46;
  const slots = spread.positions.map((position, order) => {
    let x = centerX, top = inset;
    if (compact) {
      x += step * (order - (count - 1) / 2);
    } else if (branching) {
      if (position.id === "now") top += Math.round(rowStep * 1.18);
      else {
        x += position.id.startsWith("optionB") ? separation : -separation;
        if (!position.id.endsWith("future")) top += rowStep;
      }
    } else if (!single) {
      if (position.id === "future") top += Math.round(cardHeight * .48);
      else x += position.id === "present" ? separation : -separation;
    }
    const left = Math.round(x - cardWidth / 2);
    return {
      order, id: position.id, label: position.label, left, top,
      centerX: left + cardWidth / 2, centerY: top + cardHeight / 2,
    };
  });
  const height = Math.max(...slots.map(slot => slot.top)) + cardHeight + inset;
  return { width, height, cardWidth, cardHeight, slots };
}
