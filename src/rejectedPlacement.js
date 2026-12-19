export const DIRECTLY_UNDER_SECTION = '__directly_under_section__';

export function validRejectedPlacement(section, placement, countries) {
  if (!section?.visible || !placement?.subsection || !Number.isFinite(Date.parse(placement.publishedAt))) return false;
  if (placement.subsection === DIRECTLY_UNDER_SECTION) return !placement.country;
  return section.subsections.includes(placement.subsection)
    && (section.id !== 'Miscellaneous' || !placement.country || countries.includes(placement.country));
}

export function approvedRejectedPlacement(placement) {
  return placement.subsection === DIRECTLY_UNDER_SECTION
    ? { ...placement, subsection: '', country: '' }
    : placement;
}
