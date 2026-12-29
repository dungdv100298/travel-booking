"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useApi } from "@/components/session/providers";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Alert } from "@/components/ui/feedback";
import { TextField } from "@/components/ui/field";
import { errorMessage, isApiError, unwrap } from "@/lib/api/error";
import { formatDate } from "@/lib/dates";
import { bookingKey, snapshot } from "./use-booking";

const OTHER = "Khác";
const reasons = [
  "Thay đổi kế hoạch",
  "Tìm được chỗ ở khác",
  "Lý do sức khỏe hoặc khẩn cấp",
  "Vấn đề với phòng hoặc chỗ nghỉ",
  OTHER,
];

type Props = {
  booking: { id: number; property: { name: string }; checkIn: string; checkOut: string };
  onClose: () => void;
};

export function CancelBookingDialog({ booking, onClose }: Props) {
  const api = useApi();
  const queryClient = useQueryClient();
  const [choice, setChoice] = useState("");
  const [note, setNote] = useState("");
  const [formError, setFormError] = useState<string>();

  const cancel = useMutation({
    mutationFn: (reason: string) =>
      unwrap(
        api.POST("/api/v1/bookings/{bookingId}/cancel", {
          params: { path: { bookingId: booking.id } },
          body: { reason },
        }),
      ),
    onSuccess: (updated) => {
      queryClient.setQueryData(bookingKey(updated.id), snapshot(updated));
      void queryClient.invalidateQueries({ queryKey: ["bookings"] });
      onClose();
    },
    onError: (error) => {
      // Booking vừa hết hạn hoặc đã hủy ở nơi khác: lấy lại trạng thái thật.
      if (isApiError(error, "BOOKING_NOT_PENDING")) {
        void queryClient.invalidateQueries({ queryKey: bookingKey(booking.id) });
        void queryClient.invalidateQueries({ queryKey: ["bookings"] });
      }
    },
  });

  function confirm() {
    const reason = choice === OTHER ? note.trim() : choice;
    if (!reason) {
      setFormError(choice === OTHER ? "Nhập lý do hủy." : "Chọn một lý do.");
      return;
    }
    setFormError(undefined);
    cancel.mutate(reason);
  }

  return (
    <Dialog title="Hủy đặt phòng" onClose={onClose} dismissible={!cancel.isPending}>
      <div className="flex flex-col gap-4">
        <p>
          {booking.property.name}, {formatDate(booking.checkIn)} – {formatDate(booking.checkOut)}
        </p>
        <Alert>Phòng sẽ được nhả ngay. Nếu bạn vừa trả tiền mà chưa có kết quả, tiền sẽ được hoàn lại 100%.</Alert>
        <fieldset aria-describedby={formError ? "loi-ly-do" : undefined}>
          <legend className="mb-1 font-semibold">
            Lý do hủy<span className="text-red-700"> *</span>
          </legend>
          {reasons.map((reason) => (
            <label key={reason} className="flex min-h-11 items-center gap-3">
              <input
                type="radio"
                name="ly-do"
                value={reason}
                checked={choice === reason}
                onChange={() => setChoice(reason)}
                className="size-5 accent-brand-600"
              />
              {reason}
            </label>
          ))}
        </fieldset>
        {choice === OTHER ? (
          <TextField label="Lý do của bạn" value={note} maxLength={500} onChange={(event) => setNote(event.target.value)} />
        ) : null}
        {formError ? (
          <p id="loi-ly-do" role="alert" className="text-sm font-medium text-red-700">
            {formError}
          </p>
        ) : null}
        {cancel.isError ? <Alert tone="error">{errorMessage(cancel.error)}</Alert> : null}
        <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
          <Button variant="secondary" onClick={onClose} disabled={cancel.isPending}>
            Không, giữ lại
          </Button>
          <Button variant="danger" onClick={confirm} pending={cancel.isPending} pendingLabel="Đang hủy…">
            Xác nhận hủy
          </Button>
        </div>
      </div>
    </Dialog>
  );
}
