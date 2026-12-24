"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useQuery } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { Controller, useForm } from "react-hook-form";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Field, FormError } from "@/components/ui/form";
import { pathTo } from "@/features/records/columns";
import { useAction } from "@/hooks/use-action";
import { useSession } from "@/hooks/use-session";
import { api, messageOf } from "@/lib/api";
import { alertName, label, plural } from "@/lib/format";
import { type AlertRow, type CaseDetail, type Investigator, RISKS } from "@/lib/types";
import { AlertPicker } from "./alert-picker";

const schema = z.object({
  title: z.string().trim().min(5, "Write at least 5 characters").max(150, "Write at most 150 characters"),
  description: z.string().trim().min(5, "Write at least 5 characters").max(2000, "Write at most 2,000 characters"),
  priority: z.enum(["LOW", "MEDIUM", "HIGH", "CRITICAL"]),
  investigatorId: z.string(),
  alertIds: z.array(z.string()).min(1, "Choose at least one alert").max(50, "Choose at most 50 alerts"),
});

export function useInvestigators() {
  return useQuery({ queryKey: ["investigators"], queryFn: () => api<Investigator[]>("/investigators") });
}

export function CreateCaseDialog({ alert, onClose }: { alert?: AlertRow; onClose: () => void }) {
  const router = useRouter();
  const email = useSession().data?.email;
  const investigators = useInvestigators().data;
  const form = useForm<z.infer<typeof schema>>({
    resolver: zodResolver(schema),
    defaultValues: {
      title: alert ? `${alertName(alert.alertType)}: ` : "",
      description: alert?.description ?? "",
      priority: alert?.severity ?? "MEDIUM",
      investigatorId: "",
      alertIds: alert ? [alert.alertId] : [],
    },
  });
  const { errors } = form.formState;
  const create = useAction({
    run: ({ investigatorId, ...values }: z.infer<typeof schema>) =>
      api<CaseDetail>("/investigations", { method: "POST", body: { ...values, investigatorId: investigatorId || null } }),
    done: (created) => `${created.caseId} opened`,
    then: (created) => {
      onClose();
      router.push(pathTo.case(created.caseId));
    },
    quiet: true,
  });

  return (
    <Dialog
      open
      onOpenChange={(open) => !open && onClose()}
      wide
      title="Open an investigation"
      description={alert ? `The alert “${alertName(alert.alertType)}” becomes the first part of the case.` : "A case starts from one or more alerts."}
    >
      <form onSubmit={form.handleSubmit((values) => create.mutate(values))} noValidate className="space-y-4">
        <FormError message={create.error ? messageOf(create.error) : null} />
        <Field label="Title" error={errors.title?.message}>
          <input autoFocus className="field" {...form.register("title")} />
        </Field>
        <Field label="What should be examined?" error={errors.description?.message}>
          <textarea rows={3} className="field" {...form.register("description")} />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Priority" error={errors.priority?.message}>
            <select className="field" {...form.register("priority")}>
              {RISKS.map((risk) => (
                <option key={risk} value={risk}>
                  {label(risk)}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Investigator" error={errors.investigatorId?.message}>
            <select className="field" {...form.register("investigatorId")}>
              <option value="">Assign later</option>
              {investigators?.map((person) => (
                <option key={person.investigatorId} value={person.investigatorId}>
                  {person.name}
                  {person.email === email ? " (you)" : ""}, {plural(person.openCases, "open case")}
                </option>
              ))}
            </select>
          </Field>
        </div>
        {!alert && (
          <Controller
            control={form.control}
            name="alertIds"
            render={({ field }) => (
              <div>
                <AlertPicker chosen={field.value} onChange={field.onChange} />
                {errors.alertIds && (
                  <p role="alert" className="mt-1 text-xs text-critical">
                    {errors.alertIds.message}
                  </p>
                )}
              </div>
            )}
          />
        )}
        <div className="flex justify-end gap-2">
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="primary" busy={create.isPending}>
            Open investigation
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
