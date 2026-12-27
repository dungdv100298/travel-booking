import { PropertyList } from "@/components/supplier/property-list";
import { LinkButton } from "@/components/ui/button";

export default function SupplierPropertiesPage() {
  return (
    <>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <h1 className="page-title">Quản lý chỗ nghỉ</h1>
        <LinkButton href="/supplier/properties/new">Thêm chỗ nghỉ mới</LinkButton>
      </div>
      <PropertyList />
    </>
  );
}
