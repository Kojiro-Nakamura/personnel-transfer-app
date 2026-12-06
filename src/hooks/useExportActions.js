import { saveSnapshot } from '../utils/indexedDB.js';
import { useCallback } from 'react';
import { downloadFile } from '../utils/helpers.js';
import { exportPlanToExcel, exportUnifiedExcel } from '../utils/exportExcel.js';
import { exportModalExcel } from '../utils/exportModalExcel.js';
import { buildPlanStandaloneHtml } from '../utils/exportPlanHtml.js';

export function useExportActions({ targetYear, activePlanId, plans, employees, departments, notes, filterLevel, deptMap, currMap, nextMap, setCurrentFileName, onJsonSaved }) {
  const exportToJSON = useCallback((fileName) => {
    const dataToSave = { 
      targetYear, 
      activePlanId, 
      plans: plans.map(p => p.id === activePlanId ? { ...p, employees, departments, notes } : p) 
    };
    downloadFile(JSON.stringify(dataToSave, null, 2), 'application/json', fileName);
    setCurrentFileName(fileName);
    onJsonSaved?.();
    saveSnapshot(fileName, dataToSave).catch(err => console.error("Failed to save snapshot", err));
  }, [targetYear, activePlanId, plans, employees, departments, notes, setCurrentFileName, onJsonSaved]);

  const exportToHTML = useCallback((fileName, showCount = true) => {
    const activePlan = (plans || []).find(p => p.id === activePlanId);
    const htmlContent = buildPlanStandaloneHtml({
      fileName,
      showCount,
      targetYear,
      planName: activePlan?.name || '',
      employees,
      departments,
      notes,
      filterLevel,
      deptMap,
      currMap,
      nextMap
    });
    downloadFile(htmlContent, 'text/html;charset=utf-8;', fileName);
  }, [targetYear, activePlanId, plans, departments, deptMap, currMap, nextMap, employees, notes, filterLevel]);

  const exportToExcel = useCallback((fileName, showCount = true) => {
    exportPlanToExcel(fileName, targetYear, departments, deptMap, currMap, nextMap, employees, notes, filterLevel, showCount);
  }, [targetYear, departments, deptMap, currMap, nextMap, employees, notes, filterLevel]);

  const exportUnifiedExcelBtn = useCallback((fileName, showCount = true) => {
    try {
      exportUnifiedExcel(fileName, targetYear, departments, deptMap, currMap, nextMap, employees, notes, showCount)
        .catch(err => {
          console.error("Excel Export Async Error:", err);
          alert("エクセル出力中にエラーが発生しました。\n" + err.message);
        });
    } catch(err) {
      console.error("Excel Export Sync Error:", err);
      alert("エクセル出力中にエラーが発生しました。\n" + err.message);
    }
  }, [targetYear, departments, deptMap, currMap, nextMap, employees, notes]);

  const exportModalExcelBtn = useCallback((fileName) => {
    try {
      exportModalExcel(fileName, targetYear, employees, departments, notes)
        .catch(err => {
          console.error("Modal Excel Export Async Error:", err);
          alert("モーダルエクセル出力中にエラーが発生しました。\n" + err.message);
        });
    } catch(err) {
      console.error("Modal Excel Export Sync Error:", err);
      alert("モーダルエクセル出力中にエラーが発生しました。\n" + err.message);
    }
  }, [targetYear, employees, departments, notes]);

  return { exportToJSON, exportToHTML, exportToExcel, exportUnifiedExcelBtn, exportModalExcelBtn };
}

// ==========================================
// 4. アプリケーションコンテキストプロバイダー
