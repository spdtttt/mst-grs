import { rolePage } from "@/src/components/role-page";
import Academics from "@/src/components/admin/academics";
import { PageSkeleton, AdminListSkeleton } from "@/src/components/skeleton";

export default rolePage("admin", Academics, <PageSkeleton><AdminListSkeleton importBox={false} /></PageSkeleton>)
