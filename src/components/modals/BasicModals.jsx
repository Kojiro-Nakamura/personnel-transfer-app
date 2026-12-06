import React, { useState, useEffect } from 'react';
import { AlertCircle } from 'lucide-react';
import { FormInput } from '../ui/CommonUI.jsx';

export const NameEditModal = ({ isOpen, onClose, onSave, title, data }) => {
  const [name, setName] = useState(''); 
  const [nextName, setNextName] = useState('');
  
  useEffect(() => { 
    if (isOpen) { 
      setName(data?.name || ''); 
      setNextName(data?.nextName || ''); 
    } 
  }, [isOpen, data]);
  
  if (!isOpen) return null;
  
  return (
    <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-[1px] flex items-center justify-center z-[200] p-4 animate-in">
      <div className="bg-white rounded-lg p-6 w-full max-w-sm shadow-xl border-t-4 border-[#0F828C] animate-in zoom-in-95">
        <h3 className="text-lg font-bold text-[#320A6B] mb-4">{title}</h3>
        <div className="space-y-4">
          <FormInput label="今年度の名称" value={name} onChange={setName} autoFocus />
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">
              来年度の名称 <span className="text-xs text-slate-400">(変更がある場合)</span>
            </label>
            <input 
              type="text" 
              value={nextName} 
              onChange={e => setNextName(e.target.value)} 
              className="w-full border border-slate-300 rounded p-2 text-sm" 
              placeholder="同じなら空欄" 
            />
          </div>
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
            onClick={() => { onSave({ name, nextName }); onClose(); }} 
            disabled={!name.trim()} 
            className="px-4 py-2 bg-[#0F828C] text-white rounded text-sm font-bold" 
            title="変更を保存する"
          >
            保存
          </button>
        </div>
      </div>
    </div>
  );
};

export const DeleteConfirmModal = ({ isOpen, onClose, onConfirm, data }) => {
  if (!isOpen || !data) return null;
  return (
    <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-[1px] flex items-center justify-center z-[200] p-4 animate-in">
      <div className="bg-white rounded-lg p-6 max-w-sm w-full shadow-xl border-t-4 border-rose-500 animate-in zoom-in-95">
        <div className="flex items-center gap-2 mb-4 text-rose-600">
          <AlertCircle className="w-6 h-6" />
          <h3 className="text-lg font-bold">削除の確認</h3>
        </div>
        <p className="text-slate-700 text-sm mb-6">
          「<span className="font-bold">{data.title}</span>」を削除しますか？<br/>
          {data.type === 'plan' ? (
            <span className="text-xs text-rose-600">※この案のデータは完全に削除され、「元に戻す」で復元できません。</span>
          ) : (
            data.type !== 'emp' && <span className="text-xs text-rose-600">※配置職員は「未配置」に戻ります。</span>
          )}
        </p>
        <div className="flex justify-end gap-3">
          <button 
            onClick={onClose} 
            className="px-4 py-2 border rounded text-sm font-medium" 
            title="キャンセルして閉じる"
          >
            キャンセル
          </button>
          <button 
            onClick={() => { onConfirm(data); onClose(); }} 
            className="px-4 py-2 bg-rose-500 text-white rounded text-sm font-bold" 
            title="完全に削除する"
          >
            削除する
          </button>
        </div>
      </div>
    </div>
  );
};

export const TitleChangeConfirmModal = ({ isOpen, onClose, onConfirm, data }) => {
  if (!isOpen || !data) return null;
  return (
    <div className="fixed inset-0 bg-slate-900/50 flex items-center justify-center z-[300] p-4 backdrop-blur-sm">
      <div className="bg-white rounded-lg p-6 max-w-sm w-full shadow-xl border-t-4 border-blue-500 animate-in fade-in zoom-in duration-200">
        <div className="flex items-center gap-2 mb-4 text-blue-600">
          <AlertCircle className="w-6 h-6" />
          <h3 className="text-lg font-bold">職名の変更確認</h3>
        </div>
        <p className="text-slate-700 text-sm mb-6 leading-relaxed">
          <span className="font-bold text-[#320A6B]">{data.empName}</span> さんの職名を<br />
          「<span className="font-bold text-slate-500">{data.oldTitle || '(なし)'}</span>」から「<span className="font-bold text-blue-600">{data.newTitle}</span>」に変更しますか？
        </p>
        <div className="flex justify-end gap-3">
          <button 
            onClick={onClose} 
            className="px-4 py-2 border rounded font-bold text-slate-600 hover:bg-slate-50 transition-colors" 
            title="職名はそのままで配置する"
          >
            いいえ
          </button>
          <button 
            onClick={() => { onConfirm(data.empId, data.newTitle); onClose(); }} 
            className="px-4 py-2 bg-blue-600 text-white rounded font-bold hover:bg-blue-700 transition-colors shadow" 
            title="職名も変更して配置する"
          >
            はい（変更する）
          </button>
        </div>
      </div>
    </div>
  );
};
