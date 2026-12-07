import { chromium } from "@playwright/test";

export async function syntheticPhotos() {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    const image = (type: "image/jpeg" | "image/png", width = 16, height = 10) =>
      page.evaluate(({ type, width, height }) => {
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d")!;
        ctx.fillStyle = "#187884";
        ctx.fillRect(0, 0, width, height);
        ctx.fillStyle = "#dfb65c";
        ctx.fillRect(2, 2, 5, 6);
        return canvas.toDataURL(type).split(",")[1];
      }, { type, width, height });
    const [png, encodedJpeg, tooWide] = await Promise.all([image("image/png"), image("image/jpeg"), image("image/png", 2401, 1)]);
    const metadata = Buffer.from("SYNTHETIC-PHOTO-TEST-METADATA");
    const jpeg = Buffer.from(encodedJpeg, "base64");
    const marker = Buffer.from([0xff, 0xfe, 0, metadata.length + 2]);
    return {
      png: Buffer.from(png, "base64"),
      jpeg: Buffer.concat([jpeg.subarray(0, 2), marker, metadata, jpeg.subarray(2)]),
      tooWide: Buffer.from(tooWide, "base64"),
      metadata,
    };
  } finally { await browser.close(); }
}
