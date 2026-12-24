"use client";

import { Check, Copy } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";

const TOKENS =
  /('(?:[^'\\]|\\.)*')|(:[a-zA-Z]\w*)|\b(SELECT|FROM|WHERE|GROUP BY|ORDER BY|LIMIT|MATCH|RETURN|TRAVERSE|MAXDEPTH|STRATEGY|BREADTH_FIRST|AS|AND|OR|DESC|ASC)\b/g;

export type Token = { text: string; kind: "plain" | "text" | "parameter" | "keyword" };

export function tokens(sql: string): Token[] {
  const result: Token[] = [];
  let last = 0;
  for (const match of sql.matchAll(TOKENS)) {
    if (match.index > last) result.push({ text: sql.slice(last, match.index), kind: "plain" });
    result.push({ text: match[0], kind: match[1] ? "text" : match[2] ? "parameter" : "keyword" });
    last = match.index + match[0].length;
  }
  if (last < sql.length) result.push({ text: sql.slice(last), kind: "plain" });
  return result;
}

const STYLE = {
  plain: "text-muted",
  text: "text-ink",
  parameter: "border-b border-dashed border-faint text-ink",
  keyword: "font-medium text-ink",
};

export function Sql({ children, name }: { children: string; name: string }) {
  const toast = useToast();
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(children);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      toast.failure("The browser did not allow copying. Select the text instead.");
    }
  };
  return (
    <div className="relative">
      <pre tabIndex={0} aria-label={name} className="overflow-x-auto bg-ground py-3 pr-24 pl-4 font-mono text-[13px] leading-relaxed">
        <code>
          {tokens(children).map((token, index) => (
            <span key={index} className={STYLE[token.kind]}>
              {token.text}
            </span>
          ))}
        </code>
      </pre>
      <Button size="sm" className="absolute top-2 right-2" onClick={copy}>
        {copied ? <Check /> : <Copy />} {copied ? "Copied" : "Copy"}
      </Button>
    </div>
  );
}
