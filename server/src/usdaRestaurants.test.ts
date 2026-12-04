import { test } from "node:test";
import assert from "node:assert/strict";
import { cleanItemName, itemSlug } from "./providers/usdaRestaurants.js";

test("restaurant item names: brand prefix removed, shouting fixed, slugs stable", () => {
  assert.equal(cleanItemName("McDONALD'S, BIG MAC", "McDONALD'S"), "Big Mac");
  assert.equal(cleanItemName("McDONALD'S, Chicken McNUGGETS", "McDONALD'S"), "Chicken McNUGGETS");
  assert.equal(cleanItemName("BURGER KING, WHOPPER, with cheese", "BURGER KING"), "Whopper, with cheese");
  assert.equal(cleanItemName("TACO BELL, Nachos Supreme", "TACO BELL"), "Nachos Supreme");
  assert.equal(itemSlug("Whopper, with cheese"), "whopper-with-cheese");
  assert.equal(itemSlug("Chicken McNUGGETS"), "chicken-mcnuggets");
});
