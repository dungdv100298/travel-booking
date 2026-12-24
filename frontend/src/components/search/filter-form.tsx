import Form from "next/form";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Checkbox, controlClass } from "@/components/ui/field";
import type { Amenity } from "@/lib/api/types";
import { cancellationPolicies, propertyTypeLabels } from "@/lib/labels";
import { searchHref, type SearchFilters } from "@/lib/search-params";
import { stayParams, type ParsedStay } from "@/lib/stay";

type Props = { filters: SearchFilters; stay: ParsedStay; amenities: Amenity[] };

/** Trạng thái lọc nằm trên URL: form GET thuần, chạy được cả khi JavaScript chưa tải xong. */
export function FilterForm({ filters, stay, amenities }: Props) {
  return (
    <Form action="/search" scroll={false} className="flex flex-col gap-6">
      {filters.city ? <input type="hidden" name="city" value={filters.city} /> : null}
      {filters.sort !== "RECOMMENDED" ? <input type="hidden" name="sort" value={filters.sort} /> : null}
      {[...stayParams(stay.occupancy, stay.dates)].map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}

      <fieldset>
        <legend className="mb-2 font-semibold">Giá mỗi đêm (₫)</legend>
        <div className="grid grid-cols-2 gap-3">
          <label className="text-sm text-muted">
            Từ
            <input
              name="min"
              inputMode="numeric"
              defaultValue={filters.minPrice ?? ""}
              placeholder="200000"
              className={controlClass}
            />
          </label>
          <label className="text-sm text-muted">
            Đến
            <input
              name="max"
              inputMode="numeric"
              defaultValue={filters.maxPrice ?? ""}
              placeholder="3000000"
              className={controlClass}
            />
          </label>
        </div>
      </fieldset>

      <fieldset>
        <legend className="mb-1 font-semibold">Loại hình</legend>
        {Object.entries(propertyTypeLabels).map(([value, label]) => (
          <Checkbox
            key={value}
            name="type"
            value={value}
            label={label}
            defaultChecked={filters.type.some((type) => type === value)}
          />
        ))}
      </fieldset>

      <fieldset>
        <legend className="mb-1 font-semibold">Hạng sao</legend>
        {[5, 4, 3].map((star) => (
          <Checkbox
            key={star}
            name="star"
            value={star}
            label={`${star} sao`}
            defaultChecked={filters.starRating.includes(star)}
          />
        ))}
      </fieldset>

      {amenities.length > 0 ? (
        <fieldset>
          <legend className="mb-1 font-semibold">Tiện nghi</legend>
          {amenities.map((amenity) => (
            <Checkbox
              key={amenity.code}
              name="amenity"
              value={amenity.code}
              label={amenity.name}
              defaultChecked={filters.amenities.includes(amenity.code)}
            />
          ))}
        </fieldset>
      ) : null}

      <fieldset>
        <legend className="mb-1 font-semibold">Chính sách hủy</legend>
        {Object.entries(cancellationPolicies).map(([value, { label }]) => (
          <Checkbox
            key={value}
            name="policy"
            value={value}
            label={label}
            defaultChecked={filters.cancellationPolicy.some((policy) => policy === value)}
          />
        ))}
      </fieldset>

      <div className="flex flex-col gap-2">
        <Button type="submit">Áp dụng bộ lọc</Button>
        <Link
          href={searchHref({ city: filters.city, sort: filters.sort }, stay)}
          className="flex min-h-11 items-center justify-center font-semibold text-brand-700 hover:underline"
        >
          Đặt lại bộ lọc
        </Link>
      </div>
    </Form>
  );
}
