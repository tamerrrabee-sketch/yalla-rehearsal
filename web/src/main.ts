// Yalla web entry (Phase 3, D-001: Vite + TypeScript).
// legacy/app.js is the extracted app (data in data/, screens in views/); later steps move code into typed modules.
// Styles: design tokens first, then the layers in their original cascade order (tools/split_web_css.mjs).
import './fonts';
import './styles/tokens.css';
import './styles/base.css';
import './styles/iterations.css';
import './styles/calm.css';
import './styles/lang-sheet.css';
import './styles/market.css';
import './styles/brand8.css';
import './styles/journey.css';
import './legacy/app.js';
