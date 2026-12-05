import {
  traverseOrgTree,
  getCounts,
  formatCountTransition,
  calculateAge,
  isPromotedGrade,
  getPromotedBgColorCode,
  generateGradeSummary,
  getMaxDeptLevel,
  getMaxGroupLevel,
  getGradeLevel,
  getEraFormattedYear,
  getEraSuffix
} from './helpers.js';
import { GRADE_LEVELS, GRADE_OPTIONS } from '../constants/config.js';
import { APP_VERSION } from '../constants/version.js';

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

function detectRemarkKind(remark) {
  if (!remark) return '';
  const s = String(remark);
  if (s.includes('休職')) return 'leave';
  if (s.includes('定年前再任短') || s.includes('定年前') || s.includes('再任短') || s.includes('再短') || (s.includes('短時間') && s.includes('再任'))) return 'short';
  if (s.includes('役職定年')) return 'age-limit';
  if (s.includes('再任用') || s.includes('再フル')) return 'reemploy';
  if (s.includes('育代')) return 'childcare';
  if (s.includes('臨任') || s.includes('臨時')) return 'temp';
  if (s.includes('新採')) return 'newhire';
  return 'other';
}

function computeStructuredStats(emps, isNext) {
  const counts = {};
  let total = 0;
  let excludeCount = 0;
  const remarks = {
    '臨任': 0,
    '役職定年': 0,
    '再任用': 0,
    '定年前再任時短': 0,
    '新採': 0,
    '育代': 0,
    '休職中': 0
  };

  emps.forEach(emp => {
    const deptId = isNext ? emp.departmentId : emp.currentDeptId;
    if (!deptId || deptId === 'unassigned' || deptId === 'retired') return;

    const r = String((isNext ? emp.nextEmploymentType : emp.currentEmploymentType) || '').trim();
    if (r) {
      if (r.includes('臨任') || r.includes('臨時')) remarks['臨任']++;
      else if (r.includes('役職定年')) remarks['役職定年']++;
      else if (r.includes('定年前再任短') || r.includes('定年前') || r.includes('再任短') || r.includes('再短') || (r.includes('短時間') && r.includes('再任'))) remarks['定年前再任時短']++;
      else if (r.includes('再任用') || r.includes('再フル')) remarks['再任用']++;
      else if (r.includes('新採')) remarks['新採']++;
      else if (r.includes('育代')) remarks['育代']++;
      else if (r.includes('休職')) remarks['休職中']++;
    }

    const excludeVal = isNext ? emp.nextExclude : emp.currentExclude;
    if (excludeVal && excludeVal.trim() !== '') {
      excludeCount++;
      return;
    }

    const grade = (isNext ? emp.nextGrade : emp.currentGrade) || '一般';
    counts[grade] = (counts[grade] || 0) + 1;
    total++;
  });

  const sumOf = (list) => list.reduce((s, g) => s + (counts[g] || 0), 0);
  const upperSubtotal = sumOf(['部長級', '次長級', '所属長級', '課長級']);
  const leaderSubtotal = upperSubtotal + sumOf(['補佐級III(補佐兼班長)', '補佐級II(班長)']);

  return {
    total,
    excludeCount,
    upperSubtotal,
    leaderSubtotal,
    counts,
    remarks
  };
}

function buildEmployeePlacementMap(employees, departments, targetYear) {
  const deptById = new Map();
  (departments || []).forEach(d => {
    if (d && d.id) deptById.set(d.id, d);
  });

  const formatLoc = (deptId, postId, groupId, groupPostId, isNext) => {
    if (!deptId || deptId === 'unassigned') {
      return { full: '未配置', short: '未配置', deptKey: '【未配置】' };
    }
    if (deptId === 'retired') {
      return { full: '退職・転出', short: '退職・転出', deptKey: '【退職】' };
    }
    const dept = deptById.get(deptId);
    if (!dept) {
      return { full: '未配置', short: '未配置', deptKey: '【未配置】' };
    }
    const dName = isNext ? (dept.nextName || dept.name) : dept.name;
    let detail = '';
    let subShort = dName;

    if (postId) {
      const p = (dept.posts || []).find(x => x.id === postId);
      const pName = p ? (isNext ? (p.nextName || p.name) : p.name) : '';
      if (pName) {
        detail = `（${pName}）`;
        subShort = `${dName}・${pName}`;
      }
    } else if (groupId) {
      const g = (dept.groups || []).find(x => x.id === groupId);
      const gName = g ? (isNext ? (g.nextName || g.name) : g.name) : '';
      if (gName) {
        const gp = groupPostId ? (g.posts || []).find(x => x.id === groupPostId) : null;
        const gpName = gp ? (isNext ? (gp.nextName || gp.name) : gp.name) : '';
        if (gpName) {
          detail = ` ${gName}（${gpName}）`;
          subShort = `${gName}・${gpName}`;
        } else {
          detail = ` ${gName}`;
          subShort = `${dName} ${gName}`;
        }
      }
    }

    return {
      full: `${dName}${detail}`,
      short: dName,
      subShort,
      deptKey: dept.id
    };
  };

  const map = {};
  (employees || []).forEach(emp => {
    if (!emp || !emp.id) return;
    const currLoc = formatLoc(emp.currentDeptId, emp.currentPostId, emp.currentGroupId, emp.currentGroupPostId, false);
    const nextLoc = formatLoc(emp.departmentId, emp.postId, emp.groupId, emp.groupPostId, true);

    const isCurrRegular = Boolean(emp.currentDeptId && emp.currentDeptId !== 'unassigned' && emp.currentDeptId !== 'retired' && deptById.has(emp.currentDeptId));
    const isNextRegular = Boolean(emp.departmentId && emp.departmentId !== 'unassigned' && emp.departmentId !== 'retired' && deptById.has(emp.departmentId));
    const isSameDept = Boolean(isCurrRegular && isNextRegular && emp.currentDeptId === emp.departmentId);
    const isSameSlot = Boolean(
      isSameDept &&
      (emp.currentPostId || null) === (emp.postId || null) &&
      (emp.currentGroupId || null) === (emp.groupId || null) &&
      (emp.currentGroupPostId || null) === (emp.groupPostId || null)
    );
    const promoted = isPromotedGrade(emp.currentGrade, emp.nextGrade);
    const promoColor = promoted ? getPromotedBgColorCode(emp.nextGrade) : '';

    let moveType = 'stay';
    if (emp.departmentId === 'retired') moveType = 'retire';
    else if (!emp.departmentId || emp.departmentId === 'unassigned') moveType = 'unassign';
    else if (!isCurrRegular) moveType = 'newly_placed';
    else if (!isSameDept) moveType = 'transfer';
    else if (!isSameSlot) moveType = 'intra';

    let outHint = '';
    if (moveType === 'retire') outHint = '退職・転出';
    else if (moveType === 'unassign') outHint = '未配置';
    else if (moveType === 'transfer') outHint = `${nextLoc.short}へ`;
    else if (moveType === 'intra') outHint = `課内（${nextLoc.subShort}）へ`;

    let inHint = '';
    if (moveType === 'newly_placed') {
      const r = String(emp.nextEmploymentType || emp.currentEmploymentType || '');
      inHint = r.includes('新採') ? '新規採用' : `${currLoc.short}より`;
    } else if (moveType === 'transfer') {
      inHint = `${currLoc.short}より`;
    } else if (moveType === 'intra') {
      inHint = `課内異動`;
    }

    const currAge = emp.birthDate ? calculateAge(emp.birthDate, targetYear - 1) : '';
    const nextAge = emp.birthDate ? calculateAge(emp.birthDate, targetYear) : '';

    map[emp.id] = {
      id: emp.id,
      name: emp.name || '',
      currAge: currAge !== '' ? `${currAge}歳` : '',
      nextAge: nextAge !== '' ? `${nextAge}歳` : '',
      currGrade: emp.currentGrade || '',
      nextGrade: emp.departmentId === 'retired' ? '' : (emp.nextGrade || ''),
      currTitle: emp.currentTitle || '',
      nextTitle: emp.departmentId === 'retired' ? '' : (emp.nextTitle || ''),
      currLoc: currLoc.full,
      nextLoc: nextLoc.full,
      currDeptKey: currLoc.deptKey,
      nextDeptKey: nextLoc.deptKey,
      isSameDept,
      isSameSlot,
      isPromoted: promoted && emp.departmentId !== 'retired',
      promoColor: emp.departmentId === 'retired' ? '' : promoColor,
      moveType,
      outHint,
      inHint
    };
  });

  return map;
}

export function buildPlanStandaloneHtml({
  fileName,
  showCount = true,
  targetYear,
  planName = '',
  employees = [],
  departments = [],
  notes = [],
  filterLevel = 0,
  deptMap,
  currMap,
  nextMap
}) {
  const dateObj = new Date();
  const printDate = `${dateObj.getFullYear()}年${dateObj.getMonth() + 1}月${dateObj.getDate()}日 ${String(dateObj.getHours()).padStart(2, '0')}:${String(dateObj.getMinutes()).padStart(2, '0')}`;

  const cleanBaseName = String(fileName || '人事異動案').replace(/\.html$/i, '');
  const currEraFull = getEraFormattedYear(targetYear - 1);
  const nextEraFull = getEraFormattedYear(targetYear);
  const nextEraShort = getEraSuffix(targetYear) || `R${targetYear - 2018}`;

  const notesByTarget = new Map();
  (notes || []).forEach(n => {
    if (n && n.targetId && n.text) {
      notesByTarget.set(n.targetId, String(n.text));
    }
  });

  const empMetaMap = buildEmployeePlacementMap(employees, departments, targetYear);

  const getYearsStr = (emp, isNext) => {
    if (!emp) return '';
    const years = isNext ? emp.nextYears : emp.currentYears;
    const skills = isNext ? emp.nextSkills : emp.currentSkills;
    if (years === undefined || years === null || years === '') return '';
    return skills?.length ? `${years}年(${skills.join('、')})` : `${years}年`;
  };

  const getAgeStr = (emp, isNext) => {
    if (!emp || !emp.birthDate) return '';
    const age = calculateAge(emp.birthDate, isNext ? targetYear : targetYear - 1);
    return age !== '' ? `${age}歳` : '';
  };

  const serializeSideEmp = (emp, isNext) => {
    if (!emp) return null;
    const meta = empMetaMap[emp.id] || {};
    const isNextRetired = Boolean(isNext && emp.departmentId === 'retired');
    const grade = isNext ? (emp.nextGrade || '') : (emp.currentGrade || '');
    const title = isNext ? (emp.nextTitle || '') : (emp.currentTitle || '');
    const note = String((isNext ? emp.nextEmploymentType : emp.currentEmploymentType) || '');
    const exclude = String((isNext ? emp.nextExclude : emp.currentExclude) || '');
    const yearsNum = Number(isNext ? emp.nextYears : emp.currentYears) || 0;
    const promoted = Boolean(isNext && !isNextRetired && isPromotedGrade(emp.currentGrade, emp.nextGrade));
    const promoColor = promoted ? getPromotedBgColorCode(emp.nextGrade) : '';

    return {
      id: emp.id,
      name: emp.name || '',
      title,
      grade,
      gradeLvl: grade ? getGradeLevel(grade) : 0,
      age: getAgeStr(emp, isNext),
      yearsNum,
      years: getYearsStr(emp, isNext),
      note,
      remarkKind: detectRemarkKind(note),
      exclude,
      isPromoted: promoted,
      promoColor,
      moveType: meta.moveType || 'stay',
      hint: isNext ? (meta.inHint || '') : (meta.outHint || '')
    };
  };

  const computePoolMaxLevel = (currArr = [], nextArr = []) => {
    let maxLvl = 0;
    currArr.forEach(e => {
      if (e && e.currentGrade) maxLvl = Math.max(maxLvl, getGradeLevel(e.currentGrade));
    });
    nextArr.forEach(e => {
      if (e && e.nextGrade) maxLvl = Math.max(maxLvl, getGradeLevel(e.nextGrade));
    });
    return maxLvl;
  };

  const unassignedMaxLvl = computePoolMaxLevel(currMap?.unassigned, nextMap?.unassigned);
  const retiredMaxLvl = computePoolMaxLevel(currMap?.retired, nextMap?.retired);

  const deptMetaMap = new Map();
  const groupMetaMap = new Map();
  const rows = [];

  traverseOrgTree(departments, deptMap, currMap, nextMap, 0, (dept, group, postName, currEmp, nextEmp, rowType, i, post) => {
    const deptKey = dept.id || dept.name;
    const deptName = dept.nextName && dept.nextName !== dept.name ? `${dept.name} / ${dept.nextName}` : dept.name;
    const groupKey = group ? `${deptKey}::${group.id || group.name}` : '';
    const groupName = group ? (group.nextName && group.nextName !== group.name ? `${group.name} / ${group.nextName}` : group.name) : '';

    let formattedPostName = postName || '';
    if (post && post.nextName && post.nextName !== post.name) {
      formattedPostName = `${post.name} / ${post.nextName}`;
    }

    if (!deptMetaMap.has(deptKey)) {
      let countShort = '';
      let countLong = '';
      let deptMemo = '';
      let isSystem = rowType === 'system';

      if (dept.id && deptMap[dept.id]) {
        const dm = deptMap[dept.id];
        const deptCurrEmps = [...dm.direct.current];
        const deptNextEmps = [...dm.direct.next];

        Object.values(dm.posts).forEach(p => {
          deptCurrEmps.push(...p.current);
          deptNextEmps.push(...p.next);
        });
        Object.values(dm.groups).forEach(g => {
          deptCurrEmps.push(...g.direct.current);
          deptNextEmps.push(...g.direct.next);
          Object.values(g.posts).forEach(gp => {
            deptCurrEmps.push(...gp.current);
            deptNextEmps.push(...gp.next);
          });
        });

        const cCounts = getCounts(deptCurrEmps, false);
        const nCounts = getCounts(deptNextEmps, true);
        countShort = formatCountTransition(cCounts, nCounts, false);
        countLong = formatCountTransition(cCounts, nCounts, true);
        deptMemo = notesByTarget.get(`dept-${dept.id}`) || '';
      } else if (dept.name === '【未配置】') {
        const cLen = (currMap?.unassigned || []).length;
        const nLen = (nextMap?.unassigned || []).length;
        countShort = `${cLen}→${nLen}`;
        countLong = `今年度：${cLen}　→　来年度：${nLen}`;
        deptMemo = notesByTarget.get('side-unassigned-header') || '';
      } else if (dept.name === '【退職】') {
        const cLen = (currMap?.retired || []).length;
        const nLen = (nextMap?.retired || []).length;
        countShort = `${cLen}→${nLen}`;
        countLong = `今年度：${cLen}　→　来年度：${nLen}`;
        deptMemo = notesByTarget.get('side-retired-header') || '';
      }

      deptMetaMap.set(deptKey, {
        key: deptKey,
        name: deptName,
        countShort,
        countLong,
        memo: deptMemo,
        isSystem
      });
    }

    if (group && groupKey && !groupMetaMap.has(groupKey)) {
      let gCountShort = '';
      let gMemo = '';
      if (dept.id && group.id && deptMap[dept.id]?.groups?.[group.id]) {
        const gm = deptMap[dept.id].groups[group.id];
        const grpCurrEmps = [...gm.direct.current];
        const grpNextEmps = [...gm.direct.next];
        Object.values(gm.posts).forEach(gp => {
          grpCurrEmps.push(...gp.current);
          grpNextEmps.push(...gp.next);
        });
        const gCCounts = getCounts(grpCurrEmps, false);
        const gNCounts = getCounts(grpNextEmps, true);
        gCountShort = formatCountTransition(gCCounts, gNCounts, false);
        gMemo = notesByTarget.get(`groupHeader-${dept.id}-${group.id}`) || '';
      }
      groupMetaMap.set(groupKey, {
        key: groupKey,
        deptKey,
        name: groupName,
        countShort: gCountShort,
        memo: gMemo
      });
    }

    let rowNote = '';
    if (rowType === 'post') {
      rowNote = notesByTarget.get(`postRow-${dept.id}-${post.id}-${i}`) || '';
    } else if (rowType === 'groupPost') {
      rowNote = notesByTarget.get(`groupPostRow-${dept.id}-${group.id}-${post.id}-${i}`) || '';
    } else if (rowType === 'direct') {
      rowNote = notesByTarget.get(`directRow-${dept.id}-${group.id}-${i}`) || '';
    } else if (rowType === 'deptDirect') {
      rowNote = notesByTarget.get(`deptDirectRow-${dept.id}-${i}`) || '';
    } else if (rowType === 'system') {
      const notesArr = [];
      if (currEmp?.id && notesByTarget.has(`side-${currEmp.id}`)) {
        notesArr.push(notesByTarget.get(`side-${currEmp.id}`));
      }
      if (nextEmp?.id && nextEmp?.id !== currEmp?.id && notesByTarget.has(`side-${nextEmp.id}`)) {
        notesArr.push(notesByTarget.get(`side-${nextEmp.id}`));
      }
      rowNote = notesArr.join('\n');
    }

    const dm = dept.id ? deptMap[dept.id] : null;
    let deptMaxLvl = 0;
    let groupMaxLvl = 0;
    if (dm) {
      deptMaxLvl = getMaxDeptLevel(dept, dm);
      groupMaxLvl = group ? getMaxGroupLevel(group, dm.groups[group.id]) : deptMaxLvl;
    } else if (dept.name === '【未配置】') {
      deptMaxLvl = unassignedMaxLvl;
      groupMaxLvl = unassignedMaxLvl;
    } else if (dept.name === '【退職】') {
      deptMaxLvl = retiredMaxLvl;
      groupMaxLvl = retiredMaxLvl;
    }

    const currObj = serializeSideEmp(currEmp, false);
    const nextObj = serializeSideEmp(nextEmp, true);
    const isPostCell = formattedPostName !== '' && formattedPostName !== '班員';

    const hasChange = Boolean(
      (currObj?.id || '') !== (nextObj?.id || '') ||
      nextObj?.isPromoted ||
      (currObj && nextObj && (currObj.title !== nextObj.title || currObj.grade !== nextObj.grade))
    );

    rows.push({
      idx: rows.length,
      deptKey,
      groupKey,
      postName: formattedPostName,
      displayPost: formattedPostName === '班員' ? '' : formattedPostName,
      isPostCell,
      rowType,
      deptMaxLvl,
      groupMaxLvl,
      rowNote,
      hasChange,
      curr: currObj,
      next: nextObj
    });
  });

  const currSummaryStr = generateGradeSummary(employees, false);
  const nextSummaryStr = generateGradeSummary(employees, true);
  const currStats = computeStructuredStats(employees, false);
  const nextStats = computeStructuredStats(employees, true);

  let promotedCount = 0;
  let movedCount = 0;
  Object.values(empMetaMap).forEach(m => {
    if (m.isPromoted) promotedCount++;
    if (m.moveType !== 'stay') movedCount++;
  });

  const promoLegend = [
    { label: '部長級', color: getPromotedBgColorCode('部長級') },
    { label: '次長級', color: getPromotedBgColorCode('次長級') },
    { label: '所属長級', color: getPromotedBgColorCode('所属長級') },
    { label: '課長級', color: getPromotedBgColorCode('課長級') },
    { label: '補佐級III', color: getPromotedBgColorCode('補佐級III(補佐兼班長)') },
    { label: '補佐級II', color: getPromotedBgColorCode('補佐級II(班長)') },
    { label: '補佐級I', color: getPromotedBgColorCode('補佐級I(主任)') },
    { label: '係長級', color: getPromotedBgColorCode('係長級(主査)') }
  ];

  const payload = {
    appVersion: APP_VERSION,
    fileName: String(fileName || `${cleanBaseName}.html`),
    cleanBaseName,
    planName: String(planName || ''),
    targetYear,
    currEraFull,
    nextEraFull,
    nextEraShort,
    printDate,
    initialFilterLevel: Number(filterLevel) || 0,
    initialShowCount: Boolean(showCount),
    gradeLevels: GRADE_LEVELS,
    gradeOptions: GRADE_OPTIONS.filter(Boolean),
    promoLegend,
    summary: {
      currText: currSummaryStr,
      nextText: nextSummaryStr,
      currStats,
      nextStats,
      promotedCount,
      movedCount,
      unassignedNextCount: (nextMap?.unassigned || []).length,
      retiredNextCount: (nextMap?.retired || []).length
    },
    depts: Array.from(deptMetaMap.values()),
    groups: Array.from(groupMetaMap.values()),
    rows,
    empMeta: empMetaMap
  };

  const docTitle = `${cleanBaseName} - ${targetYear}年度(${nextEraShort})人事異動案`;

  return `<!DOCTYPE html>
<html lang="ja">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover" />
  <meta name="google" content="notranslate" />
  <title>${escapeHtmlMeta(docTitle)}</title>
  <style>
    :root {
      --bg-page: #f1f5f9;
      --bg-surface: #ffffff;
      --bg-subtle: #f8fafc;
      --border-light: #e2e8f0;
      --border-cell: #cbd5e1;
      --border-strong: #334155;
      --text-main: #0f172a;
      --text-sub: #475569;
      --text-muted: #64748b;
      --brand-navy: #1e3a5f;
      --brand-blue: #2563eb;
      --curr-header: #fef3c7;
      --curr-header-border: #f59e0b;
      --curr-tint: #fffdf5;
      --next-header: #dbeafe;
      --next-header-border: #3b82f6;
      --next-tint: #f8fbff;
      --post-bg: #e0f2fe;
      --post-bg-soft: #f0f9ff;
      --post-text: #0c4a6e;
      --hover-emp: #a7f3d0;
      --selected-emp: #fef08a;
      --sticky-top: 0px;
      --table-font: 12px;
      --table-pad-y: 4px;
      --table-pad-x: 6px;
    }

    *, *::before, *::after {
      box-sizing: border-box;
    }

    html {
      -webkit-text-size-adjust: 100%;
      scroll-behavior: smooth;
    }

    body {
      margin: 0;
      padding: 0;
      background-color: var(--bg-page);
      color: var(--text-main);
      font-family: "BIZ UDPGothic", "BIZ UDPゴシック", -apple-system, BlinkMacSystemFont, "Segoe UI", "Hiragino Sans", "Hiragino Kaku Gothic ProN", "Yu Gothic UI", Meiryo, sans-serif;
      font-size: 13px;
      line-height: 1.45;
      -webkit-font-smoothing: antialiased;
    }

    button, select, input {
      font-family: inherit;
      font-size: inherit;
    }

    .tabular {
      font-variant-numeric: tabular-nums;
    }

    /* ===== App Shell ===== */
    .page-shell {
      width: 100%;
      max-width: 100%;
      margin: 0 auto;
      padding-bottom: 76px;
    }

    /* ===== Top Sticky Bar ===== */
    .top-bar {
      position: sticky;
      top: 0;
      z-index: 50;
      background: rgba(255, 255, 255, 0.96);
      backdrop-filter: blur(8px);
      -webkit-backdrop-filter: blur(8px);
      border-bottom: 1px solid var(--border-cell);
      box-shadow: 0 1px 3px rgba(15, 23, 42, 0.06);
    }

    .top-bar-inner {
      padding: 10px clamp(10px, 2vw, 24px);
      display: flex;
      flex-direction: column;
      gap: 8px;
    }

    .title-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      flex-wrap: wrap;
    }

    .title-group {
      display: flex;
      align-items: baseline;
      gap: 8px;
      flex-wrap: wrap;
      min-width: 0;
    }

    .doc-title {
      margin: 0;
      font-size: clamp(15px, 1.5vw, 19px);
      font-weight: 700;
      color: var(--text-main);
      letter-spacing: -0.01em;
      line-height: 1.3;
    }

    .file-badge {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      padding: 2px 8px;
      border-radius: 6px;
      background: #eff6ff;
      border: 1px solid #bfdbfe;
      color: #1e40af;
      font-size: 11.5px;
      font-weight: 600;
      max-width: 100%;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .meta-stamp {
      font-size: 11px;
      color: var(--text-muted);
      white-space: nowrap;
    }

    /* Controls Bar */
    .controls-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      flex-wrap: wrap;
    }

    .controls-primary {
      display: flex;
      align-items: center;
      gap: 6px;
      flex: 1 1 auto;
      min-width: 0;
      flex-wrap: wrap;
    }

    .search-box {
      position: relative;
      flex: 1 1 200px;
      max-width: 300px;
      min-width: 140px;
    }

    .search-box input {
      width: 100%;
      height: 32px;
      padding: 0 28px 0 28px;
      border: 1px solid var(--border-cell);
      border-radius: 7px;
      background: var(--bg-subtle);
      color: var(--text-main);
      font-size: 12px;
      outline: none;
      transition: border-color 0.15s, background-color 0.15s, box-shadow 0.15s;
    }

    .search-box input:focus {
      background: #fff;
      border-color: var(--brand-blue);
      box-shadow: 0 0 0 3px rgba(37, 99, 235, 0.12);
    }

    .search-icon {
      position: absolute;
      left: 8px;
      top: 50%;
      transform: translateY(-50%);
      color: var(--text-muted);
      pointer-events: none;
      display: flex;
    }

    .search-clear {
      position: absolute;
      right: 4px;
      top: 50%;
      transform: translateY(-50%);
      border: none;
      background: transparent;
      color: var(--text-muted);
      width: 22px;
      height: 22px;
      border-radius: 4px;
      cursor: pointer;
      display: none;
      align-items: center;
      justify-content: center;
      font-size: 13px;
    }

    .search-clear:hover {
      background: #e2e8f0;
      color: var(--text-main);
    }

    .ctrl-select {
      height: 32px;
      padding: 0 8px;
      border: 1px solid var(--border-cell);
      border-radius: 7px;
      background: #fff;
      color: var(--text-main);
      font-size: 12px;
      font-weight: 600;
      cursor: pointer;
      outline: none;
      max-width: 185px;
    }

    .ctrl-select:focus {
      border-color: var(--brand-blue);
    }

    .ctrl-select.is-active {
      background: #eff6ff;
      border-color: #60a5fa;
      color: #1d4ed8;
    }

    .segmented {
      display: inline-flex;
      background: #e2e8f0;
      padding: 2px;
      border-radius: 7px;
      gap: 1px;
    }

    .segmented button {
      border: none;
      background: transparent;
      color: var(--text-sub);
      font-size: 11.5px;
      font-weight: 600;
      padding: 4px 9px;
      border-radius: 5px;
      cursor: pointer;
      white-space: nowrap;
      transition: background-color 0.12s, color 0.12s;
    }

    .segmented button.active {
      background: #fff;
      color: var(--text-main);
      box-shadow: 0 1px 2px rgba(15, 23, 42, 0.1);
    }

    .btn-chip {
      height: 32px;
      padding: 0 10px;
      border: 1px solid var(--border-cell);
      border-radius: 7px;
      background: #fff;
      color: var(--text-sub);
      font-size: 12px;
      font-weight: 600;
      cursor: pointer;
      display: inline-flex;
      align-items: center;
      gap: 5px;
      white-space: nowrap;
      transition: all 0.15s;
    }

    .btn-chip:hover {
      background: var(--bg-subtle);
      border-color: #94a3b8;
    }

    .btn-chip.active {
      background: #ecfdf5;
      border-color: #34d399;
      color: #065f46;
    }

    .btn-print {
      height: 32px;
      padding: 0 12px;
      border: 1px solid #0284c7;
      border-radius: 7px;
      background: #0284c7;
      color: #fff;
      font-size: 12px;
      font-weight: 700;
      cursor: pointer;
      display: inline-flex;
      align-items: center;
      gap: 5px;
      white-space: nowrap;
      transition: background-color 0.15s;
    }

    .btn-print:hover {
      background: #0369a1;
    }

    .controls-secondary {
      display: flex;
      align-items: center;
      gap: 6px;
      flex-wrap: wrap;
    }

    .mobile-filter-toggle {
      display: none;
    }

    /* Collapsible Drawer for Secondary Controls on Mobile */
    .drawer-panel {
      display: none;
      padding-top: 6px;
      border-top: 1px dashed var(--border-light);
      gap: 8px;
      flex-wrap: wrap;
      align-items: center;
    }

    .drawer-panel.open {
      display: flex;
    }

    /* ===== Main Content Wrapper ===== */
    .content-area {
      padding: 12px clamp(8px, 2vw, 24px) 0;
      display: flex;
      flex-direction: column;
      gap: 12px;
    }

    /* ===== Summary & Legend Card ===== */
    .summary-card {
      background: var(--bg-surface);
      border: 1px solid var(--border-cell);
      border-radius: 10px;
      box-shadow: 0 1px 2px rgba(15, 23, 42, 0.04);
      overflow: hidden;
    }

    .summary-header {
      padding: 8px 14px;
      background: var(--bg-subtle);
      border-bottom: 1px solid var(--border-light);
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      cursor: pointer;
      user-select: none;
    }

    .summary-header:hover {
      background: #f1f5f9;
    }

    .summary-kpi-strip {
      display: flex;
      align-items: center;
      gap: 8px;
      flex-wrap: wrap;
      min-width: 0;
    }

    .kpi-pill {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      font-size: 12px;
      font-weight: 700;
      padding: 2px 8px;
      border-radius: 6px;
    }

    .kpi-curr {
      background: #fef3c7;
      color: #92400e;
      border: 1px solid #fde68a;
    }

    .kpi-next {
      background: #dbeafe;
      color: #1e40af;
      border: 1px solid #bfdbfe;
    }

    .kpi-promo {
      background: #fae8ff;
      color: #86198f;
      border: 1px solid #f0abfc;
    }

    .kpi-sub {
      font-size: 11.5px;
      color: var(--text-sub);
      font-weight: 600;
    }

    .summary-toggle-label {
      font-size: 11.5px;
      color: var(--text-muted);
      font-weight: 600;
      white-space: nowrap;
      display: inline-flex;
      align-items: center;
      gap: 4px;
    }

    .summary-body {
      padding: 10px 14px;
      display: flex;
      flex-direction: column;
      gap: 8px;
    }

    .summary-body.collapsed {
      display: none;
    }

    .summary-year-row {
      display: flex;
      align-items: baseline;
      gap: 8px;
      font-size: 12px;
      line-height: 1.5;
    }

    .summary-year-tag {
      flex-shrink: 0;
      font-weight: 700;
      font-size: 11.5px;
      padding: 1px 7px;
      border-radius: 4px;
    }

    .summary-year-tag.curr {
      background: var(--curr-header);
      color: #78350f;
    }

    .summary-year-tag.next {
      background: var(--next-header);
      color: #1e3a8a;
    }

    .summary-year-text {
      color: #0f172a;
      font-weight: 600;
      word-break: break-word;
    }

    .legend-bar {
      display: flex;
      align-items: center;
      gap: 6px;
      flex-wrap: wrap;
      padding-top: 6px;
      border-top: 1px dashed var(--border-light);
      font-size: 11px;
      color: var(--text-sub);
    }

    .legend-chip {
      display: inline-flex;
      align-items: center;
      padding: 1px 7px;
      border-radius: 4px;
      font-weight: 700;
      color: #0f172a;
      border: 1px solid rgba(15, 23, 42, 0.15);
      font-size: 11px;
    }

    /* Filter Status Banner */
    .filter-status {
      display: none;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      padding: 6px 12px;
      background: #eff6ff;
      border: 1px solid #93c5fd;
      border-radius: 8px;
      font-size: 12px;
      color: #1e3a8a;
      font-weight: 600;
    }

    .filter-status.visible {
      display: flex;
    }

    .filter-reset-btn {
      border: 1px solid #60a5fa;
      background: #fff;
      color: #1d4ed8;
      border-radius: 5px;
      padding: 2px 8px;
      font-size: 11.5px;
      font-weight: 700;
      cursor: pointer;
      white-space: nowrap;
    }

    /* ===== PC Table View ===== */
    .table-card {
      background: var(--bg-surface);
      border: 1px solid var(--border-strong);
      border-radius: 6px;
      box-shadow: 0 1px 3px rgba(15, 23, 42, 0.06);
      overflow: visible;
    }

    .table-scroll-wrap {
      width: 100%;
    }

    table.plan-table {
      width: 100%;
      table-layout: fixed;
      border-collapse: separate;
      border-spacing: 0;
      font-size: var(--table-font);
      background: #fff;
    }

    /* Proportional 16-column layout that fits 100% of any wide screen */
    table.plan-table col.col-dept { width: 9.0%; }
    table.plan-table col.col-group { width: 7.8%; }
    table.plan-table col.col-post { width: 5.2%; }
    table.plan-table col.col-title { width: 6.0%; }
    table.plan-table col.col-name { width: 8.4%; }
    table.plan-table col.col-grade { width: 7.2%; }
    table.plan-table col.col-age { width: 3.3%; }
    table.plan-table col.col-years { width: 4.8%; }
    table.plan-table col.col-remark { width: 5.5%; }
    table.plan-table col.col-memo { width: 7.6%; }

    table.plan-table th,
    table.plan-table td {
      padding: var(--table-pad-y) var(--table-pad-x);
      border-top: 1px solid var(--border-cell);
      border-left: 1px solid var(--border-cell);
      vertical-align: middle;
      line-height: 1.32;
      word-break: break-word;
      overflow-wrap: anywhere;
      background-clip: padding-box;
    }

    table.plan-table th:first-child,
    table.plan-table td:first-child {
      border-left: none;
    }

    /* Sticky Table Header */
    table.plan-table thead {
      position: sticky;
      top: var(--sticky-top, 0px);
      z-index: 30;
    }

    table.plan-table thead tr:first-child th {
      border-top: none;
    }

    table.plan-table thead th {
      font-weight: 700;
      text-align: center;
      color: #0f172a;
      padding: 6px 4px;
      white-space: nowrap;
    }

    table.plan-table thead tr.hdr-top th.hdr-org {
      background: #e2e8f0;
      border-bottom: 2px solid var(--border-strong);
    }

    table.plan-table thead tr.hdr-top th.hdr-curr {
      background: var(--curr-header);
      color: #78350f;
      border-left: 2px solid var(--border-strong);
      border-bottom: 1px solid #f59e0b;
      font-size: 12.5px;
    }

    table.plan-table thead tr.hdr-top th.hdr-next {
      background: var(--next-header);
      color: #1e3a8a;
      border-left: 2px solid var(--border-strong);
      border-bottom: 1px solid #3b82f6;
      font-size: 12.5px;
    }

    table.plan-table thead tr.hdr-top th.hdr-memo {
      background: #f1f5f9;
      border-left: 2px solid var(--border-strong);
      border-bottom: 2px solid var(--border-strong);
    }

    table.plan-table thead tr.hdr-sub th {
      border-bottom: 2px solid var(--border-strong);
      font-size: 11.5px;
      padding: 4px 3px;
    }

    table.plan-table thead tr.hdr-sub th.sub-curr {
      background: #fef9c3;
      color: #713f12;
    }

    table.plan-table thead tr.hdr-sub th.sub-next {
      background: #eff6ff;
      color: #1e3a8a;
    }

    table.plan-table thead tr.hdr-sub th.section-divider,
    table.plan-table tbody td.section-divider {
      border-left: 2px solid var(--border-strong) !important;
    }

    /* Body Cells */
    table.plan-table tbody tr:hover td:not(.emp-hover):not(.emp-selected) {
      filter: brightness(0.985);
    }

    table.plan-table tbody tr.dept-start td {
      border-top: 2px solid var(--border-strong) !important;
    }

    table.plan-table tbody tr:first-child td {
      border-top: none !important;
    }

    table.plan-table tbody td.merge-cont {
      border-top-color: transparent !important;
    }

    table.plan-table tbody td.org-cell {
      vertical-align: top;
      font-weight: 600;
      color: #1e293b;
      background: #f8fafc;
    }

    table.plan-table tbody td.post-highlight {
      background-color: var(--post-bg);
      color: var(--post-text);
      font-weight: 700;
    }

    table.plan-table tbody td.post-emp-tint {
      background-color: var(--post-bg-soft);
    }

    table.plan-table.is-filtered tbody td.post-highlight,
    table.plan-table.is-filtered tbody td.post-emp-tint {
      background-color: #fff;
      color: var(--text-main);
    }

    .org-label {
      display: block;
      font-weight: 700;
      line-height: 1.3;
    }

    .count-badge {
      display: inline-block;
      margin-top: 2px;
      padding: 1px 5px;
      border-radius: 4px;
      background: rgba(15, 23, 42, 0.06);
      color: #475569;
      font-size: 10.5px;
      font-weight: 600;
      white-space: nowrap;
    }

    table.plan-table td.cell-name {
      font-weight: 700;
      color: #0f172a;
      font-size: calc(var(--table-font) + 0.5px);
    }

    table.plan-table td.cell-age {
      text-align: center;
      white-space: nowrap;
      font-variant-numeric: tabular-nums;
    }

    table.plan-table td.cell-years {
      text-align: right;
      font-variant-numeric: tabular-nums;
    }

    table.plan-table td.cell-memo {
      color: #0369a1;
      white-space: pre-wrap;
      font-size: 11px;
      vertical-align: top;
    }

    table.plan-table td[data-emp-id] {
      cursor: pointer;
      transition: background-color 0.08s ease;
    }

    table.plan-table td.emp-hover {
      background-color: var(--hover-emp) !important;
    }

    table.plan-table td.emp-selected {
      background-color: var(--selected-emp) !important;
    }

    .years-long {
      background: #fecdd3;
      color: #881337;
      padding: 0 4px;
      border-radius: 3px;
      font-weight: 700;
    }

    /* Remark tags */
    .remark-tag {
      display: inline-block;
      padding: 1px 5px;
      border-radius: 4px;
      font-size: 10.5px;
      font-weight: 700;
      line-height: 1.3;
    }
    .remark-temp { background: #cbd5e1; color: #0f172a; }
    .remark-age-limit { background: #fde68a; color: #78350f; }
    .remark-reemploy { background: #fed7aa; color: #7c2d12; }
    .remark-short { background: #ddd6fe; color: #4c1d95; }
    .remark-newhire { background: #a5f3fc; color: #164e63; }
    .remark-childcare { background: #f5d0fe; color: #701a75; }
    .remark-leave { background: #fecdd3; color: #881337; }
    .remark-other { background: #f1f5f9; color: #334155; }

    .exclude-tag {
      display: inline-block;
      padding: 0 4px;
      border-radius: 3px;
      font-size: 10px;
      font-weight: 700;
      background: #fee2e2;
      color: #991b1b;
      border: 1px solid #fca5a5;
      margin-left: 2px;
    }

    /* Density presets on PC */
    body[data-density="compact"] {
      --table-font: 11px;
      --table-pad-y: 2px;
      --table-pad-x: 4px;
    }
    body[data-density="comfortable"] {
      --table-font: 13px;
      --table-pad-y: 6px;
      --table-pad-x: 7px;
    }

    /* ===== Mobile / Responsive Card View ===== */
    .cards-view-root {
      display: flex;
      flex-direction: column;
      gap: 12px;
    }

    .cards-toolbar {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      flex-wrap: wrap;
    }

    .dept-card {
      background: var(--bg-surface);
      border: 1px solid var(--border-cell);
      border-radius: 10px;
      box-shadow: 0 1px 3px rgba(15, 23, 42, 0.05);
      overflow: hidden;
    }

    .dept-card.system-pool {
      border-color: #94a3b8;
    }

    .dept-card-header {
      background: var(--brand-navy);
      color: #fff;
      padding: 9px 12px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      cursor: pointer;
      user-select: none;
    }

    .dept-card.system-pool .dept-card-header {
      background: #475569;
    }

    .dept-card-title-wrap {
      display: flex;
      align-items: center;
      gap: 8px;
      min-width: 0;
      flex-wrap: wrap;
    }

    .dept-chevron {
      font-size: 12px;
      transition: transform 0.15s ease;
      display: inline-block;
      opacity: 0.85;
    }

    .dept-card.collapsed .dept-chevron {
      transform: rotate(-90deg);
    }

    .dept-card-title {
      font-size: 14.5px;
      font-weight: 700;
      line-height: 1.3;
    }

    .dept-card-count {
      font-size: 11px;
      font-weight: 600;
      padding: 2px 7px;
      border-radius: 999px;
      background: rgba(255, 255, 255, 0.18);
      color: #f8fafc;
      white-space: nowrap;
    }

    .dept-card-body {
      display: block;
    }

    .dept-card.collapsed .dept-card-body {
      display: none;
    }

    .dept-memo-banner {
      padding: 6px 12px;
      background: #f0f9ff;
      border-bottom: 1px solid #bae6fd;
      color: #0369a1;
      font-size: 11.5px;
      white-space: pre-wrap;
    }

    .card-col-headers {
      display: grid;
      grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
      border-bottom: 2px solid var(--border-strong);
      font-size: 11.5px;
      font-weight: 700;
      text-align: center;
    }

    .card-col-curr {
      background: var(--curr-header);
      color: #78350f;
      padding: 5px 8px;
      border-right: 1px solid #cbd5e1;
    }

    .card-col-next {
      background: var(--next-header);
      color: #1e3a8a;
      padding: 5px 8px;
    }

    .group-banner {
      background: #e2e8f0;
      border-top: 1px solid #94a3b8;
      border-bottom: 1px solid #cbd5e1;
      padding: 5px 10px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      flex-wrap: wrap;
    }

    .group-banner-title {
      font-size: 12.5px;
      font-weight: 700;
      color: #1e293b;
      display: flex;
      align-items: center;
      gap: 6px;
    }

    .group-banner-count {
      font-size: 11px;
      font-weight: 600;
      color: #475569;
      background: rgba(255, 255, 255, 0.75);
      padding: 1px 6px;
      border-radius: 4px;
    }

    .group-memo-banner {
      width: 100%;
      font-size: 11px;
      color: #0369a1;
      white-space: pre-wrap;
      margin-top: 2px;
    }

    /* Individual Slot inside Department Card */
    .slot-item {
      border-bottom: 1px solid var(--border-light);
    }

    .slot-item:last-child {
      border-bottom: none;
    }

    .slot-item.is-post-slot {
      background: var(--post-bg-soft);
    }

    .slot-post-bar {
      padding: 3px 10px;
      background: var(--post-bg);
      color: var(--post-text);
      font-size: 11.5px;
      font-weight: 700;
      border-bottom: 1px solid #bae6fd;
      display: flex;
      align-items: center;
      gap: 5px;
    }

    .slot-grid {
      display: grid;
      grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
      position: relative;
    }

    .slot-side {
      padding: 7px 9px;
      min-width: 0;
      display: flex;
      flex-direction: column;
      justify-content: center;
      gap: 3px;
      transition: background-color 0.1s;
    }

    .slot-side.curr-side {
      border-right: 1px solid var(--border-cell);
    }

    .slot-grid.same-person .slot-side.curr-side {
      padding-right: 13px;
    }

    .slot-grid.same-person .slot-side.next-side {
      padding-left: 13px;
    }

    .slot-side[data-emp-id] {
      cursor: pointer;
    }

    .slot-side.emp-hover {
      background-color: var(--hover-emp) !important;
    }

    .slot-side.emp-selected {
      background-color: var(--selected-emp) !important;
    }

    .slot-empty {
      color: #94a3b8;
      font-size: 11.5px;
      text-align: center;
      padding: 6px 0;
    }

    .emp-line-main {
      display: flex;
      align-items: baseline;
      justify-content: space-between;
      gap: 4px;
      min-width: 0;
    }

    .emp-card-name {
      font-size: 13.5px;
      font-weight: 700;
      color: #0f172a;
      line-height: 1.25;
      word-break: keep-all;
      overflow-wrap: anywhere;
    }

    .emp-card-age {
      font-size: 11.5px;
      font-weight: 600;
      color: #475569;
      white-space: nowrap;
      flex-shrink: 0;
    }

    .emp-line-sub {
      display: flex;
      align-items: center;
      flex-wrap: wrap;
      gap: 4px;
      font-size: 11px;
      color: #334155;
      line-height: 1.3;
    }

    .emp-role-text {
      font-weight: 600;
      color: #334155;
    }

    .emp-years-badge {
      font-size: 10.5px;
      color: #475569;
      background: rgba(15, 23, 42, 0.05);
      padding: 0 4px;
      border-radius: 3px;
      white-space: nowrap;
    }

    .emp-years-badge.long {
      background: #fecdd3;
      color: #881337;
      font-weight: 700;
    }

    .emp-badges-row {
      display: flex;
      align-items: center;
      flex-wrap: wrap;
      gap: 4px;
      margin-top: 1px;
    }

    .move-badge {
      display: inline-flex;
      align-items: center;
      padding: 1px 5px;
      border-radius: 4px;
      font-size: 10.5px;
      font-weight: 700;
      line-height: 1.25;
      max-width: 100%;
    }

    .move-out {
      background: #fff7ed;
      color: #9a3412;
      border: 1px solid #fed7aa;
    }

    .move-in {
      background: #eff6ff;
      color: #1e40af;
      border: 1px solid #bfdbfe;
    }

    .move-retire {
      background: #f1f5f9;
      color: #334155;
      border: 1px solid #cbd5e1;
    }

    .promo-pill {
      background: rgba(255, 255, 255, 0.82);
      color: #0f172a;
      border: 1px solid rgba(15, 23, 42, 0.25);
      padding: 0 5px;
      border-radius: 4px;
      font-size: 10.5px;
      font-weight: 700;
    }

    .slot-same-connector {
      position: absolute;
      left: 50%;
      top: 50%;
      transform: translate(-50%, -50%);
      width: 18px;
      height: 18px;
      border-radius: 999px;
      background: #fff;
      border: 1px solid #94a3b8;
      color: #475569;
      font-size: 10px;
      font-weight: 700;
      display: flex;
      align-items: center;
      justify-content: center;
      z-index: 2;
      pointer-events: none;
      box-shadow: 0 1px 2px rgba(15, 23, 42, 0.08);
    }

    .slot-memo-bar {
      padding: 4px 10px;
      background: #f8fafc;
      border-top: 1px dashed #cbd5e1;
      color: #0369a1;
      font-size: 11px;
      white-space: pre-wrap;
    }

    /* Empty State */
    .empty-state {
      padding: 36px 16px;
      text-align: center;
      background: #fff;
      border: 1px dashed var(--border-cell);
      border-radius: 10px;
      color: var(--text-muted);
      font-size: 13px;
      font-weight: 600;
    }

    /* ===== Floating Selected Employee Tracker Bar ===== */
    .tracker-bar {
      position: fixed;
      left: 50%;
      bottom: 12px;
      transform: translateX(-50%);
      z-index: 60;
      width: min(94vw, 780px);
      background: rgba(15, 23, 42, 0.94);
      color: #f8fafc;
      border: 1px solid rgba(148, 163, 184, 0.35);
      border-radius: 12px;
      padding: 8px 12px;
      box-shadow: 0 10px 25px rgba(15, 23, 42, 0.28);
      display: none;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      flex-wrap: wrap;
      backdrop-filter: blur(8px);
    }

    .tracker-bar.visible {
      display: flex;
    }

    .tracker-info {
      display: flex;
      align-items: center;
      gap: 8px;
      flex-wrap: wrap;
      min-width: 0;
      font-size: 12px;
    }

    .tracker-name {
      font-weight: 700;
      font-size: 13.5px;
      color: #fde047;
    }

    .tracker-route {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      flex-wrap: wrap;
      color: #e2e8f0;
    }

    .tracker-loc {
      background: rgba(255, 255, 255, 0.12);
      padding: 2px 7px;
      border-radius: 5px;
      font-weight: 600;
    }

    .tracker-actions {
      display: flex;
      align-items: center;
      gap: 6px;
      margin-left: auto;
    }

    .tracker-btn {
      border: 1px solid rgba(255, 255, 255, 0.25);
      background: rgba(255, 255, 255, 0.12);
      color: #fff;
      border-radius: 6px;
      padding: 4px 9px;
      font-size: 11.5px;
      font-weight: 600;
      cursor: pointer;
      white-space: nowrap;
    }

    .tracker-btn:hover {
      background: rgba(255, 255, 255, 0.22);
    }

    .tracker-close {
      border: none;
      background: transparent;
      color: #94a3b8;
      font-size: 15px;
      padding: 2px 6px;
      cursor: pointer;
    }

    .tracker-close:hover {
      color: #fff;
    }

    @keyframes pulseTarget {
      0% { box-shadow: inset 0 0 0 3px #f59e0b; }
      100% { box-shadow: inset 0 0 0 0 transparent; }
    }

    .flash-target {
      animation: pulseTarget 1.2s ease-out;
    }

    /* ===== Responsive Mode Visibility ===== */
    /* Default mode = auto: >= 980px shows Table, < 980px shows Cards */
    body[data-view="auto"] .cards-view-root { display: none; }
    body[data-view="auto"] .table-card { display: block; }

    @media (max-width: 979px) {
      body[data-view="auto"] .table-card { display: none; }
      body[data-view="auto"] .cards-view-root { display: flex; }
      .density-control { display: none !important; }
    }

    body[data-view="table"] .table-card { display: block; }
    body[data-view="table"] .cards-view-root { display: none; }
    body[data-view="table"] .table-card { overflow: hidden; }
    body[data-view="table"] .table-scroll-wrap {
      overflow-x: auto;
      -webkit-overflow-scrolling: touch;
    }
    @media (max-width: 1023px) {
      body[data-view="table"] table.plan-table {
        min-width: 1040px;
      }
      body[data-view="table"] table.plan-table thead {
        position: static;
      }
    }

    body[data-view="card"] .table-card { display: none; }
    body[data-view="card"] .cards-view-root { display: flex; }
    body[data-view="card"] .density-control { display: none !important; }

    @media (min-width: 1100px) {
      body[data-view="card"] .cards-grid {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 14px;
        align-items: start;
      }
    }
    .cards-grid {
      display: flex;
      flex-direction: column;
      gap: 12px;
    }

    /* Compact Mobile Header Adjustments (< 680px) */
    @media (max-width: 679px) {
      .top-bar-inner {
        padding: 8px 10px;
        gap: 6px;
      }
      .meta-stamp {
        display: none;
      }
      .controls-secondary {
        display: none;
      }
      .mobile-filter-toggle {
        display: inline-flex;
      }
      .search-box {
        max-width: none;
        min-width: 0;
        flex: 1 1 120px;
      }
      .ctrl-select.dept-jump-select {
        max-width: 128px;
      }
      .slot-side {
        padding: 6px 7px;
      }
      .emp-card-name {
        font-size: 13px;
      }
      .tracker-bar {
        bottom: 8px;
        padding: 8px 10px;
      }
    }

    /* ===== Print Styles (Always Prints Clean Official 16-Col Table) ===== */
    .print-header-only,
    .print-only {
      display: none;
    }

    @media print {
      .top-bar,
      .summary-card,
      .filter-status,
      .cards-view-root,
      .tracker-bar,
      .print-hide {
        display: none !important;
      }

      html, body {
        background: #fff !important;
        margin: 0 !important;
        padding: 0 !important;
        -webkit-print-color-adjust: exact !important;
        print-color-adjust: exact !important;
        zoom: 0.72;
      }

      .page-shell,
      .content-area {
        padding: 0 !important;
        margin: 0 !important;
      }

      .print-header-only {
        display: block !important;
        margin-bottom: 10px;
      }

      .print-header-only h2 {
        margin: 0 0 6px 0;
        font-size: 15px;
        color: #000;
      }

      .print-summary-box {
        font-size: 11px;
        background: #f8fafc;
        padding: 8px 10px;
        border: 1px solid #cbd5e1;
        border-radius: 4px;
        line-height: 1.45;
      }

      .table-card {
        display: block !important;
        border: none !important;
        border-radius: 0 !important;
        box-shadow: none !important;
        overflow: visible !important;
      }

      .table-scroll-wrap {
        overflow: visible !important;
      }

      table.plan-table {
        min-width: 100% !important;
        width: 100% !important;
        font-size: 10.5px !important;
        border: 2px solid #000 !important;
      }

      table.plan-table thead {
        position: static !important;
        display: table-header-group !important;
      }

      table.plan-table tfoot.print-only {
        display: table-footer-group !important;
      }

      table.plan-table tr {
        page-break-inside: avoid;
        break-inside: avoid;
      }

      table.plan-table th,
      table.plan-table td {
        padding: 2px 4px !important;
      }
    }
  </style>
  <style id="page-style">@page { size: A4 portrait; margin: 10mm; }</style>
</head>
<body data-view="auto" data-density="standard">
  <div class="page-shell">
    <!-- Sticky Top Bar -->
    <header class="top-bar print-hide" id="topBar">
      <div class="top-bar-inner">
        <div class="title-row">
          <div class="title-group">
            <h1 class="doc-title" id="docTitleHeading"></h1>
            <span class="file-badge" id="fileBadge"></span>
          </div>
          <span class="meta-stamp" id="metaStamp"></span>
        </div>

        <div class="controls-row">
          <div class="controls-primary">
            <div class="search-box">
              <span class="search-icon">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="8"></circle><line x1="21" y1="21" x2="16.65" y2="16.65"></line></svg>
              </span>
              <input type="search" id="searchInput" placeholder="氏名・部署・メモ検索" autocomplete="off" />
              <button type="button" class="search-clear" id="searchClearBtn" title="検索をクリア">✕</button>
            </div>

            <select id="deptJumpSelect" class="ctrl-select dept-jump-select" title="指定した部署へスクロール移動">
              <option value="">部署へ移動...</option>
            </select>

            <button type="button" id="mobileDrawerBtn" class="btn-chip mobile-filter-toggle" aria-expanded="false">
              <span>絞込・表示</span>
              <span id="mobileFilterBadge">▾</span>
            </button>
          </div>

          <div class="controls-secondary" id="desktopControls">
            <select id="gradeFilterSelect" class="ctrl-select" title="表示する職員の級で絞り込み"></select>

            <button type="button" id="onlyChangesBtn" class="btn-chip" title="異動・昇任・変化のある枠のみ表示">
              異動・変化のみ
            </button>

            <button type="button" id="toggleCountBtn" class="btn-chip" title="部署・班の人数推移バッジを表示/非表示">
              人数表示
            </button>

            <div class="segmented" role="group" aria-label="表示モード切替">
              <button type="button" data-view-btn="auto" class="active" title="画面幅に合わせて自動切替（PC:表 / スマホ:カード）">自動</button>
              <button type="button" data-view-btn="table" title="PC向け左右対比テーブル表示">表</button>
              <button type="button" data-view-btn="card" title="スマホ・タブレット向け部署カード表示">カード</button>
            </div>

            <div class="segmented density-control" role="group" aria-label="表の行間サイズ">
              <button type="button" data-density-btn="compact" title="コンパクト表示">密</button>
              <button type="button" data-density-btn="standard" class="active" title="標準サイズ">標準</button>
              <button type="button" data-density-btn="comfortable" title="ゆったり表示">広</button>
            </div>

            <div class="segmented" role="group" aria-label="印刷向き">
              <button type="button" data-orient-btn="portrait" class="active" title="A4縦で印刷">A4縦</button>
              <button type="button" data-orient-btn="landscape" title="A4横で印刷">A4横</button>
            </div>

            <button type="button" id="printBtn" class="btn-print" title="A4最適化レイアウトで印刷またはPDF保存">
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 6 2 18 2 18 9"></polyline><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"></path><rect x="6" y="14" width="12" height="8"></rect></svg>
              印刷
            </button>
          </div>
        </div>

        <!-- Mobile Collapsible Drawer -->
        <div class="drawer-panel" id="mobileDrawer">
          <select id="gradeFilterSelectMobile" class="ctrl-select" title="表示する職員の級で絞り込み"></select>
          <button type="button" id="onlyChangesBtnMobile" class="btn-chip">異動・変化のみ</button>
          <button type="button" id="toggleCountBtnMobile" class="btn-chip">人数表示</button>
          <div class="segmented" role="group" aria-label="表示モード切替">
            <button type="button" data-view-btn="auto" class="active">自動</button>
            <button type="button" data-view-btn="card">カード</button>
            <button type="button" data-view-btn="table">表</button>
          </div>
          <div class="segmented" role="group" aria-label="印刷向き">
            <button type="button" data-orient-btn="portrait" class="active">A4縦</button>
            <button type="button" data-orient-btn="landscape">A4横</button>
          </div>
          <button type="button" id="printBtnMobile" class="btn-print">印刷 / PDF</button>
        </div>
      </div>
    </header>

    <main class="content-area">
      <!-- Print-only formal header -->
      <div class="print-header-only" id="printHeaderArea"></div>

      <!-- Collapsible Summary & Legend -->
      <section class="summary-card print-hide" id="summaryCard">
        <div class="summary-header" id="summaryToggle">
          <div class="summary-kpi-strip" id="summaryKpiStrip"></div>
          <span class="summary-toggle-label" id="summaryToggleLabel">内訳を閉じる ▴</span>
        </div>
        <div class="summary-body" id="summaryBody"></div>
      </section>

      <!-- Active Filter Banner -->
      <div class="filter-status print-hide" id="filterStatusBanner">
        <span id="filterStatusText"></span>
        <button type="button" class="filter-reset-btn" id="resetFiltersBtn">条件をリセット</button>
      </div>

      <!-- PC Wide Comparison Table -->
      <section class="table-card" id="tableCard">
        <div class="table-scroll-wrap">
          <table class="plan-table" id="planTable">
            <colgroup>
              <col class="col-dept" />
              <col class="col-group" />
              <col class="col-post" />
              <col class="col-title" />
              <col class="col-name" />
              <col class="col-grade" />
              <col class="col-age" />
              <col class="col-years" />
              <col class="col-remark" />
              <col class="col-title" />
              <col class="col-name" />
              <col class="col-grade" />
              <col class="col-age" />
              <col class="col-years" />
              <col class="col-remark" />
              <col class="col-memo" />
            </colgroup>
            <thead id="planThead"></thead>
            <tbody id="planTbody"></tbody>
            <tfoot class="print-only" id="planTfoot"></tfoot>
          </table>
        </div>
      </section>

      <!-- Mobile / Narrow Responsive Department Cards -->
      <section class="cards-view-root print-hide" id="cardsViewRoot">
        <div class="cards-toolbar">
          <span style="font-size:11.5px;color:#475569;font-weight:600;" id="cardsCountInfo"></span>
          <div style="display:flex;gap:6px;">
            <button type="button" class="btn-chip" id="expandAllDeptsBtn" style="height:28px;font-size:11.5px;padding:0 8px;">すべて展開</button>
            <button type="button" class="btn-chip" id="collapseAllDeptsBtn" style="height:28px;font-size:11.5px;padding:0 8px;">すべて折りたたむ</button>
          </div>
        </div>
        <div class="cards-grid" id="cardsContainer"></div>
      </section>

      <div class="empty-state" id="emptyStateBox" style="display:none;">
        条件に一致する職員・配置枠が見つかりませんでした。
      </div>
    </main>

    <!-- Selected Employee Transfer Tracker Bar -->
    <div class="tracker-bar print-hide" id="trackerBar">
      <div class="tracker-info" id="trackerInfo"></div>
      <div class="tracker-actions">
        <button type="button" class="tracker-btn" id="jumpCurrBtn">今年度枠へ</button>
        <button type="button" class="tracker-btn" id="jumpNextBtn">来年度枠へ</button>
        <button type="button" class="tracker-close" id="trackerCloseBtn" title="選択解除">✕</button>
      </div>
    </div>
  </div>

  <script id="plan-payload" type="application/json">${safeJsonForHtmlScript(payload)}</script>
  <script>
    (function() {
      var PAYLOAD = JSON.parse(document.getElementById('plan-payload').textContent);

      function esc(str) {
        return String(str || '')
          .replace(/&/g, '&amp;')
          .replace(/</g, '&lt;')
          .replace(/>/g, '&gt;')
          .replace(/"/g, '&quot;')
          .replace(/'/g, '&#039;');
      }

      var cssEsc = (window.CSS && CSS.escape)
        ? CSS.escape.bind(CSS)
        : function(s) { return String(s).replace(/([^\\w-])/g, '\\\\$1'); };

      var state = {
        filterLevel: PAYLOAD.initialFilterLevel || 0,
        onlyChanges: false,
        showCount: PAYLOAD.initialShowCount,
        searchQuery: '',
        viewMode: 'auto',
        density: 'standard',
        orientation: 'portrait',
        selectedEmpId: null,
        summaryCollapsed: window.innerWidth < 680,
        collapsedDepts: {}
      };

      var deptMapByKey = {};
      PAYLOAD.depts.forEach(function(d) { deptMapByKey[d.key] = d; });
      var groupMapByKey = {};
      PAYLOAD.groups.forEach(function(g) { groupMapByKey[g.key] = g; });

      // Populate Static Header & Summary
      function initHeaderAndSummary() {
        var headingText = PAYLOAD.targetYear + '年度(' + PAYLOAD.nextEraShort + ') 人事異動案';
        document.getElementById('docTitleHeading').textContent = headingText;
        document.getElementById('fileBadge').textContent = PAYLOAD.cleanBaseName;
        document.getElementById('fileBadge').title = PAYLOAD.fileName;
        document.getElementById('metaStamp').textContent = '出力: ' + PAYLOAD.printDate;

        // Print formal header
        document.getElementById('printHeaderArea').innerHTML =
          '<h2>' + esc(headingText) + ' 【' + esc(PAYLOAD.cleanBaseName) + '】</h2>' +
          '<div class="print-summary-box">' +
            '<div style="margin-bottom:4px;"><strong>【' + esc(PAYLOAD.currEraFull) + '】</strong> <span style="color:#0369a1;font-weight:600;">' + esc(PAYLOAD.summary.currText) + '</span></div>' +
            '<div><strong>【' + esc(PAYLOAD.nextEraFull) + '】</strong> <span style="color:#0369a1;font-weight:600;">' + esc(PAYLOAD.summary.nextText) + '</span></div>' +
          '</div>';

        // Summary KPI strip
        var cs = PAYLOAD.summary.currStats;
        var ns = PAYLOAD.summary.nextStats;
        var diff = ns.total - cs.total;
        var diffStr = diff > 0 ? ('+' + diff) : String(diff);

        var kpiHtml =
          '<span class="kpi-pill kpi-curr">今年度 ' + cs.total + '名' + (cs.excludeCount ? '(他' + cs.excludeCount + ')' : '') + '</span>' +
          '<span style="color:#64748b;font-weight:700;">→</span>' +
          '<span class="kpi-pill kpi-next">来年度 ' + ns.total + '名' + (ns.excludeCount ? '(他' + ns.excludeCount + ')' : '') + ' (' + diffStr + ')</span>';

        if (PAYLOAD.summary.promotedCount > 0) {
          kpiHtml += '<span class="kpi-pill kpi-promo">昇任 ' + PAYLOAD.summary.promotedCount + '名</span>';
        }
        if (PAYLOAD.summary.unassignedNextCount > 0) {
          kpiHtml += '<span class="kpi-sub">未配置:' + PAYLOAD.summary.unassignedNextCount + '</span>';
        }
        if (PAYLOAD.summary.retiredNextCount > 0) {
          kpiHtml += '<span class="kpi-sub">退職・転出:' + PAYLOAD.summary.retiredNextCount + '</span>';
        }
        document.getElementById('summaryKpiStrip').innerHTML = kpiHtml;

        var legendHtml = '<div class="legend-bar"><span><strong>来年度昇任カラー：</strong></span>' +
          PAYLOAD.promoLegend.map(function(item) {
            return '<span class="legend-chip" style="background-color:' + esc(item.color) + ';">' + esc(item.label) + '</span>';
          }).join('') +
          '</div>';

        document.getElementById('summaryBody').innerHTML =
          '<div class="summary-year-row">' +
            '<span class="summary-year-tag curr">今年度 ' + esc(PAYLOAD.currEraFull) + '</span>' +
            '<span class="summary-year-text">' + esc(PAYLOAD.summary.currText) + '</span>' +
          '</div>' +
          '<div class="summary-year-row">' +
            '<span class="summary-year-tag next">来年度 ' + esc(PAYLOAD.nextEraFull) + '</span>' +
            '<span class="summary-year-text">' + esc(PAYLOAD.summary.nextText) + '</span>' +
          '</div>' +
          legendHtml;

        syncSummaryCollapseUI();

        // Populate Grade Filter Selects
        var optsHtml = '<option value="0">級：全件表示</option>';
        PAYLOAD.gradeOptions.forEach(function(g) {
          var lvl = PAYLOAD.gradeLevels[g] || 0;
          optsHtml += '<option value="' + lvl + '">' + esc(g) + '以上</option>';
        });
        document.getElementById('gradeFilterSelect').innerHTML = optsHtml;
        document.getElementById('gradeFilterSelectMobile').innerHTML = optsHtml;

        // Table static Thead & Tfoot
        document.getElementById('planThead').innerHTML =
          '<tr class="hdr-top">' +
            '<th rowspan="2" class="hdr-org">部署名</th>' +
            '<th rowspan="2" class="hdr-org">班・グループ</th>' +
            '<th rowspan="2" class="hdr-org">ポスト</th>' +
            '<th colspan="6" class="hdr-curr">今年度（' + esc(PAYLOAD.currEraFull) + '）</th>' +
            '<th colspan="6" class="hdr-next">来年度（' + esc(PAYLOAD.nextEraFull) + '）</th>' +
            '<th rowspan="2" class="hdr-memo">メモ</th>' +
          '</tr>' +
          '<tr class="hdr-sub">' +
            '<th class="sub-curr section-divider">職名</th>' +
            '<th class="sub-curr">氏名</th>' +
            '<th class="sub-curr">級</th>' +
            '<th class="sub-curr">年齢</th>' +
            '<th class="sub-curr">在籍</th>' +
            '<th class="sub-curr">備考</th>' +
            '<th class="sub-next section-divider">職名</th>' +
            '<th class="sub-next">氏名</th>' +
            '<th class="sub-next">級</th>' +
            '<th class="sub-next">年齢</th>' +
            '<th class="sub-next">在籍</th>' +
            '<th class="sub-next">備考</th>' +
          '</tr>';

        document.getElementById('planTfoot').innerHTML =
          '<tr>' +
            '<td colspan="16" style="border:none;text-align:right;padding-top:8px;color:#475569;font-size:9.5px;">' +
              '出力ファイル名: ' + esc(PAYLOAD.fileName) + '　/　出力日時: ' + esc(PAYLOAD.printDate) +
            '</td>' +
          '</tr>';
      }

      function syncSummaryCollapseUI() {
        var body = document.getElementById('summaryBody');
        var label = document.getElementById('summaryToggleLabel');
        if (state.summaryCollapsed) {
          body.classList.add('collapsed');
          label.textContent = '内訳を表示 ▾';
        } else {
          body.classList.remove('collapsed');
          label.textContent = '内訳を閉じる ▴';
        }
      }

      function updateStickyOffset() {
        var topBar = document.getElementById('topBar');
        if (topBar) {
          var h = topBar.getBoundingClientRect().height;
          document.documentElement.style.setProperty('--sticky-top', Math.floor(h) + 'px');
        }
      }

      function rowMatchesFilters(row) {
        var fl = state.filterLevel;
        if (fl > 0) {
          if (row.deptMaxLvl < fl || row.groupMaxLvl < fl) return false;
          var currLvl = row.curr ? row.curr.gradeLvl : 0;
          var nextLvl = row.next ? row.next.gradeLvl : 0;
          var hasEmp = Boolean(row.curr || row.next);
          if (row.isPostCell && row.rowType !== 'system') {
            if (hasEmp && currLvl < fl && nextLvl < fl) return false;
          } else {
            if (currLvl < fl && nextLvl < fl) return false;
          }
        }

        if (state.onlyChanges && !row.hasChange) {
          return false;
        }

        var q = state.searchQuery.trim().toLowerCase();
        if (q) {
          var dMeta = deptMapByKey[row.deptKey];
          var gMeta = row.groupKey ? groupMapByKey[row.groupKey] : null;
          var hay = [
            dMeta ? dMeta.name : '',
            dMeta ? dMeta.memo : '',
            gMeta ? gMeta.name : '',
            gMeta ? gMeta.memo : '',
            row.postName,
            row.rowNote,
            row.curr ? row.curr.name : '',
            row.curr ? row.curr.title : '',
            row.curr ? row.curr.grade : '',
            row.curr ? row.curr.note : '',
            row.curr ? row.curr.exclude : '',
            row.next ? row.next.name : '',
            row.next ? row.next.title : '',
            row.next ? row.next.grade : '',
            row.next ? row.next.note : '',
            row.next ? row.next.exclude : ''
          ].join(' ').toLowerCase();

          var terms = q.split(/\\s+/).filter(Boolean);
          for (var i = 0; i < terms.length; i++) {
            if (hay.indexOf(terms[i]) === -1) return false;
          }
        }

        return true;
      }

      function renderRemarkHtml(emp) {
        if (!emp) return '';
        var parts = [];
        if (emp.note) {
          var cls = 'remark-' + (emp.remarkKind || 'other');
          parts.push('<span class="remark-tag ' + cls + '">' + esc(emp.note) + '</span>');
        }
        if (emp.exclude) {
          parts.push('<span class="exclude-tag">除外:' + esc(emp.exclude) + '</span>');
        }
        return parts.join(' ');
      }

      function renderTableEmpCells(emp, isNext, isPostRowTint) {
        var empAttr = emp && emp.id ? ' data-emp-id="' + esc(emp.id) + '"' : '';
        var promoStyle = (emp && isNext && emp.promoColor) ? ' style="background-color:' + esc(emp.promoColor) + ';"' : '';
        var baseCls = isPostRowTint ? 'post-emp-tint' : '';
        var selCls = (emp && state.selectedEmpId && emp.id === state.selectedEmpId) ? ' emp-selected' : '';

        var mkCls = function(extra) {
          var c = [baseCls, extra, selCls.trim()].filter(Boolean).join(' ');
          return c ? ' class="' + c + '"' : '';
        };

        var dividerExtra = 'section-divider';
        var yearsHtml = '';
        if (emp && emp.years) {
          yearsHtml = emp.yearsNum >= 3
            ? '<span class="years-long">' + esc(emp.years) + '</span>'
            : esc(emp.years);
        }

        return (
          '<td' + mkCls(dividerExtra) + empAttr + promoStyle + '>' + esc(emp ? emp.title : '') + '</td>' +
          '<td' + mkCls('cell-name') + empAttr + promoStyle + '>' + esc(emp ? emp.name : '') + '</td>' +
          '<td' + mkCls('') + empAttr + promoStyle + '>' + esc(emp ? emp.grade : '') + '</td>' +
          '<td' + mkCls('cell-age') + empAttr + promoStyle + '>' + esc(emp ? emp.age : '') + '</td>' +
          '<td' + mkCls('cell-years') + empAttr + promoStyle + '>' + yearsHtml + '</td>' +
          '<td' + mkCls('') + empAttr + promoStyle + '>' + renderRemarkHtml(emp) + '</td>'
        );
      }

      function renderTable(visibleRows) {
        var tableEl = document.getElementById('planTable');
        var isFilteredStyle = state.filterLevel > 0;
        if (isFilteredStyle) tableEl.classList.add('is-filtered');
        else tableEl.classList.remove('is-filtered');

        var lastDeptKey = null;
        var lastGroupKey = null;
        var lastPostName = null;
        var html = [];

        for (var idx = 0; idx < visibleRows.length; idx++) {
          var r = visibleRows[idx];
          var dMeta = deptMapByKey[r.deptKey];
          var gMeta = r.groupKey ? groupMapByKey[r.groupKey] : null;

          var isNewDept = r.deptKey !== lastDeptKey;
          var isNewGroup = isNewDept || r.groupKey !== lastGroupKey;
          var isNewPost = isNewGroup || r.postName !== lastPostName;

          lastDeptKey = r.deptKey;
          lastGroupKey = r.groupKey;
          lastPostName = r.postName;

          var deptCellHtml = '';
          if (isNewDept && dMeta) {
            deptCellHtml = '<span class="org-label">' + esc(dMeta.name) + '</span>';
            if (state.showCount && dMeta.countShort) {
              deptCellHtml += '<span class="count-badge">' + esc(dMeta.countShort) + '</span>';
            }
          }

          var groupCellHtml = '';
          if (isNewGroup && gMeta) {
            groupCellHtml = '<span class="org-label">' + esc(gMeta.name) + '</span>';
            if (state.showCount && gMeta.countShort) {
              groupCellHtml += '<span class="count-badge">' + esc(gMeta.countShort) + '</span>';
            }
          }

          var postCellHtml = isNewPost ? esc(r.displayPost) : '';

          var noteParts = [];
          if (r.rowNote) noteParts.push(r.rowNote);
          if (isNewDept && dMeta && dMeta.memo) noteParts.push('[部署メモ] ' + dMeta.memo);
          if (isNewGroup && gMeta && gMeta.memo) noteParts.push('[班メモ] ' + gMeta.memo);
          var combinedMemo = noteParts.join('\\n');

          var isDeptPost = r.isPostCell && !r.groupKey;
          var isGroupPost = r.isPostCell && Boolean(r.groupKey);
          var isNewActualGroup = isNewGroup && Boolean(r.groupKey);
          var isDeptHighlight = !isFilteredStyle && (isNewDept || isDeptPost);
          var isGroupHighlight = !isFilteredStyle && (isDeptHighlight || isNewActualGroup || isGroupPost);
          var isPostHighlight = !isFilteredStyle && (isGroupHighlight || r.isPostCell);

          var deptCls = ['org-cell'];
          if (isDeptHighlight) deptCls.push('post-highlight');
          if (!isNewDept && !isDeptPost) deptCls.push('merge-cont');

          var groupCls = ['org-cell'];
          if (isGroupHighlight) groupCls.push('post-highlight');
          if (!isNewGroup && !isDeptPost && !isGroupPost) groupCls.push('merge-cont');

          var postCls = ['org-cell'];
          if (isPostHighlight) postCls.push('post-highlight');
          if (!isNewPost) postCls.push('merge-cont');

          var trCls = isNewDept ? ' class="dept-start"' : '';
          var deptAnchor = isNewDept ? ' id="table-dept-' + esc(r.deptKey) + '"' : '';

          html.push(
            '<tr' + trCls + deptAnchor + ' data-row-idx="' + r.idx + '">' +
              '<td class="' + deptCls.join(' ') + '">' + deptCellHtml + '</td>' +
              '<td class="' + groupCls.join(' ') + '">' + groupCellHtml + '</td>' +
              '<td class="' + postCls.join(' ') + '">' + postCellHtml + '</td>' +
              renderTableEmpCells(r.curr, false, isPostHighlight) +
              renderTableEmpCells(r.next, true, isPostHighlight) +
              '<td class="cell-memo section-divider">' + esc(combinedMemo) + '</td>' +
            '</tr>'
          );
        }

        document.getElementById('planTbody').innerHTML = html.join('');
      }

      function renderCardSide(emp, isNext) {
        var sideBaseCls = 'slot-side ' + (isNext ? 'next-side' : 'curr-side');
        if (!emp) {
          return '<div class="' + sideBaseCls + '"><div class="slot-empty">—</div></div>';
        }

        var selCls = (state.selectedEmpId && emp.id === state.selectedEmpId) ? ' emp-selected' : '';
        var promoStyle = (isNext && emp.promoColor) ? ' style="background-color:' + esc(emp.promoColor) + ';"' : '';
        var empAttr = emp.id ? ' data-emp-id="' + esc(emp.id) + '"' : '';

        var roleParts = [];
        if (emp.title) roleParts.push(emp.title);
        if (emp.grade) roleParts.push(emp.grade);
        var roleStr = roleParts.join('・');

        var yearsHtml = '';
        if (emp.years) {
          yearsHtml = '<span class="emp-years-badge' + (emp.yearsNum >= 3 ? ' long' : '') + '">' + esc(emp.years) + '</span>';
        }

        var badges = [];
        if (isNext && emp.isPromoted) {
          badges.push('<span class="promo-pill">昇任</span>');
        }
        if (emp.note) {
          badges.push('<span class="remark-tag remark-' + (emp.remarkKind || 'other') + '">' + esc(emp.note) + '</span>');
        }
        if (emp.exclude) {
          badges.push('<span class="exclude-tag">除外:' + esc(emp.exclude) + '</span>');
        }
        if (emp.hint) {
          if (isNext) {
            badges.push('<span class="move-badge move-in">← ' + esc(emp.hint) + '</span>');
          } else {
            var mCls = emp.moveType === 'retire' ? 'move-retire' : 'move-out';
            badges.push('<span class="move-badge ' + mCls + '">→ ' + esc(emp.hint) + '</span>');
          }
        }

        return (
          '<div class="' + sideBaseCls + selCls + '"' + empAttr + promoStyle + '>' +
            '<div class="emp-line-main">' +
              '<span class="emp-card-name">' + esc(emp.name) + '</span>' +
              (emp.age ? '<span class="emp-card-age tabular">' + esc(emp.age) + '</span>' : '') +
            '</div>' +
            ((roleStr || yearsHtml)
              ? '<div class="emp-line-sub">' +
                  (roleStr ? '<span class="emp-role-text">' + esc(roleStr) + '</span>' : '') +
                  yearsHtml +
                '</div>'
              : '') +
            (badges.length ? '<div class="emp-badges-row">' + badges.join('') + '</div>' : '') +
          '</div>'
        );
      }

      function renderCards(visibleRows) {
        // Group visible rows by deptKey preserving order
        var deptOrder = [];
        var rowsByDept = {};
        visibleRows.forEach(function(r) {
          if (!rowsByDept[r.deptKey]) {
            rowsByDept[r.deptKey] = [];
            deptOrder.push(r.deptKey);
          }
          rowsByDept[r.deptKey].push(r);
        });

        document.getElementById('cardsCountInfo').textContent =
          deptOrder.length + '部署 / ' + visibleRows.length + '枠を表示中';

        var cardsHtml = deptOrder.map(function(deptKey) {
          var dMeta = deptMapByKey[deptKey] || { name: deptKey, countShort: '', memo: '', isSystem: false };
          var dRows = rowsByDept[deptKey];
          var isCollapsed = Boolean(state.collapsedDepts[deptKey]);

          var cardCls = 'dept-card' + (dMeta.isSystem ? ' system-pool' : '') + (isCollapsed ? ' collapsed' : '');
          var innerHtml = [];

          if (dMeta.memo) {
            innerHtml.push('<div class="dept-memo-banner">📌 ' + esc(dMeta.memo) + '</div>');
          }

          innerHtml.push(
            '<div class="card-col-headers">' +
              '<div class="card-col-curr">今年度 (' + esc(PAYLOAD.currEraFull) + ')</div>' +
              '<div class="card-col-next">来年度 (' + esc(PAYLOAD.nextEraFull) + ')</div>' +
            '</div>'
          );

          var lastSubKey = '__top__';
          dRows.forEach(function(r) {
            var subKey = r.groupKey ? r.groupKey : (r.rowType === 'deptDirect' ? '__dept_direct__' : '__top__');
            if (subKey !== lastSubKey) {
              lastSubKey = subKey;
              if (r.groupKey) {
                var gMeta = groupMapByKey[r.groupKey];
                if (gMeta) {
                  innerHtml.push(
                    '<div class="group-banner">' +
                      '<div class="group-banner-title">' +
                        '<span>▸ ' + esc(gMeta.name) + '</span>' +
                      '</div>' +
                      (state.showCount && gMeta.countShort ? '<span class="group-banner-count tabular">' + esc(gMeta.countShort) + '</span>' : '') +
                      (gMeta.memo ? '<div class="group-memo-banner">💬 ' + esc(gMeta.memo) + '</div>' : '') +
                    '</div>'
                  );
                }
              } else if (subKey === '__dept_direct__') {
                innerHtml.push(
                  '<div class="group-banner" style="background:#f1f5f9;">' +
                    '<div class="group-banner-title"><span>▸ 課直属</span></div>' +
                  '</div>'
                );
              }
            }

            var isSamePersonSlot = Boolean(r.curr && r.next && r.curr.id && r.curr.id === r.next.id);
            var postBarHtml = r.displayPost
              ? '<div class="slot-post-bar"><span>◆ ' + esc(r.displayPost) + '</span></div>'
              : '';

            var connectorHtml = isSamePersonSlot
              ? '<span class="slot-same-connector" title="同一枠で継続">→</span>'
              : '';

            var memoBarHtml = r.rowNote
              ? '<div class="slot-memo-bar">💬 ' + esc(r.rowNote) + '</div>'
              : '';

            innerHtml.push(
              '<div class="slot-item' + (r.isPostCell && state.filterLevel === 0 ? ' is-post-slot' : '') + '" data-row-idx="' + r.idx + '">' +
                postBarHtml +
                '<div class="slot-grid' + (isSamePersonSlot ? ' same-person' : '') + '">' +
                  renderCardSide(r.curr, false) +
                  connectorHtml +
                  renderCardSide(r.next, true) +
                '</div>' +
                memoBarHtml +
              '</div>'
            );
          });

          return (
            '<article class="' + cardCls + '" id="card-dept-' + esc(deptKey) + '" data-dept-key="' + esc(deptKey) + '">' +
              '<div class="dept-card-header" data-toggle-dept="' + esc(deptKey) + '">' +
                '<div class="dept-card-title-wrap">' +
                  '<span class="dept-chevron">▾</span>' +
                  '<span class="dept-card-title">' + esc(dMeta.name) + '</span>' +
                '</div>' +
                (state.showCount && dMeta.countShort ? '<span class="dept-card-count tabular">' + esc(dMeta.countShort) + '</span>' : '') +
              '</div>' +
              '<div class="dept-card-body">' + innerHtml.join('') + '</div>' +
            '</article>'
          );
        });

        document.getElementById('cardsContainer').innerHTML = cardsHtml.join('');
      }

      function updateDeptJumpOptions(visibleRows) {
        var seen = {};
        var list = [];
        visibleRows.forEach(function(r) {
          if (!seen[r.deptKey]) {
            seen[r.deptKey] = true;
            var d = deptMapByKey[r.deptKey];
            if (d) list.push(d);
          }
        });

        var sel = document.getElementById('deptJumpSelect');
        var html = '<option value="">部署へ移動 (' + list.length + ')...</option>';
        list.forEach(function(d) {
          html += '<option value="' + esc(d.key) + '">' + esc(d.name) + (state.showCount && d.countShort ? ' (' + esc(d.countShort) + ')' : '') + '</option>';
        });
        sel.innerHTML = html;
      }

      function syncControlStates(visibleCount) {
        // Grade selects
        var gVal = String(state.filterLevel);
        var gSel1 = document.getElementById('gradeFilterSelect');
        var gSel2 = document.getElementById('gradeFilterSelectMobile');
        gSel1.value = gVal;
        gSel2.value = gVal;
        gSel1.classList.toggle('is-active', state.filterLevel > 0);
        gSel2.classList.toggle('is-active', state.filterLevel > 0);

        // Changes chip
        document.getElementById('onlyChangesBtn').classList.toggle('active', state.onlyChanges);
        document.getElementById('onlyChangesBtnMobile').classList.toggle('active', state.onlyChanges);

        // Count chip
        document.getElementById('toggleCountBtn').classList.toggle('active', state.showCount);
        document.getElementById('toggleCountBtnMobile').classList.toggle('active', state.showCount);

        // Search clear
        document.getElementById('searchClearBtn').style.display = state.searchQuery ? 'flex' : 'none';

        // View mode buttons
        document.body.setAttribute('data-view', state.viewMode);
        document.querySelectorAll('[data-view-btn]').forEach(function(btn) {
          btn.classList.toggle('active', btn.getAttribute('data-view-btn') === state.viewMode);
        });

        // Density buttons
        document.body.setAttribute('data-density', state.density);
        document.querySelectorAll('[data-density-btn]').forEach(function(btn) {
          btn.classList.toggle('active', btn.getAttribute('data-density-btn') === state.density);
        });

        // Orientation buttons
        document.querySelectorAll('[data-orient-btn]').forEach(function(btn) {
          btn.classList.toggle('active', btn.getAttribute('data-orient-btn') === state.orientation);
        });

        // Active filter status banner
        var activeLabels = [];
        if (state.filterLevel > 0) {
          var gName = PAYLOAD.gradeOptions.find(function(g) { return PAYLOAD.gradeLevels[g] === state.filterLevel; });
          if (gName) activeLabels.push('「' + gName + '以上」');
        }
        if (state.onlyChanges) activeLabels.push('「異動・変化あり」');
        if (state.searchQuery.trim()) activeLabels.push('検索：「' + state.searchQuery.trim() + '」');

        var banner = document.getElementById('filterStatusBanner');
        if (activeLabels.length > 0) {
          banner.classList.add('visible');
          document.getElementById('filterStatusText').textContent =
            '絞込中：' + activeLabels.join(' ＋ ') + ' （該当 ' + visibleCount + ' 枠）';
        } else {
          banner.classList.remove('visible');
        }

        // Mobile badge indicator
        var hasMobileActive = state.filterLevel > 0 || state.onlyChanges || state.viewMode !== 'auto';
        document.getElementById('mobileDrawerBtn').classList.toggle('active', hasMobileActive);

        // Empty state
        var isEmpty = visibleCount === 0;
        document.getElementById('emptyStateBox').style.display = isEmpty ? 'block' : 'none';
        if (isEmpty) {
          document.getElementById('tableCard').style.display = 'none';
          document.getElementById('cardsViewRoot').style.display = 'none';
        } else {
          document.getElementById('tableCard').style.display = '';
          document.getElementById('cardsViewRoot').style.display = '';
        }

        updateTrackerBar();
      }

      function updateTrackerBar() {
        var bar = document.getElementById('trackerBar');
        if (!state.selectedEmpId || !PAYLOAD.empMeta[state.selectedEmpId]) {
          bar.classList.remove('visible');
          return;
        }
        var m = PAYLOAD.empMeta[state.selectedEmpId];
        var promoTag = m.isPromoted ? ' <span class="promo-pill" style="background:' + esc(m.promoColor || '#fde047') + ';color:#0f172a;">昇任:' + esc(m.nextGrade) + '</span>' : '';

        document.getElementById('trackerInfo').innerHTML =
          '<span class="tracker-name">' + esc(m.name) + (m.currAge ? ' (' + esc(m.currAge) + ')' : '') + '</span>' +
          '<span class="tracker-route">' +
            '<span class="tracker-loc">今年度: ' + esc(m.currLoc) + '</span>' +
            '<span>→</span>' +
            '<span class="tracker-loc">来年度: ' + esc(m.nextLoc) + '</span>' +
            promoTag +
          '</span>';

        bar.classList.add('visible');
      }

      function renderAll() {
        var visibleRows = PAYLOAD.rows.filter(rowMatchesFilters);
        renderTable(visibleRows);
        renderCards(visibleRows);
        updateDeptJumpOptions(visibleRows);
        syncControlStates(visibleRows.length);
        updateStickyOffset();
      }

      function isCardsCurrentlyDisplayed() {
        var cardsRoot = document.getElementById('cardsViewRoot');
        return window.getComputedStyle(cardsRoot).display !== 'none';
      }

      function jumpToEmployeeSide(isNext) {
        if (!state.selectedEmpId) return;
        var m = PAYLOAD.empMeta[state.selectedEmpId];
        if (!m) return;

        var targetDeptKey = isNext ? m.nextDeptKey : m.currDeptKey;
        if (isCardsCurrentlyDisplayed() && targetDeptKey && state.collapsedDepts[targetDeptKey]) {
          state.collapsedDepts[targetDeptKey] = false;
          renderAll();
        }

        var container = isCardsCurrentlyDisplayed()
          ? document.getElementById('cardsViewRoot')
          : document.getElementById('tableCard');

        var selector = isCardsCurrentlyDisplayed()
          ? (isNext ? '.next-side[data-emp-id="' + cssEsc(state.selectedEmpId) + '"]' : '.curr-side[data-emp-id="' + cssEsc(state.selectedEmpId) + '"]')
          : 'td[data-emp-id="' + cssEsc(state.selectedEmpId) + '"]';

        var matches = container.querySelectorAll(selector);
        var targetEl = null;
        if (isCardsCurrentlyDisplayed()) {
          targetEl = matches[0] || null;
        } else {
          // In table view, cells 3..8 are curr, 9..14 are next
          for (var i = 0; i < matches.length; i++) {
            var cellIdx = matches[i].cellIndex;
            if (!isNext && cellIdx >= 3 && cellIdx <= 8) { targetEl = matches[i]; break; }
            if (isNext && cellIdx >= 9 && cellIdx <= 14) { targetEl = matches[i]; break; }
          }
          if (!targetEl && matches.length) targetEl = matches[0];
        }

        if (targetEl) {
          targetEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
          var rowEl = targetEl.closest('tr, .slot-item') || targetEl;
          rowEl.classList.remove('flash-target');
          void rowEl.offsetWidth;
          rowEl.classList.add('flash-target');
        }
      }

      function setHoverEmp(empId) {
        document.querySelectorAll('.emp-hover').forEach(function(el) {
          el.classList.remove('emp-hover');
        });
        if (!empId) return;
        document.querySelectorAll('[data-emp-id="' + cssEsc(empId) + '"]').forEach(function(el) {
          el.classList.add('emp-hover');
        });
      }

      function toggleSelectEmp(empId) {
        if (!empId) return;
        state.selectedEmpId = (state.selectedEmpId === empId) ? null : empId;
        document.querySelectorAll('.emp-selected').forEach(function(el) {
          el.classList.remove('emp-selected');
        });
        if (state.selectedEmpId) {
          document.querySelectorAll('[data-emp-id="' + cssEsc(state.selectedEmpId) + '"]').forEach(function(el) {
            el.classList.add('emp-selected');
          });
        }
        updateTrackerBar();
      }

      // Event Bindings
      function bindEvents() {
        // Delegated employee hover & click on both Table and Cards
        document.addEventListener('mouseover', function(e) {
          var el = e.target.closest('[data-emp-id]');
          setHoverEmp(el ? el.getAttribute('data-emp-id') : null);
        });

        document.addEventListener('click', function(e) {
          var deptToggle = e.target.closest('[data-toggle-dept]');
          if (deptToggle) {
            var dk = deptToggle.getAttribute('data-toggle-dept');
            state.collapsedDepts[dk] = !state.collapsedDepts[dk];
            var card = deptToggle.closest('.dept-card');
            if (card) card.classList.toggle('collapsed', Boolean(state.collapsedDepts[dk]));
            return;
          }

          var empEl = e.target.closest('[data-emp-id]');
          if (empEl) {
            toggleSelectEmp(empEl.getAttribute('data-emp-id'));
          }
        });

        document.addEventListener('keydown', function(e) {
          if (e.key === 'Escape' && state.selectedEmpId) {
            toggleSelectEmp(state.selectedEmpId);
          }
        });

        // Summary toggle
        document.getElementById('summaryToggle').addEventListener('click', function() {
          state.summaryCollapsed = !state.summaryCollapsed;
          syncSummaryCollapseUI();
        });

        // Search
        var searchInput = document.getElementById('searchInput');
        searchInput.addEventListener('input', function(e) {
          state.searchQuery = e.target.value;
          renderAll();
        });
        document.getElementById('searchClearBtn').addEventListener('click', function() {
          state.searchQuery = '';
          searchInput.value = '';
          renderAll();
          searchInput.focus();
        });

        // Dept Jump
        document.getElementById('deptJumpSelect').addEventListener('change', function(e) {
          var key = e.target.value;
          if (!key) return;
          if (isCardsCurrentlyDisplayed()) {
            if (state.collapsedDepts[key]) {
              state.collapsedDepts[key] = false;
              renderAll();
            }
            var cardEl = document.getElementById('card-dept-' + key);
            if (cardEl) {
              var y = cardEl.getBoundingClientRect().top + window.scrollY - (document.getElementById('topBar').offsetHeight + 10);
              window.scrollTo({ top: Math.max(0, y), behavior: 'smooth' });
            }
          } else {
            var rowEl = document.getElementById('table-dept-' + key);
            if (rowEl) {
              var headH = document.getElementById('topBar').offsetHeight + document.getElementById('planThead').offsetHeight + 8;
              var ry = rowEl.getBoundingClientRect().top + window.scrollY - headH;
              window.scrollTo({ top: Math.max(0, ry), behavior: 'smooth' });
            }
          }
          e.target.value = '';
        });

        // Mobile drawer toggle
        document.getElementById('mobileDrawerBtn').addEventListener('click', function() {
          var drawer = document.getElementById('mobileDrawer');
          var isOpen = drawer.classList.toggle('open');
          this.setAttribute('aria-expanded', isOpen ? 'true' : 'false');
          document.getElementById('mobileFilterBadge').textContent = isOpen ? '▴' : '▾';
          updateStickyOffset();
        });

        // Grade filter
        function onGradeChange(e) {
          state.filterLevel = parseInt(e.target.value, 10) || 0;
          renderAll();
        }
        document.getElementById('gradeFilterSelect').addEventListener('change', onGradeChange);
        document.getElementById('gradeFilterSelectMobile').addEventListener('change', onGradeChange);

        // Only changes toggle
        function onToggleChanges() {
          state.onlyChanges = !state.onlyChanges;
          renderAll();
        }
        document.getElementById('onlyChangesBtn').addEventListener('click', onToggleChanges);
        document.getElementById('onlyChangesBtnMobile').addEventListener('click', onToggleChanges);

        // Show count toggle
        function onToggleCount() {
          state.showCount = !state.showCount;
          renderAll();
        }
        document.getElementById('toggleCountBtn').addEventListener('click', onToggleCount);
        document.getElementById('toggleCountBtnMobile').addEventListener('click', onToggleCount);

        // Reset filters
        document.getElementById('resetFiltersBtn').addEventListener('click', function() {
          state.filterLevel = 0;
          state.onlyChanges = false;
          state.searchQuery = '';
          document.getElementById('searchInput').value = '';
          renderAll();
        });

        // View mode buttons
        document.querySelectorAll('[data-view-btn]').forEach(function(btn) {
          btn.addEventListener('click', function() {
            state.viewMode = btn.getAttribute('data-view-btn');
            syncControlStates(PAYLOAD.rows.filter(rowMatchesFilters).length);
            updateStickyOffset();
          });
        });

        // Density buttons
        document.querySelectorAll('[data-density-btn]').forEach(function(btn) {
          btn.addEventListener('click', function() {
            state.density = btn.getAttribute('data-density-btn');
            syncControlStates(PAYLOAD.rows.filter(rowMatchesFilters).length);
          });
        });

        // Orientation buttons
        document.querySelectorAll('[data-orient-btn]').forEach(function(btn) {
          btn.addEventListener('click', function() {
            state.orientation = btn.getAttribute('data-orient-btn');
            var pageStyle = document.getElementById('page-style');
            if (pageStyle) {
              pageStyle.textContent = '@page { size: A4 ' + state.orientation + '; margin: 10mm; }';
            }
            syncControlStates(PAYLOAD.rows.filter(rowMatchesFilters).length);
          });
        });

        // Print
        document.getElementById('printBtn').addEventListener('click', function() { window.print(); });
        document.getElementById('printBtnMobile').addEventListener('click', function() { window.print(); });

        // Expand / Collapse all departments in Card View
        document.getElementById('expandAllDeptsBtn').addEventListener('click', function() {
          state.collapsedDepts = {};
          renderAll();
        });
        document.getElementById('collapseAllDeptsBtn').addEventListener('click', function() {
          PAYLOAD.depts.forEach(function(d) { state.collapsedDepts[d.key] = true; });
          renderAll();
        });

        // Tracker bar actions
        document.getElementById('jumpCurrBtn').addEventListener('click', function() { jumpToEmployeeSide(false); });
        document.getElementById('jumpNextBtn').addEventListener('click', function() { jumpToEmployeeSide(true); });
        document.getElementById('trackerCloseBtn').addEventListener('click', function() {
          if (state.selectedEmpId) toggleSelectEmp(state.selectedEmpId);
        });

        window.addEventListener('resize', updateStickyOffset);
      }

      initHeaderAndSummary();
      bindEvents();
      renderAll();
    })();
  </script>
</body>
</html>`;
}
