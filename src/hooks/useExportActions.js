import { saveSnapshot } from '../utils/indexedDB.js';
import { useCallback } from 'react';
import { downloadFile } from '../utils/helpers.js';
import { encodeDataToZip } from '../utils/dataCodec.js';

export function useExportActions({ targetYear, activePlanId, plans, employees, departments, notes, filterLevel, deptMap, currMap, nextMap, setCurrentFileName, onJsonSaved }) {
  const exportToJSON = useCallback((fileName, format = 'jinji') => {
    try {
      const dataToSave = { 
        targetYear, 
        activePlanId, 
        plans: plans.map(p => p.id === activePlanId ? { ...p, employees, departments, notes } : p) 
      };
      if (format === 'json') {
        downloadFile(JSON.stringify(dataToSave, null, 2), 'application/json', fileName);
      } else {
        const zipBytes = encodeDataToZip(dataToSave);
        // Use octet-stream so browsers preserve the custom .jinji extension instead of appending .zip.
        downloadFile(zipBytes, 'application/octet-stream', fileName);
      }
      setCurrentFileName(fileName);
      onJsonSaved?.();
      saveSnapshot(fileName, dataToSave).catch(err => console.error("Failed to save snapshot", err));
    } catch (err) {
      console.error("Data Export Error:", err);
      alert("データ保存中にエラーが発生しました。\n" + err.message);
    }
  }, [targetYear, activePlanId, plans, employees, departments, notes, setCurrentFileName, onJsonSaved]);

  const exportToHTML = useCallback(async (fileName, showCount = true) => {
    try {
      const { buildPlanStandaloneHtml } = await import('../utils/exportPlanHtml.js');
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
    } catch (err) {
      console.error("HTML Export Error:", err);
      alert("HTML出力中にエラーが発生しました。\n" + err.message);
    }
  }, [targetYear, activePlanId, plans, departments, deptMap, currMap, nextMap, employees, notes, filterLevel]);

  const exportToExcel = useCallback(async (fileName, showCount = true) => {
    try {
      const { exportPlanToExcel } = await import('../utils/exportExcel.js');
      await exportPlanToExcel(fileName, targetYear, departments, deptMap, currMap, nextMap, employees, notes, filterLevel, showCount);
    } catch (err) {
      console.error("Excel Export Error:", err);
      alert("エクセル出力中にエラーが発生しました。\n" + err.message);
    }
  }, [targetYear, departments, deptMap, currMap, nextMap, employees, notes, filterLevel]);

  const exportListToExcelBtn = useCallback(async (fileName) => {
    try {
      const { exportListToExcel } = await import('../utils/exportExcel.js');
      await exportListToExcel(fileName, targetYear, employees, departments);
    } catch (err) {
      console.error("List Excel Export Error:", err);
      alert("一覧エクセル出力中にエラーが発生しました。\n" + err.message);
    }
  }, [targetYear, employees, departments]);

  const exportListToHtmlBtn = useCallback(async (fileName) => {
    try {
      const { generateAndDownloadHTML } = await import('../utils/exportHtml.js');
      generateAndDownloadHTML(employees, departments, targetYear, fileName);
    } catch (err) {
      console.error("List HTML Export Error:", err);
      alert("一覧HTML出力中にエラーが発生しました。\n" + err.message);
    }
  }, [employees, departments, targetYear]);

  const exportUnifiedExcelBtn = useCallback(async (fileName, showCount = true) => {
    try {
      const { exportUnifiedExcel } = await import('../utils/exportExcel.js');
      await exportUnifiedExcel(fileName, targetYear, departments, deptMap, currMap, nextMap, employees, notes, showCount);
    } catch(err) {
      console.error("Excel Export Error:", err);
      alert("エクセル出力中にエラーが発生しました。\n" + err.message);
    }
  }, [targetYear, departments, deptMap, currMap, nextMap, employees, notes]);

  const exportModalExcelBtn = useCallback(async (fileName) => {
    try {
      const { exportModalExcel } = await import('../utils/exportModalExcel.js');
      await exportModalExcel(fileName, targetYear, employees, departments, notes);
    } catch(err) {
      console.error("Modal Excel Export Error:", err);
      alert("モーダルエクセル出力中にエラーが発生しました。\n" + err.message);
    }
  }, [targetYear, employees, departments, notes]);

  return {
    exportToJSON,
    exportToHTML,
    exportToExcel,
    exportListToExcelBtn,
    exportListToHtmlBtn,
    exportUnifiedExcelBtn,
    exportModalExcelBtn
  };
}
