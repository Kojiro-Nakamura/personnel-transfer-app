import {
  getGradeLevel,
  getEraSuffix,
  getEraFormattedYear,
  sortEmployeeList
} from '../../../utils/helpers.js';
import { GRADE_OPTIONS } from '../../../constants/config.js';

export const SELECT_COL_WIDTH = 36;
export const NAME_COL_WIDTH = 132;
export const PINNED_WIDTH = SELECT_COL_WIDTH + NAME_COL_WIDTH; // 168

export const GROUP_HEADER_HEIGHT = 26;
export const COL_HEADER_HEIGHT = 32;
export const HEADER_HEIGHT = GROUP_HEADER_HEIGHT + COL_HEADER_HEIGHT; // 58

export const ROW_HEIGHT_COMPACT = 38;
export const ROW_HEIGHT_PROMO = 56;

export const OVERSCAN_ROWS = 6;
export const OVERSCAN_COLS = 3;

export const PROMO_KEYS = [
  'hireDate',
  'promoYearChief',
  'promoYearAssistant1',
  'promoYearAssistant2',
  'promoYearAssistant3',
  'promoYearSecHead',
  'promoYearDivHead',
  'promoYearDeputyHead',
  'promoYearDeptHead'
];

export const PROMO_EDIT_KEYS = PROMO_KEYS.slice(1);

const PROMO_KEY_SET = new Set(PROMO_EDIT_KEYS);
const GENDER_OPTIONS = ['', '男', '女'];

export const buildDeptLookup = (departments = []) => {
  const deptById = new Map();
  const detailById = new Map();
  const regularDepts = [];

  for (let i = 0; i < departments.length; i++) {
    const dept = departments[i];
    if (!dept) continue;
    deptById.set(dept.id, dept);
    if (dept.type === 'regular') {
      regularDepts.push(dept);
    }

    const postById = new Map();
    const posts = dept.posts || [];
    for (let j = 0; j < posts.length; j++) {
      postById.set(posts[j].id, posts[j]);
    }

    const groupById = new Map();
    const groups = dept.groups || [];
    for (let j = 0; j < groups.length; j++) {
      const grp = groups[j];
      const gpById = new Map();
      const gPosts = grp.posts || [];
      for (let k = 0; k < gPosts.length; k++) {
        gpById.set(gPosts[k].id, gPosts[k]);
      }
      groupById.set(grp.id, { group: grp, postById: gpById });
    }

    detailById.set(dept.id, { dept, postById, groupById });
  }

  return { deptById, detailById, regularDepts };
};

export const formatPlacementDisplay = (deptLookup, deptId, postId, groupId, groupPostId, isNext) => {
  const subDisabled = !deptId || deptId === 'unassigned' || deptId === 'retired';
  let deptLabel = '';
  if (!deptId || deptId === 'unassigned') {
    deptLabel = '配置待ち';
  } else if (deptId === 'retired') {
    deptLabel = '退職・転出';
  } else {
    const dept = deptLookup?.deptById?.get(deptId);
    if (dept) {
      deptLabel = isNext
        ? (dept.nextName && dept.nextName !== dept.name ? `${dept.name} / ${dept.nextName}` : (dept.nextName || dept.name))
        : dept.name;
    }
  }

  let subLabel = '（未配置/直属）';
  if (!subDisabled) {
    const detail = deptLookup?.detailById?.get(deptId);
    if (detail) {
      if (postId) {
        const p = detail.postById.get(postId);
        if (p) {
          subLabel = isNext
            ? (p.nextName && p.nextName !== p.name ? `${p.name} / ${p.nextName}` : (p.nextName || p.name))
            : p.name;
        }
      } else if (groupId) {
        const gInfo = detail.groupById.get(groupId);
        if (gInfo) {
          const g = gInfo.group;
          if (groupPostId) {
            const gp = gInfo.postById.get(groupPostId);
            if (gp) {
              const gName = isNext
                ? (g.nextName && g.nextName !== g.name ? `${g.name} / ${g.nextName}` : (g.nextName || g.name))
                : g.name;
              const gpName = isNext
                ? (gp.nextName && gp.nextName !== gp.name ? `${gp.name} / ${gp.nextName}` : (gp.nextName || gp.name))
                : gp.name;
              subLabel = `■ ${gName} - ${gpName}`;
            }
          } else {
            subLabel = `└ ${isNext ? (g.nextName || g.name) : g.name}（班員）`;
          }
        }
      }
    }
  }

  return { deptLabel, subLabel, subDisabled };
};

export const formatTargetYearHistory = (deptLookup, emp) => {
  const detail = deptLookup?.detailById?.get(emp.departmentId);
  if (!detail) return '';
  const nDept = detail.dept;
  if (!nDept || nDept.id === 'unassigned' || nDept.id === 'retired') return '';

  let s = nDept.name;
  if (emp.postId) {
    const p = detail.postById.get(emp.postId);
    if (p) s += `（${p.name}）`;
  } else if (emp.groupId) {
    const gInfo = detail.groupById.get(emp.groupId);
    if (gInfo) {
      s += ` ${gInfo.group.name}`;
      if (emp.groupPostId) {
        const gp = gInfo.postById.get(emp.groupPostId);
        if (gp) s += `（${gp.name}）`;
      }
    }
  }
  return s;
};

export const hasAnyPromoData = (emp) => {
  if (!emp) return false;
  for (let i = 0; i < PROMO_EDIT_KEYS.length; i++) {
    if (emp[PROMO_EDIT_KEYS[i]]) return true;
  }
  return false;
};

export const computePromoMeta = (emp, targetYear) => {
  const hireYear = emp.hireDate ? String(emp.hireDate).substring(0, 4) : '';
  const diffs = {};
  const eras = {};

  let prevYear = NaN;
  const hireStr = emp.hireDate ? String(emp.hireDate) : '';
  if (hireStr) {
    const hy = parseInt(hireStr.split('-')[0], 10);
    if (!isNaN(hy)) prevYear = hy;
  }

  for (let i = 0; i < PROMO_EDIT_KEYS.length; i++) {
    const key = PROMO_EDIT_KEYS[i];
    const raw = emp[key];
    if (raw) {
      const str = String(raw);
      const parts = str.split('-');
      eras[key] = getEraSuffix(parts[0]);
      const currY = parseInt(parts[0], 10);
      if (!isNaN(currY) && !isNaN(prevYear)) {
        const d = currY - prevYear;
        diffs[key] = d >= 0 ? d : 0;
      } else {
        diffs[key] = null;
      }
      if (!isNaN(currY)) {
        prevYear = currY;
      }
    } else {
      diffs[key] = null;
      eras[key] = '';
    }
  }

  let finalPrevY = NaN;
  for (let i = PROMO_KEYS.length - 1; i >= 0; i--) {
    const k = PROMO_KEYS[i];
    const y = k === 'hireDate'
      ? (emp.hireDate ? parseInt(String(emp.hireDate).substring(0, 4), 10) : NaN)
      : parseInt(emp[k] || 'NaN', 10);
    if (!isNaN(y)) {
      finalPrevY = y;
      break;
    }
  }
  const finalDiff = !isNaN(finalPrevY) ? targetYear - finalPrevY + 1 : null;

  return { hireYear, diffs, eras, finalDiff };
};

export const computeHistoryYears = (emps, importData, targetYear) => {
  let min = new Date().getFullYear();
  let max = min + 1;
  let hasHistory = false;

  const scanEmpList = (list) => {
    if (!list) return;
    for (let i = 0; i < list.length; i++) {
      const hist = list[i]?.history;
      if (hist && hist.length > 0) {
        hasHistory = true;
        for (let j = 0; j < hist.length; j++) {
          const y = hist[j].year;
          if (y < min) min = y;
          if (y > max) max = y;
        }
      }
    }
  };

  scanEmpList(emps);
  if (importData) {
    scanEmpList(importData.additions);
    scanEmpList(importData.updates);
  }

  if (targetYear) {
    hasHistory = true;
    if (targetYear < min) min = targetYear;
    if (targetYear > max) max = targetYear;
  }

  if (!hasHistory) {
    min = new Date().getFullYear() - 5;
  }

  return Array.from({ length: max - min + 1 }, (_, i) => min + i);
};

export const mergeImportHistoryYears = (baseYears, importData, targetYear) => {
  if (!importData) return baseYears;
  let min = baseYears.length > 0 ? baseYears[0] : new Date().getFullYear();
  let max = baseYears.length > 0 ? baseYears[baseYears.length - 1] : min + 1;
  let changed = false;

  const scanEmpList = (list) => {
    if (!list) return;
    for (let i = 0; i < list.length; i++) {
      const hist = list[i]?.history;
      if (hist && hist.length > 0) {
        for (let j = 0; j < hist.length; j++) {
          const y = hist[j].year;
          if (y < min) { min = y; changed = true; }
          if (y > max) { max = y; changed = true; }
        }
      }
    }
  };

  scanEmpList(importData.additions);
  scanEmpList(importData.updates);

  if (targetYear) {
    if (targetYear < min) { min = targetYear; changed = true; }
    if (targetYear > max) { max = targetYear; changed = true; }
  }

  if (!changed) return baseYears;
  return Array.from({ length: max - min + 1 }, (_, i) => min + i);
};

export const buildColumnsAndGroups = (historyYears, targetYear) => {
  const specs = [
    // 基本情報 (9 cols)
    { key: 'furigana', label: 'フリガナ', width: 130, sortKey: 'furigana', kind: 'text', align: 'left', editable: true, group: 'basic', headerBg: 'bg-slate-100', cellBg: '' },
    { key: 'employeeNumber', label: '職員番号', width: 82, sortKey: 'employeeNumber', kind: 'text', align: 'center', editable: true, group: 'basic', headerBg: 'bg-slate-100', cellBg: '' },
    { key: 'gender', label: '性別', width: 56, sortKey: 'gender', kind: 'select', align: 'center', editable: true, options: GENDER_OPTIONS, group: 'basic', headerBg: 'bg-slate-100', cellBg: '' },
    { key: 'birthDate', label: '生年月日', width: 100, sortKey: 'birthDate', kind: 'date', placeholder: 'YYYY-MM-DD', align: 'center', editable: true, group: 'basic', headerBg: 'bg-slate-100', cellBg: '' },
    { key: 'education', label: '最終学歴', width: 112, sortKey: 'education', kind: 'text', align: 'center', editable: true, group: 'basic', headerBg: 'bg-slate-100', cellBg: '' },
    { key: 'hireDate', label: '採用年月日', width: 100, sortKey: 'hireDate', kind: 'date', placeholder: 'YYYY-MM-DD', align: 'center', editable: true, group: 'basic', headerBg: 'bg-slate-100', cellBg: '' },
    { key: 'note', label: '特記事項', width: 130, sortKey: 'note', kind: 'text', hasTooltip: true, align: 'center', editable: true, group: 'basic', headerBg: 'bg-slate-100', cellBg: '' },
    { key: 'desiredAssignment', label: '配属希望', width: 130, sortKey: 'desiredAssignment', kind: 'text', hasTooltip: true, align: 'center', editable: true, group: 'basic', headerBg: 'bg-slate-100', cellBg: '' },
    { key: 'specialCircumstances', label: '特殊事情', width: 130, sortKey: 'specialCircumstances', kind: 'text', hasTooltip: true, align: 'center', editable: true, group: 'basic', headerBg: 'bg-slate-100', cellBg: '', groupEnd: true },

    // 今年度 (7 cols)
    { key: 'currentPlacement', label: '配置先', width: 248, sortKey: 'currentDeptId', kind: 'placement', isNext: false, editable: true, group: 'current', headerBg: 'bg-slate-100', cellBg: 'bg-slate-50/40' },
    { key: 'currentTitle', label: '職名', width: 108, sortKey: 'currentTitle', kind: 'text', align: 'center', editable: true, group: 'current', headerBg: 'bg-slate-100', cellBg: 'bg-slate-50/40' },
    { key: 'currentGrade', label: '級', width: 148, sortKey: 'currentGrade', kind: 'select', align: 'center', editable: true, options: GRADE_OPTIONS, group: 'current', headerBg: 'bg-slate-100', cellBg: 'bg-slate-50/40' },
    { key: 'currentYears', label: '年数', width: 50, sortKey: 'currentYears', kind: 'years', isNext: false, align: 'center', editable: false, group: 'current', headerBg: 'bg-slate-100', cellBg: 'bg-slate-50/40' },
    { key: 'currentSkillsStr', label: '詳細', width: 116, sortKey: 'currentSkillsStr', kind: 'text', placeholder: '派1+治1、1+1など', align: 'center', editable: true, group: 'current', headerBg: 'bg-slate-100', cellBg: 'bg-slate-50/40' },
    { key: 'currentEmploymentType', label: '備考', width: 124, sortKey: 'currentEmploymentType', kind: 'remark', placeholder: '臨任No.1など', align: 'center', editable: true, group: 'current', headerBg: 'bg-slate-100', cellBg: 'bg-slate-50/40' },
    { key: 'currentExclude', label: '他カウント除外', width: 96, sortKey: 'currentExclude', kind: 'exclude', placeholder: '事務職など', listId: 'exclude-list-bulk', align: 'center', editable: true, group: 'current', headerBg: 'bg-slate-100', cellBg: 'bg-slate-50/40', groupEnd: true },

    // 来年度 (7 cols)
    { key: 'nextPlacement', label: '配置先', width: 248, sortKey: 'departmentId', kind: 'placement', isNext: true, editable: true, group: 'next', headerBg: 'bg-[#eef4fc]', cellBg: 'bg-blue-50/30' },
    { key: 'nextTitle', label: '職名', width: 108, sortKey: 'nextTitle', kind: 'text', align: 'center', editable: true, group: 'next', headerBg: 'bg-[#eef4fc]', cellBg: 'bg-blue-50/30' },
    { key: 'nextGrade', label: '級', width: 148, sortKey: 'nextGrade', kind: 'select', align: 'center', editable: true, options: GRADE_OPTIONS, group: 'next', headerBg: 'bg-[#eef4fc]', cellBg: 'bg-blue-50/30' },
    { key: 'nextYears', label: '年数', width: 50, sortKey: 'nextYears', kind: 'years', isNext: true, align: 'center', editable: false, group: 'next', headerBg: 'bg-[#eef4fc]', cellBg: 'bg-blue-50/30' },
    { key: 'nextSkillsStr', label: '詳細', width: 116, sortKey: 'nextSkillsStr', kind: 'text', placeholder: '派1+治1、1+1など', align: 'center', editable: true, group: 'next', headerBg: 'bg-[#eef4fc]', cellBg: 'bg-blue-50/30' },
    { key: 'nextEmploymentType', label: '備考', width: 124, sortKey: 'nextEmploymentType', kind: 'remark', placeholder: '臨任No.1など', align: 'center', editable: true, group: 'next', headerBg: 'bg-[#eef4fc]', cellBg: 'bg-blue-50/30' },
    { key: 'nextExclude', label: '他カウント除外', width: 96, sortKey: 'nextExclude', kind: 'exclude', placeholder: '事務職など', listId: 'exclude-list-bulk', align: 'center', editable: true, group: 'next', headerBg: 'bg-[#eef4fc]', cellBg: 'bg-blue-50/30', groupEnd: true },

    // 昇進年度 (10 cols)
    { key: 'promoHireYear', label: '採用', width: 58, sortKey: 'hireDate', kind: 'promoHireYear', editable: false, group: 'promo', headerBg: 'bg-[#fbf0fc]', cellBg: 'bg-fuchsia-50/30' },
    { key: 'promoYearChief', label: '係長級(主査)', width: 114, sortKey: 'promoYearChief', kind: 'promo', placeholder: 'YYYY-MM-DD', editable: true, group: 'promo', headerBg: 'bg-[#fbf0fc]', cellBg: 'bg-fuchsia-50/30', multiLineHeader: true },
    { key: 'promoYearAssistant1', label: '補佐級I(主任)', width: 114, sortKey: 'promoYearAssistant1', kind: 'promo', placeholder: 'YYYY-MM-DD', editable: true, group: 'promo', headerBg: 'bg-[#fbf0fc]', cellBg: 'bg-fuchsia-50/30', multiLineHeader: true },
    { key: 'promoYearAssistant2', label: '補佐級II(班長)', width: 114, sortKey: 'promoYearAssistant2', kind: 'promo', placeholder: 'YYYY-MM-DD', editable: true, group: 'promo', headerBg: 'bg-[#fbf0fc]', cellBg: 'bg-fuchsia-50/30', multiLineHeader: true },
    { key: 'promoYearAssistant3', label: '補佐級III', width: 114, sortKey: 'promoYearAssistant3', kind: 'promo', placeholder: 'YYYY-MM-DD', editable: true, group: 'promo', headerBg: 'bg-[#fbf0fc]', cellBg: 'bg-fuchsia-50/30', multiLineHeader: true },
    { key: 'promoYearSecHead', label: '課長級', width: 114, sortKey: 'promoYearSecHead', kind: 'promo', placeholder: 'YYYY-MM-DD', editable: true, group: 'promo', headerBg: 'bg-[#fbf0fc]', cellBg: 'bg-fuchsia-50/30', multiLineHeader: true },
    { key: 'promoYearDivHead', label: '所属長級', width: 114, sortKey: 'promoYearDivHead', kind: 'promo', placeholder: 'YYYY-MM-DD', editable: true, group: 'promo', headerBg: 'bg-[#fbf0fc]', cellBg: 'bg-fuchsia-50/30', multiLineHeader: true },
    { key: 'promoYearDeputyHead', label: '次長級', width: 114, sortKey: 'promoYearDeputyHead', kind: 'promo', placeholder: 'YYYY-MM-DD', editable: true, group: 'promo', headerBg: 'bg-[#fbf0fc]', cellBg: 'bg-fuchsia-50/30', multiLineHeader: true },
    { key: 'promoYearDeptHead', label: '部長級', width: 114, sortKey: 'promoYearDeptHead', kind: 'promo', placeholder: 'YYYY-MM-DD', editable: true, group: 'promo', headerBg: 'bg-[#fbf0fc]', cellBg: 'bg-fuchsia-50/30', multiLineHeader: true },
    { key: 'promoNextDiff', label: '来年度', width: 68, sortKey: '', kind: 'promoNextDiff', editable: false, group: 'promo', headerBg: 'bg-[#fbf0fc]', cellBg: 'bg-fuchsia-50/30', groupEnd: historyYears.length > 0 }
  ];

  for (let i = 0; i < historyYears.length; i++) {
    const year = historyYears[i];
    specs.push({
      key: `hist_${year}`,
      label: getEraFormattedYear(year),
      width: 84,
      sortKey: `hist_${year}`,
      kind: 'history',
      year,
      isTargetYear: year === targetYear,
      hasTooltip: true,
      editable: year !== targetYear,
      group: 'history',
      headerBg: 'bg-[#ecf9f3] text-[10px]',
      cellBg: 'bg-emerald-50/30'
    });
  }

  let cursor = PINNED_WIDTH;
  const colLefts = new Array(specs.length);
  const colByKey = new Map();
  const editableColKeys = ['name'];

  const groupMeta = {
    basic: { key: 'basic', label: '基本情報', className: 'bg-slate-200 text-slate-700 border-r border-slate-300', start: Infinity, end: -Infinity },
    current: { key: 'current', label: '今年度', className: 'bg-slate-100 text-slate-700 border-r border-slate-300', start: Infinity, end: -Infinity },
    next: { key: 'next', label: '来年度', className: 'bg-[#dceafd] text-[#065084] border-r border-slate-300', start: Infinity, end: -Infinity },
    promo: { key: 'promo', label: '昇進年度 (西暦(和暦))', className: 'bg-[#f4defa] text-fuchsia-900 border-r border-slate-300', start: Infinity, end: -Infinity },
    history: { key: 'history', label: '履歴', className: 'bg-[#dcf6e8] text-emerald-900', start: Infinity, end: -Infinity }
  };

  const scrollableCols = specs.map((spec, idx) => {
    const col = { ...spec, index: idx, left: cursor };
    colLefts[idx] = cursor;
    cursor += spec.width;
    colByKey.set(spec.key, col);
    if (spec.editable) {
      editableColKeys.push(spec.key);
    }
    const gm = groupMeta[spec.group];
    if (gm) {
      if (col.left < gm.start) gm.start = col.left;
      if (col.left + col.width > gm.end) gm.end = col.left + col.width;
    }
    return col;
  });

  const groups = ['basic', 'current', 'next', 'promo', 'history']
    .map(k => groupMeta[k])
    .filter(gm => gm.start < gm.end)
    .map(gm => ({
      key: gm.key,
      label: gm.label,
      left: gm.start,
      width: gm.end - gm.start,
      className: gm.className
    }));

  return {
    scrollableCols,
    colLefts,
    colByKey,
    groups,
    editableColKeys,
    totalWidth: cursor
  };
};

export const sortBulkEmployees = (emps, sortConfig, targetYear, deptLookup) => {
  if (!sortConfig || !sortConfig.key) {
    return sortEmployeeList(emps, targetYear);
  }

  const key = sortConfig.key;
  const dir = sortConfig.direction === 'asc' ? 1 : -1;

  if (key.startsWith('hist_')) {
    const year = parseInt(key.replace('hist_', ''), 10);
    const isTarget = year === targetYear;
    const decorated = emps.map((emp) => {
      let val = '';
      if (isTarget) {
        val = formatTargetYearHistory(deptLookup, emp);
      } else {
        const h = (emp.history || []).find(item => Number(item.year) === year);
        val = h ? h.department : '';
      }
      return { emp, val };
    });
    decorated.sort((a, b) => (a.val < b.val ? -dir : a.val > b.val ? dir : 0));
    return decorated.map(d => d.emp);
  }

  if (key === 'currentGrade' || key === 'nextGrade') {
    const decorated = emps.map(emp => ({ emp, val: getGradeLevel(emp[key] || '') }));
    decorated.sort((a, b) => (a.val < b.val ? -dir : a.val > b.val ? dir : 0));
    return decorated.map(d => d.emp);
  }

  if (PROMO_KEY_SET.has(key)) {
    const decorated = emps.map(emp => ({ emp, val: parseInt(emp[key] || '', 10) || 0 }));
    decorated.sort((a, b) => (a.val < b.val ? -dir : a.val > b.val ? dir : 0));
    return decorated.map(d => d.emp);
  }

  if (key.includes('Years')) {
    const decorated = emps.map(emp => ({ emp, val: Number(emp[key]) || 0 }));
    decorated.sort((a, b) => (a.val < b.val ? -dir : a.val > b.val ? dir : 0));
    return decorated.map(d => d.emp);
  }

  const decorated = emps.map(emp => ({ emp, val: emp[key] || '' }));
  decorated.sort((a, b) => (a.val < b.val ? -dir : a.val > b.val ? dir : 0));
  return decorated.map(d => d.emp);
};

export const findStartIndex = (offsets, value) => {
  const len = offsets.length;
  if (len === 0) return 0;
  let lo = 0;
  let hi = len - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (offsets[mid] <= value) lo = mid;
    else hi = mid - 1;
  }
  return lo;
};

export const findEndIndex = (offsets, endValue) => {
  const len = offsets.length;
  if (len === 0) return -1;
  let lo = 0;
  let hi = len - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (offsets[mid] < endValue) lo = mid;
    else hi = mid - 1;
  }
  return lo;
};
