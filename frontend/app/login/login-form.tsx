"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { Logo } from "@/components/shell/logo";
import { Button } from "@/components/ui/button";
import { Field, FormError } from "@/components/ui/form";
import { useSession } from "@/hooks/use-session";
import { api, messageOf } from "@/lib/api";
import { safePath } from "@/lib/safe-path";
import type { User } from "@/lib/types";

const schema = z.object({
  email: z.email("Enter your e-mail address"),
  password: z.string().min(1, "Enter your password"),
});

/** Read when needed: the form can then be part of the first HTML the server sends. */
const target = () => safePath(new URLSearchParams(window.location.search).get("next"));

export function LoginForm() {
  const router = useRouter();
  const client = useQueryClient();
  const session = useSession();
  const [failure, setFailure] = useState<string | null>(null);
  const form = useForm({ resolver: zodResolver(schema), defaultValues: { email: "", password: "" } });
  const { errors, isSubmitting } = form.formState;

  useEffect(() => {
    if (session.data) router.replace(target());
  }, [session.data, router]);

  const submit = form.handleSubmit(async (values) => {
    setFailure(null);
    try {
      const user = await api<User>("/auth/login", { method: "POST", body: values });
      client.clear();
      client.setQueryData(["me"], user);
      router.replace(target());
    } catch (error) {
      setFailure(messageOf(error));
      form.resetField("password");
      form.setFocus("password");
    }
  });

  return (
    <div className="w-full max-w-sm">
      <Logo />
      <h1 className="mt-10 text-2xl font-semibold tracking-tight">Sign in</h1>
      <p className="mt-1 text-muted">Accounts are created by an administrator.</p>
      <form onSubmit={submit} noValidate method="post" className="mt-6 space-y-4">
        <FormError message={failure} />
        <Field label="E-mail" error={errors.email?.message}>
          <input type="email" autoComplete="username" autoFocus className="field" {...form.register("email")} />
        </Field>
        <Field label="Password" error={errors.password?.message}>
          <input type="password" autoComplete="current-password" className="field" {...form.register("password")} />
        </Field>
        <Button type="submit" variant="primary" busy={isSubmitting} className="w-full">
          Sign in
        </Button>
      </form>
      <p className="mt-10 border-t pt-4 text-xs text-faint">
        University project. All people, accounts and transactions are invented.
      </p>
    </div>
  );
}
