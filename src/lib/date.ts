export const pad = (n: number) => String(n).padStart(2, '0');
/** 로컬 날짜 키 YYYY-MM-DD (toISOString은 UTC라 쓰지 않음) */
export const dayKey = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
/** YYYY-MM-DD → 로컬 자정 Date (Date('YYYY-MM-DD')는 UTC로 해석되므로 쓰지 않음) */
export const parseDay = (k: string) => {
	const [y, m, d] = k.split('-').map(Number);
	return new Date(y, m - 1, d);
};
export const addDays = (k: string, n: number) => {
	const d = parseDay(k);
	d.setDate(d.getDate() + n);
	return dayKey(d);
};
/** b - a (일) */
export const daysBetween = (a: string, b: string) => Math.round((parseDay(b).getTime() - parseDay(a).getTime()) / 86400000);
export const nowMin = (d = new Date()) => d.getHours() * 60 + d.getMinutes();
export const hhmm = (m: number) => `${pad(Math.floor(m / 60) % 24)}:${pad(m % 60)}`;
export const parseHHMM = (s: string) => {
	const [h, m] = s.split(':').map(Number);
	return h * 60 + (m || 0);
};
export const fmtLen = (m: number) => (m >= 60 ? `${Math.floor(m / 60)}시간${m % 60 ? ' ' + (m % 60) + '분' : ''}` : `${m}분`);
export const fmtClock = (sec: number) => `${Math.floor(sec / 60)}:${pad(sec % 60)}`;
const WD = ['일', '월', '화', '수', '목', '금', '토'];
export const fmtDay = (k: string) => {
	const d = parseDay(k);
	return `${d.getMonth() + 1}월 ${d.getDate()}일 ${WD[d.getDay()]}요일`;
};
export const fmtShort = (k: string) => {
	const d = parseDay(k);
	return `${d.getMonth() + 1}/${d.getDate()}`;
};
