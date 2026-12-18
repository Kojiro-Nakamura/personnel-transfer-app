import React, { useState, useEffect, useRef } from 'react';
import { FolderOpen, Trash2, FileText } from 'lucide-react';
import { FormInput } from '../ui/CommonUI.jsx';

export const FileSaveModal = ({ isOpen, onClose, onSave, defaultName, extension, options, showCountToggle, defaultShowCount }) => {
  const [fileName, setFileName] = useState('');
  const [selectedFormat, setSelectedFormat] = useState('');
  const [showCount, setShowCount] = useState(defaultShowCount ?? true);
  
  useEffect(() => { 
    if (isOpen) { 
      setFileName(defaultName || ''); 
      setShowCount(defaultShowCount ?? true);
      if (options && options.length > 0) {
         const savedFormat = localStorage.getItem('jinjian_app_last_export_format');
         if (savedFormat && options.some(o => o.value === savedFormat)) {
           setSelectedFormat(savedFormat);
         } else {
           setSelectedFormat(options[0].value);
         }
      }
    } 
  }, [isOpen, defaultName, options, defaultShowCount]);
  
  if (!isOpen) return null;
  
  const currentExt = options ? options.find(o => o.value === selectedFormat)?.ext : extension;
  
  return (
    <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-[1px] flex items-center justify-center z-[200] p-4 animate-in">
      <div className="bg-white rounded-lg p-6 w-full max-w-lg shadow-xl border-t-4 border-[#0F828C] animate-in zoom-in-95">
        <h3 className="text-lg font-bold text-[#320A6B] mb-4">保存ファイル名の設定</h3>
        <div className="space-y-4">
          {options && (
            <div>
              <label className="block text-sm font-bold text-slate-700 mb-1">ファイル形式</label>
              <div className="flex gap-4 p-2 bg-slate-50 rounded border border-slate-200">
                 {options.map(o => (
                   <label key={o.value} className="flex items-center gap-1.5 cursor-pointer text-sm font-medium">
                     <input type="radio" name="fileFormat" value={o.value} checked={selectedFormat === o.value} onChange={() => setSelectedFormat(o.value)} className="w-4 h-4 text-[#0F828C]" />
                     {o.label}
                   </label>
                 ))}
              </div>
            </div>
          )}
          <FormInput 
            label={`ファイル名 (${currentExt || ''}は自動で付与されます)`} 
            value={fileName} 
            onChange={setFileName} 
            autoFocus 
          />
          {showCountToggle && (
            <div className="pt-2">
              <label className="flex items-center gap-2 cursor-pointer text-sm text-slate-700">
                <input 
                  type="checkbox" 
                  checked={showCount} 
                  onChange={(e) => setShowCount(e.target.checked)} 
                  className="w-4 h-4 text-[#0F828C] rounded border-slate-300"
                />
                部署・班名の横に人数カウント（例：16うち臨2+他1→15うち臨2+他0）を出力する
              </label>
            </div>
          )}
        </div>
        <div className="mt-6 flex justify-end gap-3">
          <button 
            onClick={onClose} 
            className="px-4 py-2 border rounded text-sm font-medium" 
            title="キャンセルして閉じる"
          >
            キャンセル
          </button>
          <button 
            onClick={() => { 
              if (selectedFormat) {
                localStorage.setItem('jinjian_app_last_export_format', selectedFormat);
              }
              const extToUse = currentExt || '';
              const finalName = fileName.endsWith(extToUse) ? fileName : `${fileName}${extToUse}`;
              onSave(finalName, selectedFormat, showCount); 
              onClose(); 
            }} 
            disabled={!fileName.trim()} 
            className="px-4 py-2 bg-[#0F828C] text-white rounded text-sm font-bold active:scale-95 transition-transform" 
            title="ファイルとして保存する"
          >
            保存
          </button>
        </div>
      </div>
    </div>
  );
};

export const FileOpenModal = ({ isOpen, onClose, onLoadFile, onLoadData, onListSnapshots, onDeleteSnapshot }) => {
  const [snapshots, setSnapshots] = useState([]);
  const [loading, setLoading] = useState(false);
  const fileInputRef = useRef(null);

  useEffect(() => {
    if (isOpen && onListSnapshots) {
      setLoading(true);
      onListSnapshots().then(data => {
        setSnapshots(data || []);
        setLoading(false);
      }).catch(err => {
        console.error(err);
        setLoading(false);
      });
    }
  }, [isOpen, onListSnapshots]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-slate-900/50 flex items-center justify-center z-[200] p-4 backdrop-blur-sm animate-in">
      <div className="bg-white rounded-lg p-6 w-full max-w-2xl shadow-xl border-t-4 border-[#0F828C] flex flex-col max-h-[80vh] animate-in zoom-in-95">
        <h3 className="text-lg font-bold text-[#320A6B] mb-4 flex items-center gap-2">
          <FolderOpen className="w-5 h-5 text-[#0F828C]" />
          ファイルを開く
        </h3>
        
        <div className="flex-1 overflow-y-auto mb-4 pr-2">
          <h4 className="font-bold text-sm text-slate-700 mb-2">ブラウザに保存されたデータ</h4>
          {loading ? (
            <div className="text-sm text-slate-500 py-4 text-center">読み込み中...</div>
          ) : snapshots.length === 0 ? (
            <div className="text-sm text-slate-500 py-4 text-center bg-slate-50 rounded border border-slate-200">
              保存されたデータはありません
            </div>
          ) : (
            <div className="space-y-2">
              {snapshots.map(snap => (
                <div key={snap.id} className="flex items-center justify-between gap-3 p-3 bg-white border border-slate-200 rounded-lg shadow-sm hover:border-[#0F828C] transition-colors group">
                  <div className="flex flex-col flex-1 min-w-0 cursor-pointer" onClick={() => { onLoadData(snap.data, snap.name); onClose(); }}>
                    <div className="font-bold text-sm text-slate-800 break-words [overflow-wrap:anywhere] leading-snug" title={snap.name}>{snap.name}</div>
                    <div className="text-xs text-slate-500 mt-0.5">{new Date(snap.timestamp).toLocaleString()}</div>
                  </div>
                  <button 
                    onClick={(e) => {
                      e.stopPropagation();
                      if (window.confirm("このデータを削除してもよろしいですか？")) {
                        onDeleteSnapshot(snap.id).then(() => {
                          setSnapshots(prev => prev.filter(s => s.id !== snap.id));
                        });
                      }
                    }}
                    className="p-1.5 shrink-0 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded transition-colors"
                    title="削除"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="border-t border-slate-200 pt-4 flex items-center justify-between">
          <div>
            <input 
              type="file" 
              accept=".json" 
              className="hidden" 
              ref={fileInputRef}
              onChange={(e) => { onLoadFile(e); onClose(); }} 
            />
            <button 
              onClick={() => fileInputRef.current?.click()}
              className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-sm rounded transition-colors flex items-center gap-2"
            >
              <FileText className="w-4 h-4" />
              端末からファイルを選択...
            </button>
          </div>
          <button 
            onClick={onClose}
            className="px-4 py-2 bg-white hover:bg-slate-50 border border-slate-300 text-slate-700 font-bold text-sm rounded transition-colors"
          >
            キャンセル
          </button>
        </div>
      </div>
    </div>
  );
};
