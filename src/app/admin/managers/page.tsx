import { rolePage } from "@/src/components/role-page";
import Managers from "@/src/components/admin/managers";
import { PageSkeleton, AdminListSkeleton } from "@/src/components/skeleton";

export default rolePage("admin", Managers, <PageSkeleton><AdminListSkeleton importBox={false} /></PageSkeleton>)
