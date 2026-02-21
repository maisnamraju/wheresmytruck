export const BUCKETS = {
  POD_DOCUMENTS: 'pod-documents',
  TRUCK_PHOTOS: 'truck-photos',
  DRIVER_DOCS: 'driver-docs',
  EXPORTS: 'exports',
} as const;

// Helper to generate S3 keys with org/entity prefixes
export function generateKey(prefix: string, filename: string): string {
  const timestamp = Date.now();
  const ext = filename.split('.').pop() || 'bin';
  return `${prefix}/${timestamp}.${ext}`;
}
