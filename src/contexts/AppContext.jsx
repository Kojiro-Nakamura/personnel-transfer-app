import React, { createContext, useContext, useMemo, useEffect, useState, useCallback, useSyncExternalStore } from 'react';
import { INITIAL_DEPARTMENTS, INITIAL_EMPLOYEES } from '../constants/initialData.js';
import { useAppHistory } from '../hooks/useAppHistory.js';
import { useAppMutations } from '../hooks/useAppMutations.js';
import { useExportActions } from '../hooks/useExportActions.js';
import { saveSnapshot } from '../utils/indexedDB.js';
import { decodeFromLocalStorage, decodeDataFromFile } from '../utils/dataCodec.js';
import { STORAGE_KEY } from '../constants/config.js';
import { getGradeLevel } from '../utils/helpers.js';
export const AppContext = createContext(null);
export const useApp = () => useContext(AppContext);

const NOOP_UNSUBSCRIBE = () => {};

function createHoverStore() {
  let currentId = null;
  let isScrolling = false;
  let scrollTimer = null;
  const listenersById = new Map();
  const anyListeners = new Set();

  const notifyId = (id) => {
    if (!id) return;
    const set = listenersById.get(id);
    if (set) {
      set.forEach((fn) => fn());
    }
  };

  const notifyAny = () => {
    anyListeners.forEach((fn) => fn());
  };

  return {
    getHoveredId: () => currentId,
    setHoveredId: (nextId) => {
      if (isScrolling && nextId !== null) return;
      if (currentId === nextId) return;
      const prevId = currentId;
      currentId = nextId;
      notifyId(prevId);
      notifyId(nextId);
      notifyAny();
    },
    clearHoveredIdIfMatch: (id) => {
      if (currentId !== id) return;
      currentId = null;
      notifyId(id);
      notifyAny();
    },
    markScrolling: () => {
      isScrolling = true;
      if (currentId !== null) {
        const prevId = currentId;
        currentId = null;
        notifyId(prevId);
        notifyAny();
      }
      if (scrollTimer) clearTimeout(scrollTimer);
      scrollTimer = setTimeout(() => {
        isScrolling = false;
        scrollTimer = null;
      }, 120);
    },
    subscribeForId: (id, callback) => {
      if (!id) return NOOP_UNSUBSCRIBE;
      let set = listenersById.get(id);
      if (!set) {
        set = new Set();
        listenersById.set(id, set);
      }
      set.add(callback);
      return () => {
        const s = listenersById.get(id);
        if (s) {
          s.delete(callback);
          if (s.size === 0) listenersById.delete(id);
        }
      };
    },
    subscribeAny: (callback) => {
      anyListeners.add(callback);
      return () => {
        anyListeners.delete(callback);
      };
    }
  };
}

export const useIsEmpHovered = (empId) => {
  const app = useContext(AppContext);
  const hoverStore = app?.hoverStore;
  const subscribe = useCallback(
    (cb) => (empId && hoverStore ? hoverStore.subscribeForId(empId, cb) : NOOP_UNSUBSCRIBE),
    [hoverStore, empId]
  );
  const getSnapshot = useCallback(
    () => !!(empId && hoverStore && hoverStore.getHoveredId() === empId),
    [hoverStore, empId]
  );
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
};

export const useHoveredEmpId = () => {
  const app = useContext(AppContext);
  const hoverStore = app?.hoverStore;
  const subscribe = useCallback(
    (cb) => (hoverStore ? hoverStore.subscribeAny(cb) : NOOP_UNSUBSCRIBE),
    [hoverStore]
  );
  const getSnapshot = useCallback(
    () => (hoverStore ? hoverStore.getHoveredId() : null),
    [hoverStore]
  );
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
};

export function AppProvider({ children }) {
  const initialState = useMemo(() => { 
    try { 
      const saved = localStorage.getItem(STORAGE_KEY); 
      if (saved) {
        const d = decodeFromLocalStorage(saved);
        if (d && d.plans) {
          d.plans.forEach(p => { 
            if (!p.notes) p.notes = []; 
            if (p.employees) {
              p.employees = p.employees.map(emp => ({
                ...emp,
                currentExclude: emp.currentExclude !== undefined ? emp.currentExclude : (emp.currentExcluded || ''),
                nextExclude: emp.nextExclude !== undefined ? emp.nextExclude : (emp.nextExcluded || '')
              }));
            }
          });
          return d;
        }
      }
    } catch (err) {
      console.error('Failed to restore state from localStorage:', err);
    } 
    
    return { 
      targetYear: 2027, 
      activePlanId: 'plan-1', 
      plans: [{ 
        id: 'plan-1', 
        name: '基本案', 
        employees: INITIAL_EMPLOYEES, 
        departments: INITIAL_DEPARTMENTS, 
        notes: [] 
      }] 
    }; 
  }, []);

  const history = useAppHistory(initialState);
  
  const [zoom, setZoom] = useState(1);
  const hoverStore = useMemo(() => createHoverStore(), []);
  const [lastAssignedEmpIds, setLastAssignedEmpIds] = useState([]);
  const [pickingActionMode, setPickingActionMode] = useState('assign');
  const [collapsedDepts, setCollapsedDepts] = useState({});
  const [filterLevel, setFilterLevel] = useState(0);

  useEffect(() => {
    if (!history.selectedEmp) {
      setPickingActionMode('assign');
    }
  }, [history.selectedEmp]);

  const [modals, setModals] = useState({ 
    emp: { isOpen: false, data: null }, 
    dept: { isOpen: false, data: null }, 
    post: { isOpen: false, data: null }, 
    group: { isOpen: false, data: null }, 
    groupPost: { isOpen: false, data: null }, 
    delConfirm: { isOpen: false, data: null }, 
    rollOver: { isOpen: false, data: null }, 
    planName: { isOpen: false, data: null }, 
    validation: { isOpen: false, data: null },
    bulkEdit: { isOpen: false, data: null }, 
    saveFile: { isOpen: false, data: null },
    openFile: { isOpen: false, data: null },
    empSelect: { isOpen: false, data: null },
    titleChangeConfirm: { isOpen: false, data: null },
    note: { isOpen: false, data: null },
    chainTransfer: { isOpen: false, data: null },
    recruitmentSim: { isOpen: false, data: null }
  });

  const [contextMenu, setContextMenu] = useState(null);

  const showContextMenu = useCallback((e, type, data) => {
    e.preventDefault();
    e.stopPropagation();
    const menuWidth = 290;
    const menuHeight = 360;
    const x = Math.min(e.clientX, Math.max(8, window.innerWidth - menuWidth - 8));
    const y = Math.min(e.clientY, Math.max(8, window.innerHeight - menuHeight - 8));
    setContextMenu({ id: Date.now(), x, y, type, data });
  }, []);

  const closeContextMenu = useCallback(() => {
    setContextMenu(null);
  }, []);

  const setSelectedEmp = history.setSelectedEmp;
  const selectedEmpId = history.selectedEmp?.id;

  const openModal = useCallback((type, data = null) => {
    const keepSelection =
      type === 'titleChangeConfirm' ||
      type === 'note' ||
      (type === 'emp' && Boolean(data?.id) && selectedEmpId === data.id);
    if (!keepSelection) {
      setSelectedEmp(null);
      setPickingActionMode('assign');
    }
    setModals(prev => ({ ...prev, [type]: { isOpen: true, data } }));
  }, [setSelectedEmp, selectedEmpId]);
  
  const closeModal = useCallback((type) => {
    setModals(prev => ({ ...prev, [type]: { isOpen: false, data: null } }));
  }, []);
  
  const toggleDept = useCallback((id) => {
    setCollapsedDepts(prev => ({ ...prev, [id]: !prev[id] }));
  }, []);
  
  const updatePlanName = useCallback((id, name) => {
    history.setPlans(prev => prev.map(plan => plan.id === id ? { ...plan, name } : plan));
    history.markDirty();
  }, [history]);

  const expandDept = useCallback((id) => {
    setCollapsedDepts(prev => (prev[id] ? { ...prev, [id]: false } : prev));
  }, []);

  const expandAll = useCallback(() => setCollapsedDepts({}), []);
  
  const collapseAll = useCallback(() => {
    setCollapsedDepts(history.departments.filter(dept => dept.type === 'regular').reduce((acc, dept) => ({ ...acc, [dept.id]: true }), {}));
  }, [history.departments]);

  const mutations = useAppMutations(history.setEmployees, history.setDepartments, history.setNotes, history.commit);

  const { deptMap, nextMap, currMap } = useMemo(() => {
    const unNext = { unassigned: [], retired: [] }; 
    const unCurr = { unassigned: [], retired: [] }; 
    const map = {};
    
    history.departments.forEach(d => { 
      if (d.type !== 'regular') return; 
      map[d.id] = { direct: { current: [], next: [] }, posts: {}, groups: {} }; 
      
      (d.posts || []).forEach(p => { 
        map[d.id].posts[p.id] = { current: [], next: [] }; 
      }); 
      
      (d.groups || []).forEach(g => { 
        map[d.id].groups[g.id] = { direct: { current: [], next: [] }, posts: {} }; 
        (g.posts || []).forEach(gp => { 
          map[d.id].groups[g.id].posts[gp.id] = { current: [], next: [] }; 
        }); 
      }); 
    });
    
    history.employees.forEach(e => {
      const assignToMap = (emp, dId, pId, gId, gpId, isSrc, tMap) => { 
        if (dId === 'unassigned') {
          tMap.unassigned.push(emp); 
        } else if (dId === 'retired') {
          tMap.retired.push(emp); 
        } else if (map[dId]) { 
          const t = isSrc ? 'current' : 'next'; 
          if (pId && map[dId].posts[pId]) {
            map[dId].posts[pId][t].push(emp); 
          } else if (gId && map[dId].groups[gId]) { 
            const g = map[dId].groups[gId]; 
            if (gpId && g.posts[gpId]) {
              g.posts[gpId][t].push(emp); 
            } else {
              g.direct[t].push(emp); 
            }
          } else {
            map[dId].direct[t].push(emp); 
          }
        } 
      };
      
      assignToMap(e, e.currentDeptId, e.currentPostId, e.currentGroupId, e.currentGroupPostId, true, unCurr); 
      assignToMap(e, e.departmentId, e.postId, e.groupId, e.groupPostId, false, unNext);
    });
    
    const srt = (arr, k) => arr.sort((a, b) => (a[k] || 0) - (b[k] || 0));
    
    Object.values(map).forEach(d => { 
      srt(d.direct.current, 'orderCurrent'); 
      srt(d.direct.next, 'orderNext'); 
      Object.values(d.posts).forEach(p => { 
        srt(p.current, 'orderCurrent'); 
        srt(p.next, 'orderNext'); 
      }); 
      Object.values(d.groups).forEach(g => { 
        srt(g.direct.current, 'orderCurrent'); 
        srt(g.direct.next, 'orderNext'); 
        Object.values(g.posts).forEach(gp => { 
          srt(gp.current, 'orderCurrent'); 
          srt(gp.next, 'orderNext'); 
        }); 
      }); 
    });
    
    srt(unNext.unassigned, 'orderNext'); 
    srt(unNext.retired, 'orderNext'); 
    srt(unCurr.unassigned, 'orderCurrent'); 
    srt(unCurr.retired, 'orderCurrent');
    
    return { deptMap: map, nextMap: unNext, currMap: unCurr };
  }, [history.employees, history.departments]);

  const flashAssignedEmps = useCallback((ids) => {
    const arr = (ids || []).filter(Boolean);
    setLastAssignedEmpIds(arr);
    setTimeout(() => {
      setLastAssignedEmpIds(prev => (
        prev.length === arr.length && prev.every((v, i) => v === arr[i]) ? [] : prev
      ));
    }, 650);
  }, []);

  const maybePromptTitleChange = useCallback((emp, placement) => {
    if (!emp || !placement) return false;
    const { dId, pId, gId, gpId } = placement;
    let targetPostName = null;

    if (pId) {
      const dept = history.departments.find(d => d.id === dId);
      if (dept) {
        const post = dept.posts?.find(p => p.id === pId);
        if (post) targetPostName = post.nextName || post.name;
      }
    } else if (gpId) {
      const dept = history.departments.find(d => d.id === dId);
      if (dept) {
        const group = dept.groups?.find(g => g.id === gId);
        if (group) {
          const gpost = group.posts?.find(p => p.id === gpId);
          if (gpost) targetPostName = gpost.nextName || gpost.name;
        }
      }
    }

    if (targetPostName) {
      const currentTitle = emp.currentTitle || '';
      if (targetPostName !== currentTitle) {
        const isCurrentHancho = currentTitle === '班長' || currentTitle === '課長補佐兼班長';
        const isTargetHancho = targetPostName === '班長';
        const isTargetGL = targetPostName === 'GL';

        if (!(isCurrentHancho && isTargetHancho) && !isTargetGL) {
          setTimeout(() => {
             openModal('titleChangeConfirm', {
               empId: emp.id,
               empName: emp.name,
               oldTitle: currentTitle,
               newTitle: targetPostName
             });
          }, 50);
          return true;
        }
      }
    }
    return false;
  }, [history.departments, openModal]);

  const cancelSelection = useCallback(() => {
    history.setSelectedEmp(null);
    setPickingActionMode('assign');
  }, [history]);

  const handleAssign = useCallback((empId, placement) => {
    const emp = history.employees.find(e => e.id === empId);
    if (!emp) return;

    mutations.assignSlot(empId, placement);
    flashAssignedEmps([empId]);
    maybePromptTitleChange(emp, placement);
  }, [history.employees, mutations, flashAssignedEmps, maybePromptTitleChange]);

  const handleSwap = useCallback((empIdA, empIdB) => {
    if (!empIdA || !empIdB || empIdA === empIdB) return;
    const empA = history.employees.find(e => e.id === empIdA);
    const empB = history.employees.find(e => e.id === empIdB);
    if (!empA || !empB) return;

    const placementForA = {
      dId: empB.departmentId || 'unassigned',
      pId: empB.postId ?? null,
      gId: empB.groupId ?? null,
      gpId: empB.groupPostId ?? null
    };
    const placementForB = {
      dId: empA.departmentId || 'unassigned',
      pId: empA.postId ?? null,
      gId: empA.groupId ?? null,
      gpId: empA.groupPostId ?? null
    };

    mutations.swapEmployees(empIdA, empIdB);
    flashAssignedEmps([empIdA, empIdB]);
    cancelSelection();

    if (!maybePromptTitleChange(empA, placementForA)) {
      maybePromptTitleChange(empB, placementForB);
    }
  }, [history.employees, mutations, flashAssignedEmps, cancelSelection, maybePromptTitleChange]);

  const handleChainPush = useCallback((incomingEmpId, displacedEmpId, placement) => {
    if (!incomingEmpId || !displacedEmpId || incomingEmpId === displacedEmpId || !placement?.dId) return;
    const incomingEmp = history.employees.find(e => e.id === incomingEmpId);
    const displacedEmp = history.employees.find(e => e.id === displacedEmpId);
    if (!incomingEmp || !displacedEmp) return;

    mutations.chainPushEmployee(incomingEmpId, displacedEmpId, placement);
    flashAssignedEmps([incomingEmpId]);
    history.setSelectedEmp({ id: displacedEmpId, isSource: false });
    setPickingActionMode('chain');
    maybePromptTitleChange(incomingEmp, placement);
  }, [history, mutations, flashAssignedEmps, maybePromptTitleChange]);

  const handleCellClick = useCallback((tId, src, dId, pId = null, gId = null, gpId = null) => {
    if (!history.selectedEmp) { 
      if (tId) {
        history.setSelectedEmp({ id: tId, isSource: src }); 
        setPickingActionMode('assign');
      } else if (!src && dId !== 'unassigned' && dId !== 'retired') {
        openModal('empSelect', { dId, pId, gId, gpId });
      }
    } else {
      if (history.selectedEmp.id === tId && history.selectedEmp.isSource === src) {
        cancelSelection();
      } else {
        if (src) {
          if (tId) history.setSelectedEmp({ id: tId, isSource: src });
          return;
        }
        if (pickingActionMode === 'swap' && tId && tId !== history.selectedEmp.id) {
          handleSwap(history.selectedEmp.id, tId);
          return;
        }
        if (pickingActionMode === 'chain' && tId && tId !== history.selectedEmp.id && dId !== 'unassigned' && dId !== 'retired') {
          handleChainPush(history.selectedEmp.id, tId, { dId, pId, gId, gpId });
          return;
        }
        handleAssign(history.selectedEmp.id, { dId, pId, gId, gpId });
        cancelSelection();
      }
    }
  }, [history, pickingActionMode, openModal, cancelSelection, handleSwap, handleChainPush, handleAssign]);

  const handleRollOver = useCallback(() => {
    history.commit();
    const retained = history.employees.filter(e => e.departmentId !== 'retired');
    
    const nDepts = history.departments.map(d => { 
      if (d.type !== 'regular') return d; 
      return { 
        ...d, 
        name: d.nextName || d.name, 
        nextName: '', 
        posts: (d.posts || []).map(p => ({ ...p, name: p.nextName || p.name, nextName: '' })), 
        groups: (d.groups || []).map(g => ({ 
          ...g, 
          name: g.nextName || g.name, 
          nextName: '', 
          posts: (g.posts || []).map(gp => ({ ...gp, name: gp.nextName || gp.name, nextName: '' })) 
        })) 
      }; 
    });
    
    const nEmps = retained.map(e => {
      let histStr = '';
      const nDept = nDepts.find(d => d.id === e.departmentId);
      if (nDept && nDept.id !== 'unassigned' && nDept.id !== 'retired') {
        histStr = nDept.name;
        if (e.postId) {
          const p = (nDept.posts || []).find(p => p.id === e.postId);
          if (p) histStr += '（' + p.name + '）';
        } else if (e.groupId) {
          const g = (nDept.groups || []).find(g => g.id === e.groupId);
          if (g) {
            histStr += ' ' + g.name;
            if (e.groupPostId) {
              const gp = (g.posts || []).find(p => p.id === e.groupPostId);
              if (gp) histStr += '（' + gp.name + '）';
            }
          }
        }
      }
      const newHistory = [...(e.history || [])];
      if (histStr) {
        // Prevent duplicate entries for the same year just in case
        const existingIdx = newHistory.findIndex(h => h.year === history.targetYear);
        if (existingIdx >= 0) {
          newHistory[existingIdx] = { year: history.targetYear, department: histStr };
        } else {
          newHistory.push({ year: history.targetYear, department: histStr });
        }
      }
      const gradeToPromoKey = {
        '主任級': 'promoYearChief',
        '主査級（１）': 'promoYearAssistant1',
        '主査級（２）': 'promoYearAssistant2',
        '主査級（３）': 'promoYearAssistant3',
        '課長級': 'promoYearSecHead',
        '所属長級': 'promoYearDivHead',
        '次長級': 'promoYearDeputyHead',
        '部長級': 'promoYearDeptHead'
      };

      let promoUpdates = {};
      if (getGradeLevel(e.nextGrade) > getGradeLevel(e.currentGrade)) {
        const promoKey = gradeToPromoKey[e.nextGrade];
        if (promoKey) {
          promoUpdates[promoKey] = history.targetYear.toString();
        }
      }

      return { 
        ...e, 
        ...promoUpdates,
        currentDeptId: e.departmentId, 
        currentPostId: e.postId, 
        currentGroupId: e.groupId, 
        currentGroupPostId: e.groupPostId, 
        currentGrade: e.nextGrade, 
        currentTitle: e.nextTitle, 
        currentYears: e.nextYears, 
        currentSkills: [...(e.nextSkills || [])], 
        currentEmploymentType: e.nextEmploymentType, 
        currentExclude: e.nextExclude || '',
        departmentId: 'unassigned', 
        postId: null, 
        groupId: null, 
        groupPostId: null, 
        nextYears: 1, 
        nextSkills: [], 
        nextEmploymentType: '', 
        nextExclude: '',
        orderCurrent: e.orderNext || Date.now(), 
        orderNext: Date.now(),
        history: newHistory
      };
    });
    
    history.setDepartments(nDepts); 
    history.setEmployees(nEmps); 
    history.setTargetYear(y => y + 1); 
    history.setSelectedEmp(null); 
    setPickingActionMode('assign');
    history.setNotes([]);
  }, [history]);

  const loadFromData = useCallback((data, fileName) => {
    try {
      if (data.plans) { 
        data.plans.forEach(p => { 
          if (!p.notes) p.notes = []; 
          if (p.employees) {
            p.employees = p.employees.map(emp => ({
              ...emp,
              currentExclude: emp.currentExclude !== undefined ? emp.currentExclude : (emp.currentExcluded || ''),
              nextExclude: emp.nextExclude !== undefined ? emp.nextExclude : (emp.nextExcluded || '')
            }));
          }
        });
        history.setTargetYear(data.targetYear || 2027); 
        history.setPlans(data.plans); 
        history.setActivePlanId(data.activePlanId || data.plans[0].id); 
        
        const planToLoad = data.plans.find(x => x.id === (data.activePlanId || data.plans[0].id)) || data.plans[0]; 
        history.setEmployees(planToLoad.employees); 
        history.setDepartments(planToLoad.departments); 
        history.setNotes(planToLoad.notes || []); 
        if (fileName) {
          history.setCurrentFileName(fileName);
        }
        history.markSaved();
        history.setSelectedEmp(null);
        setPickingActionMode('assign');
      } 
    } catch(err) { 
      console.error('Error loading data:', err);
    }
  }, [history]);

  const loadJSON = useCallback(async (e) => {
    let file = null;
    let targetInput = null;

    if (e instanceof File || (e && e.name)) {
      file = e;
    } else if (e && e.target) {
      targetInput = e.target; 
      file = targetInput.files ? targetInput.files[0] : null;
    }
    
    if(!file) return;
    
    try {
      const data = await decodeDataFromFile(file);
      if (!data || !Array.isArray(data.plans) || data.plans.length === 0) {
        throw new Error('人事異動案データが見つかりませんでした。');
      }
      loadFromData(data, file.name);
      saveSnapshot(file.name, data).catch(err => console.error('Failed to save snapshot on load:', err));
    } catch(err) { 
      console.error('Error loading file:', err);
      alert('ファイルの読み込みに失敗しました。対応形式（.jinji / .json）か確認してください。');
    } finally { 
      if (targetInput) targetInput.value = ''; 
    }
  }, [loadFromData]);

  const exports = useExportActions({
    targetYear: history.targetYear, 
    activePlanId: history.activePlanId, 
    plans: history.plans, 
    employees: history.employees, 
    departments: history.departments, 
    notes: history.notes, 
    filterLevel, 
    deptMap, 
    currMap, 
    nextMap, 
    setCurrentFileName: history.setCurrentFileName,
    onJsonSaved: history.markSaved
  });

  const notesMap = useMemo(() => {
    const m = new Map();
    (history.notes || []).forEach(n => {
      if (n && n.targetId) m.set(n.targetId, n);
    });
    return m;
  }, [history.notes]);

  const value = useMemo(() => ({ 
    ...history,
    notesMap,
    deptMap, nextMap, currMap,
    zoom, setZoom, hoverStore, setHoveredEmpId: hoverStore.setHoveredId,
    lastAssignedEmpIds, lastAssignedEmpId: lastAssignedEmpIds[0] || null,
    pickingActionMode, setPickingActionMode,
    collapsedDepts, toggleDept, expandDept,
    filterLevel, setFilterLevel, modals, openModal, closeModal,
    contextMenu, showContextMenu, closeContextMenu,
    isPickingMode: !!history.selectedEmp, 
    canUndo: history.past.length > 0, 
    canRedo: history.future.length > 0, 
    expandAll, collapseAll, loadJSON, handleRollOver, handleCellClick, handleAssign,
    handleSwap, handleChainPush,
    updatePlanName,
    cancelSelection, 
    mutations,
    exportToJSON: exports.exportToJSON,
    loadFromData,
    exportToHTML: exports.exportToHTML,
    exportToExcel: exports.exportToExcel,
    exportListToExcelBtn: exports.exportListToExcelBtn,
    exportListToHtmlBtn: exports.exportListToHtmlBtn,
    exportUnifiedExcelBtn: exports.exportUnifiedExcelBtn,
    exportModalExcelBtn: exports.exportModalExcelBtn
  }), [
    history, notesMap, deptMap, nextMap, currMap,
    zoom, hoverStore, lastAssignedEmpIds, pickingActionMode, collapsedDepts, toggleDept, expandDept,
    filterLevel, modals, openModal, closeModal,
    contextMenu, showContextMenu, closeContextMenu,
    expandAll, collapseAll, loadJSON, handleRollOver, handleCellClick, handleAssign,
    handleSwap, handleChainPush,
    updatePlanName, cancelSelection, mutations,
    exports.exportToJSON, loadFromData, exports.exportToHTML, exports.exportToExcel,
    exports.exportListToExcelBtn, exports.exportListToHtmlBtn,
    exports.exportUnifiedExcelBtn, exports.exportModalExcelBtn
  ]);

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

// ==========================================
// 5. UIコンポーネント (Form & Cell & Note)
