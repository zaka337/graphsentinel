import { Empty } from "@/components/ui/states";

/** Shown when someone opens a page by address that their role does not include. The server refuses the data as well. */
export function Restricted() {
  return (
    <div className="sheet">
      <Empty>Your role does not include this page. An administrator can change your role.</Empty>
    </div>
  );
}
