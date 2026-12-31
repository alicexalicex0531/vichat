import { useEffect, useState } from 'react';
import { isStorageFull, onStorageFullChange } from '../utils/storage';

/**
 * 有內容存不進去時的常駐紅色警告。
 * 寫不進去時絕不能靜默失敗 —— 使用者必須知道資料沒存進去。
 * 空間恢復（例如刪掉舊對話）後會自動消失。
 */
export default function StorageWarningBanner() {
  const [full, setFull] = useState(isStorageFull);

  useEffect(() => onStorageFullChange(setFull), []);

  if (!full) return null;

  return (
    <div className="shrink-0 px-4 py-2.5 bg-red-900/60 border-b border-red-600 text-red-100 text-sm">
      <div className="font-medium">⚠️ 新內容還沒存進去！先不要關掉 App。</div>
      <div className="text-xs text-red-200 mt-0.5">
        多半是空間滿了。請先到「⚙️ 設定 → 備份與儲存空間」按一鍵備份，再刪掉有圖片的訊息或舊對話。
        騰出空間後會自動補存，這條警告也會消失。
      </div>
    </div>
  );
}
