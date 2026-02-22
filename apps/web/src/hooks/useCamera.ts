import { api } from '@/lib/api';

export function useCamera() {
  const capturePhoto = async (): Promise<File | null> => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*';
    input.capture = 'environment';

    return new Promise((resolve) => {
      input.onchange = (e) => {
        const file = (e.target as HTMLInputElement).files?.[0] ?? null;
        resolve(file);
      };
      // Handle cancel
      const onFocus = () => {
        window.removeEventListener('focus', onFocus);
        setTimeout(() => {
          if (!input.files?.length) resolve(null);
        }, 300);
      };
      window.addEventListener('focus', onFocus);
      input.click();
    });
  };

  const uploadToGarage = async (file: File, bucket: string): Promise<string> => {
    const { url, key } = await api.post<{ url: string; key: string }>('/uploads/presign', {
      bucket,
      contentType: file.type,
    });
    await fetch(url, { method: 'PUT', body: file, headers: { 'Content-Type': file.type } });
    return key;
  };

  return { capturePhoto, uploadToGarage };
}
