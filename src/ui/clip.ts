// Only a local cover is decoded before explicit sharing.
export async function clipCover(file: File) {
  if (!['video/mp4', 'video/webm', 'video/quicktime'].includes(file.type) || file.size > 20 * 1024 * 1024)
    throw Error('Choose an MP4, WebM or MOV under 20 MB.');
  const video = document.createElement('video');
  video.muted = true;
  video.playsInline = true;
  const src = URL.createObjectURL(file);
  try {
    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => reject(Error('Video timed out.')), 12000);
      video.onloadeddata = () => {
        clearTimeout(timer);
        resolve();
      };
      video.onerror = () => {
        clearTimeout(timer);
        reject(Error('Video unavailable.'));
      };
      video.src = src;
      video.preload = 'auto';
      video.load();
    });
    if (!Number.isFinite(video.duration) || video.duration <= 0 || video.duration > 60.05)
      throw Error('Choose a clip up to 60 seconds.');
    const frame = document.createElement('canvas');
    const s = Math.min(1, 1200 / Math.max(video.videoWidth, video.videoHeight));
    frame.width = Math.round(video.videoWidth * s);
    frame.height = Math.round(video.videoHeight * s);
    const ctx = frame.getContext('2d');
    if (!ctx) throw Error('Video preview unavailable.');
    ctx.drawImage(video, 0, 0, frame.width, frame.height);
    return await new Promise<Blob>((resolve, reject) =>
      frame.toBlob((b) => (b ? resolve(b) : reject(Error('Video preview unavailable.'))), 'image/jpeg', 0.86),
    );
  } finally {
    video.removeAttribute('src');
    video.load();
    URL.revokeObjectURL(src);
  }
}
