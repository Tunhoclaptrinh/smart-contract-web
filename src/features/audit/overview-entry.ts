import { ApiError } from "@scw/api-client";
import { ACCESS_TOKEN_KEY, platform } from "@/shared/api/platform";
import type { User } from "@/shared/api/types";
import {
  actionCodes as actionsEn,
  tv6 as auditEn,
} from "@/locales/en/audit.json";
import {
  actionCodes as actionsVi,
  tv6 as auditVi,
} from "@/locales/vi/audit.json";
import {
  languages as languagesEn,
  nav as navEn,
  topbar as topbarEn,
} from "@/locales/en/common.json";
import {
  languages as languagesVi,
  nav as navVi,
  topbar as topbarVi,
} from "@/locales/vi/common.json";
import { auditApi } from "./api";
import styles from "./OverviewEntry.module.css";

function element<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  text?: string,
  className?: string,
) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (className) node.className = className;
  return node;
}

function link(path: string, label: string, className?: string) {
  const anchor = element("a", label, className);
  anchor.href = path;
  return anchor;
}

/** Keep the full workspace available for other roles, expired sessions and route navigation. */
export async function openAuditOverview(): Promise<boolean> {
  const root = document.getElementById("root");
  if (!root) return false;
  const load = () =>
    Promise.all([auditApi.overview(), auditApi.list(1, undefined, 30)]);
  const result = await Promise.all([
    platform.get<User>("/auth/me"),
    load(),
  ]).catch(() => null);
  if (!result) return false;
  const [user, data] = result;
  if (
    user.role !== "AUDITOR" ||
    !user.permissions.includes("audit-entries:read") ||
    data[0].auditEntries === null
  )
    return false;

  const language = (
    localStorage.getItem("scw.language") ?? navigator.language
  ).startsWith("vi")
    ? "vi"
    : "en";

  const audit = language === "vi" ? auditVi : auditEn;
  const nav = language === "vi" ? navVi : navEn;
  const topbar = language === "vi" ? topbarVi : topbarEn;
  const languages = language === "vi" ? languagesVi : languagesEn;
  const t = {
    page: audit.overview,
    journal: audit.entries,
    recent: audit.workspace.recent,
    unread: audit.unread,
    notifications: audit.notifications,
    empty: audit.workspace.noRecent,
    refresh: audit.refresh,
    actions: audit.workspace.actions,
    integrity: audit.integrity,
    verifyHint: audit.workspace.verifyHint,
    noticesHint: audit.workspace.notificationsHint,
    journalLink: audit.workspace.openJournal,
    account: topbar.account,
    menu: topbar.openMenu,
    home: nav.home,
    exceptions: nav.exceptions,
    guide: nav.guide,
    error: audit.error,
  };
  const codes: Record<string, string> =
    language === "vi" ? actionsVi : actionsEn;
  const auditActions: Record<string, string> = audit.actions;
  const events: Record<string, string> = audit.eventNames;
  const number = new Intl.NumberFormat(language === "vi" ? "vi-VN" : "en-GB");
  const time = new Intl.DateTimeFormat(language === "vi" ? "vi-VN" : "en-GB", {
    dateStyle: "short",
    timeStyle: "short",
    timeZone: "Asia/Ho_Chi_Minh",
  });
  document.documentElement.lang = language;
  document.title = `${t.page} · Smart Contract Workflow`;
  const applyTheme = () => {
    document.documentElement.dataset.theme =
      localStorage.getItem("scw.theme") === "dark" ? "dark" : "light";
  };
  applyTheme();

  const shell = element("div", undefined, styles.shell);
  const header = element("header", undefined, styles.header);
  const menu = element("details", undefined, styles.menu);
  const menuButton = element("summary", "☰", styles.control);
  menuButton.setAttribute("aria-label", t.menu);
  const links = element("nav", undefined, styles.menuLinks);
  links.setAttribute("aria-label", t.menu);
  links.append(link("/home", t.home), link("/audit/entries", t.journal));
  if (user.permissions.includes("audit-entries:verify"))
    links.append(link("/integrity", t.integrity));
  if (user.permissions.includes("exceptions:read"))
    links.append(link("/exceptions", t.exceptions));
  links.append(
    link("/guide", t.guide),
    link("/audit/overview?workspace=full", "Smart Contract Workflow"),
  );
  menu.append(menuButton, links);
  const brand = link("/home", "", styles.brand);
  const logo = element("img");
  logo.src = "/favicon.svg";
  logo.alt = "Smart Contract Workflow";
  logo.width = 36;
  logo.height = 36;
  brand.append(logo);
  const controls = element("div", undefined, styles.controls);
  const locale = element(
    "button",
    language === "en" ? "VI" : "EN",
    styles.control,
  );
  locale.type = "button";
  locale.setAttribute(
    "aria-label",
    language === "en" ? languages.vi : languages.en,
  );
  locale.onclick = () => {
    localStorage.setItem("scw.language", language === "vi" ? "en" : "vi");
    location.reload();
  };
  const theme = element("button", "☾", styles.control);
  theme.type = "button";
  const labelTheme = () =>
    theme.setAttribute(
      "aria-label",
      document.documentElement.dataset.theme === "dark"
        ? topbar.themeLight
        : topbar.themeDark,
    );
  labelTheme();
  theme.onclick = () => {
    localStorage.setItem(
      "scw.theme",
      document.documentElement.dataset.theme === "dark" ? "light" : "dark",
    );
    applyTheme();
    labelTheme();
  };
  const account = link(
    "/account",
    user.displayName
      .trim()
      .split(/\s+/)
      .slice(-2)
      .map((part) => part[0])
      .join(""),
    styles.avatar,
  );
  account.setAttribute("aria-label", t.account);
  controls.append(
    locale,
    theme,
    link("/audit/notifications", "🔔", styles.control),
    account,
  );
  controls.children[2].setAttribute("aria-label", t.notifications);
  header.append(menu, brand, controls);

  const main = element("main", undefined, styles.main);
  const titleBar = element("div", undefined, styles.titleBar);
  const refresh = element("button", t.refresh, styles.control);
  refresh.type = "button";
  titleBar.append(element("h1", t.page), refresh);
  const error = element("p", t.error, styles.error);
  error.setAttribute("role", "alert");
  error.hidden = true;
  const counters = element("section", undefined, styles.metrics);
  counters.setAttribute("aria-label", t.page);
  const workspace = element("div", undefined, styles.workspace);
  const recent = element("section", undefined, styles.card);
  const cardTitle = element("div", undefined, styles.cardTitle);
  cardTitle.append(
    element("h2", t.recent),
    link("/audit/entries", `${t.journalLink} →`),
  );
  const list = element("ul", undefined, styles.entries);
  list.dataset.testid = "audit-overview-recent";
  const empty = element("p", t.empty, styles.empty);
  recent.append(cardTitle, list, empty);
  const actions = element("section", undefined, styles.card);
  actions.append(element("h2", t.actions, styles.cardTitle));
  for (const [path, label, hint] of [
    ...(user.permissions.includes("audit-entries:verify")
      ? [["/integrity", t.integrity, t.verifyHint]]
      : []),
    ["/audit/notifications", t.notifications, t.noticesHint],
  ]) {
    const item = link(path, label, styles.action);
    item.append(element("small", hint));
    actions.append(item);
  }
  workspace.append(recent, actions);
  main.append(titleBar, error, counters, workspace);
  shell.append(header, main);

  function render([overview, journal]: Awaited<ReturnType<typeof load>>) {
    counters.replaceChildren(
      ...[
        [t.journal, "/audit/entries", overview.auditEntries],
        [t.unread, "/audit/notifications", overview.unreadNotifications],
      ].map(([label, path, value]) => {
        const tile = link(String(path), String(label), styles.tile);
        tile.append(element("strong", number.format(Number(value ?? 0))));
        return tile;
      }),
    );
    const entries = journal.items
      .filter(({ action }) => action !== "SYSTEM_WRITE")
      .slice(0, 5);
    list.replaceChildren(
      ...entries.map((entry) => {
        const row = element("li", undefined, styles.entry);
        const icon = element("span", "↺", styles.icon);
        icon.setAttribute("aria-hidden", "true");
        const content = element("div");
        const title =
          auditActions[entry.action] ??
          codes[entry.action] ??
          events[entry.action.replaceAll(".", "_")] ??
          entry.action;
        const meta = element("div", undefined, styles.meta);
        const timestamp = element(
          "time",
          time.format(new Date(entry.createdAt)),
        );
        timestamp.dateTime = entry.createdAt;
        meta.append(
          element("span", entry.eventSource ?? entry.source),
          timestamp,
        );
        content.append(
          element("strong", title),
          element("small", `${entry.resource} · ${entry.recordId}`),
          meta,
        );
        row.append(icon, content);
        return row;
      }),
    );
    empty.hidden = entries.length > 0;
  }
  render(data);
  root.replaceChildren(shell);
  refresh.onclick = async () => {
    refresh.disabled = true;
    error.hidden = true;
    try {
      render(await load());
    } catch (failure) {
      if (failure instanceof ApiError && failure.status === 403) {
        location.replace("/audit/overview?workspace=full");
      }
      error.hidden = false;
    } finally {
      refresh.disabled = false;
    }
  };
  window.addEventListener("scw:unauthorized", () => location.reload());
  window.addEventListener("storage", (event) => {
    if (event.key === ACCESS_TOKEN_KEY && !event.newValue) location.reload();
    if (event.key === "scw.theme") applyTheme();
  });
  return true;
}
