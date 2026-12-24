"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { FormError } from "@/components/ui/form";
import { useAction } from "@/hooks/use-action";
import { api, messageOf } from "@/lib/api";
import type { CaseDetail } from "@/lib/types";
import { CasePicker } from "./case-picker";

/** Adds an alert to a case that is still being worked on. */
export function LinkAlertDialog({ alertId, onClose }: { alertId: string; onClose: () => void }) {
  const [chosen, setChosen] = useState<string | null>(null);
  const link = useAction({
    run: (caseId: string) => api<CaseDetail>(`/investigations/${caseId}/alerts`, { method: "POST", body: { alertIds: [alertId] } }),
    done: (updated) => `Alert linked to ${updated.caseId}`,
    then: onClose,
    quiet: true,
  });
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()} title="Link to an investigation" description="Only cases that are still open can take new alerts.">
      <div className="space-y-4">
        <FormError message={link.error ? messageOf(link.error) : null} />
        <CasePicker chosen={chosen} onChange={setChosen} />
        <div className="flex justify-end gap-2">
          <Button onClick={onClose}>Cancel</Button>
          <Button variant="primary" disabled={!chosen} busy={link.isPending} onClick={() => chosen && link.mutate(chosen)}>
            Link alert
          </Button>
        </div>
      </div>
    </Dialog>
  );
}
