"use client";

import { Ellipsis, KeyRound, Pencil, Plus, UserCheck, UserX } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/dialog";
import { FilterBar, SearchFilter, SelectFilter } from "@/components/ui/filters";
import { PageHeader } from "@/components/ui/layout";
import { Menu, MenuItem } from "@/components/ui/menu";
import { Pagination } from "@/components/ui/pagination";
import { type Column, DataTable } from "@/components/ui/table";
import { useAction } from "@/hooks/use-action";
import { useFilters } from "@/hooks/use-filters";
import { usePage } from "@/hooks/use-page";
import { useRole, useSession } from "@/hooks/use-session";
import { api } from "@/lib/api";
import { formatDateTime, label, plural } from "@/lib/format";
import { ROLES, type User } from "@/lib/types";
import { Restricted } from "./restricted";
import { PasswordDialog, UserDialog } from "./user-dialogs";

export function UserList() {
  const { isAdmin } = useRole();
  return isAdmin ? <People /> : <Restricted />;
}

type Open = { kind: "create" } | { kind: "edit" | "password" | "status"; user: User } | null;

function People() {
  const { get, set, clear, active } = useFilters();
  const me = useSession().data?.userId;
  const [open, setOpen] = useState<Open>(null);
  const page = Math.max(1, Number.parseInt(get("page"), 10) || 1);
  const query = usePage<User>("/users", { search: get("search"), role: get("role"), page });
  const close = () => setOpen(null);
  const toggle = useAction({
    run: (user: User) => api<User>(`/users/${user.userId}`, { method: "PATCH", body: { isActive: !user.isActive } }),
    done: (user) => `${user.fullName} is now ${user.isActive ? "active" : "deactivated"}`,
    then: close,
  });

  const columns: Column<User>[] = [
    {
      header: "Person",
      cell: (user) => (
        <>
          <span className="font-medium">{user.fullName}</span>
          <span className="block text-xs text-faint">{user.email}</span>
        </>
      ),
    },
    { header: "Role", cell: (user) => label(user.role) },
    { header: "State", cell: (user) => <span className={user.isActive ? "text-muted" : "font-medium"}>{user.isActive ? "Active" : "Deactivated"}</span> },
    { header: "Last sign-in", cell: (user) => <span className="text-muted tabular-nums">{user.lastLogin ? formatDateTime(user.lastLogin) : "Never"}</span>, extra: true },
    {
      header: "Actions",
      right: true,
      cell: (user) =>
        user.userId === me ? (
          <span className="text-xs text-faint">You</span>
        ) : (
          <Menu
            trigger={
              <Button variant="ghost" size="sm" aria-label={`Actions for ${user.fullName}`}>
                <Ellipsis />
              </Button>
            }
          >
            <MenuItem onSelect={() => setOpen({ kind: "edit", user })}>
              <Pencil /> Change name or role
            </MenuItem>
            <MenuItem onSelect={() => setOpen({ kind: "password", user })}>
              <KeyRound /> Set new password
            </MenuItem>
            <MenuItem onSelect={() => setOpen({ kind: "status", user })}>
              {user.isActive ? <UserX /> : <UserCheck />} {user.isActive ? "Deactivate" : "Activate"}
            </MenuItem>
          </Menu>
        ),
    },
  ];

  return (
    <>
      <PageHeader
        title="Users"
        meta={query.data ? plural(query.data.total, "account") : "Loading"}
        actions={
          <Button variant="primary" onClick={() => setOpen({ kind: "create" })}>
            <Plus /> Add user
          </Button>
        }
      />
      <div className="sheet">
        <FilterBar active={active} onClear={clear}>
          <SearchFilter value={get("search")} onChange={(search) => set({ search })} placeholder="Name or e-mail" />
          <SelectFilter name="Role" value={get("role")} options={ROLES} onChange={(role) => set({ role })} />
        </FilterBar>
        <DataTable
          caption="Users"
          columns={columns}
          rows={query.data?.items}
          rowKey={(user) => user.userId}
          error={query.error}
          retry={query.refetch}
          stale={query.isPlaceholderData}
          empty="No user matches these filters."
        />
        {query.data && <Pagination {...query.data} onPage={(next) => set({ page: next > 1 ? String(next) : null })} />}
      </div>
      {open?.kind === "create" && <UserDialog onClose={close} />}
      {open?.kind === "edit" && <UserDialog user={open.user} onClose={close} />}
      {open?.kind === "password" && <PasswordDialog user={open.user} onClose={close} />}
      {open?.kind === "status" && (
        <ConfirmDialog
          open
          onOpenChange={close}
          title={open.user.isActive ? `Deactivate ${open.user.fullName}?` : `Activate ${open.user.fullName}?`}
          description={
            open.user.isActive
              ? "They are signed out at once and cannot sign in. Their cases stay assigned. You can activate them again."
              : "They can sign in again with their existing password."
          }
          action={open.user.isActive ? "Deactivate" : "Activate"}
          danger={open.user.isActive}
          busy={toggle.isPending}
          onConfirm={() => toggle.mutate(open.user)}
        />
      )}
    </>
  );
}
