Self-hosted OCR runtime. User images are processed locally in a browser worker.
Worker and WebAssembly core: installed tesseract.js / tesseract.js-core (Apache-2.0).
English model: https://raw.githubusercontent.com/tesseract-ocr/tessdata_fast/87416418657359cb625c412a48b6e1d6d41c29bd/eng.traineddata
Model license: https://github.com/tesseract-ocr/tessdata_fast/blob/87416418657359cb625c412a48b6e1d6d41c29bd/LICENSE
Regenerate with: node scripts/setup-ocr.mjs
