import "./globals.css";
export const metadata = {
  title: "Bakım 360 | Bakım Yönetimi",
  description: "İş emirleri, periyodik bakım ve varlık yönetimi",
  manifest: "/manifest.webmanifest",
};
export const viewport = { themeColor: "#102438", viewportFit: "cover" };
export default function Layout({ children }) {
  return (
    <html lang="tr">
      <body>{children}</body>
    </html>
  );
}
