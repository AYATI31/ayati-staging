export const pilotFacilityFixture = {
  area: "Al Barsha",
  description: "Fictional facility used only for AYATI usability testing.",
  emirate: "Dubai",
  is_demo: true,
  name: "Bayt Dental Care",
  slug: "bayt-dental-care",
  status: "approved" as const
};

export const pilotPatientFixtures = [
  {
    city: "Dubai",
    contact: "+971500009101",
    concern: "Dental appointment enquiry",
    insuranceProvider: "Basic network plan",
    name: "Mariam Noor (Demo)",
    preferredLanguage: "Arabic",
    profile: "basic-insurance"
  },
  {
    city: "Dubai",
    contact: "+971500009102",
    concern: "Eye check appointment enquiry",
    insuranceProvider: "Employer insurance",
    name: "Omar Rahman (Demo)",
    preferredLanguage: "English",
    profile: "insured"
  },
  {
    city: "Dubai",
    contact: "+971500009103",
    concern: "General clinic appointment enquiry",
    insuranceProvider: "Self-pay",
    name: "Sana Mehta (Demo)",
    preferredLanguage: "Hindi",
    profile: "self-pay"
  }
] as const;
