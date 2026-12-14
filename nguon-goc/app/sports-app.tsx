"use client";
import { useCallback, useEffect, useState, useRef } from "react";
import {
  House,
  Layers,
  CalendarDays,
  ShoppingBag,
  UserRound,
  Trophy,
  Gift,
  Sun,
  Moon,
  Menu,
  X,
  Bell,
  BookOpen,
  Users,
  Flag,
  ListChecks,
  Backpack,
  Check,
  LockKeyhole,
  Coins,
} from "lucide-react";
import { StandLauncher, StandRoot } from "./ui/stand";
import { Portrait } from "./ui/avatar";
import { ReleasePopup, Updates } from "./ui/packs";
import { release } from "../lib/pack";
import { fanTitle } from "../lib/goods";
import type { Account } from "../lib/account";
import {
  Context,
  Wallet,
  paths,
  address,
  type Page,
  LinkTo,
  Login,
  Modal,
  getJson,
  cardOf,
} from "./ui/context";
import { Album, Home, Journey, CardDetail, News } from "./ui/collection";
import { Profile, Tasks, Store, GiftDesk } from "./ui/member";
import { Squad } from "./ui/squad";
import { Community, Ranking } from "./ui/social";
import { Studio } from "./ui/fan/studio";
import { Matches } from "./ui/matches";
const primary = [
  ["home", "Trang chủ", House],
  ["album", "Thẻ của tôi", Layers],
  ["matches", "Cảm. bóng", CalendarDays],
  ["shop", "Cửa hàng", ShoppingBag],
  ["profile", "Cá nhân", UserRound],
] as const;
const extras = [
  ["bag", "Túi đồ", Backpack],
  ["studio", "Fan Room", House],
  ["journey", "Hành trình CLB", BookOpen],
  ["tasks", "Nhiệm vụ", ListChecks],
  ["squad", "Đội hình", Flag],
  ["gift", "Nhập mã", Gift],

  ["rank", "Xếp hạng", Trophy],
  ["community", "Cộng đồng", Users],
  ["news", "Sự kiện", Bell],
  ["updates", "Lịch sử cập nhật", BookOpen],
] as const;
const pageAt = (path: string) =>
  Object.entries(paths).find(
    ([, v]) => v === (path.replace(/\/$/, "") || "/"),
  )?.[0] as Page | undefined;
const views = {
  home: Home,
  studio: Studio,
  album: Album,
  matches: Matches,
  shop: Store,
  profile: Profile,
  tasks: Tasks,
  gift: GiftDesk,
  rank: Ranking,
  squad: Squad,
  journey: Journey,
  bag: () => <Store inventory />,
  community: Community,
  news: News,
  updates: Updates,
};
export default function SportsApp({
  initial = "home",
  initialSearch = "",
}: {
  initial?: Page;
  initialSearch?: string;
}) {
  const [page, setPage] = useState<Page>(initial),
    [search, setSearch] = useState(initialSearch),
    [account, setAccount] = useState<Account | null>(null),
    [loading, setLoading] = useState(true),
    [offline, setOffline] = useState(false),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState(""),
    [auth, setAuth] = useState(false),
    [menu, setMenu] = useState(false),
    [detail, setDetail] = useState(""),
    [dark, setDark] = useState(false);
  const [releaseOpen, announce] = useState(false);
  const announcementKey = "cam-update-" + release.version;
  useEffect(() => {
    try {
      if (
        localStorage.getItem(announcementKey) !== "seen" &&
        initial !== "updates"
      )
        announce(true);
    } catch {
      if (initial !== "updates") announce(true);
    }
  }, [announcementKey, initial]);
  function dismiss() {
    announce(false);
    try {
      localStorage.setItem(announcementKey, "seen");
    } catch {}
  }
  const locked = useRef(false),
    seq = useRef(0),
    authRef = useRef<Account | null>(null);
  const reload = useCallback(async () => {
    const id = ++seq.current;
    try {
      const result = await getJson<{ account: Account | null }>("/api/cam");
      if (id === seq.current) {
        setAccount(result.account);
        authRef.current = result.account;
        setOffline(false);
      }
    } catch {
      if (id === seq.current) setOffline(true);
    } finally {
      if (id === seq.current) setLoading(false);
    }
  }, []);
  useEffect(() => {
    const sync = () => {
      setPage(pageAt(location.pathname) ?? initial);
      setSearch(location.search);
      setDetail("");
      setMenu(false);
    };
    sync();
    window.addEventListener("popstate", sync);
    try {
      setDark(localStorage.getItem("cam-theme") === "dark");
    } catch {}
    void reload();
    const onFocus = () => {
      if (!locked.current) void reload();
    };
    window.addEventListener("focus", onFocus);
    const tick = setInterval(() => {
      if (document.visibilityState === "visible" && authRef.current) {
        const today = new Date(Date.now() + 7 * 3600000)
          .toISOString()
          .slice(0, 10);
        const activeHold =
          authRef.current.held > 0 && pageAt(location.pathname) !== "shop";
        if ((today !== authRef.current.day || activeHold) && !locked.current)
          void reload();
      }
    }, 15000);
    return () => {
      window.removeEventListener("popstate", sync);
      window.removeEventListener("focus", onFocus);
      clearInterval(tick);
    };
  }, [initial, reload]);
  useEffect(() => {
    document.documentElement.dataset.theme = dark ? "dark" : "light";
  }, [dark]);
  useEffect(() => {
    if (!message) return;
    const t = setTimeout(() => setMessage(""), 4300);
    return () => clearTimeout(t);
  }, [message]);
  function go(p: Page, args?: Record<string, string>) {
    const href = address(p, args);
    if (location.pathname + location.search !== href)
      history.pushState(null, "", href);
    setMessage("");
    setPage(p);
    setSearch(location.search);
    setMenu(false);
    setAuth(false);
    setDetail("");
    window.scrollTo({ top: 0, behavior: "instant" });
    document.getElementById("main")?.focus({ preventScroll: true });
  }
  function requireUser() {
    if (authRef.current) return true;
    if (loading || offline) {
      setMessage(
        loading
          ? "Đang tải thông tin tài khoản."
          : "Chưa tải được tài khoản. Hãy thử kết nối lại.",
      );
      return false;
    }
    setAuth(true);
    return false;
  }
  async function act(body: Record<string, unknown>, quiet = false) {
    if (!requireUser() || locked.current) return false;
    locked.current = true;
    setBusy(true);
    ++seq.current;
    try {
      const r = await fetch("/api/cam", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        }),
        d = (await r.json()) as { message: string; account: Account };
      if (!r.ok) {
        if (r.status === 401) {
          setAuth(true);
          authRef.current = null;
          setAccount(null);
        }
        throw Error(d.message || "Chưa thể lưu thay đổi.");
      }
      if (d.account) {
        setAccount(d.account);
        authRef.current = d.account;
      }
      if (!quiet) setMessage(d.message);
      return true;
    } catch (e) {
      setMessage((e as Error).message || "Chưa thể kết nối. Hãy thử lại.");
      return false;
    } finally {
      locked.current = false;
      setBusy(false);
    }
  }
  function showCard(id: string) {
    setMessage("");
    setDetail(id);
    if (authRef.current && !locked.current)
      void act({ action: "discover", item: id }, true);
  }
  const View = views[page],
    query = new URLSearchParams(search),
    selected = cardOf(detail);
  return (
    <Context.Provider
      value={{
        account,
        loading,
        busy,
        page,
        query,
        go,
        act,
        message,
        toast: setMessage,
        requireUser,
        card: showCard,
        reload,
      }}
    >
      <StandRoot>
        <a className="skip" href="#main">
          Đến nội dung
        </a>
        <header className="topbar">
          <div className="topinner">
            <LinkTo p="home" className="brand" title="Cảm. · Trang chủ">
              Cảm<span>.</span>
            </LinkTo>
            <nav className="desktopnav" aria-label="Điều hướng chính">
              {primary.slice(0, 4).map(([p, n]) => (
                <LinkTo key={p} p={p} className={page === p ? "current" : ""}>
                  {n}
                </LinkTo>
              ))}
              <LinkTo p="rank" className={page === "rank" ? "current" : ""}>
                Xếp hạng
              </LinkTo>
            </nav>
            <div className="toptools">
              <StandLauncher header />
              <button
                className="headicon"
                aria-label="Đổi giao diện sáng tối"
                onClick={() => {
                  setDark(!dark);
                  try {
                    localStorage.setItem("cam-theme", dark ? "light" : "dark");
                  } catch {}
                }}
              >
                {dark ? <Sun /> : <Moon />}
              </button>
              {account ? (
                <LinkTo p="profile" className="headeruser" title={account.name}>
                  <Portrait fan={account} size="tiny" />
                  <span>{account.name}</span>
                </LinkTo>
              ) : (
                <a
                  className="signin"
                  target="_top"
                  href={
                    "/signin-with-chatgpt?return_to=" +
                    encodeURIComponent(paths[page] + search)
                  }
                >
                  Đăng nhập
                </a>
              )}
              <button
                className="headicon"
                aria-label="Mở menu"
                onClick={() => setMenu(true)}
              >
                <Menu />
              </button>
            </div>
          </div>
        </header>
        <div className="subwrap">
          <nav className="subnav" aria-label="Khám phá">
            {extras
              .filter(([p]) => !["updates", "rank", "news"].includes(p))
              .map(([p, n, I]) => (
                <LinkTo p={p} key={p} className={page === p ? "on" : ""}>
                  <I size={15} />
                  {n}
                  {p === "bag" &&
                    (account?.packs.some((p) => !p.opened) ||
                      account?.studio.chests.some((c) => !c.opened)) && (
                      <span className="pack-dot" aria-label="Có quà chưa mở" />
                    )}
                </LinkTo>
              ))}
            <LinkTo p="news" className={page === "news" ? "on" : ""}>
              <Bell size={15} />
              Sự kiện
            </LinkTo>
            <LinkTo p="rank" className="mobilerank">
              <Trophy size={15} />
              Xếp hạng
            </LinkTo>
          </nav>
        </div>
        <main id="main" tabIndex={-1} className={"main page-" + page}>
          {offline && (
            <div className="callout">
              <p>Chưa tải được dữ liệu tài khoản.</p>
              <button className="btn outline" onClick={reload}>
                Kết nối lại
              </button>
            </div>
          )}
          {page === "home" && account && (
            <div className="signedhello">
              <LinkTo p="profile">
                <b>{account.name}</b>
                <span> · Cấp {fanTitle(account.xp).level}</span>
              </LinkTo>
              <Wallet balance={account.balance} />
            </div>
          )}
          <View key={page} />
        </main>
        <footer className="footer">
          <LinkTo p="home" className="brand">
            Cảm<span>.</span>
          </LinkTo>
          <span>Album thẻ thể thao</span>
          <LinkTo p="updates">Lịch sử cập nhật · {release.version}</LinkTo>
          <LinkTo p="news">Sự kiện & lộ trình</LinkTo>
          <LinkTo p="community">Cộng đồng</LinkTo>
        </footer>
        <nav className="bottomnav" aria-label="Điều hướng di động">
          {primary.map(([p, n, I]) => (
            <LinkTo key={p} p={p} className={page === p ? "on" : ""}>
              <I size={20} />
              <span>{n}</span>
            </LinkTo>
          ))}
        </nav>
        {releaseOpen && !loading && <ReleasePopup close={dismiss} />}
        {menu && (
          <Modal title="Khám phá Cảm." close={() => setMenu(false)}>
            <div className="menugrid">
              {[...primary, ...extras].map(([p, n, I]) => (
                <LinkTo p={p} key={p}>
                  <I size={19} />
                  {n}
                </LinkTo>
              ))}
            </div>
          </Modal>
        )}
        {auth && (
          <Modal title="Đăng nhập vào Cảm." close={() => setAuth(false)}>
            <p>
              Sử dụng tài khoản ChatGPT để lưu thẻ, nhận quà và đồng bộ đội hình
              trên các thiết bị.
            </p>
            <Login />
          </Modal>
        )}
        {selected && (
          <CardDetail
            key={selected.id}
            c={selected}
            close={() => setDetail("")}
          />
        )}
        {message && (
          <button
            className="toast"
            role="status"
            onClick={() => setMessage("")}
          >
            {message}
            <X size={14} />
          </button>
        )}
      </StandRoot>
    </Context.Provider>
  );
}
