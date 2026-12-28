import { GRADE_LEVELS } from '../constants/config.js';
import {
  buildDeptMap,
  buildHonchoDeptIdSet,
  formatOfficialPostLabel,
  formatOfficialPostParts,
  getEmpCurrentYears,
  getEmpTitleYears,
  calculateGradeYears,
  getMidYearPromoRemark,
  getPromoRemark,
  isAssistant2Grade,
  isAssistant3Grade,
  isTempRemark,
  resolveOfficialTitle,
  traverseOrgTree
} from './helpers.js';

export const DESIGNATED_GRADE_CATEGORIES = [
  '部長級',
  '次長級',
  '所属長級',
  '課長級',
  '班長級'
];

const OFFICIAL_JOB_CATEGORY_LIST = [
  '01教官', '02無線', '03文書専門員', '04情報', '05獣医師（衛生）',
  '06化学', '07社会福祉', '08精神保健', '09医師', '10保健師',
  '11専任教員', '12看護師', '13作業療法', '14栄養士', '15診療放射線',
  '16臨床検査技師', '17歯科医師', '18歯科衛生士', '19薬剤師', '20計量技師',
  '21工業技術', '22電気職', '23機械技師', '24職業指導', '25農学',
  '26農業工学', '27獣医師（畜産）', '28林学', '29水産', '30船舶',
  '31土木', '32建築', '33ジオパーク'
];

const OFFICIAL_JOB_CATEGORY_MAP = Object.fromEntries(
  OFFICIAL_JOB_CATEGORY_LIST.map(entry => [entry.replace(/^\d+/, '').replace(/職$/, ''), entry])
);

const OFFICIAL_JOB_TYPES = [
  '獣医師（衛生）', '獣医師（畜産）', '臨床検査技師', '診療放射線', '歯科衛生士',
  '文書専門員', '精神保健', '社会福祉', '専任教員', '作業療法', '歯科医師',
  '計量技師', '工業技術', '機械技師', '職業指導', '農業工学', 'ジオパーク',
  '保健師', '看護師', '栄養士', '薬剤師', '電気職',
  '教官', '無線', '情報', '化学', '医師', '農学', '林学', '水産', '船舶', '土木', '建築'
];

export const inferOwnJobName = (fileName = '') => {
  const s = String(fileName || '');
  for (const jt of OFFICIAL_JOB_TYPES) {
    const base = jt.replace(/職$/, '');
    if (s.includes(base)) return base;
  }
  return '';
};

export const inferOfficialJobCategory = (fileName = '') => {
  const base = inferOwnJobName(fileName);
  return base ? (OFFICIAL_JOB_CATEGORY_MAP[base] || '') : '';
};

export const formatJobWithSuffix = (jobStr) => {
  const clean = String(jobStr || '').trim().replace(/^[（(]|[）)]$/g, '');
  if (!clean) return '';
  if (/(?:職|師|士|員|官)$/.test(clean) || clean.includes('短時間') || clean.includes('育休') || clean.includes('（') || clean.includes('(')) {
    return clean;
  }
  return `${clean}職`;
};

const formatExcludedParenLabel = (excludeStr) => {
  const label = formatJobWithSuffix(excludeStr);
  return label ? `（${label}）` : '';
};

export const toShortJobName = (excludeStr) => {
  const clean = String(excludeStr || '').trim().replace(/^[（(]|[）)]$/g, '');
  if (!clean) return '';
  return clean.replace(/職$/, '');
};

export const isDesignatedGradeOrTitle = (grade, title) => {
  const g = String(grade || '').trim();
  const t = String(title || '').trim();
  const isHosa1 = g.includes('補佐級I(') || g.includes('補佐級Ⅰ') || g.includes('主任');
  if (g.includes('補佐級') && !isHosa1) return true;
  if (g.includes('課長級') || g.includes('所属長級') || g.includes('次長級') || g.includes('部長級') || g.includes('指定職') || g.includes('班長級')) return true;
  if (isHosa1 || g.includes('係長級') || g.includes('主査') || g === '一般') return false;
  if (['局長', '次長', '課長', '参事', '部長', '場長', '班長', '専門技術員', '企画員', '主幹'].some(k => t.includes(k))) {
    // 役職定年等により級が空欄で「副主任」等になっている場合は除外（上のsomeには含まれないが念のため級なし非指定職をガード）
    if (!g && (t.includes('副主任') || t.includes('副主査'))) return false;
    return true;
  }
  return false;
};

export const getDesignatedDisplayGrade = (gradeStr) => {
  const g = String(gradeStr || '');
  if (g.includes('補佐級II') || g.includes('補佐級III') || g.includes('班長級')) return '班長級';
  if (g.includes('補佐級I(') || g.includes('補佐級Ⅰ') || g.includes('係長級') || g.includes('主任') || g.includes('主査')) return '';
  return g;
};

const isReemploymentRemark = (remark) => {
  const r = String(remark || '');
  return /再任用|再フル|再短|定年前/.test(r);
};

const isYakushokuTeinen = (emp) => {
  if (!emp) return false;
  const nextRem = String(emp.nextEmploymentType || '');
  const nextTitle = String(emp.nextTitle || '');
  return nextRem.includes('役職定年') || nextTitle.includes('副主任');
};

const formatPostFull = (post) => {
  if (!post || post.type === 'unassigned' || post.type === 'retired') return '';
  const resolvedTitle = resolveOfficialTitle(post.title, post.postName);
  if (post.dept || post.group) {
    return formatOfficialPostLabel(post.dept, post.group, resolvedTitle);
  }
  const deptPart = post.fullDept || '';
  return [deptPart, resolvedTitle].filter(Boolean).join('　');
};

const BASE_TITLE_PREFIXES = [
  '副場長', '場長', '副部長', '部長', '副課長', '課長補佐', '課長',
  '副室長', '室長', '副所長', '所長', '副局長', '局長', '次長', '参事', '主幹', '専門技術員', '企画員'
];

const extractJimuToriatsukaiTarget = (title) => {
  const s = String(title || '').trim();
  const idx = s.indexOf('事務取扱');
  if (idx <= 0) return '';
  const before = s.slice(0, idx).trim();
  const splitParts = before.split(/[（(\s　]+/).filter(Boolean);
  let candidate = splitParts.length > 1 ? splitParts[splitParts.length - 1] : before;
  // 括弧やスペース区切りが無い直結表記のみ本職名プレフィックスを除去（例: 副場長特用林産部長 → 特用林産部長）
  if (splitParts.length === 1) {
    for (const prefix of BASE_TITLE_PREFIXES) {
      if (candidate.startsWith(prefix) && candidate.length > prefix.length) {
        candidate = candidate.slice(prefix.length).trim();
        break;
      }
    }
  }
  return candidate;
};

const getJimuToriatsukaiChangeRemark = (predTitle, succTitle) => {
  const prev = extractJimuToriatsukaiTarget(predTitle);
  const next = extractJimuToriatsukaiTarget(succTitle);
  if (!prev && !next) return '';
  if (prev === next) return '';

  if (prev && next) {
    const roleSuffixes = ['部長', '課長', '室長', '班長', '場長', '所長'];
    const sharedRole = roleSuffixes.find(role => prev.endsWith(role) && next.endsWith(role)) || '';
    return `${sharedRole}事務取扱変更（${prev}→${next}）`;
  }
  if (!prev && next) {
    return `事務取扱追加（${next}）`;
  }
  return `事務取扱解除（${prev}）`;
};

const calculateDesignatedGradeYears = (emp, targetYear) =>
  calculateGradeYears(emp, targetYear, { treatAssistant3AsAssistant2: true });

const getDesignatedPromoRemark = (currentGrade, nextGrade) => {
  const promoStr = getPromoRemark(currentGrade, nextGrade);
  if (promoStr === '昇格' && isAssistant3Grade(nextGrade)) return '';
  return promoStr;
};

const formatAssistant2FromRole = (emp, fromPost, isCurrHoncho) => {
  const prefix = isCurrHoncho ? '本庁' : '出先';
  const rawTitle = String(emp?.currentTitle || fromPost?.title || '').trim();
  if (!rawTitle) {
    return `${prefix}${isCurrHoncho ? '班長' : '課長'}`;
  }
  if (rawTitle.includes('班長')) return `${prefix}班長`;
  if (rawTitle.includes('副課長')) return `${prefix}副課長`;
  if (rawTitle.includes('課長')) return `${prefix}課長`;
  return `${prefix}${rawTitle}`;
};

const formatAssistant3Title = (emp, toPost, deptById) => {
  const nextTitle = String(emp?.nextTitle || toPost?.title || '').trim();
  const nDept = deptById[emp?.departmentId];
  let groupName = '';
  if (nDept && emp?.groupId) {
    const gObj = (nDept.groups || []).find(g => g.id === emp.groupId);
    if (gObj) {
      groupName = (gObj.nextName && gObj.nextName.trim())
        ? gObj.nextName.trim()
        : (gObj.name || '').trim();
    }
  }
  if (!groupName) {
    groupName = String(toPost?.group || '').trim();
  }

  if (nextTitle.startsWith('課長補佐兼') && nextTitle !== '課長補佐兼班長') {
    return nextTitle;
  }

  if (groupName) {
    if (groupName.endsWith('班長')) return `課長補佐兼${groupName}`;
    if (groupName.endsWith('班') || groupName.endsWith('係') || groupName.endsWith('室')) {
      return `課長補佐兼${groupName}長`;
    }
    if (nextTitle.includes('班長') || !nextTitle) {
      return `課長補佐兼${groupName}班長`;
    }
    return `課長補佐兼${groupName}${nextTitle.replace(/^課長補佐兼?/, '')}`;
  }

  if (nextTitle.includes('課長補佐')) return nextTitle;
  if (nextTitle) return `課長補佐兼${nextTitle}`;
  return '課長補佐';
};

const getAssistant2To3Remark = (emp, fromPost, toPost, honchoDeptIds, deptById) => {
  if (!emp) return '';
  if (!isAssistant2Grade(emp.currentGrade) || !isAssistant3Grade(emp.nextGrade)) return '';
  if (!honchoDeptIds.has(emp.departmentId)) return '';

  const isCurrHoncho = honchoDeptIds.has(emp.currentDeptId);
  const fromRole = formatAssistant2FromRole(emp, fromPost, isCurrHoncho);
  const fullTitle = formatAssistant3Title(emp, toPost, deptById);
  return `（${fromRole} → 本庁課長補佐）\n${fullTitle}`;
};

const getAssistant3To2Remark = (pred, succ, fromPost, toPost, honchoDeptIds) => {
  if (!pred || !succ) return '';
  if (!isAssistant3Grade(pred.currentGrade) || !isAssistant2Grade(succ.nextGrade)) return '';
  if (!honchoDeptIds.has(succ.departmentId)) return '';

  const predTitle = formatOfficialPostParts(
    fromPost?.dept,
    fromPost?.group,
    resolveOfficialTitle(pred.currentTitle, fromPost?.postName)
  ).titlePart;
  const succTitle = formatOfficialPostParts(
    toPost?.dept,
    toPost?.group,
    resolveOfficialTitle(succ.nextTitle, toPost?.postName)
  ).titlePart;
  if (predTitle && succTitle && predTitle !== succTitle) {
    return `格付変更　${predTitle}→${succTitle}`;
  }
  return '';
};

/**
 * 指定職人事異動様式（提出04）の行データを構築・ソートする
 */
export const buildDesignatedTransferRows = ({
  moves = [],
  retentions = [],
  movesByToPost = {},
  targetYear,
  currentFileName = '',
  departments = [],
  employees = []
}) => {
  const ownJob = inferOwnJobName(currentFileName);
  const honchoDeptIds = buildHonchoDeptIdSet(departments);
  const deptById = {};
  (departments || []).forEach(d => {
    if (d) deptById[d.id] = d;
  });

  let effectiveEmployees = employees;
  if (!effectiveEmployees || effectiveEmployees.length === 0) {
    const empMap = new Map();
    [...(moves || []), ...(retentions || [])].forEach(m => {
      if (m && m.emp) {
        const key = m.emp.id !== undefined ? m.emp.id : m.emp;
        if (!empMap.has(key)) empMap.set(key, m.emp);
      }
    });
    effectiveEmployees = Array.from(empMap.values());
  }

  const normalizedDepartments = (departments || []).filter(Boolean).map(d => ({
    ...d,
    posts: d.posts || [],
    groups: (d.groups || []).map(g => ({
      ...g,
      posts: g.posts || []
    }))
  }));

  const { deptMap, currMap, nextMap } = buildDeptMap(normalizedDepartments, effectiveEmployees);
  const currOrderMap = {};
  const nextOrderMap = {};
  let orgIdx = 0;
  traverseOrgTree(normalizedDepartments, deptMap, currMap, nextMap, 0, (dept, group, title, curr, nxt, type) => {
    if (type === 'system') return;
    if (curr) currOrderMap[curr.id] = orgIdx;
    if (nxt) nextOrderMap[nxt.id] = orgIdx;
    orgIdx++;
  });

  const getRowMainOrder = (row) => {
    const predId = row.predecessor?.emp?.id;
    if (predId !== undefined && currOrderMap[predId] !== undefined) {
      return currOrderMap[predId];
    }
    const succId = row.successor?.emp?.id;
    if (succId !== undefined && nextOrderMap[succId] !== undefined) {
      return nextOrderMap[succId];
    }
    return Number.MAX_SAFE_INTEGER;
  };

  const rawRows = [];
  const usedToMoves = new Set();

  const EMPTY_STATUS = { isOwnDesig: false, isExcludedDesig: false, exclude: '' };

  const getCurrStatus = (move) => {
    if (!move || !move.emp || move.emp.isArchived) return EMPTY_STATUS;
    const emp = move.emp;
    const exclude = String(emp.currentExclude || '').trim();
    const isTemp = isTempRemark(emp.currentEmploymentType);
    if (isTemp) return EMPTY_STATUS;
    const desig = isDesignatedGradeOrTitle(emp.currentGrade, move.fromPost?.title || emp.currentTitle);
    if (exclude !== '') {
      return { isOwnDesig: false, isExcludedDesig: desig || !!move.fromPost?.title, exclude };
    }
    return { isOwnDesig: desig, isExcludedDesig: false, exclude: '' };
  };

  const getNextStatus = (move) => {
    if (!move || !move.emp || move.emp.isArchived) return EMPTY_STATUS;
    const emp = move.emp;
    const exclude = String(emp.nextExclude || '').trim();
    const isTemp = isTempRemark(emp.nextEmploymentType);
    if (isTemp) return EMPTY_STATUS;
    const desig = isDesignatedGradeOrTitle(emp.nextGrade, move.toPost?.title || emp.nextTitle);
    if (exclude !== '') {
      return { isOwnDesig: false, isExcludedDesig: desig || !!move.toPost?.title, exclude };
    }
    return { isOwnDesig: desig, isExcludedDesig: false, exclude: '' };
  };

  const pushPairRows = (predecessor, predSt, successor, succSt, isRetention) => {
    if (!predSt.isOwnDesig && !succSt.isOwnDesig) return;

    if (predSt.isOwnDesig && succSt.isOwnDesig) {
      const predGrade = getDesignatedDisplayGrade(predecessor.emp.currentGrade);
      const succGrade = getDesignatedDisplayGrade(successor.emp.nextGrade);

      if (predGrade && succGrade && predGrade !== succGrade) {
        // 格付が変更になる場合（降格・昇格とも）、元の級の枠（後任なし）と新級の枠（前任空欄）に分離して各級の人数を把握できるようにする
        const gradeChangeLabel = `格付変更　${predGrade}→${succGrade}`;
        rawRows.push({
          postLabel: formatPostFull(predecessor.fromPost),
          gradeLabel: predGrade,
          predecessor,
          predSt,
          successor: null,
          succSt: EMPTY_STATUS,
          isRetention: false,
          gradeChangeLabel
        });
        rawRows.push({
          postLabel: formatPostFull(successor.toPost),
          gradeLabel: succGrade,
          predecessor: null,
          predSt: EMPTY_STATUS,
          successor,
          succSt,
          isRetention: false,
          gradeChangeLabel,
          gradeChangeFromGrade: predGrade
        });
        return;
      }

      rawRows.push({
        postLabel: formatPostFull(predecessor.fromPost),
        gradeLabel: predGrade || succGrade,
        predecessor,
        predSt,
        successor,
        succSt,
        isRetention
      });
      return;
    }

    if (predSt.isOwnDesig && !succSt.isOwnDesig) {
      rawRows.push({
        postLabel: formatPostFull(predecessor.fromPost),
        gradeLabel: getDesignatedDisplayGrade(predecessor.emp.currentGrade),
        predecessor,
        predSt,
        successor: succSt.isExcludedDesig ? successor : null,
        succSt: succSt.isExcludedDesig ? succSt : EMPTY_STATUS,
        isRetention: false
      });
      return;
    }

    // !predSt.isOwnDesig && succSt.isOwnDesig
    const succGrade = getDesignatedDisplayGrade(successor.emp.nextGrade);
    const predGrade = predSt.isExcludedDesig ? getDesignatedDisplayGrade(predecessor?.emp?.currentGrade) : '';
    const hasCombinedGradeChange = Boolean(predSt.isExcludedDesig && predGrade && succGrade && predGrade !== succGrade);
    rawRows.push({
      postLabel: formatPostFull(successor.toPost),
      gradeLabel: succGrade,
      predecessor: predSt.isExcludedDesig ? predecessor : null,
      predSt: predSt.isExcludedDesig ? predSt : EMPTY_STATUS,
      successor,
      succSt,
      isRetention: false,
      ...(hasCombinedGradeChange ? {
        gradeChangeLabel: `格付変更　${predGrade}→${succGrade}`,
        gradeChangeFromGrade: predGrade
      } : {})
    });
  };

  // 1. 異動があるポスト（前任者ベース：同一ポスト内で同格付同士を優先ペアリング）
  const outMovesByPost = new Map();
  moves.forEach(move => {
    if (move.fromPost.type === 'unassigned' || move.fromPost.type === 'retired') return;
    if (!outMovesByPost.has(move.fromPostId)) {
      outMovesByPost.set(move.fromPostId, []);
    }
    outMovesByPost.get(move.fromPostId).push(move);
  });

  outMovesByPost.forEach((outMoves, postId) => {
    const inMoves = (movesByToPost[postId] || []).filter(m => !usedToMoves.has(m));
    const usedOut = new Set();
    const pairs = [];

    // Pass 1-a: 自職種の指定職同士で表示格付が一致するペアを最優先
    outMoves.forEach((outMove, idx) => {
      const predSt = getCurrStatus(outMove);
      if (!predSt.isOwnDesig) return;
      const predGrade = getDesignatedDisplayGrade(outMove.emp.currentGrade);
      if (!predGrade) return;

      const succ = inMoves.find(m => {
        if (usedToMoves.has(m)) return false;
        const st = getNextStatus(m);
        return st.isOwnDesig && getDesignatedDisplayGrade(m.emp.nextGrade) === predGrade;
      });
      if (succ) {
        usedOut.add(idx);
        usedToMoves.add(succ);
        pairs.push([outMove, predSt, succ, getNextStatus(succ)]);
      }
    });

    // Pass 1-b: 残りの自職種指定職前任者に対して、自職種指定職（格付変更）＞他職種除外＞その他後任＞なし をペアリング
    outMoves.forEach((outMove, idx) => {
      if (usedOut.has(idx)) return;
      const predSt = getCurrStatus(outMove);
      if (!predSt.isOwnDesig) return;

      const availIn = inMoves.filter(m => !usedToMoves.has(m));
      const ownSucc = availIn.find(m => getNextStatus(m).isOwnDesig);
      const exclSucc = availIn.find(m => getNextStatus(m).isExcludedDesig);
      const succ = ownSucc || exclSucc || availIn[0] || null;
      if (succ) {
        usedToMoves.add(succ);
      }
      usedOut.add(idx);
      pairs.push([outMove, predSt, succ, getNextStatus(succ)]);
    });

    // Pass 1-c: 残りの非指定職/他職種除外の前任者に対して、自職種指定職後任をペアリング（他職種除外を優先）
    const remNonOwnOut = outMoves
      .map((outMove, idx) => ({ outMove, idx, predSt: getCurrStatus(outMove) }))
      .filter(item => !usedOut.has(item.idx))
      .sort((a, b) => (b.predSt.isExcludedDesig ? 1 : 0) - (a.predSt.isExcludedDesig ? 1 : 0));

    remNonOwnOut.forEach(({ outMove, idx, predSt }) => {
      const availIn = inMoves.filter(m => !usedToMoves.has(m));
      const ownSucc = availIn.find(m => getNextStatus(m).isOwnDesig);
      if (ownSucc) {
        usedToMoves.add(ownSucc);
        usedOut.add(idx);
        pairs.push([outMove, predSt, ownSucc, getNextStatus(ownSucc)]);
      }
    });

    pairs.forEach(([pred, predSt, succ, succSt]) => {
      pushPairRows(pred, predSt, succ, succSt, false);
    });
  });

  // 2. 前任者がいない新設指定職ポスト（後任者ベース）
  moves.forEach(move => {
    if (usedToMoves.has(move)) return;
    if (move.toPost.type === 'retired' || move.toPost.type === 'unassigned') return;
    const succSt = getNextStatus(move);
    if (succSt.isOwnDesig) {
      rawRows.push({
        postLabel: formatPostFull(move.toPost),
        gradeLabel: getDesignatedDisplayGrade(move.emp.nextGrade),
        predecessor: null,
        predSt: EMPTY_STATUS,
        successor: move,
        succSt,
        isRetention: false
      });
    }
  });

  // 3. 同一枠継続（留任、または同一枠内での職種変更・格付変更・指定職化・役職定年降任など）
  retentions.forEach(move => {
    const predSt = getCurrStatus(move);
    const succSt = getNextStatus(move);

    if (!predSt.isOwnDesig && !succSt.isOwnDesig) return;
    pushPairRows(move, predSt, move, succSt, true);
  });

  const wrappedRows = rawRows.map((row, origIdx) => {
    const { isRetention, predSt, succSt } = row;
    const pred = row.predecessor?.emp || {};
    const succ = row.successor?.emp || {};
    const succPost = row.successor?.fromPost || {};

    // --- 今年度配置側（C〜H列） ---
    let predName = '';
    let predAge = '';
    let predBirthDate = '';
    let predCurrentYears = '';
    let predTitleYears = '';
    let predGradeYears = '';

    if (predSt.isOwnDesig) {
      predName = pred.name || '';
      predAge = pred.ageNextYear ?? pred.age ?? '';
      predBirthDate = pred.birthDate || '';
      predCurrentYears = getEmpCurrentYears(pred, targetYear - 1, false) || '';
      predTitleYears = getEmpTitleYears(pred);
      predGradeYears = calculateDesignatedGradeYears(pred, targetYear);
    } else if (predSt.isExcludedDesig) {
      // 記載例 Row 9: 氏　名に「〇〇　〇〇\n（〇〇職）」、年齢・年数は空欄（格付変更を伴う場合は旧格付を上に付記）
      const parenJob = formatExcludedParenLabel(predSt.exclude);
      const rawName = (pred.name || '').trim();
      const lines = [];
      if (row.gradeChangeFromGrade) {
        lines.push(`（${row.gradeChangeFromGrade}）`);
      }
      if (rawName && rawName !== predSt.exclude && rawName !== parenJob) {
        lines.push(rawName);
      }
      if (parenJob) {
        lines.push(parenJob);
      }
      predName = lines.join('\n');
    } else if (row.gradeChangeFromGrade) {
      // 格付変更の新級側行：前任者氏名欄に「（格付変更）」を表示
      predName = '（格付変更）';
    }

    // 異動案（H列: 留任 / 転任 / 退職 / 廃止 / （新設））
    let predReason = '';
    const isPredRetiring = Boolean(
      row.predecessor && (
        row.predecessor.toPost?.type === 'retired' ||
        (!isReemploymentRemark(pred.currentEmploymentType) && isReemploymentRemark(pred.nextEmploymentType))
      )
    );

    if (isRetention) {
      predReason = '留任';
    } else if (!predSt.isOwnDesig) {
      // 格付変更の新級側行は「（新設）」とせず空欄（純新設・他職種からの職種変更のみは「（新設）」）
      predReason = row.gradeChangeFromGrade ? '' : '（新設）';
    } else if (!succSt.isOwnDesig) {
      // 来年度に自職種の指定職後任がいない（職種変更 or ポスト廃止）
      if (succSt.isExcludedDesig) {
        // 他職種への職種変更：退職時は「退職」、現職が通常部署へ転出する場合は「転任」、それ以外は「廃止」
        predReason = isPredRetiring ? '退職' : (row.predecessor?.toPost?.type === 'regular' ? '転任' : '廃止');
      } else if (isPredRetiring) {
        predReason = '退職';
      } else if (isYakushokuTeinen(pred)) {
        // 吹き出し: 役職定年により副主任として勤務継続する場合は「転任」
        predReason = '転任';
      } else if (row.gradeChangeLabel) {
        // 格付変更の旧級側行で前任者が退職・役職定年以外で転出する場合も「転任」
        predReason = '転任';
      } else {
        predReason = '廃止';
      }
    } else {
      // 自職種の指定職後任がいる通常の交代（記載例 Row 6: 退職 / Row 7: 転任）
      predReason = isPredRetiring ? '退職' : '転任';
    }

    // --- 来年度配置（案）側（I〜O列） ---
    let displaySuccName = '';
    let displaySuccAge = '';
    let displaySuccCurrentYears = '';
    let displaySuccTitleYears = '';
    let displaySuccGradeYears = '';
    let displaySuccPostLabel = '';
    let succRemark = '';

    if (isRetention) {
      // 記載例 Row 10: 留任時は右側空欄（同一枠内で昇任・昇格・補佐級II→III・III→II・事務取扱変更がある場合のみ備考に表示）
      const retentionRemarks = [];
      const promoStr = getDesignatedPromoRemark(pred.currentGrade || '', succ.nextGrade || '');
      if (promoStr) {
        retentionRemarks.push(promoStr);
      }
      const a2To3Str = getAssistant2To3Remark(succ, row.predecessor?.fromPost, row.successor?.toPost, honchoDeptIds, deptById);
      if (a2To3Str) {
        retentionRemarks.push(a2To3Str);
      }
      const a3To2Str = getAssistant3To2Remark(pred, succ, row.predecessor?.fromPost, row.successor?.toPost, honchoDeptIds);
      if (a3To2Str) {
        retentionRemarks.push(a3To2Str);
      }
      const jimuChangeStr = getJimuToriatsukaiChangeRemark(pred.currentTitle, succ.nextTitle);
      if (jimuChangeStr) {
        retentionRemarks.push(jimuChangeStr);
      }
      succRemark = retentionRemarks.join('\n');
    } else if (succSt.isOwnDesig) {
      displaySuccName = succ.name || '';
      displaySuccAge = succ.ageNextYear ?? succ.age ?? '';
      displaySuccCurrentYears = succ.currentYears || '';
      displaySuccTitleYears = getEmpTitleYears(succ);
      displaySuccGradeYears = calculateDesignatedGradeYears(succ, targetYear);
      displaySuccPostLabel = formatPostFull(succPost);

      const remarkParts = [];
      if (row.gradeChangeLabel) {
        remarkParts.push(row.gradeChangeLabel);
      }
      if (predSt.isExcludedDesig) {
        // 記載例 Row 9: 職種変更　〇〇職→〇〇職
        const fromJob = formatJobWithSuffix(predSt.exclude);
        const toJob = formatJobWithSuffix(ownJob);
        remarkParts.push(`職種変更　${fromJob}→${toJob}`);
      }
      const promoStr = getDesignatedPromoRemark(succ.currentGrade || '', succ.nextGrade || '');
      if (promoStr) {
        remarkParts.push(promoStr);
      }
      const a2To3Str = getAssistant2To3Remark(succ, row.successor?.fromPost, row.successor?.toPost, honchoDeptIds, deptById);
      if (a2To3Str) {
        remarkParts.push(a2To3Str);
      }
      if (predSt.isOwnDesig && !row.gradeChangeLabel) {
        const a3To2Str = getAssistant3To2Remark(pred, succ, row.predecessor?.fromPost, row.successor?.toPost, honchoDeptIds);
        if (a3To2Str) {
          remarkParts.push(a3To2Str);
        }
        const jimuChangeStr = getJimuToriatsukaiChangeRemark(pred.currentTitle, succ.nextTitle);
        if (jimuChangeStr) {
          remarkParts.push(jimuChangeStr);
        }
      }
      const sMid = getMidYearPromoRemark(succ);
      if (sMid) {
        remarkParts.push(`(${sMid})`);
      }
      succRemark = remarkParts.join('\n');
    } else if (succSt.isExcludedDesig) {
      // 記載例 Row 8: 氏名に「（事務職）」、年齢〜R8所属は空欄、備考に「職種変更　〇〇職→事務職」
      displaySuccName = formatExcludedParenLabel(succSt.exclude);
      const fromJob = formatJobWithSuffix(ownJob);
      const toJob = formatJobWithSuffix(succSt.exclude);
      succRemark = `職種変更　${fromJob}→${toJob}`;
    } else if (predSt.isOwnDesig) {
      // 純廃止は空欄、格付変更時は「（格付変更）」と記載
      if (row.gradeChangeLabel) {
        displaySuccName = '（格付変更）';
        succRemark = row.gradeChangeLabel;
      } else {
        displaySuccName = '';
      }
    }

    return {
      data: {
        postLabel: row.postLabel,
        gradeLabel: row.gradeLabel,
        predName,
        predAge,
        predBirthDate,
        predCurrentYears,
        predTitleYears,
        predGradeYears,
        predReason,
        succName: displaySuccName,
        succAge: displaySuccAge,
        succCurrentYears: displaySuccCurrentYears,
        succTitleYears: displaySuccTitleYears,
        succGradeYears: displaySuccGradeYears,
        succPostLabel: displaySuccPostLabel,
        succRemark
      },
      mainOrder: getRowMainOrder(row),
      hasPred: Boolean(row.predecessor?.emp && currOrderMap[row.predecessor.emp.id] !== undefined),
      origIdx
    };
  });

  // 格付順（部長級→次長級→所属長級→課長級→班長級） × メイン画面の上からの並び順
  const desigGradeOrder = { '部長級': 10, '次長級': 9, '所属長級': 8, '課長級': 7, '班長級': 5 };
  wrappedRows.sort((a, b) => {
    const levelA = desigGradeOrder[a.data.gradeLabel] ?? GRADE_LEVELS[a.data.gradeLabel] ?? 0;
    const levelB = desigGradeOrder[b.data.gradeLabel] ?? GRADE_LEVELS[b.data.gradeLabel] ?? 0;
    if (levelA !== levelB) {
      return levelB - levelA;
    }

    if (a.mainOrder !== b.mainOrder) {
      return a.mainOrder - b.mainOrder;
    }

    if (a.hasPred !== b.hasPred) {
      return a.hasPred ? -1 : 1;
    }

    return a.origIdx - b.origIdx;
  });

  return wrappedRows.map(item => item.data);
};

export const groupDesignatedTransferRowsByGrade = (rows = []) => {
  const sectionMap = new Map(DESIGNATED_GRADE_CATEGORIES.map(grade => [grade, []]));
  const extraRows = [];

  (rows || []).forEach(row => {
    const grade = row?.gradeLabel;
    if (sectionMap.has(grade)) {
      sectionMap.get(grade).push(row);
    } else {
      extraRows.push(row);
    }
  });

  const sections = DESIGNATED_GRADE_CATEGORIES.map(grade => ({
    grade,
    rows: sectionMap.get(grade)
  }));

  if (extraRows.length > 0) {
    sections.push({ grade: 'その他', rows: extraRows });
  }

  return sections;
};
