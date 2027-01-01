import { safeExternalUrl } from "../../scripts/site/html.mjs";
import { profiles } from "../../scripts/site/urls.mjs";
import { pageLinks, paths } from "../routes.mjs";
import { adviceFields } from "./advice.mjs";
import { cvFields } from "./cv.mjs";
import { contactFields } from "./profile.mjs";
import { researchFields } from "./research.mjs";
import { resourceFields, softwareFields } from "./resources.mjs";
import { teachingFields, teachingRecords } from "./teaching.mjs";

export function commonFields({ locale: { code }, strings }, data) {
  return {
    ...strings.navigation,
    ...data.profile[code],
    ...pageLinks(code),
    lang: code,
    skipLink: strings.skipLink,
    primaryNavigation: strings.primaryNavigation,
    languageNavigation: strings.languageNavigation,
    professionalProfiles: strings.professionalProfiles,
    jobTitle: strings.person.jobTitle,
    footerInstitution: strings.footerInstitution,
    uv: strings.profiles.uv,
    uvUrl: safeExternalUrl(profiles.uv, "profile"),
    back: data.teaching[code].back,
    investigar: data.investigar[code].title,
  };
}

// Each section declares its own inputs. The weekly pages are built separately.
export async function sectionPages(bundle, shared, data, bibliography, common) {
  const { localeRoot, locale: { code } } = bundle;
  const { teaching, resources } = shared;
  const [cv, contact, advice] = await Promise.all([
    cvFields(localeRoot, teaching, bibliography.citations, data.cv, data.conferences, code),
    contactFields(localeRoot),
    adviceFields(localeRoot, data.investigar, code),
  ]);
  const { proposedTopics, ...visit } = contact;
  const guide = teachingFields(teaching, data.teaching, code);
  const records = teachingRecords(teaching, data.teaching.supervision, code);
  const biography = data.biography[code];
  const essay = { ...data.libro, ...data.libro[code] };
  const catalogue = resourceFields(resources, code, data.recursos, data["resource-descriptions"]);
  const { adviceIntro, applications, extraTools, libraryIntro } = catalogue;
  const page = (name, title, fields = {}) => ({ name, title, fields, path: paths[name] });
  return [
    page("firma", "Jorge Parra Gómez"),
    page("biography", common.bio, { ...essay, ...biography }),
    page("cv", biography.cv, { ...data.teaching[code], ...records, ...biography, ...cv }),
    page("research", common.research, { ...researchFields(data.research, code, bibliography), adviceIntro }),
    page("teaching", common.teaching, { ...guide, ...records, adviceIntro, proposedTopics }),
    page("software", common.software, {
      ...softwareFields(data.software, code), applications, extraTools, libraryIntro,
    }),
    page("contact", common.contact, {
      ...data.contact[code], ...visit,
      officeHoursUrl: guide.officeHoursUrl,
      linkedinUrl: safeExternalUrl(profiles.linkedin, "LinkedIn"),
      researchGateUrl: safeExternalUrl(profiles.researchGate, "ResearchGate"),
      xUrl: safeExternalUrl(profiles.x, "X"),
    }),
    page("investigar", common.investigar, advice),
    page("resources", common.resources, catalogue),
    page("essay", essay.title, essay),
  ];
}
