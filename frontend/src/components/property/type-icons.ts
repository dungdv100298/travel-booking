import { Building, Building2, Fence, House, TreePalm, type LucideIcon } from "lucide-react";
import type { PropertyType } from "@/lib/api/types";

export const typeIcons: Record<PropertyType, LucideIcon> = {
  HOTEL: Building2,
  HOMESTAY: House,
  VILLA: Fence,
  RESORT: TreePalm,
  APARTMENT: Building,
};
