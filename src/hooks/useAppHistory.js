import { useState, useMemo, useEffect, useCallback, useRef } from 'react';
import { STORAGE_KEY } from '../constants/config.js';
import { encodeForLocalStorage } from '../utils/dataCodec.js';
export function useAppHistory(initialState) {
  const [targetYear, setTargetYear] = useState(initialState.targetYear);
  const [plans, setPlans] = useState(initialState.plans);
  const [activePlanId, setActivePlanId] = useState(initialState.activePlanId);
  
  const currentPlan = useMemo(() => plans.find(p => p.id === activePlanId) || plans[0], [plans, activePlanId]);
  const [departments, setDepartments] = useState(currentPlan.departments);
  const [employees, setEmployees] = useState(currentPlan.employees);
  const [notes, setNotes] = useState(currentPlan.notes || []);

  const [past, setPast] = useState([]); 
  const [future, setFuture] = useState([]);
  const [selectedEmp, setSelectedEmp] = useState(null); 
  const [currentFileName, setCurrentFileName] = useState(initialState.currentFileName || '');
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(Boolean(initialState.hasUnsavedChanges));
  const [storageError, setStorageError] = useState(null);

  const markDirty = useCallback(() => setHasUnsavedChanges(true), []);
  const markSaved = useCallback(() => setHasUnsavedChanges(false), []);
  const clearStorageError = useCallback(() => setStorageError(null), []);

  const latestPayloadRef = useRef(null);
  const saveTimerRef = useRef(null);
  const hasPendingSaveRef = useRef(false);

  const storagePayload = useMemo(() => ({
    targetYear,
    activePlanId,
    currentFileName,
    hasUnsavedChanges,
    plans: plans.map(p => p.id === activePlanId ? { ...p, employees, departments, notes } : p)
  }), [targetYear, activePlanId, plans, employees, departments, notes, currentFileName, hasUnsavedChanges]);

  latestPayloadRef.current = storagePayload;

  const writeToStorage = useCallback(() => {
    hasPendingSaveRef.current = false;
    try {
      localStorage.setItem(STORAGE_KEY, encodeForLocalStorage(latestPayloadRef.current));
      setStorageError(null);
    } catch (err) {
      console.error('Failed to save to localStorage:', err);
      setStorageError('ブラウザの自動保存容量の上限に達しました。ファイルへ保存し、不要な案を削除してください。');
    }
  }, []);

  useEffect(() => {
    hasPendingSaveRef.current = true;
    if (saveTimerRef.current) {
      clearTimeout(saveTimerRef.current);
    }
    saveTimerRef.current = setTimeout(() => {
      saveTimerRef.current = null;
      writeToStorage();
    }, 300);
    return () => {
      if (saveTimerRef.current) {
        clearTimeout(saveTimerRef.current);
        saveTimerRef.current = null;
      }
    };
  }, [storagePayload, writeToStorage]);

  useEffect(() => {
    const flushPendingSave = () => {
      if (hasPendingSaveRef.current) {
        if (saveTimerRef.current) {
          clearTimeout(saveTimerRef.current);
          saveTimerRef.current = null;
        }
        writeToStorage();
      }
    };
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        flushPendingSave();
      }
    };
    window.addEventListener('pagehide', flushPendingSave);
    window.addEventListener('beforeunload', flushPendingSave);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      window.removeEventListener('pagehide', flushPendingSave);
      window.removeEventListener('beforeunload', flushPendingSave);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [writeToStorage]);

  const commit = useCallback(() => { 
    setPast(prev => { 
      const nextPast = [...prev, { employees, departments, notes }]; 
      return nextPast.length > 30 ? nextPast.slice(1) : nextPast; 
    }); 
    setFuture([]); 
    setHasUnsavedChanges(true);
  }, [employees, departments, notes]);

  const undo = useCallback(() => { 
    if (!past.length) return; 
    const previous = past[past.length - 1]; 
    setFuture(f => [{ employees, departments, notes }, ...f]); 
    setEmployees(previous.employees); 
    setDepartments(previous.departments); 
    setNotes(previous.notes || []); 
    setPast(v => v.slice(0, v.length - 1)); 
    setSelectedEmp(null); 
    setHasUnsavedChanges(true);
  }, [past, employees, departments, notes]);

  const redo = useCallback(() => { 
    if (!future.length) return; 
    const next = future[0]; 
    setPast(p => [...p, { employees, departments, notes }]); 
    setEmployees(next.employees); 
    setDepartments(next.departments); 
    setNotes(next.notes || []); 
    setFuture(f => f.slice(1)); 
    setSelectedEmp(null); 
    setHasUnsavedChanges(true);
  }, [future, employees, departments, notes]);

  const switchPlan = useCallback((id) => { 
    if (id === activePlanId) return; 
    setPlans(prev => prev.map(p => p.id === activePlanId ? { ...p, employees, departments, notes } : p)); 
    const nextPlan = plans.find(p => p.id === id) || plans[0]; 
    
    setEmployees(nextPlan.employees); 
    setDepartments(nextPlan.departments); 
    setNotes(nextPlan.notes || []);
    setActivePlanId(id); 
    
    setPast([]); 
    setFuture([]); 
    setSelectedEmp(null); 
  }, [activePlanId, plans, employees, departments, notes]);

  const duplicatePlan = useCallback(() => { 
    const newId = `plan-${Date.now()}`; 
    const newPlan = { 
      id: newId, 
      name: `${currentPlan.name}のコピー`, 
      employees: JSON.parse(JSON.stringify(employees)), 
      departments: JSON.parse(JSON.stringify(departments)),
      notes: JSON.parse(JSON.stringify(notes))
    }; 
    setPlans(prev => [...prev.map(p => p.id === activePlanId ? { ...p, employees, departments, notes } : p), newPlan]); 
    setEmployees(newPlan.employees); 
    setDepartments(newPlan.departments); 
    setNotes(newPlan.notes);
    setActivePlanId(newId); 
    setPast([]); 
    setFuture([]); 
    setSelectedEmp(null);
    setHasUnsavedChanges(true);
  }, [activePlanId, currentPlan.name, employees, departments, notes]);

  const deletePlan = useCallback((id) => { 
    setPlans(prev => { 
      const n = prev.filter(p => p.id !== id); 
      if (id === activePlanId && n.length > 0) { 
        const nx = n[n.length - 1]; 
        setEmployees(nx.employees); 
        setDepartments(nx.departments); 
        setNotes(nx.notes || []);
        setActivePlanId(nx.id); 
        setPast([]); 
        setFuture([]); 
        setSelectedEmp(null);
      } 
      return n; 
    }); 
    setHasUnsavedChanges(true);
  }, [activePlanId]);

  return {
    targetYear, setTargetYear, plans, setPlans, activePlanId, setActivePlanId,
    departments, setDepartments, employees, setEmployees, notes, setNotes,
    currentFileName, setCurrentFileName, past, future, selectedEmp, setSelectedEmp,
    hasUnsavedChanges, markDirty, markSaved, storageError, clearStorageError,
    commit, undo, redo, switchPlan, duplicatePlan, deletePlan,
  };
}