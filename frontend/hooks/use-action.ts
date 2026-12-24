"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useToast } from "@/components/ui/toast";
import { messageOf } from "@/lib/api";

/** A change on the server. Afterwards every list and figure is read again, because one change can affect many. */
export function useAction<Input = void, Output = unknown>(options: {
  run: (input: Input) => Promise<Output>;
  done: string | ((output: Output) => string);
  then?: (output: Output) => void;
  /** Set when the form shows the error itself. */
  quiet?: boolean;
}) {
  const client = useQueryClient();
  const toast = useToast();
  return useMutation({
    mutationFn: options.run,
    onSuccess: async (output) => {
      toast.success(typeof options.done === "string" ? options.done : options.done(output));
      options.then?.(output);
      await client.invalidateQueries({ predicate: (query) => query.queryKey[0] !== "me" });
    },
    onError: (error) => {
      if (!options.quiet) toast.failure(messageOf(error));
    },
  });
}
