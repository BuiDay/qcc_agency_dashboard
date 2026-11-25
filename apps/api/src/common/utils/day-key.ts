// Ngày theo giờ Việt Nam dạng YYYY-MM-DD: so sánh đúng/trễ hạn theo NGÀY, không theo giờ.
const formatter = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' });

export const dayKey = (date: Date) => formatter.format(date);

/** Deadline đã qua (hôm nay sau ngày deadline, giờ VN) */
export const isPastDue = (dueDate?: Date | null, now = new Date()) => Boolean(dueDate && dayKey(now) > dayKey(dueDate));
