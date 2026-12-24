"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ChevronDown, LogOut, Menu as MenuIcon, Moon, Sun, UserRound } from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import { Dialog } from "radix-ui";
import { type ReactNode, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Menu, MenuItem } from "@/components/ui/menu";
import { Failed, Loading } from "@/components/ui/states";
import { useToast } from "@/components/ui/toast";
import { useSession } from "@/hooks/use-session";
import { api, ApiError, messageOf } from "@/lib/api";
import { label } from "@/lib/format";
import type { User } from "@/lib/types";
import { cn } from "@/lib/utils";
import { Breadcrumbs } from "./breadcrumbs";
import { Logo } from "./logo";
import { Notifications } from "./notifications";
import { SearchPalette } from "./search";
import { Sidebar } from "./sidebar";

/** The frame around every page. It waits for the session, so no page is shown to a signed-out visitor. */
export function Shell({ children }: { children: ReactNode }) {
  const session = useSession();
  const router = useRouter();
  const signedOut = session.data === null;
  useEffect(() => {
    if (!signedOut) return;
    const here = window.location.pathname + window.location.search;
    router.replace(here === "/" ? "/login" : `/login?next=${encodeURIComponent(here)}`);
  }, [signedOut, router]);

  if (session.data) return <Workspace user={session.data}>{children}</Workspace>;
  return (
    <main className="mx-auto max-w-sm px-6 py-24">
      <Logo />
      <div className="panel mt-6">
        {session.error ? <Failed error={session.error} retry={session.refetch} /> : <Loading rows={3} />}
      </div>
    </main>
  );
}

function Workspace({ user, children }: { user: User; children: ReactNode }) {
  const path = usePathname();
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem("menu") === "collapsed");
  const [drawer, setDrawer] = useState(false);
  const hide = (hidden: boolean) => {
    localStorage.setItem("menu", hidden ? "collapsed" : "open");
    setCollapsed(hidden);
  };

  return (
    <div className="flex min-h-dvh">
      <a href="#content" className="sr-only z-50 bg-accent-fill px-3 py-2 text-white focus:not-sr-only focus:fixed focus:top-2 focus:left-2">
        Skip to content
      </a>
      <aside
        className={cn(
          "sticky top-0 h-dvh w-48 shrink-0 bg-rail max-lg:hidden",
          collapsed && "hidden",
        )}
      >
        <Sidebar role={user.role} onHide={() => hide(true)} />
      </aside>
      <div className="flex min-w-0 grow flex-col">
        <header className="topbar sticky top-0 z-30 flex h-12 items-center gap-3 border-b bg-panel px-4 sm:px-6">
          <Dialog.Root open={drawer} onOpenChange={setDrawer}>
            <Dialog.Trigger asChild>
              <Button variant="ghost" size="icon" className={cn("-ml-2", !collapsed && "lg:hidden")} aria-label="Open menu">
                <MenuIcon />
              </Button>
            </Dialog.Trigger>
            <Dialog.Portal>
              <Dialog.Overlay className="fixed inset-0 z-40 bg-black/60" />
              <Dialog.Content aria-describedby={undefined} className="fixed inset-y-0 left-0 z-50 w-64 bg-rail">
                <Dialog.Title className="sr-only">Menu</Dialog.Title>
                <Sidebar
                  role={user.role}
                  onNavigate={() => setDrawer(false)}
                  onKeep={
                    collapsed
                      ? () => {
                          hide(false);
                          setDrawer(false);
                        }
                      : undefined
                  }
                />
              </Dialog.Content>
            </Dialog.Portal>
          </Dialog.Root>
          <div className="min-w-0 grow">
            <SearchPalette role={user.role} />
          </div>
          <span className="text-xs whitespace-nowrap text-faint max-md:hidden">All times in UTC</span>
          <Notifications />
          <ProfileMenu user={user} />
        </header>
        <main id="content" tabIndex={-1} key={path} className="mx-auto w-full max-w-[100rem] grow px-4 py-6 outline-none sm:px-8">
          <Breadcrumbs />
          {children}
        </main>
      </div>
    </div>
  );
}

function ProfileMenu({ user }: { user: User }) {
  const router = useRouter();
  const client = useQueryClient();
  const toast = useToast();
  const [light, setLight] = useState(() => document.documentElement.dataset.theme !== "dark");
  const logout = useMutation({
    mutationFn: () => api("/auth/logout", { method: "POST" }),
    onSuccess: () => leave(),
    // An ended session is what the user wanted; anything else must be visible.
    onError: (error) => (error instanceof ApiError && error.status === 401 ? leave() : toast.failure(messageOf(error))),
  });
  const leave = () => {
    client.clear();
    client.setQueryData(["me"], null);
    router.replace("/login");
  };
  const switchTheme = () => {
    const next = !light;
    setLight(next);
    localStorage.setItem("theme", next ? "light" : "dark");
    if (next) delete document.documentElement.dataset.theme;
    else document.documentElement.dataset.theme = "dark";
  };

  return (
    <Menu
      trigger={
        <Button variant="ghost" className="px-2 text-left">
          <span className="leading-tight max-sm:hidden">
            <span className="block text-ink">
              <span className="sr-only">Account of </span>
              {user.fullName}
            </span>
            <span className="block text-xs font-normal text-faint">{label(user.role)}</span>
          </span>
          <span className="sr-only sm:hidden">Account of {user.fullName}</span>
          <UserRound className="sm:hidden" />
          <ChevronDown />
        </Button>
      }
    >
      <MenuItem onSelect={() => router.push("/profile")}>
        <UserRound /> Your profile
      </MenuItem>
      <MenuItem onSelect={switchTheme}>
        {light ? <Moon /> : <Sun />} {light ? "Dark theme" : "Light theme"}
      </MenuItem>
      <MenuItem onSelect={() => logout.mutate()}>
        <LogOut /> Sign out
      </MenuItem>
    </Menu>
  );
}
