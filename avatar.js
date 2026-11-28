'use strict';
// Märke v0.13.1: purely local personal profile, separate from the Kindle/book database.
(() => {
  const AVATAR_KEY = 'marke-profile-avatar-v1'; // v0.13.0 backwards compatible
  const NAME_KEY = 'marke-profile-name-v1';
  const LIMIT = 5 * 1024 * 1024;
  const SIZE = 256;
  const button = document.getElementById('avatar-trigger');
  const input = document.getElementById('avatar-file');
  const img = document.getElementById('avatar-image');
  const placeholder = document.getElementById('avatar-placeholder');
  if (!button || !input || !img || !placeholder) return;

  function get() {
    try {
      const value = localStorage.getItem(AVATAR_KEY);
      return typeof value === 'string' && /^data:image\/(?:png|webp);base64,[A-Za-z0-9+/=]+$/.test(value) ? value : null;
    } catch { return null; }
  }
  function getName() {
    try {
      const value = localStorage.getItem(NAME_KEY);
      return value && value.trim() ? value : '讀者';
    } catch { return '讀者'; }
  }
  function saveName(raw) {
    const name = String(raw || '').trim().replace(/\s+/g,' ');
    if (!name) throw Error('用戶名不能留空');
    if (Array.from(name).length > 40) throw Error('用戶名不能超過 40 個字元');
    localStorage.setItem(NAME_KEY, name);
    updateTooltip();
    document.dispatchEvent(new Event('marke:profile-updated'));
    return name;
  }
  function updateTooltip() {
    button.title = getName() + ' · 查看帳戶設定';
    button.setAttribute('aria-label',getName()+' · 開啟帳戶設定');
  }
  function display(value = get()) {
    if (value) { img.src = value; img.hidden = false; placeholder.hidden = true; }
    else { img.removeAttribute('src'); img.hidden = true; placeholder.hidden = false; }
    updateTooltip();
    document.dispatchEvent(new Event('marke:avatar-updated'));
  }
  function clear() {
    try { localStorage.removeItem(AVATAR_KEY); } catch { return false; }
    display(null); return true;
  }
  function cropToAvatar(dataUrl) {
    return new Promise((resolve,reject) => {
      const source = new Image();
      source.onerror = () => reject(Error('圖片無法解碼'));
      source.onload = () => {
        if (!source.naturalWidth || !source.naturalHeight ||
            source.naturalWidth * source.naturalHeight > 120000000)
          return reject(Error('圖片尺寸過大'));
        const canvas = document.createElement('canvas');
        canvas.width = SIZE; canvas.height = SIZE;
        const context = canvas.getContext('2d');
        if (!context) return reject(Error('無法處理圖片'));
        const side = Math.min(source.naturalWidth, source.naturalHeight);
        context.drawImage(source, (source.naturalWidth-side)/2,
          (source.naturalHeight-side)/2,side,side,0,0,SIZE,SIZE);
        resolve(canvas.toDataURL('image/png'));
      };
      source.src = dataUrl;
    });
  }
  function readFile(file) {
    return new Promise((resolve,reject) => {
      if (!file || !['image/jpeg','image/png','image/webp','image/gif'].includes(file.type))
        return reject(Error('請選擇 JPG、PNG、WebP 或 GIF 圖片'));
      if (file.size === 0 || file.size > LIMIT) return reject(Error('圖片必須小於 5 MB'));
      const reader = new FileReader();
      reader.onerror = () => reject(Error('圖片讀取失敗'));
      reader.onload = () => resolve(String(reader.result));
      reader.readAsDataURL(file);
    });
  }
  async function storeImage(dataUrl) {
    const avatar = await cropToAvatar(dataUrl);
    localStorage.setItem(AVATAR_KEY,avatar);
    display(avatar);
  }
  async function editThenStore(dataUrl) {
    const cropped = await window.MarkeImageEditor.avatarModal(dataUrl);
    if (!cropped) return; // Cancel must not change the saved avatar.
    localStorage.setItem(AVATAR_KEY, cropped);
    display(cropped);
  }
  async function choose() {
    try {
      if (window.openKnotesProfile?.chooseImage) {
        const result = await window.openKnotesProfile.chooseImage();
        if (result?.canceled) return;
        if (!result || typeof result.dataUrl !== 'string' ||
            !/^data:image\/(?:png|jpeg|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(result.dataUrl))
          throw Error('選取的圖片不符合支援的格式');
        await editThenStore(result.dataUrl);
      } else {
        // Browser preview fallback; Electron always uses the native dialog above.
        input.click();
      }
    } catch (e) { alert('頭像更新失敗：'+e.message); }
  }
  input.addEventListener('change', () => {
    const file = input.files && input.files[0];
    input.value = '';
    if (file) void readFile(file).then(editThenStore).catch(e=>alert('頭像更新失敗：'+e.message));
  });
  display();
  // The rail avatar now navigates to the Account settings page (handled by renderer.js).
  window.MarkeAvatar = Object.freeze({get,getName,saveName,choose,clear});
})();
