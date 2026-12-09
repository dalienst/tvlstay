// Read-only queries for the guest pages. Everything guests see goes through here,
// so unpublished properties, outlets, menus, sections and items never leak out.
import { and, asc, desc, eq, inArray, ne } from "drizzle-orm";
import { getDb } from "./db/db";
import {
  amenities,
  facilities,
  facilityServices,
  guestRequests,
  infoItems,
  menuItems,
  menuSections,
  menuShares,
  menus,
  openingHours,
  spots,
  guideListings,
  outlets,
  properties,
  rooms,
} from "./db/schema";
import { todayInNairobi } from "./time";

export type Property = typeof properties.$inferSelect;
export type Outlet = typeof outlets.$inferSelect;
export type Hours = typeof openingHours.$inferSelect;
export type Menu = typeof menus.$inferSelect;
export type MenuItem = typeof menuItems.$inferSelect;
export type Section = typeof menuSections.$inferSelect & { items: MenuItem[] };

export async function listProperties() {
  return getDb()
    .select()
    .from(properties)
    .where(eq(properties.isPublished, true))
    .orderBy(asc(properties.sortOrder), asc(properties.name));
}

export async function getProperty(slug: string) {
  const [row] = await getDb()
    .select()
    .from(properties)
    .where(and(eq(properties.slug, slug), eq(properties.isPublished, true)));
  return row ?? null;
}

export async function getAmenities(propertyId: number) {
  return getDb()
    .select()
    .from(amenities)
    .where(and(eq(amenities.propertyId, propertyId), eq(amenities.isPublished, true)))
    .orderBy(asc(amenities.sortOrder), asc(amenities.id));
}

export async function getInfo(propertyId: number) {
  return getDb()
    .select()
    .from(infoItems)
    .where(and(eq(infoItems.propertyId, propertyId), eq(infoItems.isPublished, true)))
    .orderBy(asc(infoItems.sortOrder), asc(infoItems.id));
}

/** Outlets (restaurants, bars...) with their opening hours. */
export async function getOutlets(propertyId: number) {
  const db = getDb();
  const rows = await db
    .select()
    .from(outlets)
    .where(and(eq(outlets.propertyId, propertyId), eq(outlets.isPublished, true)))
    .orderBy(asc(outlets.sortOrder), asc(outlets.name));
  if (!rows.length) return [];
  const hours = await db
    .select()
    .from(openingHours)
    .where(inArray(openingHours.outletId, rows.map((o) => o.id)))
    .orderBy(asc(openingHours.sortOrder), asc(openingHours.opens));
  return rows.map((o) => ({ ...o, hours: hours.filter((h) => h.outletId === o.id) }));
}

export async function getOutlet(propertyId: number, slug: string) {
  const all = await getOutlets(propertyId);
  return all.find((o) => o.slug === slug) ?? null;
}

function isCurrent(menu: Menu, today: string) {
  if (menu.startsOn && today < menu.startsOn) return false;
  if (menu.endsOn && today > menu.endsOn) return false;
  return true;
}

/** Menus the outlet owns plus menus shared with it, in display order. Specials outside their dates are left out. */
export async function getOutletMenus(outletId: number) {
  const db = getDb();
  const own = await db
    .select()
    .from(menus)
    .where(and(eq(menus.outletId, outletId), eq(menus.isPublished, true)));
  const shared = await db
    .select({ menu: menus, sortOrder: menuShares.sortOrder })
    .from(menuShares)
    .innerJoin(menus, eq(menus.id, menuShares.menuId))
    .where(and(eq(menuShares.outletId, outletId), eq(menus.isPublished, true)));
  const today = todayInNairobi();
  return [...own, ...shared.map((s) => ({ ...s.menu, sortOrder: s.sortOrder }))]
    .filter((m) => isCurrent(m, today))
    .sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name));
}

/** Published sections and items of one menu. */
export async function getMenuSections(menuId: number): Promise<Section[]> {
  const db = getDb();
  const sections = await db
    .select()
    .from(menuSections)
    .where(and(eq(menuSections.menuId, menuId), eq(menuSections.isPublished, true)))
    .orderBy(asc(menuSections.sortOrder), asc(menuSections.id));
  if (!sections.length) return [];
  const items = await db
    .select()
    .from(menuItems)
    .where(and(inArray(menuItems.sectionId, sections.map((s) => s.id)), eq(menuItems.isPublished, true)))
    .orderBy(asc(menuItems.sortOrder), asc(menuItems.id));
  return sections
    .map((s) => ({ ...s, items: items.filter((i) => i.sectionId === s.id) }))
    .filter((s) => s.items.length > 0);
}

export async function getRoomByCode(code: string) {
  const [row] = await getDb()
    .select({ room: rooms, property: properties })
    .from(rooms)
    .innerJoin(properties, eq(properties.id, rooms.propertyId))
    .where(and(eq(rooms.code, code), eq(rooms.isActive, true)));
  return row ?? null;
}

export type Facility = typeof facilities.$inferSelect;
export type FacilityService = typeof facilityServices.$inferSelect;

/** Published facilities (pools, housekeeping...) with their hours and published services. */
export async function getFacilities(propertyId: number) {
  const db = getDb();
  const rows = await db
    .select()
    .from(facilities)
    .where(and(eq(facilities.propertyId, propertyId), eq(facilities.isPublished, true)))
    .orderBy(asc(facilities.sortOrder), asc(facilities.name));
  if (!rows.length) return [];
  const ids = rows.map((f) => f.id);
  const [hours, services, spotRows] = await Promise.all([
    db.select().from(openingHours).where(inArray(openingHours.facilityId, ids)).orderBy(asc(openingHours.sortOrder), asc(openingHours.opens)),
    db
      .select()
      .from(facilityServices)
      .where(and(inArray(facilityServices.facilityId, ids), eq(facilityServices.isPublished, true)))
      .orderBy(asc(facilityServices.sortOrder), asc(facilityServices.id)),
    db
      .select({ id: spots.id, name: spots.name, facilityId: spots.facilityId })
      .from(spots)
      .where(and(inArray(spots.facilityId, ids), eq(spots.isActive, true)))
      .orderBy(asc(spots.sortOrder), asc(spots.id)),
  ]);
  return rows.map((f) => ({
    ...f,
    hours: hours.filter((h) => h.facilityId === f.id),
    services: services.filter((s) => s.facilityId === f.id),
    /** Where staff can bring things, e.g. Main pool. */
    spots: spotRows.filter((s) => s.facilityId === f.id).map(({ id, name }) => ({ id, name })),
  }));
}

export async function getFacility(propertyId: number, slug: string) {
  const all = await getFacilities(propertyId);
  return all.find((f) => f.slug === slug) ?? null;
}

/** A guest's own recent requests (ids kept in their browser), newest first. */
export async function getGuestRequests(propertyId: number, ids: number[]) {
  if (!ids.length) return [];
  return getDb()
    .select({
      id: guestRequests.id,
      title: guestRequests.title,
      status: guestRequests.status,
      createdAt: guestRequests.createdAt,
      updatedAt: guestRequests.updatedAt,
    })
    .from(guestRequests)
    .where(and(eq(guestRequests.propertyId, propertyId), inArray(guestRequests.id, ids)))
    .orderBy(desc(guestRequests.createdAt));
}

/**
 * Every restaurant this guide lists, in one ranked list: its own published outlets plus those of
 * the group's other live properties (unless a property opts out in Details). Staff set the order
 * on the property's Dining tab; anything not ranked yet follows, own outlets first.
 */
export async function getGuideOutlets(propertyId: number, opts: { includeHidden?: boolean } = {}) {
  const db = getDb();
  const [home] = await db.select().from(properties).where(eq(properties.id, propertyId));
  if (!home) return [];
  const others = await db
    .select()
    .from(properties)
    .where(and(eq(properties.isPublished, true), eq(properties.showInOtherGuides, true), ne(properties.id, propertyId)))
    .orderBy(asc(properties.sortOrder), asc(properties.name));
  const own = opts.includeHidden ? await getAllOutlets(propertyId) : await getOutlets(propertyId);
  const theirs = (await Promise.all(others.map(async (p) => (await getOutlets(p.id)).map((o) => ({ ...o, property: p, isOwn: false }))))).flat();
  const list = [...own.map((o) => ({ ...o, property: home, isOwn: true })), ...theirs];
  const ranks = await db.select().from(guideListings).where(eq(guideListings.propertyId, propertyId));
  const rank = new Map(ranks.map((r) => [r.outletId, r.sortOrder]));
  return list
    .map((o, i) => ({ o, key: rank.get(o.id) ?? 100_000 + i }))
    .sort((a, b) => a.key - b.key)
    .map((x) => x.o);
}

/** All of a property's outlets, hidden ones too (for the admin's ranking list). */
async function getAllOutlets(propertyId: number) {
  const db = getDb();
  const rows = await db.select().from(outlets).where(eq(outlets.propertyId, propertyId)).orderBy(asc(outlets.sortOrder), asc(outlets.name));
  return rows.map((o) => ({ ...o, hours: [] as (typeof openingHours.$inferSelect)[] }));
}
