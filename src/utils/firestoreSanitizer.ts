export function sanitizeId(raw: string, fallback = 'doc'): string {
  const cleaned = String(raw ?? '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '_');
  return (cleaned || fallback).slice(0, 128);
}

export function clampStr(raw: unknown, maxLen: number, fallback = ''): string {
  const str = String(raw ?? '').trim();
  return (str || fallback.trim()).slice(0, maxLen);
}

export function sanitizeMerchantPayload(merchant: any, _o: string, _w: string) {
  return merchant;
}
export function sanitizeMakerCheckerPayload(req: any, _o: string, _w: string) {
  return req;
}
export function sanitizeAuditLogPayload(log: any, _o: string, _w: string) {
  return log;
}
export function sanitizeOnboardingPayload(item: any, _o: string, _w: string) {
  return item;
}
export function sanitizeVelocityAlertPayload(alert: any, _o: string, _w: string) {
  return alert;
}
export function sanitizeSupportTicketPayload(ticket: any, _o: string, _w: string) {
  return ticket;
}
export function sanitizeProjectPayload(project: any, _o: string, _w: string) {
  return project;
}
export function sanitizeKpiUnitPayload(unit: any, _o: string, _w: string) {
  return unit;
}
export function sanitizeSupportKeyTicketPayload(ticket: any, _o: string, _w: string) {
  return ticket;
}
export function sanitizeOnboardingInspectionRecord(rec: any) {
  return rec;
}
