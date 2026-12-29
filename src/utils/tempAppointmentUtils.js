import { calculateAge, isTempRemark, buildDeptMap, traverseOrgTree } from './helpers.js';
import { toReiwa } from './chainTransferParser.js';
import { inferOwnJobName, formatJobWithSuffix } from './designatedTransferUtils.js';

export const toFullWidthDigits = (val) =>
  String(val ?? '').replace(/[0-9]/g, (c) => String.fromCharCode(c.charCodeAt(0) + 0xfee0));

const normalizeZero = (n) => (n === 0 ? 0 : n);

const SHORT_TIME_REMARK_RE = /定年前|再任短|再短|時短|短時間/;
const SHORT_TIME_EXCLUDE_RE = /短時間|時短/;
const SHINKO_DEPT_RE = /^(海草|那賀|伊都|有田|日高|西牟婁|東牟婁)(農林水産振興部|建設部|地域振興部|健康福祉部)$/;
const SHINKO_SHORT_RE = /^(海草|那賀|伊都|有田|日高|西牟婁|東牟婁)(?:振興局)?(?:農林水産振興部|建設部|地域振興部|健康福祉部)?$/;
const SHINKO_SPLIT_RE = /^(.+?振興局)(.+部.*)$/;

const getRawDeptName = (dept, isNext) =>
  ((isNext && dept?.nextName && dept.nextName.trim()) ? dept.nextName : (dept?.name || '')).trim();

const formatInlineDeptName = (dept, isNext) => {
  const raw = getRawDeptName(dept, isNext);
  const m = raw.match(SHINKO_DEPT_RE);
  return m ? `${m[1]}振興局${m[2]}` : raw;
};

const formatShortVacancyDeptName = (dept) => {
  const raw = getRawDeptName(dept, false);
  const m = raw.match(SHINKO_SHORT_RE);
  return m ? m[1] : raw;
};

const formatTableDeptLabel = (dept) => {
  const raw = getRawDeptName(dept, true);
  const m = raw.match(SHINKO_DEPT_RE);
  if (m) return `${m[1]}振興局\n${m[2]}`;
  const mSplit = raw.match(SHINKO_SPLIT_RE);
  if (mSplit) return `${mSplit[1]}\n${mSplit[2]}`;
  return raw;
};

const compactName = (emp) => String(emp?.name || '').replace(/[\s　]+/g, '').trim();

const formatDeptPerson = (dept, isNext, emp, suffix = '') => {
  const deptPart = formatInlineDeptName(dept, isNext);
  const namePart = compactName(emp);
  const base = [deptPart, namePart].filter(Boolean).join(' ');
  return suffix ? `${base}（${suffix}）` : base;
};

const getGroupName = (group) =>
  ((group?.nextName && group.nextName.trim()) ? group.nextName : (group?.name || '')).trim();

const isCurrNonTemp = (cat) => cat === 'regular' || cat === 'yakushoku' || cat === 'saininyo';
const isNextNonTemp = (cat) => cat === 'regular' || cat === 'yakushoku' || cat === 'saininyo' || cat === 'new_hire';
const isCurrIncl = (cat) => isCurrNonTemp(cat) || cat === 'temp';
const isNextIncl = (cat) => isNextNonTemp(cat) || cat === 'temp';

const getSlotKey = (emp, isNext) => {
  const postId = isNext ? emp.postId : emp.currentPostId;
  const groupPostId = isNext ? emp.groupPostId : emp.currentGroupPostId;
  if (postId) return `P:${postId}`;
  if (groupPostId) return `GP:${groupPostId}`;
  return null;
};

export const generateTempAppointmentData = (
  employees = [],
  departments = [],
  targetYear = 2027,
  currentFileName = ''
) => {
  const yr = Number(targetYear) || 2027;
  const nextEraNum = toReiwa(yr);
  const prevEraNum = nextEraNum - 1;
  const prevEraFW = toFullWidthDigits(prevEraNum);
  const nextEraFW = toFullWidthDigits(nextEraNum);

  const ownJobBase = inferOwnJobName(currentFileName);
  const jobLabel = formatJobWithSuffix(ownJobBase) || '〇〇職';

  const activeEmps = (employees || []).filter(e => e && !e.isArchived);
  const regularDepts = (departments || []).filter(
    d => d && d.type === 'regular' && !(d.name || '').includes('退職')
  );
  const regularDeptMap = new Map(regularDepts.map(d => [d.id, d]));

  // 組織順マップを構築（明細の並び順をメイン画面と揃える）
  const normalizedDepartments = (departments || []).filter(Boolean).map(d => ({
    ...d,
    posts: d.posts || [],
    groups: (d.groups || []).map(g => ({
      ...g,
      posts: g.posts || []
    }))
  }));
  const { deptMap, currMap, nextMap } = buildDeptMap(normalizedDepartments, activeEmps);
  const currOrderMap = {};
  const nextOrderMap = {};
  let orgIdx = 0;
  traverseOrgTree(normalizedDepartments, deptMap, currMap, nextMap, 0, (_dept, _group, _title, curr, nxt, type) => {
    if (type === 'system') return;
    if (curr && currOrderMap[curr.id] === undefined) currOrderMap[curr.id] = orgIdx;
    if (nxt && nextOrderMap[nxt.id] === undefined) nextOrderMap[nxt.id] = orgIdx;
    orgIdx++;
  });

  const getCurrOrder = (emp) => (currOrderMap[emp.id] !== undefined ? currOrderMap[emp.id] : 999999);
  const getNextOrder = (emp) => (nextOrderMap[emp.id] !== undefined ? nextOrderMap[emp.id] : 999999);

  const classifyForTemp = (emp, isNext) => {
    const deptId = isNext ? emp.departmentId : emp.currentDeptId;
    if (!deptId || deptId === 'unassigned') return 'unassigned';
    if (deptId === 'retired' || !regularDeptMap.has(deptId)) return 'retired';

    const excludeVal = String((isNext ? emp.nextExclude : emp.currentExclude) || '').trim();
    const remark = String((isNext ? emp.nextEmploymentType : emp.currentEmploymentType) || '').trim();
    const title = String((isNext ? emp.nextTitle : emp.currentTitle) || '').trim();
    const name = String(emp.name || '').trim();

    // 「定年前再任用時短」は「再任用」を含むため、他カウント除外・再任用より先に短時間判定
    if (SHORT_TIME_REMARK_RE.test(remark) || SHORT_TIME_EXCLUDE_RE.test(excludeVal)) {
      return 'short_time';
    }
    if (excludeVal !== '') return 'excluded';
    if (isTempRemark(remark) || /^臨任/.test(name)) return 'temp';
    if (remark.includes('役職定年') || title === '副主任') return 'yakushoku';
    if (remark.includes('再任用') || remark.includes('再フル')) return 'saininyo';
    if (isNext && (remark.includes('新採') || /^新規?採用/.test(name))) {
      const currDeptId = emp.currentDeptId;
      const currExclude = String(emp.currentExclude || '').trim();
      const currRemark = String(emp.currentEmploymentType || '').trim();
      const currName = String(emp.name || '').trim();
      const isNotCurrNonTemp =
        !currDeptId ||
        currDeptId === 'unassigned' ||
        currDeptId === 'retired' ||
        !regularDeptMap.has(currDeptId) ||
        currExclude !== '' ||
        SHORT_TIME_REMARK_RE.test(currRemark) ||
        isTempRemark(currRemark) ||
        /^臨任/.test(currName);
      if (isNotCurrNonTemp) return 'new_hire';
    }
    return 'regular';
  };

  // 全職員の今年度・来年度区分を事前計算
  const empMeta = activeEmps.map(emp => ({
    emp,
    currCat: classifyForTemp(emp, false),
    nextCat: classifyForTemp(emp, true),
    currOrder: getCurrOrder(emp),
    nextOrder: getNextOrder(emp)
  }));

  // 所属別集計初期化
  const deptStatsMap = new Map();
  regularDepts.forEach(dept => {
    deptStatsMap.set(dept.id, {
      dept,
      currTemp: 0,
      nextTemp: 0,
      currIncl: 0,
      nextIncl: 0,
      nextExcl: 0,
      currGroupIncl: new Map(),
      nextGroupIncl: new Map(),
      currOccupiedSlots: new Set(),
      nextNonTempEmps: [],
      nextTempEmps: [],
      leavingToOtherDepts: []
    });
  });

  empMeta.forEach(({ emp, currCat, nextCat }) => {
    if (isCurrIncl(currCat) && deptStatsMap.has(emp.currentDeptId)) {
      const st = deptStatsMap.get(emp.currentDeptId);
      st.currIncl += 1;
      if (currCat === 'temp') st.currTemp += 1;
      if (emp.currentGroupId) {
        st.currGroupIncl.set(emp.currentGroupId, (st.currGroupIncl.get(emp.currentGroupId) || 0) + 1);
      }
      const cSlot = getSlotKey(emp, false);
      if (cSlot) st.currOccupiedSlots.add(cSlot);
      if (emp.departmentId !== emp.currentDeptId && regularDeptMap.has(emp.departmentId) && isNextNonTemp(nextCat)) {
        st.leavingToOtherDepts.push(emp);
      }
    }

    if (isNextIncl(nextCat) && deptStatsMap.has(emp.departmentId)) {
      const st = deptStatsMap.get(emp.departmentId);
      st.nextIncl += 1;
      if (nextCat === 'temp') {
        st.nextTemp += 1;
        st.nextTempEmps.push(emp);
      } else {
        st.nextExcl += 1;
        st.nextNonTempEmps.push(emp);
      }
      if (emp.groupId) {
        st.nextGroupIncl.set(emp.groupId, (st.nextGroupIncl.get(emp.groupId) || 0) + 1);
      }
    }
  });

  // ① R{prev}.4月時点の欠員（今年度臨任数）
  let currTempTotal = 0;
  const vacancyDetailParts = [];
  regularDepts.forEach(dept => {
    const st = deptStatsMap.get(dept.id);
    if (st.currTemp > 0) {
      currTempTotal += st.currTemp;
      vacancyDetailParts.push(`${formatShortVacancyDeptName(dept)}${toFullWidthDigits(st.currTemp)}名`);
    }
  });
  const currentVacancyCount = normalizeZero(-currTempTotal);
  const currentVacancyDetail = vacancyDetailParts.join('、');

  // ② 職員区分の増減内訳（離脱・退職は今年度組織順、流入・採用は来年度組織順）
  const retire60Items = [];
  const retireYakushokuItems = [];
  const earlyRetireItems = [];
  const yakushokuIncItems = [];
  const saininyoToShortItems = [];
  const saininyoRetireItems = [];
  const saininyoIncItems = [];
  const newHireEmps = [];
  const pullbackEmpItems = [];
  let pullbackEmpCount = 0;

  const byCurrOrder = [...empMeta].sort((a, b) => a.currOrder - b.currOrder);
  byCurrOrder.forEach(({ emp, currCat, nextCat }) => {
    const currDept = regularDeptMap.get(emp.currentDeptId);
    const ageNextRaw = calculateAge(emp.birthDate, yr);
    const ageNext = (ageNextRaw !== '' && ageNextRaw !== null && !isNaN(Number(ageNextRaw))) ? Number(ageNextRaw) : null;

    if (currCat === 'regular' && nextCat !== 'regular') {
      if (nextCat === 'yakushoku' || ageNext === 60) {
        retire60Items.push(formatDeptPerson(currDept, false, emp));
      } else if (ageNext !== null && ageNext > 60) {
        retireYakushokuItems.push(formatDeptPerson(currDept, false, emp));
      } else {
        const suffix = (nextCat === 'excluded' && emp.nextExclude?.trim()) ? emp.nextExclude.trim() : '';
        earlyRetireItems.push(formatDeptPerson(currDept, false, emp, suffix));
      }
    } else if (currCat === 'yakushoku' && nextCat !== 'yakushoku') {
      retireYakushokuItems.push(formatDeptPerson(currDept, false, emp));
    } else if (currCat === 'saininyo' && nextCat !== 'saininyo') {
      if (nextCat === 'short_time') {
        saininyoToShortItems.push(formatDeptPerson(currDept, false, emp));
      } else {
        saininyoRetireItems.push(formatDeptPerson(currDept, false, emp));
      }
    }
  });

  const byNextOrder = [...empMeta].sort((a, b) => a.nextOrder - b.nextOrder);
  byNextOrder.forEach(({ emp, currCat, nextCat }) => {
    const nextDept = regularDeptMap.get(emp.departmentId);

    if (nextCat === 'yakushoku' && currCat !== 'yakushoku') {
      yakushokuIncItems.push(formatDeptPerson(nextDept, true, emp));
    } else if (nextCat === 'saininyo' && currCat !== 'saininyo') {
      saininyoIncItems.push(formatDeptPerson(nextDept, true, emp));
    } else if (nextCat === 'new_hire') {
      newHireEmps.push(emp);
    } else if (nextCat === 'regular' && currCat !== 'regular') {
      pullbackEmpCount += 1;
      const context =
        (currCat === 'excluded' && emp.currentExclude?.trim())
          ? emp.currentExclude.trim()
          : (currCat === 'temp'
            ? '臨任から正規'
            : (String(emp.nextEmploymentType || '').includes('育代') ? '育代' : ''));
      pullbackEmpItems.push(formatDeptPerson(nextDept, true, emp, context));
    }
  });

  // 新規採用増の詳細テキスト
  const hasAnyNewHireCategory = newHireEmps.some(e => /[（(][^）)]+[）)]/.test(String(e.nextEmploymentType || '')));
  let newHireDetail = '';
  if (hasAnyNewHireCategory) {
    const catCounts = new Map();
    newHireEmps.forEach(e => {
      const m = String(e.nextEmploymentType || '').match(/[（(]([^）)]+)[）)]/);
      const cat = m ? m[1].trim() : '通常';
      catCounts.set(cat, (catCounts.get(cat) || 0) + 1);
    });
    newHireDetail = Array.from(catCounts.entries())
      .map(([cat, cnt]) => `${cat}${toFullWidthDigits(cnt)}名`)
      .join('、');
  } else if (newHireEmps.length > 0) {
    newHireDetail = newHireEmps
      .map(e => formatDeptPerson(regularDeptMap.get(e.departmentId), true, e))
      .join('、');
  }

  // 所属定員増減（引き上げ増 / 新たな課室等に配置）
  let pullbackDeptCount = 0;
  let newPostCount = 0;
  const pullbackItems = [...pullbackEmpItems];
  const newPostItems = [];

  regularDepts.forEach(dept => {
    const st = deptStatsMap.get(dept.id);
    const deltaIncl = st.nextIncl - st.currIncl;

    if (deltaIncl < 0) {
      const k = -deltaIncl;
      pullbackDeptCount += k;
      const sortedLeavers = [...st.leavingToOtherDepts].sort((a, b) => getNextOrder(a) - getNextOrder(b));
      const matched = sortedLeavers.slice(0, k);
      matched.forEach(e => {
        pullbackItems.push(formatDeptPerson(regularDeptMap.get(e.departmentId), true, e, formatInlineDeptName(dept, false)));
      });
      const rem = k - matched.length;
      if (rem > 0) {
        pullbackItems.push(`${formatInlineDeptName(dept, false)}（${toFullWidthDigits(rem)}名減）`);
      }
    } else if (deltaIncl > 0) {
      const k = deltaIncl;
      newPostCount += k;
      const tag = st.currIncl === 0 ? '新設' : '増員';

      const ranked = st.nextNonTempEmps.map(e => {
        const nSlot = getSlotKey(e, true);
        const isVacantSlot = Boolean(nSlot && !st.currOccupiedSlots.has(nSlot));
        const isIncoming = e.currentDeptId !== dept.id;
        const isGrowingGroup = Boolean(
          e.groupId && (st.nextGroupIncl.get(e.groupId) || 0) > (st.currGroupIncl.get(e.groupId) || 0)
        );
        let priority = 4;
        if (isVacantSlot) priority = 1;
        else if (isIncoming && isGrowingGroup) priority = 2;
        else if (isIncoming) priority = 3;
        return { emp: e, priority, order: getNextOrder(e) };
      });
      ranked.sort((a, b) => (a.priority !== b.priority ? a.priority - b.priority : a.order - b.order));

      const matched = ranked.filter(r => r.priority <= 3).slice(0, k);
      matched.forEach(({ emp }) => {
        newPostItems.push(formatDeptPerson(dept, true, emp, tag));
      });
      const rem = k - matched.length;
      if (rem > 0) {
        newPostItems.push(`${formatInlineDeptName(dept, true)}（${tag}${rem > 1 ? `${toFullWidthDigits(rem)}名` : ''}）`);
      }
    }
  });

  const changeRows = [
    {
      key: 'retire60',
      label: `　Ｒ${prevEraFW}年度末退職減（60歳到達）`,
      value: normalizeZero(-retire60Items.length),
      detail: retire60Items.join('、'),
      comment: '60歳に到達する人を全て計上',
      countComment: '減の場合「－」で入力'
    },
    {
      key: 'retireYakushoku',
      label: `　Ｒ${prevEraFW}年度末定年退職減（副主任減）`,
      value: normalizeZero(-retireYakushokuItems.length),
      detail: retireYakushokuItems.join('、'),
      comment: '役職定年後に定年退職を迎える人を計上'
    },
    {
      key: 'earlyRetire',
      label: `　Ｒ${prevEraFW}年度早期退職減`,
      value: normalizeZero(-earlyRetireItems.length),
      detail: earlyRetireItems.join('、'),
      comment: '年度中に早期退職した（する）人を計上'
    },
    {
      key: 'yakushokuInc',
      label: `　Ｒ${nextEraFW}年度役職定年（副主任）増`,
      value: yakushokuIncItems.length,
      detail: yakushokuIncItems.join('、'),
      comment: '60歳到達後、次年度で役職定年で引き続き雇用される人を計上'
    },
    {
      key: 'saininyoToShort',
      label: `　Ｒ${nextEraFW}年度再任用フル減（フル→短）`,
      value: normalizeZero(-saininyoToShortItems.length),
      detail: saininyoToShortItems.join('、'),
      comment: '再任用のうち、フルタイムから短時間に変更になる人を計上'
    },
    {
      key: 'saininyoRetire',
      label: `　Ｒ${nextEraFW}年度再任用フル減（退職）`,
      value: normalizeZero(-saininyoRetireItems.length),
      detail: saininyoRetireItems.join('、'),
      comment: '再任用フルタイムから退職等となる人を計上'
    },
    {
      key: 'saininyoInc',
      label: `　Ｒ${nextEraFW}年度再任用フル増（採用）`,
      value: saininyoIncItems.length,
      detail: saininyoIncItems.join('、'),
      comment: '新たに再任用フルで増になる人を計上'
    },
    {
      key: 'newHire',
      label: `　Ｒ${nextEraFW}年度新規採用増`,
      value: newHireEmps.length,
      detail: newHireDetail,
      comment: '新規採用者を計上'
    },
    {
      key: 'pullback',
      label: `　Ｒ${nextEraFW}年度他部局からの引き上げ増`,
      value: pullbackEmpCount + pullbackDeptCount,
      detail: pullbackItems.join('、'),
      comment: '他部局から引き上げ増になる人を計上'
    },
    {
      key: 'newPost',
      label: `　Ｒ${nextEraFW}年度新たな課室等に配置`,
      value: normalizeZero(-newPostCount),
      detail: newPostItems.join('、'),
      comment: '新たな課室等に配置する人を計上'
    }
  ];

  const netChange = normalizeZero(changeRows.reduce((s, r) => s + r.value, 0));
  const projectedVacancy = normalizeZero(currentVacancyCount + netChange);

  // 下部テーブル（来年度臨任配置のある所属）
  const requestRows = [];
  regularDepts.forEach(dept => {
    const st = deptStatsMap.get(dept.id);
    if (st.nextTemp <= 0) return;

    const deltaIncl = st.nextIncl - st.currIncl;
    let prefix = '';
    if (deltaIncl > 0) {
      const groupIncParts = [];
      (dept.groups || []).forEach(g => {
        const gDiff = (st.nextGroupIncl.get(g.id) || 0) - (st.currGroupIncl.get(g.id) || 0);
        if (gDiff > 0) {
          const gName = getGroupName(g);
          if (gName) {
            groupIncParts.push(`${gName}職員${toFullWidthDigits(gDiff)}名増員`);
          }
        }
      });
      if (groupIncParts.length > 0) {
        prefix = `${groupIncParts.join('・')}（必要職員数${st.nextIncl}名）`;
      } else {
        prefix = `職員${toFullWidthDigits(deltaIncl)}名増員（必要職員数${st.nextIncl}名）`;
      }
    } else if (deltaIncl < 0) {
      prefix = `職員${toFullWidthDigits(Math.abs(deltaIncl))}名減員（必要職員数${st.nextIncl}名）`;
    }

    const groupObjMap = new Map((dept.groups || []).map(g => [g.id, g]));
    const orderedGroupIds = (dept.groups || []).map(g => g.id);
    const tempGroupCounts = new Map();
    st.nextTempEmps.forEach(emp => {
      if (emp.groupId && groupObjMap.has(emp.groupId)) {
        tempGroupCounts.set(emp.groupId, (tempGroupCounts.get(emp.groupId) || 0) + 1);
      }
    });
    const namedEntries = orderedGroupIds
      .filter(gid => tempGroupCounts.has(gid))
      .map(gid => [getGroupName(groupObjMap.get(gid)), tempGroupCounts.get(gid)])
      .filter(([name]) => Boolean(name));

    let placementSuffix = '';
    if (namedEntries.length === 1) {
      const [gName, count] = namedEntries[0];
      placementSuffix = (count >= 2 || deltaIncl !== 0)
        ? `${gName}に${toFullWidthDigits(count)}名配置`
        : `${gName}に配置`;
    } else if (namedEntries.length >= 2) {
      if (namedEntries.every(([, c]) => c === 1)) {
        placementSuffix = `${namedEntries.map(([g]) => g).join('及び')}に配置`;
      } else {
        placementSuffix = `${namedEntries.map(([g, c]) => `${g}に${toFullWidthDigits(c)}名`).join('、')}配置`;
      }
    }

    requestRows.push({
      deptId: dept.id,
      deptLabel: formatTableDeptLabel(dept),
      currInclCount: st.currIncl,
      nextExclCount: st.nextExcl,
      nextTempCount: st.nextTemp,
      useDiffFormula: (st.currIncl - st.nextExcl) === st.nextTemp,
      remark: `${prefix}${placementSuffix}`
    });
  });

  const totalNextTemp = requestRows.reduce((s, r) => s + r.nextTempCount, 0);
  const requestCountText = totalNextTemp > 0 ? `${toFullWidthDigits(totalNextTemp)}名` : '〇名';

  return {
    targetYear: yr,
    prevEraNum,
    nextEraNum,
    prevEraFW,
    nextEraFW,
    jobLabel,
    title: `臨時的任用職員（${jobLabel}）の任用について`,
    currentVacancyLabel: `■Ｒ${prevEraFW}．４月時点の欠員`,
    currentVacancyCount,
    currentVacancyDetail,
    changeSectionTitle: `■Ｒ${prevEraFW}年度末退職及びＲ${nextEraFW}年度採用予定等の状況`,
    changeRows,
    netChange,
    projectedVacancyLabel: `■Ｒ${nextEraFW}．４月時点の欠員見込み`,
    projectedVacancy,
    requestSectionTitle: `■Ｒ${nextEraFW}職種の要望`,
    requestSentence: `　${jobLabel}で臨時的任用職員を下記表のとおり${requestCountText}配置し、業務運営体制の維持を図りたい。`,
    requestRows,
    totalNextTemp,
    footnote: `※R${prevEraNum}.4時点職員数には臨時的任用を含む`,
    proposalText: '■対応案・・・要望を認める'
  };
};
