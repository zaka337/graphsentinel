import Link from "next/link";

const KIND: Record<string, string> = { C: "customers", A: "accounts", T: "transactions" };

/** Text from the risk engine. Record IDs in it never break across lines and lead to the record. */
export function RecordText({ children, links = true }: { children: string; links?: boolean }) {
  // The group in the pattern keeps the IDs in the result, at every odd position.
  return children.split(/\b([CAD]-\d{5}|T-\d{6}|\d{4}-\d{2}-\d{2})\b/).map((part, index) => {
    if (index % 2 === 0) return part;
    const kind = KIND[part.split("-")[0]];
    return kind && links ? (
      <Link key={index} href={`/${kind}/${part}`} className="link whitespace-nowrap">
        {part}
      </Link>
    ) : (
      <span key={index} className="whitespace-nowrap">
        {part}
      </span>
    );
  });
}
