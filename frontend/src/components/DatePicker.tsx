import { useEffect, useMemo, useRef, useState } from 'react';
import { getTodayInVietnam } from '../api/client';

interface DatePickerProps {
  value: string;
  onChange: (nextDate: string) => void;
  placeholder?: string;
  allowClear?: boolean;
}

const WEEKDAYS_VI = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'];

const DAY_NAMES_VI = [
  'Chủ Nhật',
  'Thứ Hai',
  'Thứ Ba',
  'Thứ Tư',
  'Thứ Năm',
  'Thứ Sáu',
  'Thứ Bảy',
];

function parseYmd(ymd: string): { year: number; month: number; day: number } | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(ymd);
  if (!match) return null;
  return {
    year: Number(match[1]),
    month: Number(match[2]) - 1,
    day: Number(match[3]),
  };
}

function toYmd(year: number, monthIndex: number, day: number): string {
  const y = String(year);
  const m = String(monthIndex + 1).padStart(2, '0');
  const d = String(day).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function shiftDays(ymd: string, deltaDays: number): string {
  const parsed = parseYmd(ymd);
  if (!parsed) return ymd;
  const dt = new Date(Date.UTC(parsed.year, parsed.month, parsed.day + deltaDays));
  return toYmd(dt.getUTCFullYear(), dt.getUTCMonth(), dt.getUTCDate());
}

function formatDisplayDate(ymd: string): string {
  const parsed = parseYmd(ymd);
  if (!parsed) return '';
  const dt = new Date(parsed.year, parsed.month, parsed.day);
  const dayName = DAY_NAMES_VI[dt.getDay()];
  const dd = String(parsed.day).padStart(2, '0');
  const mm = String(parsed.month + 1).padStart(2, '0');
  return `${dayName}, ${dd}/${mm}/${parsed.year}`;
}

export function DatePicker({
  value,
  onChange,
  placeholder = 'Chọn ngày',
  allowClear = false,
}: DatePickerProps) {
  const todayYmd = getTodayInVietnam();
  const initialParsed = parseYmd(value || todayYmd) ?? {
    year: 2026,
    month: 10,
    day: 9,
  };

  const [open, setOpen] = useState(false);
  const [viewYear, setViewYear] = useState(initialParsed.year);
  const [viewMonth, setViewMonth] = useState(initialParsed.month);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const parsed = parseYmd(value);
    if (parsed) {
      setViewYear(parsed.year);
      setViewMonth(parsed.month);
    }
  }, [value]);

  useEffect(() => {
    if (!open) return;

    const handleClickOutside = (event: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  const calendarCells = useMemo(() => {
    const firstDayOfMonth = new Date(viewYear, viewMonth, 1);
    // Chuyển Chủ Nhật (0) thành 6, Thứ Hai (1) thành 0
    const startOffset = (firstDayOfMonth.getDay() + 6) % 7;
    const daysInCurrentMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    const daysInPrevMonth = new Date(viewYear, viewMonth, 0).getDate();

    const cells: Array<{
      ymd: string;
      dayNumber: number;
      inCurrentMonth: boolean;
      isWeekend: boolean;
    }> = [];

    for (let i = startOffset - 1; i >= 0; i--) {
      const dayNum = daysInPrevMonth - i;
      const dt = new Date(viewYear, viewMonth - 1, dayNum);
      const dow = dt.getDay();
      cells.push({
        ymd: toYmd(dt.getFullYear(), dt.getMonth(), dt.getDate()),
        dayNumber: dayNum,
        inCurrentMonth: false,
        isWeekend: dow === 0 || dow === 6,
      });
    }

    for (let dayNum = 1; dayNum <= daysInCurrentMonth; dayNum++) {
      const dt = new Date(viewYear, viewMonth, dayNum);
      const dow = dt.getDay();
      cells.push({
        ymd: toYmd(viewYear, viewMonth, dayNum),
        dayNumber: dayNum,
        inCurrentMonth: true,
        isWeekend: dow === 0 || dow === 6,
      });
    }

    const remaining = (7 - (cells.length % 7)) % 7;
    for (let dayNum = 1; dayNum <= remaining; dayNum++) {
      const dt = new Date(viewYear, viewMonth + 1, dayNum);
      const dow = dt.getDay();
      cells.push({
        ymd: toYmd(dt.getFullYear(), dt.getMonth(), dt.getDate()),
        dayNumber: dayNum,
        inCurrentMonth: false,
        isWeekend: dow === 0 || dow === 6,
      });
    }

    return cells;
  }, [viewYear, viewMonth]);

  const changeMonth = (delta: number) => {
    const next = new Date(viewYear, viewMonth + delta, 1);
    setViewYear(next.getFullYear());
    setViewMonth(next.getMonth());
  };

  const handleSelectDate = (ymd: string) => {
    onChange(ymd);
    setOpen(false);
  };

  return (
    <div className="datepicker" ref={containerRef}>
      <div className="datepicker-control">
        {value && !allowClear && (
          <button
            type="button"
            className="datepicker-step-btn"
            title="Ngày hôm trước"
            onClick={() => onChange(shiftDays(value, -1))}
          >
            ‹
          </button>
        )}

        <button
          type="button"
          className={`datepicker-trigger ${open ? 'is-open' : ''}`}
          onClick={() => setOpen((prev) => !prev)}
        >
          <svg
            className="datepicker-icon"
            width="16"
            height="16"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
            <line x1="16" y1="2" x2="16" y2="6" />
            <line x1="8" y1="2" x2="8" y2="6" />
            <line x1="3" y1="10" x2="21" y2="10" />
          </svg>
          <span className="datepicker-trigger-text">
            {value ? formatDisplayDate(value) : placeholder}
          </span>
        </button>

        {value && !allowClear && (
          <button
            type="button"
            className="datepicker-step-btn"
            title="Ngày kế tiếp"
            onClick={() => onChange(shiftDays(value, 1))}
          >
            ›
          </button>
        )}
      </div>

      {open && (
        <div className="datepicker-popover" role="dialog" aria-label="Chọn ngày">
          <div className="datepicker-header">
            <button
              type="button"
              className="datepicker-nav-btn"
              title="Tháng trước"
              onClick={() => changeMonth(-1)}
            >
              ‹
            </button>
            <div className="datepicker-month-title">
              Tháng {String(viewMonth + 1).padStart(2, '0')} năm {viewYear}
            </div>
            <button
              type="button"
              className="datepicker-nav-btn"
              title="Tháng sau"
              onClick={() => changeMonth(1)}
            >
              ›
            </button>
          </div>

          <div className="datepicker-weekdays">
            {WEEKDAYS_VI.map((wd) => (
              <span key={wd} className="datepicker-weekday">
                {wd}
              </span>
            ))}
          </div>

          <div className="datepicker-grid">
            {calendarCells.map((cell) => {
              const isSelected = cell.ymd === value;
              const isToday = cell.ymd === todayYmd;
              let cls = 'datepicker-day';
              if (!cell.inCurrentMonth) cls += ' is-outside';
              if (cell.isWeekend && cell.inCurrentMonth) cls += ' is-weekend';
              if (isToday) cls += ' is-today';
              if (isSelected) cls += ' is-selected';

              return (
                <button
                  key={cell.ymd}
                  type="button"
                  className={cls}
                  onClick={() => handleSelectDate(cell.ymd)}
                >
                  {cell.dayNumber}
                </button>
              );
            })}
          </div>

          <div className="datepicker-footer">
            <button
              type="button"
              className="datepicker-footer-btn is-today-btn"
              onClick={() => handleSelectDate(todayYmd)}
            >
              Hôm nay ({todayYmd.split('-').reverse().join('/')})
            </button>

            {allowClear && value && (
              <button
                type="button"
                className="datepicker-footer-btn"
                onClick={() => {
                  onChange('');
                  setOpen(false);
                }}
              >
                Bỏ lọc ngày
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
