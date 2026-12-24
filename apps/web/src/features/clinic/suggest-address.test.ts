import { createOrganizationInput } from "@clinic-os/domain";
import { expect, test } from "vitest";
import { suggestAddress } from "./suggest-address";

test("suggested addresses are ones the server accepts", () => {
  expect(suggestAddress("  Klinik Ayu & Rekan — Café Kulit ")).toBe("klinik-ayu-rekan-cafe-kulit");
  for (const name of ["Klinik Ayu", "dr. Sari's Skin & Laser", "a".repeat(47) + " bc", "K 24"]) {
    expect(createOrganizationInput.shape.address.safeParse(suggestAddress(name)).success, name).toBe(true);
  }
});
