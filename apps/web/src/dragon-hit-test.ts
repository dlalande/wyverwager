// Test the visible paint, including wings drawn outside the occupied cells.
const masks = new Map<string, ImageData>();

export function dragonAt(layer: HTMLElement, point: { column: number; row: number }, boardSize: number) {
  const images = [...layer.querySelectorAll<HTMLImageElement>("img[data-dragon]:not([data-summoning])")].reverse();
  for (const sprite of images) {
    const fraction = (value: string) => Number.parseFloat(value) * boardSize / 100;
    const dx = point.column - fraction(sprite.style.left);
    const dy = point.row - fraction(sprite.style.top);
    const angle = (Number.parseFloat(sprite.style.rotate) || 0) * Math.PI / 180;
    const x = dx * Math.cos(angle) + dy * Math.sin(angle);
    const y = dy * Math.cos(angle) - dx * Math.sin(angle);
    const u = (sprite.style.scale.startsWith("-1") ? -x : x) / fraction(sprite.style.width) + .5;
    const v = y / fraction(sprite.style.height) + .5;
    if (u < 0 || u >= 1 || v < 0 || v >= 1 || !sprite.complete || !sprite.naturalWidth) continue;
    let mask = masks.get(sprite.src);
    if (!mask) {
      const canvas = document.createElement("canvas");
      const scale = Math.min(1, 144 / Math.max(sprite.naturalWidth, sprite.naturalHeight));
      canvas.width = Math.max(1, Math.round(sprite.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(sprite.naturalHeight * scale));
      const ctx = canvas.getContext("2d", { willReadFrequently: true });
      if (!ctx) continue;
      ctx.drawImage(sprite, 0, 0, canvas.width, canvas.height);
      mask = ctx.getImageData(0, 0, canvas.width, canvas.height);
      masks.set(sprite.src, mask);
    }
    const offset = (Math.floor(v * mask.height) * mask.width + Math.floor(u * mask.width)) * 4;
    if (mask.data[offset + 3] >= 48) return sprite.dataset.dragon;
  }
}
