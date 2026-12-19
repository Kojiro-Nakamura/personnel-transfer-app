import { extractSimBaseline, formatSimEraYear } from './recruitmentSimulator.js';
import { APP_VERSION } from '../constants/version.js';

function sanitizeBaseForHtml(baseObj, includeNames) {
  return {
    baseYear: baseObj.baseYear,
    totalPlacedCount: baseObj.totalPlacedCount,
    nonTempCount: baseObj.nonTempCount,
    tempCount: baseObj.tempCount,
    ikudaiCount: baseObj.ikudaiCount,
    over65Count: baseObj.over65Count,
    excludedCount: baseObj.excludedCount,
    upperPosts: baseObj.upperPosts,
    leaderPosts: baseObj.leaderPosts,
    newHiresInBaseYear: baseObj.newHiresInBaseYear,
    activeStaff: (baseObj.activeStaff || []).map(s => {
      const item = {
        bFY: s.bFY,
        ageAtBase: s.ageAtBase,
        isTemp: Boolean(s.isTemp)
      };
      if (includeNames && s.name) {
        item.name = String(s.name);
      }
      return item;
    })
  };
}

function safeJsonForHtmlScript(data) {
  return JSON.stringify(data)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}

function escapeHtmlMeta(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function buildSimulatorStandaloneHtml({
  employees,
  departments,
  targetYear,
  planName = '基本案',
  currentFileName = '',
  includeNames = true,
  shareMemo = '',
  initialState
}) {
  const baseNext = extractSimBaseline({ employees, departments, targetYear, baseMode: 'next' });
  const baseCurrent = extractSimBaseline({ employees, departments, targetYear, baseMode: 'current' });

  const now = new Date();
  const savedAt = `${now.getFullYear()}/${String(now.getMonth() + 1).padStart(2, '0')}/${String(now.getDate()).padStart(2, '0')} ${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;

  const cleanInitialState = {
    baseMode: initialState.baseMode || 'next',
    activeTab: initialState.activeTab || 'trend',
    selectedHorizon: Number(initialState.selectedHorizon) || 15,
    strategy: initialState.strategy || 'level',
    tempMode: initialState.tempMode || 'replace_temp',
    startHeadcount: Number(initialState.startHeadcount) || Math.max(1, baseNext.totalPlacedCount || 1),
    goalYears: Number(initialState.goalYears) || 10,
    goalHeadcount: Number(initialState.goalHeadcount) || Math.max(1, baseNext.totalPlacedCount || 1),
    baseAnnualHire: Number(initialState.baseAnnualHire ?? 5),
    postGoalAnnualHire: Number(initialState.postGoalAnnualHire ?? 5),
    age60DropPct: Number(initialState.age60DropPct ?? 10),
    midAttritionPct: Number(initialState.midAttritionPct ?? 0.5),
    customHiresByYear: { ...(initialState.customHiresByYear || {}) },
    pyramidIdx: Number(initialState.pyramidIdx || 0),
    pyramidViewMode: initialState.pyramidViewMode || 'single',
    printScope: initialState.printScope || 'all',
    bindingMode: initialState.bindingMode || 'left',
    showNamesInTable: includeNames ? Boolean(initialState.showNamesInTable) : false,
    printIncludeNames: includeNames ? Boolean(initialState.printIncludeNames ?? true) : false
  };

  const payload = {
    appVersion: APP_VERSION,
    savedAt,
    targetYear: Number(targetYear) || 2027,
    planName: String(planName || '基本案'),
    currentFileName: String(currentFileName || ''),
    includeNames: Boolean(includeNames),
    shareMemo: String(shareMemo || '').trim(),
    bases: {
      next: sanitizeBaseForHtml(baseNext, includeNames),
      current: sanitizeBaseForHtml(baseCurrent, includeNames)
    },
    initialState: cleanInitialState
  };

  const docTitle = `採用計画シミュレーター_${formatSimEraYear(payload.targetYear)}_${payload.planName}`;

  return `<!DOCTYPE html>
<html lang="ja">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtmlMeta(docTitle)}</title>
  <style>
    *, *::before, *::after { box-sizing: border-box; }
    html, body {
      margin: 0;
      padding: 0;
      background: #f8fafc;
      color: #0f172a;
      font-family: "BIZ UDPGothic", "BIZ UDPゴシック", -apple-system, BlinkMacSystemFont, "Segoe UI", "Hiragino Kaku Gothic ProN", "Hiragino Sans", Meiryo, sans-serif;
      font-size: 13px;
      line-height: 1.45;
      -webkit-font-smoothing: antialiased;
    }
    .mono {
      font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace;
      font-variant-numeric: tabular-nums;
    }
    button, select, input {
      font-family: inherit;
    }
    .sim-shell {
      max-width: 1800px;
      margin: 0 auto;
      min-height: 100vh;
      display: flex;
      flex-direction: column;
    }
    .sim-header {
      background: #ffffff;
      border-bottom: 1px solid #cbd5e1;
      box-shadow: 0 1px 2px rgba(15, 23, 42, 0.05);
      padding: 10px 20px;
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      position: sticky;
      top: 0;
      z-index: 30;
    }
    .sim-header-left, .sim-header-right {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px;
    }
    .sim-title {
      font-size: 16px;
      font-weight: 700;
      color: #1e293b;
      margin: 0;
      display: inline-flex;
      align-items: center;
      gap: 7px;
    }
    .badge {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      font-size: 11.5px;
      font-weight: 700;
      padding: 2px 9px;
      border-radius: 999px;
    }
    .badge-plan { background: #e0f2fe; color: #075985; }
    .badge-share { background: #f1f5f9; color: #334155; border: 1px solid #cbd5e1; font-weight: 600; }
    .badge-anon { background: #fef3c7; color: #92400e; border: 1px solid #fde68a; }
    .badge-modified { background: #fff7ed; color: #c2410c; border: 1px solid #fdba74; }
    .badge-saved { background: #ecfdf5; color: #065f46; border: 1px solid #a7f3d0; }

    .ctrl-select, .ctrl-input {
      background: #ffffff;
      border: 1px solid #cbd5e1;
      border-radius: 6px;
      padding: 4px 8px;
      font-size: 12px;
      color: #1e293b;
    }
    .ctrl-input-num {
      width: 64px;
      text-align: right;
      font-weight: 700;
    }
    .print-toolbar {
      display: inline-flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 4px;
      background: #f1f5f9;
      border: 1px solid #cbd5e1;
      border-radius: 6px;
      padding: 2px;
    }
    .btn {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      border: 1px solid transparent;
      border-radius: 6px;
      padding: 5px 11px;
      font-size: 12px;
      font-weight: 700;
      cursor: pointer;
      transition: opacity 0.15s, background-color 0.15s;
      white-space: nowrap;
    }
    .btn:hover { opacity: 0.92; }
    .btn-dark { background: #1e293b; color: #ffffff; }
    .btn-blue { background: #0072B2; color: #ffffff; }
    .btn-teal { background: #0f766e; color: #ffffff; }
    .btn-amber { background: #d97706; color: #ffffff; }
    .btn-outline { background: #ffffff; color: #1e293b; border-color: #cbd5e1; font-weight: 600; }
    .btn-outline:hover { background: #f8fafc; }

    .sim-main {
      padding: 16px 20px 28px;
      display: flex;
      flex-direction: column;
      gap: 14px;
      flex: 1;
    }
    .share-banner {
      background: #ffffff;
      border: 1px solid #cbd5e1;
      border-left: 4px solid #0072B2;
      border-radius: 10px;
      padding: 10px 14px;
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      font-size: 12px;
    }
    .share-banner.is-modified {
      border-left-color: #d97706;
      background: #fffbeb;
    }
    .share-memo {
      margin-top: 4px;
      padding: 5px 9px;
      background: #f8fafc;
      border: 1px solid #e2e8f0;
      border-radius: 6px;
      color: #1e293b;
      font-weight: 600;
    }
    .kpi-grid {
      display: grid;
      grid-template-columns: repeat(4, minmax(0, 1fr));
      gap: 12px;
    }
    @media (max-width: 1024px) {
      .kpi-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    }
    @media (max-width: 560px) {
      .kpi-grid { grid-template-columns: 1fr; }
    }
    .kpi-card {
      background: #ffffff;
      border: 1px solid #cbd5e1;
      border-radius: 12px;
      padding: 12px 14px;
      box-shadow: 0 1px 2px rgba(15, 23, 42, 0.04);
    }
    .kpi-label { font-size: 12px; color: #64748b; }
    .kpi-value { font-size: 20px; font-weight: 700; margin-top: 2px; color: #0f172a; }
    .kpi-sub { display: block; font-size: 11.5px; font-weight: 400; color: #64748b; margin-top: 2px; font-family: inherit; }

    .card {
      background: #ffffff;
      border: 1px solid #e2e8f0;
      border-radius: 12px;
      box-shadow: 0 1px 2px rgba(15, 23, 42, 0.04);
    }
    .params-card {
      padding: 14px 16px;
      display: flex;
      flex-direction: column;
      gap: 12px;
    }
    .params-header {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      border-bottom: 1px solid #e2e8f0;
      padding-bottom: 8px;
      font-size: 12px;
      font-weight: 700;
    }
    .goal-bar {
      padding: 10px 12px;
      border-radius: 8px;
      background: #f1f5f9;
      border: 1px solid #e2e8f0;
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      font-size: 12px;
    }
    .goal-inputs {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 6px;
      font-weight: 700;
      color: #1e293b;
    }
    .params-grid {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 16px;
      font-size: 12px;
    }
    @media (max-width: 900px) {
      .params-grid { grid-template-columns: 1fr; }
    }
    .param-col {
      display: flex;
      flex-direction: column;
      gap: 10px;
    }
    .param-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
    }
    .param-label { color: #64748b; }
    .range-input {
      width: 100%;
      accent-color: #0072B2;
      cursor: pointer;
      margin: 4px 0 0;
    }
    .range-input:disabled, .ctrl-select:disabled {
      cursor: not-allowed;
    }
    .dimmed { opacity: 0.45; }

    .tabs-bar {
      display: flex;
      flex-wrap: wrap;
      gap: 4px;
      background: #f1f5f9;
      border-bottom: 1px solid #e2e8f0;
      padding: 0 12px;
      border-radius: 12px 12px 0 0;
    }
    .tab-btn {
      background: transparent;
      border: none;
      border-bottom: 2px solid transparent;
      padding: 10px 14px;
      font-size: 12px;
      color: #64748b;
      cursor: pointer;
      transition: color 0.15s, background-color 0.15s;
    }
    .tab-btn:hover { color: #1e293b; }
    .tab-btn.active {
      border-bottom-color: #0072B2;
      color: #0f172a;
      font-weight: 700;
      background: rgba(255, 255, 255, 0.65);
    }
    .tab-body { padding: 16px; }

    .chart-head {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 6px;
      font-size: 12px;
      margin-bottom: 6px;
    }
    .chart-legend {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 12px;
    }
    .legend-item {
      display: inline-flex;
      align-items: center;
      gap: 4px;
    }
    .scroll-x {
      width: 100%;
      overflow-x: auto;
    }
    .diag-box {
      padding: 10px 12px;
      border-radius: 6px;
      background: #f1f5f9;
      border: 1px solid #cbd5e1;
      font-size: 12px;
      color: #334155;
      line-height: 1.5;
    }
    .section-divider {
      border-top: 1px solid #cbd5e1;
      padding-top: 12px;
      margin-top: 14px;
    }
    .post-kpi-grid {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 12px;
      font-size: 12px;
      margin-bottom: 14px;
    }
    @media (max-width: 720px) {
      .post-kpi-grid { grid-template-columns: 1fr; }
    }
    .post-kpi-box {
      padding: 11px 12px;
      border-radius: 8px;
      background: #f1f5f9;
      border: 1px solid #cbd5e1;
    }
    .pyr-toolbar {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      padding: 6px 10px;
      border-radius: 8px;
      background: #f1f5f9;
      border: 1px solid #e2e8f0;
      font-size: 12px;
      margin-bottom: 8px;
    }
    .pyr-grid-3 {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 10px;
    }
    .pyr-grid-2 {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 10px;
    }
    @media (max-width: 900px) {
      .pyr-grid-3, .pyr-grid-2 { grid-template-columns: 1fr; }
    }
    .pyr-col-box {
      border: 1px solid #cbd5e1;
      border-radius: 6px;
      background: #ffffff;
      padding: 8px;
    }
    .pyr-single-box {
      border: 1px solid #cbd5e1;
      border-radius: 6px;
      background: #ffffff;
      padding: 10px;
      max-width: 920px;
      margin: 0 auto;
      width: 100%;
    }
    .sim-table-wrap {
      overflow-x: auto;
      border: 1px solid #cbd5e1;
      border-radius: 8px;
    }
    .sim-table {
      width: 100%;
      border-collapse: collapse;
      background: #ffffff;
      font-size: 12px;
    }
    .sim-table th {
      background: #f1f5f9;
      border-bottom: 1px solid #cbd5e1;
      color: #334155;
      padding: 8px;
      font-weight: 700;
      white-space: nowrap;
    }
    .sim-table td {
      border-bottom: 1px solid #e2e8f0;
      padding: 6px 8px;
    }
    .sim-table tr:hover { background: #f8fafc; }
    .sim-table tr.goal-row { background: rgba(224, 242, 254, 0.55); }
    .sim-table tr.goal-row:hover { background: rgba(186, 230, 253, 0.55); }
    .hire-cell-input {
      width: 62px;
      text-align: center;
      border-radius: 4px;
      border: 1px solid #cbd5e1;
      padding: 2px 6px;
      background: #ffffff;
      font-size: 12px;
    }
    .hire-cell-input.is-custom {
      border-color: #0072B2;
      font-weight: 700;
    }
    .sim-hover-group { cursor: pointer; }

    #sim-tooltip {
      position: fixed;
      pointer-events: none;
      z-index: 100;
      max-width: 340px;
      padding: 10px;
      border-radius: 8px;
      background: #ffffff;
      border: 1px solid #cbd5e1;
      box-shadow: 0 10px 25px rgba(15, 23, 42, 0.16);
      font-size: 12px;
      color: #1e293b;
      display: none;
    }

    /* Re-save modal inside standalone HTML */
    .modal-backdrop {
      position: fixed;
      inset: 0;
      background: rgba(15, 23, 42, 0.5);
      z-index: 120;
      display: none;
      align-items: center;
      justify-content: center;
      padding: 16px;
    }
    .modal-backdrop.open { display: flex; }
    .modal-card {
      background: #ffffff;
      border-radius: 12px;
      border-top: 4px solid #0f766e;
      width: 100%;
      max-width: 460px;
      padding: 20px;
      box-shadow: 0 20px 35px rgba(15, 23, 42, 0.25);
    }

    /* Print layout */
    .sim-print-block { display: none; }
    @media print {
      html, body {
        background: #ffffff !important;
        color: #0f172a !important;
        margin: 0 !important;
        padding: 0 !important;
        overflow: visible !important;
        -webkit-print-color-adjust: exact !important;
        print-color-adjust: exact !important;
      }
      .sim-no-print, #sim-tooltip, .modal-backdrop {
        display: none !important;
      }
      .sim-print-block {
        display: block !important;
      }
      .sim-shell, .sim-main {
        max-width: none !important;
        width: 100% !important;
        padding: 0 !important;
        margin: 0 !important;
        min-height: 0 !important;
      }
      .sim-avoid-break {
        break-inside: avoid;
        page-break-inside: avoid;
      }
      .sim-page-break {
        break-before: page;
        page-break-before: always;
      }
      .sim-plan-table {
        width: 100%;
        border-collapse: collapse;
        background: #ffffff;
        font-size: 9.5px !important;
        line-height: 1.3 !important;
      }
      .sim-plan-table thead {
        display: table-header-group !important;
      }
      .sim-plan-table tr {
        break-inside: avoid;
        page-break-inside: avoid;
      }
      .sim-plan-table th, .sim-plan-table td {
        padding: 3px 4.5px !important;
        border-bottom: 1px solid #e2e8f0;
      }
      .sim-plan-table th {
        background: #f1f5f9;
        border-bottom: 1px solid #94a3b8;
      }
    }
  </style>
  <style id="sim-page-margin-style"></style>
</head>
<body>
  <div id="sim-app"></div>
  <div id="sim-tooltip"></div>

  <div id="sim-resave-modal" class="modal-backdrop sim-no-print">
    <div class="modal-card">
      <div style="font-size:15px;font-weight:700;color:#0f172a;margin-bottom:12px;">現在の条件でHTMLファイルを保存</div>
      <div style="display:flex;flex-direction:column;gap:12px;font-size:12px;">
        <div>
          <label style="display:block;font-weight:700;color:#334155;margin-bottom:4px;">ファイル名（.htmlは自動付与）</label>
          <input id="resave-filename" type="text" class="ctrl-input" style="width:100%;" />
        </div>
        <div>
          <label style="display:block;font-weight:700;color:#334155;margin-bottom:4px;">共有メモ（任意）</label>
          <input id="resave-memo" type="text" class="ctrl-input" style="width:100%;" placeholder="例：年間採用数を6名に変更した比較案" />
        </div>
        <div id="resave-names-wrap">
          <label style="display:flex;align-items:center;gap:6px;cursor:pointer;color:#334155;">
            <input id="resave-include-names" type="checkbox" style="accent-color:#0f766e;" />
            <span>退職・役職定年対象者の氏名データを含める</span>
          </label>
        </div>
      </div>
      <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:16px;">
        <button type="button" id="resave-cancel" class="btn btn-outline">キャンセル</button>
        <button type="button" id="resave-confirm" class="btn btn-teal">HTMLを保存</button>
      </div>
    </div>
  </div>

  <script id="sim-payload" type="application/json">${safeJsonForHtmlScript(payload)}</script>
  <script>
  (function() {
    var CUD = {
      blue: '#0072B2',
      navy: '#005A9C',
      sky: '#56B4E9',
      skyLight: '#BAE6FD',
      vermilion: '#D55E00',
      vermilionStripe: '#FFAD75',
      vermilionText: '#C2410C',
      purple: '#CC79A7',
      purpleStripe: '#FCE7F3',
      purpleStroke: '#9D174D',
      purpleText: '#9D174D',
      yellow: '#F0C808',
      yellowStroke: '#8A6500',
      yellowText: '#926000',
      blueText: '#0066A6',
      refLine: '#0F172A',
      refHalo: '#FFFFFF'
    };

    var HALO_CARD = 'paint-order:stroke fill;stroke:#FFFFFF;stroke-width:3px;stroke-linejoin:round;';
    var HALO_DARK = 'paint-order:stroke fill;stroke:#003359;stroke-width:2.2px;stroke-linejoin:round;';
    var HALO_LIGHT = 'paint-order:stroke fill;stroke:#FFFFFF;stroke-width:2.6px;stroke-linejoin:round;';

    function esc(s) {
      return String(s == null ? '' : s)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
    }

    function clone(obj) {
      return JSON.parse(JSON.stringify(obj));
    }

    function formatSimEraYear(y) {
      var r = y - 2018;
      return r >= 1 ? y + '(R' + r + ')' : String(y);
    }

    function fmtCompactInt(v) {
      if (v < 0.05) return '0';
      return String(Math.round(v));
    }

    function svgSwatch(variant, uid) {
      var patId = 'sw-' + variant + '-' + uid;
      if (variant === 'vermilionStripe') {
        return '<svg width="13" height="13" viewBox="0 0 14 14" style="display:inline-block;vertical-align:middle;flex-shrink:0;"><defs><pattern id="' + patId + '" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="5" height="5" fill="' + CUD.vermilion + '"/><line x1="0" y1="0" x2="0" y2="5" stroke="' + CUD.vermilionStripe + '" stroke-width="2"/></pattern></defs><rect x="0.5" y="0.5" width="13" height="13" rx="2" fill="url(#' + patId + ')" stroke="#9A3412" stroke-width="1"/></svg>';
      }
      if (variant === 'purpleStripe') {
        return '<svg width="13" height="13" viewBox="0 0 14 14" style="display:inline-block;vertical-align:middle;flex-shrink:0;"><defs><pattern id="' + patId + '" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(-45)"><rect width="5" height="5" fill="' + CUD.purple + '"/><line x1="0" y1="0" x2="0" y2="5" stroke="' + CUD.purpleStripe + '" stroke-width="2"/></pattern></defs><rect x="0.5" y="0.5" width="13" height="13" rx="2" fill="url(#' + patId + ')" stroke="' + CUD.purpleStroke + '" stroke-width="1"/></svg>';
      }
      if (variant === 'skyStripe') {
        return '<svg width="13" height="13" viewBox="0 0 14 14" style="display:inline-block;vertical-align:middle;flex-shrink:0;"><defs><pattern id="' + patId + '" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="5" height="5" fill="' + CUD.sky + '"/><line x1="0" y1="0" x2="0" y2="5" stroke="' + CUD.skyLight + '" stroke-width="2"/></pattern></defs><rect x="0.5" y="0.5" width="13" height="13" rx="2" fill="url(#' + patId + ')" stroke="#0284C7" stroke-width="1"/></svg>';
      }
      var map = {
        yellow: { fill: CUD.yellow, stroke: CUD.yellowStroke },
        blue: { fill: CUD.blue, stroke: CUD.blue },
        navy: { fill: CUD.navy, stroke: CUD.navy },
        sky: { fill: CUD.sky, stroke: '#0284C7' }
      };
      var cfg = map[variant] || map.blue;
      return '<svg width="13" height="13" viewBox="0 0 14 14" style="display:inline-block;vertical-align:middle;flex-shrink:0;"><rect x="0.5" y="0.5" width="13" height="13" rx="2" fill="' + cfg.fill + '" stroke="' + cfg.stroke + '" stroke-width="1"/></svg>';
    }

    function runRecruitmentSimulation(opts) {
      var base = opts.base;
      var fallbackTotal = Math.max(1, base.totalPlacedCount || 1);
      var startHeadcount = Math.max(1, Number(opts.startHeadcount) || fallbackTotal);
      var goalYears = Math.max(1, Math.min(30, Number(opts.goalYears) || 10));
      var goalHeadcount = Math.max(1, Number(opts.goalHeadcount) || fallbackTotal);
      var horizon = Math.max(Number(opts.selectedHorizon) || 15, goalYears);
      var strategy = opts.strategy || 'level';
      var tempMode = strategy === 'replace' ? 'replace_temp' : (opts.tempMode || 'replace_temp');
      var baseAnnualHire = Number(opts.baseAnnualHire ?? 5);
      var postGoalAnnualHire = Number(opts.postGoalAnnualHire ?? 5);
      var age60DropRate = Number(opts.age60DropPct ?? 10) / 100;
      var midAttritionRate = Number(opts.midAttritionPct ?? 0.5) / 100;
      var customHiresByYear = opts.customHiresByYear || {};
      var hireAge = 22;

      function getYearTarget(step) {
        if (step <= 0) return startHeadcount;
        if (step >= goalYears) return goalHeadcount;
        return Math.round(startHeadcount + (goalHeadcount - startHeadcount) * (step / goalYears));
      }

      var cohorts = {};
      (base.activeStaff || []).forEach(function(s) {
        if (s.isTemp && tempMode === 'replace_temp') return;
        var effectiveBFY = s.bFY;
        if (s.isTemp && tempMode === 'keep_temp' && s.ageAtBase >= 65) {
          effectiveBFY = (base.baseYear - 1) - 35;
        }
        if (!cohorts[effectiveBFY]) cohorts[effectiveBFY] = { existing: 0, hired: 0, names: [] };
        cohorts[effectiveBFY].existing += 1;
        if (s.name) cohorts[effectiveBFY].names.push(s.name);
      });

      function applyYearlyReductions(cMap, y, step) {
        var retire65Count = 0;
        var retire65Names = [];
        var yakushoku60Count = 0;
        var yakushoku60Names = [];
        var loss60Total = 0;

        function deductInt(c, n) {
          var rem = n;
          var fromEx = Math.min(c.existing, rem);
          c.existing -= fromEx;
          rem -= fromEx;
          if (rem > 0) {
            c.hired = Math.max(0, c.hired - rem);
          }
        }

        Object.keys(cMap).forEach(function(bStr) {
          var bFY = Number(bStr);
          var age = (y - 1) - bFY;
          var c = cMap[bFY];
          var tot = c.existing + c.hired;
          if (tot <= 0) return;

          if (age >= 65) {
            retire65Count += tot;
            if (c.names.length > 0) {
              if (c.names.length > tot) {
                retire65Names.push(c.names.join('、') + '（うち既減員除く' + tot + '名）');
              } else {
                Array.prototype.push.apply(retire65Names, c.names);
              }
            }
            c.existing = 0;
            c.hired = 0;
            c.names = [];
          } else if (age === 60) {
            yakushoku60Count += tot;
            Array.prototype.push.apply(yakushoku60Names, c.names);
            var loss60 = Math.min(tot, Math.round(tot * age60DropRate));
            loss60Total += loss60;
            deductInt(c, loss60);
          }
        });

        var under60Entries = Object.entries(cMap)
          .map(function(entry) {
            return { bFY: Number(entry[0]), c: entry[1], tot: entry[1].existing + entry[1].hired };
          })
          .filter(function(x) { return (y - 1) - x.bFY < 60 && x.tot > 0; });

        var under60Pool = under60Entries.reduce(function(s, x) { return s + x.tot; }, 0);
        var lossMidTotal = Math.min(under60Pool, Math.round(under60Pool * midAttritionRate));

        if (lossMidTotal > 0 && under60Entries.length > 0) {
          var remMid = lossMidTotal;
          while (remMid > 0) {
            var avail = under60Entries.filter(function(x) { return (x.c.existing + x.c.hired) > 0; });
            if (avail.length === 0) break;
            avail.sort(function(a, b) {
              var diff = (b.c.existing + b.c.hired) - (a.c.existing + a.c.hired);
              if (diff !== 0) return diff;
              return ((a.bFY * 13 + step * 7) % 97) - ((b.bFY * 13 + step * 7) % 97);
            });
            for (var i = 0; i < avail.length && remMid > 0; i++) {
              deductInt(avail[i].c, 1);
              remMid--;
            }
          }
        }

        return {
          retire65Count: retire65Count,
          retire65Names: retire65Names,
          yakushoku60Count: yakushoku60Count,
          yakushoku60Names: yakushoku60Names,
          loss60Count: loss60Total,
          lossMidCount: lossMidTotal,
          attritionLoss: loss60Total + lossMidTotal
        };
      }

      var simZeroGoal = clone(cohorts);
      for (var s1 = 1; s1 <= goalYears; s1++) {
        applyYearlyReductions(simZeroGoal, base.baseYear + s1, s1);
      }
      var endZeroAtGoal = Object.values(simZeroGoal).reduce(function(s, c) { return s + c.existing + c.hired; }, 0);
      var retentionGoal = Math.max(0.85, 1 - midAttritionRate * (goalYears / 2));
      var neededHiresToGoal = Math.max(0, (goalHeadcount - endZeroAtGoal) / retentionGoal);
      var recommendedAnnualHire = neededHiresToGoal / goalYears;

      var postGoalRecommendedHire = recommendedAnnualHire;
      if (horizon > goalYears) {
        var simPost = clone(cohorts);
        var approxHire = Math.round(recommendedAnnualHire);
        for (var s2 = 1; s2 <= goalYears; s2++) {
          var y2 = base.baseYear + s2;
          applyYearlyReductions(simPost, y2, s2);
          var bFY2 = (y2 - 1) - hireAge;
          if (!simPost[bFY2]) simPost[bFY2] = { existing: 0, hired: 0, names: [] };
          simPost[bFY2].hired += approxHire;
        }
        var atGoalCount = Object.values(simPost).reduce(function(s, c) { return s + c.existing + c.hired; }, 0);
        for (var s3 = goalYears + 1; s3 <= horizon; s3++) {
          applyYearlyReductions(simPost, base.baseYear + s3, s3);
        }
        var endPostZero = Object.values(simPost).reduce(function(s, c) { return s + c.existing + c.hired; }, 0);
        var postDrop = Math.max(0, atGoalCount - endPostZero);
        var remYears = horizon - goalYears;
        var retentionPost = Math.max(0.85, 1 - midAttritionRate * (remYears / 2));
        postGoalRecommendedHire = (postDrop / retentionPost) / remYears;
      }

      function summarizeSnapshots(cMap, y) {
        var total = 0, under60 = 0, age60to64 = 0, age45to59 = 0, age35to44 = 0, under35 = 0;
        var ageBins = {};
        for (var a = 20; a <= 65; a++) ageBins[a] = { existing: 0, hired: 0 };

        Object.entries(cMap).forEach(function(entry) {
          var bFY = Number(entry[0]);
          var c = entry[1];
          var age = (y - 1) - bFY;
          var tot = c.existing + c.hired;
          if (tot <= 0) return;
          total += tot;
          if (age >= 60) {
            age60to64 += tot;
          } else {
            under60 += tot;
            if (age >= 45) age45to59 += tot;
            else if (age >= 35) age35to44 += tot;
            else under35 += tot;
          }
          var clampedAge = Math.max(20, Math.min(64, age));
          ageBins[clampedAge].existing += c.existing;
          ageBins[clampedAge].hired += c.hired;
        });
        return { total: total, under60: under60, age60to64: age60to64, age45to59: age45to59, age35to44: age35to44, under35: under35, ageBins: ageBins };
      }

      var yearly = [];
      var simCohorts = clone(cohorts);
      var snap0 = summarizeSnapshots(simCohorts, base.baseYear);
      var baseYakushokuStaff = (base.activeStaff || []).filter(function(s) { return !s.isTemp && s.ageAtBase === 60; });
      var baseYakushokuNames = baseYakushokuStaff.map(function(s) { return s.name; }).filter(Boolean);

      yearly.push(Object.assign({
        step: 0,
        year: base.baseYear,
        yearTarget: getYearTarget(0),
        prevTotal: snap0.total,
        placedTotalWithTemp: base.totalPlacedCount,
        tempShortageSlots: tempMode === 'replace_temp' ? base.tempCount : 0,
        retire65Count: 0,
        retire65Names: [],
        yakushoku60Count: baseYakushokuStaff.length,
        yakushoku60Names: baseYakushokuNames,
        loss60Count: 0,
        lossMidCount: 0,
        attritionLoss: 0,
        hires: base.newHiresInBaseYear,
        isBase: true,
        isGoalYear: false
      }, snap0));

      for (var step = 1; step <= horizon; step++) {
        var y = base.baseYear + step;
        var yearTarget = getYearTarget(step);
        var prevTotal = yearly[yearly.length - 1].total;
        var red = applyYearlyReductions(simCohorts, y, step);
        var preHireSnap = summarizeSnapshots(simCohorts, y);
        var plannedHire = 0;
        if (customHiresByYear[y] !== undefined) {
          plannedHire = Number(customHiresByYear[y]);
        } else if (strategy === 'level') {
          plannedHire = step <= goalYears ? Number(baseAnnualHire) : Number(postGoalAnnualHire);
        } else {
          plannedHire = Math.max(0, yearTarget - preHireSnap.total);
        }
        var newHireBFY = (y - 1) - hireAge;
        if (!simCohorts[newHireBFY]) simCohorts[newHireBFY] = { existing: 0, hired: 0, names: [] };
        simCohorts[newHireBFY].hired += plannedHire;

        var snap = summarizeSnapshots(simCohorts, y);
        yearly.push(Object.assign({
          step: step,
          year: y,
          yearTarget: yearTarget,
          prevTotal: prevTotal,
          placedTotalWithTemp: snap.total,
          tempShortageSlots: Math.max(0, yearTarget - snap.total),
          retire65Count: red.retire65Count,
          retire65Names: red.retire65Names,
          yakushoku60Count: red.yakushoku60Count,
          yakushoku60Names: red.yakushoku60Names,
          loss60Count: red.loss60Count,
          lossMidCount: red.lossMidCount,
          attritionLoss: red.attritionLoss,
          hires: plannedHire,
          isCustomHire: customHiresByYear[y] !== undefined,
          isBase: false,
          isGoalYear: step === goalYears
        }, snap));
      }

      return {
        base: base,
        horizon: horizon,
        strategy: strategy,
        tempMode: tempMode,
        startHeadcount: startHeadcount,
        goalYears: goalYears,
        goalHeadcount: goalHeadcount,
        recommendedAnnualHire: recommendedAnnualHire,
        postGoalRecommendedHire: postGoalRecommendedHire,
        yearly: yearly
      };
    }

    function exportCsv(sim, planName, includeNames) {
      var colName = sim.tempMode === 'replace_temp' ? '正職員在籍数(育代含)' : '在籍総数(臨任・育代含)';
      var diffColName = sim.strategy === 'replace' ? '目標比過不足(臨任なし)' : '目標比過不足(マイナスは要臨任数)';
      var headers = [
        '年度', '前年度末人員', '65歳定年退職等', '60歳役職定年', '時短・中途減見込',
        '計画採用数(正職員)', colName, 'うち59歳以下', 'うち60-64歳', '年度目標人員', diffColName
      ];
      if (includeNames) {
        headers.push('65歳定年退職等対象者', '60歳役職定年対象者');
      }
      function csvCell(val) {
        var str = String(val == null ? '' : val);
        if (/^[=@\\t\\r]/.test(str) || (/^[+-]/.test(str) && str.length > 1 && !/^[+-]\\d+(\\.\\d+)?$/.test(str))) {
          str = "'" + str;
        }
        return '"' + str.replace(/"/g, '""') + '"';
      }
      var lines = [headers.join(',')];
      sim.yearly.forEach(function(r) {
        var diff = Math.round(r.total) - r.yearTarget;
        var row = [
          formatSimEraYear(r.year) + (r.isGoalYear ? '(目標年)' : ''),
          r.isBase ? '' : Math.round(r.prevTotal),
          r.isBase ? '' : r.retire65Count,
          r.yakushoku60Count,
          r.isBase ? '' : Math.round(r.attritionLoss),
          r.hires,
          Math.round(r.total),
          Math.round(r.under60),
          Math.round(r.age60to64),
          r.yearTarget,
          diff
        ];
        if (includeNames) {
          row.push(csvCell(r.retire65Names.join('・')), csvCell(r.yakushoku60Names.join('・')));
        }
        lines.push(row.join(','));
      });
      var bom = new Uint8Array([0xEF, 0xBB, 0xBF]);
      var blob = new Blob([bom, lines.join('\\r\\n')], { type: 'text/csv;charset=utf-8;' });
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = url;
      a.download = '採用計画シミュレーション_' + sim.base.baseYear + '基準' + (planName ? '_' + planName : '') + '.csv';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    }

    var payloadEl = document.getElementById('sim-payload');
    var PAYLOAD = JSON.parse(payloadEl.textContent);
    var state = clone(PAYLOAD.initialState);
    var playTimer = null;

    function getBase() {
      return PAYLOAD.bases[state.baseMode] || PAYLOAD.bases.next;
    }

    function isModifiedFromSaved() {
      var init = PAYLOAD.initialState;
      var keys = [
        'baseMode', 'selectedHorizon', 'strategy', 'tempMode',
        'startHeadcount', 'goalYears', 'goalHeadcount',
        'baseAnnualHire', 'postGoalAnnualHire', 'age60DropPct', 'midAttritionPct'
      ];
      for (var i = 0; i < keys.length; i++) {
        var k = keys[i];
        if (state[k] !== init[k]) return true;
      }
      var cA = state.customHiresByYear || {};
      var cB = init.customHiresByYear || {};
      var kA = Object.keys(cA);
      var kB = Object.keys(cB);
      if (kA.length !== kB.length) return true;
      for (var j = 0; j < kA.length; j++) {
        if (Number(cA[kA[j]]) !== Number(cB[kA[j]])) return true;
      }
      return false;
    }

    function updatePageMarginCss() {
      var styleEl = document.getElementById('sim-page-margin-style');
      if (!styleEl) return;
      if (state.bindingMode === 'duplex') {
        styleEl.textContent = '@page { size: A4 portrait; margin: 10mm 10mm 10mm 22mm; } @page :right { margin: 10mm 10mm 10mm 22mm; } @page :left { margin: 10mm 22mm 10mm 10mm; }';
      } else if (state.bindingMode === 'top') {
        styleEl.textContent = '@page { size: A4 portrait; margin: 24mm 12mm 10mm 12mm; }';
      } else {
        styleEl.textContent = '@page { size: A4 portrait; margin: 10mm 10mm 10mm 22mm; }';
      }
    }

    function computeSim() {
      return runRecruitmentSimulation({
        base: getBase(),
        startHeadcount: state.startHeadcount,
        goalYears: state.goalYears,
        goalHeadcount: state.goalHeadcount,
        selectedHorizon: state.selectedHorizon,
        strategy: state.strategy,
        tempMode: state.tempMode,
        baseAnnualHire: state.baseAnnualHire,
        postGoalAnnualHire: state.postGoalAnnualHire,
        age60DropPct: state.age60DropPct,
        midAttritionPct: state.midAttritionPct,
        customHiresByYear: state.customHiresByYear
      });
    }

    function renderKpiHtml(sim, isPrint) {
      var base = sim.base;
      var futureYears = sim.yearly.slice(1);
      var sumRetire = futureYears.reduce(function(s, r) { return s + r.retire65Count; }, 0);
      var maxRetireRow = futureYears.reduce(function(m, r) { return r.retire65Count > m.retire65Count ? r : m; }, futureYears[0] || { year: base.baseYear + 1, retire65Count: 0 });
      var sumYakushoku = futureYears.reduce(function(s, r) { return s + r.yakushoku60Count; }, 0);
      var goalYearNum = base.baseYear + sim.goalYears;
      var lowH = Math.floor(sim.recommendedAnnualHire);
      var highH = Math.ceil(sim.recommendedAnnualHire);
      var isReplaceTemp = sim.tempMode === 'replace_temp';

      if (isPrint) {
        return '<div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;margin-bottom:10px;" class="sim-avoid-break">' +
          '<div style="background:#fff;border:1px solid #cbd5e1;border-radius:6px;padding:6px 10px;">' +
            '<div style="font-size:10px;color:#475569;">' + esc(formatSimEraYear(base.baseYear)) + ' 正規在籍人員（臨任・育代含）</div>' +
            '<div class="mono" style="font-size:14px;font-weight:700;color:#0f172a;">' + base.totalPlacedCount + '名 <span style="font-size:9.5px;font-weight:400;color:#475569;font-family:sans-serif;">実正規(育代' + base.ikudaiCount + '含) ' + base.nonTempCount + '名＋臨任' + base.tempCount + '名 ※他除外' + base.excludedCount + '名除く</span></div>' +
          '</div>' +
          '<div style="background:#fff;border:1px solid #cbd5e1;border-radius:6px;padding:6px 10px;">' +
            '<div style="font-size:10px;color:#475569;">今後' + sim.horizon + '年間の65歳定年退職等</div>' +
            '<div class="mono" style="font-size:14px;font-weight:700;color:' + CUD.vermilionText + ';">計 ' + sumRetire + '名 <span style="font-size:9.5px;font-weight:400;color:#475569;font-family:sans-serif;">年平均 ' + (sumRetire / sim.horizon).toFixed(1) + '名（最大 ' + esc(formatSimEraYear(maxRetireRow.year)) + ' ' + maxRetireRow.retire65Count + '名）</span></div>' +
          '</div>' +
          '<div style="background:#fff;border:1px solid #cbd5e1;border-radius:6px;padding:6px 10px;">' +
            '<div style="font-size:10px;color:#475569;">今後' + sim.horizon + '年間の60歳役職定年</div>' +
            '<div class="mono" style="font-size:14px;font-weight:700;color:' + CUD.yellowText + ';">計 ' + sumYakushoku + '名 <span style="font-size:9.5px;font-weight:400;color:#475569;font-family:sans-serif;">年平均 ' + (sumYakushoku / sim.horizon).toFixed(1) + '名が役職ポストから離脱</span></div>' +
          '</div>' +
          '<div style="background:#fff;border:1px solid #cbd5e1;border-radius:6px;padding:6px 10px;">' +
            '<div style="font-size:10px;color:#475569;">' + sim.goalYears + '年後(R' + (goalYearNum - 2018) + ') ' + sim.goalHeadcount + '名達成の理論平準化採用数</div>' +
            '<div class="mono" style="font-size:14px;font-weight:700;color:' + CUD.blueText + ';">' + sim.recommendedAnnualHire.toFixed(1) + '名/年 <span style="font-size:9.5px;font-weight:400;color:#475569;font-family:sans-serif;">目安: ' + (lowH === highH ? lowH : lowH + '〜' + highH) + '名/年' + (sim.horizon > sim.goalYears ? ' ／ 到達後維持: 約' + sim.postGoalRecommendedHire.toFixed(1) + '名/年' : (isReplaceTemp && base.tempCount > 0 ? '（現臨任' + base.tempCount + '名の正職員化含）' : '')) + '</span></div>' +
          '</div>' +
        '</div>';
      }

      return '<div class="kpi-grid">' +
        '<div class="kpi-card"><div class="kpi-label">' + esc(formatSimEraYear(base.baseYear)) + ' 正規在籍人員（臨任・育代含）</div><div class="kpi-value mono">' + base.totalPlacedCount + '名<span class="kpi-sub">実正規(育代' + base.ikudaiCount + '含) ' + base.nonTempCount + '名＋臨任' + base.tempCount + '名 ※他除外' + base.excludedCount + '名除く</span></div></div>' +
        '<div class="kpi-card"><div class="kpi-label">今後' + sim.horizon + '年間の65歳定年退職等</div><div class="kpi-value mono" style="color:' + CUD.vermilionText + ';">計 ' + sumRetire + '名<span class="kpi-sub">年平均 ' + (sumRetire / sim.horizon).toFixed(1) + '名（最大 ' + esc(formatSimEraYear(maxRetireRow.year)) + ' ' + maxRetireRow.retire65Count + '名）</span></div></div>' +
        '<div class="kpi-card"><div class="kpi-label">今後' + sim.horizon + '年間の60歳役職定年</div><div class="kpi-value mono" style="color:' + CUD.yellowText + ';">計 ' + sumYakushoku + '名<span class="kpi-sub">年平均 ' + (sumYakushoku / sim.horizon).toFixed(1) + '名が役職ポストから離脱</span></div></div>' +
        '<div class="kpi-card"><div class="kpi-label">' + sim.goalYears + '年後(R' + (goalYearNum - 2018) + ') ' + sim.goalHeadcount + '名達成の理論平準化採用数</div><div class="kpi-value mono" style="color:' + CUD.blueText + ';">' + sim.recommendedAnnualHire.toFixed(1) + '名/年<span class="kpi-sub">目安: ' + (lowH === highH ? lowH : lowH + '〜' + highH) + '名/年' + (sim.horizon > sim.goalYears ? ' ／ 到達後維持: 約' + sim.postGoalRecommendedHire.toFixed(1) + '名/年' : (isReplaceTemp && base.tempCount > 0 ? '（現臨任' + base.tempCount + '名の正職員化含）' : '')) + '</span></div></div>' +
      '</div>';
    }

    function renderTrendSectionHtml(sim, idSuffix, isPrint) {
      var base = sim.base;
      var isReplaceTemp = sim.tempMode === 'replace_temp';
      var rows = sim.yearly.slice(1);
      var W = isPrint ? Math.max(668, rows.length * 36 + 60) : Math.max(760, rows.length * 60 + 74);
      var H = isPrint ? 222 : 246;
      var padL = isPrint ? 36 : 44;
      var padR = isPrint ? 14 : 20;
      var padT = isPrint ? 25 : 28;
      var padB = isPrint ? 29 : 34;
      var plotW = W - padL - padR;
      var plotH = H - padT - padB;
      var maxVal = Math.max.apply(null, [10].concat(rows.map(function(r) {
        return Math.max(r.retire65Count + Math.round(r.attritionLoss || 0), r.yakushoku60Count, r.hires);
      }))) + 3;
      var stepW = plotW / Math.max(1, rows.length);
      var barW = isPrint ? Math.min(12.5, Math.max(7.2, (stepW - 7) / 3)) : Math.min(15, Math.max(10.5, (stepW - 14) / 3));
      var barGap = barW * 1.12;
      var barNumFont = isPrint && stepW < 34 ? '8.8' : isPrint ? '9.6' : '10.5';
      var segNumFont = isPrint && stepW < 34 ? '7.8' : isPrint ? '8.4' : '9.0';
      var barPatId = 'sim-bar-verm-' + idSuffix;
      var attPatId = 'sim-bar-purp-' + idSuffix;

      var gridSvg = '';
      for (var g = 0; g <= 4; g++) {
        var gVal = Math.round((maxVal / 4) * g);
        var gy = padT + plotH - (gVal / maxVal) * plotH;
        gridSvg += '<line x1="' + padL + '" y1="' + gy + '" x2="' + (W - padR) + '" y2="' + gy + '" stroke="#cbd5e1" stroke-dasharray="3,3"/>' +
          '<text x="' + (padL - 5) + '" y="' + (gy + 4) + '" text-anchor="end" font-size="' + (isPrint ? '10' : '11') + '" fill="#64748b">' + gVal + '</text>';
      }

      var barsSvg = rows.map(function(r, i) {
        var cx = padL + stepW * (i + 0.5);
        var cxRet = cx - barGap;
        var cxYak = cx;
        var cxHir = cx + barGap;
        var retCount = r.retire65Count;
        var attCount = Math.round(r.attritionLoss || 0);
        var totOutCount = retCount + attCount;
        var loss60Count = r.loss60Count || 0;
        var lossMidCount = r.lossMidCount || 0;

        var yBase = padT + plotH;
        var hRet = (retCount / maxVal) * plotH;
        var hAtt = (attCount / maxVal) * plotH;
        var hTotOut = hRet + hAtt;
        var hYak = (r.yakushoku60Count / maxVal) * plotH;
        var hHir = (r.hires / maxVal) * plotH;
        var yTopRet = yBase - hRet;
        var yTopOut = yBase - hTotOut;
        var yTopYak = yBase - hYak;
        var yTopHir = yBase - hHir;
        var shortEra = 'R' + (r.year - 2018);

        var hasBothOut = retCount > 0 && attCount > 0;
        var retInnerY = hRet >= 10 ? yTopRet + hRet / 2 + 3.0 : yBase - 1.8;
        var attInnerY = Math.min(yTopOut + hAtt / 2 + 2.8, retInnerY - (isPrint ? 8.6 : 9.4));
        var totOutTopY = hasBothOut ? Math.min(yTopOut - 3.5, attInnerY - (isPrint ? 8.8 : 9.6)) : yTopOut - 3.5;

        var tipAttr = '';
        if (!isPrint) {
          var tipHtml = '<div style="display:flex;flex-direction:column;gap:3px;">' +
            '<div style="font-weight:700;color:#0f172a;">' + esc(formatSimEraYear(r.year)) + '年度' + (r.isGoalYear ? '（★目標到達年）' : '') + '</div>' +
            '<div>退職・離職等 合計: <b style="color:#0f172a;">' + totOutCount + '名</b></div>' +
            '<div style="padding-left:8px;border-left:2px solid #e2e8f0;display:flex;flex-direction:column;gap:2px;">' +
              '<div>65歳定年退職等: <b style="color:' + CUD.vermilionText + ';">' + retCount + '名</b></div>' +
              (PAYLOAD.includeNames && r.retire65Names.length > 0
                ? '<div style="color:#64748b;">退職対象: ' + esc(r.retire65Names.slice(0, 12).join('、')) + (r.retire65Names.length > 12 ? ' ほか' : '') + '</div>'
                : '') +
              '<div>離職者数(時短・中途): <b style="color:' + CUD.purpleText + ';">' + attCount + '名</b></div>' +
              '<div style="font-size:11px;color:#64748b;">内訳: 60歳離職・時短 ' + loss60Count + '名 ／ 59歳以下中途 ' + lossMidCount + '名</div>' +
            '</div>' +
            '<div>60歳役職定年: <b style="color:' + CUD.yellowText + ';">' + r.yakushoku60Count + '名</b></div>' +
            (PAYLOAD.includeNames && r.yakushoku60Names.length > 0
              ? '<div style="color:#64748b;">役職定年: ' + esc(r.yakushoku60Names.slice(0, 12).join('、')) + (r.yakushoku60Names.length > 12 ? ' ほか' : '') + '</div>'
              : '') +
            '<div>計画採用数(正職員): <b style="color:' + CUD.blueText + ';">' + r.hires + '名</b></div>' +
            (sim.strategy === 'replace' && r.step === 1 && base.tempCount > 0
              ? '<div style="color:' + CUD.blueText + ';">※現臨任' + base.tempCount + '名分の正職員化を含む</div>'
              : '') +
          '</div>';
          tipAttr = ' class="sim-hover-group" data-tip="' + esc(tipHtml) + '"';
        }

        var outLabelsSvg = '';
        if (hasBothOut) {
          outLabelsSvg =
            '<text x="' + cxRet + '" y="' + retInnerY + '" text-anchor="middle" font-size="' + segNumFont + '" class="mono" font-weight="700" fill="' + CUD.vermilionText + '" style="pointer-events:none;' + HALO_CARD + '">' + retCount + '</text>' +
            '<text x="' + cxRet + '" y="' + attInnerY + '" text-anchor="middle" font-size="' + segNumFont + '" class="mono" font-weight="700" fill="' + CUD.purpleText + '" style="pointer-events:none;' + HALO_CARD + '">' + attCount + '</text>' +
            '<text x="' + cxRet + '" y="' + totOutTopY + '" text-anchor="middle" font-size="' + barNumFont + '" class="mono" font-weight="700" fill="#0f172a" style="pointer-events:none;' + HALO_CARD + '">' + totOutCount + '</text>';
        } else if (attCount > 0) {
          outLabelsSvg = '<text x="' + cxRet + '" y="' + totOutTopY + '" text-anchor="middle" font-size="' + barNumFont + '" class="mono" font-weight="700" fill="' + CUD.purpleText + '" style="pointer-events:none;' + HALO_CARD + '">' + attCount + '</text>';
        } else {
          outLabelsSvg = '<text x="' + cxRet + '" y="' + totOutTopY + '" text-anchor="middle" font-size="' + barNumFont + '" class="mono" font-weight="' + (retCount > 0 ? '700' : '400') + '" fill="' + (retCount > 0 ? CUD.vermilionText : '#64748b') + '" style="pointer-events:none;' + HALO_CARD + '">' + retCount + '</text>';
        }

        return '<g' + tipAttr + '>' +
          '<rect x="' + (cx - stepW / 2) + '" y="' + (padT - 16) + '" width="' + stepW + '" height="' + (plotH + 16) + '" fill="transparent"/>' +
          (retCount > 0 ? '<rect x="' + (cxRet - barW / 2) + '" y="' + yTopRet + '" width="' + barW + '" height="' + hRet + '" rx="' + (attCount > 0 ? '0.8' : '1.5') + '" fill="url(#' + barPatId + ')" stroke="' + CUD.vermilion + '" stroke-width="0.8"/>' : '') +
          (attCount > 0 ? '<rect x="' + (cxRet - barW / 2) + '" y="' + yTopOut + '" width="' + barW + '" height="' + hAtt + '" rx="1.2" fill="url(#' + attPatId + ')" stroke="' + CUD.purpleStroke + '" stroke-width="0.85"/>' : '') +
          '<rect x="' + (cxYak - barW / 2) + '" y="' + yTopYak + '" width="' + barW + '" height="' + hYak + '" rx="1.5" fill="' + CUD.yellow + '" stroke="' + CUD.yellowStroke + '" stroke-width="0.9"/>' +
          '<rect x="' + (cxHir - barW / 2) + '" y="' + yTopHir + '" width="' + barW + '" height="' + hHir + '" rx="1.5" fill="' + CUD.blue + '"/>' +
          outLabelsSvg +
          '<text x="' + cxYak + '" y="' + (yTopYak - 3.5) + '" text-anchor="middle" font-size="' + barNumFont + '" class="mono" font-weight="' + (r.yakushoku60Count > 0 ? '700' : '400') + '" fill="' + (r.yakushoku60Count > 0 ? CUD.yellowText : '#64748b') + '" style="pointer-events:none;' + HALO_CARD + '">' + r.yakushoku60Count + '</text>' +
          '<text x="' + cxHir + '" y="' + (yTopHir - 3.5) + '" text-anchor="middle" font-size="' + barNumFont + '" class="mono" font-weight="' + (r.hires > 0 ? '700' : '400') + '" fill="' + (r.hires > 0 ? CUD.blueText : '#64748b') + '" style="pointer-events:none;' + HALO_CARD + '">' + r.hires + '</text>' +
          '<text x="' + cx + '" y="' + (H - 9) + '" text-anchor="middle" font-size="' + (isPrint ? '10' : '11') + '" font-weight="' + (r.isGoalYear ? '700' : '400') + '" fill="' + (r.isGoalYear ? CUD.blueText : '#64748b') + '">' + shortEra + (r.isGoalYear ? '★' : '') + '</text>' +
        '</g>';
      }).join('');

      var allRows = sim.yearly;
      var LW = isPrint ? Math.max(668, allRows.length * 34 + 68) : Math.max(760, allRows.length * 52 + 86);
      var LH = isPrint ? 254 : 282;
      var lPadL = isPrint ? 42 : 50;
      var lPadR = isPrint ? 18 : 26;
      var lPadT = isPrint ? 24 : 28;
      var lPadB = isPrint ? 58 : 64;
      var lPlotW = LW - lPadL - lPadR;
      var lPlotH = LH - lPadT - lPadB;
      var plotBottom = lPadT + lPlotH;
      var yearLabelY = plotBottom + (isPrint ? 16 : 18);
      var hireStripY = plotBottom + (isPrint ? 22 : 25);
      var hireStripH = isPrint ? 22 : 24;
      var compactHireLabel = isPrint && allRows.length > 17;

      var vals = [];
      allRows.forEach(function(r) { vals.push(r.total, r.under60, r.yearTarget, base.totalPlacedCount); });
      var rawMin = Math.min.apply(null, vals);
      var rawMax = Math.max.apply(null, vals);
      var span = Math.max(20, rawMax - rawMin);
      var minY = Math.max(0, Math.floor((rawMin - span * 0.24) / 5) * 5);
      var maxY = Math.ceil((rawMax + span * 0.22) / 5) * 5 || 100;
      function yScale(v) { return lPadT + lPlotH - ((v - minY) / Math.max(1, maxY - minY)) * lPlotH; }
      function xScale(i) { return lPadL + (i / Math.max(1, allRows.length - 1)) * lPlotW; }

      var ptsTarget = allRows.map(function(r, i) { return xScale(i) + ',' + yScale(r.yearTarget); }).join(' ');
      var ptsTotal = allRows.map(function(r, i) { return xScale(i) + ',' + yScale(r.total); }).join(' ');
      var ptsUnder60 = allRows.map(function(r, i) { return xScale(i) + ',' + yScale(r.under60); }).join(' ');
      var goalIdx = Math.min(allRows.length - 1, sim.goalYears);
      var goalX = xScale(goalIdx);

      var lineGridSvg = '';
      for (var lg = 0; lg <= 4; lg++) {
        var lVal = Math.round(minY + ((maxY - minY) / 4) * lg);
        var ly = yScale(lVal);
        lineGridSvg += '<line x1="' + lPadL + '" y1="' + ly + '" x2="' + (LW - lPadR) + '" y2="' + ly + '" stroke="#cbd5e1" stroke-dasharray="3,3"/>' +
          '<text x="' + (lPadL - 6) + '" y="' + (ly + 4) + '" text-anchor="end" font-size="' + (isPrint ? '10' : '11') + '" fill="#64748b">' + lVal + '</text>';
      }

      var linePtsSvg = allRows.map(function(r, i) {
        var x = xScale(i);
        var yTot = yScale(r.total);
        var yU60 = yScale(r.under60);
        var totNum = Math.round(r.total);
        var u60Num = Math.round(r.under60);
        var shortEra = 'R' + (r.year - 2018);
        var dSize = isPrint ? 4.2 : 4.6;
        var diamondPts = x + ',' + (yU60 - dSize) + ' ' + (x + dSize) + ',' + yU60 + ' ' + x + ',' + (yU60 + dSize) + ' ' + (x - dSize) + ',' + yU60;
        var diff = totNum - r.yearTarget;

        var tipAttr = '';
        if (!isPrint) {
          var lTip = '<div style="display:flex;flex-direction:column;gap:3px;">' +
            '<div style="font-weight:700;color:#0f172a;">' + esc(formatSimEraYear(r.year)) + '年度当初' + (r.isGoalYear ? '（★目標到達年）' : '') + '</div>' +
            (r.isBase && isReplaceTemp && base.tempCount > 0 ? '<div style="color:' + CUD.yellowText + ';">基準配置総数(臨任' + base.tempCount + '名含): <b>' + base.totalPlacedCount + '名</b></div>' : '') +
            (!r.isBase && diff < 0 && sim.strategy === 'level' && isReplaceTemp ? '<div style="color:' + CUD.vermilionText + ';">段階目標比 不足残: <b>' + Math.abs(diff) + '名</b></div>' : '') +
            '<div>計画採用数(正職員): <b style="color:' + CUD.blueText + ';">' + r.hires + '名</b></div>' +
            '<div>年度目標: <b>' + r.yearTarget + '名</b></div>' +
            '<div>● ' + (isReplaceTemp ? '正職員数(育代含)' : '在籍総数') + ': <b style="color:' + CUD.blueText + ';">' + totNum + '名</b> (目標比 ' + (diff >= 0 ? '+' + diff : diff) + '名)</div>' +
            '<div>◆ 59歳以下(現役担い手): <b style="color:' + CUD.vermilionText + ';">' + u60Num + '名</b></div>' +
            '<div>60-64歳(役職定年層): <b>' + Math.round(r.age60to64) + '名</b></div>' +
          '</div>';
          tipAttr = ' class="sim-hover-group" data-tip="' + esc(lTip) + '"';
        }

        return '<g' + tipAttr + '>' +
          '<circle cx="' + x + '" cy="' + yTot + '" r="' + (r.isGoalYear ? '4.8' : '3.9') + '" fill="' + CUD.blue + '" stroke="#ffffff" stroke-width="1.1"/>' +
          '<polygon points="' + diamondPts + '" fill="' + CUD.vermilion + '" stroke="#ffffff" stroke-width="1"/>' +
          '<text x="' + x + '" y="' + (yTot - 7) + '" text-anchor="middle" font-size="' + (isPrint ? '9.6' : '10.5') + '" class="mono" font-weight="700" fill="' + CUD.blueText + '" style="pointer-events:none;' + HALO_CARD + '">' + totNum + '</text>' +
          '<text x="' + x + '" y="' + (yU60 + 14) + '" text-anchor="middle" font-size="' + (isPrint ? '9.6' : '10.5') + '" class="mono" font-weight="700" fill="' + CUD.vermilionText + '" style="pointer-events:none;' + HALO_CARD + '">' + u60Num + '</text>' +
          '<text x="' + x + '" y="' + yearLabelY + '" text-anchor="middle" font-size="' + (isPrint ? '10' : '11') + '" font-weight="' + (r.isGoalYear ? '700' : '400') + '" fill="' + (r.isGoalYear ? CUD.blueText : '#64748b') + '">' + shortEra + (r.isGoalYear ? '★' : '') + '</text>' +
          '<text x="' + x + '" y="' + (hireStripY + 15) + '" text-anchor="middle" font-size="' + (isPrint ? '9.5' : '10.5') + '" class="mono" font-weight="' + (r.hires > 0 ? '700' : '400') + '" fill="' + (r.hires > 0 ? CUD.blueText : '#64748b') + '">' + (compactHireLabel ? r.hires : r.hires + '名') + '</text>' +
          (!isPrint ? '<rect x="' + (x - 20) + '" y="' + (lPadT - 16) + '" width="40" height="' + (lPlotH + 66) + '" fill="transparent"/>' : '') +
        '</g>';
      }).join('');

      var minUnder60Row = allRows.reduce(function(m, r) { return r.under60 < m.under60 ? r : m; }, allRows[0]);
      var peak60Row = allRows.reduce(function(m, r) { return r.age60to64 > m.age60to64 ? r : m; }, allRows[0]);
      var goalRow = allRows[goalIdx];
      var goalDiff = Math.round(goalRow.total) - sim.goalHeadcount;
      var endRow = allRows[allRows.length - 1];
      var endDiff = Math.round(endRow.total) - endRow.yearTarget;
      var y1 = rows[0] || { year: base.baseYear + 1, hires: 0 };
      var maxHireRow = rows.reduce(function(m, r) { return r.hires > m.hires ? r : m; }, y1);
      var minHireRow = rows.reduce(function(m, r) { return r.hires < m.hires ? r : m; }, y1);

      var diagHtml = sim.strategy === 'replace'
        ? '<div style="font-weight:700;color:#0f172a;">💡 診断ポイント（単年度欠員補充：現状' + sim.startHeadcount + '名 → ' + sim.goalYears + '年後' + sim.goalHeadcount + '名）</div>' +
          '<div>・段階目標ライン（現状' + sim.startHeadcount + '名 → <b>' + esc(formatSimEraYear(goalRow.year)) + '年度に' + sim.goalHeadcount + '名</b>）に沿って、臨任を使わず毎年必要数全員を正職員で採用します（初年度採用: <b>' + y1.hires + '名</b> ／ 期間中最小 <b>' + minHireRow.hires + '名［' + esc(formatSimEraYear(minHireRow.year)) + '］</b> 〜 最大 <b>' + maxHireRow.hires + '名［' + esc(formatSimEraYear(maxHireRow.year)) + '］</b>）。</div>' +
          '<div>・60〜64歳（役職定年層）は <b>' + esc(formatSimEraYear(peak60Row.year)) + '年度</b> に最大 <b>' + Math.round(peak60Row.age60to64) + '名</b>、59歳以下現役層は <b>' + esc(formatSimEraYear(minUnder60Row.year)) + '年度に最小 ' + Math.round(minUnder60Row.under60) + '名</b> となります。</div>'
        : '<div style="font-weight:700;color:#0f172a;">💡 診断ポイント（平準化採用：現状' + sim.startHeadcount + '名 → ' + sim.goalYears + '年後' + sim.goalHeadcount + '名）</div>' +
          '<div>・目標年である <b>' + sim.goalYears + '年後（' + esc(formatSimEraYear(goalRow.year)) + '年度★）</b> 時点の正職員数は <b>' + Math.round(goalRow.total) + '名</b>（目標' + sim.goalHeadcount + '名に対し <b>' + (goalDiff >= 0 ? '+' + goalDiff : goalDiff) + '名</b>）、最終年度（' + esc(formatSimEraYear(endRow.year)) + '）は <b>' + Math.round(endRow.total) + '名</b>（目標比 ' + (endDiff >= 0 ? '+' + endDiff : endDiff) + '名）です。</div>' +
          '<div>・60〜64歳（役職定年層）は <b>' + esc(formatSimEraYear(peak60Row.year)) + '年度</b> に最大 <b>' + Math.round(peak60Row.age60to64) + '名</b> に達し、59歳以下の現役担い手層は <b>' + esc(formatSimEraYear(minUnder60Row.year)) + '年度に最小 ' + Math.round(minUnder60Row.under60) + '名</b> となります。</div>';

      return '<div>' +
        '<div class="sim-avoid-break">' +
          '<div class="chart-head" style="font-size:' + (isPrint ? '10.5px' : '12px') + ';">' +
            '<div style="font-weight:700;color:#1e293b;">①-1 年度別イベント人数（65歳定年退職等・離職者数・60歳役職定年・正職員採用数）</div>' +
            '<div class="chart-legend" style="gap:' + (isPrint ? '10px' : '12px') + ';">' +
              '<span class="legend-item">' + svgSwatch('vermilionStripe', idSuffix + '1') + '65歳定年退職等（斜線）</span>' +
              '<span class="legend-item">' + svgSwatch('purpleStripe', idSuffix + '2') + '離職者数［時短・中途］（積上）</span>' +
              '<span class="legend-item">' + svgSwatch('yellow', idSuffix + '3') + '60歳役職定年（黄）</span>' +
              '<span class="legend-item">' + svgSwatch('blue', idSuffix + '4') + '計画採用数（青）</span>' +
            '</div>' +
          '</div>' +
          '<div class="' + (isPrint ? '' : 'scroll-x') + '">' +
            '<svg viewBox="0 0 ' + W + ' ' + H + '" style="' + (isPrint ? 'width:100%;height:auto;display:block;' : 'width:100%;min-width:' + W + 'px;max-height:256px;') + '">' +
              '<defs>' +
                '<pattern id="' + barPatId + '" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="6" height="6" fill="' + CUD.vermilion + '"/><line x1="0" y1="0" x2="0" y2="6" stroke="' + CUD.vermilionStripe + '" stroke-width="2.2"/></pattern>' +
                '<pattern id="' + attPatId + '" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(-45)"><rect width="6" height="6" fill="' + CUD.purple + '"/><line x1="0" y1="0" x2="0" y2="6" stroke="' + CUD.purpleStripe + '" stroke-width="2.2"/></pattern>' +
              '</defs>' +
              gridSvg + barsSvg +
            '</svg>' +
          '</div>' +
        '</div>' +
        '<div class="section-divider sim-avoid-break">' +
          '<div class="chart-head" style="font-size:' + (isPrint ? '10.5px' : '12px') + ';">' +
            '<div style="font-weight:700;color:#1e293b;">①-2 正職員充足数（育代含）と「59歳以下・現役役職担い手層」の推移</div>' +
            '<div class="chart-legend">' +
              '<span class="legend-item"><svg width="18" height="12" viewBox="0 0 20 12"><line x1="1" y1="6" x2="19" y2="6" stroke="' + CUD.blue + '" stroke-width="2.4"/><circle cx="10" cy="6" r="3.5" fill="' + CUD.blue + '"/></svg>' + (isReplaceTemp ? '正職員数（育代含・臨任除）' : '在籍総数（臨・育含）') + '</span>' +
              '<span class="legend-item"><svg width="18" height="12" viewBox="0 0 20 12"><line x1="1" y1="6" x2="19" y2="6" stroke="' + CUD.vermilion + '" stroke-width="2.2" stroke-dasharray="3,2"/><polygon points="10,2 14,6 10,10 6,6" fill="' + CUD.vermilion + '"/></svg>59歳以下（担い手層）</span>' +
              '<span class="legend-item"><svg width="16" height="12" viewBox="0 0 18 12"><line x1="1" y1="6" x2="17" y2="6" stroke="#64748b" stroke-width="2" stroke-dasharray="4,3"/></svg>' + (sim.startHeadcount === sim.goalHeadcount ? '目標（' + sim.goalHeadcount + '名維持）' : '段階目標（' + sim.startHeadcount + '→' + sim.goalYears + '年後' + sim.goalHeadcount + '名）') + '</span>' +
            '</div>' +
          '</div>' +
          '<div class="' + (isPrint ? '' : 'scroll-x') + '">' +
            '<svg viewBox="0 0 ' + LW + ' ' + LH + '" style="' + (isPrint ? 'width:100%;height:auto;display:block;' : 'width:100%;min-width:' + LW + 'px;max-height:292px;') + '">' +
              lineGridSvg +
              '<rect x="2" y="' + hireStripY + '" width="' + (LW - 4) + '" height="' + hireStripH + '" rx="3.5" fill="#f1f5f9" stroke="#cbd5e1" stroke-width="1"/>' +
              '<text x="' + (lPadL - 5) + '" y="' + (hireStripY + 15) + '" text-anchor="end" font-size="9.5" font-weight="700" fill="' + CUD.blueText + '">' + (compactHireLabel ? '採用' : '採用数') + '</text>' +
              '<line x1="' + goalX + '" y1="' + (lPadT - 8) + '" x2="' + goalX + '" y2="' + plotBottom + '" stroke="#cbd5e1" stroke-width="1.4" stroke-dasharray="3,3"/>' +
              '<polyline fill="none" stroke="#64748b" stroke-width="1.8" stroke-dasharray="6,4" points="' + ptsTarget + '"/>' +
              '<polyline fill="none" stroke="' + CUD.blue + '" stroke-width="2.6" points="' + ptsTotal + '"/>' +
              '<polyline fill="none" stroke="' + CUD.vermilion + '" stroke-width="2.3" stroke-dasharray="5,3" points="' + ptsUnder60 + '"/>' +
              (isReplaceTemp && base.tempCount > 0 ? '<circle cx="' + xScale(0) + '" cy="' + yScale(base.totalPlacedCount) + '" r="5" fill="none" stroke="' + CUD.yellowStroke + '" stroke-width="2"/>' : '') +
              linePtsSvg +
            '</svg>' +
          '</div>' +
          '<div class="diag-box sim-avoid-break" style="margin-top:8px;' + (isPrint ? 'font-size:10px;padding:6px 10px;' : '') + '">' + diagHtml + '</div>' +
        '</div>' +
      '</div>';
    }

    function renderPostsSectionHtml(sim, idSuffix, isPrint) {
      var base = sim.base;
      var leaderPosts = Math.max(1, base.leaderPosts || 1);
      var ratios = sim.yearly.map(function(r) { return { year: r.year, ratio: r.age45to59 / leaderPosts }; });
      var minRatioObj = ratios.reduce(function(m, x) { return x.ratio < m.ratio ? x : m; }, ratios[0]);

      var rows = sim.yearly;
      var W = isPrint ? Math.max(668, rows.length * 34 + 84) : Math.max(760, rows.length * 50 + 96);
      var H = isPrint ? 232 : 286;
      var padL = isPrint ? 36 : 42;
      var padR = isPrint ? 50 : 54;
      var padT = isPrint ? 23 : 26;
      var padB = isPrint ? 28 : 34;
      var plotW = W - padL - padR;
      var plotH = H - padT - padB;
      var maxVal = Math.max.apply(null, rows.map(function(r) { return r.total; }).concat([leaderPosts * 1.4, 20])) * 1.12;
      function yScale(v) { return padT + plotH - (v / maxVal) * plotH; }
      var stepW = plotW / Math.max(1, rows.length);
      var barW = isPrint ? Math.min(20, Math.max(11, stepW * 0.55)) : Math.min(25, Math.max(15, stepW * 0.54));
      var leaderY = yScale(base.leaderPosts);
      var postPatId = 'sim-post-verm-' + idSuffix;

      var gridSvg = '';
      for (var g = 0; g <= 4; g++) {
        var val = Math.round((maxVal / 4) * g);
        var y = yScale(val);
        gridSvg += '<line x1="' + padL + '" y1="' + y + '" x2="' + (W - padR) + '" y2="' + y + '" stroke="#cbd5e1" stroke-dasharray="3,3"/>' +
          '<text x="' + (padL - 5) + '" y="' + (y + 4) + '" text-anchor="end" font-size="10" fill="#64748b">' + val + '</text>';
      }

      var colsSvg = rows.map(function(r, i) {
        var cx = padL + stepW * (i + 0.5);
        var segs = [
          { key: '45-59', val: r.age45to59, fill: CUD.navy, stroke: '#ffffff', txtFill: '#FFFFFF', halo: HALO_DARK },
          { key: '35-44', val: r.age35to44, fill: CUD.sky, stroke: '#ffffff', txtFill: '#0F172A', halo: HALO_LIGHT },
          { key: 'u35', val: r.under35, fill: CUD.yellow, stroke: '#ffffff', txtFill: '#0F172A', halo: HALO_LIGHT },
          { key: '60-64', val: r.age60to64, fill: 'url(#' + postPatId + ')', stroke: CUD.vermilion, txtFill: '#0F172A', halo: HALO_LIGHT }
        ];
        var acc = 0;
        var prevCenterY = null;
        var topBarY = yScale(0);
        var rectEls = '';
        var labelEls = '';

        segs.forEach(function(sg) {
          var yTop = yScale(acc + sg.val);
          var yBot = yScale(acc);
          var h = Math.max(0, yBot - yTop);
          var rounded = Math.round(sg.val);
          if (h > 0.2) {
            rectEls += '<rect x="' + (cx - barW / 2) + '" y="' + yTop + '" width="' + barW + '" height="' + h + '" fill="' + sg.fill + '" stroke="' + sg.stroke + '" stroke-width="0.7"/>';
            topBarY = yTop;
          }
          if (rounded > 0) {
            var cy = (yTop + yBot) / 2 + 3;
            if (h >= 9 || prevCenterY === null || prevCenterY - cy >= 9) {
              labelEls += '<text x="' + cx + '" y="' + cy + '" text-anchor="middle" font-size="8.5" class="mono" font-weight="700" fill="' + sg.txtFill + '" style="pointer-events:none;' + sg.halo + '">' + rounded + '</text>';
              prevCenterY = cy;
            } else {
              labelEls += '<text x="' + (cx + barW / 2 + 3.5) + '" y="' + cy + '" text-anchor="start" font-size="7.8" class="mono" font-weight="700" fill="#0f172a" style="pointer-events:none;' + HALO_CARD + '">' + rounded + '</text>';
            }
          }
          acc += sg.val;
        });

        var totRounded = Math.round(r.total);
        var totLabelY = prevCenterY !== null ? Math.min(topBarY - 3.5, prevCenterY - 9.5) : topBarY - 3.5;
        var cov = (r.age45to59 / leaderPosts).toFixed(2);
        var tipAttr = '';
        if (!isPrint) {
          var pTip = '<div style="display:flex;flex-direction:column;gap:3px;">' +
            '<div style="font-weight:700;color:#0f172a;">' + esc(formatSimEraYear(r.year)) + '年度 世代別内訳（計 ' + totRounded + '名）</div>' +
            '<div>60-64歳(役職定年層): <b>' + Math.round(r.age60to64) + '名</b></div>' +
            '<div>34歳以下(若手層): <b>' + Math.round(r.under35) + '名</b></div>' +
            '<div>35-44歳(中堅層): <b>' + Math.round(r.age35to44) + '名</b></div>' +
            '<div>45-59歳(管理監督職適齢): <b>' + Math.round(r.age45to59) + '名</b>（ポスト比 ' + cov + '倍）</div>' +
          '</div>';
          tipAttr = ' class="sim-hover-group" data-tip="' + esc(pTip) + '"';
        }

        return '<g' + tipAttr + '>' +
          '<rect x="' + (cx - stepW / 2) + '" y="' + (padT - 14) + '" width="' + stepW + '" height="' + (plotH + 14) + '" fill="transparent"/>' +
          rectEls + labelEls +
          '<text x="' + cx + '" y="' + totLabelY + '" text-anchor="middle" font-size="8.8" class="mono" font-weight="700" fill="#0f172a" style="pointer-events:none;' + HALO_CARD + '">' + totRounded + '</text>' +
          '<text x="' + cx + '" y="' + (H - 9) + '" text-anchor="middle" font-size="' + (isPrint ? '10' : '11') + '" fill="#64748b">R' + (r.year - 2018) + '</text>' +
        '</g>';
      }).join('');

      var refLineSvg = base.leaderPosts > 0
        ? '<g style="pointer-events:none;">' +
            '<line x1="' + padL + '" y1="' + leaderY + '" x2="' + (W - padR) + '" y2="' + leaderY + '" stroke="' + CUD.refHalo + '" stroke-width="4.2"/>' +
            '<line x1="' + padL + '" y1="' + leaderY + '" x2="' + (W - padR) + '" y2="' + leaderY + '" stroke="' + CUD.refLine + '" stroke-width="2" stroke-dasharray="6,4"/>' +
            '<text x="' + (W - padR + 4) + '" y="' + (leaderY - 2) + '" text-anchor="start" font-size="8.8" font-weight="700" fill="' + CUD.refLine + '">◀ポスト</text>' +
            '<text x="' + (W - padR + 4) + '" y="' + (leaderY + 9) + '" text-anchor="start" font-size="9.2" class="mono" font-weight="700" fill="' + CUD.refLine + '">' + base.leaderPosts + '枠</text>' +
          '</g>'
        : '';

      return '<div class="sim-avoid-break">' +
        '<div class="post-kpi-grid" style="' + (isPrint ? 'gap:8px;font-size:10px;margin-bottom:8px;' : '') + '">' +
          '<div class="post-kpi-box" style="' + (isPrint ? 'padding:6px 10px;' : '') + '"><div style="color:#64748b;">現在の課長級以上ポスト数</div><div class="mono" style="font-size:' + (isPrint ? '14px' : '18px') + ';font-weight:700;color:#0f172a;">' + base.upperPosts + '枠</div><div style="color:#64748b;font-size:11px;">部長・次長・所属長・課長級</div></div>' +
          '<div class="post-kpi-box" style="' + (isPrint ? 'padding:6px 10px;' : '') + '"><div style="color:#64748b;">現在の班長級以上ポスト総数</div><div class="mono" style="font-size:' + (isPrint ? '14px' : '18px') + ';font-weight:700;color:#0f172a;">' + base.leaderPosts + '枠</div><div style="color:#64748b;font-size:11px;">課長級以上＋補佐級III・II</div></div>' +
          '<div class="post-kpi-box" style="' + (isPrint ? 'padding:6px 10px;' : '') + '"><div style="color:#64748b;">最低「管理監督職カバー倍率」</div><div class="mono" style="font-size:' + (isPrint ? '14px' : '18px') + ';font-weight:700;color:#0f172a;">' + minRatioObj.ratio.toFixed(2) + '倍 (' + esc(formatSimEraYear(minRatioObj.year)) + ')</div><div style="color:#64748b;font-size:11px;">45〜59歳人数 ÷ 班長級以上枠数</div></div>' +
        '</div>' +
        '<div class="chart-head" style="font-size:' + (isPrint ? '10.5px' : '12px') + ';">' +
          '<div style="font-weight:700;color:#1e293b;">② 世代別構成の推移 vs 班長級以上ポスト枠（下から積上げ）</div>' +
          '<div class="chart-legend">' +
            '<span class="legend-item">' + svgSwatch('navy', idSuffix + 'p1') + '45-59歳(濃青)</span>' +
            '<span class="legend-item">' + svgSwatch('sky', idSuffix + 'p2') + '35-44歳(水色)</span>' +
            '<span class="legend-item">' + svgSwatch('yellow', idSuffix + 'p3') + '34歳以下(黄)</span>' +
            '<span class="legend-item">' + svgSwatch('vermilionStripe', idSuffix + 'p4') + '60-64歳(朱斜線)</span>' +
          '</div>' +
        '</div>' +
        '<div class="' + (isPrint ? '' : 'scroll-x') + '">' +
          '<svg viewBox="0 0 ' + W + ' ' + H + '" style="' + (isPrint ? 'width:100%;height:auto;display:block;' : 'width:100%;min-width:' + W + 'px;max-height:310px;') + '">' +
            '<defs><pattern id="' + postPatId + '" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="6" height="6" fill="' + CUD.vermilion + '"/><line x1="0" y1="0" x2="0" y2="6" stroke="' + CUD.vermilionStripe + '" stroke-width="2.2"/></pattern></defs>' +
            gridSvg + colsSvg + refLineSvg +
          '</svg>' +
        '</div>' +
        '<div class="diag-box" style="margin-top:8px;' + (isPrint ? 'font-size:10px;padding:6px 10px;' : '') + '">' +
          (minRatioObj.ratio < 1.15
            ? '⚠️ <b>' + esc(formatSimEraYear(minRatioObj.year)) + '年度前後</b>に「45〜59歳（管理監督職の主たる担い手層：濃青バー）」が班長級以上ポスト数（' + base.leaderPosts + '枠）に対して <b>' + minRatioObj.ratio.toFixed(2) + '倍</b> まで逼迫します。30代後半〜40代前半からの早期登用やポスト再編の検討が必要です。'
            : '✅ 分析期間を通じて、45〜59歳層（濃青バー）は班長級以上ポスト数（' + base.leaderPosts + '枠）に対し最低でも <b>' + minRatioObj.ratio.toFixed(2) + '倍</b> を確保できています。ただし34歳以下の若手層（黄色バー）が薄くならないよう継続的な採用が重要です。') +
        '</div>' +
      '</div>';
    }

    function renderPyramidColumnHtml(snap, scaleMax, colTitle, idKey, compact, isPrint) {
      var ages = [];
      for (var a = 64; a >= 22; a--) ages.push(a);
      var rowH = isPrint ? (compact ? 10.1 : 13.4) : (compact ? 7.6 : 8.2);
      var topPad = isPrint ? 4 : 3;
      var svgW = isPrint ? (compact ? 226 : 650) : (compact ? 310 : 620);
      var labelW = compact ? (isPrint ? 28 : 26) : (isPrint ? 34 : 30);
      var rightPad = compact ? (isPrint ? 48 : 54) : (isPrint ? 86 : 74);
      var barMaxW = svgW - labelW - rightPad;
      var svgH = topPad + ages.length * rowH + (isPrint ? 4 : 3);
      var vermPat = 'pyr-verm-' + idKey;
      var skyPat = 'pyr-sky-' + idKey;

      var rowsSvg = ages.map(function(age, idx) {
        var y = topPad + idx * rowH;
        var barH = Math.max(4, rowH - (isPrint ? 2.0 : 1.3));
        var textBaseY = y + barH - (isPrint ? 1.2 : 0.6);
        var innerBaseY = y + barH - (isPrint ? 1.5 : 0.8);
        var bin = snap.ageBins[age] || { existing: 0, hired: 0 };
        var exW = Math.max(0, (bin.existing / scaleMax) * barMaxW);
        var hiW = Math.max(0, (bin.hired / scaleMax) * barMaxW);
        var tot = bin.existing + bin.hired;
        var hasBoth = bin.existing >= 0.05 && bin.hired >= 0.05;
        var innerMinW = compact ? 14 : 18;

        var tipText = fmtCompactInt(tot);
        if (hasBoth && (exW < innerMinW || hiW < innerMinW)) {
          tipText = compact
            ? fmtCompactInt(tot) + '(' + fmtCompactInt(bin.existing) + '+' + fmtCompactInt(bin.hired) + ')'
            : fmtCompactInt(tot) + '(現' + fmtCompactInt(bin.existing) + '+新' + fmtCompactInt(bin.hired) + ')';
        }

        return '<g>' +
          (age === 59 ? '<line x1="0" y1="' + (y - 0.8) + '" x2="' + svgW + '" y2="' + (y - 0.8) + '" stroke="' + CUD.vermilion + '" stroke-width="1.1" stroke-dasharray="4,3"/>' : '') +
          '<text x="' + (labelW - 4) + '" y="' + textBaseY + '" text-anchor="end" font-size="' + (isPrint ? (compact ? '8.0' : '10') : (compact ? '7.0' : '7.6')) + '" class="mono" fill="#64748b">' + age + '歳</text>' +
          '<rect x="' + labelW + '" y="' + y + '" width="' + barMaxW + '" height="' + barH + '" rx="1" fill="#f1f5f9"/>' +
          (exW > 0.2 ? '<rect x="' + labelW + '" y="' + y + '" width="' + exW + '" height="' + barH + '" rx="1" fill="' + (age >= 60 ? 'url(#' + vermPat + ')' : CUD.navy) + '" stroke="' + (age >= 60 ? CUD.vermilion : 'none') + '" stroke-width="' + (age >= 60 ? '0.6' : '0') + '"/>' : '') +
          (hiW > 0.2 ? '<rect x="' + (labelW + exW) + '" y="' + y + '" width="' + hiW + '" height="' + barH + '" rx="1" fill="url(#' + skyPat + ')" stroke="#0284C7" stroke-width="0.5"/>' : '') +
          (hasBoth && exW >= innerMinW ? '<text x="' + (labelW + exW / 2) + '" y="' + innerBaseY + '" text-anchor="middle" font-size="' + (isPrint ? (compact ? '7.2' : '8.5') : (compact ? '6.6' : '7.2')) + '" class="mono" font-weight="700" fill="' + (age >= 60 ? '#0F172A' : '#FFFFFF') + '" style="' + (age >= 60 ? HALO_LIGHT : HALO_DARK) + '">' + fmtCompactInt(bin.existing) + '</text>' : '') +
          (hasBoth && hiW >= innerMinW ? '<text x="' + (labelW + exW + hiW / 2) + '" y="' + innerBaseY + '" text-anchor="middle" font-size="' + (isPrint ? (compact ? '7.2' : '8.5') : (compact ? '6.6' : '7.2')) + '" class="mono" font-weight="700" fill="#0F172A" style="' + HALO_LIGHT + '">' + fmtCompactInt(bin.hired) + '</text>' : '') +
          '<text x="' + (labelW + exW + hiW + 3.5) + '" y="' + textBaseY + '" text-anchor="start" font-size="' + (isPrint ? (compact ? '7.8' : '9.5') : (compact ? '7.0' : '7.8')) + '" class="mono" font-weight="' + (tot >= 0.05 ? '700' : '400') + '" fill="' + (tot >= 0.05 ? '#0f172a' : '#94a3b8') + '">' + esc(tipText) + '</text>' +
        '</g>';
      }).join('');

      return '<div class="' + (compact ? 'pyr-col-box' : 'pyr-single-box') + ' sim-avoid-break">' +
        '<div style="display:flex;flex-wrap:wrap;align-items:baseline;justify-content:space-between;gap:4px;border-bottom:1px solid #e2e8f0;padding-bottom:4px;margin-bottom:4px;">' +
          '<span style="font-weight:700;font-size:' + (compact && isPrint ? '10px' : '12px') + ';color:#0f172a;">' + esc(colTitle) + '</span>' +
          '<span class="mono" style="font-size:' + (compact && isPrint ? '9px' : '11px') + ';color:#475569;">計<b>' + Math.round(snap.total) + '</b>名 (59以下:' + Math.round(snap.under60) + ' / 60-64:' + Math.round(snap.age60to64) + ')</span>' +
        '</div>' +
        '<svg viewBox="0 0 ' + svgW + ' ' + svgH + '" style="width:100%;height:auto;display:block;">' +
          '<defs>' +
            '<pattern id="' + vermPat + '" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="5" height="5" fill="' + CUD.vermilion + '"/><line x1="0" y1="0" x2="0" y2="5" stroke="' + CUD.vermilionStripe + '" stroke-width="2"/></pattern>' +
            '<pattern id="' + skyPat + '" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="5" height="5" fill="' + CUD.sky + '"/><line x1="0" y1="0" x2="0" y2="5" stroke="' + CUD.skyLight + '" stroke-width="2"/></pattern>' +
          '</defs>' +
          rowsSvg +
        '</svg>' +
      '</div>';
    }

    function renderPyramidSectionHtml(sim, forceCompare3, idSuffix, isPrint) {
      var safeIdx = Math.min(sim.yearly.length - 1, Math.max(0, state.pyramidIdx || 0));
      var snap = sim.yearly[safeIdx];
      var allBinTotals = [8];
      sim.yearly.forEach(function(yr) {
        Object.values(yr.ageBins).forEach(function(b) { allBinTotals.push(b.existing + b.hired); });
      });
      var scaleMax = Math.max.apply(null, allBinTotals) * 1.16;
      var lastIdx = sim.yearly.length - 1;
      var midIdx = sim.goalYears > 0 && sim.goalYears < lastIdx ? sim.goalYears : Math.max(1, Math.floor(lastIdx / 2));
      var compareIndices = [];
      [0, midIdx, lastIdx].forEach(function(idx) {
        if (compareIndices.indexOf(idx) === -1) compareIndices.push(idx);
      });

      var showCompare = forceCompare3 || state.pyramidViewMode === 'compare3';
      var isReplaceTemp = sim.tempMode === 'replace_temp';

      var toolbarHtml = '';
      if (!isPrint && !forceCompare3) {
        toolbarHtml = '<div class="pyr-toolbar">' +
          '<div style="display:flex;gap:6px;">' +
            '<button type="button" data-pyr-mode="single" class="btn ' + (state.pyramidViewMode === 'single' ? 'btn-blue' : 'btn-outline') + '">単年度スライダー再生</button>' +
            '<button type="button" data-pyr-mode="compare3" class="btn ' + (state.pyramidViewMode === 'compare3' ? 'btn-blue' : 'btn-outline') + '">3時点並べて比較</button>' +
          '</div>' +
          (state.pyramidViewMode === 'single'
            ? '<div style="display:flex;align-items:center;gap:10px;flex:1;min-width:250px;">' +
                '<button type="button" id="pyr-play-btn" class="btn btn-blue">' + (playTimer ? '⏸ 停止' : '▶ 再生') + '</button>' +
                '<input type="range" id="pyr-idx-slider" min="0" max="' + sim.horizon + '" value="' + safeIdx + '" class="range-input" style="flex:1;margin:0;" />' +
                '<span class="mono" style="font-weight:700;color:#0f172a;">' + esc(formatSimEraYear(snap.year)) + '年度（' + Math.round(snap.total) + '名）</span>' +
              '</div>'
            : '') +
        '</div>';
      }

      var bodyHtml = '';
      if (showCompare) {
        var gridCls = compareIndices.length === 3 ? 'pyr-grid-3' : 'pyr-grid-2';
        var printGridStyle = isPrint ? 'display:grid;grid-template-columns:repeat(' + compareIndices.length + ',minmax(0,1fr));gap:8px;' : '';
        bodyHtml = '<div class="' + (isPrint ? '' : gridCls) + '" style="' + printGridStyle + '">' +
          compareIndices.map(function(idx) {
            var s = sim.yearly[idx];
            var tag = s.isBase ? '基準年度' : s.isGoalYear ? '★目標年(' + idx + '年後)' : idx === lastIdx ? '最終年(' + idx + '年後)' : idx + '年後';
            return renderPyramidColumnHtml(s, scaleMax, formatSimEraYear(s.year) + '［' + tag + '］', idSuffix + '-c' + idx, true, isPrint);
          }).join('') +
        '</div>';
      } else {
        var singleTitle = formatSimEraYear(snap.year) + '年度' + (snap.isBase && isReplaceTemp && sim.base.tempCount > 0 ? '（正職員' + Math.round(snap.total) + '名＋現臨任' + sim.base.tempCount + '名）' : '');
        bodyHtml = renderPyramidColumnHtml(snap, scaleMax, singleTitle, idSuffix + '-single', false, isPrint);
      }

      return '<div class="sim-avoid-break">' +
        '<div class="chart-head" style="font-size:' + (isPrint ? '10.5px' : '12px') + ';">' +
          '<div style="font-weight:700;color:#1e293b;">③ 将来年齢ピラミッド推移' + (showCompare ? '（基準年・目標/中間年・最終年 比較）' : '（' + esc(formatSimEraYear(snap.year)) + '年度）') + '</div>' +
          '<div class="chart-legend">' +
            '<span class="legend-item">' + svgSwatch('navy', idSuffix + 'y1') + '現職(59以下・濃青)</span>' +
            '<span class="legend-item">' + svgSwatch('skyStripe', idSuffix + 'y2') + '新規採用累積(水色斜線)</span>' +
            '<span class="legend-item">' + svgSwatch('vermilionStripe', idSuffix + 'y3') + '60〜64歳(朱斜線)</span>' +
          '</div>' +
        '</div>' +
        toolbarHtml + bodyHtml +
      '</div>';
    }

    function renderScreenTableHtml(sim) {
      var isReplaceTemp = sim.tempMode === 'replace_temp';
      var hasCustom = Object.keys(state.customHiresByYear || {}).length > 0;
      var showNames = PAYLOAD.includeNames && state.showNamesInTable;

      var rowsHtml = sim.yearly.map(function(r) {
        var diff = Math.round(r.total) - r.yearTarget;
        var diffColor = diff < -1 ? CUD.vermilionText : diff > 2 ? CUD.yellowText : CUD.blueText;
        var diffDisp = r.isBase && isReplaceTemp && diff < 0 ? '▲' + Math.abs(diff) + ' (現臨任)' : diff < 0 ? '▲' + Math.abs(diff) : diff > 0 ? '+' + diff : '0';

        var retTitle = PAYLOAD.includeNames && r.retire65Names.length ? ' title="' + esc('65歳定年退職等: ' + r.retire65Names.join('、')) + '"' : '';
        var yakTitle = PAYLOAD.includeNames && r.yakushoku60Names.length ? ' title="' + esc('60歳役職定年: ' + r.yakushoku60Names.join('、')) + '"' : '';

        return '<tr class="' + (r.isGoalYear ? 'goal-row' : '') + '">' +
          '<td style="font-weight:600;color:#1e293b;white-space:nowrap;">' + esc(formatSimEraYear(r.year)) + (r.isBase ? ' <span style="color:#64748b;font-weight:400;">(基準)</span>' : '') + (r.isGoalYear ? ' <span style="font-weight:700;color:' + CUD.blueText + ';">★目標</span>' : '') + '</td>' +
          '<td class="mono" style="text-align:right;">' + (r.isBase ? '-' : Math.round(r.prevTotal)) + '</td>' +
          '<td class="mono" style="text-align:right;color:' + CUD.vermilionText + ';"' + retTitle + '>' + (r.isBase ? '-' : r.retire65Count > 0 ? '▲' + r.retire65Count : '0') + '</td>' +
          '<td class="mono" style="text-align:right;color:' + CUD.yellowText + ';"' + yakTitle + '>' + r.yakushoku60Count + '</td>' +
          '<td class="mono" style="text-align:right;color:#475569;">' + (r.isBase ? '-' : r.attritionLoss > 0 ? '▲' + Math.round(r.attritionLoss) : '0') + '</td>' +
          '<td class="mono" style="text-align:center;">' +
            (r.isBase
              ? '<span style="color:#94a3b8;">' + r.hires + '</span>'
              : '<input type="number" min="0" max="80" data-custom-year="' + r.year + '" value="' + r.hires + '" class="mono hire-cell-input' + (r.isCustomHire ? ' is-custom' : '') + '" />') +
          '</td>' +
          '<td class="mono" style="text-align:right;font-weight:700;color:#0f172a;white-space:nowrap;">' + Math.round(r.total) + (r.isBase && isReplaceTemp && sim.base.tempCount > 0 ? ' <span style="font-weight:400;color:#64748b;">(臨含' + sim.base.totalPlacedCount + ')</span>' : '') + '</td>' +
          '<td class="mono" style="text-align:right;">' + Math.round(r.under60) + '</td>' +
          '<td class="mono" style="text-align:right;">' + Math.round(r.age60to64) + '</td>' +
          '<td class="mono" style="text-align:right;color:#475569;">' + r.yearTarget + '</td>' +
          '<td class="mono" style="text-align:right;font-weight:700;color:' + diffColor + ';white-space:nowrap;">' + diffDisp + '</td>' +
          (showNames
            ? '<td style="font-size:11px;color:#334155;">' + (r.isBase ? '-' : r.retire65Names.length ? esc(r.retire65Names.join('、')) : '-') + '</td>' +
              '<td style="font-size:11px;color:#334155;">' + (r.yakushoku60Names.length ? esc(r.yakushoku60Names.join('、')) : '-') + '</td>'
            : '') +
        '</tr>';
      }).join('');

      return '<div style="display:flex;flex-direction:column;gap:10px;">' +
        '<div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px;font-size:12px;">' +
          '<div style="font-weight:700;color:#1e293b;">④ 年度別採用計画・人員推移一覧表' + (hasCustom ? ' <span style="color:#0066A6;font-weight:400;">（※青枠は手動調整値）</span>' : '') + '</div>' +
          '<div style="display:flex;flex-wrap:wrap;align-items:center;gap:12px;">' +
            (PAYLOAD.includeNames
              ? '<label style="display:inline-flex;align-items:center;gap:5px;cursor:pointer;"><input type="checkbox" id="chk-show-names" ' + (state.showNamesInTable ? 'checked' : '') + ' style="accent-color:#0072B2;" />画面にも退職・役職定年対象者の氏名列を表示</label>' +
                '<label style="display:inline-flex;align-items:center;gap:5px;cursor:pointer;"><input type="checkbox" id="chk-print-names" ' + (state.printIncludeNames ? 'checked' : '') + ' style="accent-color:#0072B2;" />印刷時に対象者氏名一覧（下段表）を含める</label>'
              : '<span style="color:#64748b;font-size:11.5px;">🔒 個人情報配慮のため対象者氏名を除外して保存されています</span>') +
            '<button type="button" id="tbl-csv-btn" class="btn btn-blue">CSVダウンロード</button>' +
          '</div>' +
        '</div>' +
        '<div class="sim-table-wrap">' +
          '<table class="sim-table">' +
            '<thead><tr>' +
              '<th style="text-align:left;">年度</th>' +
              '<th style="text-align:right;">前年度末</th>' +
              '<th style="text-align:right;color:' + CUD.vermilionText + ';">65歳退職等</th>' +
              '<th style="text-align:right;color:' + CUD.yellowText + ';">60歳役職定年</th>' +
              '<th style="text-align:right;">時短・中途減</th>' +
              '<th style="text-align:center;">計画採用数</th>' +
              '<th style="text-align:right;">' + (isReplaceTemp ? '正職員数(育代含)' : '在籍総数(臨・育含)') + '</th>' +
              '<th style="text-align:right;">59歳以下</th>' +
              '<th style="text-align:right;">60-64歳</th>' +
              '<th style="text-align:right;">年度目標</th>' +
              '<th style="text-align:right;">' + (sim.strategy === 'replace' ? '目標比過不足' : '過不足(▲要臨任)') + '</th>' +
              (showNames
                ? '<th style="text-align:left;color:' + CUD.vermilionText + ';">65歳定年退職等 対象者</th>' +
                  '<th style="text-align:left;color:' + CUD.yellowText + ';">60歳役職定年 対象者</th>'
                : '') +
            '</tr></thead>' +
            '<tbody>' + rowsHtml + '</tbody>' +
          '</table>' +
        '</div>' +
      '</div>';
    }

    function renderPrintTablesHtml(sim) {
      var isReplaceTemp = sim.tempMode === 'replace_temp';
      var hasCustom = Object.keys(state.customHiresByYear || {}).length > 0;
      var sumRetire = sim.yearly.slice(1).reduce(function(s, r) { return s + r.retire65Count; }, 0);

      var rowsHtml = sim.yearly.map(function(r) {
        var diff = Math.round(r.total) - r.yearTarget;
        var diffColor = diff < -1 ? CUD.vermilionText : diff > 2 ? CUD.yellowText : CUD.blueText;
        var diffDisp = r.isBase && isReplaceTemp && diff < 0 ? '▲' + Math.abs(diff) + '(現臨)' : diff < 0 ? '▲' + Math.abs(diff) : diff > 0 ? '+' + diff : '0';
        return '<tr style="' + (r.isGoalYear ? 'background:#f0f9ff;' : '') + '">' +
          '<td style="font-weight:600;white-space:nowrap;">' + esc(formatSimEraYear(r.year)) + (r.isBase ? '<span style="color:#64748b;font-weight:400;">(基)</span>' : '') + (r.isGoalYear ? '<span style="font-weight:700;color:' + CUD.blueText + ';">★</span>' : '') + '</td>' +
          '<td class="mono" style="text-align:right;">' + (r.isBase ? '-' : Math.round(r.prevTotal)) + '</td>' +
          '<td class="mono" style="text-align:right;color:' + CUD.vermilionText + ';">' + (r.isBase ? '-' : r.retire65Count > 0 ? '▲' + r.retire65Count : '0') + '</td>' +
          '<td class="mono" style="text-align:right;color:' + CUD.yellowText + ';">' + r.yakushoku60Count + '</td>' +
          '<td class="mono" style="text-align:right;color:#475569;">' + (r.isBase ? '-' : r.attritionLoss > 0 ? '▲' + Math.round(r.attritionLoss) : '0') + '</td>' +
          '<td class="mono" style="text-align:center;">' + (r.isBase ? '<span style="color:#94a3b8;">' + r.hires + '</span>' : '<b>' + r.hires + (r.isCustomHire ? '*' : '') + '</b>') + '</td>' +
          '<td class="mono" style="text-align:right;font-weight:700;">' + Math.round(r.total) + (r.isBase && isReplaceTemp && sim.base.tempCount > 0 ? '<span style="font-weight:400;color:#64748b;">(' + sim.base.totalPlacedCount + ')</span>' : '') + '</td>' +
          '<td class="mono" style="text-align:right;">' + Math.round(r.under60) + '</td>' +
          '<td class="mono" style="text-align:right;">' + Math.round(r.age60to64) + '</td>' +
          '<td class="mono" style="text-align:right;color:#475569;">' + r.yearTarget + '</td>' +
          '<td class="mono" style="text-align:right;font-weight:700;color:' + diffColor + ';">' + diffDisp + '</td>' +
        '</tr>';
      }).join('');

      var namesHtml = '';
      if (PAYLOAD.includeNames && state.printIncludeNames) {
        namesHtml = '<div style="margin-top:12px;">' +
          '<div style="font-weight:700;font-size:11px;color:#1e293b;margin-bottom:4px;">④-2 年度別 65歳定年退職等・60歳役職定年 対象者氏名一覧</div>' +
          '<div style="border:1px solid #94a3b8;border-radius:4px;overflow:hidden;">' +
            '<table class="sim-plan-table">' +
              '<thead><tr>' +
                '<th style="text-align:left;width:86px;">年度</th>' +
                '<th style="text-align:left;width:46%;color:' + CUD.vermilionText + ';">65歳定年退職等 対象者（計 ' + sumRetire + '名）</th>' +
                '<th style="text-align:left;width:46%;color:' + CUD.yellowText + ';">60歳役職定年 対象者（基準年以降）</th>' +
              '</tr></thead>' +
              '<tbody>' +
                sim.yearly.map(function(r) {
                  return '<tr style="' + (r.isGoalYear ? 'background:#f0f9ff;' : '') + '">' +
                    '<td style="font-weight:600;white-space:nowrap;vertical-align:top;">' + esc(formatSimEraYear(r.year)) + (r.isBase ? '(基)' : '') + (r.isGoalYear ? '★' : '') + '</td>' +
                    '<td style="vertical-align:top;">' + (r.isBase ? '-' : r.retire65Count > 0 ? '<b class="mono" style="color:' + CUD.vermilionText + ';">[' + r.retire65Count + '名]</b> ' + esc(r.retire65Names.join('、')) : '<span style="color:#94a3b8;">該当なし</span>') + '</td>' +
                    '<td style="vertical-align:top;">' + (r.yakushoku60Count > 0 ? '<b class="mono" style="color:' + CUD.yellowText + ';">[' + r.yakushoku60Count + '名]</b> ' + esc(r.yakushoku60Names.join('、')) : '<span style="color:#94a3b8;">該当なし</span>') + '</td>' +
                  '</tr>';
                }).join('') +
              '</tbody>' +
            '</table>' +
          '</div>' +
        '</div>';
      }

      return '<div>' +
        '<div style="font-weight:700;font-size:11px;color:#1e293b;margin-bottom:4px;">④-1 年度別採用計画・人員推移一覧表' + (hasCustom ? ' <span style="color:#0066A6;font-weight:400;font-size:10px;">（※ *印は手動調整値）</span>' : '') + '</div>' +
        '<div style="border:1px solid #94a3b8;border-radius:4px;overflow:hidden;">' +
          '<table class="sim-plan-table">' +
            '<thead><tr>' +
              '<th style="text-align:left;">年度</th><th style="text-align:right;">前年末</th><th style="text-align:right;color:' + CUD.vermilionText + ';">65歳退職</th><th style="text-align:right;color:' + CUD.yellowText + ';">60歳役定</th><th style="text-align:right;">時短・他減</th><th style="text-align:center;">計画採用</th><th style="text-align:right;">' + (isReplaceTemp ? '正職員(育含)' : '総数(臨育含)') + '</th><th style="text-align:right;">59歳以下</th><th style="text-align:right;">60-64歳</th><th style="text-align:right;">年度目標</th><th style="text-align:right;">' + (sim.strategy === 'replace' ? '目標過不足' : '過不足(▲臨)') + '</th>' +
            '</tr></thead>' +
            '<tbody>' + rowsHtml + '</tbody>' +
          '</table>' +
        '</div>' +
        namesHtml +
      '</div>';
    }

    function renderPrintHeaderHtml(sim) {
      var isLevel = sim.strategy === 'level';
      var isReplaceTemp = sim.tempMode === 'replace_temp';
      var hasCustom = Object.keys(state.customHiresByYear || {}).length > 0;
      var goalYearNum = sim.base.baseYear + sim.goalYears;
      var totalDelta = sim.goalHeadcount - sim.startHeadcount;
      var modeLabel = isLevel
        ? '平準化採用（1〜' + sim.goalYears + '年目:' + state.baseAnnualHire + '名/年' + (sim.horizon > sim.goalYears ? '、到達後:' + state.postGoalAnnualHire + '名/年' : '') + (hasCustom ? '・個別調整有' : '') + '）'
        : '単年度欠員補充（臨任なし・毎年必要数全員を正職員採用）';
      var tempLabel = isLevel ? (isReplaceTemp ? '採用で正規置換' : '継続在籍扱い') : '臨任不使用';

      return '<div style="border-bottom:2px solid #1e293b;padding-bottom:8px;margin-bottom:8px;">' +
        '<div style="display:flex;flex-wrap:wrap;align-items:baseline;justify-content:space-between;gap:8px;">' +
          '<h1 style="font-size:14px;font-weight:700;margin:0;color:#0f172a;">採用計画・人員構成シミュレーション報告書（' + esc(formatSimEraYear(PAYLOAD.targetYear)) + '年度案：' + esc(PAYLOAD.planName) + '）</h1>' +
          '<div class="mono" style="font-size:9.5px;color:#475569;">基準: ' + (state.baseMode === 'next' ? '来年度(R' + (PAYLOAD.targetYear - 2018) + ')配置案' : '今年度(R' + (PAYLOAD.targetYear - 2019) + ')現況') + (PAYLOAD.currentFileName ? ' ／ ' + esc(PAYLOAD.currentFileName) : '') + ' ／ 保存:' + esc(PAYLOAD.savedAt) + '</div>' +
        '</div>' +
        (PAYLOAD.shareMemo ? '<div style="margin-top:4px;font-size:10px;font-weight:700;color:#075985;">メモ: ' + esc(PAYLOAD.shareMemo) + '</div>' : '') +
        '<div style="margin-top:6px;display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:4px 12px;font-size:10px;background:#f8fafc;border:1px solid #cbd5e1;border-radius:4px;padding:6px 10px;">' +
          '<div><span style="color:#64748b;">人員計画目標: </span><b>現状' + sim.startHeadcount + '人 → ' + sim.goalYears + '年後(' + esc(formatSimEraYear(goalYearNum)) + ')に' + sim.goalHeadcount + '人</b> <span class="mono">(' + (totalDelta > 0 ? '+' + totalDelta : totalDelta < 0 ? '▲' + Math.abs(totalDelta) : '±0') + '人)</span></div>' +
          '<div><span style="color:#64748b;">分析期間・減率(四捨五入): </span><b>' + sim.horizon + '年間 ／ 60歳時短・離職減' + state.age60DropPct + '%・59歳以下中途減' + Number(state.midAttritionPct).toFixed(1) + '%</b></div>' +
          '<div style="grid-column:span 2;"><span style="color:#64748b;">採用計画方式: </span><b>' + esc(modeLabel) + '</b> <span style="color:#475569;">［臨任枠の扱い: ' + tempLabel + '］</span></div>' +
        '</div>' +
      '</div>';
    }

    function renderRunningTitleHtml(sim, subTitle) {
      return '<div style="display:flex;align-items:baseline;justify-content:space-between;border-bottom:1px solid #94a3b8;padding-bottom:4px;margin-bottom:8px;font-size:10px;color:#475569;">' +
        '<span style="font-weight:700;color:#1e293b;">採用計画・人員構成シミュレーション（' + esc(formatSimEraYear(PAYLOAD.targetYear)) + '年度案：' + esc(PAYLOAD.planName) + '）― ' + esc(subTitle) + '</span>' +
        '<span class="mono">目標: ' + sim.startHeadcount + '人→' + sim.goalYears + '年後' + sim.goalHeadcount + '人 ／ ' + esc(PAYLOAD.savedAt) + '</span>' +
      '</div>';
    }

    function mountShell() {
      var app = document.getElementById('sim-app');
      app.innerHTML =
        '<div class="sim-shell">' +
          '<header class="sim-header sim-no-print">' +
            '<div class="sim-header-left">' +
              '<h2 class="sim-title">📈 採用計画・人員構成シミュレーター</h2>' +
              '<span class="badge badge-plan">対象案: ' + esc(PAYLOAD.planName) + '</span>' +
              '<span class="badge badge-share">共有HTML（保存: ' + esc(PAYLOAD.savedAt) + '）</span>' +
              (!PAYLOAD.includeNames ? '<span class="badge badge-anon">🔒 氏名非表示（人数のみ）</span>' : '') +
            '</div>' +
            '<div class="sim-header-right">' +
              '<label style="display:inline-flex;align-items:center;gap:4px;font-size:12px;">' +
                '<span style="color:#64748b;font-weight:600;">基準:</span>' +
                '<select id="ctrl-base-mode" class="ctrl-select" style="font-weight:700;">' +
                  '<option value="next">来年度(R' + (PAYLOAD.targetYear - 2018) + ')配置案</option>' +
                  '<option value="current">今年度(R' + (PAYLOAD.targetYear - 2019) + ')現況</option>' +
                '</select>' +
              '</label>' +
              '<div class="print-toolbar">' +
                '<select id="ctrl-print-scope" class="ctrl-select" style="border-color:#e2e8f0;font-weight:600;">' +
                  '<option value="all">A4縦 全項目一括（①〜④）</option>' +
                  '<option value="current">A4縦 表示中タブのみ</option>' +
                '</select>' +
                '<select id="ctrl-binding-mode" class="ctrl-select" style="border-color:#e2e8f0;">' +
                  '<option value="left">綴じ代：左22mm（片面用）</option>' +
                  '<option value="duplex">綴じ代：見開き内側22mm（両面長辺）</option>' +
                  '<option value="top">綴じ代：上24mm（上綴じ用）</option>' +
                '</select>' +
                '<button type="button" id="btn-print" class="btn btn-dark">🖨 印刷 / PDF化</button>' +
              '</div>' +
              '<button type="button" id="btn-csv" class="btn btn-blue">⬇ CSV出力</button>' +
              '<button type="button" id="btn-resave" class="btn btn-teal" title="変更した試算条件で新しいHTMLファイルとして保存します">💾 この条件でHTML保存</button>' +
            '</div>' +
          '</header>' +

          '<main class="sim-main">' +
            '<div class="sim-no-print" style="display:flex;flex-direction:column;gap:14px;">' +
              '<div id="share-banner-root"></div>' +
              '<div id="kpi-root"></div>' +

              '<div class="card params-card">' +
                '<div class="params-header">' +
                  '<span>シミュレーション条件設定（共有先でも自由に条件を変更して再試算できます）</span>' +
                  '<div id="params-reset-btns" style="display:flex;flex-wrap:wrap;gap:6px;"></div>' +
                '</div>' +

                '<div class="goal-bar">' +
                  '<div class="goal-inputs">' +
                    '<span>🎯 人員計画目標：現状</span>' +
                    '<input id="ctrl-start-hc" type="number" min="1" max="2000" class="ctrl-input ctrl-input-num mono" />' +
                    '<span>人で、</span>' +
                    '<input id="ctrl-goal-yrs" type="number" min="1" max="30" class="ctrl-input ctrl-input-num mono" style="width:54px;" />' +
                    '<span>年後</span>' +
                    '<span id="lbl-goal-era" style="font-weight:400;color:#64748b;"></span>' +
                    '<span>に</span>' +
                    '<input id="ctrl-goal-hc" type="number" min="1" max="2000" class="ctrl-input ctrl-input-num mono" />' +
                    '<span>人にする</span>' +
                  '</div>' +
                  '<div style="display:flex;flex-wrap:wrap;align-items:center;gap:8px;">' +
                    '<span id="lbl-goal-delta" class="mono" style="font-weight:700;"></span>' +
                    '<button type="button" id="btn-apply-rec" class="btn btn-blue">推奨採用数を反映</button>' +
                    '<button type="button" id="btn-reset-actual" class="btn btn-outline"></button>' +
                  '</div>' +
                '</div>' +

                '<div class="params-grid">' +
                  '<div class="param-col">' +
                    '<div class="param-row">' +
                      '<span class="param-label">表示・分析期間</span>' +
                      '<select id="ctrl-horizon" class="ctrl-select">' +
                        '<option value="5">5年間</option><option value="10">10年間</option><option value="15">15年間</option>' +
                        '<option value="20">20年間</option><option value="25">25年間</option><option value="30">30年間</option>' +
                      '</select>' +
                    '</div>' +
                    '<div class="param-row">' +
                      '<span class="param-label">採用計画モード</span>' +
                      '<select id="ctrl-strategy" class="ctrl-select">' +
                        '<option value="level">平準化採用（毎年一定数）</option>' +
                        '<option value="replace">単年度欠員補充（全員正職員採用・臨任なし）</option>' +
                      '</select>' +
                    '</div>' +
                    '<div id="wrap-temp-mode" class="param-row">' +
                      '<span class="param-label">臨任枠の推計扱い</span>' +
                      '<select id="ctrl-temp-mode" class="ctrl-select">' +
                        '<option value="replace_temp">採用で正規職員へ置換（推奨）</option>' +
                        '<option value="keep_temp">そのまま継続在籍とみなす</option>' +
                      '</select>' +
                    '</div>' +
                  '</div>' +

                  '<div id="wrap-hire-sliders" class="param-col">' +
                    '<div>' +
                      '<div class="param-row"><span id="lbl-base-hire-title" class="param-label"></span><span id="lbl-base-hire-val" class="mono" style="font-weight:700;"></span></div>' +
                      '<input id="ctrl-base-hire" type="range" min="0" max="35" step="1" class="range-input" />' +
                    '</div>' +
                    '<div id="wrap-post-hire">' +
                      '<div class="param-row"><span id="lbl-post-hire-title" class="param-label"></span><span id="lbl-post-hire-val" class="mono" style="font-weight:700;"></span></div>' +
                      '<input id="ctrl-post-hire" type="range" min="0" max="35" step="1" class="range-input" />' +
                    '</div>' +
                  '</div>' +

                  '<div class="param-col">' +
                    '<div>' +
                      '<div class="param-row"><span class="param-label">60歳到達時の離職・時短減率</span><span id="lbl-age60-drop" class="mono"></span></div>' +
                      '<input id="ctrl-age60-drop" type="range" min="0" max="50" step="5" class="range-input" />' +
                    '</div>' +
                    '<div>' +
                      '<div class="param-row"><span class="param-label">59歳以下の年間中途離職率</span><span id="lbl-mid-att" class="mono"></span></div>' +
                      '<input id="ctrl-mid-att" type="range" min="0" max="3" step="0.5" class="range-input" />' +
                    '</div>' +
                  '</div>' +
                '</div>' +
              '</div>' +

              '<div class="card">' +
                '<div id="tabs-bar-root" class="tabs-bar"></div>' +
                '<div id="tab-panel-root" class="tab-body"></div>' +
              '</div>' +
            '</div>' +

            '<div id="print-root" class="sim-print-block"></div>' +
          '</main>' +
        '</div>';
    }

    function stopPlaying() {
      if (playTimer) {
        clearInterval(playTimer);
        playTimer = null;
      }
    }

    function updateUI() {
      updatePageMarginCss();
      var sim = computeSim();
      var base = sim.base;
      var isLevel = state.strategy === 'level';
      var modified = isModifiedFromSaved();
      var hasCustom = Object.keys(state.customHiresByYear || {}).length > 0;

      // Sync persistent control values
      document.getElementById('ctrl-base-mode').value = state.baseMode;
      document.getElementById('ctrl-print-scope').value = state.printScope;
      document.getElementById('ctrl-binding-mode').value = state.bindingMode;

      var elStart = document.getElementById('ctrl-start-hc');
      if (document.activeElement !== elStart) elStart.value = state.startHeadcount;
      var elYrs = document.getElementById('ctrl-goal-yrs');
      if (document.activeElement !== elYrs) elYrs.value = state.goalYears;
      var elGoal = document.getElementById('ctrl-goal-hc');
      if (document.activeElement !== elGoal) elGoal.value = state.goalHeadcount;

      document.getElementById('ctrl-horizon').value = String(state.selectedHorizon);
      document.getElementById('ctrl-strategy').value = state.strategy;
      document.getElementById('ctrl-temp-mode').value = state.tempMode;
      document.getElementById('ctrl-temp-mode').disabled = !isLevel;
      document.getElementById('wrap-temp-mode').className = 'param-row' + (isLevel ? '' : ' dimmed');

      document.getElementById('wrap-hire-sliders').className = 'param-col' + (isLevel ? '' : ' dimmed');
      var elBaseHire = document.getElementById('ctrl-base-hire');
      elBaseHire.value = state.baseAnnualHire;
      elBaseHire.disabled = !isLevel;
      document.getElementById('lbl-base-hire-title').textContent =
        sim.horizon > sim.goalYears
          ? '年間採用数（1〜' + sim.goalYears + '年目：' + sim.goalHeadcount + '名到達まで）'
          : '年間採用数（1〜' + sim.goalYears + '年目：平準化ベース）';
      document.getElementById('lbl-base-hire-val').textContent = state.baseAnnualHire + '名/年';

      var wrapPostHire = document.getElementById('wrap-post-hire');
      if (sim.horizon > sim.goalYears) {
        wrapPostHire.style.display = 'block';
        var elPostHire = document.getElementById('ctrl-post-hire');
        elPostHire.value = state.postGoalAnnualHire;
        elPostHire.disabled = !isLevel;
        document.getElementById('lbl-post-hire-title').textContent =
          '目標到達後（' + (sim.goalYears + 1) + '〜' + sim.horizon + '年目）の維持採用数';
        document.getElementById('lbl-post-hire-val').textContent = state.postGoalAnnualHire + '名/年';
      } else {
        wrapPostHire.style.display = 'none';
      }

      document.getElementById('ctrl-age60-drop').value = state.age60DropPct;
      document.getElementById('lbl-age60-drop').textContent = state.age60DropPct + '%';
      document.getElementById('ctrl-mid-att').value = state.midAttritionPct;
      document.getElementById('lbl-mid-att').textContent = Number(state.midAttritionPct).toFixed(1) + '%';

      var goalYearNum = base.baseYear + sim.goalYears;
      document.getElementById('lbl-goal-era').textContent = '(' + formatSimEraYear(goalYearNum) + '年度)';
      var totalDelta = sim.goalHeadcount - sim.startHeadcount;
      var perYrDelta = (Math.abs(totalDelta) / sim.goalYears).toFixed(1);
      var elDelta = document.getElementById('lbl-goal-delta');
      elDelta.style.color = totalDelta > 0 ? CUD.blueText : totalDelta < 0 ? CUD.vermilionText : '#64748b';
      elDelta.textContent = totalDelta > 0
        ? '+' + totalDelta + '名増員（年平均 +' + perYrDelta + '名）'
        : totalDelta < 0
          ? '▲' + Math.abs(totalDelta) + '名減員（年平均 ▲' + perYrDelta + '名）'
          : '現員維持（±0名）';

      document.getElementById('btn-reset-actual').textContent = '現員(' + base.totalPlacedCount + '名)に戻す';

      // Share banner
      var init = PAYLOAD.initialState;
      var savedSummary = '保存時の設定: 現状' + init.startHeadcount + '人 → ' + init.goalYears + '年後に' + init.goalHeadcount + '人 ／ ' +
        (init.strategy === 'level' ? '平準化 ' + init.baseAnnualHire + '名/年' : '単年度欠員補充') +
        ' ／ 60歳減' + init.age60DropPct + '%・中途減' + Number(init.midAttritionPct).toFixed(1) + '%';
      document.getElementById('share-banner-root').innerHTML =
        '<div class="share-banner' + (modified ? ' is-modified' : '') + '">' +
          '<div>' +
            '<div style="display:flex;flex-wrap:wrap;align-items:center;gap:8px;">' +
              '<span class="badge ' + (modified ? 'badge-modified' : 'badge-saved') + '">' +
                (modified ? '✏️ 試算条件を変更中（保存時と異なります）' : '✓ 保存時の条件を表示中') +
              '</span>' +
              '<span style="color:#475569;">' + esc(savedSummary) + '</span>' +
            '</div>' +
            (PAYLOAD.shareMemo ? '<div class="share-memo">💬 共有メモ: ' + esc(PAYLOAD.shareMemo) + '</div>' : '') +
          '</div>' +
          (modified
            ? '<button type="button" id="btn-restore-saved-top" class="btn btn-amber">↺ 保存時の条件に戻す</button>'
            : '') +
        '</div>';

      var resetBtnsHtml = '';
      if (hasCustom) {
        resetBtnsHtml += '<button type="button" id="btn-clear-custom" class="btn btn-outline">↺ 個別年度の手動採用数調整をリセット</button>';
      }
      if (modified) {
        resetBtnsHtml += '<button type="button" id="btn-restore-saved" class="btn btn-amber">↺ 保存時の条件に戻す</button>';
      }
      document.getElementById('params-reset-btns').innerHTML = resetBtnsHtml;

      document.getElementById('kpi-root').innerHTML = renderKpiHtml(sim, false);

      // Tabs bar
      var tabs = [
        { id: 'trend', label: '① 退職・役職定年と人員推移' },
        { id: 'posts', label: '② 役職ポスト需給・担い手分析' },
        { id: 'pyramid', label: '③ 将来年齢ピラミッド推移' },
        { id: 'table', label: '④ 年度別採用計画表・CSV出力' }
      ];
      document.getElementById('tabs-bar-root').innerHTML = tabs.map(function(t) {
        return '<button type="button" data-tab="' + t.id + '" class="tab-btn' + (state.activeTab === t.id ? ' active' : '') + '">' + esc(t.label) + '</button>';
      }).join('');

      // Preserve active custom-year input focus if editing table
      var activeCustomYear = null;
      var selStart = null;
      if (document.activeElement && document.activeElement.getAttribute('data-custom-year')) {
        activeCustomYear = document.activeElement.getAttribute('data-custom-year');
        selStart = document.activeElement.selectionStart;
      }

      var tabHtml = '';
      if (state.activeTab === 'trend') tabHtml = renderTrendSectionHtml(sim, 'screen', false);
      else if (state.activeTab === 'posts') tabHtml = renderPostsSectionHtml(sim, 'screen', false);
      else if (state.activeTab === 'pyramid') tabHtml = renderPyramidSectionHtml(sim, false, 'screen', false);
      else tabHtml = renderScreenTableHtml(sim);
      document.getElementById('tab-panel-root').innerHTML = tabHtml;

      if (activeCustomYear) {
        var nextInput = document.querySelector('input[data-custom-year="' + activeCustomYear + '"]');
        if (nextInput) {
          nextInput.focus();
          try { if (selStart != null) nextInput.setSelectionRange(selStart, selStart); } catch (_e) {}
        }
      }

      // Print document
      var printHtml = '';
      if (state.printScope === 'all') {
        printHtml =
          '<div>' + renderPrintHeaderHtml(sim) + renderKpiHtml(sim, true) + renderTrendSectionHtml(sim, 'print-all', true) + '</div>' +
          '<div class="sim-page-break">' + renderRunningTitleHtml(sim, '役職ポスト需給・将来年齢ピラミッド') + renderPostsSectionHtml(sim, 'print-all', true) + '<div style="border-top:1px solid #cbd5e1;padding-top:10px;margin-top:10px;">' + renderPyramidSectionHtml(sim, true, 'print-all', true) + '</div></div>' +
          '<div class="sim-page-break">' + renderRunningTitleHtml(sim, '年度別採用計画・対象者一覧') + renderPrintTablesHtml(sim) + '</div>';
      } else {
        var curBody = state.activeTab === 'trend' ? renderTrendSectionHtml(sim, 'print-cur', true)
          : state.activeTab === 'posts' ? renderPostsSectionHtml(sim, 'print-cur', true)
          : state.activeTab === 'pyramid' ? renderPyramidSectionHtml(sim, false, 'print-cur', true)
          : renderPrintTablesHtml(sim);
        printHtml = '<div>' + renderPrintHeaderHtml(sim) + renderKpiHtml(sim, true) + curBody + '</div>';
      }
      document.getElementById('print-root').innerHTML = printHtml;
    }

    function bindEvents() {
      var app = document.getElementById('sim-app');
      var tipEl = document.getElementById('sim-tooltip');

      document.getElementById('ctrl-base-mode').addEventListener('change', function(e) {
        stopPlaying();
        state.baseMode = e.target.value;
        var nb = getBase();
        var cnt = Math.max(1, nb.totalPlacedCount || 1);
        state.startHeadcount = cnt;
        state.goalHeadcount = cnt;
        state.customHiresByYear = {};
        var nextSim = computeSim();
        state.baseAnnualHire = Math.min(35, Math.max(0, Math.round(nextSim.recommendedAnnualHire)));
        state.postGoalAnnualHire = Math.min(35, Math.max(0, Math.round(nextSim.postGoalRecommendedHire)));
        state.pyramidIdx = 0;
        updateUI();
      });

      document.getElementById('ctrl-print-scope').addEventListener('change', function(e) {
        state.printScope = e.target.value;
        updateUI();
      });
      document.getElementById('ctrl-binding-mode').addEventListener('change', function(e) {
        state.bindingMode = e.target.value;
        updatePageMarginCss();
      });
      document.getElementById('btn-print').addEventListener('click', function() {
        stopPlaying();
        tipEl.style.display = 'none';
        updateUI();
        setTimeout(function() { window.print(); }, 60);
      });
      document.getElementById('btn-csv').addEventListener('click', function() {
        exportCsv(computeSim(), PAYLOAD.planName, PAYLOAD.includeNames);
      });

      // Re-save HTML modal
      var resaveModal = document.getElementById('sim-resave-modal');
      document.getElementById('btn-resave').addEventListener('click', function() {
        var defaultFn = '採用計画シミュレーション_' + formatSimEraYear(PAYLOAD.targetYear) + '_' + PAYLOAD.planName;
        document.getElementById('resave-filename').value = defaultFn;
        document.getElementById('resave-memo').value = PAYLOAD.shareMemo || '';
        var namesWrap = document.getElementById('resave-names-wrap');
        var chkNames = document.getElementById('resave-include-names');
        if (PAYLOAD.includeNames) {
          namesWrap.style.display = 'block';
          chkNames.checked = true;
        } else {
          namesWrap.style.display = 'none';
          chkNames.checked = false;
        }
        resaveModal.classList.add('open');
      });
      document.getElementById('resave-cancel').addEventListener('click', function() {
        resaveModal.classList.remove('open');
      });
      document.getElementById('resave-confirm').addEventListener('click', function() {
        var rawFn = (document.getElementById('resave-filename').value || '採用計画シミュレーション').trim().replace(/\\.html?$/i, '');
        var nextMemo = (document.getElementById('resave-memo').value || '').trim();
        var keepNames = PAYLOAD.includeNames && document.getElementById('resave-include-names').checked;

        var now = new Date();
        var newSavedAt = now.getFullYear() + '/' + String(now.getMonth() + 1).padStart(2, '0') + '/' + String(now.getDate()).padStart(2, '0') + ' ' + String(now.getHours()).padStart(2, '0') + ':' + String(now.getMinutes()).padStart(2, '0');
        var nextPayload = clone(PAYLOAD);
        nextPayload.savedAt = newSavedAt;
        nextPayload.shareMemo = nextMemo;
        nextPayload.includeNames = keepNames;
        if (!keepNames) {
          ['next', 'current'].forEach(function(k) {
            if (nextPayload.bases[k] && nextPayload.bases[k].activeStaff) {
              nextPayload.bases[k].activeStaff = nextPayload.bases[k].activeStaff.map(function(s) {
                return { bFY: s.bFY, ageAtBase: s.ageAtBase, isTemp: Boolean(s.isTemp) };
              });
            }
          });
        }
        nextPayload.initialState = clone(state);
        if (!keepNames) {
          nextPayload.initialState.showNamesInTable = false;
          nextPayload.initialState.printIncludeNames = false;
        }

        var docClone = document.documentElement.cloneNode(true);
        var appClone = docClone.querySelector('#sim-app');
        if (appClone) appClone.innerHTML = '';
        var tipClone = docClone.querySelector('#sim-tooltip');
        if (tipClone) { tipClone.style.display = 'none'; tipClone.innerHTML = ''; }
        var modalClone = docClone.querySelector('#sim-resave-modal');
        if (modalClone) modalClone.classList.remove('open');
        var payloadClone = docClone.querySelector('#sim-payload');
        payloadClone.textContent = JSON.stringify(nextPayload)
          .replace(/</g, '\\\\u003c')
          .replace(/>/g, '\\\\u003e')
          .replace(/&/g, '\\\\u0026')
          .replace(/\\u2028/g, '\\\\u2028')
          .replace(/\\u2029/g, '\\\\u2029');

        var htmlStr = '<!DOCTYPE html>\\n' + docClone.outerHTML;
        var blob = new Blob([htmlStr], { type: 'text/html;charset=utf-8;' });
        var url = URL.createObjectURL(blob);
        var a = document.createElement('a');
        a.href = url;
        a.download = rawFn + '.html';
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
        resaveModal.classList.remove('open');
      });

      document.getElementById('ctrl-start-hc').addEventListener('input', function(e) {
        state.startHeadcount = Math.max(1, Number(e.target.value) || 1);
        updateUI();
      });
      document.getElementById('ctrl-goal-yrs').addEventListener('input', function(e) {
        state.goalYears = Math.max(1, Math.min(30, Number(e.target.value) || 1));
        updateUI();
      });
      document.getElementById('ctrl-goal-hc').addEventListener('input', function(e) {
        state.goalHeadcount = Math.max(1, Number(e.target.value) || 1);
        updateUI();
      });

      document.getElementById('btn-apply-rec').addEventListener('click', function() {
        var sim = computeSim();
        state.customHiresByYear = {};
        state.baseAnnualHire = Math.min(35, Math.max(0, Math.round(sim.recommendedAnnualHire)));
        state.postGoalAnnualHire = Math.min(35, Math.max(0, Math.round(sim.postGoalRecommendedHire)));
        updateUI();
      });
      document.getElementById('btn-reset-actual').addEventListener('click', function() {
        var cnt = Math.max(1, getBase().totalPlacedCount || 1);
        state.startHeadcount = cnt;
        state.goalHeadcount = cnt;
        state.customHiresByYear = {};
        var sim = computeSim();
        state.baseAnnualHire = Math.min(35, Math.max(0, Math.round(sim.recommendedAnnualHire)));
        state.postGoalAnnualHire = Math.min(35, Math.max(0, Math.round(sim.postGoalRecommendedHire)));
        updateUI();
      });

      document.getElementById('ctrl-horizon').addEventListener('change', function(e) {
        state.selectedHorizon = Number(e.target.value);
        updateUI();
      });
      document.getElementById('ctrl-strategy').addEventListener('change', function(e) {
        state.strategy = e.target.value;
        updateUI();
      });
      document.getElementById('ctrl-temp-mode').addEventListener('change', function(e) {
        state.tempMode = e.target.value;
        updateUI();
      });
      document.getElementById('ctrl-base-hire').addEventListener('input', function(e) {
        state.baseAnnualHire = Number(e.target.value);
        updateUI();
      });
      document.getElementById('ctrl-post-hire').addEventListener('input', function(e) {
        state.postGoalAnnualHire = Number(e.target.value);
        updateUI();
      });
      document.getElementById('ctrl-age60-drop').addEventListener('input', function(e) {
        state.age60DropPct = Number(e.target.value);
        updateUI();
      });
      document.getElementById('ctrl-mid-att').addEventListener('input', function(e) {
        state.midAttritionPct = Number(e.target.value);
        updateUI();
      });

      // Delegated events inside dynamic panels
      app.addEventListener('click', function(e) {
        var tabBtn = e.target.closest('[data-tab]');
        if (tabBtn) {
          stopPlaying();
          tipEl.style.display = 'none';
          state.activeTab = tabBtn.getAttribute('data-tab');
          updateUI();
          return;
        }
        var pyrModeBtn = e.target.closest('[data-pyr-mode]');
        if (pyrModeBtn) {
          stopPlaying();
          state.pyramidViewMode = pyrModeBtn.getAttribute('data-pyr-mode');
          updateUI();
          return;
        }
        if (e.target.closest('#pyr-play-btn')) {
          if (playTimer) {
            stopPlaying();
          } else {
            playTimer = setInterval(function() {
              var maxH = computeSim().horizon;
              state.pyramidIdx = (state.pyramidIdx + 1 > maxH) ? 0 : state.pyramidIdx + 1;
              updateUI();
            }, 650);
          }
          updateUI();
          return;
        }
        if (e.target.closest('#btn-restore-saved') || e.target.closest('#btn-restore-saved-top')) {
          stopPlaying();
          var curTab = state.activeTab;
          state = clone(PAYLOAD.initialState);
          state.activeTab = curTab;
          updateUI();
          return;
        }
        if (e.target.closest('#btn-clear-custom')) {
          state.customHiresByYear = {};
          updateUI();
          return;
        }
        if (e.target.closest('#tbl-csv-btn')) {
          exportCsv(computeSim(), PAYLOAD.planName, PAYLOAD.includeNames);
          return;
        }
      });

      app.addEventListener('input', function(e) {
        if (e.target.id === 'pyr-idx-slider') {
          state.pyramidIdx = Number(e.target.value);
          updateUI();
          return;
        }
        var yrAttr = e.target.getAttribute('data-custom-year');
        if (yrAttr) {
          var v = Math.max(0, Number(e.target.value) || 0);
          state.customHiresByYear = Object.assign({}, state.customHiresByYear);
          state.customHiresByYear[Number(yrAttr)] = v;
          updateUI();
        }
      });

      app.addEventListener('change', function(e) {
        if (e.target.id === 'chk-show-names') {
          state.showNamesInTable = e.target.checked;
          updateUI();
        } else if (e.target.id === 'chk-print-names') {
          state.printIncludeNames = e.target.checked;
          updateUI();
        }
      });

      app.addEventListener('mousemove', function(e) {
        var grp = e.target.closest('.sim-hover-group');
        if (!grp) {
          tipEl.style.display = 'none';
          return;
        }
        var html = grp.getAttribute('data-tip');
        if (!html) return;
        tipEl.innerHTML = html;
        tipEl.style.display = 'block';
        var pad = 14;
        var maxW = 340;
        var x = e.clientX + pad;
        var y = e.clientY + pad;
        if (x + maxW > window.innerWidth - 12) x = e.clientX - maxW - pad;
        if (y + 190 > window.innerHeight - 12) y = Math.max(12, e.clientY - 180);
        tipEl.style.left = Math.max(12, x) + 'px';
        tipEl.style.top = Math.max(12, y) + 'px';
      });

      app.addEventListener('mouseleave', function() {
        tipEl.style.display = 'none';
      });
    }

    mountShell();
    bindEvents();
    updateUI();
  })();
  </script>
</body>
</html>`;
}

export function downloadSimulatorHtml({
  fileName,
  ownerDocument,
  ...htmlArgs
}) {
  const htmlContent = buildSimulatorStandaloneHtml(htmlArgs);
  const cleanName = String(fileName || '採用計画シミュレーション').trim().replace(/\.html?$/i, '') || '採用計画シミュレーション';
  const doc = ownerDocument || document;
  const blob = new Blob([htmlContent], { type: 'text/html;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = doc.createElement('a');
  a.href = url;
  a.download = `${cleanName}.html`;
  doc.body.appendChild(a);
  a.click();
  doc.body.removeChild(a);
  URL.revokeObjectURL(url);
}
