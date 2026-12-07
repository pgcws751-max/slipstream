export const pad = (n: number) => String(n).padStart(2, '0');
/** 로컬 날짜 키 (toISOString은 UTC라 쓰지 않음) */
export const dayKey = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const fmtClock = (sec: number) => `${Math.floor(sec / 60)}:${pad(sec % 60)}`;
