import { ogCard, OG_SIZE } from "@/lib/og";
export const runtime = "nodejs";
export const alt = "CalScan: calories, nutrition facts and AI meal scanning";
export const size = OG_SIZE;
export const contentType = "image/png";
export default async function Image() { return ogCard({ eyebrow: "calories_and_nutrition", title: "Know what's on your plate.", sub: "Whole foods, packaged products, restaurant menus and recipes. Scan a photo, let Pro count." }); }
