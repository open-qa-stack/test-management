import type { SourceCard } from "@open-qa-stack/domain";

/** What separates the route of a screen from what a user does on it, in the name of an element of the card of an interface. */
const FEATURE_MARK = " § ";

/** One thing a user does on a screen, as the cartography of the interface of an application noted it. */
export interface MappedFeature {
  /** The application, whose interface is the source of the card. */
  readonly application: string;
  /** The element of the card, as a scenario cites it in its sources: the route, then what a user does there. */
  readonly item: string;
  /** The route of its screen. */
  readonly screen: string;
}

/**
 * What the cartography of the interfaces of applications noted a user does on their screens.
 *
 * @param cards - The cards of the sources, by their identifier; the interface of an application is the source of its identifier.
 * @param applications - The applications the plan may be about.
 * @returns Each thing a user does, in the order of the cards; none for an application whose interface has no card.
 */
export function mappedFeatures(cards: ReadonlyMap<string, SourceCard>, applications: readonly string[]): MappedFeature[] {
  return applications.flatMap((application) => {
    const card = cards.get(application);
    if (card?.source.type !== "web") return [];
    return card.domains
      .flatMap((domain) => domain.items)
      .filter((item) => item.name.includes(FEATURE_MARK))
      .map((item) => ({ application, item: item.name, screen: item.name.slice(0, item.name.indexOf(FEATURE_MARK)) }));
  });
}

/**
 * The screens the cartography of the interfaces of applications mapped, each by its application then its route, as the
 * screens a plan goes through are named.
 *
 * @param cards - The cards of the sources, by their identifier; the interface of an application is the source of its identifier.
 * @param applications - The applications the plan may be about.
 * @returns Each screen once, such as `shop /orders`, in the order of the cards.
 */
export function mappedScreens(cards: ReadonlyMap<string, SourceCard>, applications: readonly string[]): string[] {
  const screens = applications.flatMap((application) => {
    const card = cards.get(application);
    if (card?.source.type !== "web") return [];
    const names = card.domains.flatMap((domain) => domain.items).map(({ name }) => name);
    return names.map((name) => `${application} ${name.includes(FEATURE_MARK) ? name.slice(0, name.indexOf(FEATURE_MARK)) : name}`);
  });
  return [...new Set(screens)];
}
