import { approved, configured, createBridge } from "../lib/bridge.mjs";
import { service, result } from "../lib/store.mjs";
if (!configured(process.env)) {
  console.error(
    "AI Bridge için BRIDGE_SUPABASE_PUBLISHABLE_KEY, BRIDGE_EMAIL ve BRIDGE_PASSWORD gerekli.",
  );
  process.exitCode = 1;
} else {
  try {
    const count = await createBridge(process.env).checkAccess();
    console.log(
      "AI Bridge oturumu ve iş tablosu erişimi doğrulandı. Görünen cihaz sayısı",
      count,
    );
    try {
      const companies = await result(
        service().from("organizations").select("slug"),
      );
      const matches = companies.filter((c) => approved(c.slug, process.env));
      console.log("AI Bridge için etkin kurum sayısı", matches.length);
      if (!matches.length)
        console.warn(
          "Otomatik gönderim kapalı. BRIDGE_ORGS için kurum giriş kodlarını kontrol edin.",
        );
    } catch {
      console.error("Bakım 360 kurum izinleri doğrulanamadı.");
      process.exitCode = 1;
    }
  } catch {
    console.error(
      "AI Bridge erişimi doğrulanamadı. Anahtarı, hesabı, bağlantıyı ve tablo izinlerini kontrol edin.",
    );
    process.exitCode = 1;
  }
}
