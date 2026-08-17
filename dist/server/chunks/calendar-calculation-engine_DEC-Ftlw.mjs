globalThis.process ??= {};
globalThis.process.env ??= {};
//#region src/lib/calendar/calendar-calculation-engine.ts
function parseDate(dateStr) {
	if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return null;
	const [year, month, day] = dateStr.split("-").map(Number);
	const d = new Date(Date.UTC(year, month - 1, day));
	if (d.getUTCFullYear() !== year || d.getUTCMonth() !== month - 1 || d.getUTCDate() !== day) return null;
	return d;
}
function formatDate(d) {
	return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}-${String(d.getUTCDate()).padStart(2, "0")}`;
}
function addCalendarDays(d, days) {
	const result = new Date(d.getTime());
	result.setUTCDate(result.getUTCDate() + days);
	return result;
}
function getWeekday(d) {
	return d.getUTCDay();
}
function isLeapYear(year) {
	return year % 4 === 0 && year % 100 !== 0 || year % 400 === 0;
}
async function resolveWorkingWeek(db, calendarId) {
	const rows = await db.prepare(`SELECT weekday, is_working_day FROM calendar_working_days WHERE calendar_id = ? ORDER BY weekday ASC`).bind(calendarId).all();
	const map = /* @__PURE__ */ new Map();
	for (const row of rows.results || []) map.set(row.weekday, row.is_working_day === 1);
	return map;
}
async function resolveExceptions(db, calendarId, dateFrom, dateTo) {
	const directResult = await db.prepare(`SELECT exception_date, exception_type, exception_category, name, is_recurring, recurrence_type
     FROM calendar_exceptions
     WHERE calendar_id = ? AND is_recurring = 0 AND exception_date >= ? AND exception_date <= ?`).bind(calendarId, dateFrom, dateTo).all();
	const recurringResult = await db.prepare(`SELECT exception_date, exception_type, exception_category, name, is_recurring, recurrence_type
     FROM calendar_exceptions
     WHERE calendar_id = ? AND is_recurring = 1`).bind(calendarId).all();
	const exceptionMap = /* @__PURE__ */ new Map();
	for (const row of directResult.results || []) exceptionMap.set(row.exception_date, {
		date: row.exception_date,
		exception_type: row.exception_type,
		exception_category: row.exception_category,
		name: row.name,
		is_recurring: false
	});
	const fromDate = parseDate(dateFrom);
	const toDate = parseDate(dateTo);
	if (fromDate && toDate) {
		const startYear = fromDate.getUTCFullYear();
		const endYear = toDate.getUTCFullYear();
		for (const row of recurringResult.results || []) {
			const [, origMonth, origDay] = row.exception_date.split("-").map(Number);
			for (let year = startYear; year <= endYear; year++) {
				if (origMonth === 2 && origDay === 29) {
					if (!isLeapYear(year)) continue;
				}
				const recurringDate = `${year}-${String(origMonth).padStart(2, "0")}-${String(origDay).padStart(2, "0")}`;
				if (recurringDate >= dateFrom && recurringDate <= dateTo) {
					if (!exceptionMap.has(recurringDate)) exceptionMap.set(recurringDate, {
						date: recurringDate,
						exception_type: row.exception_type,
						exception_category: row.exception_category,
						name: row.name,
						is_recurring: true
					});
				}
			}
		}
	}
	return exceptionMap;
}
async function isWorkingDay(db, calendarId, date) {
	const parsedDate = parseDate(date);
	if (!parsedDate) return {
		success: false,
		error: "Invalid date format. Use YYYY-MM-DD."
	};
	const weekMap = await resolveWorkingWeek(db, calendarId);
	if (weekMap.size === 0) return {
		success: false,
		error: "Calendar not found or has no working day pattern."
	};
	const exception = (await resolveExceptions(db, calendarId, date, date)).get(date);
	if (exception) return {
		success: true,
		data: {
			date,
			is_working_day: exception.exception_type === "working_day" || exception.exception_type === "half_day",
			reason: "exception_override",
			exception_type: exception.exception_type,
			exception_name: exception.name
		}
	};
	const weekday = getWeekday(parsedDate);
	return {
		success: true,
		data: {
			date,
			is_working_day: weekMap.get(weekday) ?? false,
			reason: "weekly_pattern"
		}
	};
}
async function getNextWorkingDay(db, calendarId, date) {
	const parsedDate = parseDate(date);
	if (!parsedDate) return {
		success: false,
		error: "Invalid date format. Use YYYY-MM-DD."
	};
	const weekMap = await resolveWorkingWeek(db, calendarId);
	if (weekMap.size === 0) return {
		success: false,
		error: "Calendar not found or has no working day pattern."
	};
	const exceptions = await resolveExceptions(db, calendarId, date, formatDate(addCalendarDays(parsedDate, 365)));
	let current = parsedDate;
	for (let i = 0; i < 365; i++) {
		const currentStr = formatDate(current);
		const exception = exceptions.get(currentStr);
		if (exception) {
			if (exception.exception_type === "working_day" || exception.exception_type === "half_day") return {
				success: true,
				data: currentStr
			};
		} else {
			const weekday = getWeekday(current);
			if (weekMap.get(weekday)) return {
				success: true,
				data: currentStr
			};
		}
		current = addCalendarDays(current, 1);
	}
	return {
		success: false,
		error: "No working day found within 365 days. Calendar may be misconfigured."
	};
}
async function getPreviousWorkingDay(db, calendarId, date) {
	const parsedDate = parseDate(date);
	if (!parsedDate) return {
		success: false,
		error: "Invalid date format. Use YYYY-MM-DD."
	};
	const weekMap = await resolveWorkingWeek(db, calendarId);
	if (weekMap.size === 0) return {
		success: false,
		error: "Calendar not found or has no working day pattern."
	};
	const exceptions = await resolveExceptions(db, calendarId, formatDate(addCalendarDays(parsedDate, -365)), date);
	let current = parsedDate;
	for (let i = 0; i < 365; i++) {
		const currentStr = formatDate(current);
		const exception = exceptions.get(currentStr);
		if (exception) {
			if (exception.exception_type === "working_day" || exception.exception_type === "half_day") return {
				success: true,
				data: currentStr
			};
		} else {
			const weekday = getWeekday(current);
			if (weekMap.get(weekday)) return {
				success: true,
				data: currentStr
			};
		}
		current = addCalendarDays(current, -1);
	}
	return {
		success: false,
		error: "No working day found within 365 days backward. Calendar may be misconfigured."
	};
}
async function addWorkingDays(db, calendarId, startDate, days) {
	const parsedStart = parseDate(startDate);
	if (!parsedStart) return {
		success: false,
		error: "Invalid start date format. Use YYYY-MM-DD."
	};
	if (!Number.isInteger(days) || days < 0) return {
		success: false,
		error: "Days must be a non-negative integer."
	};
	const weekMap = await resolveWorkingWeek(db, calendarId);
	if (weekMap.size === 0) return {
		success: false,
		error: "Calendar not found or has no working day pattern."
	};
	if (days === 0) {
		const nextResult = await getNextWorkingDay(db, calendarId, startDate);
		if (!nextResult.success) return {
			success: false,
			error: nextResult.error
		};
		const endDate = nextResult.data;
		const endParsed = parseDate(endDate);
		return {
			success: true,
			data: {
				start_date: startDate,
				end_date: endDate,
				working_days_added: 0,
				calendar_days_spanned: Math.round((endParsed.getTime() - parsedStart.getTime()) / (1e3 * 60 * 60 * 24))
			}
		};
	}
	const estimatedCalendarDays = days * 3 + 30;
	const rangeEnd = formatDate(addCalendarDays(parsedStart, estimatedCalendarDays));
	let exceptions = await resolveExceptions(db, calendarId, startDate, rangeEnd);
	let current = parsedStart;
	let workingDaysCounted = 0;
	let calendarDaysAdvanced = 0;
	const maxIterations = days * 7 + 365;
	while (workingDaysCounted < days && calendarDaysAdvanced < maxIterations) {
		current = addCalendarDays(current, 1);
		calendarDaysAdvanced++;
		const currentStr = formatDate(current);
		if (currentStr > rangeEnd) {
			const additionalExceptions = await resolveExceptions(db, calendarId, currentStr, formatDate(addCalendarDays(current, estimatedCalendarDays)));
			for (const [key, value] of additionalExceptions) exceptions.set(key, value);
		}
		const exception = exceptions.get(currentStr);
		if (exception) {
			if (exception.exception_type === "working_day" || exception.exception_type === "half_day") workingDaysCounted++;
		} else {
			const weekday = getWeekday(current);
			if (weekMap.get(weekday)) workingDaysCounted++;
		}
	}
	if (workingDaysCounted < days) return {
		success: false,
		error: `Could not find ${days} working days within safety limit. Calendar may be misconfigured.`
	};
	return {
		success: true,
		data: {
			start_date: startDate,
			end_date: formatDate(current),
			working_days_added: days,
			calendar_days_spanned: calendarDaysAdvanced
		}
	};
}
async function subtractWorkingDays(db, calendarId, startDate, days) {
	const parsedStart = parseDate(startDate);
	if (!parsedStart) return {
		success: false,
		error: "Invalid start date format. Use YYYY-MM-DD."
	};
	if (!Number.isInteger(days) || days < 0) return {
		success: false,
		error: "Days must be a non-negative integer."
	};
	const weekMap = await resolveWorkingWeek(db, calendarId);
	if (weekMap.size === 0) return {
		success: false,
		error: "Calendar not found or has no working day pattern."
	};
	if (days === 0) {
		const prevResult = await getPreviousWorkingDay(db, calendarId, startDate);
		if (!prevResult.success) return {
			success: false,
			error: prevResult.error
		};
		const endDate = prevResult.data;
		const endParsed = parseDate(endDate);
		return {
			success: true,
			data: {
				start_date: startDate,
				end_date: endDate,
				working_days_added: 0,
				calendar_days_spanned: Math.round((parsedStart.getTime() - endParsed.getTime()) / (1e3 * 60 * 60 * 24))
			}
		};
	}
	const estimatedCalendarDays = days * 3 + 30;
	const rangeStart = formatDate(addCalendarDays(parsedStart, -estimatedCalendarDays));
	let exceptions = await resolveExceptions(db, calendarId, rangeStart, startDate);
	let current = parsedStart;
	let workingDaysCounted = 0;
	let calendarDaysReversed = 0;
	const maxIterations = days * 7 + 365;
	while (workingDaysCounted < days && calendarDaysReversed < maxIterations) {
		current = addCalendarDays(current, -1);
		calendarDaysReversed++;
		const currentStr = formatDate(current);
		if (currentStr < rangeStart) {
			const additionalExceptions = await resolveExceptions(db, calendarId, formatDate(addCalendarDays(current, -estimatedCalendarDays)), currentStr);
			for (const [key, value] of additionalExceptions) exceptions.set(key, value);
		}
		const exception = exceptions.get(currentStr);
		if (exception) {
			if (exception.exception_type === "working_day" || exception.exception_type === "half_day") workingDaysCounted++;
		} else {
			const weekday = getWeekday(current);
			if (weekMap.get(weekday)) workingDaysCounted++;
		}
	}
	if (workingDaysCounted < days) return {
		success: false,
		error: `Could not find ${days} working days within safety limit. Calendar may be misconfigured.`
	};
	return {
		success: true,
		data: {
			start_date: startDate,
			end_date: formatDate(current),
			working_days_added: -days,
			calendar_days_spanned: calendarDaysReversed
		}
	};
}
async function countWorkingDays(db, calendarId, startDate, endDate) {
	const parsedStart = parseDate(startDate);
	if (!parsedStart) return {
		success: false,
		error: "Invalid start date format. Use YYYY-MM-DD."
	};
	const parsedEnd = parseDate(endDate);
	if (!parsedEnd) return {
		success: false,
		error: "Invalid end date format. Use YYYY-MM-DD."
	};
	if (startDate > endDate) return {
		success: false,
		error: "Start date must be on or before end date."
	};
	const weekMap = await resolveWorkingWeek(db, calendarId);
	if (weekMap.size === 0) return {
		success: false,
		error: "Calendar not found or has no working day pattern."
	};
	const exceptions = await resolveExceptions(db, calendarId, startDate, endDate);
	let workingDays = 0;
	let current = parsedStart;
	const calendarDays = Math.round((parsedEnd.getTime() - parsedStart.getTime()) / (1e3 * 60 * 60 * 24)) + 1;
	for (let i = 0; i < calendarDays; i++) {
		const currentStr = formatDate(current);
		const exception = exceptions.get(currentStr);
		if (exception) {
			if (exception.exception_type === "working_day" || exception.exception_type === "half_day") workingDays++;
		} else {
			const weekday = getWeekday(current);
			if (weekMap.get(weekday)) workingDays++;
		}
		current = addCalendarDays(current, 1);
	}
	return {
		success: true,
		data: {
			start_date: startDate,
			end_date: endDate,
			working_days: workingDays,
			calendar_days: calendarDays,
			non_working_days: calendarDays - workingDays
		}
	};
}
/**
* Synchronous variant of getNextWorkingDay — uses pre-loaded calendar context.
* Finds the next working day on or after the given date.
*/
function getNextWorkingDayWithContext(weekMap, exceptions, date) {
	const parsedDate = parseDate(date);
	if (!parsedDate) return {
		success: false,
		error: "Invalid date format. Use YYYY-MM-DD."
	};
	let current = parsedDate;
	for (let i = 0; i < 365; i++) {
		const currentStr = formatDate(current);
		const exception = exceptions.get(currentStr);
		if (exception) {
			if (exception.exception_type === "working_day" || exception.exception_type === "half_day") return {
				success: true,
				data: currentStr
			};
		} else {
			const weekday = getWeekday(current);
			if (weekMap.get(weekday)) return {
				success: true,
				data: currentStr
			};
		}
		current = addCalendarDays(current, 1);
	}
	return {
		success: false,
		error: "No working day found within 365 days. Calendar may be misconfigured."
	};
}
/**
* Synchronous variant of getPreviousWorkingDay — uses pre-loaded calendar context.
* Finds the previous working day on or before the given date.
*/
function getPreviousWorkingDayWithContext(weekMap, exceptions, date) {
	const parsedDate = parseDate(date);
	if (!parsedDate) return {
		success: false,
		error: "Invalid date format. Use YYYY-MM-DD."
	};
	let current = parsedDate;
	for (let i = 0; i < 365; i++) {
		const currentStr = formatDate(current);
		const exception = exceptions.get(currentStr);
		if (exception) {
			if (exception.exception_type === "working_day" || exception.exception_type === "half_day") return {
				success: true,
				data: currentStr
			};
		} else {
			const weekday = getWeekday(current);
			if (weekMap.get(weekday)) return {
				success: true,
				data: currentStr
			};
		}
		current = addCalendarDays(current, -1);
	}
	return {
		success: false,
		error: "No working day found within 365 days backward. Calendar may be misconfigured."
	};
}
/**
* Synchronous variant of addWorkingDays — uses pre-loaded calendar context.
* Same algorithm but does not query the database.
* If iteration goes beyond the pre-loaded exceptions range, it works using just the weekMap.
*/
function addWorkingDaysWithContext(weekMap, exceptions, startDate, days) {
	const parsedStart = parseDate(startDate);
	if (!parsedStart) return {
		success: false,
		error: "Invalid start date format. Use YYYY-MM-DD."
	};
	if (!Number.isInteger(days) || days < 0) return {
		success: false,
		error: "Days must be a non-negative integer."
	};
	if (days === 0) {
		const nextResult = getNextWorkingDayWithContext(weekMap, exceptions, startDate);
		if (!nextResult.success) return {
			success: false,
			error: nextResult.error
		};
		const endDate = nextResult.data;
		const endParsed = parseDate(endDate);
		return {
			success: true,
			data: {
				start_date: startDate,
				end_date: endDate,
				working_days_added: 0,
				calendar_days_spanned: Math.round((endParsed.getTime() - parsedStart.getTime()) / (1e3 * 60 * 60 * 24))
			}
		};
	}
	let current = parsedStart;
	let workingDaysCounted = 0;
	let calendarDaysAdvanced = 0;
	const maxIterations = days * 7 + 365;
	while (workingDaysCounted < days && calendarDaysAdvanced < maxIterations) {
		current = addCalendarDays(current, 1);
		calendarDaysAdvanced++;
		const currentStr = formatDate(current);
		const exception = exceptions.get(currentStr);
		if (exception) {
			if (exception.exception_type === "working_day" || exception.exception_type === "half_day") workingDaysCounted++;
		} else {
			const weekday = getWeekday(current);
			if (weekMap.get(weekday)) workingDaysCounted++;
		}
	}
	if (workingDaysCounted < days) return {
		success: false,
		error: `Could not find ${days} working days within safety limit. Calendar may be misconfigured.`
	};
	return {
		success: true,
		data: {
			start_date: startDate,
			end_date: formatDate(current),
			working_days_added: days,
			calendar_days_spanned: calendarDaysAdvanced
		}
	};
}
/**
* Synchronous variant of subtractWorkingDays — uses pre-loaded calendar context.
* Same algorithm but does not query the database.
*/
function subtractWorkingDaysWithContext(weekMap, exceptions, startDate, days) {
	const parsedStart = parseDate(startDate);
	if (!parsedStart) return {
		success: false,
		error: "Invalid start date format. Use YYYY-MM-DD."
	};
	if (!Number.isInteger(days) || days < 0) return {
		success: false,
		error: "Days must be a non-negative integer."
	};
	if (days === 0) {
		const prevResult = getPreviousWorkingDayWithContext(weekMap, exceptions, startDate);
		if (!prevResult.success) return {
			success: false,
			error: prevResult.error
		};
		const endDate = prevResult.data;
		const endParsed = parseDate(endDate);
		return {
			success: true,
			data: {
				start_date: startDate,
				end_date: endDate,
				working_days_added: 0,
				calendar_days_spanned: Math.round((parsedStart.getTime() - endParsed.getTime()) / (1e3 * 60 * 60 * 24))
			}
		};
	}
	let current = parsedStart;
	let workingDaysCounted = 0;
	let calendarDaysReversed = 0;
	const maxIterations = days * 7 + 365;
	while (workingDaysCounted < days && calendarDaysReversed < maxIterations) {
		current = addCalendarDays(current, -1);
		calendarDaysReversed++;
		const currentStr = formatDate(current);
		const exception = exceptions.get(currentStr);
		if (exception) {
			if (exception.exception_type === "working_day" || exception.exception_type === "half_day") workingDaysCounted++;
		} else {
			const weekday = getWeekday(current);
			if (weekMap.get(weekday)) workingDaysCounted++;
		}
	}
	if (workingDaysCounted < days) return {
		success: false,
		error: `Could not find ${days} working days within safety limit. Calendar may be misconfigured.`
	};
	return {
		success: true,
		data: {
			start_date: startDate,
			end_date: formatDate(current),
			working_days_added: -days,
			calendar_days_spanned: calendarDaysReversed
		}
	};
}
/**
* Synchronous variant of countWorkingDays — uses pre-loaded calendar context.
* Same algorithm but does not query the database.
*/
function countWorkingDaysWithContext(weekMap, exceptions, startDate, endDate) {
	const parsedStart = parseDate(startDate);
	if (!parsedStart) return {
		success: false,
		error: "Invalid start date format. Use YYYY-MM-DD."
	};
	const parsedEnd = parseDate(endDate);
	if (!parsedEnd) return {
		success: false,
		error: "Invalid end date format. Use YYYY-MM-DD."
	};
	if (startDate > endDate) return {
		success: false,
		error: "Start date must be on or before end date."
	};
	let workingDays = 0;
	let current = parsedStart;
	const calendarDays = Math.round((parsedEnd.getTime() - parsedStart.getTime()) / (1e3 * 60 * 60 * 24)) + 1;
	for (let i = 0; i < calendarDays; i++) {
		const currentStr = formatDate(current);
		const exception = exceptions.get(currentStr);
		if (exception) {
			if (exception.exception_type === "working_day" || exception.exception_type === "half_day") workingDays++;
		} else {
			const weekday = getWeekday(current);
			if (weekMap.get(weekday)) workingDays++;
		}
		current = addCalendarDays(current, 1);
	}
	return {
		success: true,
		data: {
			start_date: startDate,
			end_date: endDate,
			working_days: workingDays,
			calendar_days: calendarDays,
			non_working_days: calendarDays - workingDays
		}
	};
}
//#endregion
export { getNextWorkingDay as a, getPreviousWorkingDayWithContext as c, resolveWorkingWeek as d, subtractWorkingDays as f, countWorkingDaysWithContext as i, isWorkingDay as l, addWorkingDaysWithContext as n, getNextWorkingDayWithContext as o, subtractWorkingDaysWithContext as p, countWorkingDays as r, getPreviousWorkingDay as s, addWorkingDays as t, resolveExceptions as u };
