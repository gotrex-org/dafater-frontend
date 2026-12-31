/** فتح لوحة «المطلوب منك اليوم» من أي شاشة. تعرضها StartPanel. */
export const OPEN_DAILY_TASKS = 'dafater:daily-tasks';
export const openDailyTasks = () => window.dispatchEvent(new Event(OPEN_DAILY_TASKS));
