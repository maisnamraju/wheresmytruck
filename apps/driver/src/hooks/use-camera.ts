import { useState, useRef, useCallback } from 'react';

export function useCamera() {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [capturedImage, setCapturedImage] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);

  const openCamera = useCallback(() => {
    if (!inputRef.current) {
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = 'image/*';
      input.capture = 'environment';
      input.onchange = (e) => {
        const file = (e.target as HTMLInputElement).files?.[0];
        if (file) {
          setCapturedImage(file);
          setPreview(URL.createObjectURL(file));
        }
      };
      inputRef.current = input;
    }
    inputRef.current.click();
  }, []);

  const reset = useCallback(() => {
    if (preview) URL.revokeObjectURL(preview);
    setCapturedImage(null);
    setPreview(null);
    inputRef.current = null;
  }, [preview]);

  return { capturedImage, preview, openCamera, reset };
}
