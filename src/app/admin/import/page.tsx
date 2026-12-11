import { rolePage } from "@/src/components/role-page";
import Import from "@/src/components/admin/import";
import { PageSkeleton, AdminListSkeleton } from "@/src/components/skeleton";

export default rolePage("admin", Import, <PageSkeleton><AdminListSkeleton form={false} /></PageSkeleton>)
