// The shop's legal business details, shown in the footer and on the policy pages.
// Fill these in before launch. Online shops in Malta must show who runs them: name, geographic
// address, email, and the company registration and VAT numbers where they apply.
// Nothing here is invented: an empty value is left out of the footer and shown as
// "to be added" on the policy pages.
export type BusinessDetails = {
  name: string;
  address: string;
  email: string;
  phone: string;
  // registrationNumber: string;
  vatNumber: string;
};

export const BUSINESS: BusinessDetails = {
  name: "Hamal Bazar",
  address: "Triq it-truisti, San Pawl il-Bahar",
  email: "gorakshyahamal@gmail.com",
  phone: "+356 79635699",
  // registrationNumber: "",
  vatNumber: "MT18570125",
};

const LABELS: [keyof BusinessDetails, string][] = [
  ["name", "Business"],
  ["address", "Address"],
  ["email", "Email"],
  ["phone", "Phone"],
  // ["registrationNumber", "Company registration"],
  ["vatNumber", "VAT number"],
];

export function contactLines(b: BusinessDetails = BUSINESS): { label: string; value: string }[] {
  return LABELS.filter(([key]) => b[key].trim() !== "").map(([key, label]) => ({ label, value: b[key].trim() }));
}

export function orToBeAdded(value: string): string {
  return value.trim() === "" ? "to be added" : value.trim();
}
