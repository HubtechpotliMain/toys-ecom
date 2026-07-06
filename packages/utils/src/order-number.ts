export function generateOrderNumber(sequence: number): string {
  const date = new Date();
  const datePart = [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, '0'),
    String(date.getDate()).padStart(2, '0'),
  ].join('');
  const seqPart = String(sequence).padStart(4, '0');
  return `ORD-${datePart}-${seqPart}`;
}
