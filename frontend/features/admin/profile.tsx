"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Field, FormError } from "@/components/ui/form";
import { Facts, PageHeader, Panel } from "@/components/ui/layout";
import { useToast } from "@/components/ui/toast";
import { useSession } from "@/hooks/use-session";
import { api, messageOf } from "@/lib/api";
import { formatDate, formatDateTime, label } from "@/lib/format";
import { newPassword } from "./user-dialogs";

const schema = z
  .object({ currentPassword: z.string().min(1, "Enter your current password"), newPassword, repeated: z.string() })
  .refine((values) => values.newPassword === values.repeated, { path: ["repeated"], message: "The two passwords differ" });

export function Profile() {
  const user = useSession().data;
  const router = useRouter();
  const client = useQueryClient();
  const toast = useToast();
  const form = useForm({ resolver: zodResolver(schema), defaultValues: { currentPassword: "", newPassword: "", repeated: "" } });
  const { errors } = form.formState;
  const change = useMutation({
    mutationFn: ({ currentPassword, newPassword }: z.infer<typeof schema>) =>
      api("/auth/password", { method: "POST", body: { currentPassword, newPassword } }),
    onSuccess: () => {
      toast.success("Password changed. Sign in with the new one.");
      client.clear();
      client.setQueryData(["me"], null);
      router.replace("/login");
    },
  });
  if (!user) return null;
  return (
    <>
      <PageHeader title="Your profile" />
      <div className="grid max-w-4xl items-start gap-4 md:grid-cols-2">
        <Panel title="Account">
          <Facts
            items={[
              ["Name", user.fullName],
              ["E-mail", user.email],
              ["Role", label(user.role)],
              ["Member since", formatDate(user.createdAt)],
              ["Last sign-in", formatDateTime(user.lastLogin)],
            ]}
          />
        </Panel>
        <Panel title="Change password">
          <form onSubmit={form.handleSubmit((values) => change.mutate(values))} noValidate className="space-y-4 px-4 py-4">
            <FormError message={change.error ? messageOf(change.error) : null} />
            <input type="hidden" name="username" autoComplete="username" value={user.email} readOnly />
            <Field label="Current password" error={errors.currentPassword?.message}>
              <input type="password" autoComplete="current-password" className="field" {...form.register("currentPassword")} />
            </Field>
            <Field label="New password" hint="12 characters or more" error={errors.newPassword?.message}>
              <input type="password" autoComplete="new-password" className="field" {...form.register("newPassword")} />
            </Field>
            <Field label="New password again" error={errors.repeated?.message}>
              <input type="password" autoComplete="new-password" className="field" {...form.register("repeated")} />
            </Field>
            <p className="text-xs text-faint">You will be signed out on every device.</p>
            <Button type="submit" variant="primary" busy={change.isPending}>
              Change password
            </Button>
          </form>
        </Panel>
      </div>
    </>
  );
}
