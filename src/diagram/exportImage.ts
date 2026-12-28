import type { Point } from './chen';

interface Shape {
  center: Point;
  width: number;
  height: number;
}

// Room for lines and labels that reach past the outermost shapes.
const MARGIN = 60;
// Browsers refuse very large images, so big diagrams get fewer dots per unit.
const MAX_PIXELS = 8000;

/** The area that holds every shape, whatever part of it is on screen. */
export const frameOf = (shapes: Shape[], margin = MARGIN) => {
  const left = Math.min(...shapes.map((s) => s.center.x - s.width / 2)) - margin;
  const top = Math.min(...shapes.map((s) => s.center.y - s.height / 2)) - margin;
  const right = Math.max(...shapes.map((s) => s.center.x + s.width / 2)) + margin;
  const bottom = Math.max(...shapes.map((s) => s.center.y + s.height / 2)) + margin;
  return { x: left, y: top, width: Math.ceil(right - left), height: Math.ceil(bottom - top) };
};

/**
 * Text comes out a hair wider in the image than on screen, where each name's box fits
 * it exactly, and that is enough to cut "Name" to "Na...". So names that are whole on
 * screen may not be cut. Returns how to undo this.
 */
const keepNamesWhole = (viewport: HTMLElement) => {
  const whole = [...viewport.querySelectorAll<HTMLElement>('.truncate')].filter(
    (name) => name.scrollWidth <= name.clientWidth
  );
  whole.forEach((name) => (name.style.overflow = 'visible'));
  return () => whole.forEach((name) => (name.style.overflow = ''));
};

/**
 * Draws the whole diagram as a PNG or a one-page PDF. `viewport` is the layer
 * React Flow moves and zooms; the copy that is drawn ignores both.
 */
export const drawDiagram = async (
  viewport: HTMLElement,
  shapes: Shape[],
  format: 'png' | 'pdf'
): Promise<Blob> => {
  // Loaded only when needed, because most visits never download anything.
  const { toCanvas } = await import('html-to-image');
  const { x, y, width, height } = frameOf(shapes);

  const showAgain = keepNamesWhole(viewport);
  const canvas = await toCanvas(viewport, {
    width,
    height,
    pixelRatio: Math.min(2, MAX_PIXELS / Math.max(width, height)),
    backgroundColor: '#ffffff',
    style: {
      width: `${width}px`,
      height: `${height}px`,
      transform: `translate(${-x}px, ${-y}px)`,
    },
    // The dots for connecting are controls, not part of the diagram.
    filter: (node) => !node.classList?.contains('react-flow__handle'),
  }).finally(showAgain);

  if (format === 'png') {
    return new Promise((resolve, reject) =>
      canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('No image.'))))
    );
  }

  const { jsPDF } = await import('jspdf');
  const pdf = new jsPDF({
    format: 'a4',
    orientation: width > height ? 'landscape' : 'portrait',
    unit: 'pt',
  });
  const border = 30;
  const page = pdf.internal.pageSize;
  const roomX = page.getWidth() - 2 * border;
  const roomY = page.getHeight() - 2 * border;
  // Shrinks to fit the page, but small diagrams are not blown up.
  const scale = Math.min(roomX / width, roomY / height, 1);
  pdf.addImage(
    canvas,
    'PNG',
    border + (roomX - width * scale) / 2,
    border + (roomY - height * scale) / 2,
    width * scale,
    height * scale,
    undefined,
    'FAST'
  );
  return pdf.output('blob');
};
