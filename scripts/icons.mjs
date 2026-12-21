import sharp from "sharp";
import fs from "node:fs";
for (let n of [32, 180, 192, 512]) {
  let png = await sharp("public/mark.svg").resize(n).png().toBuffer();
  if (n === 32) {
    let h = Buffer.from("00000100010020200000010020000000000016000000", "hex");
    h.writeUInt32LE(png.length, 14);
    fs.writeFileSync("app/favicon.ico", Buffer.concat([h, png]));
  } else
    fs.writeFileSync(
      n === 180 ? "app/apple-icon.png" : "public/icon-" + n + ".png",
      png,
    );
}
