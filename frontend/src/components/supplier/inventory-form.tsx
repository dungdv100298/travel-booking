"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { useApi } from "@/components/session/providers";
import { Button } from "@/components/ui/button";
import { DateRangeField, type IsoRange } from "@/components/ui/date-range-field";
import { Alert } from "@/components/ui/feedback";
import { SelectField, TextField } from "@/components/ui/field";
import { errorMessage, unwrap } from "@/lib/api/error";
import type { DayOfWeek, SupplierInventory, UpdateInventoryRequest } from "@/lib/api/types";
import { nightsBetween } from "@/lib/dates";
import { integerField } from "@/lib/form-numbers";
import { dayOfWeekLabels } from "@/lib/labels";
import { formatMoney } from "@/lib/money";

type Availability = "keep" | "block" | "unblock";

type Props = {
  roomTypeId: number;
  inventory: SupplierInventory;
  range: IsoRange;
  onRangeChange: (range: IsoRange) => void;
  today: string;
};

const MAX_DAYS = 366;
const allDays = Object.keys(dayOfWeekLabels) as DayOfWeek[];

export function InventoryForm({ roomTypeId, inventory, range, onRangeChange, today }: Props) {
  const api = useApi();
  const queryClient = useQueryClient();
  const [price, setPrice] = useState("");
  const [totalRooms, setTotalRooms] = useState("");
  const [availability, setAvailability] = useState<Availability>("keep");
  const [blockReason, setBlockReason] = useState("");
  const [days, setDays] = useState<DayOfWeek[]>([]);
  const [errors, setErrors] = useState<{ range?: string; price?: string; totalRooms?: string; form?: string }>({});

  const update = useMutation({
    mutationFn: (body: UpdateInventoryRequest) =>
      unwrap(
        api.PUT("/api/v1/supplier/room-types/{roomTypeId}/inventory", { params: { path: { roomTypeId } }, body }),
      ),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["inventory", roomTypeId] });
      setPrice("");
      setTotalRooms("");
      setAvailability("keep");
      setBlockReason("");
    },
  });

  function submit(event: FormEvent) {
    event.preventDefault();
    const next: typeof errors = {};
    const from = range.from;
    // Chọn một ngày trên lịch thì áp dụng cho đúng ngày đó.
    const to = range.to ?? range.from;
    if (!from || !to) next.range = "Chọn ngày trên lịch hoặc ở đây.";
    else if (nightsBetween(from, to) + 1 > MAX_DAYS) next.range = `Mỗi lần tối đa ${MAX_DAYS} ngày.`;

    const parsedPrice = price.trim() ? integerField(1000, 1_000_000_000).safeParse(price) : null;
    if (parsedPrice && !parsedPrice.success) next.price = parsedPrice.error.issues[0]?.message;
    const parsedTotal = totalRooms.trim() ? integerField(0, inventory.totalRooms).safeParse(totalRooms) : null;
    if (parsedTotal && !parsedTotal.success) next.totalRooms = parsedTotal.error.issues[0]?.message;
    if (!parsedPrice && !parsedTotal && availability === "keep") {
      next.form = "Nhập giá, số phòng, hoặc chọn chặn hay mở bán.";
    }
    setErrors(next);
    update.reset();
    if (Object.keys(next).length > 0 || !from || !to) return;

    update.mutate({
      from,
      to,
      ...(days.length > 0 && days.length < 7 ? { daysOfWeek: days } : {}),
      ...(parsedPrice?.success ? { price: parsedPrice.data } : {}),
      ...(parsedTotal?.success ? { totalRooms: parsedTotal.data } : {}),
      ...(availability !== "keep" ? { blocked: availability === "block" } : {}),
      ...(availability === "block" && blockReason.trim() ? { blockReason: blockReason.trim() } : {}),
    });
  }

  return (
    <form noValidate onSubmit={submit} aria-labelledby="cap-nhat-lich" className="card flex flex-col gap-4 p-5 sm:p-6">
      <h2 id="cap-nhat-lich" className="display text-xl">
        Cập nhật lịch
      </h2>
      <DateRangeField
        fromLabel="Từ ngày"
        toLabel="Đến hết ngày"
        value={{ from: range.from, to: range.to ?? range.from }}
        onChange={onRangeChange}
        min={today}
        mode="days"
        error={errors.range}
      />
      <fieldset>
        <legend className="text-[0.9375rem] font-medium">Chỉ áp dụng cho thứ</legend>
        <p className="text-sm text-muted">Không chọn là mọi ngày trong khoảng.</p>
        <div className="mt-1 grid grid-cols-4 gap-2">
          {allDays.map((day) => (
            <label
              key={day}
              className="flex min-h-11 cursor-pointer items-center justify-center rounded-xl bg-surface text-sm font-medium ring-1 ring-line ring-inset hover:bg-brand-50 has-checked:ring-brand-600 has-checked:bg-brand-600 has-checked:text-white has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-brand-600"
            >
              <input
                type="checkbox"
                className="sr-only"
                checked={days.includes(day)}
                onChange={(event) =>
                  setDays((current) => (event.target.checked ? [...current, day] : current.filter((item) => item !== day)))
                }
              />
              {dayOfWeekLabels[day]}
            </label>
          ))}
        </div>
      </fieldset>
      <TextField
        label="Giá mỗi đêm (₫)"
        inputMode="numeric"
        hint={`Giá gốc: ${formatMoney(inventory.basePrice)}. Để trống nếu không đổi.`}
        value={price}
        onChange={(event) => setPrice(event.target.value)}
        error={errors.price}
      />
      <TextField
        label="Số phòng mở bán"
        inputMode="numeric"
        hint={`Tối đa ${inventory.totalRooms}. Để trống nếu không đổi.`}
        value={totalRooms}
        onChange={(event) => setTotalRooms(event.target.value)}
        error={errors.totalRooms}
      />
      <SelectField
        label="Trạng thái"
        value={availability}
        onChange={(event) => setAvailability(event.target.value as Availability)}
      >
        <option value="keep">Giữ nguyên</option>
        <option value="unblock">Mở bán</option>
        <option value="block">Chặn, không nhận đặt</option>
      </SelectField>
      {availability === "block" ? (
        <TextField
          label="Lý do chặn (không bắt buộc)"
          placeholder="Bảo trì"
          maxLength={200}
          value={blockReason}
          onChange={(event) => setBlockReason(event.target.value)}
        />
      ) : null}
      {errors.form ? <Alert tone="error">{errors.form}</Alert> : null}
      {update.isError ? (
        <Alert tone="error" title="Chưa cập nhật được, lịch vẫn giữ nguyên">
          {errorMessage(update.error)}
        </Alert>
      ) : null}
      {update.isSuccess ? <Alert tone="success">Đã cập nhật lịch. Đặt phòng đã có không đổi giá.</Alert> : null}
      <Button type="submit" pending={update.isPending} pendingLabel="Đang áp dụng…">
        Áp dụng
      </Button>
    </form>
  );
}
