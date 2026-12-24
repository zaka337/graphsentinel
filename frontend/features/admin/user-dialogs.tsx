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
import { ROLES, type User } from "@/lib/types";

export const newPassword = z.string().min(12, "Use at least 12 characters").max(128, "Use at most 128 characters");
const role = z.enum(["ADMINISTRATOR", "INVESTIGATOR", "AUDITOR"]);
const fullName = z.string().trim().min(2, "Write at least 2 characters").max(100, "Write at most 100 characters");
const createSchema = z.object({ fullName, role, email: z.email("Enter a valid e-mail address"), password: newPassword });
// When editing, e-mail and password are not on the form and must not be checked.
const editSchema = z.object({ fullName, role, email: z.string(), password: z.string() });
type Values = z.infer<typeof createSchema>;

const Buttons = ({ action, busy, onClose }: { action: string; busy: boolean; onClose: () => void }) => (
  <div className="flex justify-end gap-2">
    <Button onClick={onClose}>Cancel</Button>
    <Button type="submit" variant="primary" busy={busy}>
      {action}
    </Button>
  </div>
);

export function UserDialog({ user, onClose }: { user?: User; onClose: () => void }) {
  const form = useForm<Values>({
    resolver: zodResolver(user ? editSchema : createSchema),
    defaultValues: { fullName: user?.fullName ?? "", role: user?.role ?? "INVESTIGATOR", email: user?.email ?? "", password: "" },
  });
  const { errors } = form.formState;
  const save = useAction({
    run: (values: Values) =>
      user
        ? api<User>(`/users/${user.userId}`, { method: "PATCH", body: { fullName: values.fullName, role: values.role } })
        : api<User>("/users", { method: "POST", body: values }),
    done: (saved) => (user ? `${saved.fullName} saved` : `${saved.fullName} can now sign in`),
    then: onClose,
    quiet: true,
  });
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()} title={user ? `Change ${user.fullName}` : "Add a user"} description={user?.email}>
      <form onSubmit={form.handleSubmit((values) => save.mutate(values))} noValidate className="space-y-4">
        <FormError message={save.error ? messageOf(save.error) : null} />
        <Field label="Full name" error={errors.fullName?.message}>
          <input autoFocus autoComplete="off" className="field" {...form.register("fullName")} />
        </Field>
        {!user && (
          <Field label="E-mail" error={errors.email?.message}>
            <input type="email" autoComplete="off" className="field" {...form.register("email")} />
          </Field>
        )}
        <Field
          label="Role"
          hint="Investigators work on cases. Auditors read everything and change nothing. Administrators also manage users and rules."
          error={errors.role?.message}
        >
          <select className="field" {...form.register("role")}>
            {ROLES.map((value) => (
              <option key={value} value={value}>
                {label(value)}
              </option>
            ))}
          </select>
        </Field>
        {!user && (
          <Field label="First password" hint="12 characters or more" error={errors.password?.message}>
            <input type="password" autoComplete="new-password" className="field" {...form.register("password")} />
          </Field>
        )}
        <Buttons action={user ? "Save" : "Add user"} busy={save.isPending} onClose={onClose} />
      </form>
    </Dialog>
  );
}

export function PasswordDialog({ user, onClose }: { user: User; onClose: () => void }) {
  const form = useForm({ resolver: zodResolver(z.object({ password: newPassword })), defaultValues: { password: "" } });
  const save = useAction({
    run: (body: { password: string }) => api<User>(`/users/${user.userId}`, { method: "PATCH", body }),
    done: `New password set for ${user.fullName}`,
    then: onClose,
    quiet: true,
  });
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()} title={`New password for ${user.fullName}`} description="They are signed out everywhere.">
      <form onSubmit={form.handleSubmit((values) => save.mutate(values))} noValidate className="space-y-4">
        <FormError message={save.error ? messageOf(save.error) : null} />
        <Field label="New password" hint="12 characters or more" error={form.formState.errors.password?.message}>
          <input type="password" autoFocus autoComplete="new-password" className="field" {...form.register("password")} />
        </Field>
        <Buttons action="Set password" busy={save.isPending} onClose={onClose} />
      </form>
    </Dialog>
  );
}
