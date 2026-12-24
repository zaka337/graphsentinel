"use client";

import { Search, SlidersHorizontal } from "lucide-react";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { useDebounced } from "@/hooks/use-debounced";
import { label } from "@/lib/format";
import { cn } from "@/lib/utils";
import { Button } from "./button";

/** Where there is little room, on a phone or beside an open record, only the search shows until more is asked for. */
export function FilterBar({ children, active, onClear }: { children: ReactNode; active: boolean; onClear: () => void }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="@container border-b">
      <div role="search" className={cn("flex flex-wrap items-end gap-3 px-4 pb-3", !open && "@max-2xl:[&>label:not(:first-child)]:hidden")}>
        {children}
        <Button className="@2xl:hidden" aria-expanded={open} onClick={() => setOpen(!open)}>
          <SlidersHorizontal /> {open ? "Fewer filters" : "More filters"}
        </Button>
        {active && (
          <Button variant="ghost" onClick={onClear}>
            Clear filters
          </Button>
        )}
      </div>
    </div>
  );
}

export function SearchFilter({ value, onChange, placeholder }: { value: string; onChange: (v: string) => void; placeholder: string }) {
  const [text, setText] = useState(value);
  const settled = useDebounced(text);
  const sent = useRef(value);
  useEffect(() => {
    if (settled !== sent.current) {
      sent.current = settled;
      onChange(settled);
    }
  }, [settled, onChange]);
  // The address changed from outside, for example with "back" or "Clear filters".
  useEffect(() => {
    if (value !== sent.current) {
      sent.current = value;
      setText(value);
    }
  }, [value]);

  return (
    <label className="relative min-w-48 grow sm:max-w-80">
      <span className="label mb-1 block">Search</span>
      <Search className="absolute bottom-2.5 left-2.5 size-4 text-faint" aria-hidden />
      <input
        type="search"
        className="field pl-8"
        value={text}
        maxLength={100}
        placeholder={placeholder}
        onChange={(event) => setText(event.target.value)}
      />
    </label>
  );
}

export function SelectFilter({
  name,
  value,
  options,
  onChange,
  all = "All",
}: {
  name: string;
  value: string;
  options: (string | [value: string, text: string])[];
  onChange: (value: string) => void;
  all?: string | null;
}) {
  return (
    <label className="block">
      <span className="label mb-1 block">{name}</span>
      <select className="field w-auto min-w-28 pr-7" value={value} onChange={(event) => onChange(event.target.value)}>
        {all !== null && <option value="">{all}</option>}
        {options.map((option) => {
          const [key, text] = Array.isArray(option) ? option : [option, label(option)];
          return (
            <option key={key} value={key}>
              {text}
            </option>
          );
        })}
      </select>
    </label>
  );
}

/** Applied when the field is left or Enter is pressed, not with every digit. */
export function InputFilter({
  name,
  type,
  value,
  onChange,
}: {
  name: string;
  type: "number" | "date" | "text";
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <label className="block">
      <span className="label mb-1 block">{name}</span>
      <input
        key={value}
        type={type}
        min={type === "number" ? 0 : undefined}
        step={type === "number" ? "any" : undefined}
        defaultValue={value}
        className={`field ${type === "number" ? "w-28" : "w-40"}`}
        onBlur={(event) => event.target.value !== value && event.target.validity.valid && onChange(event.target.value)}
        onKeyDown={(event) => event.key === "Enter" && event.currentTarget.blur()}
      />
    </label>
  );
}
