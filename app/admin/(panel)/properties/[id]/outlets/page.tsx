import Link from "next/link";
import { getGuideOutlets } from "@/lib/compendium";
import { propertyFor } from "@/lib/admin/access";
import { first } from "@/lib/admin/form";
import { OUTLET_KINDS, kindLabel } from "@/lib/admin/kinds";
import { Flash } from "@/components/admin/Flash";
import { PropertyTabs } from "@/components/admin/PropertyTabs";
import { SubmitButton } from "@/components/admin/SubmitButton";
import { createOutlet, moveOutlet } from "../../actions";

export const metadata = { title: "Dining" };

export default async function Outlets({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { property } = await propertyFor(Number((await params).id));
  const sp = await searchParams;
  const rows = await getGuideOutlets(property.id, { includeHidden: true });

  return (
    <div className="max-w-3xl">
      <PropertyTabs property={property} active="/outlets" />
      <p className="mb-4 text-sm text-stone-500">
        <b>Outlets</b> are the places with menus: restaurants, bars, terraces. Guests find them under Dining. Click an outlet&apos;s name or{" "}
        <b>Edit</b> to change its details, photo, hours and menus. Pools, housekeeping and other services are under{" "}
        <a href={`/admin/properties/${property.id}/facilities`} className="text-brand underline">
          Facilities
        </a>
        .
      </p>
      <p className="mb-4 text-sm text-stone-500">
        The list below is also the <b>order guests see</b> on the home page and under Dining: use ↑ ↓ to rank them. It includes the
        restaurants of the other Tamarind properties that are live (marked with their name), so guests see them all in one list. To leave a
        property&apos;s restaurants out of the other guides, untick “List its restaurants in the other Tamarind guides” in its Details.
      </p>
      <Flash msg={first(sp.msg)} err={first(sp.err)} />
      <ul className="panel divide-y divide-stone-100">
        {rows.map((o) => (
          <li key={o.id} className="flex items-center gap-3 px-4 py-3">
            {o.imageUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={o.imageUrl} alt="" className="h-12 w-16 rounded-md object-cover" />
            ) : (
              <span className="h-12 w-16 rounded-md bg-stone-100" />
            )}
            <div className="min-w-0 flex-1">
              {o.isOwn ? (
                <Link href={`/admin/outlets/${o.id}`} className="font-medium hover:text-brand">
                  {o.name}
                </Link>
              ) : (
                <span className="font-medium">{o.name}</span>
              )}
              <p className="text-xs text-stone-500">
                {kindLabel(o.kind)}
                {!o.isOwn && <span className="ml-2 rounded-full bg-stone-100 px-2 py-0.5 text-stone-600">{o.property.name}</span>}
                {!o.isPublished && <span className="ml-2 font-semibold text-amber-800">Hidden</span>}
              </p>
            </div>
            <form action={moveOutlet} className="flex gap-1">
              <input type="hidden" name="propertyId" value={property.id} />
              <input type="hidden" name="id" value={o.id} />
              <SubmitButton className="btn btn-sm" name="intent" value="up">
                ↑
              </SubmitButton>
              <SubmitButton className="btn btn-sm" name="intent" value="down">
                ↓
              </SubmitButton>
            </form>
            {o.isOwn ? (
              <Link href={`/admin/outlets/${o.id}`} className="btn btn-sm">
                Edit
              </Link>
            ) : (
              <span className="w-[3.25rem]" />
            )}
          </li>
        ))}
        {rows.length === 0 && <li className="px-4 py-6 text-sm text-stone-500">Nothing yet.</li>}
      </ul>

      <form action={createOutlet} className="panel mt-6 grid gap-3 p-4 sm:grid-cols-[1fr_12rem_auto] sm:items-end">
        <input type="hidden" name="propertyId" value={property.id} />
        <label>
          <span className="label">Add a restaurant, bar or other outlet</span>
          <input name="name" placeholder="e.g. Pool Bar" required className="input" />
        </label>
        <label>
          <span className="label">Type</span>
          <select name="kind" className="input" defaultValue="restaurant">
            {OUTLET_KINDS.map(([k, l]) => (
              <option key={k} value={k}>
                {l}
              </option>
            ))}
          </select>
        </label>
        <SubmitButton>Add</SubmitButton>
      </form>
    </div>
  );
}
