import { SITE_BASE_PATH, SITE_ORIGIN, profiles } from "./urls.mjs";

export const PROFILE_IMAGE_PATH = `${SITE_BASE_PATH}/assets/github-profile.jpg`;
const PERSON_ID = `${SITE_ORIGIN}${SITE_BASE_PATH}/about-me/#person`;

export function personSchemaData(strings) {
  return {
    "@type": "Person",
    "@id": PERSON_ID,
    name: "Jorge Parra Gómez",
    honorificPrefix: "Dr.",
    jobTitle: strings.person.jobTitle,
    description: strings.person.description,
    image: `${SITE_ORIGIN}${PROFILE_IMAGE_PATH}`,
    url: `${SITE_ORIGIN}${SITE_BASE_PATH}/about-me/`,
    worksFor: {
      "@type": "CollegeOrUniversity",
      name: "Universitat de València",
      url: "https://www.uv.es/",
    },
    knowsAbout: strings.person.knowsAbout,
    sameAs: Object.values(profiles),
  };
}
