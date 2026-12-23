// 0.11 ships declarations but its exports map points only to dist/lib.js.
declare module 'tesseract-wasm' {
  export const OCRClient: typeof import('../node_modules/tesseract-wasm/dist/index').OCRClient;
}
