"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Field, FormError } from "@/components/ui/form";
import { useAction } from "@/hooks/use-action";
import { api, messageOf } from "@/lib/api";
import { label } from "@/lib/format";

const TYPES = ["DOCUMENT", "STATEMENT", "TRANSACTION_RECORD", "DEVICE_LOG", "ACCESS_LOG", "OTHER"] as const;
const schema = z.object({
  evidenceType: z.enum(TYPES),
  description: z.string().trim().min(5, "Write at least 5 characters").max(2000, "Write at most 2,000 characters"),
  source: z.string().trim().min(2, "Say where it comes from").max(200, "Write at most 200 characters"),
});

export function EvidenceDialog({ caseId, onClose }: { caseId: string; onClose: () => void }) {
  const form = useForm<z.infer<typeof schema>>({
    resolver: zodResolver(schema),
    defaultValues: { evidenceType: "DOCUMENT", description: "", source: "" },
  });
  const { errors } = form.formState;
  const add = useAction({
    run: (body: z.infer<typeof schema>) => api(`/investigations/${caseId}/evidence`, { method: "POST", body }),
    done: "Evidence added",
    then: onClose,
    quiet: true,
  });
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()} title="Add evidence" description="Evidence stays with the case and cannot be removed.">
      <form onSubmit={form.handleSubmit((values) => add.mutate(values))} noValidate className="space-y-4">
        <FormError message={add.error ? messageOf(add.error) : null} />
        <Field label="Kind" error={errors.evidenceType?.message}>
          <select className="field" {...form.register("evidenceType")}>
            {TYPES.map((type) => (
              <option key={type} value={type}>
                {label(type)}
              </option>
            ))}
          </select>
        </Field>
        <Field label="What does it show?" error={errors.description?.message}>
          <textarea rows={3} className="field" {...form.register("description")} />
        </Field>
        <Field label="Source" hint="For example a branch, a person or a system" error={errors.source?.message}>
          <input className="field" {...form.register("source")} />
        </Field>
        <div className="flex justify-end gap-2">
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="primary" busy={add.isPending}>
            Add evidence
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
