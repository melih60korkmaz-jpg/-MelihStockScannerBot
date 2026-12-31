declare module '*.wasm' {
  const bytes: Uint8Array;
  export default bytes;
}
declare module 'raf:pdf-worker' {
  const source: string;
  export default source;
}
declare module 'pdfjs-dist/legacy/build/pdf.mjs' {
  export * from 'pdfjs-dist';
}
