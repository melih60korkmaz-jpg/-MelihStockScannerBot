import { plausibleAuthor } from '../metadata.ts';
import { fail, openDocument, post } from './document.ts';

const COVER_WIDTH = 240;

export async function cover(length: number) {
  try {
    const pdf = await openDocument(length);
    const page = await pdf.getPage(1);
    const viewport = page.getViewport({ scale: COVER_WIDTH / page.getViewport({ scale: 1 }).width });
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(viewport.width);
    // Aşırı uzun sayfalar kapak oranında kırpılır.
    canvas.height = Math.round(Math.min(viewport.height, COVER_WIDTH * 2));
    await page.render({ canvas, canvasContext: canvas.getContext('2d')!, viewport, background: '#ffffff' }).promise;
    const info: any = await pdf.getMetadata().then((m: any) => m.info, () => null);
    post({
      type: 'cover',
      pageCount: pdf.numPages,
      image: canvas.toDataURL('image/jpeg', 0.82).split(',')[1],
      author: plausibleAuthor(info?.Author),
    });
  } catch (error) {
    fail(error);
  }
}
