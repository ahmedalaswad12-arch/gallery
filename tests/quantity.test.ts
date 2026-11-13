import { test } from "node:test";
import assert from "node:assert/strict";
import { areaOf, computeQuantity } from "../src/lib/quantity";

test("مثال المواصفات: غرفة 5×4 وبلاط 60×60 = 62 بلاطة", () => {
  const base = areaOf({ kind: "floor", mode: "dims", length: 5, width: 4 });
  assert.equal(base, 20);
  const r = computeQuantity({ baseSqm: base, tileWidthCm: 60, tileLengthCm: 60, wastePercent: 10 });
  assert.equal(r.totalSqm, 22);
  assert.equal(r.wasteSqm, 2);
  assert.equal(r.tileSqm, 0.36);
  assert.equal(r.tiles, 62);
});

test("الكراتين من عدد البلاطات في الكرتون", () => {
  const r = computeQuantity({ baseSqm: 20, tileWidthCm: 60, tileLengthCm: 60, wastePercent: 10, tilesPerBox: 4 });
  assert.equal(r.boxes, 16);
  assert.equal(r.boxSqm, 23.04);
});

test("جدار مع خصم باب ونافذتين", () => {
  const a = areaOf({
    kind: "wall",
    height: 3,
    width: 4,
    openings: [
      { width: 0.9, height: 2.1 },
      { width: 1, height: 1, count: 2 },
    ],
  });
  assert.equal(Math.round(a * 100) / 100, 8.11);
});

test("القسمة الصحيحة لا تضيف بلاطة زائدة بسبب الفاصلة العائمة", () => {
  const r = computeQuantity({ baseSqm: 0.36 * 10, tileWidthCm: 60, tileLengthCm: 60, wastePercent: 0 });
  assert.equal(r.tiles, 10);
});

test("نسبة هدر مخصصة 15%", () => {
  const r = computeQuantity({ baseSqm: 10, tileWidthCm: 60, tileLengthCm: 120, wastePercent: 15 });
  assert.equal(r.totalSqm, 11.5);
  assert.equal(r.tiles, 16);
});
