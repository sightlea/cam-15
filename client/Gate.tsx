import { useState, type FormEvent } from "react";
import { ShieldCheck, UserRound, Eye, EyeOff } from "lucide-react";
import { paths } from "../nguon-goc/app/ui/context";
export function goBack() {
  const to = new URLSearchParams(location.search).get("return_to") || "/";
  try {
    const url = new URL(to, location.origin);
    if (
      url.origin === location.origin &&
      Object.values(paths).some((v) => v === url.pathname)
    ) {
      location.replace(url.pathname + url.search);
      return;
    }
  } catch {}
  location.replace("/");
}
const titles = {
  login: "Đăng nhập",
  signup: "Tạo tài khoản",
  recover: "Đặt lại mật khẩu",
  leave: "Đăng xuất",
  setup: "Chưa thể kết nối",
  saved: "Lưu mã khôi phục",
} as const;
export type Mode = keyof typeof titles;
const copy: Record<Mode, string> = {
  login: "Mở album và Fan Room bằng tài khoản Cảm. của bạn.",
  signup:
    "Dùng 3–32 chữ cái không dấu, số hoặc các dấu . _ - cho tên đăng nhập. Bạn sẽ chọn biệt danh sau.",
  recover:
    "Nhập tên đăng nhập, mã khôi phục và mật khẩu mới. Các phiên cũ sẽ được đăng xuất.",
  leave: "Thẻ và Fan Room vẫn được lưu trong tài khoản của bạn.",
  setup:
    "Thử tải lại trang. Nếu vẫn gặp lỗi, hãy báo quản trị viên kiểm tra kết nối Vercel Blob riêng tư.",
  saved:
    "Lưu mã này và tên đăng nhập ở nơi riêng tư để có thể đặt lại mật khẩu. Mã chỉ hiện một lần. Đừng gửi mã cho ai.",
};
const actions: Partial<Record<Mode, string>> = {
  recover: "Đổi mật khẩu",
  setup: "Tải lại",
  saved: "Đã lưu mã, vào Cảm.",
};
export function Gate({ initial }: { initial: Mode }) {
  const [mode, setMode] = useState(initial),
    [err, setErr] = useState(""),
    [backup, setBackup] = useState(""),
    [busy, lock] = useState(false),
    [see, view] = useState(false);
  const credentials = ["login", "signup", "recover"].includes(mode);
  function jump(m: Mode) {
    if (!busy) {
      setMode(m);
      setErr("");
      view(false);
    }
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    if (mode === "setup") {
      location.reload();
      return;
    }
    if (mode === "saved") {
      goBack();
      return;
    }
    lock(true);
    setErr("");
    try {
      const form = new FormData(event.currentTarget);
      const res = await fetch("/api/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: mode,
          username: form.get("username"),
          password: form.get("password"),
          recovery: form.get("recovery"),
        }),
      });
      const data = (await res.json()) as { message?: string; backup?: string };
      if (!res.ok) {
        setErr(data.message || "Chưa thể thực hiện thao tác. Hãy thử lại.");
        return;
      }
      if (data.backup) {
        setBackup(data.backup);
        setMode("saved");
        return;
      }
      if (mode === "leave") location.replace("/");
      else goBack();
    } catch {
      setErr("Chưa thể kết nối. Kiểm tra mạng rồi thử lại.");
    } finally {
      lock(false);
    }
  }
  return (
    <main className="cam-entry">
      <section className="cam-identity">
        <aside>
          <a className="brand" href="/" aria-label="Cảm. Trang chủ">
            Cảm<span>.</span>
          </a>
          <div>
            <b>FAN ROOM &nbsp; / &nbsp; 1.5</b>
            <h2>
              Phòng của bạn.
              <br />
              Màu áo của bạn.
            </h2>
          </div>
        </aside>
        <div className="cam-auth">
          {credentials ? <UserRound size={30} /> : <ShieldCheck size={30} />}
          <h1>{titles[mode]}</h1>
          <p>{copy[mode]}</p>
          <form key={mode} onSubmit={submit}>
            {credentials && (
              <label>
                Tên đăng nhập
                <input
                  name="username"
                  required
                  minLength={3}
                  maxLength={32}
                  autoComplete="username"
                  placeholder="Tên đăng nhập"
                  autoCapitalize="none"
                  spellCheck={false}
                />
              </label>
            )}
            {mode === "recover" && (
              <label>
                Mã khôi phục
                <input
                  required
                  name="recovery"
                  maxLength={64}
                  autoComplete="off"
                />
              </label>
            )}
            {mode === "saved" && (
              <label>
                Mã khôi phục
                <input
                  readOnly
                  style={{ fontFamily: "monospace", fontSize: "0.84rem" }}
                  value={backup}
                  onFocus={(ev) => ev.target.select()}
                />
                <button
                  type="button"
                  className="btn"
                  onClick={async (ev) => {
                    const target = ev.currentTarget;
                    try {
                      await navigator.clipboard.writeText(backup);
                      target.textContent = "Đã sao chép";
                    } catch {
                      setErr("Chạm vào ô mã để chọn và sao chép thủ công.");
                    }
                  }}
                >
                  Sao chép mã
                </button>
              </label>
            )}
            {credentials && (
              <label>
                {mode === "recover" ? "Mật khẩu mới" : "Mật khẩu"}
                <span className="cam-pw">
                  <input
                    type={see ? "text" : "password"}
                    autoComplete={
                      mode === "login" ? "current-password" : "new-password"
                    }
                    minLength={10}
                    maxLength={128}
                    required
                    name="password"
                    placeholder={
                      mode === "login" ? "Mật khẩu của bạn" : "Ít nhất 10 ký tự"
                    }
                  />
                  <button
                    type="button"
                    aria-label={see ? "Ẩn mật khẩu" : "Hiện mật khẩu"}
                    onClick={() => view((v) => !v)}
                  >
                    {see ? <EyeOff size={19} /> : <Eye size={19} />}
                  </button>
                </span>
              </label>
            )}
            {err && (
              <p className="cam-warn" role="alert">
                {err}
              </p>
            )}
            <button className="btn primary" disabled={busy}>
              {busy ? "Đang xử lý…" : actions[mode] || titles[mode]}
            </button>
          </form>
          <div className="cam-more">
            {mode === "login" && (
              <>
                <button onClick={() => jump("signup")}>Tạo tài khoản</button>
                <button onClick={() => jump("recover")}>Quên mật khẩu?</button>
              </>
            )}
            {(mode === "signup" || mode === "recover") && (
              <button onClick={() => jump("login")}>
                Đã có tài khoản? Đăng nhập
              </button>
            )}
          </div>
          <a href="/">
            {mode === "leave" ? "Hủy và về trang chủ" : "Trang chủ"}
          </a>
        </div>
      </section>
    </main>
  );
}
