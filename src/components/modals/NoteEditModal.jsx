import React, { useState, useEffect } from 'react';
import { MessageSquareText, Trash2 } from 'lucide-react';

export const NoteEditModal = ({ isOpen, onClose, onSave, data }) => {
  const [text, setText] = useState('');
  useEffect(() => { if (isOpen) setText(data?.text || ''); }, [isOpen, data]);
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && isOpen) onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);
  if (!isOpen) return null;
  return (
    <div className="fixed inset-0 bg-slate-900/50 flex items-center justify-center z-[300] p-4 backdrop-blur-sm">
      <div className="bg-white rounded-lg p-5 max-w-sm w-full shadow-xl animate-in fade-in zoom-in duration-200 border-t-4 border-sky-500">
        <div className="flex items-center gap-2 mb-3 text-sky-600">
          <MessageSquareText className="w-5 h-5" />
          <h3 className="text-base font-bold">コメントを編集</h3>
        </div>
        <textarea 
          value={text} 
          onChange={e => setText(e.target.value)} 
          className="w-full border border-slate-300 rounded p-3 text-sm outline-none focus:ring-2 focus:ring-sky-500 min-h-[120px] resize-y" 
          placeholder="コメントを入力..."
          autoFocus
        />
        <div className="mt-4 flex justify-between items-center">
          {data?.text ? (
            <button 
              onClick={() => { onSave(''); onClose(); }} 
              className="text-xs text-rose-500 hover:text-rose-700 font-bold flex items-center gap-1" 
              title="コメントを削除する"
            >
              <Trash2 className="w-3.5 h-3.5"/>削除
            </button>
          ) : <div></div>}
          <div className="flex gap-2">
            <button 
              onClick={onClose} 
              className="px-4 py-1.5 border rounded text-sm font-bold text-slate-600 hover:bg-slate-50 transition-colors" 
              title="変更を破棄して閉じる"
            >
              キャンセル
            </button>
            <button 
              onClick={() => { onSave(text); onClose(); }} 
              className="px-5 py-1.5 bg-sky-500 text-white rounded text-sm font-bold hover:bg-sky-600 transition-colors shadow" 
              title="コメントを保存する"
            >
              保存
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
