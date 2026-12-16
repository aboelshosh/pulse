// Hands files to the iOS share sheet, or downloads them where that isn't
// possible. Must be called straight from a tap, or iOS refuses.
export async function shareFiles(files) {
  if (navigator.canShare?.({ files })) {
    try {
      // Files only: adding a title makes iOS share it as an extra text item.
      await navigator.share({ files });
      return 'shared';
    } catch (err) {
      if (err.name === 'AbortError') return 'cancelled';
      console.warn('Sharing failed, downloading instead', err);
    }
  }
  for (const file of files) {
    const url = URL.createObjectURL(file);
    const link = document.createElement('a');
    link.href = url;
    link.download = file.name;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  }
  return 'downloaded';
}
