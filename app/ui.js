import { useEffect, useRef } from "react";
import {
  X,
  ArrowRight,
  Factory,
  LockKeyhole,
  UserRound,
  Eye,
  EyeOff,
} from "lucide-react";
import { useState } from "react";
export const date = (
  s,
  opts = { day: "numeric", month: "short", year: "numeric" },
) =>
  s
    ? new Date(s).toLocaleDateString("tr-TR", {
        timeZone: "Europe/Istanbul",
        ...opts,
      })
    : "—";
export const time = (s) =>
  new Date(s).toLocaleTimeString("tr-TR", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Europe/Istanbul",
  });
export const initials = (s) =>
  s
    ?.split(" ")
    .slice(0, 2)
    .map((v) => v[0])
    .join("");
export function Brand() {
  return (
    <div className="brand">
      <span />
      Bakım <em>360</em>
    </div>
  );
}
export function Modal({ title, close, children, error }) {
  let ref = useRef(null);
  useEffect(() => {
    ref.current.showModal();
  }, []);
  return (
    <dialog ref={ref} onCancel={close}>
      <div className="flex justify-between items-center mb-5">
        <h2>{title}</h2>
        <button aria-label="Kapat" onClick={close}>
          <X />
        </button>
      </div>
      {children}
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
    </dialog>
  );
}
export function Field({
  name,
  label,
  type = "text",
  options,
  value,
  required = false,
  ...props
}) {
  let attr = { name, required, defaultValue: value ?? "", ...props };
  return (
    <label>
      {label}
      {required ? " *" : ""}
      {options ? (
        <select {...attr}>
          <option value="">Seçin</option>
          {options.map((o) =>
            Array.isArray(o) ? (
              <option value={o[0]} key={o[0]}>
                {o[1]}
              </option>
            ) : (
              <option key={o}>{o}</option>
            ),
          )}
        </select>
      ) : type === "area" ? (
        <textarea {...attr} />
      ) : (
        <input type={type} {...attr} />
      )}
    </label>
  );
}
export function Login({ slug, token, submit, error, busy, demo }) {
  let [show, set] = useState(false);
  return (
    <main className="login">
      <section>
        <Brand />
        <div className="drawing" aria-hidden="true" />
        <footer>
          BAKIM YÖNETİM SİSTEMİ <span>•</span> 360°
        </footer>
      </section>
      <article>
        <div>
          <Brand />
          <div className="company">
            <Factory size={19} />
            {slug || "Kurum erişimi"}
          </div>
          <h1>
            {token
              ? "Şifre belirleyin"
              : slug
                ? "Oturum açın"
                : "Kurumunuza bağlanın"}
          </h1>
          <p>
            {token
              ? "En az 10 karakter kullanın."
              : slug
                ? "Devam etmek için hesap bilgilerinizi girin."
                : "Size verilen giriş bağlantısındaki kurum kodunu girin."}
          </p>
          <form onSubmit={submit}>
            {!slug && !token ? (
              <Field
                label="Kurum kodu"
                name="slug"
                placeholder="Kurum kodunuz"
                required
              />
            ) : (
              <>
                {!token && (
                  <label>
                    Kullanıcı adı
                    <div className="relative">
                      <UserRound />
                      <input
                        name="username"
                        autoComplete="username"
                        required
                        placeholder="Kullanıcı adınız"
                      />
                    </div>
                  </label>
                )}
                <label>
                  Şifre
                  <div className="relative">
                    <LockKeyhole />
                    <input
                      name="password"
                      autoComplete={token ? "new-password" : "current-password"}
                      required
                      type={show ? "text" : "password"}
                      placeholder="Şifreniz"
                    />
                    <button
                      type="button"
                      aria-label="Şifre görünürlüğü"
                      onClick={() => set(!show)}
                    >
                      {show ? <EyeOff /> : <Eye />}
                    </button>
                  </div>
                </label>
              </>
            )}
            <button className="primary" disabled={busy}>
              {busy
                ? "Bekleyin…"
                : token
                  ? "Şifreyi kaydet"
                  : slug
                    ? "Giriş yap"
                    : "Devam et"}
              <ArrowRight />
            </button>
            {error && (
              <p className="error" role="alert">
                {error}
              </p>
            )}
          </form>
          {demo && <p>Yerel deneme · metal / boru</p>}
        </div>
      </article>
    </main>
  );
}
