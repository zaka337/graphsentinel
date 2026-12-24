"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/form";
import { useAction } from "@/hooks/use-action";
import { api } from "@/lib/api";

const schema = z.object({ text: z.string().trim().min(5, "Write at least 5 characters").max(2000, "Write at most 2,000 characters") });

export function NoteForm({ caseId }: { caseId: string }) {
  const form = useForm({ resolver: zodResolver(schema), defaultValues: { text: "" } });
  const add = useAction({
    run: (body: { text: string }) => api(`/investigations/${caseId}/notes`, { method: "POST", body }),
    done: "Note added",
    then: () => form.reset(),
  });
  return (
    <form onSubmit={form.handleSubmit((values) => add.mutate(values))} noValidate className="space-y-2 border-b px-4 py-3">
      <Field label="Add a note" error={form.formState.errors.text?.message}>
        <textarea rows={2} className="field" placeholder="What did you find or decide?" {...form.register("text")} />
      </Field>
      <Button type="submit" size="sm" busy={add.isPending}>
        Add note
      </Button>
    </form>
  );
}
