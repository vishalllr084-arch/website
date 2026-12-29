import { MAX_FILE_MB } from './constants';
import { uid } from './format';

export function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/** Reads a File into the attachment shape stored on records. */
export function readAttachment(file) {
  if (file.size > MAX_FILE_MB * 1024 * 1024) {
    return Promise.reject(new Error(`${file.name} is larger than ${MAX_FILE_MB} MB. Choose a smaller file.`));
  }
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve({
      id: uid(), name: file.name, type: file.type || 'application/octet-stream', size: file.size,
      dataUrl: reader.result, addedAt: new Date().toISOString(),
    });
    reader.onerror = () => reject(new Error(`${file.name} could not be read. Try attaching it again.`));
    reader.readAsDataURL(file);
  });
}
