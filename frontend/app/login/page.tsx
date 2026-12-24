import type { Metadata } from "next";
import { MoneyTrail } from "@/components/ui/money-trail";
import type { Move } from "@/lib/trail";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Sign in" };

/** The demo case of the project. */
const RING: Move[] = [
  ["DEMO-A1", "DEMO-A2", 9500, "14:05"],
  ["DEMO-A2", "DEMO-A3", 9400, "14:21"],
  ["DEMO-A3", "DEMO-A1", 9300, "14:38"],
].map(([from, to, amount, time]) => ({
  transactionId: `${from}-${to}`,
  senderAccount: String(from),
  receiverAccount: String(to),
  merchantName: null,
  amount: Number(amount),
  currency: "USD",
  timestamp: `2024-03-10T${time}:00Z`,
}));

export default function LoginPage() {
  return (
    <main className="grid min-h-dvh lg:grid-cols-[minmax(24rem,32rem)_1fr]">
      <div className="flex flex-col justify-center px-6 py-12 sm:px-14">
        <LoginForm />
      </div>
      <div className="hidden bg-rail p-6 lg:flex">
        <figure className="flex grow flex-col justify-center bg-panel px-12 py-10 xl:px-20">
          <figcaption className="mb-10 max-w-xl text-3xl leading-tight font-bold tracking-tight text-balance">
            Three ordinary transfers. Drawn as a trail, the money comes back after 33 minutes.
          </figcaption>
          <MoneyTrail moves={RING} />
        </figure>
      </div>
    </main>
  );
}
