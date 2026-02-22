export const STATUS_LABELS: Record<string, string> = {
  planned: 'Direncanakan',
  entrance_mdc: 'Masuk MDC',
  stuffing_start: 'Mulai Stuffing',
  stuffing_finish: 'Selesai Stuffing',
  exit_mdc: 'Keluar MDC',
  arrival_destination: 'Tiba di Tujuan',
  unloading_start: 'Mulai Bongkar',
  unloading_finish: 'Selesai Bongkar',
  completed: 'Selesai',
};

export const STATUS_ORDER = [
  'planned',
  'entrance_mdc',
  'stuffing_start',
  'stuffing_finish',
  'exit_mdc',
  'arrival_destination',
  'unloading_start',
  'unloading_finish',
  'completed',
];

export function getStatusBadgeClasses(status: string): string {
  if (status === 'planned') {
    return 'bg-gray-100 text-gray-700';
  }
  if (['entrance_mdc', 'stuffing_start', 'stuffing_finish', 'exit_mdc'].includes(status)) {
    return 'bg-yellow-100 text-yellow-700';
  }
  if (['arrival_destination', 'unloading_start', 'unloading_finish'].includes(status)) {
    return 'bg-blue-100 text-blue-700';
  }
  if (status === 'completed') {
    return 'bg-green-100 text-green-700';
  }
  return 'bg-gray-100 text-gray-700';
}

export function getNextStatus(currentStatus: string): string | null {
  const idx = STATUS_ORDER.indexOf(currentStatus);
  if (idx === -1 || idx >= STATUS_ORDER.length - 1) return null;
  return STATUS_ORDER[idx + 1];
}
