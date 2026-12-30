const DAY_MS = 24 * 60 * 60 * 1000;
const DAYS_PER_MONTH = 30;

/** The same day `months` later, or the last day if that month is shorter. */
function addMonths(date, months) {
  const result = new Date(date);
  result.setUTCDate(1);
  result.setUTCMonth(result.getUTCMonth() + months);
  const lastDay = new Date(Date.UTC(result.getUTCFullYear(), result.getUTCMonth() + 1, 0)).getUTCDate();
  result.setUTCDate(Math.min(date.getUTCDate(), lastDay));
  return result;
}

/**
 * Total rent for a stay. Listing prices are per month: each full calendar
 * month costs the monthly rent, and each extra day 1/30 of it.
 */
export function rentTotal(monthlyRent, startDate, endDate) {
  let months = (endDate.getUTCFullYear() - startDate.getUTCFullYear()) * 12
    + endDate.getUTCMonth() - startDate.getUTCMonth();
  if (addMonths(startDate, months) > endDate) months -= 1;
  const extraDays = Math.ceil((endDate - addMonths(startDate, months)) / DAY_MS);
  return Math.round((months + extraDays / DAYS_PER_MONTH) * monthlyRent * 100) / 100;
}
