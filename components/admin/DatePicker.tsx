"use client";

import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import { addDays } from "@/lib/catalog/dates";
import { MAX_DAYS, resolveRange } from "@/lib/admin/range";
import { addMonths, firstDay, lastDay, monthOf, pick, weeksOf, type Choice } from "./calendar";
import { formatDay, formatMonth, formatPeriod } from "./format";

const WEEK = ["dim.", "lun.", "mar.", "mer.", "jeu.", "ven.", "sam."];
const STEPS: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };

type Props = {
  from: string;
  to: string;
  /** The days that can be chosen; without `min`, as far back as wanted. */
  min?: string;
  max: string;
  /** These dates were chosen here, and not by a shortcut. */
  chosen: boolean;
  path: string;
  /** Other choices of the page, kept in the address. */
  keep: Record<string, string>;
};

/** A button with the dates, which opens a calendar: one touch for the first day, one for the last. */
export default function DatePicker(props: Props) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        aria-haspopup="dialog"
        onClick={() => setOpen(true)}
        className={`btn w-full gap-2 text-sm sm:w-auto ${props.chosen ? "bg-ink text-paper" : "btn-quiet font-normal"}`}
      >
        <svg aria-hidden="true" viewBox="0 0 20 20" className="size-4 fill-none stroke-current" strokeWidth="1.6" strokeLinecap="round">
          <rect x="2.5" y="4" width="15" height="13.5" rx="2" />
          <path d="M2.5 8.5h15M6.5 2v3.5M13.5 2v3.5" />
        </svg>
        {props.chosen ? formatPeriod(props.from, props.to) : "Choisir les dates"}
      </button>
      {open && <Calendar {...props} onClose={() => setOpen(false)} />}
    </>
  );
}

function Calendar({ from, to, min = "2000-01-01", max, path, keep, onClose }: Props & { onClose: () => void }) {
  const router = useRouter();
  const dialog = useRef<HTMLDialogElement>(null);
  const grid = useRef<HTMLTableElement>(null);
  const title = useId();
  // "Tout" can be longer than what may be chosen here.
  const [choice, setChoice] = useState<Choice>({ from: from > addDays(to, 1 - MAX_DAYS) ? from : addDays(to, 1 - MAX_DAYS), to });
  const [month, setMonth] = useState(monthOf(to));
  /** The one day that the Tab key reaches; the arrows move it. */
  const [current, setCurrent] = useState(to);
  const moved = useRef(false);

  useEffect(() => {
    const box = dialog.current;
    box?.showModal();
    return () => box?.close();
  }, []);

  useEffect(() => {
    if (moved.current) grid.current?.querySelector<HTMLElement>(`[data-day="${current}"]`)?.focus();
    moved.current = false;
  }, [current]);

  const allowed = (day: string) => day >= min && day <= max;
  const within = (day: string) => (day < min ? min : day > max ? max : day);
  const show = (next: string) => {
    setMonth(next);
    setCurrent(within(firstDay(next)));
  };
  const days = { from: choice.from, to: choice.to ?? choice.from };
  const usable = resolveRange({ preset: "custom", ...days }) !== null;

  const apply = () => {
    router.push(`${path}?${new URLSearchParams({ ...keep, du: days.from, au: days.to })}`, { scroll: false });
    onClose();
  };

  return (
    <dialog
      ref={dialog}
      aria-labelledby={title}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      // The dialog itself is only hit outside of its content.
      onClick={(e) => e.target === e.currentTarget && onClose()}
      className="mt-auto mb-0 w-full max-w-none rounded-t-2xl bg-surface text-ink backdrop:bg-ink/50 sm:m-auto sm:w-96 sm:rounded-2xl"
    >
      <div className="p-4 sm:p-5">
        <div className="flex items-center justify-between gap-2">
          <h2 id={title} className="font-semibold">Choisir les dates</h2>
          <button type="button" aria-label="Fermer" onClick={onClose} className="-my-2 -mr-2 grid size-11 cursor-pointer place-items-center rounded-lg text-xl text-muted hover:text-ink">×</button>
        </div>
        <p role="status" className="mt-1 text-sm text-muted">
          {choice.to === null ? `À partir du ${formatDay(choice.from)} : touchez le dernier jour.` : formatPeriod(choice.from, choice.to)}
        </p>

        <div className="mt-4 flex items-center justify-between">
          <MonthButton label="Mois précédent" sign="‹" disabled={lastDay(addMonths(month, -1)) < min} onClick={() => show(addMonths(month, -1))} />
          <p aria-live="polite" className="font-semibold first-letter:uppercase">{formatMonth(firstDay(month))}</p>
          <MonthButton label="Mois suivant" sign="›" disabled={firstDay(addMonths(month, 1)) > max} onClick={() => show(addMonths(month, 1))} />
        </div>

        <table ref={grid} className="mt-2 w-full table-fixed border-separate border-spacing-y-1 text-center tabular-nums">
          <thead>
            <tr>{WEEK.map((day) => <th key={day} scope="col" className="pb-1 text-xs font-normal text-muted">{day}</th>)}</tr>
          </thead>
          <tbody
            onKeyDown={(e) => {
              const next = e.key in STEPS ? addDays(current, STEPS[e.key]) : null;
              if (!next) return;
              e.preventDefault();
              if (!allowed(next)) return;
              moved.current = true;
              setMonth(monthOf(next));
              setCurrent(next);
            }}
          >
            {weeksOf(month).map((week, i) => (
              <tr key={i}>
                {week.map((day, column) => {
                  if (!day) return <td key={column} />;
                  const edge = day === choice.from || day === choice.to;
                  const inside = day >= days.from && day <= days.to;
                  return (
                    <td key={day} className={`p-0 ${inside ? "bg-sand" : ""} ${day === days.from ? "rounded-l-full" : ""} ${day === days.to ? "rounded-r-full" : ""}`}>
                      <button
                        type="button"
                        data-day={day}
                        tabIndex={day === current ? 0 : -1}
                        disabled={!allowed(day)}
                        aria-label={formatDay(day)}
                        aria-pressed={inside}
                        onClick={() => {
                          setChoice(pick(choice, day));
                          setCurrent(day);
                        }}
                        className={`mx-auto grid aspect-square w-full max-w-11 cursor-pointer place-items-center rounded-full disabled:cursor-default disabled:text-muted/40 ${edge ? "bg-copper font-semibold text-white" : "enabled:hover:bg-line"}`}
                      >
                        {Number(day.slice(8))}
                      </button>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>

        {!usable && <p role="alert" className="mt-2 text-sm text-danger">Un an au plus.</p>}
        <div className="mt-4 grid grid-cols-2 gap-3">
          <button
            type="button"
            className="btn btn-quiet text-sm"
            onClick={() => setChoice({ from: within(firstDay(month)), to: within(lastDay(month)) })}
          >
            Tout le mois
          </button>
          <button type="button" className="btn btn-main disabled:opacity-50" disabled={!usable} onClick={apply}>Afficher</button>
        </div>
      </div>
    </dialog>
  );
}

function MonthButton({ label, sign, disabled, onClick }: { label: string; sign: string; disabled: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className="grid size-11 cursor-pointer place-items-center rounded-lg border border-line text-xl hover:border-ink disabled:cursor-default disabled:opacity-40 disabled:hover:border-line"
    >
      {sign}
    </button>
  );
}
