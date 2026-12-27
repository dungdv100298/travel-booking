import Link from "next/link";

export function Logo() {
  return (
    <Link href="/" className="flex min-h-11 w-fit items-center rounded-lg text-2xl font-bold tracking-tight">
      TravelBook
    </Link>
  );
}
