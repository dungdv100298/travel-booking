"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useTransition } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { useApi } from "@/components/session/providers";
import { Button, LinkButton } from "@/components/ui/button";
import { Alert } from "@/components/ui/feedback";
import { TextArea, TextField } from "@/components/ui/field";
import { ApiError, errorMessage, isApiError, unwrap } from "@/lib/api/error";
import { clearIdempotencyKey, idempotencyKey } from "@/lib/idempotency";
import { formatDate } from "@/lib/dates";
import { formatMoney } from "@/lib/money";
import { isPhone } from "@/lib/phone";
import { stayParams, type Stay } from "@/lib/stay";

const schema = z.object({
  fullName: z.string().trim().min(1, "Nhập họ và tên.").max(200, "Họ và tên tối đa 200 ký tự."),
  email: z.email("Email chưa đúng, ví dụ: ten@example.com.").max(254, "Email quá dài."),
  phone: z.string().trim().refine(isPhone, "Số điện thoại chưa đúng, ví dụ: 0912 345 678."),
  specialRequests: z.string().trim().max(500, "Yêu cầu tối đa 500 ký tự."),
});

type FormValues = z.infer<typeof schema>;

const guestFields: Record<string, keyof FormValues> = {
  "guest.fullName": "fullName",
  "guest.email": "email",
  "guest.phone": "phone",
  specialRequests: "specialRequests",
};

type CheckoutFormProps = {
  property: { id: number; slug: string; name: string; roomTypes: { id: number; name: string }[] };
  roomTypeId: number;
  stay: Stay;
  totalAmount: number;
  defaults: { fullName: string; email: string };
};

export function CheckoutForm({ property, roomTypeId, stay, totalAmount, defaults }: CheckoutFormProps) {
  const api = useApi();
  const router = useRouter();
  const [refreshing, startTransition] = useTransition();
  const { register, handleSubmit, setError, formState } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { ...defaults, phone: "", specialRequests: "" },
  });

  const scope = `${roomTypeId}?${stayParams(stay, stay)}`;

  const send = (values: FormValues) =>
    unwrap(
      api.POST("/api/v1/bookings", {
        params: { header: { "Idempotency-Key": idempotencyKey(scope) } },
        body: {
          roomTypeId,
          checkIn: stay.checkIn,
          checkOut: stay.checkOut,
          rooms: stay.rooms,
          adults: stay.adults,
          children: stay.children,
          guest: { fullName: values.fullName, email: values.email, phone: values.phone },
          specialRequests: values.specialRequests || null,
          expectedTotalAmount: totalAmount,
        },
      }),
    );

  const hold = useMutation({
    mutationFn: async (values: FormValues) => {
      try {
        return await send(values);
      } catch (error) {
        if (!isApiError(error, "IDEMPOTENCY_KEY_REUSED")) throw error;
        // Lần trước đã giữ chỗ nhưng mất phản hồi, rồi khách sửa thông tin. Gửi lại bằng key mới:
        // booking cũ còn giữ thì server trả BOOKING_ALREADY_HELD, đã hủy hoặc hết hạn thì giữ chỗ mới.
        clearIdempotencyKey(scope);
        return send(values);
      }
    },
    onSuccess: (booking) => {
      clearIdempotencyKey(scope);
      router.replace(`/checkout/${booking.id}`);
    },
    onError: (error) => {
      if (!(error instanceof ApiError)) return;
      for (const { field, message } of error.problem.errors ?? []) {
        const name = guestFields[field];
        if (name) setError(name, { message });
      }
    },
  });

  // Next giữ lại state của trang cũ khi chuyển trang. Xóa kết quả lần gửi để quay lại không bị kẹt.
  const { reset: forgetResult } = hold;
  useEffect(() => forgetResult, [forgetResult]);

  const { errors } = formState;
  // Giữ nút khóa cả lúc đang chuyển trang sau khi thành công.
  const busy = hold.isPending || hold.isSuccess;

  if (isApiError(hold.error, "ROOM_UNAVAILABLE")) {
    return <RoomGone error={hold.error} property={property} roomTypeId={roomTypeId} stay={stay} />;
  }

  return (
    <form noValidate onSubmit={handleSubmit((values) => hold.mutate(values))} className="card flex flex-col gap-5 p-5 sm:p-7">
      <h2 className="display text-2xl">Thông tin khách</h2>
      <TextField label="Họ và tên" required autoComplete="name" error={errors.fullName?.message} {...register("fullName")} />
      <TextField
        label="Email"
        type="email"
        required
        autoComplete="email"
        error={errors.email?.message}
        {...register("email")}
      />
      <TextField
        label="Số điện thoại"
        type="tel"
        required
        autoComplete="tel"
        placeholder="0912 345 678"
        error={errors.phone?.message}
        {...register("phone")}
      />
      <TextArea
        label="Yêu cầu đặc biệt (không bắt buộc)"
        hint="Ví dụ: phòng tầng cao, giường phụ cho trẻ em. Tối đa 500 ký tự."
        maxLength={500}
        error={errors.specialRequests?.message}
        {...register("specialRequests")}
      />

      {hold.isError ? (
        <SubmitError
          error={hold.error}
          refreshing={refreshing}
          onAcceptPrice={() => {
            hold.reset();
            startTransition(() => router.refresh());
          }}
        />
      ) : null}

      <Button type="submit" pending={busy} pendingLabel="Đang giữ chỗ…" className="min-h-13 text-base">
        Giữ chỗ 15 phút
      </Button>
      <p className="text-sm text-muted">Bạn chưa bị trừ tiền ở bước này.</p>
    </form>
  );
}

function SubmitError({
  error,
  refreshing,
  onAcceptPrice,
}: {
  error: Error;
  refreshing: boolean;
  onAcceptPrice: () => void;
}) {
  if (isApiError(error, "PRICE_CHANGED")) {
    const total = error.problem.currentTotalAmount;
    return (
      <Alert tone="warning" title="Giá vừa thay đổi">
        <p>{total === undefined ? errorMessage(error) : `Tổng mới là ${formatMoney(total)}. Phòng chưa được giữ.`}</p>
        <Button variant="secondary" className="mt-2 w-fit" onClick={onAcceptPrice} pending={refreshing}>
          Xem giá mới
        </Button>
      </Alert>
    );
  }
  if (isApiError(error, "BOOKING_ALREADY_HELD")) {
    const id = error.problem.bookingId;
    return (
      <Alert tone="warning" title="Bạn đang giữ phòng này rồi">
        <p>
          Bạn đã giữ loại phòng này cho đúng ngày đã chọn nên không cần đặt lại. Muốn đổi thông tin khách hoặc số
          phòng, hãy hủy giữ chỗ đó trước.
        </p>
        <LinkButton
          href={id === undefined ? "/account/bookings" : `/checkout/${id}`}
          variant="secondary"
          className="mt-2 w-fit"
        >
          Mở chỗ đang giữ
        </LinkButton>
      </Alert>
    );
  }
  return (
    <Alert tone="error" title="Chưa giữ được chỗ">
      {errorMessage(error)}
    </Alert>
  );
}

function RoomGone({
  error,
  property,
  roomTypeId,
  stay,
}: Pick<CheckoutFormProps, "property" | "roomTypeId" | "stay"> & { error: ApiError }) {
  const api = useApi();
  const others = useQuery({
    queryKey: ["availability", property.id, stay],
    queryFn: ({ signal }) =>
      unwrap(api.GET("/api/v1/availability", { params: { query: { propertyIds: [property.id], ...stay } }, signal })),
    staleTime: 0,
  });
  const alternatives = (others.data?.[0]?.roomTypes ?? []).flatMap((offer) => {
    const room = property.roomTypes.find((item) => item.id === offer.roomTypeId);
    return room && offer.bookable && offer.price && offer.roomTypeId !== roomTypeId
      ? [{ room, total: offer.price.totalAmount }]
      : [];
  });
  const dates = error.problem.unavailableDates ?? [];

  return (
    <div className="card flex flex-col gap-4 p-5 sm:p-7">
      <Alert tone="error" title="Phòng vừa hết">
        {dates.length > 0
          ? `Không còn phòng cho đêm ${dates.map(formatDate).join(", ")}. Bạn chưa bị trừ tiền.`
          : "Người khác vừa đặt phòng cuối cùng. Bạn chưa bị trừ tiền."}
      </Alert>
      {alternatives.length > 0 ? (
        <section>
          <h2 className="mb-2 font-semibold">Loại phòng khác còn trống trong ngày này</h2>
          <ul className="flex flex-col gap-2">
            {alternatives.map(({ room, total }) => {
              const params = stayParams(stay, stay);
              params.set("property", property.slug);
              params.set("roomType", String(room.id));
              return (
                <li key={room.id}>
                  <Link
                    href={`/checkout?${params}`}
                    prefetch={false}
                    className="flex min-h-11 items-center justify-between gap-3 rounded-control bg-surface px-4 py-2 hover:bg-brand-50"
                  >
                    <span className="font-semibold">{room.name}</span>
                    <span>{formatMoney(total)}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
      ) : null}
      <LinkButton href={`/property/${property.slug}?${stayParams(stay, stay)}#phong`}>Chọn ngày khác</LinkButton>
    </div>
  );
}
