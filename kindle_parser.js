/* Open Knotes: Kindle My Clippings parser. Original MIT-licensed code. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.KindleClippings = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  function trim(s) { return String(s == null ? '' : s).replace(/^\uFEFF+/, '').trim(); }
  function hash(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(16).padStart(8, '0'); }
  function cleanTitle(line) {
    const s = trim(line).replace(/^[\u200B\uFEFF]+/, '');
    const match = s.match(/^(.*?)\s+\(([^()]*)\)\s*$/);
    return match ? { title: match[1].trim(), author: match[2].trim() } : { title: s, author: '' };
  }
  function parse(raw) {
    if (typeof raw !== 'string') throw new Error('Kindle 檔案內容不是文字');
    const txt = raw.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
    const segments = txt.split(/^\s*={8,}\s*$/m);
    const books = [], byBook = new Map(); let skipped = 0, highlights = 0, notes = 0;
    for (const segment of segments) {
      const lines = segment.replace(/^\n+|\n+$/g, '').split('\n');
      if (!lines.join('').trim()) continue;
      if (lines.length < 2) { skipped++; continue; }
      const { title, author } = cleanTitle(lines[0]);
      const meta = trim(lines[1]);
      if (!title || !meta.startsWith('-')) { skipped++; continue; }
      let type = '';
      if (/(?:标注|標註|highlight)/i.test(meta)) type = 'highlight';
      else if (/(?:笔记|筆記|note)/i.test(meta)) type = 'note';
      else { skipped++; continue; }  // Bookmarks and unknown kinds are not imported.
      const body = trim(lines.slice(2).join('\n'));
      if (!body) { skipped++; continue; }
      const page = meta.match(/第\s*(\d+)\s*[页頁]/)?.[1] || meta.match(/\bpage\s+(\d+)\b/i)?.[1] || '';
      const location = meta.match(/(?:位置|Location)\s*#?\s*(\d+(?:\s*-\s*\d+)?)/i)?.[1]?.replace(/\s+/g, '') || '';
      const dm = meta.match(/(\d{4})\s*年\s*(\d{1,2})\s*月\s*(\d{1,2})\s*日/);
      let date = '';
      if (dm) date = `${dm[1]}-${dm[2].padStart(2,'0')}-${dm[3].padStart(2,'0')}`;
      else {
        const em = meta.match(/(?:Added on|Added at)\s+(.+)$/i);
        if (em) { const v = new Date(em[1]); if (Number.isFinite(v.getTime())) date = `${v.getFullYear()}-${String(v.getMonth()+1).padStart(2,'0')}-${String(v.getDate()).padStart(2,'0')}`; }
      }
      const recordedAt = meta.split('|').slice(1).join('|').trim();
      const identity = [title, author, meta, body].join('\u001f');
      const sourceKey = 'kindle-'+hash(identity)+'-'+hash(identity.split('').reverse().join(''));
      const key = `${title}\u0000${author}`;
      if (!byBook.has(key)) { const book = { title, author, entries: [] }; byBook.set(key, book); books.push(book); }
      byBook.get(key).entries.push({ type, text: body, chapter: '', date, location: location ? '#' + location : '', page, recordedAt, sourceKey });
      if (type === 'note') notes++; else highlights++;
    }
    if (!highlights && !notes) throw new Error('沒有辨識到 Kindle 書摘。請確認選擇 My Clippings.txt。');
    return { books, totals: { books: books.length, entries: highlights + notes, highlights, notes, skipped } };
  }
  return { parse };
});
