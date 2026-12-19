"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { gradeHandPractice, type HandPractice, type HandPracticeGrade } from "@/lib/poker-lab/hand-practice";

export function HandPracticePanel({
  exercise, street, potLabel, callLabel, onReturn, onOpenLab,
}: {
  exercise: HandPractice;
  street: string;
  potLabel: string;
  callLabel: string;
  onReturn: () => void;
  onOpenLab: (lab: "equity" | "what-if") => void;
}) {
  const id = useId();
  const heading = useRef<HTMLHeadingElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const [value, setValue] = useState("");
  const [grade, setGrade] = useState<HandPracticeGrade | null>(null);
  const [invalid, setInvalid] = useState(false);

  useEffect(() => {
    heading.current?.focus({ preventScroll: true });
  }, []);

  function retry() {
    setValue("");
    setGrade(null);
    setInvalid(false);
    window.requestAnimationFrame(() => input.current?.focus());
  }

  return (
    <section aria-labelledby={id} data-clarity-mask="true" className="mt-4 min-w-0 rounded-xl border border-primary/35 bg-slate-900 p-3.5 sm:p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 id={id} ref={heading} tabIndex={-1} className="font-semibold text-white outline-none focus-visible:underline focus-visible:underline-offset-4">Practice This Hand</h3>
        <span className="rounded-md border border-slate-700 px-2 py-1 text-xs capitalize text-slate-300">{street} decision</span>
      </div>
      <dl className="mt-3 grid grid-cols-2 gap-2 text-sm">
        <div className="rounded-lg bg-slate-950/80 p-2.5">
          <dt className="text-slate-400">Current pot</dt><dd className="font-semibold text-slate-100">{potLabel}</dd>
        </div>
        <div className="rounded-lg bg-slate-950/80 p-2.5">
          <dt className="text-slate-400">Amount to call</dt><dd className="font-semibold text-slate-100">{callLabel}</dd>
        </div>
      </dl>

      {grade ? (
        <div className="mt-4 rounded-xl bg-slate-950/80 p-3 text-sm leading-6 text-slate-200" role="status">
          <p>Minimum equity to call: <strong className="text-lg text-primary">{exercise.minimumEquity.toFixed(2)}%</strong></p>
          <p>{callLabel} ÷ ({potLabel} + {callLabel}) × 100 = {exercise.minimumEquity.toFixed(2)}%</p>
          <p>Your estimate: {grade.estimate.toFixed(2)}% · {grade.difference === 0
            ? "Exact match"
            : `${Math.abs(grade.difference).toFixed(2)} percentage points ${grade.difference > 0 ? "high" : "low"}`}</p>
          <p className="mt-2 text-xs text-slate-400">This is the pot-odds threshold, not your win probability or a recommendation to call.</p>
        </div>
      ) : (
        <form className="mt-4" onSubmit={(event) => {
          event.preventDefault();
          const result = gradeHandPractice(value, exercise.minimumEquity);
          setInvalid(result === null);
          if (result) setGrade(result);
          else input.current?.focus();
        }}>
          <label htmlFor={`${id}-estimate`} className="text-sm font-medium text-slate-100">What minimum equity do you need to call?</label>
          <div className="mt-2 flex flex-wrap items-stretch gap-2">
            <div className="flex min-w-0 flex-1 basis-24 items-center gap-2 rounded-lg border border-slate-600 bg-slate-950 px-3 focus-within:border-primary">
              <input
                ref={input} id={`${id}-estimate`} inputMode="decimal" autoComplete="off" maxLength={12}
                value={value} onChange={(event) => { setValue(event.target.value); setInvalid(false); }}
                aria-invalid={invalid} aria-describedby={invalid ? `${id}-error` : undefined}
                placeholder="e.g. 30" className="min-h-11 w-full min-w-0 bg-transparent text-base text-white outline-none"
              />
              <span aria-hidden="true" className="text-slate-400">%</span>
            </div>
            <Button type="submit" className="min-h-11">Check estimate</Button>
          </div>
          {invalid && <p id={`${id}-error`} role="alert" className="mt-2 text-xs text-rose-300">Enter 0 to 100, with up to two decimal places.</p>}
        </form>
      )}

      <div className="mt-3 grid grid-cols-[repeat(auto-fit,minmax(min(100%,9rem),1fr))] gap-2 [&>button]:min-w-0 [&>button]:whitespace-normal [&>button]:px-2">
        <Button type="button" variant="secondary" className="min-h-11" onClick={onReturn}>Back to replay</Button>
        {grade && <>
          <Button type="button" variant="secondary" className="min-h-11" onClick={retry}>Try again</Button>
          <Button type="button" variant="secondary" className="min-h-11" onClick={() => onOpenLab("equity")}>Open Equity Lab</Button>
          <Button type="button" variant="secondary" className="min-h-11" onClick={() => onOpenLab("what-if")}>Open What-If Lab</Button>
        </>}
      </div>
    </section>
  );
}
