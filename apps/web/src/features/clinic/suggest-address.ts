/** A web address made from the clinic's name, for the person to keep or change. */
export const suggestAddress = (clinicName: string) =>
  clinicName.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 48).replace(/^-+|-+$/g, "");
