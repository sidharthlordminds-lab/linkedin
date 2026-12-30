export type CalendarView = "week" | "month" | "year";
export type CalendarDay = { day: number; month: number; year: number; isCurrentMonth: boolean };

export function calendarDateKey(year: number, month: number, day: number): string {
  return `${String(year).padStart(4, "0")}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

function dayItem(date: Date, isCurrentMonth = true): CalendarDay {
  return { day: date.getDate(), month: date.getMonth(), year: date.getFullYear(), isCurrentMonth };
}

export function calendarWeek(date: Date): CalendarDay[] {
  const monday = new Date(date.getFullYear(), date.getMonth(), date.getDate() - (date.getDay() + 6) % 7, 12);
  return Array.from({ length: 7 }, (_, index) => dayItem(new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + index, 12)));
}

export function calendarMonth(year: number, month: number): CalendarDay[] {
  const offset = (new Date(year, month, 1, 12).getDay() + 6) % 7;
  return Array.from({ length: 42 }, (_, index) => {
    const date = new Date(year, month, index + 1 - offset, 12);
    return dayItem(date, date.getMonth() === month && date.getFullYear() === year);
  });
}

export function moveCalendarPeriod(date: Date, view: CalendarView, direction: number): Date {
  const year = date.getFullYear(), month = date.getMonth(), day = date.getDate();
  if (view === "week") return new Date(year, month, day + 7 * direction, 12);
  if (view === "month") return new Date(year, month + direction, 1, 12);
  const targetYear = year + direction;
  return new Date(targetYear, month, Math.min(day, new Date(targetYear, month + 1, 0, 12).getDate()), 12);
}

/** Values used by native week/month inputs, including the ISO week year. */
export function calendarPeriodValue(date:Date,view:CalendarView):string {
  if(view==="year")return String(date.getFullYear()).padStart(4,"0");
  if(view==="month")return calendarDateKey(date.getFullYear(),date.getMonth(),1).slice(0,7);
  const week=calendarWeek(date),monday=week[0],thursday=week[3];
  const first=calendarWeek(new Date(thursday.year,0,4,12))[0];
  const number=1+Math.round((Date.UTC(monday.year,monday.month,monday.day)-Date.UTC(first.year,first.month,first.day))/604800000);
  return String(thursday.year).padStart(4,"0")+"-W"+String(number).padStart(2,"0");
}

export function parseCalendarPeriod(value:string,view:CalendarView):Date|null {
  const match=(view==="week"?/^(\d{4})-W(\d{2})$/:view==="month"?/^(\d{4})-(\d{2})$/:/^(\d{4})$/).exec(value);
  if(!match||Number(match[1])<100)return null;
  const year=Number(match[1]),unit=Number(match[2]||1);
  let date:Date;
  if(view==="week"){
    const first=calendarWeek(new Date(year,0,4,12))[0];
    date=new Date(first.year,first.month,first.day+7*(unit-1),12);
  }else date=new Date(year,view==="month"?unit-1:0,1,12);
  return calendarPeriodValue(date,view)===value?date:null;
}

export function calendarRange(from:string,to:string,view:CalendarView){
  const start=parseCalendarPeriod(from,view),last=parseCalendarPeriod(to,view);
  if(!start||!last)throw new Error("Choose a valid From and To "+view+".");
  if(start>last)throw new Error("The To "+view+" must be the same as or after the From "+view+".");
  const count=view==="week"?Math.round((Date.UTC(last.getFullYear(),last.getMonth(),last.getDate())-Date.UTC(start.getFullYear(),start.getMonth(),start.getDate()))/604800000)+1:
    view==="month"?(last.getFullYear()-start.getFullYear())*12+last.getMonth()-start.getMonth()+1:last.getFullYear()-start.getFullYear()+1;
  const end=view==="week"?new Date(last.getFullYear(),last.getMonth(),last.getDate()+6,12):view==="month"?new Date(last.getFullYear(),last.getMonth()+1,0,12):new Date(last.getFullYear(),11,31,12);
  return {start,last,end,count};
}

/** Read every page so a year view does not silently stop at the first 100 posts. */
export async function readCalendarRecords<T extends { id: string }>(url: string, field: "posts" | "ideas"): Promise<T[]> {
  const endpoint = new URL(url, "http://calendar.local");
  endpoint.searchParams.set("limit", "100");
  const records: T[] = [];
  const seen = new Set<string>();
  for (let offset = 0; ; offset += 100) {
    endpoint.searchParams.set("offset", String(offset));
    const response = await fetch(endpoint.pathname + endpoint.search, { cache: "no-store" });
    if (!response.ok) throw new Error(`Could not load calendar ${field}.`);
    const data = await response.json();
    if (!Array.isArray(data[field])) throw new Error(`Invalid calendar ${field} response.`);
    const batch: T[] = data[field];
    let added = 0;
    for (const record of batch) {
      if (!seen.has(record.id)) { seen.add(record.id); records.push(record); added++; }
    }
    if (batch.length < 100) return records;
    if (!added) throw new Error(`Could not load the complete calendar ${field}. Please refresh.`);
  }
}

/** Exact inclusive date selection, displayed in Monday-first week rows. */
export function calendarWeekDateRange(from: string, to: string) {
  const parse = (value: string) => {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
    if (!match || Number(match[1]) < 100) return null;
    const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]), 12);
    return calendarDateKey(date.getFullYear(), date.getMonth(), date.getDate()) === value ? date : null;
  };
  const selectionStart = parse(from), end = parse(to);
  if (!selectionStart || !end) throw new Error("Choose valid From date and To date values.");
  if (selectionStart > end) throw new Error("The To date must be the same as or after the From date.");
  const monday = (date: Date) => {
    const first = calendarWeek(date)[0];
    return new Date(first.year, first.month, first.day, 12);
  };
  const start = monday(selectionStart), last = monday(end);
  const count = Math.round((Date.UTC(last.getFullYear(), last.getMonth(), last.getDate()) - Date.UTC(start.getFullYear(), start.getMonth(), start.getDate())) / 604800000) + 1;
  return { start, last, end, count, selectionStart };
}
