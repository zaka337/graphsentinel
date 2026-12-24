"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Field, FormError } from "@/components/ui/form";
import { CasePicker } from "@/features/cases/case-picker";
import { useAction } from "@/hooks/use-action";
import { api, messageOf } from "@/lib/api";

/** Records what the graph shows in a case, with a link that opens the same view again. */
export function SaveEvidence({ draft, source, onClose }: { draft: string; source: string; onClose: () => void }) {
  const [chosen, setChosen] = useState<string | null>(null);
  const [text, setText] = useState(draft);
  const length = text.trim().length;
  const save = useAction({
    run: (caseId: string) =>
      api(`/investigations/${caseId}/evidence`, { method: "POST", body: { evidenceType: "OTHER", description: text.trim(), source } }),
    done: () => `Evidence added to ${chosen}`,
    then: onClose,
    quiet: true,
  });
  return (
    <Dialog
      open
      onOpenChange={(open) => !open && onClose()}
      title="Add this graph to an investigation"
      description="Saves the text below and a link to this view as evidence. Evidence cannot be removed."
    >
      <form
        className="space-y-4"
        onSubmit={(event) => {
          event.preventDefault();
          if (chosen) save.mutate(chosen);
        }}
      >
        <FormError message={save.error ? messageOf(save.error) : null} />
        <CasePicker chosen={chosen} onChange={setChosen} />
        <Field label="What does it show?" error={length < 5 ? "Write at least 5 characters" : length > 2000 ? "Write at most 2,000 characters" : undefined}>
          <textarea rows={5} className="field" value={text} onChange={(event) => setText(event.target.value)} />
        </Field>
        <div className="flex justify-end gap-2">
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="primary" disabled={!chosen || length < 5 || length > 2000} busy={save.isPending}>
            Add evidence
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
