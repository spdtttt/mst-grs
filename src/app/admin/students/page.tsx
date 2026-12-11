import { rolePage } from "@/src/components/role-page";
import Students from "@/src/components/admin/students";
import { PageSkeleton, AdminListSkeleton } from "@/src/components/skeleton";

export default rolePage("admin", Students, <PageSkeleton><AdminListSkeleton /></PageSkeleton>)
