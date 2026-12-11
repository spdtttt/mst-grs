import { rolePage } from "@/src/components/role-page";
import Teachers from "@/src/components/admin/teachers";
import { PageSkeleton, AdminListSkeleton } from "@/src/components/skeleton";

export default rolePage("admin", Teachers, <PageSkeleton><AdminListSkeleton /></PageSkeleton>)
