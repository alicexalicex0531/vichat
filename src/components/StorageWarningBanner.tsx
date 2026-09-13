import { useEffect, useState } from 'react';
import { isStorageFull, onStorageFullChange } from '../utils/storage';

/**
 * 儲存空間已滿的常駐紅色警告。
 * localStorage 寫不進去時絕不能靜默失敗 —— 使用者必須知道資料沒存進去。
 * 空間恢復（例如刪掉舊對話）後會自動消失。
 */
export default function StorageWarningBanner() {
  const [full, setFull] = useState(isStorageFull);

  useEffect(() => onStorageFullChange(setFull), []);

  if (!full) return null;

  return (
    <div className="shrink-0 px-4 py-2.5 bg-red-900/60 border-b border-red-600 text-red-100 text-sm">
      <div className="font-medium">⚠️ 瀏覽器儲存空間已滿，新訊息可能無法保存。</div>
      <div className="text-xs text-red-200 mt-0.5">
        請先用對話上方的「📥 匯出」把重要對話存成檔案，再刪掉舊對話騰出空間。
      </div>
    </div>
  );
}
