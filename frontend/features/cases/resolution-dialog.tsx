"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Field, FormError } from "@/components/ui/form";
import { messageOf } from "@/lib/api";

const schema = z.object({ text: z.string().trim().min(5, "Write at least 5 characters").max(2000, "Write at most 2,000 characters") });

/** One required text: a resolution or a note. */
export function TextDialog({
  open,
  onOpenChange,
  title,
  description,
  field,
  action,
  busy,
  error,
  onSubmit,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: string;
  field: string;
  action: string;
  busy: boolean;
  error: unknown;
  onSubmit: (text: string) => void;
}) {
  const form = useForm({ resolver: zodResolver(schema), defaultValues: { text: "" } });
  return (
    <Dialog open={open} onOpenChange={onOpenChange} title={title} description={description}>
      <form onSubmit={form.handleSubmit(({ text }) => onSubmit(text))} noValidate className="space-y-4">
        <FormError message={error ? messageOf(error) : null} />
        <Field label={field} error={form.formState.errors.text?.message}>
          <textarea rows={4} autoFocus className="field" {...form.register("text")} />
        </Field>
        <div className="flex justify-end gap-2">
          <Button onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button type="submit" variant="primary" busy={busy}>
            {action}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
