// WebView giriş noktası; scripts/build-pdf-engine.mjs bunu assets/pdfjs/engine.html'e paketler.
import { cover } from './cover.ts';
import { post, receiveData } from './document.ts';
import { readerCommands } from './reader.ts';

window.raf = { cover, data: receiveData, ...readerCommands };
post({ type: 'ready' });
