export function reasonPickerPosition(anchor, picker, viewport, mobile = false) {
  const margin = 12;
  const gap = 6;
  const leftEdge = viewport.left || 0;
  const topEdge = viewport.top || 0;
  const rightEdge = leftEdge + viewport.width;
  const bottomEdge = topEdge + viewport.height;
  const width = Math.min(picker.width, Math.max(0, viewport.width - margin * 2));
  const height = Math.min(picker.height, Math.max(0, viewport.height - margin * 2));
  if (mobile) return {
    left: leftEdge + (viewport.width - width) / 2,
    top: topEdge + (viewport.height - height) / 2
  };
  const left = Math.max(leftEdge + margin, Math.min(anchor.right - width, rightEdge - margin - width));
  const below = anchor.bottom + gap;
  const above = anchor.top - gap - height;
  const preferredTop = below + height <= bottomEdge - margin ? below : above >= topEdge + margin ? above : below;
  const top = Math.max(topEdge + margin, Math.min(preferredTop, bottomEdge - margin - height));
  return { left, top };
}
